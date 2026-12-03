import { z } from 'zod';
import { createPurchaseItemSchema } from '../purchases/purchases.validation';

const initialBillSchema = z.object({
  billDate: z.string().optional(),
  paymentMethod: z.enum(['CASH', 'UPI', 'CREDIT']).default('CREDIT'),
  paidAmount: z.number().nonnegative().optional(),
  notes: z.string().max(500).optional(),
  items: z.array(createPurchaseItemSchema).min(1, 'Bill must contain at least one product'),
});

export const createSupplierSchema = z.object({
  name: z.string().min(1, 'Supplier / Firm name is required'),
  phone: z.string().optional(),
  upiId: z.string().max(100).optional().nullable(),
  bankAccountNumber: z.string().max(34).optional().nullable(),
  bankIfscCode: z.string().max(20).optional().nullable(),
  bankName: z.string().max(120).optional().nullable(),
  payableBalance: z.number().nonnegative().optional().default(0),
  initialBill: initialBillSchema.optional(),
});

export const updateSupplierSchema = z.object({
  name: z.string().min(1).optional(),
  phone: z.string().optional().nullable(),
  upiId: z.string().max(100).optional().nullable(),
  bankAccountNumber: z.string().max(34).optional().nullable(),
  bankIfscCode: z.string().max(20).optional().nullable(),
  bankName: z.string().max(120).optional().nullable(),
  payableBalance: z.number().nonnegative().optional(),
});

export const makeSupplierPaymentSchema = z.object({
  amount: z.number().positive('Payment amount must be greater than zero'),
  paymentMethod: z.enum(['CASH', 'UPI']).default('CASH'),
  purchaseId: z.string().uuid().optional().nullable(),
  notes: z.string().optional(),
  upiId: z.string().max(100).optional().nullable(),
  bankAccountNumber: z.string().max(34).optional().nullable(),
  bankIfscCode: z.string().max(20).optional().nullable(),
  bankName: z.string().max(120).optional().nullable(),
});
