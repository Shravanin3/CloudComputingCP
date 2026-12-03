import { Request, Response, NextFunction } from 'express';
import { withTenantContext } from '../../config/database';
import { createSupplierSchema, updateSupplierSchema, makeSupplierPaymentSchema } from './suppliers.validation';
import { recordPurchaseBillTx } from '../purchases/purchase.helper';

export class SupplierController {
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.tenantId!;
      const search = req.query.search as string | undefined;

      const suppliers = await withTenantContext(tenantId, async (tx) => {
        return tx.supplier.findMany({
          where: {
            tenantId,
            ...(search
              ? {
                  OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { phone: { contains: search, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
          include: {
            purchases: {
              select: {
                id: true,
                totalAmount: true,
                paidAmount: true,
                paymentMethod: true,
                purchaseDate: true,
              },
              orderBy: { purchaseDate: 'desc' },
            },
          },
          orderBy: { name: 'asc' },
        });
      });

      res.status(200).json({ success: true, count: suppliers.length, data: suppliers });
    } catch (err) {
      next(err);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.tenantId!;
      const { id } = req.params;

      const supplier = await withTenantContext(tenantId, async (tx) => {
        return tx.supplier.findFirst({
          where: { id, tenantId },
          include: {
            purchases: {
              orderBy: { purchaseDate: 'desc' },
              take: 50,
              include: { purchaseItems: { include: { product: true } } },
            },
          },
        });
      });

      if (!supplier) {
        res.status(404).json({ success: false, error: 'Supplier not found' });
        return;
      }

      res.status(200).json({ success: true, data: supplier });
    } catch (err) {
      next(err);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.tenantId!;
      const validated = createSupplierSchema.parse(req.body);

      const billDate = validated.initialBill?.billDate
        ? new Date(validated.initialBill.billDate)
        : new Date();
      if (isNaN(billDate.getTime())) {
        res.status(400).json({ success: false, error: 'Invalid bill date format' });
        return;
      }

      const supplier = await withTenantContext(tenantId, async (tx) => {
        const created = await tx.supplier.create({
          data: {
            tenantId,
            name: validated.name,
            phone: validated.phone,
            upiId: validated.upiId?.trim() || null,
            bankAccountNumber: validated.bankAccountNumber?.trim() || null,
            bankIfscCode: validated.bankIfscCode?.trim().toUpperCase() || null,
            bankName: validated.bankName?.trim() || null,
            payableBalance: validated.payableBalance,
          },
        });

        if (validated.initialBill && validated.initialBill.items.length > 0) {
          await recordPurchaseBillTx(tx, {
            tenantId,
            supplierId: created.id,
            supplierName: created.name,
            purchaseDate: billDate,
            paymentMethod: validated.initialBill.paymentMethod,
            paidAmount: validated.initialBill.paidAmount,
            notes: validated.initialBill.notes,
            items: validated.initialBill.items,
          });
        }

        return tx.supplier.findFirst({
          where: { id: created.id, tenantId },
          include: {
            purchases: {
              orderBy: { purchaseDate: 'desc' },
              include: { purchaseItems: { include: { product: true } } },
            },
          },
        });
      });

      res.status(201).json({
        success: true,
        message: 'Supplier created successfully',
        data: supplier,
      });
    } catch (err: any) {
      if (err?.message?.includes('Product not found')) {
        res.status(400).json({ success: false, error: err.message });
        return;
      }
      next(err);
    }
  }

  static async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.tenantId!;
      const { id } = req.params;
      const validated = updateSupplierSchema.parse(req.body);

      const updated = await withTenantContext(tenantId, async (tx) => {
        return tx.supplier.update({
          where: { id, tenantId },
          data: validated,
        });
      });

      res.status(200).json({
        success: true,
        message: 'Supplier updated successfully',
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Record payment made to supplier (reduces payable balance)
   */
  static async makePayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.tenantId!;
      const { id } = req.params;
      const validated = makeSupplierPaymentSchema.parse(req.body);

      const result = await withTenantContext(tenantId, async (tx) => {
        const supplier = await tx.supplier.findFirst({
          where: { id, tenantId },
        });

        if (!supplier) {
          throw new Error('Supplier not found');
        }

        const newPayableBalance = Math.max(
          0,
          Math.round((Number(supplier.payableBalance) - validated.amount) * 100) / 100
        );

        // Allocate payment to specific bill (if purchaseId provided) or FIFO across unpaid bills
        let remainingToAllocate = validated.amount;
        if (validated.purchaseId) {
          const targetBill = await tx.purchase.findFirst({
            where: { id: validated.purchaseId, supplierId: id, tenantId },
          });
          if (targetBill) {
            const billDue = Math.max(
              0,
              Number(targetBill.totalAmount) - Number(targetBill.paidAmount)
            );
            const applyAmt = Math.min(billDue, remainingToAllocate);
            if (applyAmt > 0) {
              await tx.purchase.update({
                where: { id: targetBill.id },
                data: { paidAmount: { increment: applyAmt } },
              });
              remainingToAllocate -= applyAmt;
            }
          }
        }

        if (remainingToAllocate > 0) {
          const unpaidBills = await tx.purchase.findMany({
            where: { supplierId: id, tenantId },
            orderBy: { purchaseDate: 'asc' },
          });
          for (const bill of unpaidBills) {
            if (remainingToAllocate <= 0) break;
            if (validated.purchaseId && bill.id === validated.purchaseId) continue;
            const billDue = Math.max(
              0,
              Number(bill.totalAmount) - Number(bill.paidAmount)
            );
            if (billDue <= 0) continue;
            const applyAmt = Math.min(billDue, remainingToAllocate);
            await tx.purchase.update({
              where: { id: bill.id },
              data: { paidAmount: { increment: applyAmt } },
            });
            remainingToAllocate -= applyAmt;
          }
        }

        // Recompute remaining due across all bills after allocation
        const allBillsAfter = await tx.purchase.findMany({
          where: { supplierId: id, tenantId },
          select: { totalAmount: true, paidAmount: true },
        });
        const totalBillsDueAfter = allBillsAfter.reduce(
          (sum, b) => sum + Math.max(0, Number(b.totalAmount) - Number(b.paidAmount)),
          0
        );
        const decrementedPayable = Math.max(
          0,
          Math.round((Number(supplier.payableBalance) - validated.amount) * 100) / 100
        );
        const finalPayableBalance =
          Math.round(Math.max(totalBillsDueAfter, decrementedPayable) * 100) / 100;

        // 1. Update supplier payable balance (and save UPI/bank details if provided)
        const updatedSupplier = await tx.supplier.update({
          where: { id, tenantId },
          data: {
            payableBalance: finalPayableBalance,
            ...(validated.upiId !== undefined ? { upiId: validated.upiId?.trim() || null } : {}),
            ...(validated.bankAccountNumber !== undefined
              ? { bankAccountNumber: validated.bankAccountNumber?.trim() || null }
              : {}),
            ...(validated.bankIfscCode !== undefined
              ? { bankIfscCode: validated.bankIfscCode?.trim().toUpperCase() || null }
              : {}),
            ...(validated.bankName !== undefined ? { bankName: validated.bankName?.trim() || null } : {}),
          },
        });

        // 2. Insert payment transaction into unified ledger
        const ledgerTransaction = await tx.transaction.create({
          data: {
            tenantId,
            entityType: 'SUPPLIER',
            entityId: id,
            amount: -validated.amount, // Negative amount reduces payable debt
            referenceType: 'PAYMENT',
            referenceId: id,
          },
        });

        return { supplier: updatedSupplier, transaction: ledgerTransaction };
      });

      res.status(200).json({
        success: true,
        message: `Payment of ₹${validated.amount} to ${result.supplier.name} recorded`,
        data: result,
      });
    } catch (err: any) {
      if (err.message === 'Supplier not found') {
        res.status(404).json({ success: false, error: err.message });
        return;
      }
      next(err);
    }
  }
}
