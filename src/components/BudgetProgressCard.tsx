import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ThemeColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { CategoryBudgetProgress, getBudgetBarColor } from '../utils/budget';
import { formatRupiah, MASKED_RUPIAH } from '../utils/format';

interface BudgetProgressCardProps {
  items: CategoryBudgetProgress[];
  title?: string;
  hideBalances?: boolean;
  onPressManage?: () => void;
}

export function BudgetProgressCard({
  items,
  title = 'Anggaran Bulanan',
  hideBalances = false,
  onPressManage,
}: BudgetProgressCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (items.length === 0) return null;

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <Ionicons name="speedometer-outline" size={18} color={colors.primary} />
          <Text style={styles.title}>{title}</Text>
        </View>
        {onPressManage ? (
          <Pressable onPress={onPressManage} hitSlop={8}>
            <Text style={styles.manageLink}>Atur</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.card}>
        {items.map((item, idx) => {
          const barColor = getBudgetBarColor(item.status, colors);
          const fillPct = Math.min(100, Math.max(item.spent > 0 ? 3 : 0, item.percentage));
          const spentStr = hideBalances ? MASKED_RUPIAH : formatRupiah(item.spent);
          const budgetStr = hideBalances ? MASKED_RUPIAH : formatRupiah(item.budget);
          const remainingAbs = Math.abs(item.remaining);
          const statusSub = hideBalances
            ? `${item.percentage.toFixed(0)}% terpakai`
            : item.remaining < 0
              ? `Melebihi ${formatRupiah(remainingAbs)}`
              : `Sisa ${formatRupiah(remainingAbs)}`;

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
                    {item.category.name}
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
