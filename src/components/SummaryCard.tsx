import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { formatRupiah, getMaskedCurrency } from '../utils/format';

interface SummaryCardProps {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  todayExpense: number;
  periodLabel?: string | null;
  hideBalances: boolean;
  onToggleHideBalances: () => void;
  onPressIncome?: () => void;
  onPressExpense?: () => void;
  onPressTodayExpense?: () => void;
}

export function SummaryCard({
  totalBalance,
  monthlyIncome,
  monthlyExpense,
  todayExpense,
  periodLabel,
  hideBalances,
  onToggleHideBalances,
  onPressIncome,
  onPressExpense,
  onPressTodayExpense,
}: SummaryCardProps) {
  const { colors } = useTheme();
  const { currency } = useCurrency();
  const { tr } = useLanguage();
  const maskedCurrency = getMaskedCurrency(currency);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const balanceOpacity = useRef(new Animated.Value(1)).current;
  const prevHideRef = useRef(hideBalances);

  useEffect(() => {
    if (prevHideRef.current === hideBalances) return;
    prevHideRef.current = hideBalances;
    balanceOpacity.setValue(0.25);
    Animated.timing(balanceOpacity, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [hideBalances, balanceOpacity]);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>{tr('Total Saldo', 'Total Balance')}</Text>
        <Pressable
          onPress={onToggleHideBalances}
          hitSlop={8}
          style={styles.eyeBtn}
          accessibilityLabel={
            hideBalances
              ? tr('Tampilkan saldo', 'Show balances')
              : tr('Sembunyikan saldo', 'Hide balances')
          }
        >
          <Ionicons
            name={hideBalances ? 'eye-off-outline' : 'eye-outline'}
            size={18}
            color={colors.textMuted}
          />
        </Pressable>
      </View>
      <Animated.Text style={[styles.balance, { opacity: balanceOpacity }]}>
        {hideBalances ? maskedCurrency : formatRupiah(totalBalance)}
      </Animated.Text>
      {periodLabel ? (
        <Text style={styles.periodText}>
          {tr('Periode', 'Period')}: {periodLabel}
        </Text>
      ) : null}

      <View style={styles.row}>
        <Pressable
          style={({ pressed }) => [styles.statBox, pressed && styles.statBoxPressed]}
          onPress={onPressIncome}
          disabled={!onPressIncome}
          accessibilityRole="button"
          accessibilityLabel={tr(
            'Lihat laporan pemasukan bulan ini',
            'View this month’s income report',
          )}
        >
          <View style={[styles.iconBadge, { backgroundColor: colors.incomeBg }]}>
            <Ionicons name="arrow-down" size={16} color={colors.income} />
          </View>
          <View style={styles.statText}>
            <Text style={styles.statLabel}>{tr('Pemasukan Bulan Ini', 'Monthly Income')}</Text>
            <Animated.Text
              style={[styles.statValue, { color: colors.income, opacity: balanceOpacity }]}
              numberOfLines={1}
            >
              {hideBalances ? maskedCurrency : formatRupiah(monthlyIncome)}
            </Animated.Text>
          </View>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.statBox, pressed && styles.statBoxPressed]}
          onPress={onPressExpense}
          disabled={!onPressExpense}
          accessibilityRole="button"
          accessibilityLabel={tr(
            'Lihat laporan pengeluaran bulan ini',
            'View this month’s expense report',
          )}
        >
          <View style={[styles.iconBadge, { backgroundColor: colors.expenseBg }]}>
            <Ionicons name="arrow-up" size={16} color={colors.expense} />
          </View>
          <View style={styles.statText}>
            <Text style={styles.statLabel}>{tr('Pengeluaran Bulan Ini', 'Monthly Expense')}</Text>
            <Animated.Text
              style={[styles.statValue, { color: colors.expense, opacity: balanceOpacity }]}
              numberOfLines={1}
            >
              {hideBalances ? maskedCurrency : formatRupiah(monthlyExpense)}
            </Animated.Text>
          </View>
        </Pressable>
      </View>

      <Pressable
        style={({ pressed }) => [styles.todayRow, pressed && styles.statBoxPressed]}
        onPress={onPressTodayExpense}
        disabled={!onPressTodayExpense}
        accessibilityRole="button"
        accessibilityLabel={tr(
          'Lihat laporan pengeluaran hari ini',
          'View today’s expense report',
        )}
      >
        <View style={styles.todayLeft}>
          <Ionicons name="today-outline" size={15} color={colors.textMuted} />
          <Text style={styles.todayLabel}>{tr('Pengeluaran Hari Ini', 'Today’s Expense')}</Text>
        </View>
        <Animated.Text
          style={[
            styles.todayValue,
            { color: todayExpense > 0 ? colors.expense : colors.textMuted, opacity: balanceOpacity },
          ]}
          numberOfLines={1}
        >
          {hideBalances ? maskedCurrency : formatRupiah(todayExpense)}
        </Animated.Text>
      </Pressable>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.border,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    label: {
      fontSize: 13,
      color: colors.textMuted,
      fontWeight: '500',
    },
    eyeBtn: {
      padding: 2,
    },
    balance: {
      fontSize: 28,
      fontWeight: '700',
      color: colors.text,
      marginTop: 4,
      marginBottom: 16,
      fontVariant: ['tabular-nums'],
    },
    periodText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
      marginTop: -10,
      marginBottom: 14,
    },
    row: {
      flexDirection: 'row',
      gap: 12,
    },
    statBox: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceElevated,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      gap: 8,
    },
    statBoxPressed: {
      opacity: 0.78,
      borderColor: colors.primary,
    },
    iconBadge: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statText: {
      flex: 1,
    },
    statLabel: {
      fontSize: 11,
      color: colors.textMuted,
    },
    statValue: {
      fontSize: 13,
      fontWeight: '700',
      marginTop: 2,
      fontVariant: ['tabular-nums'],
    },
    todayRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceElevated,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 8,
      marginTop: 10,
    },
    todayLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    todayLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    todayValue: {
      fontSize: 13,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
  });
