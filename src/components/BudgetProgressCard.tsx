import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getLocalizedCategoryName } from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { CategoryBudgetProgress, getBudgetBarColor } from '../utils/budget';
import {
  diffDaysInclusive,
  formatCompactCurrency,
  formatRupiah,
  getCurrencyPrefix,
  getMaskedCurrency,
  getTodayIsoDate,
} from '../utils/format';

interface BudgetProgressCardProps {
  items: CategoryBudgetProgress[];
  title?: string;
  periodEndDate?: string;
  todayIso?: string;
  hideBalances?: boolean;
  onPressManage?: () => void;
}

export function BudgetProgressCard({
  items,
  title,
  periodEndDate,
  todayIso = getTodayIsoDate(),
  hideBalances = false,
  onPressManage,
}: BudgetProgressCardProps) {
  const { colors } = useTheme();
  const { currency } = useCurrency();
  const { language, tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (items.length === 0) return null;
  const resolvedTitle = title ?? tr('Anggaran Bulanan', 'Monthly Budgets');

  const remainingDays =
    periodEndDate && todayIso <= periodEndDate
      ? diffDaysInclusive(todayIso, periodEndDate)
      : null;

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <Ionicons name="speedometer-outline" size={18} color={colors.primary} />
          <Text style={styles.title}>{resolvedTitle}</Text>
        </View>
        {onPressManage ? (
          <Pressable onPress={onPressManage} hitSlop={8}>
            <Text style={styles.manageLink}>{tr('Atur', 'Manage')}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.card}>
        {items.map((item, idx) => {
          const barColor = getBudgetBarColor(item.status, colors);
          const fillPct = Math.min(100, Math.max(item.spent > 0 ? 3 : 0, item.percentage));
          const maskedCurrency = getMaskedCurrency(currency);
          const spentStr = hideBalances ? maskedCurrency : formatRupiah(item.spent);
          const budgetStr = hideBalances ? maskedCurrency : formatRupiah(item.budget);
          const remainingAbs = Math.abs(item.remaining);
          const dailyScale = 10 ** currency.decimalDigits;
          const dailyAllowance =
            remainingDays && item.remaining > 0
              ? currency.decimalDigits > 0
                ? Math.floor((item.remaining / remainingDays) * dailyScale) / dailyScale
                : Math.floor(item.remaining / remainingDays)
              : null;
          const dailyHint =
            dailyAllowance !== null
              ? ` • ~${getCurrencyPrefix(currency)}${formatCompactCurrency(dailyAllowance, currency)}/${tr('hr', 'd')}`
              : '';
          const statusSub = hideBalances
            ? `${item.percentage.toFixed(0)}% ${tr('terpakai', 'used')}`
            : item.remaining < 0
              ? `${tr('Melebihi', 'Over by')} ${formatRupiah(remainingAbs)}`
              : `${tr('Sisa', 'Remaining')} ${formatRupiah(remainingAbs)}${dailyHint}`;

          return (
            <View
              key={item.category.id}
              style={[styles.itemBlock, idx > 0 && styles.itemDivider]}
            >
              <View style={styles.itemTop}>
                <View style={styles.catLeft}>
                  <Ionicons
                    name={
                      (item.category.icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'
                    }
                    size={16}
                    color={item.category.color}
                  />
                  <Text style={styles.catName} numberOfLines={1}>
                    {getLocalizedCategoryName(item.category, language)}
                  </Text>
                </View>
                <Text style={[styles.pctText, { color: barColor }]}>
                  {item.percentage.toFixed(0)}%
                </Text>
              </View>

              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${fillPct}%`,
                      backgroundColor: barColor,
                    },
                  ]}
                />
              </View>

              <View style={styles.itemBottom}>
                <Text style={styles.amountsText}>
                  {spentStr} / {budgetStr}
                </Text>
                <Text
                  style={[
                    styles.statusText,
                    item.status === 'over' && { color: colors.expense, fontWeight: '600' },
                    item.status === 'warning' && { color: '#D97706', fontWeight: '600' },
                  ]}
                >
                  {statusSub}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    section: {
      gap: 10,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 4,
    },
    titleGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    title: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    manageLink: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.primary,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    itemBlock: {
      gap: 6,
    },
    itemDivider: {
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    itemTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    catLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    catName: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    pctText: {
      fontSize: 12,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    track: {
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.surfaceElevated,
      overflow: 'hidden',
    },
    fill: {
      height: '100%',
      borderRadius: 4,
    },
    itemBottom: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    amountsText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    statusText: {
      fontSize: 11,
      color: colors.textMuted,
    },
  });
