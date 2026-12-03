import { apiClient } from '../api/apiClient';
import { ENDPOINTS } from '../api/endpoints';
import {
  CreatePurchaseRequest,
  CreateSupplierRequest,
  PurchaseBill,
  Supplier,
  SupplierPaymentRequest,
} from '../../types/supplier';
import { USE_MOCK_DATA, delay } from '../dataSource/config';
import { GlobalStore } from '../../mock/store';

export const getSuppliers = async (): Promise<Supplier[]> => {
  if (USE_MOCK_DATA) {
    await delay(250);
    return GlobalStore.suppliers;
  }
  const response = await apiClient.get(ENDPOINTS.SUPPLIERS.BASE);
  const data = response.data?.data || response.data;
  return Array.isArray(data) ? data : [];
};

export const getSupplierById = async (id: string): Promise<Supplier> => {
  if (USE_MOCK_DATA) {
    await delay(200);
    const found = GlobalStore.suppliers.find((s) => s.id === id);
    if (!found) throw new Error('Supplier not found');
    return found;
  }
  const response = await apiClient.get(ENDPOINTS.SUPPLIERS.BY_ID(id));
  return response.data?.data || response.data;
};

export const createSupplier = async (data: CreateSupplierRequest): Promise<Supplier> => {
  if (USE_MOCK_DATA) {
    await delay(300);
    return GlobalStore.addSupplier(data);
  }
  const response = await apiClient.post(ENDPOINTS.SUPPLIERS.BASE, data);
  return response.data?.data || response.data;
};

export const updateSupplier = async (id: string, data: Partial<Supplier>): Promise<Supplier> => {
  if (USE_MOCK_DATA) {
    await delay(300);
    return GlobalStore.updateSupplier(id, data);
  }
  const response = await apiClient.put(ENDPOINTS.SUPPLIERS.BY_ID(id), data);
  return response.data?.data || response.data;
};

export const createPurchaseBill = async (data: CreatePurchaseRequest): Promise<PurchaseBill> => {
  if (USE_MOCK_DATA) {
    await delay(300);
    const total = data.items.reduce((s, i) => s + i.quantity * i.unitCost, 0);
    const paid = data.paymentMethod === 'CREDIT' ? 0 : (data.paidAmount ?? total);
    const due = Math.max(0, total - paid);
    const sup = GlobalStore.suppliers.find((s) => s.id === data.supplierId);
    if (sup) {
      sup.payableBalance = (Number(sup.payableBalance) || 0) + due;
    }
    return {
      id: `pur-${Date.now()}`,
      supplierId: data.supplierId,
      totalAmount: total,
      paidAmount: paid,
      paymentMethod: data.paymentMethod,
      purchaseDate: data.purchaseDate,
    };
  }
  const response = await apiClient.post(ENDPOINTS.PURCHASES.BASE, data);
  return response.data?.data || response.data;
};

export const recordPayment = async (id: string, data: SupplierPaymentRequest): Promise<void> => {
  if (USE_MOCK_DATA) {
    await delay(300);
    GlobalStore.recordSupplierPayment(id, Number(data.amount) || 0);
    return;
  }
  await apiClient.post(ENDPOINTS.SUPPLIERS.PAYMENTS(id), data);
};
