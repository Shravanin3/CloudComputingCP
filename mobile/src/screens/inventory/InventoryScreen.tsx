import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  TextInput,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { ScreenContainer } from '../../components/common/ScreenContainer';
import { AppCard } from '../../components/common/AppCard';
import { AppButton } from '../../components/common/AppButton';
import { LoadingState } from '../../components/common/LoadingState';
import { EmptyState } from '../../components/common/EmptyState';
import { getInventory, restockInventory } from '../../services/inventory/inventoryService';
import { getSuppliers, createPurchaseBill } from '../../services/suppliers/supplierService';
import { Inventory } from '../../types/inventory';
import { Supplier } from '../../types/supplier';
import { colors } from '../../constants/colors';

const LOW_STOCK_THRESHOLD = 5;

export const InventoryScreen = () => {
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filterLowStock, setFilterLowStock] = useState(false);

  const [restockItemId, setRestockItemId] = useState<string | null>(null);
  const [restockQty, setRestockQty] = useState('10');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [restockUnitCost, setRestockUnitCost] = useState('');
  const [restockBillDate, setRestockBillDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [restockPaymentMethod, setRestockPaymentMethod] = useState<'CREDIT' | 'CASH' | 'UPI'>('CREDIT');
  const [submitting, setSubmitting] = useState(false);

  const fetchInventory = async () => {
    try {
      const [data, supList] = await Promise.all([getInventory(), getSuppliers()]);
      setInventory(data);
      setSuppliers(supList);
    } catch (e) {
      console.log('Error fetching inventory:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchInventory();
    }, [])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchInventory();
  };

  const handleRestock = async (productId: string, quantity?: number) => {
    const qty = quantity !== undefined ? quantity : parseInt(restockQty, 10);
    if (!qty || qty <= 0) {
      Alert.alert('Invalid Quantity', 'Please enter a valid positive number.');
      return;
    }
    setSubmitting(true);
    try {
      if (selectedSupplierId) {
        const cost = Number(restockUnitCost);
        if (!cost || cost <= 0) {
          Alert.alert('Invalid Unit Cost', 'Please enter a valid positive unit cost.');
          setSubmitting(false);
          return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(restockBillDate.trim())) {
          Alert.alert('Invalid Date', 'Please enter Bill Date in YYYY-MM-DD format.');
          setSubmitting(false);
          return;
        }
        const total = Math.round(qty * cost * 100) / 100;
        await createPurchaseBill({
          supplierId: selectedSupplierId,
          purchaseDate: restockBillDate.trim(),
          paymentMethod: restockPaymentMethod,
          paidAmount: restockPaymentMethod === 'CREDIT' ? 0 : total,
          items: [{ productId, quantity: qty, unitCost: cost }],
        });
        Alert.alert(
          'Restock & Bill Saved',
          `Added ${qty} units to stock, recorded ₹${total.toLocaleString('en-IN')} vendor bill, and logged Expense.`
        );
      } else {
        await restockInventory({ productId, quantityToAdd: qty });
        Alert.alert('Restock Successful', `Added ${qty} units to inventory stock.`);
      }
      setRestockItemId(null);
      setRestockQty('10');
      setSelectedSupplierId(null);
      fetchInventory();
    } catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || 'Failed to restock item';
      Alert.alert('Restock Error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingState message="Loading inventory tracker..." />;

  const filteredItems = inventory.filter((item) => {
    const name = item.product?.name?.toLowerCase() || '';
    const sku = item.product?.sku?.toLowerCase() || '';
    const q = search.toLowerCase();
    const matchesSearch = name.includes(q) || sku.includes(q);

    const stock = item.stockQuantity ?? item.stock ?? 0;
    const matchesLowStock = filterLowStock ? stock <= LOW_STOCK_THRESHOLD : true;

    return matchesSearch && matchesLowStock;
  });

  const lowStockTotal = inventory.filter(
    (i) => (i.stockQuantity ?? i.stock ?? 0) <= LOW_STOCK_THRESHOLD
  ).length;

  return (
    <ScreenContainer style={{ padding: 16 }}>
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.title}>Inventory Management</Text>
        <Text style={styles.subtitle}>
          {inventory.length} total products • {lowStockTotal} items low stock
        </Text>
      </View>

      {/* SEARCH AND FILTER BAR */}
      <View style={styles.searchBar}>
        <Text style={{ fontSize: 16, marginRight: 8 }}>🔍</Text>
        <TextInput
          placeholder="Search inventory items..."
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
          style={styles.searchInput}
        />
        {search ? (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Text style={{ color: colors.textMuted, fontSize: 16 }}>✕</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterChip, !filterLowStock && styles.filterChipActive]}
          onPress={() => setFilterLowStock(false)}
        >
          <Text
            style={[
              styles.filterChipText,
              !filterLowStock && styles.filterChipTextActive,
            ]}
          >
            All Items ({inventory.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterChip, filterLowStock && styles.filterChipActiveWarning]}
          onPress={() => setFilterLowStock(true)}
        >
          <Text
            style={[
              styles.filterChipText,
              filterLowStock && { color: '#B45309', fontWeight: '700' },
            ]}
          >
            ⚠️ Low Stock Only ({lowStockTotal})
          </Text>
        </TouchableOpacity>
      </View>

      {filteredItems.length === 0 ? (
        <EmptyState message="No matching inventory items." />
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item.productId}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={{ paddingBottom: 30 }}
          renderItem={({ item }) => {
            const stock = item.stockQuantity ?? item.stock ?? 0;
            const isLow = stock <= LOW_STOCK_THRESHOLD;
            const isRestocking = restockItemId === item.productId;

            return (
              <AppCard style={styles.itemCard}>
                <View style={styles.itemHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>
                      {item.product?.name || `Product (${item.productId.slice(0, 8)})`}
                    </Text>
                    {item.product?.sku && (
                      <Text style={styles.itemSku}>SKU: {item.product.sku}</Text>
                    )}
                    {item.product?.sellingPrice && (
                      <Text style={styles.itemPrice}>₹{item.product.sellingPrice}</Text>
                    )}
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <View
                      style={[
                        styles.stockBadge,
                        { backgroundColor: isLow ? colors.dangerBg : colors.successBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.stockBadgeText,
                          { color: isLow ? colors.danger : colors.success },
                        ]}
                      >
                        {stock} in stock
                      </Text>
                    </View>
                    {isLow && (
                      <Text style={styles.lowAlertText}>Reorder needed</Text>
                    )}
                  </View>
                </View>

                {/* RESTOCK ACCORDION BOX */}
                {isRestocking ? (
                  <View style={styles.restockBox}>
                    <Text style={styles.restockPrompt}>Select Vendor (creates Bill &amp; Expense):</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={{ marginBottom: 10 }}
                      contentContainerStyle={{ gap: 6 }}
                    >
                      <TouchableOpacity
                        style={[
                          styles.vendorChip,
                          selectedSupplierId === null && styles.vendorChipActive,
                        ]}
                        onPress={() => setSelectedSupplierId(null)}
                      >
                        <Text
                          style={[
                            styles.vendorChipText,
                            selectedSupplierId === null && styles.vendorChipTextActive,
                          ]}
                        >
                          Manual Only
                        </Text>
                      </TouchableOpacity>
                      {suppliers.map((sup) => {
                        const active = selectedSupplierId === sup.id;
                        return (
                          <TouchableOpacity
                            key={sup.id}
                            style={[styles.vendorChip, active && styles.vendorChipActive]}
                            onPress={() => setSelectedSupplierId(sup.id)}
                          >
                            <Text
                              style={[
                                styles.vendorChipText,
                                active && styles.vendorChipTextActive,
                              ]}
                            >
                              {sup.name}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>

                    <Text style={styles.restockPrompt}>Add Units to Stock:</Text>

                    {/* Quick increment buttons */}
                    <View style={styles.quickQtyRow}>
                      {[5, 10, 25, 50].map((num) => (
                        <TouchableOpacity
                          key={num}
                          style={styles.quickQtyBtn}
                          onPress={() => setRestockQty(num.toString())}
                        >
                          <Text style={styles.quickQtyText}>+{num}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {selectedSupplierId && (
                      <View style={{ marginBottom: 8 }}>
                        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.miniLabel}>Unit Cost (₹)</Text>
                            <TextInput
                              value={restockUnitCost}
                              onChangeText={setRestockUnitCost}
                              keyboardType="numeric"
                              placeholder="Cost"
                              style={styles.restockInput}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.miniLabel}>Bill Date</Text>
                            <TextInput
                              value={restockBillDate}
                              onChangeText={setRestockBillDate}
                              placeholder="YYYY-MM-DD"
                              style={styles.restockInput}
                            />
                          </View>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          {(['CREDIT', 'CASH', 'UPI'] as const).map((pm) => {
                            const active = restockPaymentMethod === pm;
                            return (
                              <TouchableOpacity
                                key={pm}
                                onPress={() => setRestockPaymentMethod(pm)}
                                style={[styles.vendorChip, active && styles.vendorChipActive]}
                              >
                                <Text
                                  style={[
                                    styles.vendorChipText,
                                    active && styles.vendorChipTextActive,
                                  ]}
                                >
                                  {pm}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>
                    )}

                    <View style={styles.restockInputRow}>
                      <TextInput
                        value={restockQty}
                        onChangeText={setRestockQty}
                        keyboardType="numeric"
                        placeholder="Quantity"
                        style={styles.restockInput}
                      />
                      <AppButton
                        title="Cancel"
                        variant="outline"
                        size="sm"
                        onPress={() => setRestockItemId(null)}
                        style={{ marginRight: 8, paddingHorizontal: 12 }}
                      />
                      <AppButton
                        title={
                          submitting
                            ? 'Saving...'
                            : selectedSupplierId
                            ? 'Add & Log Bill'
                            : 'Add Stock'
                        }
                        size="sm"
                        variant="success"
                        onPress={() => handleRestock(item.productId)}
                        disabled={submitting}
                        loading={submitting}
                      />
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.restockTrigger}
                    onPress={() => {
                      setRestockItemId(item.productId);
                      setRestockQty('10');
                      setRestockUnitCost(
                        String(Number(item.product?.costPrice) || Number(item.product?.sellingPrice) || '')
                      );
                      setRestockBillDate(new Date().toISOString().split('T')[0]);
                    }}
                  >
                    <Text style={styles.restockTriggerText}>+ Restock Item</Text>
                  </TouchableOpacity>
                )}
              </AppCard>
            );
          }}
        />
      )}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  header: {
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
  },

  filterRow: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: 8,
  },
  filterChipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  filterChipActiveWarning: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warning,
  },
  filterChipText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },

  itemCard: {
    padding: 14,
    marginBottom: 10,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  itemSku: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  itemPrice: {
    fontSize: 13,
    color: colors.primary,
    fontWeight: '600',
    marginTop: 4,
  },
  stockBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  stockBadgeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  lowAlertText: {
    fontSize: 11,
    color: colors.danger,
    fontWeight: '600',
    marginTop: 3,
  },

  restockTrigger: {
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  restockTriggerText: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: 13,
  },

  restockBox: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  restockPrompt: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: 6,
  },
  quickQtyRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  quickQtyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    marginRight: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickQtyText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  restockInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  restockInput: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    backgroundColor: '#FFF',
    marginRight: 8,
  },
  vendorChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: colors.border,
  },
  vendorChipActive: {
    backgroundColor: '#EEF2FF',
    borderColor: colors.primary,
  },
  vendorChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  vendorChipTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  miniLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 3,
  },
});