import { Tenant } from '../types/auth';

const UPI_REGEX = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_REGEX = /^\d{9,18}$/;

export function isValidUpiId(value: string): boolean {
  return UPI_REGEX.test(value.trim());
}

export function isValidIfsc(value: string): boolean {
  return IFSC_REGEX.test(value.trim().toUpperCase());
}

export function isValidAccountNumber(value: string): boolean {
  return ACCOUNT_REGEX.test(value.trim());
}

/**
 * Resolves the shop's UPI VPA from saved UPI ID, bank account + IFSC (NPCI format),
 * or falls back to a clean shopname@upi placeholder.
 */
export function resolveVpaFromDetails(params: {
  upiId?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
}): string | null {
  if (params.upiId && params.upiId.trim()) {
    return params.upiId.trim();
  }
  if (params.bankAccountNumber && params.bankIfscCode) {
    return `${params.bankAccountNumber.trim()}@${params.bankIfscCode.trim().toUpperCase()}.ifsc.npci`;
  }
  return null;
}

export function resolveTenantUpiVpa(tenant?: Tenant | null): string {
  if (tenant?.upiId && tenant.upiId.trim()) {
    return tenant.upiId.trim();
  }
  if (tenant?.bankAccountNumber && tenant?.bankIfscCode) {
    return `${tenant.bankAccountNumber.trim()}@${tenant.bankIfscCode.trim().toUpperCase()}.ifsc.npci`;
  }
  const raw = tenant?.shopName
    ? tenant.shopName.toLowerCase().replace(/[^a-z0-9]/g, '')
    : 'kirana';
  return `${raw || 'store'}@upi`;
}

export function hasConfiguredGeneratedQr(tenant?: Tenant | null): boolean {
  return Boolean(
    (tenant?.upiId && tenant.upiId.trim()) ||
      (tenant?.bankAccountNumber && tenant?.bankIfscCode)
  );
}

export function buildUpiIntentString(params: {
  vpa: string;
  payeeName: string;
  amount?: number;
  note?: string;
}): string {
  const { vpa, payeeName, amount, note } = params;
  const parts = [
    `pa=${encodeURIComponent(vpa.trim())}`,
    `pn=${encodeURIComponent(payeeName.trim() || 'Merchant')}`,
    'cu=INR',
  ];

  if (amount !== undefined && amount > 0) {
    parts.push(`am=${encodeURIComponent(amount.toFixed(2))}`);
  }
  if (note && note.trim()) {
    parts.push(`tn=${encodeURIComponent(note.trim())}`);
  }

  return `upi://pay?${parts.join('&')}`;
}

export function buildQrCodeUrl(data: string, size = 220): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=2&data=${encodeURIComponent(data)}`;
}

export function maskAccountNumber(accountNumber?: string | null): string {
  if (!accountNumber) return '';
  const trimmed = accountNumber.trim();
  if (trimmed.length <= 4) return trimmed;
  return `${'•'.repeat(Math.max(4, trimmed.length - 4))}${trimmed.slice(-4)}`;
}
