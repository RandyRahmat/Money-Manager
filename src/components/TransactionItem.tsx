import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, NativeGesture, usePanGesture } from 'react-native-gesture-handler';
import {
  getLocalizedCategoryName,
  getLocalizedSubCategoryName,
  getLocalizedWalletName,
} from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { Category, Transaction, Wallet } from '../types/finance';
import { formatDateShort, formatRupiah, getMaskedCurrency, getTodayIsoDate } from '../utils/format';

type SwipeZone = 'idle' | 'edit' | 'delete';

const EDIT_SWIPE_THRESHOLD = 46;
const MIN_DELETE_THRESHOLD = 112;
const MAX_DELETE_THRESHOLD = 140;

interface TransactionItemProps {
  transaction: Transaction;
  category?: Category;
  wallet?: Wallet;
  toWallet?: Wallet;
  hideBalances?: boolean;
  showSubCategory?: boolean;
  swipeEnabled?: boolean;
  pagerGesture?: NativeGesture;
  onEdit?: (transaction: Transaction) => void;
  onDelete?: (id: string) => void;
}

export function TransactionItem({
  transaction,
  category,
  wallet,
  toWallet,
  hideBalances = false,
  showSubCategory = false,
  swipeEnabled: allowSwipe = false,
  pagerGesture,
  onEdit,
  onDelete,
}: TransactionItemProps) {
  const { colors } = useTheme();
  const { currency } = useCurrency();
  const { language, tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const swipeEnabled = allowSwipe && Boolean(onEdit || onDelete);
  const translateX = useRef(new Animated.Value(0)).current;
  const rowWidthRef = useRef(340);
  const activatedRef = useRef(false);
  const offsetLeftRef = useRef(0);
  const activeZoneRef = useRef<SwipeZone>('idle');
  const [swipeZone, setSwipeZone] = useState<SwipeZone>('idle');
  const [isSwiping, setIsSwiping] = useState(false);

  const callbacksRef = useRef({ transaction, onEdit, onDelete });
  callbacksRef.current = { transaction, onEdit, onDelete };

  useEffect(() => {
    translateX.setValue(0);
    activatedRef.current = false;
    offsetLeftRef.current = 0;
    activeZoneRef.current = 'idle';
    setSwipeZone('idle');
    setIsSwiping(false);
  }, [transaction.id, swipeEnabled, translateX]);

  const getDeleteThreshold = () =>
    Math.min(MAX_DELETE_THRESHOLD, Math.max(MIN_DELETE_THRESHOLD, rowWidthRef.current * 0.34));

  const resolveSwipeZone = (offsetLeft: number): SwipeZone => {
    if (offsetLeft < EDIT_SWIPE_THRESHOLD) return 'idle';
    const { onEdit: editFn, onDelete: deleteFn } = callbacksRef.current;
    if (deleteFn && offsetLeft >= getDeleteThreshold()) {
      return 'delete';
    }
    if (editFn) return 'edit';
    if (deleteFn) return 'delete';
    return 'idle';
  };

  const resetPosition = () => {
    offsetLeftRef.current = 0;
    activeZoneRef.current = 'idle';
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      tension: 90,
      friction: 12,
    }).start(({ finished }) => {
      if (finished && !activatedRef.current) {
        setSwipeZone('idle');
        setIsSwiping(false);
      }
    });
  };

  const panGesture = usePanGesture({
    disableReanimated: true,
    runOnJS: true,
    enabled: swipeEnabled,
    activeOffsetX: [-12, 1000],
    failOffsetX: [-1000, 10],
    failOffsetY: [-10, 10],
    block: pagerGesture,
    onActivate: () => {
      activatedRef.current = true;
      offsetLeftRef.current = 0;
      translateX.stopAnimation();
      setIsSwiping(true);
    },
    onUpdate: (event) => {
      if (!activatedRef.current) return;
      const maxPull = -rowWidthRef.current * 0.65;
      const clampedX = Math.max(maxPull, Math.min(0, event.translationX));
      offsetLeftRef.current = -clampedX;
      translateX.setValue(clampedX);

      const nextZone = resolveSwipeZone(-clampedX);
      if (nextZone !== activeZoneRef.current) {
        activeZoneRef.current = nextZone;
        setSwipeZone(nextZone);
      }
    },
    onFinalize: (event) => {
      if (!activatedRef.current) return;
      activatedRef.current = false;
      const finalZone = event.canceled ? 'idle' : resolveSwipeZone(offsetLeftRef.current);
      const { transaction: tx, onEdit: editFn, onDelete: deleteFn } = callbacksRef.current;

      resetPosition();

      if (finalZone === 'edit' && editFn) {
        editFn(tx);
      } else if (finalZone === 'delete' && deleteFn) {
        deleteFn(tx.id);
      }
    },
  });

  const isScheduled = transaction.date > getTodayIsoDate();
  const isTransfer = transaction.type === 'transfer';
  const isIncome = transaction.type === 'income';
  const amountColor = isTransfer ? colors.transfer : isIncome ? colors.income : colors.expense;
  const amountPrefix = isTransfer ? '' : isIncome ? '+' : '-';

  const iconName = isTransfer
    ? 'swap-horizontal-outline'
    : (category?.icon as keyof typeof Ionicons.glyphMap) || 'receipt-outline';
  const iconColor = isTransfer ? colors.transfer : category?.color || colors.primary;
  const subCategory =
    showSubCategory && !isTransfer && transaction.subCategoryId
      ? category?.subCategories?.find((sub) => sub.id === transaction.subCategoryId)
      : undefined;
  const mainTitle = isTransfer
    ? tr('Transfer Saldo', 'Balance Transfer')
    : category
      ? getLocalizedCategoryName(category, language)
      : tr('Kategori', 'Category');
  const sourceWalletLabel = wallet
    ? getLocalizedWalletName(wallet, language)
    : tr('Dompet', 'Wallet');
  const targetWalletLabel = toWallet
    ? getLocalizedWalletName(toWallet, language)
    : tr('Dompet', 'Wallet');
  const walletLabel = isTransfer
    ? `${sourceWalletLabel} → ${targetWalletLabel}`
    : sourceWalletLabel;

  const showDeleteUnderlay = swipeZone === 'delete' || (!onEdit && Boolean(onDelete));
  const underlayActive = swipeZone !== 'idle';
  const underlayBg =
    swipeZone === 'delete'
      ? colors.expense
      : swipeZone === 'edit'
        ? colors.primary
        : !onEdit && onDelete
          ? colors.expenseBg
          : colors.primaryLight;
  const underlayFg = underlayActive
    ? '#FFFFFF'
    : !onEdit && onDelete
      ? colors.expense
      : colors.primary;

  const cardContent = (
    <Animated.View
      style={[
        styles.container,
        swipeEnabled && { transform: [{ translateX }] },
      ]}
    >
      <View style={[styles.iconWrap, isTransfer && styles.iconWrapTransfer]}>
        <Ionicons name={iconName} size={20} color={iconColor} />
      </View>

      <View style={styles.details}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {mainTitle}
            {subCategory ? (
              <Text style={styles.subCategoryTitle}>
                {` • ${getLocalizedSubCategoryName(subCategory, language)}`}
              </Text>
            ) : null}
          </Text>
          {isScheduled ? (
            <View style={styles.scheduledBadge}>
              <Text style={styles.scheduledBadgeText}>{tr('Terjadwal', 'Scheduled')}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.subtitle} numberOfLines={1}>
          {walletLabel} • {formatDateShort(transaction.date)}
          {transaction.note ? ` • ${transaction.note}` : ''}
        </Text>
      </View>

      <View style={styles.right}>
        <Text style={[styles.amount, { color: amountColor }]} numberOfLines={1}>
          {hideBalances
            ? getMaskedCurrency(currency)
            : `${amountPrefix}${formatRupiah(transaction.amount)}`}
        </Text>
        {onEdit || onDelete ? (
          <View style={styles.actionRow}>
            {onEdit ? (
              <Pressable
                onPress={() => onEdit(transaction)}
                hitSlop={8}
                accessibilityLabel="Edit transaksi"
                style={styles.actionBtn}
              >
                <Ionicons name="create-outline" size={16} color={colors.primary} />
              </Pressable>
            ) : null}
            {onDelete ? (
              <Pressable
                onPress={() => onDelete(transaction.id)}
                hitSlop={8}
                accessibilityLabel="Hapus transaksi"
                style={styles.actionBtn}
              >
                <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </Animated.View>
  );

  if (!swipeEnabled) {
    return cardContent;
  }

  return (
    <View
      style={styles.swipeWrapper}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0) rowWidthRef.current = w;
      }}
    >
      {isSwiping ? (
        <View style={[styles.swipeUnderlay, { backgroundColor: underlayBg }]}>
          <View style={styles.swipeAction}>
            <Ionicons
              name={showDeleteUnderlay ? 'trash-outline' : 'create-outline'}
              size={18}
              color={underlayFg}
            />
            <Text style={[styles.swipeActionLabel, { color: underlayFg }]}>
              {showDeleteUnderlay ? 'Hapus' : 'Edit'}
            </Text>
          </View>
        </View>
      ) : null}

      <GestureDetector gesture={panGesture}>{cardContent}</GestureDetector>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    swipeWrapper: {
      position: 'relative',
      borderRadius: 12,
      overflow: 'hidden',
    },
    swipeUnderlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      borderRadius: 12,
      alignItems: 'flex-end',
      justifyContent: 'center',
      paddingHorizontal: 18,
    },
    swipeAction: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    swipeActionLabel: {
      fontSize: 13,
      fontWeight: '700',
    },
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    iconWrap: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconWrapTransfer: {
      backgroundColor: colors.transferBg,
    },
    details: {
      flex: 1,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    title: {
      flexShrink: 1,
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
    },
    subCategoryTitle: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.textMuted,
    },
    scheduledBadge: {
      backgroundColor: colors.primaryLight,
      borderRadius: 999,
      paddingHorizontal: 7,
      paddingVertical: 1.5,
    },
    scheduledBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.primary,
    },
    subtitle: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    right: {
      alignItems: 'flex-end',
      gap: 4,
    },
    amount: {
      fontSize: 14,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    actionBtn: {
      padding: 2,
    },
  });
