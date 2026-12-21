import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NativeGesture } from 'react-native-gesture-handler';
import { getLocalizedWalletName } from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { Wallet } from '../types/finance';
import { formatRupiah, getMaskedCurrency } from '../utils/format';
import { DraggableSortList } from './DraggableSortList';

interface DraggableWalletListProps {
  wallets: Wallet[];
  walletBalances: Map<string, number>;
  hideBalances: boolean;
  scrollGesture?: NativeGesture;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onAdjust: (wallet: Wallet) => void;
  onEdit: (wallet: Wallet) => void;
  onDelete: (wallet: Wallet) => void;
  onDragStateChange: (dragging: boolean) => void;
}

export function DraggableWalletList({
  wallets,
  walletBalances,
  hideBalances,
  scrollGesture,
  onReorder,
  onAdjust,
  onEdit,
  onDelete,
  onDragStateChange,
}: DraggableWalletListProps) {
  const { colors } = useTheme();
  const { currency } = useCurrency();
  const { language, tr } = useLanguage();
  const maskedCurrency = getMaskedCurrency(currency);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const canDelete = wallets.length > 1;

  return (
    <DraggableSortList
      items={wallets}
      defaultRowHeight={68}
      scrollGesture={scrollGesture}
      onReorder={onReorder}
      onDragStateChange={onDragStateChange}
      getHandleAccessibilityLabel={(wallet) =>
        tr(
          `Tahan dan geser untuk mengurutkan ${getLocalizedWalletName(wallet, language)}`,
          `Hold and drag to reorder ${getLocalizedWalletName(wallet, language)}`,
        )
      }
      renderContent={(wallet) => {
        const walletName = getLocalizedWalletName(wallet, language);
        return (
          <>
            <View style={styles.iconBox}>
              <Ionicons
                name={(wallet.icon as keyof typeof Ionicons.glyphMap) || 'wallet-outline'}
                size={20}
                color={colors.primary}
              />
            </View>

            <View style={styles.walletInfo}>
              <Text style={styles.walletName} numberOfLines={1}>
                {walletName}
              </Text>
              <Text style={styles.walletSub} numberOfLines={1}>
                {tr('Saldo awal:', 'Initial balance:')}{' '}
                {hideBalances ? maskedCurrency : formatRupiah(wallet.initialBalance)}
              </Text>
            </View>

            <View style={styles.walletRight}>
              <Text style={styles.walletBalance} numberOfLines={1}>
                {hideBalances ? maskedCurrency : formatRupiah(walletBalances.get(wallet.id) ?? 0)}
              </Text>
              <View style={styles.walletActions}>
                <Pressable
                  onPress={() => onAdjust(wallet)}
                  hitSlop={8}
                  accessibilityLabel={tr(`Sesuaikan saldo ${walletName}`, `Adjust balance for ${walletName}`)}
                  style={styles.iconActionBtn}
                >
                  <Ionicons name="options-outline" size={16} color={colors.primary} />
                </Pressable>
                <Pressable
                  onPress={() => onEdit(wallet)}
                  hitSlop={8}
                  accessibilityLabel={tr(`Edit dompet ${walletName}`, `Edit wallet ${walletName}`)}
                  style={styles.iconActionBtn}
                >
                  <Ionicons name="create-outline" size={16} color={colors.primary} />
                </Pressable>
                <Pressable
                  onPress={() => onDelete(wallet)}
                  hitSlop={8}
                  accessibilityLabel={tr(`Hapus dompet ${walletName}`, `Delete wallet ${walletName}`)}
                  style={styles.iconActionBtn}
                >
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color={canDelete ? colors.textMuted : colors.border}
                  />
                </Pressable>
              </View>
            </View>
          </>
        );
      }}
    />
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    iconBox: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    walletInfo: {
      flex: 1,
    },
    walletName: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
    },
    walletSub: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    walletRight: {
      alignItems: 'flex-end',
      gap: 4,
    },
    walletBalance: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    walletActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    iconActionBtn: {
      padding: 3,
    },
  });
