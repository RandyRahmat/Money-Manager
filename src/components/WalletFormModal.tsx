import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { WALLET_ICON_OPTIONS } from '../constants/defaults';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useCalculatorKeypad } from '../hooks/useCalculatorKeypad';
import { NewWalletInput, Wallet } from '../types/finance';
import { amountToCalcExpr } from '../utils/calculator';
import { formatNominal, formatRupiah } from '../utils/format';
import { AmountCalculatorKeypad } from './AmountCalculatorKeypad';
import { AppDialogOverlay, DialogConfig } from './AppDialog';
import { BottomSheetModal, BottomSheetSaveButton, BottomSheetScrollView } from './BottomSheetModal';

interface WalletFormModalProps {
  visible: boolean;
  initialWallet?: Wallet | null;
  onClose: () => void;
  onSave: (input: NewWalletInput, editingId?: string) => void;
}

export function WalletFormModal({
  visible,
  initialWallet,
  onClose,
  onSave,
}: WalletFormModalProps) {
  const { colors } = useTheme();
  const { currency } = useCurrency();
  const { tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [name, setName] = useState('');
  const [balanceExpr, setBalanceExpr] = useState('');
  const [icon, setIcon] = useState(WALLET_ICON_OPTIONS[0]);
  const [focusedField, setFocusedField] = useState<'name' | 'balance' | null>(null);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);

  const scrollViewRef = useRef<ComponentRef<typeof BottomSheetScrollView>>(null);

  const { calcResult, formattedExpr, keypadProps } = useCalculatorKeypad({
    expr: balanceExpr,
    setExpr: setBalanceExpr,
    onDone: () => setFocusedField(null),
    onError: (message) => {
      Keyboard.dismiss();
      setDialog({ title: tr('Perhitungan Tidak Valid', 'Invalid Calculation'), message, tone: 'warning' });
    },
  });

  const isEditing = Boolean(initialWallet);
  const parsedBalance = Math.max(0, calcResult.value ?? 0);

  useEffect(() => {
    if (!visible) return;
    setDialog(null);
    setFocusedField(null);
    if (initialWallet) {
      setName(initialWallet.name);
      setBalanceExpr(
        initialWallet.initialBalance > 0 ? amountToCalcExpr(initialWallet.initialBalance) : '',
      );
      setIcon(initialWallet.icon || WALLET_ICON_OPTIONS[0]);
      return;
    }

    setName('');
    setBalanceExpr('');
    setIcon(WALLET_ICON_OPTIONS[0]);
  }, [visible, initialWallet]);

  const iconChoices = useMemo(() => {
    if (WALLET_ICON_OPTIONS.includes(icon)) return WALLET_ICON_OPTIONS;
    return [icon, ...WALLET_ICON_OPTIONS];
  }, [icon]);

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      if (calcResult.error) {
        Keyboard.dismiss();
        setDialog({
          title: tr('Perhitungan Tidak Valid', 'Invalid Calculation'),
          message: calcResult.error,
          tone: 'warning',
        });
        return;
      }

      Keyboard.dismiss();
      setDialog({
        title: tr('Nama Dompet Kosong', 'Wallet Name Empty'),
        message: tr('Masukkan nama dompet terlebih dahulu.', 'Please enter a wallet name first.'),
        tone: 'warning',
      });
      return;
    }

    if (calcResult.error) {
      Keyboard.dismiss();
      setDialog({
        title: tr('Perhitungan Tidak Valid', 'Invalid Calculation'),
        message: calcResult.error,
        tone: 'warning',
      });
      return;
    }

    Keyboard.dismiss();
    onSave(
      {
        name: trimmed,
        initialBalance: parsedBalance,
        icon,
      },
      initialWallet?.id,
    );
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      onRequestClose={() => {
        if (dialog) {
          setDialog(null);
        } else if (focusedField === 'balance') {
          keypadProps.onPressDone();
        } else {
          onClose();
        }
      }}
      title={isEditing ? tr('Edit Dompet', 'Edit Wallet') : tr('Tambah Dompet', 'Add Wallet')}
      subtitle={tr('Atur nama, saldo awal, dan ikon dompet', 'Set wallet name, initial balance, and icon')}
      icon={(icon as keyof typeof Ionicons.glyphMap) || 'wallet-outline'}
      footer={
        <BottomSheetSaveButton
          label={isEditing ? tr('Simpan Perubahan', 'Save Changes') : tr('Simpan Dompet', 'Save Wallet')}
          onPress={handleSubmit}
        />
      }
      overlays={dialog ? <AppDialogOverlay dialog={dialog} onClose={() => setDialog(null)} /> : null}
    >
      <BottomSheetScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
              <View style={styles.previewCard}>
                <View style={styles.previewTop}>
                  <View style={styles.previewTitleGroup}>
                    <View style={styles.previewIconCircle}>
                      <Ionicons
                        name={(icon as keyof typeof Ionicons.glyphMap) || 'wallet-outline'}
                        size={16}
                        color={colors.primary}
                      />
                    </View>
                    <Text
                      style={[styles.previewName, !name.trim() && styles.previewNamePlaceholder]}
                      numberOfLines={1}
                    >
                      {name.trim() || tr('Nama Dompet', 'Wallet Name')}
                    </Text>
                  </View>
                  <Text style={styles.previewTag}>{tr('Pratinjau', 'Preview')}</Text>
                </View>
                <Text style={styles.previewBalance} numberOfLines={1}>
                  {formatRupiah(parsedBalance)}
                </Text>
              </View>

              <Text style={styles.fieldLabel}>{tr('Nama Dompet', 'Wallet Name')}</Text>
              <View
                style={[
                  styles.inputContainer,
                  focusedField === 'name' && styles.inputContainerFocused,
                ]}
              >
                <Ionicons
                  name="create-outline"
                  size={18}
                  color={focusedField === 'name' ? colors.primary : colors.textMuted}
                />
                <TextInput
                  style={styles.inputField}
                  placeholder={tr('Contoh: BCA, GoPay, Dompet Utama', 'Example: Cash, Bank Account, Card')}
                  placeholderTextColor={colors.textMuted}
                  value={name}
                  onChangeText={setName}
                  maxLength={32}
                  returnKeyType="next"
                  blurOnSubmit={false}
                  onFocus={() => setFocusedField('name')}
                  onBlur={() => setFocusedField((prev) => (prev === 'name' ? null : prev))}
                  onSubmitEditing={() => {
                    Keyboard.dismiss();
                    setFocusedField('balance');
                  }}
                />
                {name.length > 0 ? (
                  <Pressable onPress={() => setName('')} hitSlop={8} accessibilityLabel={tr('Hapus nama', 'Clear name')}>
                    <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                  </Pressable>
                ) : null}
              </View>

              <Text style={styles.fieldLabel}>{tr('Saldo Awal', 'Initial Balance')}</Text>
              <Pressable
                style={[
                  styles.inputContainer,
                  focusedField === 'balance' && styles.inputContainerFocused,
                ]}
                onPress={() => {
                  Keyboard.dismiss();
                  setFocusedField('balance');
                }}
                accessibilityRole="button"
                accessibilityLabel={tr('Masukkan saldo awal dengan kalkulator', 'Enter initial balance with calculator')}
              >
                <Text
                  style={[
                    styles.currencyPrefix,
                    focusedField === 'balance' && styles.currencyPrefixFocused,
                  ]}
                >
                  {currency.symbol}
                </Text>
                <View style={styles.balanceDisplayCol}>
                  <Text
                    style={[
                      styles.balanceDisplayText,
                      !balanceExpr && styles.balancePlaceholderText,
                    ]}
                    numberOfLines={1}
                  >
                    {balanceExpr ? formattedExpr : formatNominal(0)}
                  </Text>
                  {calcResult.hasOperator ? (
                    <Text
                      style={[
                        styles.calcPreviewText,
                        calcResult.error ? styles.calcPreviewError : null,
                      ]}
                      numberOfLines={1}
                    >
                      {calcResult.error
                        ? calcResult.error
                        : `= ${formatRupiah(parsedBalance)}`}
                    </Text>
                  ) : null}
                </View>
                {balanceExpr.length > 0 ? (
                  <Pressable
                    onPress={() => setBalanceExpr('')}
                    hitSlop={8}
                    accessibilityLabel={tr('Hapus saldo awal', 'Clear initial balance')}
                  >
                    <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                  </Pressable>
                ) : (
                  <Ionicons
                    name="calculator-outline"
                    size={18}
                    color={focusedField === 'balance' ? colors.primary : colors.textMuted}
                  />
                )}
              </Pressable>
              <Text style={styles.helperText}>
                {tr(
                  `Opsional — kosongkan jika saldo awal ${formatRupiah(0)}`,
                  `Optional — leave blank if starting balance is ${formatRupiah(0)}`,
                )}
              </Text>

              <Text style={styles.fieldLabel}>{tr('Pilih Ikon', 'Select Icon')}</Text>
              <View style={styles.iconGrid}>
                {iconChoices.map((iconName) => {
                  const selected = iconName === icon;
                  return (
                    <Pressable
                      key={iconName}
                      style={[styles.iconCell, selected && styles.iconCellSelected]}
                      onPress={() => {
                        if (calcResult.error) {
                          Keyboard.dismiss();
                          setDialog({
                            title: tr('Perhitungan Tidak Valid', 'Invalid Calculation'),
                            message: calcResult.error,
                            tone: 'warning',
                          });
                          return;
                        }

    Keyboard.dismiss();
                        setIcon(iconName);
                      }}
                    >
                      <Ionicons
                        name={iconName as keyof typeof Ionicons.glyphMap}
                        size={22}
                        color={selected ? colors.primary : colors.textMuted}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </BottomSheetScrollView>

            {focusedField === 'balance' ? <AmountCalculatorKeypad {...keypadProps} /> : null}
    </BottomSheetModal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    body: {
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 18,
    },
    previewCard: {
      backgroundColor: colors.surfaceElevated,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 8,
    },
    previewTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    previewTitleGroup: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    previewIconCircle: {
      width: 28,
      height: 28,
      borderRadius: 8,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewName: {
      flex: 1,
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    previewNamePlaceholder: {
      color: colors.textMuted,
    },
    previewTag: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
      backgroundColor: colors.surface,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
    },
    previewBalance: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
      marginTop: 16,
      marginBottom: 8,
    },
    inputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1.5,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      minHeight: 48,
    },
    inputContainerFocused: {
      borderColor: colors.primary,
      backgroundColor: colors.surface,
    },
    currencyPrefix: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textMuted,
    },
    currencyPrefixFocused: {
      color: colors.primary,
    },
    balanceDisplayCol: {
      flex: 1,
      gap: 2,
      paddingVertical: 6,
    },
    balanceDisplayText: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    balancePlaceholderText: {
      color: colors.textMuted,
    },
    calcPreviewText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
      fontVariant: ['tabular-nums'],
    },
    calcPreviewError: {
      color: colors.expense,
    },
    inputField: {
      flex: 1,
      fontSize: 15,
      fontWeight: '500',
      color: colors.text,
      paddingVertical: 11,
    },
    helperText: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 6,
    },
    iconGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    iconCell: {
      width: 48,
      height: 48,
      borderRadius: 13,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconCellSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
  });
