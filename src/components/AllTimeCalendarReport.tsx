import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  getLocalizedCategoryName,
  getLocalizedSubCategoryName,
} from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { Category, Transaction } from '../types/finance';
import {
  formatCompactRupiah,
  formatDateGroupHeader,
  formatDateShort,
  formatMonthLabel,
  formatRupiah,
  getCurrentMonthPrefix,
  getMaskedCurrency,
  getOffsetIsoDate,
  getTodayIsoDate,
  shiftMonthPrefix,
} from '../utils/format';

const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const WEEKDAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface DaySummary {
  income: number;
  expense: number;
  transactions: Transaction[];
}

interface AllTimeCalendarReportProps {
  transactions: Transaction[];
  categories: Category[];
  hideBalances?: boolean;
  startDate?: string;
  endDate?: string;
  summaryTitle?: string;
  hideMonthHeader?: boolean;
  onEditTransaction?: (transaction: Transaction) => void;
  onAddTransactionForDate?: (dateIso: string) => void;
}

function buildCalendarWeeks(monthPrefix: string): (number | null)[][] {
  const [yearStr, monthStr] = monthPrefix.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  const firstWeekdaySun = new Date(year, monthIndex, 1).getDay();
  const leadingBlanks = (firstWeekdaySun + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(day);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    rows.push(cells.slice(i, i + 7));
  }
  return rows;
}

export function AllTimeCalendarReport({
  transactions,
  categories,
  hideBalances = false,
  startDate,
  endDate,
  summaryTitle,
  hideMonthHeader = false,
  onEditTransaction,
  onAddTransactionForDate,
}: AllTimeCalendarReportProps) {
  const { colors } = useTheme();
  const { currency } = useCurrency();
  const { language, tr } = useLanguage();
  const maskedCurrency = getMaskedCurrency(currency);
  const weekdays = language === 'en' ? WEEKDAYS_EN : WEEKDAYS_ID;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const todayIso = getTodayIsoDate();
  const yesterdayIso = getOffsetIsoDate(-1);
  const currentMonth = getCurrentMonthPrefix();
  const hasRange = Boolean(startDate && endDate);
  const minMonth = hasRange && startDate ? startDate.slice(0, 7) : null;
  const maxMonth = hasRange && endDate ? endDate.slice(0, 7) : null;
  const isSingleMonthRange = Boolean(minMonth && maxMonth && minMonth === maxMonth);

  const [viewMonth, setViewMonth] = useState(
    () => (hasRange && endDate ? endDate.slice(0, 7) : currentMonth),
  );
  const [selectedDate, setSelectedDate] = useState(
    () => (hasRange && endDate ? (todayIso >= startDate! && todayIso <= endDate ? todayIso : endDate) : todayIso),
  );

  useEffect(() => {
    if (!hasRange || !startDate || !endDate) {
      setViewMonth(currentMonth);
      setSelectedDate(todayIso);
      return;
    }
    setSelectedDate((prev) => {
      if (prev >= startDate && prev <= endDate) return prev;
      return todayIso >= startDate && todayIso <= endDate ? todayIso : endDate;
    });
    setViewMonth((prev) => {
      const startMonth = startDate.slice(0, 7);
      const endMonth = endDate.slice(0, 7);
      if (prev >= startMonth && prev <= endMonth) {
        if (todayIso >= startDate && todayIso <= endDate && prev === currentMonth) return prev;
        return prev;
      }
      return todayIso >= startDate && todayIso <= endDate ? currentMonth : endMonth;
    });
  }, [hasRange, startDate, endDate, currentMonth, todayIso]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const { allTimeTotals, dailyMap } = useMemo(() => {
    const byDate = new Map<string, DaySummary>();
    let totalIncome = 0;
    let totalExpense = 0;

    for (const tx of transactions) {
      if (hasRange && startDate && endDate && (tx.date < startDate || tx.date > endDate)) {
        continue;
      }

      let dayEntry = byDate.get(tx.date);
      if (!dayEntry) {
        dayEntry = { income: 0, expense: 0, transactions: [] };
        byDate.set(tx.date, dayEntry);
      }
      dayEntry.transactions.push(tx);

      if (tx.type === 'income') {
        totalIncome += tx.amount;
        dayEntry.income += tx.amount;
      } else if (tx.type === 'expense') {
        totalExpense += tx.amount;
        dayEntry.expense += tx.amount;
      }
    }

    byDate.forEach((entry) => {
      entry.transactions.sort((a, b) => b.createdAt - a.createdAt);
    });

    return {
      allTimeTotals: { income: totalIncome, expense: totalExpense },
      dailyMap: byDate,
    };
  }, [transactions, hasRange, startDate, endDate]);

  const viewedMonthTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    dailyMap.forEach((entry, dateKey) => {
      if (!dateKey.startsWith(viewMonth)) return;
      income += entry.income;
      expense += entry.expense;
    });
    return { income, expense };
  }, [dailyMap, viewMonth]);

  const weeks = useMemo(() => buildCalendarWeeks(viewMonth), [viewMonth]);

  const selectedDayData: DaySummary = dailyMap.get(selectedDate) ?? {
    income: 0,
    expense: 0,
    transactions: [],
  };

  const canStepBack = !minMonth || viewMonth > minMonth;
  const canStepForward = !maxMonth || viewMonth < maxMonth;

  const handleStepMonth = (delta: number) => {
    if (delta < 0 && !canStepBack) return;
    if (delta > 0 && !canStepForward) return;

    const nextMonth = shiftMonthPrefix(viewMonth, delta);
    setViewMonth(nextMonth);

    const todayInNextMonth =
      nextMonth === currentMonth &&
      (!hasRange || !startDate || !endDate || (todayIso >= startDate && todayIso <= endDate));
    if (todayInNextMonth) {
      setSelectedDate(todayIso);
      return;
    }

    let latestInMonth: string | null = null;
    dailyMap.forEach((_val, dateKey) => {
      if (dateKey.startsWith(nextMonth) && (!latestInMonth || dateKey > latestInMonth)) {
        latestInMonth = dateKey;
      }
    });
    if (latestInMonth) {
      setSelectedDate(latestInMonth);
      return;
    }

    const fallback = `${nextMonth}-01`;
    if (hasRange && startDate && fallback < startDate) {
      setSelectedDate(startDate);
    } else if (hasRange && endDate && fallback > endDate) {
      setSelectedDate(endDate);
    } else {
      setSelectedDate(fallback);
    }
  };

  const handleJumpToday = () => {
    setViewMonth(currentMonth);
    setSelectedDate(todayIso);
  };

  const allTimeNet = allTimeTotals.income - allTimeTotals.expense;
  const todayInRange = !hasRange || !startDate || !endDate || (todayIso >= startDate && todayIso <= endDate);
  const showTodayShortcut = todayInRange && (viewMonth !== currentMonth || selectedDate !== todayIso);

  return (
    <View style={styles.wrapper}>
      <View style={styles.allTimeCard}>
        <Text style={styles.cardEyebrow}>
          {summaryTitle
            ? summaryTitle
            : hasRange && startDate && endDate
              ? `${tr('Ringkasan', 'Summary')} (${formatDateShort(startDate)} – ${formatDateShort(endDate)})`
              : tr('Ringkasan Semua Waktu', 'All-Time Summary')}
        </Text>
        <View style={styles.allTimeGrid}>
          <View style={styles.summaryCol}>
            <Text style={styles.summaryLabel}>{tr('Pemasukan', 'Income')}</Text>
            <Text
              style={[styles.summaryValue, { color: colors.income }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {hideBalances ? maskedCurrency : formatRupiah(allTimeTotals.income)}
            </Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCol}>
            <Text style={styles.summaryLabel}>{tr('Pengeluaran', 'Expense')}</Text>
            <Text
              style={[styles.summaryValue, { color: colors.expense }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {hideBalances ? maskedCurrency : formatRupiah(allTimeTotals.expense)}
            </Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCol}>
            <Text style={styles.summaryLabel}>{tr('Selisih', 'Net')}</Text>
            <Text
              style={[
                styles.summaryValue,
                { color: allTimeNet >= 0 ? colors.income : colors.expense },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {hideBalances
                ? maskedCurrency
                : `${allTimeNet > 0 ? '+' : ''}${formatRupiah(allTimeNet)}`}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.calendarCard}>
        {!hideMonthHeader ? (
          <View style={styles.calendarHeader}>
            <Pressable
              onPress={() => handleStepMonth(-1)}
              disabled={!canStepBack}
              hitSlop={8}
              style={[styles.navBtn, !canStepBack && styles.navBtnDisabled]}
              accessibilityLabel={tr('Bulan sebelumnya', 'Previous month')}
            >
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </Pressable>

            <Text style={styles.monthTitle}>{formatMonthLabel(viewMonth)}</Text>

            <Pressable
              onPress={() => handleStepMonth(1)}
              disabled={!canStepForward}
              hitSlop={8}
              style={[styles.navBtn, !canStepForward && styles.navBtnDisabled]}
              accessibilityLabel={tr('Bulan berikutnya', 'Next month')}
            >
              <Ionicons name="chevron-forward" size={18} color={colors.text} />
            </Pressable>
          </View>
        ) : null}

        {!isSingleMonthRange ? (
          <View style={styles.monthSummaryRow}>
            <View style={[styles.monthPill, { backgroundColor: colors.incomeBg }]}>
              <Text style={[styles.monthPillText, { color: colors.income }]} numberOfLines={1}>
                {tr('Masuk', 'In')}: {hideBalances ? maskedCurrency : formatRupiah(viewedMonthTotals.income)}
              </Text>
            </View>
            <View style={[styles.monthPill, { backgroundColor: colors.expenseBg }]}>
              <Text style={[styles.monthPillText, { color: colors.expense }]} numberOfLines={1}>
                {tr('Keluar', 'Out')}: {hideBalances ? maskedCurrency : formatRupiah(viewedMonthTotals.expense)}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.weekRow}>
          {weekdays.map((dayLabel) => (
            <View key={dayLabel} style={styles.weekdayCell}>
              <Text style={styles.weekdayText}>{dayLabel}</Text>
            </View>
          ))}
        </View>

        <View style={styles.grid}>
          {weeks.map((week, rowIdx) => (
            <View key={`week-${rowIdx}`} style={styles.weekRow}>
              {week.map((day, colIdx) => {
                if (day === null) {
                  return <View key={`empty-${rowIdx}-${colIdx}`} style={styles.dayCell} />;
                }

                const cellIso = `${viewMonth}-${String(day).padStart(2, '0')}`;
                const dayData = dailyMap.get(cellIso);
                const income = dayData?.income ?? 0;
                const expense = dayData?.expense ?? 0;
                const isSelected = cellIso === selectedDate;
                const isToday = cellIso === todayIso;
                const isOutsideRange =
                  hasRange &&
                  Boolean(startDate && endDate) &&
                  (cellIso < startDate! || cellIso > endDate!);

                return (
                  <Pressable
                    key={cellIso}
                    style={[
                      styles.dayCell,
                      hasRange && !isOutsideRange && !isSelected && styles.dayCellInRange,
                      !hasRange && isToday && !isSelected && styles.dayCellToday,
                      isSelected && styles.dayCellSelected,
                    ]}
                    onPress={() => setSelectedDate(cellIso)}
                    accessibilityLabel={tr(
                      `Tanggal ${day} ${formatMonthLabel(viewMonth)}`,
                      `Date ${day} ${formatMonthLabel(viewMonth)}`,
                    )}
                  >
                    <Text
                      style={[
                        styles.dayNumber,
                        isOutsideRange && styles.dayNumberOutside,
                        isToday && !isSelected && styles.dayNumberToday,
                        isSelected && styles.dayNumberSelected,
                      ]}
                    >
                      {day}
                    </Text>

                    <View style={styles.dayMetrics}>
                      {income > 0 ? (
                        <Text
                          style={[styles.metricText, { color: colors.income }]}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.7}
                        >
                          {hideBalances ? '+•••' : `+${formatCompactRupiah(income)}`}
                        </Text>
                      ) : null}
                      {expense > 0 ? (
                        <Text
                          style={[styles.metricText, { color: colors.expense }]}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.7}
                        >
                          {hideBalances ? '-•••' : `-${formatCompactRupiah(expense)}`}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        {showTodayShortcut ? (
          <View style={styles.calendarFooter}>
            <Pressable
              onPress={handleJumpToday}
              hitSlop={6}
              style={styles.todayChip}
              accessibilityLabel={tr('Kembali ke tanggal hari ini', 'Back to today')}
            >
              <Ionicons name="today-outline" size={13} color={colors.primary} />
              <Text style={styles.todayChipText}>{tr('Hari Ini', 'Today')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <View style={styles.detailCard}>
        <View style={styles.detailHeader}>
          <View style={styles.detailTitleRow}>
            <Ionicons name="calendar-outline" size={17} color={colors.primary} />
            <Text style={styles.detailTitle} numberOfLines={1}>
              {formatDateGroupHeader(selectedDate, todayIso, yesterdayIso)}
            </Text>
          </View>
          <View style={styles.detailHeaderRight}>
            {selectedDayData.transactions.length > 0 ? (
              <Text style={styles.detailCount}>
                {selectedDayData.transactions.length}{' '}
                {tr(
                  'transaksi',
                  selectedDayData.transactions.length === 1 ? 'transaction' : 'transactions',
                )}
              </Text>
            ) : null}
            {onAddTransactionForDate ? (
              <Pressable
                style={({ pressed }) => [
                  styles.quickAddDayBtn,
                  pressed && styles.quickAddDayBtnPressed,
                ]}
                onPress={() => onAddTransactionForDate(selectedDate)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={tr(
                  `Catat transaksi untuk tanggal ${formatDateShort(selectedDate)}`,
                  `Add transaction for ${formatDateShort(selectedDate)}`,
                )}
              >
                <Ionicons name="add" size={14} color={colors.primary} />
                <Text style={styles.quickAddDayText}>{tr('Catat', 'Add')}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.dayTotalsRow}>
          <View style={[styles.dayTotalBox, { backgroundColor: colors.incomeBg }]}>
            <Text style={styles.dayTotalLabel}>{tr('Pemasukan', 'Income')}</Text>
            <Text
              style={[styles.dayTotalAmount, { color: colors.income }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {hideBalances ? maskedCurrency : formatRupiah(selectedDayData.income)}
            </Text>
          </View>

          <View style={[styles.dayTotalBox, { backgroundColor: colors.expenseBg }]}>
            <Text style={styles.dayTotalLabel}>{tr('Pengeluaran', 'Expense')}</Text>
            <Text
              style={[styles.dayTotalAmount, { color: colors.expense }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {hideBalances ? maskedCurrency : formatRupiah(selectedDayData.expense)}
            </Text>
          </View>
        </View>

        {selectedDayData.transactions.length === 0 ? (
          <View style={styles.emptyDay}>
            <Text style={styles.emptyDayText}>
              {tr('Belum ada transaksi pada tanggal ini.', 'No transactions on this date.')}
            </Text>
          </View>
        ) : (
          <View style={styles.txList}>
            {selectedDayData.transactions.map((tx, idx) => {
              const isTransfer = tx.type === 'transfer';
              const isIncome = tx.type === 'income';
              const cat = isTransfer ? undefined : categoryMap.get(tx.categoryId);
              const subObj =
                tx.subCategoryId && cat?.subCategories
                  ? cat.subCategories.find((s) => s.id === tx.subCategoryId)
                  : undefined;
              const subName = subObj ? getLocalizedSubCategoryName(subObj, language) : undefined;
              const catLabel = cat
                ? getLocalizedCategoryName(cat, language)
                : tr('Transaksi', 'Transaction');

              const title = isTransfer
                ? tr('Transfer Dompet', 'Wallet Transfer')
                : subName
                  ? `${catLabel} • ${subName}`
                  : catLabel;

              const iconName = isTransfer
                ? 'swap-horizontal-outline'
                : ((cat?.icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline');
              const iconColor = isTransfer
                ? colors.transfer
                : cat?.color ?? (isIncome ? colors.income : colors.expense);
              const amountColor = isTransfer
                ? colors.transfer
                : isIncome
                  ? colors.income
                  : colors.expense;
              const prefix = isTransfer ? '' : isIncome ? '+' : '-';

              const isScheduledTx = tx.date > todayIso;
              return (
                <Pressable
                  key={tx.id}
                  onPress={onEditTransaction ? () => onEditTransaction(tx) : undefined}
                  disabled={!onEditTransaction}
                  accessibilityRole={onEditTransaction ? 'button' : undefined}
                  accessibilityLabel={
                    onEditTransaction ? `${tr('Edit transaksi', 'Edit transaction')} ${title}` : undefined
                  }
                  style={({ pressed }) => [
                    styles.txRow,
                    idx > 0 && styles.txDivider,
                    pressed && onEditTransaction && styles.txRowPressed,
                  ]}
                >
                  <View style={styles.txIconBox}>
                    <Ionicons name={iconName} size={16} color={iconColor} />
                  </View>
                  <View style={styles.txInfo}>
                    <Text style={styles.txTitle} numberOfLines={1}>
                      {title}
                    </Text>
                    {tx.note || isScheduledTx ? (
                      <Text style={styles.txNote} numberOfLines={1}>
                        {isScheduledTx ? tr('Terjadwal', 'Scheduled') : ''}
                        {isScheduledTx && tx.note ? ' • ' : ''}
                        {tx.note}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.txAmount, { color: amountColor }]}>
                    {hideBalances ? maskedCurrency : `${prefix}${formatRupiah(tx.amount)}`}
                  </Text>
                  {onEditTransaction ? (
                    <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrapper: {
      gap: 14,
    },
    allTimeCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    cardEyebrow: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    allTimeGrid: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    summaryCol: {
      flex: 1,
      gap: 2,
      paddingHorizontal: 4,
    },
    summaryDivider: {
      width: 1,
      height: 28,
      backgroundColor: colors.border,
    },
    summaryLabel: {
      fontSize: 11,
      color: colors.textMuted,
      fontWeight: '500',
    },
    summaryValue: {
      fontSize: 13,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    calendarCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    calendarHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    navBtn: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    navBtnDisabled: {
      opacity: 0.3,
    },
    monthTitle: {
      flex: 1,
      textAlign: 'center',
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    calendarFooter: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      paddingTop: 2,
    },
    todayChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 20,
      overflow: 'hidden',
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    todayChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
    monthSummaryRow: {
      flexDirection: 'row',
      gap: 8,
    },
    monthPill: {
      flex: 1,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 7,
      alignItems: 'center',
    },
    monthPillText: {
      fontSize: 12,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    weekRow: {
      flexDirection: 'row',
      gap: 3,
    },
    weekdayCell: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 2,
    },
    weekdayText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
    },
    grid: {
      gap: 4,
    },
    dayCell: {
      flex: 1,
      minHeight: 54,
      borderRadius: 10,
      paddingTop: 5,
      paddingBottom: 4,
      paddingHorizontal: 2,
      alignItems: 'center',
      justifyContent: 'flex-start',
      borderWidth: 1,
      borderColor: 'transparent',
    },
    dayCellToday: {
      backgroundColor: colors.surfaceElevated,
      borderColor: colors.border,
    },
    dayCellInRange: {
      backgroundColor: colors.surfaceElevated,
    },
    dayCellSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    dayNumber: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 2,
    },
    dayNumberOutside: {
      color: colors.textMuted,
      opacity: 0.45,
    },
    dayNumberToday: {
      color: colors.primary,
      fontWeight: '700',
    },
    dayNumberSelected: {
      color: colors.primary,
      fontWeight: '800',
    },
    dayMetrics: {
      width: '100%',
      alignItems: 'center',
      gap: 1,
    },
    metricText: {
      width: '100%',
      textAlign: 'center',
      fontSize: 9,
      fontWeight: '700',
      lineHeight: 11,
      fontVariant: ['tabular-nums'],
    },
    detailCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 12,
    },
    detailHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    detailTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      flex: 1,
      minWidth: 0,
    },
    detailTitle: {
      flex: 1,
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    detailHeaderRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexShrink: 0,
    },
    detailCount: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '600',
    },
    quickAddDayBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    quickAddDayBtnPressed: {
      opacity: 0.78,
    },
    quickAddDayText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: colors.primary,
    },
    dayTotalsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    dayTotalBox: {
      flex: 1,
      flexBasis: 0,
      minWidth: 0,
      borderRadius: 10,
      paddingVertical: 8,
      paddingHorizontal: 10,
      gap: 2,
    },
    dayTotalLabel: {
      fontSize: 11,
      color: colors.textMuted,
      fontWeight: '600',
    },
    dayTotalAmount: {
      fontSize: 12,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    emptyDay: {
      paddingVertical: 14,
      alignItems: 'center',
    },
    emptyDayText: {
      fontSize: 13,
      color: colors.textMuted,
    },
    txList: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    txRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
    },
    txRowPressed: {
      opacity: 0.72,
    },
    txDivider: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    txIconBox: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    txInfo: {
      flex: 1,
      gap: 2,
    },
    txTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    txNote: {
      fontSize: 12,
      color: colors.textMuted,
    },
    txAmount: {
      fontSize: 13,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
  });
