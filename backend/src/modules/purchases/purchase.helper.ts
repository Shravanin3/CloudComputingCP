import { PrismaClient } from '@prisma/client';

export interface PurchaseBillItemInput {
  productId: string;
  quantity: number;
  unitCost: number;
}

export interface CreatePurchaseBillInput {
  tenantId: string;
  supplierId: string | null;
  supplierName?: string;
  purchaseDate?: Date;
  paymentMethod: 'CASH' | 'UPI' | 'CREDIT';
  paidAmount?: number;
  notes?: string;
  items: PurchaseBillItemInput[];
}

/**
 * Atomically records a supplier purchase bill:
 * 1. Validates products and computes bill total.
 * 2. Inserts Purchase & PurchaseItems and increments Inventory + updates costPrice.
 * 3. Updates Supplier payableBalance for unpaid remainder and logs Ledger entries.
 * 4. Records an Expense entry for the ordered products.
 */
export async function recordPurchaseBillTx(
  tx: PrismaClient,
  input: CreatePurchaseBillInput
) {
  const {
    tenantId,
    supplierId,
    supplierName,
    purchaseDate = new Date(),
    paymentMethod,
    paidAmount,
    notes,
    items,
  } = input;

  let totalAmount = 0;
  const lineItemsToCreate: Array<{
    productId: string;
    productName: string;
    quantity: number;
    unitCost: number;
    lineTotal: number;
  }> = [];

  for (const item of items) {
    const product = await tx.product.findFirst({
      where: { id: item.productId, tenantId },
    });

    if (!product) {
      throw new Error(`Product not found (ID: ${item.productId})`);
    }

    const lineTotal = Math.round(item.unitCost * item.quantity * 100) / 100;
    totalAmount += lineTotal;

    lineItemsToCreate.push({
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      unitCost: item.unitCost,
      lineTotal,
    });
  }

  totalAmount = Math.round(totalAmount * 100) / 100;

  let resolvedPaid = 0;
  if (paymentMethod === 'CREDIT') {
    resolvedPaid = 0;
  } else {
    const rawPaid = paidAmount !== undefined ? paidAmount : totalAmount;
    resolvedPaid = Math.min(totalAmount, Math.max(0, Math.round(rawPaid * 100) / 100));
  }

  const dueAmount = Math.max(0, Math.round((totalAmount - resolvedPaid) * 100) / 100);

  const purchase = await tx.purchase.create({
    data: {
      tenantId,
      supplierId,
      totalAmount,
      paidAmount: resolvedPaid,
      paymentMethod,
      notes: notes?.trim() || null,
      purchaseDate,
    },
  });

  for (const item of lineItemsToCreate) {
    await tx.purchaseItem.create({
      data: {
        tenantId,
        purchaseId: purchase.id,
        productId: item.productId,
        quantity: item.quantity,
        unitCost: item.unitCost,
        lineTotal: item.lineTotal,
      },
    });

    await tx.inventory.upsert({
      where: { productId: item.productId },
      update: {
        stockQuantity: { increment: item.quantity },
        lastRestockedDate: purchaseDate,
      },
      create: {
        tenantId,
        productId: item.productId,
        stockQuantity: item.quantity,
        lastRestockedDate: purchaseDate,
      },
    });

    await tx.product.update({
      where: { id: item.productId, tenantId },
      data: { costPrice: item.unitCost },
    });
  }

  if (supplierId) {
    if (dueAmount > 0) {
      await tx.supplier.update({
        where: { id: supplierId, tenantId },
        data: { payableBalance: { increment: dueAmount } },
      });
    }

    await tx.transaction.create({
      data: {
        tenantId,
        entityType: 'SUPPLIER',
        entityId: supplierId,
        amount: totalAmount,
        referenceType: 'PURCHASE',
        referenceId: purchase.id,
      },
    });

    if (resolvedPaid > 0) {
      await tx.transaction.create({
        data: {
          tenantId,
          entityType: 'SUPPLIER',
          entityId: supplierId,
          amount: -resolvedPaid,
          referenceType: 'PAYMENT',
          referenceId: purchase.id,
        },
      });
    }
  }

  // Record ordered products in Expenses
  const itemsSummary = lineItemsToCreate
    .map((i) => `${i.productName} x${i.quantity}`)
    .join(', ');
  const vendorLabel = supplierName || 'Supplier';

  await tx.expense.create({
    data: {
      tenantId,
      amount: totalAmount,
      category: 'Stock Purchase',
      description: `Purchase from ${vendorLabel}: ${itemsSummary}`,
      expenseDate: purchaseDate,
    },
  });

  return tx.purchase.findUnique({
    where: { id: purchase.id },
    include: {
      supplier: true,
      purchaseItems: { include: { product: true } },
    },
  });
}
