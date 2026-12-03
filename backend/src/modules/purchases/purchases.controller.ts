import { Request, Response, NextFunction } from 'express';
import { withTenantContext } from '../../config/database';
import { createPurchaseSchema } from './purchases.validation';
import { recordPurchaseBillTx } from './purchase.helper';

export class PurchaseController {
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.tenantId!;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const skip = (page - 1) * limit;

      const { purchases, total } = await withTenantContext(tenantId, async (tx) => {
        const [data, count] = await Promise.all([
          tx.purchase.findMany({
            where: { tenantId },
            include: {
              supplier: { select: { id: true, name: true, phone: true } },
              purchaseItems: {
                include: {
                  product: { select: { id: true, name: true, sku: true } },
                },
              },
            },
            orderBy: { purchaseDate: 'desc' },
            skip,
            take: limit,
          }),
          tx.purchase.count({ where: { tenantId } }),
        ]);
        return { purchases: data, total: count };
      });

      res.status(200).json({
        success: true,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
        data: purchases,
      });
    } catch (err) {
      next(err);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.tenantId!;
      const { id } = req.params;

      const purchase = await withTenantContext(tenantId, async (tx) => {
        return tx.purchase.findFirst({
          where: { id, tenantId },
          include: {
            supplier: true,
            purchaseItems: {
              include: { product: true },
            },
          },
        });
      });

      if (!purchase) {
        res.status(404).json({ success: false, error: 'Purchase record not found' });
        return;
      }

      res.status(200).json({ success: true, data: purchase });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Record Supplier Purchase & Restock Inventory:
   * 1. Creates Purchase and PurchaseItems records.
   * 2. Increments inventory stock for each product.
   * 3. Updates supplier payable balance if purchase is on credit (isPaid = false).
   * 4. Logs transaction entry.
   */
  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const tenantId = req.tenantId!;
      const validated = createPurchaseSchema.parse(req.body);

      const parsedDate = validated.purchaseDate ? new Date(validated.purchaseDate) : new Date();
      if (isNaN(parsedDate.getTime())) {
        res.status(400).json({ success: false, error: 'Invalid purchase date format' });
        return;
      }

      const paymentMethod = validated.paymentMethod ?? (validated.isPaid ? 'CASH' : 'CREDIT');

      const result = await withTenantContext(tenantId, async (tx) => {
        let supplierName: string | undefined;
        if (validated.supplierId) {
          const supplier = await tx.supplier.findFirst({
            where: { id: validated.supplierId, tenantId },
            select: { name: true },
          });
          if (!supplier) {
            throw new Error('Supplier not found');
          }
          supplierName = supplier.name;
        }

        return recordPurchaseBillTx(tx, {
          tenantId,
          supplierId: validated.supplierId ?? null,
          supplierName,
          purchaseDate: parsedDate,
          paymentMethod,
          paidAmount: validated.paidAmount,
          notes: validated.notes,
          items: validated.items,
        });
      });

      res.status(201).json({
        success: true,
        message: 'Purchase bill recorded, inventory restocked, and expense logged',
        data: result,
      });
    } catch (err: any) {
      if (err.message.includes('Product not found') || err.message.includes('Supplier not found')) {
        res.status(400).json({ success: false, error: err.message });
        return;
      }
      next(err);
    }
  }
}
