export type PaymentQrMode = 'GENERATED' | 'UPLOADED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt?: string;
}

export interface Tenant {
  id: string;
  shopName: string;
  gstinNumber?: string;
  address?: string;
  subscriptionTier?: string;
  paymentQrMode?: PaymentQrMode;
  upiId?: string | null;
  upiPayeeName?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  bankName?: string | null;
  qrImageUrl?: string | null;
}

export interface UpdatePaymentQrPayload {
  paymentQrMode: PaymentQrMode;
  upiId?: string | null;
  upiPayeeName?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  bankName?: string | null;
  qrImageBase64?: string | null;
  qrImageUrl?: string | null;
  removeQrImage?: boolean;
}

export interface LoginResponse {
  token: string;
  user: User;
  tenant: Tenant;
}

export interface MeResponse {
  user: User;
  tenant: Tenant;
}
