import { z } from 'zod';

export const registerSchema = z.object({
  shopName: z.string().min(2, 'Shop name must be at least 2 characters'),
  gstinNumber: z.string().max(15, 'GSTIN must not exceed 15 characters').optional(),
  address: z.string().optional(),
  name: z.string().min(2, 'User name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const emptyToUndefined = (val: unknown) =>
  typeof val === 'string' && val.trim() === '' ? null : typeof val === 'string' ? val.trim() : val;

export const updatePaymentQrSchema = z.object({
  paymentQrMode: z.enum(['GENERATED', 'UPLOADED']),
  upiId: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/, 'Invalid UPI ID format (e.g. shop@okicici)')
      .max(100)
      .nullable()
      .optional()
  ),
  upiPayeeName: z.preprocess(
    emptyToUndefined,
    z.string().max(255, 'Payee name is too long').nullable().optional()
  ),
  bankAccountNumber: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^\d{9,18}$/, 'Account number must be 9 to 18 digits')
      .nullable()
      .optional()
  ),
  bankIfscCode: z.preprocess(
    (val) => (typeof val === 'string' ? (val.trim() === '' ? null : val.trim().toUpperCase()) : val),
    z
      .string()
      .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC code (e.g. HDFC0001234)')
      .nullable()
      .optional()
  ),
  bankName: z.preprocess(
    emptyToUndefined,
    z.string().max(120, 'Bank name is too long').nullable().optional()
  ),
  qrImageBase64: z
    .string()
    .regex(
      /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/,
      'QR image must be a valid PNG, JPEG, or WEBP base64 data URI'
    )
    .nullable()
    .optional(),
  qrImageUrl: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .refine(
        (val) => /^https?:\/\/.+/.test(val) || /^data:image\/(png|jpeg|jpg|webp);base64,.+/.test(val),
        'QR image URL must be a valid http(s) URL or image data URI'
      )
      .nullable()
      .optional()
  ),
  removeQrImage: z.boolean().optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdatePaymentQrInput = z.infer<typeof updatePaymentQrSchema>;
