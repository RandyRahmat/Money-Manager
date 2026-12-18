import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { ThemeColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useCalculatorKeypad } from '../hooks/useCalculatorKeypad';
import { Wallet } from '../types/finance';
import { formatRupiah } from '../utils/format';
import { AmountCalculatorKeypad } from './AmountCalculatorKeypad';
import { AppDialogOverlay, DialogConfig } from './AppDialog';
import { BottomSheetModal, BottomSheetSaveButton, BottomSheetScrollView } from './BottomSheetModal';

export type WalletAdjustMode = 'transaction' | 'initial';

interface WalletAdjustModalProps {
  visible: boolean;
  wallet: Wallet | null;
  currentBalance: number;
  onClose: () => void;
  onConfirmAdjust: (wallet: Wallet, targetBalance: number, mode: WalletAdjustMode) => void;
}

export function WalletAdjustModal({
  visible,
  wallet,
  currentBalance,
  onClose,
  onConfirmAdjust,
}: WalletAdjustModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [targetExpr, setTargetExpr] = useState('');
  const [adjustMode, setAdjustMode] = useState<WalletAdjustMode>('transaction');
  const [keypadVisible, setKeypadVisible] = useState(true);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);

  const { calcResult, formattedExpr, keypadProps } = useCalculatorKeypad({
    expr: targetExpr,
    setExpr: setTargetExpr,
    onDone: () => setKeypadVisible(false),
    onError: (message) => {
      Keyboard.dismiss();
      setDialog({ title: 'Perhitungan Tidak Valid', message, tone: 'warning' });
    },
  });

  useEffect(() => {
    if (!visible || !wallet) return;
    setDialog(null);
    setAdjustMode('transaction');
    setKeypadVisible(true);
    setTargetExpr(currentBalance > 0 ? String(Math.round(currentBalance)) : '0');
  }, [visible, wallet, currentBalance]);

  const hasInput = targetExpr.trim().length > 0;
  const parsedTarget = hasInput ? Math.max(0, Math.round(calcResult.value ?? 0)) : null;
  const delta = parsedTarget !== null ? parsedTarget - currentBalance : 0;
  const nextInitialBalance = wallet ? wallet.initialBalance + delta : 0;
  const initialModeInvalid = adjustMode === 'initial' && nextInitialBalance < 0;

  const handleSubmit = () => {
    if (!wallet) return;
    if (calcResult.error) {
      Keyboard.dismiss();
      setDialog({
        title: 'Perhitungan Tidak Valid',
        message: calcResult.error,
        tone: 'warning',
      });
      return;
    }

    if (parsedTarget === null) {
      Keyboard.dismiss();
      setDialog({
        title: 'Saldo Belum Diisi',
        message: 'Masukkan saldo sebenarnya saat ini terlebih dahulu (ketik 0 jika kosong).',
        tone: 'warning',
      });
      return;
    }

    if (delta === 0) {
      Keyboard.dismiss();
      setDialog({
        title: 'Saldo Sudah Sesuai',
        message: 'Saldo yang dimasukkan sama dengan saldo tercatat saat ini.',
        tone: 'default',
      });
      return;
    }

    if (adjustMode === 'initial' && nextInitialBalance < 0) {
      Keyboard.dismiss();
      setDialog({
        title: 'Saldo Awal Tidak Bisa Negatif',
        message:
          'Pengeluaran tercatat di dompet ini melebihi saldo tujuan. Gunakan mode "Catat Selisih" agar histori tetap akurat.',
        tone: 'warning',
      });
      return;
    }

    Keyboard.dismiss();
    onConfirmAdjust(wallet, parsedTarget, adjustMode);
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      onRequestClose={() => {
        if (dialog) {
          setDialog(null);
        } else if (keypadVisible) {
          keypadProps.onPressDone();
        } else {
          onClose();
        }
      }}
      title="Sesuaikan Saldo"
      subtitle={wallet ? `Dompet ${wallet.name}` : undefined}
      icon={(wallet?.icon as keyof typeof Ionicons.glyphMap) || 'options-outline'}
      footer={<BottomSheetSaveButton label="Terapkan Penyesuaian" onPress={handleSubmit} />}
      overlays={dialog ? <AppDialogOverlay dialog={dialog} onClose={() => setDialog(null)} /> : null}
    >
      <BottomSheetScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Saldo tercatat saat ini</Text>
          <Text style={styles.summaryValue}>{formatRupiah(currentBalance)}</Text>
        </View>

        <Text style={styles.fieldLabel}>Saldo Sebenarnya Sekarang</Text>
        <Pressable
          style={[styles.inputContainer, keypadVisible && styles.inputContainerFocused]}
          onPress={() => {
            Keyboard.dismiss();
            setKeypadVisible(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Masukkan saldo sebenarnya dengan kalkulator"
        >
          <Text style={[styles.currencyPrefix, keypadVisible && styles.currencyPrefixFocused]}>
            Rp
          </Text>
          <View style={styles.balanceDisplayCol}>
            <Text
              style={[styles.balanceDisplayText, !hasInput && styles.balancePlaceholderText]}
              numberOfLines={1}
            >
              {hasInput ? formattedExpr : 'Masukkan saldo...'}
            </Text>
            {calcResult.hasOperator ? (
              <Text
                style={[styles.calcPreviewText, calcResult.error ? styles.calcPreviewError : null]}
                numberOfLines={1}
              >
                {calcResult.error
                  ? calcResult.error
                  : `= ${formatRupiah(parsedTarget ?? 0)}`}
              </Text>
            ) : null}
          </View>
          {hasInput ? (
            <Pressable
              onPress={() => setTargetExpr('')}
              hitSlop={8}
              accessibilityLabel="Kosongkan nominal"
            >
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : (
            <Ionicons
              name="calculator-outline"
              size={18}
              color={keypadVisible ? colors.primary : colors.textMuted}
            />
          )}
        </Pressable>

        {parsedTarget !== null ? (
          <View
            style={[
              styles.deltaBanner,
              delta > 0
                ? styles.deltaBannerIncome
                : delta < 0
                  ? styles.deltaBannerExpense
                  : styles.deltaBannerNeutral,
            ]}
          >
            <Ionicons
              name={
                delta > 0
                  ? 'trending-up-outline'
                  : delta < 0
                    ? 'trending-down-outline'
                    : 'checkmark-circle-outline'
              }
              size={16}
              color={delta > 0 ? colors.income : delta < 0 ? colors.expense : colors.textMuted}
            />
            <Text
              style={[
                styles.deltaText,
                {
                  color:
                    delta > 0 ? colors.income : delta < 0 ? colors.expense : colors.textMuted,
                },
              ]}
            >
              {delta === 0
                ? 'Saldo sudah sama, tidak ada selisih'
                : delta > 0
                  ? `Selisih +${formatRupiah(delta)}`
                  : `Selisih -${formatRupiah(Math.abs(delta))}`}
            </Text>
          </View>
        ) : null}

        <Text style={styles.fieldLabel}>Metode Penyesuaian</Text>
        <View style={styles.modeRow}>
          <Pressable
            style={[
              styles.modeChip,
              adjustMode === 'transaction' && styles.modeChipActive,
            ]}
            onPress={() => setAdjustMode('transaction')}
          >
            <Text
              style={[
                styles.modeChipTitle,
                adjustMode === 'transaction' && styles.modeChipTitleActive,
              ]}
            >
              Catat Selisih
            </Text>
            <Text style={styles.modeChipDesc}>
              Buat transaksi penyesuaian hari ini
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.modeChip,
              adjustMode === 'initial' && styles.modeChipActive,
            ]}
            onPress={() => setAdjustMode('initial')}
          >
            <Text
              style={[
                styles.modeChipTitle,
                adjustMode === 'initial' && styles.modeChipTitleActive,
              ]}
            >
              Ubah Saldo Awal
            </Text>
            <Text style={styles.modeChipDesc}>
              Tanpa menambah transaksi baru
            </Text>
          </Pressable>
        </View>

        {initialModeInvalid ? (
          <Text style={styles.warningText}>
            Saldo awal akan menjadi negatif ({formatRupiah(nextInitialBalance)}). Gunakan mode Catat Selisih.
          </Text>
        ) : null}
      </BottomSheetScrollView>

      {keypadVisible ? <AmountCalculatorKeypad {...keypadProps} /> : null}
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
    summaryCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceElevated,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 14,
    },
    summaryLabel: {
      fontSize: 13,
      color: colors.textMuted,
      fontWeight: '500',
    },
    summaryValue: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    fieldLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
      marginBottom: 8,
    },
    inputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surfaceElevated,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      minHeight: 50,
    },
    inputContainerFocused: {
      borderColor: colors.primary,
    },
    currencyPrefix: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textMuted,
    },
    currencyPrefixFocused: {
      color: colors.primary,
    },
    balanceDisplayCol: {
      flex: 1,
      paddingVertical: 8,
    },
    balanceDisplayText: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    balancePlaceholderText: {
      fontSize: 14,
      fontWeight: '500',
      color: colors.textMuted,
    },
    calcPreviewText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
      marginTop: 2,
      fontVariant: ['tabular-nums'],
    },
    calcPreviewError: {
      color: colors.expense,
    },
    deltaBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 10,
      marginBottom: 14,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 10,
    },
    deltaBannerIncome: {
      backgroundColor: colors.incomeBg,
    },
    deltaBannerExpense: {
      backgroundColor: colors.expenseBg,
    },
    deltaBannerNeutral: {
      backgroundColor: colors.surfaceElevated,
    },
    deltaText: {
      fontSize: 12,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    modeRow: {
      flexDirection: 'row',
      gap: 10,
    },
    modeChip: {
      flex: 1,
      backgroundColor: colors.surfaceElevated,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 2,
    },
    modeChipActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    modeChipTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    modeChipTitleActive: {
      color: colors.primary,
    },
    modeChipDesc: {
      fontSize: 11,
      lineHeight: 15,
      color: colors.textMuted,
    },
    warningText: {
      marginTop: 8,
      fontSize: 12,
      color: colors.expense,
      fontWeight: '500',
    },
  });
