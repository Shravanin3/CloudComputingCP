import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { AppInput } from '../common/AppInput';
import { AppButton } from '../common/AppButton';
import { SupplierPaymentQrBox } from './SupplierPaymentQrBox';
import { getProducts } from '../../services/products/productService';
import { Product } from '../../types/product';
import { BillItemInput } from '../../types/supplier';
import { colors } from '../../constants/colors';

export interface BillCartItem extends BillItemInput {
  productName: string;
}

export interface PurchaseBillFormResult {
  billDate: string;
  paymentMethod: 'CASH' | 'UPI' | 'CREDIT';
  paidAmount: number;
  notes?: string;
  items: BillItemInput[];
  upiId?: string;
  bankAccountNumber?: string;
  bankIfscCode?: string;
  bankName?: string;
}

interface PurchaseBillFormProps {
  supplierName: string;
  initialUpiId?: string;
  initialBankAccountNumber?: string;
  initialBankIfscCode?: string;
  initialBankName?: string;
  submitLabel?: string;
  loading?: boolean;
  onSubmit?: (data: PurchaseBillFormResult) => void;
  /** Controlled mode for AddSupplierScreen */
  onChangeState?: (state: {
    billDate: string;
    paymentMethod: 'CASH' | 'UPI' | 'CREDIT';
    paidAmount: string;
    items: BillCartItem[];
    upiId: string;
    bankAccountNumber: string;
    bankIfscCode: string;
    bankName: string;
  }) => void;
}

const todayIso = () => new Date().toISOString().split('T')[0];

export const PurchaseBillForm: React.FC<PurchaseBillFormProps> = ({
  supplierName,
  initialUpiId = '',
  initialBankAccountNumber = '',
  initialBankIfscCode = '',
  initialBankName = '',
  submitLabel = 'Save Bill',
  loading = false,
  onSubmit,
  onChangeState,
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [items, setItems] = useState<BillCartItem[]>([]);
  const [billDate, setBillDate] = useState(todayIso());
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CREDIT'>('CREDIT');
  const [paidAmount, setPaidAmount] = useState('');
  const [notes, setNotes] = useState('');

  const [upiId, setUpiId] = useState(initialUpiId);
  const [bankAccountNumber, setBankAccountNumber] = useState(initialBankAccountNumber);
  const [bankIfscCode, setBankIfscCode] = useState(initialBankIfscCode);
  const [bankName, setBankName] = useState(initialBankName);

  useEffect(() => {
    getProducts()
      .then((list) => setProducts(list.filter((p) => p.isActive !== false)))
      .catch(() => {});
  }, []);

  const totalAmount = items.reduce((sum, i) => sum + i.quantity * i.unitCost, 0);

  useEffect(() => {
    if (paymentMethod === 'CASH' || paymentMethod === 'UPI') {
      setPaidAmount(totalAmount > 0 ? totalAmount.toString() : '');
    } else {
      setPaidAmount('0');
    }
  }, [paymentMethod, totalAmount]);

  useEffect(() => {
    onChangeState?.({
      billDate,
      paymentMethod,
      paidAmount,
      items,
      upiId,
      bankAccountNumber,
      bankIfscCode,
      bankName,
    });
  }, [billDate, paymentMethod, paidAmount, items, upiId, bankAccountNumber, bankIfscCode, bankName]);

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(productSearch.trim().toLowerCase())
  );

  const handleSelectProduct = (p: Product) => {
    setSelectedProduct(p);
    const defaultCost = Number(p.costPrice) || Number(p.sellingPrice) || 0;
    setUnitCost(defaultCost > 0 ? defaultCost.toString() : '');
  };

  const handleAddItem = () => {
    if (!selectedProduct) {
      Alert.alert('Select Product', 'Please select a product from the list first.');
      return;
    }
    const qty = parseInt(quantity, 10);
    const cost = Number(unitCost);
    if (!qty || qty <= 0) {
      Alert.alert('Invalid Quantity', 'Quantity must be at least 1.');
      return;
    }
    if (!cost || cost <= 0) {
      Alert.alert('Invalid Cost', 'Unit cost price must be greater than zero.');
      return;
    }

    setItems((prev) => {
      const existing = prev.find((i) => i.productId === selectedProduct.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === selectedProduct.id
            ? { ...i, quantity: i.quantity + qty, unitCost: cost }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: selectedProduct.id,
          productName: selectedProduct.name,
          quantity: qty,
          unitCost: cost,
        },
      ];
    });
    setSelectedProduct(null);
    setQuantity('1');
    setUnitCost('');
    setProductSearch('');
  };

  const handleRemoveItem = (productId: string) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  };

  const handleFormSubmit = () => {
    if (items.length === 0) {
      Alert.alert('No Products', 'Please add at least one product to the bill.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(billDate.trim())) {
      Alert.alert('Invalid Date', 'Please enter Bill Date in YYYY-MM-DD format.');
      return;
    }
    const resolvedPaid =
      paymentMethod === 'CREDIT' ? 0 : Math.min(totalAmount, Math.max(0, Number(paidAmount) || 0));

    onSubmit?.({
      billDate: billDate.trim(),
      paymentMethod,
      paidAmount: resolvedPaid,
      notes: notes.trim() || undefined,
      items: items.map(({ productId, quantity: q, unitCost: c }) => ({
        productId,
        quantity: q,
        unitCost: c,
      })),
      upiId: upiId.trim() || undefined,
      bankAccountNumber: bankAccountNumber.trim() || undefined,
      bankIfscCode: bankIfscCode.trim().toUpperCase() || undefined,
      bankName: bankName.trim() || undefined,
    });
  };

  const numericPaid =
    paymentMethod === 'CREDIT' ? 0 : Math.min(totalAmount, Math.max(0, Number(paidAmount) || 0));
  const pendingDue = Math.max(0, totalAmount - numericPaid);

  return (
    <View>
      <AppInput
        label="Date of Bill (YYYY-MM-DD) *"
        placeholder="YYYY-MM-DD"
        value={billDate}
        onChangeText={setBillDate}
      />

      {/* Product Selector */}
      <Text style={styles.sectionLabel}>Select Product & Quantity</Text>
      <AppInput
        label="Search Product"
        placeholder="Type product name..."
        value={productSearch}
        onChangeText={setProductSearch}
      />

      {filteredProducts.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginBottom: 10 }}
          contentContainerStyle={{ gap: 8 }}
        >
          {filteredProducts.slice(0, 15).map((p) => {
            const active = selectedProduct?.id === p.id;
            return (
              <TouchableOpacity
                key={p.id}
                onPress={() => handleSelectProduct(p)}
                style={[styles.productChip, active && styles.productChipActive]}
              >
                <Text style={[styles.productChipName, active && styles.productChipTextActive]}>
                  {p.name}
                </Text>
                <Text style={styles.productChipMeta}>
                  Cost: ₹{Number(p.costPrice) || 0}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {selectedProduct && (
        <View style={styles.selectedBox}>
          <Text style={styles.selectedTitle}>Selected: {selectedProduct.name}</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <AppInput
                label="Quantity *"
                value={quantity}
                onChangeText={setQuantity}
                keyboardType="number-pad"
                placeholder="1"
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppInput
                label="Unit Cost (₹) *"
                value={unitCost}
                onChangeText={setUnitCost}
                keyboardType="numeric"
                placeholder="0"
              />
            </View>
          </View>
          <AppButton title="+ Add Product to Bill" size="sm" onPress={handleAddItem} />
        </View>
      )}

      {/* Added Bill Items */}
      {items.length > 0 && (
        <View style={styles.cartBox}>
          <Text style={styles.cartHeader}>Bill Items ({items.length})</Text>
          {items.map((item) => (
            <View key={item.productId} style={styles.cartRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cartItemName}>{item.productName}</Text>
                <Text style={styles.cartItemSub}>
                  {item.quantity} × ₹{item.unitCost} = ₹{(item.quantity * item.unitCost).toLocaleString('en-IN')}
                </Text>
              </View>
              <TouchableOpacity onPress={() => handleRemoveItem(item.productId)}>
                <Text style={styles.removeBtn}>Remove</Text>
              </TouchableOpacity>
            </View>
          ))}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Bill Total</Text>
            <Text style={styles.totalValue}>₹{totalAmount.toLocaleString('en-IN')}</Text>
          </View>
        </View>
      )}

      {/* Payment Method */}
      <Text style={styles.sectionLabel}>Payment Mode</Text>
      <View style={styles.methodRow}>
        {(['CREDIT', 'CASH', 'UPI'] as const).map((m) => {
          const active = paymentMethod === m;
          return (
            <TouchableOpacity
              key={m}
              onPress={() => setPaymentMethod(m)}
              style={[styles.methodChip, active && styles.methodChipActive]}
            >
              <Text style={[styles.methodText, active && styles.methodTextActive]}>
                {m === 'CREDIT' ? '🕒 Credit' : m === 'CASH' ? '💵 Cash' : '📱 UPI / Bank'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {(paymentMethod === 'CASH' || paymentMethod === 'UPI') && (
        <View style={{ marginTop: 10 }}>
          <AppInput
            label="Amount Paid to Vendor (₹)"
            value={paidAmount}
            onChangeText={setPaidAmount}
            keyboardType="numeric"
            placeholder={totalAmount.toString()}
          />
          {totalAmount > 0 && (
            <Text style={styles.dueNote}>
              Remaining Payable Added to Vendor Debt: ₹{pendingDue.toLocaleString('en-IN')}
            </Text>
          )}
        </View>
      )}

      {paymentMethod === 'UPI' && (
        <SupplierPaymentQrBox
          supplierName={supplierName}
          amount={numericPaid || totalAmount}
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

      <View style={styles.expenseBanner}>
        <Text style={styles.expenseBannerText}>
          ℹ️ Ordered products will automatically restock Inventory and be recorded in Expenses.
        </Text>
      </View>

      {onSubmit && (
        <View style={{ marginTop: 12 }}>
          <AppInput
            label="Bill Notes (Optional)"
            placeholder="e.g. Invoice #104"
            value={notes}
            onChangeText={setNotes}
          />
          <AppButton
            title={submitLabel}
            variant="primary"
            loading={loading}
            onPress={handleFormSubmit}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 8,
    marginBottom: 6,
  },
  productChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  productChipActive: {
    backgroundColor: '#EEF2FF',
    borderColor: colors.primary,
  },
  productChipName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  productChipTextActive: {
    color: colors.primary,
  },
  productChipMeta: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  selectedBox: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  selectedTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  cartBox: {
    marginVertical: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cartHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cartItemName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  cartItemSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  removeBtn: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '700',
    paddingLeft: 8,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 6,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.primary,
  },
  methodRow: {
    flexDirection: 'row',
    gap: 8,
  },
  methodChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  methodChipActive: {
    backgroundColor: '#EEF2FF',
    borderColor: colors.primary,
  },
  methodText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  methodTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  dueNote: {
    fontSize: 12,
    color: '#B45309',
    fontWeight: '600',
    marginTop: -4,
    marginBottom: 6,
  },
  expenseBanner: {
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  expenseBannerText: {
    fontSize: 11.5,
    color: '#065F46',
    fontWeight: '600',
  },
});
