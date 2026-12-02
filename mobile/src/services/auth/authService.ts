import { apiClient } from '../api/apiClient';
import { ENDPOINTS } from '../api/endpoints';
import {
  Tenant,
  LoginResponse,
  MeResponse,
  UpdatePaymentQrPayload,
} from '../../types/auth';
import { USE_MOCK_DATA, delay } from '../dataSource/config';
import { GlobalStore } from '../../mock/store';

export const loginApi = async (email: string, password: string): Promise<LoginResponse> => {
  if (USE_MOCK_DATA) {
    await delay(500);
    return {
      token: 'mock-jwt-token-12345',
      user: {
        id: 'mock-user-1',
        name: 'Mock User',
        email: email,
        role: 'Owner',
      },
      tenant: { ...GlobalStore.tenant },
    };
  }

  const res = await apiClient.post(ENDPOINTS.AUTH.LOGIN, { email, password });
  const data = res.data?.data || res.data;
  const token = data.token || data.accessToken;
  if (!token) throw new Error('No token returned by backend');
  return {
    token,
    user: data.user,
    tenant: data.tenant,
  };
};

export const registerApi = async (data: any) => {
  if (USE_MOCK_DATA) {
    await delay(500);
    return { success: true };
  }

  const res = await apiClient.post(ENDPOINTS.AUTH.REGISTER, data);
  return res.data?.data || res.data;
};

export const getCurrentUser = async (): Promise<MeResponse> => {
  if (USE_MOCK_DATA) {
    await delay(500);
    return {
      user: {
        id: 'mock-user-1',
        name: 'Mock User',
        email: 'mock@example.com',
        role: 'Owner',
      },
      tenant: { ...GlobalStore.tenant },
    };
  }

  const res = await apiClient.get(ENDPOINTS.AUTH.ME);
  return res.data?.data || res.data;
};

export const updatePaymentQrApi = async (
  payload: UpdatePaymentQrPayload
): Promise<Tenant> => {
  if (USE_MOCK_DATA) {
    await delay(300);
    return GlobalStore.updateTenantPaymentQr(payload);
  }

  const res = await apiClient.put(ENDPOINTS.AUTH.PAYMENT_QR, payload);
  const data = res.data?.data || res.data;
  return data.tenant || data;
};
