import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { ScreenContainer } from '../../components/common/ScreenContainer';
import { AppCard } from '../../components/common/AppCard';
import { AppButton } from '../../components/common/AppButton';
import { useAuth } from '../../navigation/AuthContext';
import { updatePaymentQrApi } from '../../services/auth/authService';
import { PaymentQrMode } from '../../types/auth';
import { colors } from '../../constants/colors';
import { pickQrImageAsDataUri } from '../../utils/imagePicker';
import {
  isValidUpiId,
  isValidIfsc,
  isValidAccountNumber,
  buildUpiIntentString,
  buildQrCodeUrl,
} from '../../utils/upiQr';

export const PaymentQrSettingsScreen = ({ navigation }: any) => {
  const { user, tenant, updateTenant } = useAuth();

  const canManage =
    !user?.role ||
    ['owner', 'admin'].includes(user.role.toLowerCase());

  const [mode, setMode] = useState<PaymentQrMode>(tenant?.paymentQrMode || 'GENERATED');

  // Generated QR (UPI / Banking) state
  const [upiId, setUpiId] = useState(tenant?.upiId || '');
  const [upiPayeeName, setUpiPayeeName] = useState(
    tenant?.upiPayeeName || tenant?.shopName || ''
  );
  const [bankName, setBankName] = useState(tenant?.bankName || '');
  const [bankAccountNumber, setBankAccountNumber] = useState(
    tenant?.bankAccountNumber || ''
  );
  const [bankIfscCode, setBankIfscCode] = useState(tenant?.bankIfscCode || '');

  // Uploaded QR image state
  const [pickedBase64, setPickedBase64] = useState<string | null>(null);
  const [pickedFileName, setPickedFileName] = useState<string | null>(null);
  const [customImageUrlInput, setCustomImageUrlInput] = useState(
    tenant?.qrImageUrl && !tenant.qrImageUrl.startsWith('data:')
      ? tenant.qrImageUrl
      : ''
  );
  const [removeQrImage, setRemoveQrImage] = useState(false);

  const [pickingImage, setPickingImage] = useState(false);
  const [saving, setSaving] = useState(false);

  // Determine the active preview image for Uploaded mode
  const effectiveUploadedImageUri = useMemo(() => {
    if (removeQrImage) return null;
    if (pickedBase64) return pickedBase64;
    if (customImageUrlInput.trim()) return customImageUrlInput.trim();
    return tenant?.qrImageUrl || null;
  }, [removeQrImage, pickedBase64, customImageUrlInput, tenant?.qrImageUrl]);

  // Compute live VPA & preview QR for Generated mode
  const generatedPreview = useMemo(() => {
    const trimmedUpi = upiId.trim();
    const trimmedAcc = bankAccountNumber.trim();
    const trimmedIfsc = bankIfscCode.trim().toUpperCase();

    let vpa = '';
    if (trimmedUpi && isValidUpiId(trimmedUpi)) {
      vpa = trimmedUpi;
    } else if (
      trimmedAcc &&
      trimmedIfsc &&
      isValidAccountNumber(trimmedAcc) &&
      isValidIfsc(trimmedIfsc)
    ) {
      vpa = `${trimmedAcc}@${trimmedIfsc}.ifsc.npci`;
    }

    if (!vpa) {
      return { vpa: '', qrUrl: '' };
    }

    const payee = upiPayeeName.trim() || tenant?.shopName || 'Merchant';
    const intent = buildUpiIntentString({
      vpa,
      payeeName: payee,
      note: `Payment to ${payee}`,
    });

    return {
      vpa,
      qrUrl: buildQrCodeUrl(intent, 220),
    };
  }, [upiId, upiPayeeName, bankAccountNumber, bankIfscCode, tenant?.shopName]);

  const handlePickImage = async () => {
    if (!canManage) return;
    setPickingImage(true);
    try {
      const picked = await pickQrImageAsDataUri();
      if (picked) {
        setPickedBase64(picked.dataUri);
        setPickedFileName(picked.fileName);
        setCustomImageUrlInput('');
        setRemoveQrImage(false);
      }
    } catch (err: any) {
      Alert.alert('Image Upload Error', err?.message || 'Could not select QR image');
    } finally {
      setPickingImage(false);
    }
  };

  const handleRemoveImage = () => {
    setPickedBase64(null);
    setPickedFileName(null);
    setCustomImageUrlInput('');
    setRemoveQrImage(true);
  };

  const handleSave = async () => {
    if (!canManage) {
      Alert.alert('Permission Required', 'Only Store Owner or Admin can modify payment QR settings.');
      return;
    }

    const trimmedUpi = upiId.trim();
    const trimmedAcc = bankAccountNumber.trim();
    const trimmedIfsc = bankIfscCode.trim().toUpperCase();
    const trimmedBankName = bankName.trim();
    const trimmedPayee = upiPayeeName.trim();
    const trimmedUrlInput = customImageUrlInput.trim();

    if (trimmedUpi && !isValidUpiId(trimmedUpi)) {
      Alert.alert('Invalid UPI ID', 'Please enter a valid UPI ID (e.g. shopname@okicici).');
      return;
    }

    if ((trimmedAcc && !trimmedIfsc) || (!trimmedAcc && trimmedIfsc)) {
      Alert.alert(
        'Incomplete Bank Details',
        'Please enter both Bank Account Number and IFSC Code.'
      );
      return;
    }

    if (trimmedAcc && !isValidAccountNumber(trimmedAcc)) {
      Alert.alert('Invalid Account Number', 'Bank account number must be 9 to 18 digits.');
      return;
    }

    if (trimmedIfsc && !isValidIfsc(trimmedIfsc)) {
      Alert.alert('Invalid IFSC Code', 'Please enter a valid 11-character IFSC (e.g. HDFC0001234).');
      return;
    }

    if (mode === 'GENERATED') {
      if (!trimmedUpi && !(trimmedAcc && trimmedIfsc)) {
        Alert.alert(
          'Missing Payment Details',
          'Enter your UPI ID or complete Bank Account & IFSC details to generate your shop QR code.'
        );
        return;
      }
    }

    if (mode === 'UPLOADED' && !effectiveUploadedImageUri) {
      Alert.alert(
        'QR Image Required',
        'Please upload a QR code image or paste an image URL before saving Upload QR mode.'
      );
      return;
    }

    setSaving(true);
    try {
      const updatedTenant = await updatePaymentQrApi({
        paymentQrMode: mode,
        upiId: trimmedUpi || null,
        upiPayeeName: trimmedPayee || null,
        bankAccountNumber: trimmedAcc || null,
        bankIfscCode: trimmedIfsc || null,
        bankName: trimmedBankName || null,
        qrImageBase64: pickedBase64 || undefined,
        qrImageUrl: !pickedBase64 && trimmedUrlInput ? trimmedUrlInput : undefined,
        removeQrImage: removeQrImage && !pickedBase64 && !trimmedUrlInput ? true : undefined,
      });

      updateTenant(updatedTenant);
      Alert.alert(
        'Saved!',
        mode === 'UPLOADED'
          ? 'Your custom QR code image is now active for POS payments.'
          : 'Your generated UPI QR code is now active for POS payments.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.details?.[0]?.message ||
        err?.message ||
        'Failed to save payment QR settings';
      Alert.alert('Save Failed', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer style={{ padding: 16 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 36 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.pageTitle}>Shop Payment QR Setup</Text>
        <Text style={styles.pageSub}>
          Choose how customers pay {tenant?.shopName || 'your store'} at checkout. Both options
          are stored separately so you can switch anytime.
        </Text>

        {!canManage && (
          <View style={styles.readOnlyBanner}>
            <Text style={styles.readOnlyText}>
              🔒 View only: Only a Store Owner or Admin can edit payment QR details.
            </Text>
          </View>
        )}

        {/* Option Switcher */}
        <View style={styles.modeTabs}>
          <TouchableOpacity
            style={[styles.modeTab, mode === 'GENERATED' && styles.modeTabActive]}
            onPress={() => setMode('GENERATED')}
          >
            <Text
              style={[styles.modeTabTitle, mode === 'GENERATED' && styles.modeTabTitleActive]}
            >
              ⚡ Generate from UPI / Bank
            </Text>
            <Text style={styles.modeTabDesc}>Auto-fills exact bill ₹</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.modeTab, mode === 'UPLOADED' && styles.modeTabActive]}
            onPress={() => setMode('UPLOADED')}
          >
            <Text
              style={[styles.modeTabTitle, mode === 'UPLOADED' && styles.modeTabTitleActive]}
            >
              🖼️ Upload QR Image
            </Text>
            <Text style={styles.modeTabDesc}>Use GPay / PhonePe / Bank QR</Text>
          </TouchableOpacity>
        </View>

        {/* OPTION 1: GENERATE FROM UPI / BANK DETAILS */}
        {mode === 'GENERATED' ? (
          <>
            <AppCard style={styles.card}>
              <Text style={styles.sectionTitle}>UPI & Payee Details</Text>

              <Text style={styles.label}>UPI ID (VPA) *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. ganeshkirana@okicici or 9876543210@ybl"
                placeholderTextColor={colors.textMuted}
                value={upiId}
                onChangeText={setUpiId}
                autoCapitalize="none"
                autoCorrect={false}
                editable={canManage}
              />

              <Text style={styles.label}>Payee / Business Display Name</Text>
              <TextInput
                style={styles.input}
                placeholder={tenant?.shopName || 'Account Holder / Shop Name'}
                placeholderTextColor={colors.textMuted}
                value={upiPayeeName}
                onChangeText={setUpiPayeeName}
                editable={canManage}
              />

              <View style={styles.divider} />
              <Text style={styles.sectionTitle}>Bank Account Details (Optional)</Text>
              <Text style={styles.helperText}>
                Add your bank details for settlement reference, or use Account + IFSC directly if
                you don&apos;t have a UPI ID yet.
              </Text>

              <Text style={styles.label}>Bank Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. HDFC Bank, SBI, ICICI Bank"
                placeholderTextColor={colors.textMuted}
                value={bankName}
                onChangeText={setBankName}
                editable={canManage}
              />

              <Text style={styles.label}>Bank Account Number</Text>
              <TextInput
                style={styles.input}
                placeholder="9 to 18 digit account number"
                placeholderTextColor={colors.textMuted}
                value={bankAccountNumber}
                onChangeText={setBankAccountNumber}
                keyboardType="numeric"
                editable={canManage}
              />

              <Text style={styles.label}>IFSC Code</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. HDFC0001234"
                placeholderTextColor={colors.textMuted}
                value={bankIfscCode}
                onChangeText={(txt) => setBankIfscCode(txt.toUpperCase())}
                autoCapitalize="characters"
                maxLength={11}
                editable={canManage}
              />
            </AppCard>

            {/* Live Generated QR Preview */}
            <AppCard style={styles.previewCard}>
              <Text style={styles.previewHeading}>Live Generated QR Preview</Text>
              {generatedPreview.qrUrl ? (
                <>
                  <View style={styles.qrFrame}>
                    <Image
                      source={{ uri: generatedPreview.qrUrl }}
                      style={styles.qrImage}
                      resizeMode="contain"
                    />
                  </View>
                  <Text style={styles.vpaPreview}>{generatedPreview.vpa}</Text>
                  <Text style={styles.previewNote}>
                    At checkout, POS automatically embeds each bill&apos;s exact ₹ amount into this
                    QR.
                  </Text>
                </>
              ) : (
                <View style={styles.emptyPreviewBox}>
                  <Text style={styles.emptyPreviewText}>
                    Enter a valid UPI ID (or Bank Account + IFSC) above to preview your shop QR
                    code.
                  </Text>
                </View>
              )}
            </AppCard>
          </>
        ) : (
          /* OPTION 2: UPLOAD CUSTOM QR IMAGE */
          <>
            <AppCard style={styles.card}>
              <Text style={styles.sectionTitle}>Upload Your Own QR Code</Text>
              <Text style={styles.helperText}>
                Upload the QR standee/screenshot from Google Pay, PhonePe, Paytm, BHIM, or your
                bank app.
              </Text>

              <AppButton
                title={
                  pickingImage
                    ? 'Opening Gallery...'
                    : effectiveUploadedImageUri
                    ? '🔄 Replace QR Code Image'
                    : '📤 Choose QR Image from Device'
                }
                variant="secondary"
                loading={pickingImage}
                disabled={!canManage || pickingImage}
                onPress={handlePickImage}
                style={{ marginTop: 4 }}
              />

              {pickedFileName && (
                <Text style={styles.selectedFileText}>Selected: {pickedFileName}</Text>
              )}

              <View style={styles.orRow}>
                <View style={styles.orLine} />
                <Text style={styles.orText}>OR PASTE IMAGE URL</Text>
                <View style={styles.orLine} />
              </View>

              <TextInput
                style={styles.input}
                placeholder="https://example.com/my-shop-qr.png"
                placeholderTextColor={colors.textMuted}
                value={customImageUrlInput}
                onChangeText={(txt) => {
                  setCustomImageUrlInput(txt);
                  if (txt.trim()) {
                    setPickedBase64(null);
                    setPickedFileName(null);
                    setRemoveQrImage(false);
                  }
                }}
                autoCapitalize="none"
                autoCorrect={false}
                editable={canManage}
              />
            </AppCard>

            <AppCard style={styles.previewCard}>
              <Text style={styles.previewHeading}>Uploaded QR Preview</Text>
              {effectiveUploadedImageUri ? (
                <>
                  <View style={styles.qrFrame}>
                    <Image
                      source={{ uri: effectiveUploadedImageUri }}
                      style={styles.qrImage}
                      resizeMode="contain"
                    />
                  </View>
                  {canManage && (
                    <TouchableOpacity onPress={handleRemoveImage} style={styles.removeBtn}>
                      <Text style={styles.removeBtnText}>🗑️ Remove Uploaded QR</Text>
                    </TouchableOpacity>
                  )}
                </>
              ) : (
                <View style={styles.emptyPreviewBox}>
                  <Text style={styles.emptyPreviewText}>
                    No custom QR image uploaded yet. Tap &quot;Choose QR Image from Device&quot;
                    above.
                  </Text>
                </View>
              )}
            </AppCard>
          </>
        )}

        {canManage && (
          <View style={{ marginTop: 8 }}>
            <AppButton
              title={saving ? 'Saving Payment QR...' : '💾 Save Payment QR Settings'}
              loading={saving}
              disabled={saving}
              onPress={handleSave}
              size="lg"
            />
          </View>
        )}

        {saving && (
          <View style={{ alignItems: 'center', marginTop: 10 }}>
            <ActivityIndicator size="small" color={colors.primary} />
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  pageSub: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 4,
    marginBottom: 14,
    lineHeight: 18,
  },
  readOnlyBanner: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warningBorder,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  readOnlyText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
  },
  modeTabs: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  modeTab: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
  },
  modeTabActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  modeTabTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  modeTabTitleActive: {
    color: colors.primaryDark,
  },
  modeTabDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 3,
  },
  card: {
    padding: 16,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 10,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 5,
    marginTop: 8,
  },
  input: {
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.textPrimary,
  },
  helperText: {
    fontSize: 12,
    color: colors.textMuted,
    marginBottom: 8,
    lineHeight: 17,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: 14,
  },
  previewCard: {
    padding: 16,
    marginBottom: 14,
    alignItems: 'center',
  },
  previewHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 12,
    alignSelf: 'flex-start',
  },
  qrFrame: {
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrImage: {
    width: 200,
    height: 200,
  },
  vpaPreview: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  previewNote: {
    marginTop: 4,
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
  },
  emptyPreviewBox: {
    width: '100%',
    paddingVertical: 28,
    paddingHorizontal: 16,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  emptyPreviewText: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  selectedFileText: {
    marginTop: 8,
    fontSize: 12,
    color: colors.success,
    fontWeight: '600',
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  orText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
    marginHorizontal: 8,
  },
  removeBtn: {
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  removeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.danger,
  },
});
