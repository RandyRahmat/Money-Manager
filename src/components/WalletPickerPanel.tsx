import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getLocalizedWalletName } from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { Wallet } from '../types/finance';
import { formatRupiah, getMaskedCurrency } from '../utils/format';
import { triggerSubtleFeedback } from '../utils/haptics';

interface WalletPickerPanelProps {
  title: string;
  wallets: Wallet[];
  selectedWalletId: string;
  oppositeWalletId?: string;
  oppositeLabel?: string;
  balances?: Map<string, number>;
  hideBalances?: boolean;
  variant?: 'inline' | 'docked';
  onSelectWallet: (walletId: string) => void;
  onDone: () => void;
}

/**
 * Wallet selector supporting an inline list (for Transfer cards) or a docked bottom grid
 * (matching CategoryPickerPanel for Expense/Income and Recurring templates).
 */
export function WalletPickerPanel({
  title,
  wallets,
  selectedWalletId,
  oppositeWalletId,
  oppositeLabel,
  balances,
  hideBalances = false,
  variant = 'inline',
  onSelectWallet,
  onDone,
}: WalletPickerPanelProps) {
  const { colors } = useTheme();
  const { currency } = useCurrency();
  const { language, tr } = useLanguage();
  const maskedCurrency = getMaskedCurrency(currency);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const showBalances = Boolean(balances);
  const columns = 2;

  const gridRows = useMemo(() => {
    if (variant !== 'docked') return [];
    const rows: Wallet[][] = [];
    for (let i = 0; i < wallets.length; i += columns) {
      rows.push(wallets.slice(i, i + columns));
    }
    return rows;
  }, [variant, wallets, columns]);

  const handlePress = (walletId: string) => {
    triggerSubtleFeedback(8);
    onSelectWallet(walletId);
    onDone();
  };

  if (variant === 'docked') {
    return (
      <View style={styles.dockedContainer}>
        <View style={styles.topStrip}>
          <Text style={styles.dockedStripLabel}>{title}</Text>
          <Pressable
            onPress={onDone}
            hitSlop={8}
            style={styles.doneBtn}
            accessibilityLabel={tr('Selesai memilih dompet', 'Done selecting wallet')}
          >
            <Ionicons name="chevron-down" size={16} color={colors.primary} />
            <Text style={styles.doneBtnText}>{tr('Selesai', 'Done')}</Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.dockedScroll}
          contentContainerStyle={styles.gridContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {gridRows.map((row, rowIdx) => (
            <View key={`wallet-grid-row-${rowIdx}`} style={styles.gridRow}>
              {row.map((wallet) => {
                const selected = wallet.id === selectedWalletId;
                const balance = balances?.get(wallet.id) ?? wallet.initialBalance;
                const walletName = getLocalizedWalletName(wallet, language);
                return (
                  <View key={wallet.id} style={styles.gridCol}>
                    <Pressable
                      style={({ pressed }) => [
                        styles.gridTile,
                        selected && styles.walletRowSelected,
                        pressed && styles.rowPressed,
                      ]}
                      onPress={() => handlePress(wallet.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${tr('Pilih dompet', 'Select wallet')} ${walletName}`}
                    >
                      <View
                        style={[
                          styles.gridIconBox,
                          { backgroundColor: selected ? colors.primary : colors.primaryLight },
                        ]}
                      >
                        <Ionicons
                          name={(wallet.icon as keyof typeof Ionicons.glyphMap) || 'wallet-outline'}
                          size={14}
                          color={selected ? '#FFFFFF' : colors.primary}
                        />
                      </View>
                      <View style={styles.gridTextCol}>
                        <Text
                          style={[styles.gridTileName, selected && styles.walletNameSelected]}
                          numberOfLines={1}
                        >
                          {walletName}
                        </Text>
                        {showBalances ? (
                          <Text style={styles.gridTileBalance} numberOfLines={1}>
                            {hideBalances ? maskedCurrency : formatRupiah(balance)}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  </View>
                );
              })}
              {Array.from({ length: columns - row.length }).map((_, emptyIdx) => (
                <View
                  key={`wallet-grid-spacer-${rowIdx}-${emptyIdx}`}
                  style={styles.gridCol}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topStrip}>
        <Text style={styles.stripLabel}>{title}</Text>
        <Pressable
          onPress={onDone}
          hitSlop={8}
          style={styles.doneBtn}
          accessibilityLabel={tr('Selesai memilih dompet', 'Done selecting wallet')}
        >
          <Ionicons name="chevron-down" size={16} color={colors.primary} />
          <Text style={styles.doneBtnText}>{tr('Selesai', 'Done')}</Text>
        </Pressable>
      </View>

      <View style={styles.listContent}>
        {wallets.map((wallet) => {
          const selected = wallet.id === selectedWalletId;
          const isOpposite = Boolean(oppositeWalletId && wallet.id === oppositeWalletId);
          const balance = balances?.get(wallet.id) ?? wallet.initialBalance;
          const walletName = getLocalizedWalletName(wallet, language);

          return (
            <Pressable
              key={wallet.id}
              style={({ pressed }) => [
                styles.walletRow,
                selected && styles.walletRowSelected,
                pressed && styles.rowPressed,
              ]}
              onPress={() => handlePress(wallet.id)}
              accessibilityRole="button"
              accessibilityLabel={`${tr('Pilih dompet', 'Select wallet')} ${walletName}`}
            >
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: selected ? colors.primary : colors.primaryLight },
                ]}
              >
                <Ionicons
                  name={(wallet.icon as keyof typeof Ionicons.glyphMap) || 'wallet-outline'}
                  size={16}
                  color={selected ? '#FFFFFF' : colors.primary}
                />
              </View>
              <View style={styles.infoCol}>
                <View style={styles.nameRow}>
                  <Text
                    style={[styles.walletName, selected && styles.walletNameSelected]}
                    numberOfLines={1}
                  >
                    {walletName}
                  </Text>
                  {isOpposite && oppositeLabel ? (
                    <View style={styles.tagBadge}>
                      <Text style={styles.tagText}>{oppositeLabel}</Text>
                    </View>
                  ) : null}
                </View>
                {showBalances ? (
                  <Text style={styles.walletBalance} numberOfLines={1}>
                    {hideBalances ? maskedCurrency : formatRupiah(balance)}
                  </Text>
                ) : null}
              </View>
              {selected ? (
                <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 8,
      gap: 6,
    },
    dockedContainer: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingHorizontal: 14,
      paddingTop: 8,
      paddingBottom: 10,
      gap: 8,
    },
    topStrip: {
      height: 22,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 2,
    },
    stripLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primary,
    },
    dockedStripLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
    },
    doneBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingVertical: 2,
      paddingHorizontal: 6,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
    },
    doneBtnText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primary,
    },
    dockedScroll: {
      height: 220,
    },
    gridContent: {
      gap: 6,
      paddingBottom: 4,
    },
    gridRow: {
      flexDirection: 'row',
      gap: 6,
    },
    gridCol: {
      flex: 1,
      flexBasis: 0,
      minWidth: 0,
    },
    gridTile: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: 9,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    gridIconBox: {
      width: 26,
      height: 26,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gridTextCol: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    gridTileName: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.text,
    },
    gridTileBalance: {
      fontSize: 11,
      color: colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    listContent: {
      gap: 6,
    },
    walletRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 10,
      paddingVertical: 9,
      borderRadius: 11,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    walletRowSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    rowPressed: {
      opacity: 0.78,
    },
    iconBox: {
      width: 30,
      height: 30,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    infoCol: {
      flex: 1,
      gap: 1,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    walletName: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
      flexShrink: 1,
    },
    walletNameSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    tagBadge: {
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tagText: {
      fontSize: 10,
      fontWeight: '600',
      color: colors.textMuted,
    },
    walletBalance: {
      fontSize: 11,
      color: colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
  });
