import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  Alert,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Linking,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { ScreenContainer } from '../../components/common/ScreenContainer';
import { AppCard } from '../../components/common/AppCard';
import { AppInput } from '../../components/common/AppInput';
import { AppButton } from '../../components/common/AppButton';
import { SupplierPaymentQrBox } from '../../components/suppliers/SupplierPaymentQrBox';
import {
  PurchaseBillForm,
  PurchaseBillFormResult,
} from '../../components/suppliers/PurchaseBillForm';
import {
  recordPayment,
  getSupplierById,
  createPurchaseBill,
} from '../../services/suppliers/supplierService';
import { Supplier } from '../../types/supplier';
import { ROUTES } from '../../constants/routes';
import { colors } from '../../constants/colors';

export const SupplierDetailScreen = ({ route, navigation }: any) => {
  const initialSupplier: Supplier = route.params?.supplier;
  const [supplier, setSupplier] = useState<Supplier>(initialSupplier);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [submitting, setSubmitting] = useState(false);

  // UPI / Bank details for paying supplier
  const [upiId, setUpiId] = useState(initialSupplier?.upiId || '');
  const [bankAccountNumber, setBankAccountNumber] = useState(
    initialSupplier?.bankAccountNumber || ''
  );
  const [bankIfscCode, setBankIfscCode] = useState(initialSupplier?.bankIfscCode || '');
  const [bankName, setBankName] = useState(initialSupplier?.bankName || '');

  // Add New Bill toggle
  const [showAddBill, setShowAddBill] = useState(false);
  const [savingBill, setSavingBill] = useState(false);
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);

  const loadSupplierDetail = useCallback(async () => {
    const targetId = route.params?.supplier?.id || initialSupplier?.id;
    if (!targetId) return;
    try {
      const fresh = await getSupplierById(targetId);
      setSupplier(fresh);
      if (fresh.upiId) setUpiId(fresh.upiId);
      if (fresh.bankAccountNumber) setBankAccountNumber(fresh.bankAccountNumber);
      if (fresh.bankIfscCode) setBankIfscCode(fresh.bankIfscCode);
      if (fresh.bankName) setBankName(fresh.bankName);
    } catch {
      // Fallback to route param
    }
  }, [route.params?.supplier?.id, initialSupplier?.id]);

  useEffect(() => {
    if (route.params?.supplier) {
      setSupplier(route.params.supplier);
    }
  }, [route.params?.supplier]);

  useFocusEffect(
    useCallback(() => {
      loadSupplierDetail();
    }, [loadSupplierDetail])
  );

  const bills = supplier?.purchases || [];
  const totalBillsAmount = bills.reduce((sum, b) => sum + (Number(b.totalAmount) || 0), 0);
  const billsDue = bills.reduce(
    (sum, b) => sum + Math.max(0, (Number(b.totalAmount) || 0) - (Number(b.paidAmount) || 0)),
    0
  );
  const debt = Math.max(Number(supplier?.payableBalance) || 0, billsDue);

  const handlePayment = async () => {
    const amt = Number(paymentAmount);
    if (!amt || amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid positive payment amount.');
      return;
    }
    setSubmitting(true);
    try {
      await recordPayment(supplier.id, {
        amount: amt,
        paymentMethod,
        purchaseId: selectedBillId,
        ...(paymentMethod === 'UPI'
          ? {
              upiId: upiId.trim() || undefined,
              bankAccountNumber: bankAccountNumber.trim() || undefined,
              bankIfscCode: bankIfscCode.trim().toUpperCase() || undefined,
              bankName: bankName.trim() || undefined,
            }
          : {}),
      });
      const newDebt = Math.max(0, debt - amt);
      Alert.alert(
        'Payment Recorded',
        `Successfully paid ₹${amt.toLocaleString('en-IN')} via ${paymentMethod} to ${supplier.name}. Remaining payable: ₹${newDebt.toLocaleString('en-IN')}.`
      );
      setPaymentAmount('');
      setSelectedBillId(null);
      await loadSupplierDetail();
    } catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || 'Failed to record payment';
      Alert.alert('Error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddBill = async (billData: PurchaseBillFormResult) => {
    setSavingBill(true);
    try {
      await createPurchaseBill({
        supplierId: supplier.id,
        purchaseDate: billData.billDate,
        paymentMethod: billData.paymentMethod,
        paidAmount: billData.paidAmount,
        notes: billData.notes,
        items: billData.items,
      });
      Alert.alert(
        'Bill Saved',
        'New purchase bill recorded. Inventory restocked and Expense logged.'
      );
      setShowAddBill(false);
      await loadSupplierDetail();
    } catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || 'Failed to save purchase bill';
      Alert.alert('Error', msg);
    } finally {
      setSavingBill(false);
    }
  };

  const handleCall = () => {
    if (supplier?.phone) {
      Linking.openURL(`tel:${supplier.phone}`);
    }
  };

  return (
    <ScreenContainer style={{ padding: 16 }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        {/* Supplier Hero Card */}
        <AppCard style={styles.heroCard}>
          <View style={styles.heroHeader}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>
                {(supplier?.name || 'S').charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={styles.supplierName}>{supplier?.name}</Text>
              <Text style={styles.supplierPhone}>
                {supplier?.phone ? `📱 ${supplier.phone}` : 'No phone recorded'}
              </Text>
              <Text style={styles.supplierId}>
                Total of {bills.length} Bill{bills.length === 1 ? '' : 's'}: ₹
                {totalBillsAmount.toLocaleString('en-IN')}
              </Text>
            </View>
          </View>

          {/* Debt Status Banner */}
          <View
            style={[
              styles.debtBanner,
              debt > 0 ? styles.debtBannerDue : styles.debtBannerClear,
            ]}
          >
            <View>
              <Text
                style={[
                  styles.debtLabel,
                  debt > 0 ? { color: '#991B1B' } : { color: '#065F46' },
                ]}
              >
                {debt > 0 ? 'Pending Payable Debt' : 'Account Status'}
              </Text>
              <Text
                style={[
                  styles.debtAmount,
                  debt > 0 ? { color: '#DC2626' } : { color: '#047857' },
                ]}
              >
                {debt > 0 ? `₹${debt.toLocaleString('en-IN')}` : 'All Debts Settled ✓'}
              </Text>
            </View>
            <View
              style={[
                styles.statusPill,
                debt > 0 ? { backgroundColor: '#FEE2E2' } : { backgroundColor: '#A7F3D0' },
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  debt > 0 ? { color: '#991B1B' } : { color: '#064E3B' },
                ]}
              >
                {debt > 0 ? 'PAYABLE' : 'CLEAR'}
              </Text>
            </View>
          </View>

          {/* Quick Actions */}
          <View style={styles.heroActions}>
            {supplier?.phone ? (
              <TouchableOpacity style={styles.actionBtn} onPress={handleCall}>
                <Text style={styles.actionBtnText}>📞 Call</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[styles.actionBtn, styles.actionBtnPrimary]}
              onPress={() => setShowAddBill((v) => !v)}
            >
              <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>
                {showAddBill ? '✕ Close Bill Form' : '+ Add Bill (Another Date)'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => navigation.navigate(ROUTES.EDIT_SUPPLIER, { supplier })}
            >
              <Text style={styles.actionBtnText}>✏️ Edit</Text>
            </TouchableOpacity>
          </View>
        </AppCard>

        {/* Add Another Bill Form */}
        {showAddBill && (
          <AppCard style={styles.paymentCard}>
            <Text style={styles.sectionTitle}>Add New Purchase Bill</Text>
            <Text style={styles.sectionSubtitle}>
              Select bill date, products, quantities, and payment mode.
            </Text>
            <PurchaseBillForm
              supplierName={supplier?.name || 'Supplier'}
              initialUpiId={upiId}
              initialBankAccountNumber={bankAccountNumber}
              initialBankIfscCode={bankIfscCode}
              initialBankName={bankName}
              submitLabel="Save Purchase Bill"
              loading={savingBill}
              onSubmit={handleAddBill}
            />
          </AppCard>
        )}

        {/* Pay Supplier Card */}
        <AppCard style={styles.paymentCard}>
          <Text style={styles.sectionTitle}>Pay Supplier / Vendor</Text>
          <Text style={styles.sectionSubtitle}>
            {selectedBillId
              ? 'Paying towards selected bill (partial or full). Remaining bill balance & total debt will update.'
              : 'Pay full or partial amount via Cash or UPI QR. Updates bill balances & total debt.'}
          </Text>
          {selectedBillId && (
            <TouchableOpacity
              onPress={() => setSelectedBillId(null)}
              style={{ marginBottom: 10 }}
            >
              <Text style={{ fontSize: 12, color: colors.primary, fontWeight: '700' }}>
                ✕ Clear specific bill selection (apply to oldest due bill)
              </Text>
            </TouchableOpacity>
          )}

          {debt > 0 && (
            <View style={styles.presetsRow}>
              {[500, 1000, 2000].map((preset) => (
                <TouchableOpacity
                  key={preset}
                  style={styles.presetChip}
                  onPress={() => setPaymentAmount(preset.toString())}
                >
                  <Text style={styles.presetChipText}>+₹{preset}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={[styles.presetChip, styles.presetChipFull]}
                onPress={() => setPaymentAmount(debt.toString())}
              >
                <Text style={styles.presetChipFullText}>Full (₹{debt})</Text>
              </TouchableOpacity>
            </View>
          )}

          <AppInput
            label="Amount Paid to Vendor (₹) *"
            placeholder="e.g. 1000"
            value={paymentAmount}
            onChangeText={setPaymentAmount}
            keyboardType="numeric"
          />

          <Text style={styles.inputLabel}>Payment Method</Text>
          <View style={styles.methodRow}>
            {(['CASH', 'UPI'] as const).map((method) => {
              const active = paymentMethod === method;
              return (
                <TouchableOpacity
                  key={method}
                  onPress={() => setPaymentMethod(method)}
                  style={[
                    styles.methodChip,
                    active ? styles.methodChipActive : styles.methodChipInactive,
                  ]}
                >
                  <Text
                    style={[
                      styles.methodChipText,
                      active ? styles.methodChipTextActive : styles.methodChipTextInactive,
                    ]}
                  >
                    {method === 'CASH' ? '💵 Cash Paid' : '📱 UPI / Bank QR'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {paymentMethod === 'UPI' && (
            <SupplierPaymentQrBox
              supplierName={supplier?.name || 'Supplier'}
              amount={Number(paymentAmount) || 0}
              upiId={upiId}
              onChangeUpiId={setUpiId}
              bankAccountNumber={bankAccountNumber}
              onChangeBankAccountNumber={setBankAccountNumber}
              bankIfscCode={bankIfscCode}
              onChangeBankIfscCode={setBankIfscCode}
              bankName={bankName}
              onChangeBankName={setBankName}
            />
          )}

          <View style={{ marginTop: 16 }}>
            <AppButton
              title="Record Payment to Supplier"
              variant="primary"
              loading={submitting}
              onPress={handlePayment}
            />
          </View>
        </AppCard>

        {/* Purchase Bills History */}
        <AppCard style={styles.paymentCard}>
          <Text style={styles.sectionTitle}>Purchase Bills History ({bills.length})</Text>
          <Text style={styles.sectionSubtitle}>
            Total of all bills: ₹{totalBillsAmount.toLocaleString('en-IN')}
          </Text>

          {bills.length === 0 ? (
            <Text style={styles.emptyBills}>No purchase bills recorded for this vendor yet.</Text>
          ) : (
            bills.map((bill) => {
              const billTotal = Number(bill.totalAmount) || 0;
              const billPaid = Number(bill.paidAmount) || 0;
              const billRemaining = Math.max(0, billTotal - billPaid);
              const billDateStr = bill.purchaseDate
                ? new Date(bill.purchaseDate).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })
                : 'N/A';

              return (
                <View key={bill.id} style={styles.billCard}>
                  <View style={styles.billHeader}>
                    <Text style={styles.billDate}>📅 {billDateStr}</Text>
                    <View style={styles.billBadge}>
                      <Text style={styles.billBadgeText}>{bill.paymentMethod || 'CREDIT'}</Text>
                    </View>
                  </View>

                  {(bill.purchaseItems || []).map((item) => (
                    <Text key={item.id} style={styles.billItemLine}>
                      • {item.product?.name || 'Product'} — {item.quantity} × ₹
                      {Number(item.unitCost).toLocaleString('en-IN')} = ₹
                      {Number(item.lineTotal).toLocaleString('en-IN')}
                    </Text>
                  ))}

                  <View style={styles.billFooter}>
                    <View>
                      <Text style={styles.billPaidText}>
                        Paid: ₹{billPaid.toLocaleString('en-IN')}
                      </Text>
                      <Text
                        style={[
                          styles.billRemainingText,
                          { color: billRemaining > 0 ? '#DC2626' : '#047857' },
                        ]}
                      >
                        {billRemaining > 0
                          ? `Remaining: ₹${billRemaining.toLocaleString('en-IN')}`
                          : 'Settled ✓'}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.billTotalText}>
                        Bill Total: ₹{billTotal.toLocaleString('en-IN')}
                      </Text>
                      {billRemaining > 0 && (
                        <TouchableOpacity
                          style={styles.payBillBtn}
                          onPress={() => {
                            setSelectedBillId(bill.id);
                            setPaymentAmount(billRemaining.toString());
                          }}
                        >
                          <Text style={styles.payBillBtnText}>Pay This Bill</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </AppCard>

        <View style={{ marginTop: 14 }}>
          <AppButton
            title="← Back to Suppliers"
            variant="secondary"
            onPress={() => navigation.goBack()}
          />
        </View>
      </ScrollView>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  heroCard: { padding: 16, marginBottom: 14 },
  heroHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '800', color: colors.primary },
  supplierName: { fontSize: 18, fontWeight: '800', color: colors.textPrimary },
  supplierPhone: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  supplierId: { fontSize: 12, fontWeight: '700', color: colors.primary, marginTop: 3 },
  debtBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: 10,
    marginBottom: 14,
  },
  debtBannerDue: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' },
  debtBannerClear: { backgroundColor: '#D1FAE5', borderWidth: 1, borderColor: '#A7F3D0' },
  debtLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  debtAmount: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  heroActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  actionBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  actionBtnPrimary: {
    backgroundColor: colors.primary,
  },
  actionBtnText: { fontSize: 12.5, fontWeight: '700', color: colors.textPrimary },
  paymentCard: { padding: 16, marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
  sectionSubtitle: { fontSize: 12.5, color: colors.textSecondary, marginTop: 2, marginBottom: 12 },
  presetsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#EEF2FF',
  },
  presetChipText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  presetChipFull: { backgroundColor: '#D1FAE5' },
  presetChipFullText: { fontSize: 12, fontWeight: '700', color: '#065F46' },
  inputLabel: { fontSize: 13, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  methodRow: { flexDirection: 'row', gap: 10 },
  methodChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
  },
  methodChipActive: { backgroundColor: '#EEF2FF', borderColor: colors.primary },
  methodChipInactive: { backgroundColor: '#FFFFFF', borderColor: '#CBD5E1' },
  methodChipText: { fontSize: 13, fontWeight: '700' },
  methodChipTextActive: { color: colors.primary },
  methodChipTextInactive: { color: colors.textSecondary },
  emptyBills: { fontSize: 13, color: colors.textMuted, fontStyle: 'italic' },
  billCard: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  billHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  billDate: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  billBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#E0E7FF',
  },
  billBadgeText: { fontSize: 11, fontWeight: '700', color: colors.primary },
  billItemLine: { fontSize: 12.5, color: colors.textSecondary, marginVertical: 2 },
  billFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  billPaidText: { fontSize: 12, fontWeight: '600', color: '#047857' },
  billRemainingText: { fontSize: 12.5, fontWeight: '800', marginTop: 2 },
  billTotalText: { fontSize: 13, fontWeight: '800', color: colors.textPrimary },
  payBillBtn: {
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: colors.primary,
  },
  payBillBtnText: { fontSize: 11, fontWeight: '700', color: colors.primary },
});
