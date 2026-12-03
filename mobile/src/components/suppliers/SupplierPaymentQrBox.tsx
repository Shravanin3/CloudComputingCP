import React, { useState } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { AppInput } from '../common/AppInput';
import { colors } from '../../constants/colors';
import {
  buildQrCodeUrl,
  buildUpiIntentString,
  resolveVpaFromDetails,
} from '../../utils/upiQr';

interface SupplierPaymentQrBoxProps {
  supplierName: string;
  amount: number;
  upiId: string;
  onChangeUpiId: (val: string) => void;
  bankAccountNumber: string;
  onChangeBankAccountNumber: (val: string) => void;
  bankIfscCode: string;
  onChangeBankIfscCode: (val: string) => void;
  bankName: string;
  onChangeBankName: (val: string) => void;
}

export const SupplierPaymentQrBox: React.FC<SupplierPaymentQrBoxProps> = ({
  supplierName,
  amount,
  upiId,
  onChangeUpiId,
  bankAccountNumber,
  onChangeBankAccountNumber,
  bankIfscCode,
  onChangeBankIfscCode,
  bankName,
  onChangeBankName,
}) => {
  const [mode, setMode] = useState<'UPI' | 'BANK'>(
    upiId.trim() || !bankAccountNumber.trim() ? 'UPI' : 'BANK'
  );

  const resolvedVpa = resolveVpaFromDetails({
    upiId: mode === 'UPI' ? upiId : undefined,
    bankAccountNumber: mode === 'BANK' ? bankAccountNumber : undefined,
    bankIfscCode: mode === 'BANK' ? bankIfscCode : undefined,
  });

  const qrUri = resolvedVpa
    ? buildQrCodeUrl(
        buildUpiIntentString({
          vpa: resolvedVpa,
          payeeName: supplierName || 'Supplier',
          amount: amount > 0 ? amount : undefined,
          note: `Payment to ${supplierName || 'Supplier'}`,
        }),
        200
      )
    : null;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Supplier UPI / Bank Payment Details</Text>
      <View style={styles.toggleRow}>
        <TouchableOpacity
          style={[styles.toggleBtn, mode === 'UPI' && styles.toggleBtnActive]}
          onPress={() => setMode('UPI')}
        >
          <Text style={[styles.toggleText, mode === 'UPI' && styles.toggleTextActive]}>
            UPI ID
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.toggleBtn, mode === 'BANK' && styles.toggleBtnActive]}
          onPress={() => setMode('BANK')}
        >
          <Text style={[styles.toggleText, mode === 'BANK' && styles.toggleTextActive]}>
            Bank Details
          </Text>
        </TouchableOpacity>
      </View>

      {mode === 'UPI' ? (
        <AppInput
          label="Supplier UPI ID"
          placeholder="e.g. mahavir@okaxis"
          value={upiId}
          onChangeText={onChangeUpiId}
          autoCapitalize="none"
        />
      ) : (
        <View>
          <AppInput
            label="Bank Account Number"
            placeholder="e.g. 123456789012"
            value={bankAccountNumber}
            onChangeText={onChangeBankAccountNumber}
            keyboardType="number-pad"
          />
          <AppInput
            label="IFSC Code"
            placeholder="e.g. SBIN0001234"
            value={bankIfscCode}
            onChangeText={(t) => onChangeBankIfscCode(t.toUpperCase())}
            autoCapitalize="characters"
          />
          <AppInput
            label="Bank Name (Optional)"
            placeholder="e.g. State Bank of India"
            value={bankName}
            onChangeText={onChangeBankName}
          />
        </View>
      )}

      {qrUri ? (
        <View style={styles.qrCard}>
          <Text style={styles.qrLabel}>
            Scan to Pay {supplierName || 'Supplier'}
            {amount > 0 ? ` • ₹${amount.toLocaleString('en-IN')}` : ''}
          </Text>
          <Image source={{ uri: qrUri }} style={styles.qrImage} resizeMode="contain" />
          <Text style={styles.vpaText}>{resolvedVpa}</Text>
        </View>
      ) : (
        <Text style={styles.hintText}>
          Enter {mode === 'UPI' ? 'Supplier UPI ID' : 'Account Number & IFSC'} to generate a live UPI QR code.
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  toggleBtnActive: {
    backgroundColor: '#EEF2FF',
    borderColor: colors.primary,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  toggleTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  qrCard: {
    marginTop: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  qrLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  qrImage: {
    width: 180,
    height: 180,
  },
  vpaText: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 6,
  },
  hintText: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 4,
  },
});
