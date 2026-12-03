import React, { useState } from 'react';
import { View, Text, Alert, StyleSheet, ScrollView } from 'react-native';
import { ScreenContainer } from '../../components/common/ScreenContainer';
import { AppCard } from '../../components/common/AppCard';
import { AppInput } from '../../components/common/AppInput';
import { AppButton } from '../../components/common/AppButton';
import {
  PurchaseBillForm,
  BillCartItem,
} from '../../components/suppliers/PurchaseBillForm';
import { createSupplier } from '../../services/suppliers/supplierService';
import { colors } from '../../constants/colors';

export const AddSupplierScreen = ({ navigation }: any) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  const [billState, setBillState] = useState<{
    billDate: string;
    paymentMethod: 'CASH' | 'UPI' | 'CREDIT';
    paidAmount: string;
    items: BillCartItem[];
    upiId: string;
    bankAccountNumber: string;
    bankIfscCode: string;
    bankName: string;
  }>({
    billDate: new Date().toISOString().split('T')[0],
    paymentMethod: 'CREDIT',
    paidAmount: '0',
    items: [],
    upiId: '',
    bankAccountNumber: '',
    bankIfscCode: '',
    bankName: '',
  });

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Required Field', 'Supplier / Firm name is required.');
      return;
    }

    if (billState.items.length > 0 && !/^\d{4}-\d{2}-\d{2}$/.test(billState.billDate.trim())) {
      Alert.alert('Invalid Date', 'Please enter Date of Bill in YYYY-MM-DD format.');
      return;
    }

    const billTotal = billState.items.reduce((s, i) => s + i.quantity * i.unitCost, 0);
    const resolvedPaid =
      billState.paymentMethod === 'CREDIT'
        ? 0
        : Math.min(billTotal, Math.max(0, Number(billState.paidAmount) || 0));

    setLoading(true);
    try {
      await createSupplier({
        name: name.trim(),
        phone: phone.trim() || undefined,
        upiId: billState.upiId.trim() || undefined,
        bankAccountNumber: billState.bankAccountNumber.trim() || undefined,
        bankIfscCode: billState.bankIfscCode.trim().toUpperCase() || undefined,
        bankName: billState.bankName.trim() || undefined,
        ...(billState.items.length > 0
          ? {
              initialBill: {
                billDate: billState.billDate.trim(),
                paymentMethod: billState.paymentMethod,
                paidAmount: resolvedPaid,
                items: billState.items.map(({ productId, quantity, unitCost }) => ({
                  productId,
                  quantity,
                  unitCost,
                })),
              },
            }
          : {}),
      });
      Alert.alert(
        'Success',
        billState.items.length > 0
          ? `Supplier "${name}" and purchase bill (₹${billTotal.toLocaleString('en-IN')}) saved. Inventory & Expenses updated.`
          : `Supplier "${name}" has been registered in Accounts Payable.`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || 'Failed to save supplier';
      Alert.alert('Error', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer style={{ padding: 16 }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        <AppCard style={styles.card}>
          <Text style={styles.heading}>Register Vendor / Supplier</Text>
          <Text style={styles.subheading}>
            Enter vendor details and optionally record their first purchase bill with products &amp; quantities.
          </Text>

          <AppInput
            label="Supplier / Firm Name *"
            placeholder="e.g. Mahavir Wholesalers & Distributors"
            value={name}
            onChangeText={setName}
          />

          <AppInput
            label="Phone Number"
            placeholder="e.g. 9876543210"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />

          <View style={styles.divider} />
          <Text style={styles.billTitle}>Purchase Bill Details (Products &amp; Date)</Text>

          <PurchaseBillForm
            supplierName={name || 'Supplier'}
            onChangeState={setBillState}
          />

          <View style={{ marginTop: 16 }}>
            <AppButton
              title="Save Supplier & Bill"
              variant="primary"
              loading={loading}
              onPress={handleSave}
            />
          </View>

          <View style={{ marginTop: 8 }}>
            <AppButton
              title="Cancel"
              variant="subtle"
              onPress={() => navigation.goBack()}
              disabled={loading}
            />
          </View>
        </AppCard>
      </ScrollView>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 18,
  },
  heading: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  subheading: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 4,
    marginBottom: 16,
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 14,
  },
  billTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 8,
  },
});
