export interface PurchaseItem {
  id: string;
  productId: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
  product?: {
    id: string;
    name: string;
    sku?: string;
  };
}

export interface PurchaseBill {
  id: string;
  supplierId?: string | null;
  totalAmount: number;
  paidAmount: number;
  paymentMethod: 'CASH' | 'UPI' | 'CREDIT' | string;
  notes?: string | null;
  purchaseDate: string;
  purchaseItems?: PurchaseItem[];
}

export interface Supplier {
  id: string;
  name: string;
  phone?: string;
  upiId?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  bankName?: string | null;
  payableBalance: number;
  purchases?: PurchaseBill[];
  createdAt?: string;
  updatedAt?: string;
}

export interface BillItemInput {
  productId: string;
  quantity: number;
  unitCost: number;
}

export interface CreateSupplierRequest {
  name: string;
  phone?: string;
  upiId?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  bankName?: string | null;
  payableBalance?: number;
  initialBill?: {
    billDate: string;
    paymentMethod: 'CASH' | 'UPI' | 'CREDIT';
    paidAmount?: number;
    notes?: string;
    items: BillItemInput[];
  };
}

export interface CreatePurchaseRequest {
  supplierId: string;
  purchaseDate: string;
  paymentMethod: 'CASH' | 'UPI' | 'CREDIT';
  paidAmount?: number;
  notes?: string;
  items: BillItemInput[];
}

export interface SupplierPaymentRequest {
  amount: number;
  paymentMethod: 'CASH' | 'UPI';
  purchaseId?: string | null;
  notes?: string;
  upiId?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  bankName?: string | null;
}
