import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AllTimeCalendarReport } from '../components/AllTimeCalendarReport';
import { BottomSheetModal } from '../components/BottomSheetModal';
import { BudgetProgressCard } from '../components/BudgetProgressCard';
import { CalendarPickerOverlay } from '../components/CalendarPickerOverlay';
import { DonutChart, DonutSlice } from '../components/DonutChart';
import {
  getLocalizedCategoryName,
  getLocalizedSubCategoryName,
} from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  Category,
  CategoryType,
  ReportPeriodMode,
  ReportViewPreset,
  SubCategorySettings,
  Transaction,
  TransactionDateRangeFilter,
} from '../types/finance';
import { buildCategoryBudgetProgressList } from '../utils/budget';
import {
  formatDateRangeLabel,
  formatDateShort,
  formatPeriodLabel,
  formatRupiah,
  getCurrentMonthPrefix,
  getCurrentPeriodKey,
  getOffsetIsoDate,
  getPeriodRange,
  getTodayIsoDate,
  shiftMonthPrefix,
} from '../utils/format';

interface ReportsScreenProps {
  transactions: Transaction[];
  categories: Category[];
  monthStartDay: number;
  hideBalances?: boolean;
  subCategorySettings?: SubCategorySettings;
  reportPreset?: ReportViewPreset | null;
  scrollToTopSignal?: number;
  onOpenBudgets?: () => void;
  onEditTransaction?: (transaction: Transaction) => void;
  onAddTransactionForDate?: (dateIso: string) => void;
  onViewCategoryTransactions: (
    categoryId: string,
    type: CategoryType,
    month: string | null,
    dateRange?: TransactionDateRangeFilter | null,
  ) => void;
}

type ReportViewMode = 'chart' | 'calendar';

const FULL_MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTH_GRID_ROWS: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [9, 10, 11],
];

const PERIOD_OPTIONS: {
  key: ReportPeriodMode;
  label: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    key: 'day',
    label: 'Harian',
    description: 'Ringkasan transaksi per hari (hari ini / sebelumnya)',
    icon: 'today-outline',
  },
  {
    key: 'week',
    label: 'Mingguan',
    description: 'Ringkasan 7 hari terakhir atau per minggu',
    icon: 'time-outline',
  },
  {
    key: 'month',
    label: 'Bulanan',
    description: 'Per bulan mengikuti siklus awal gajian',
    icon: 'calendar-outline',
  },
  {
    key: 'year',
    label: 'Tahunan',
    description: 'Akumulasi pemasukan & pengeluaran 1 tahun',
    icon: 'layers-outline',
  },
  {
    key: 'custom',
    label: 'Periode',
    description: 'Tentukan rentang tanggal mulai & akhir sendiri',
    icon: 'options-outline',
  },
  {
    key: 'all',
    label: 'Semua Waktu',
    description: 'Seluruh riwayat transaksi yang tercatat',
    icon: 'infinite-outline',
  },
];

interface SubCategoryBreakdownItem {
  id: string;
  label: string;
  value: number;
  count: number;
  percentage: number;
}

interface CategoryBreakdownItem extends DonutSlice {
  icon: string;
  count: number;
  percentage: number;
  subBreakdowns: SubCategoryBreakdownItem[];
}

export function ReportsScreen({
  transactions,
  categories,
  monthStartDay,
  hideBalances = false,
  subCategorySettings = { expense: false, income: false },
  reportPreset,
  scrollToTopSignal = 0,
  onOpenBudgets,
  onEditTransaction,
  onAddTransactionForDate,
  onViewCategoryTransactions,
}: ReportsScreenProps) {
  const { colors } = useTheme();
  useCurrency();
  const { language, tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const fullMonthNames = useMemo(
    () =>
      language === 'en'
        ? [
            'January',
            'February',
            'March',
            'April',
            'May',
            'June',
            'July',
            'August',
            'September',
            'October',
            'November',
            'December',
          ]
        : FULL_MONTH_NAMES,
    [language],
  );
  const periodOptions = useMemo(
    () =>
      PERIOD_OPTIONS.map((opt) => ({
        ...opt,
        label:
          opt.key === 'day'
            ? tr('Harian', 'Daily')
            : opt.key === 'week'
              ? tr('Mingguan', 'Weekly')
              : opt.key === 'month'
                ? tr('Bulanan', 'Monthly')
                : opt.key === 'year'
                  ? tr('Tahunan', 'Yearly')
                  : opt.key === 'custom'
                    ? tr('Periode', 'Custom')
                    : tr('Semua Waktu', 'All Time'),
        description:
          opt.key === 'day'
            ? tr(
                'Ringkasan transaksi per hari (hari ini / sebelumnya)',
                'Daily transaction summary (today / previous days)',
              )
            : opt.key === 'week'
              ? tr(
                  'Ringkasan 7 hari terakhir atau per minggu',
                  'Last 7 days or weekly summary',
                )
              : opt.key === 'month'
                ? tr(
                    'Per bulan mengikuti siklus awal gajian',
                    'Monthly based on your billing cycle start date',
                  )
                : opt.key === 'year'
                  ? tr(
                      'Akumulasi pemasukan & pengeluaran 1 tahun',
                      'Full-year income & expense summary',
                    )
                  : opt.key === 'custom'
                    ? tr(
                        'Tentukan rentang tanggal mulai & akhir sendiri',
                        'Choose your own start & end date range',
                      )
                    : tr(
                        'Seluruh riwayat transaksi yang tercatat',
                        'Complete recorded transaction history',
                      ),
      })),
    [tr],
  );

  useEffect(() => {
    if (!scrollToTopSignal) return;
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  }, [scrollToTopSignal]);

  const [selectedType, setSelectedType] = useState<CategoryType>('expense');
  const [periodMode, setPeriodMode] = useState<ReportPeriodMode>('month');
  const [viewMode, setViewMode] = useState<ReportViewMode>('chart');
  const [periodPickerVisible, setPeriodPickerVisible] = useState(false);
  const [monthPickerVisible, setMonthPickerVisible] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => new Date().getFullYear());
  const [dayOffset, setDayOffset] = useState(0);
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentPeriodKey(monthStartDay));
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [customStartDate, setCustomStartDate] = useState(() => `${getCurrentMonthPrefix()}-01`);
  const [customEndDate, setCustomEndDate] = useState(() => getTodayIsoDate());
  const [pickingRangeTarget, setPickingRangeTarget] = useState<'start' | 'end' | null>(null);
  const monthStartDayRef = useRef(monthStartDay);
  monthStartDayRef.current = monthStartDay;

  useEffect(() => {
    setSelectedMonth(getCurrentPeriodKey(monthStartDay));
    setSelectedCategoryId(null);
  }, [monthStartDay]);

  useEffect(() => {
    if (!reportPreset) return;
    setSelectedType(reportPreset.type);
    setPeriodMode(reportPreset.periodMode ?? 'month');
    setViewMode('chart');
    setDayOffset(0);
    setWeekOffset(0);
    setSelectedMonth(getCurrentPeriodKey(monthStartDayRef.current));
    setSelectedYear(new Date().getFullYear());
    setSelectedCategoryId(null);
  }, [reportPreset]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const activePeriodOption = useMemo(
    () => periodOptions.find((opt) => opt.key === periodMode) ?? periodOptions[2],
    [periodOptions, periodMode],
  );

  const periodRange = useMemo<{ startDate: string; endDate: string } | null>(() => {
    if (periodMode === 'all') return null;
    if (periodMode === 'day') {
      const iso = getOffsetIsoDate(dayOffset);
      return { startDate: iso, endDate: iso };
    }
    if (periodMode === 'week') {
      return {
        startDate: getOffsetIsoDate(weekOffset * 7 - 6),
        endDate: getOffsetIsoDate(weekOffset * 7),
      };
    }
    if (periodMode === 'year') {
      return {
        startDate: `${selectedYear}-01-01`,
        endDate: `${selectedYear}-12-31`,
      };
    }
    if (periodMode === 'custom') {
      return {
        startDate: customStartDate,
        endDate: customEndDate,
      };
    }
    return getPeriodRange(selectedMonth, monthStartDay);
  }, [
    periodMode,
    dayOffset,
    weekOffset,
    selectedYear,
    selectedMonth,
    monthStartDay,
    customStartDate,
    customEndDate,
  ]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'all') return tr('Semua Waktu', 'All Time');
    if (periodMode === 'day' && periodRange) {
      const shortDate = formatDateShort(periodRange.startDate);
      if (dayOffset === 0) return `${tr('Hari Ini', 'Today')} • ${shortDate}`;
      if (dayOffset === -1) return `${tr('Kemarin', 'Yesterday')} • ${shortDate}`;
      return shortDate;
    }
    if (periodMode === 'week' && periodRange) {
      const rangeLabel = formatDateRangeLabel(periodRange.startDate, periodRange.endDate);
      return weekOffset === 0
        ? tr(`7 Hari Terakhir (${rangeLabel})`, `Last 7 Days (${rangeLabel})`)
        : rangeLabel;
    }
    if (periodMode === 'year') {
      return `${tr('Tahun', 'Year')} ${selectedYear}`;
    }
    if (periodMode === 'custom' && periodRange) {
      return formatDateRangeLabel(periodRange.startDate, periodRange.endDate);
    }
    return formatPeriodLabel(selectedMonth, monthStartDay);
  }, [
    periodMode,
    periodRange,
    dayOffset,
    weekOffset,
    selectedYear,
    selectedMonth,
    monthStartDay,
    language,
    tr,
  ]);

  const { breakdown, totalAmount } = useMemo(() => {
    if (viewMode !== 'chart') {
      return { breakdown: [], totalAmount: 0 };
    }

    const totalsByCat = new Map<
      string,
      {
        value: number;
        count: number;
        subs: Map<string, { value: number; count: number }>;
        hasSubMatch: boolean;
      }
    >();
    let total = 0;

    for (const tx of transactions) {
      if (tx.type !== selectedType) continue;
      if (periodRange && (tx.date < periodRange.startDate || tx.date > periodRange.endDate)) {
        continue;
      }

      total += tx.amount;
      const cat = categoryMap.get(tx.categoryId);
      const validSub =
        tx.subCategoryId && cat?.subCategories?.some((s) => s.id === tx.subCategoryId)
          ? tx.subCategoryId
          : '__general__';

      let existing = totalsByCat.get(tx.categoryId);
      if (!existing) {
        existing = { value: 0, count: 0, subs: new Map(), hasSubMatch: false };
        totalsByCat.set(tx.categoryId, existing);
      }
      existing.value += tx.amount;
      existing.count += 1;
      if (validSub !== '__general__') {
        existing.hasSubMatch = true;
      }
      const subStat = existing.subs.get(validSub);
      if (subStat) {
        subStat.value += tx.amount;
        subStat.count += 1;
      } else {
        existing.subs.set(validSub, { value: tx.amount, count: 1 });
      }
    }

    const items: CategoryBreakdownItem[] = [];
    totalsByCat.forEach((stat, catId) => {
      const cat = categoryMap.get(catId);
      const subMap = new Map(
        (cat?.subCategories ?? []).map((s) => [s.id, getLocalizedSubCategoryName(s, language)]),
      );
      const subBreakdowns: SubCategoryBreakdownItem[] = [];

      if (subCategorySettings[selectedType] && stat.hasSubMatch) {
        stat.subs.forEach((subStat, subId) => {
          subBreakdowns.push({
            id: subId,
            label:
              subId === '__general__'
                ? tr('Umum', 'General')
                : subMap.get(subId) ?? tr('Lainnya', 'Other'),
            value: subStat.value,
            count: subStat.count,
            percentage: stat.value > 0 ? (subStat.value / stat.value) * 100 : 0,
          });
        });
        subBreakdowns.sort((a, b) => b.value - a.value);
      }

      items.push({
        id: catId,
        label: cat ? getLocalizedCategoryName(cat, language) : tr('Lainnya', 'Other'),
        icon: cat?.icon ?? 'pricetag-outline',
        color: cat?.color ?? colors.primary,
        value: stat.value,
        count: stat.count,
        percentage: total > 0 ? (stat.value / total) * 100 : 0,
        subBreakdowns,
      });
    });

    items.sort((a, b) => b.value - a.value);
    return { breakdown: items, totalAmount: total };
  }, [
    transactions,
    selectedType,
    viewMode,
    periodRange,
    categoryMap,
    colors.primary,
    subCategorySettings,
    language,
    tr,
  ]);

  const budgetItems = useMemo(() => {
    if (selectedType !== 'expense' || periodMode !== 'month' || !periodRange) return [];
    return buildCategoryBudgetProgressList(
      categories,
      transactions,
      periodRange.startDate,
      periodRange.endDate,
    );
  }, [selectedType, periodMode, categories, transactions, periodRange]);

  const handleChangeType = (type: CategoryType) => {
    setSelectedType(type);
    setSelectedCategoryId(null);
  };

  const handleChangePeriod = (mode: ReportPeriodMode) => {
    setPeriodMode(mode);
    setSelectedCategoryId(null);
    setPeriodPickerVisible(false);
  };

  const handleOpenMonthPicker = () => {
    const [yearStr] = selectedMonth.split('-');
    const parsedYear = Number(yearStr);
    setPickerYear(Number.isFinite(parsedYear) ? parsedYear : new Date().getFullYear());
    setMonthPickerVisible(true);
  };

  const handlePickMonth = (monthPrefix: string) => {
    setSelectedMonth(monthPrefix);
    setSelectedCategoryId(null);
    setMonthPickerVisible(false);
  };

  const handleChangeViewMode = (mode: ReportViewMode) => {
    setViewMode(mode);
    setSelectedCategoryId(null);
  };

  const handleStepPeriod = (delta: number) => {
    if (periodMode === 'day') {
      setDayOffset((prev) => Math.min(0, prev + delta));
    } else if (periodMode === 'week') {
      setWeekOffset((prev) => Math.min(0, prev + delta));
    } else if (periodMode === 'year') {
      setSelectedYear((prev) => prev + delta);
    } else {
      setSelectedMonth((prev) => shiftMonthPrefix(prev, delta));
    }
    setSelectedCategoryId(null);
  };

  const isStepForwardDisabled =
    (periodMode === 'day' && dayOffset >= 0) || (periodMode === 'week' && weekOffset >= 0);

  const handleSelectCustomDate = (pickedIso: string) => {
    if (pickingRangeTarget === 'start') {
      setCustomStartDate(pickedIso);
      if (pickedIso > customEndDate) {
        setCustomEndDate(pickedIso);
      }
    } else if (pickingRangeTarget === 'end') {
      setCustomEndDate(pickedIso);
      if (pickedIso < customStartDate) {
        setCustomStartDate(pickedIso);
      }
    }
    setPickingRangeTarget(null);
  };

  return (
    <View style={styles.screenRoot}>
    <ScrollView
      ref={scrollViewRef}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <Pressable
        style={styles.container}
        disabled={viewMode !== 'chart' || selectedCategoryId === null}
        onPress={() => setSelectedCategoryId(null)}
      >
        <View style={styles.controlsRow}>
          <Pressable
            style={styles.periodPickerBtn}
            onPress={() => setPeriodPickerVisible(true)}
            accessibilityLabel={tr(
              `Kategori periode: ${activePeriodOption.label}. Ketuk untuk ubah`,
              `Period type: ${activePeriodOption.label}. Tap to change`,
            )}
          >
            <Ionicons name={activePeriodOption.icon} size={16} color={colors.primary} />
            <Text style={styles.periodPickerText} numberOfLines={1}>
              {activePeriodOption.label}
            </Text>
            <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
          </Pressable>

          <View style={styles.viewSwitch}>
            <Pressable
              style={[styles.viewSwitchBtn, viewMode === 'chart' && styles.viewSwitchBtnActive]}
              onPress={() => handleChangeViewMode('chart')}
              accessibilityLabel={tr('Tampilan Grafik Pie', 'Pie Chart View')}
            >
              <Ionicons
                name="pie-chart-outline"
                size={15}
                color={viewMode === 'chart' ? '#FFFFFF' : colors.textMuted}
              />
              <Text
                style={[styles.viewSwitchText, viewMode === 'chart' && styles.viewSwitchTextActive]}
              >
                {tr('Grafik', 'Chart')}
              </Text>
            </Pressable>
            <Pressable
              style={[styles.viewSwitchBtn, viewMode === 'calendar' && styles.viewSwitchBtnActive]}
              onPress={() => handleChangeViewMode('calendar')}
              accessibilityLabel={tr('Tampilan Kalender', 'Calendar View')}
            >
              <Ionicons
                name="calendar-outline"
                size={15}
                color={viewMode === 'calendar' ? '#FFFFFF' : colors.textMuted}
              />
              <Text
                style={[
                  styles.viewSwitchText,
                  viewMode === 'calendar' && styles.viewSwitchTextActive,
                ]}
              >
                {tr('Kalender', 'Calendar')}
              </Text>
            </Pressable>
          </View>
        </View>

        {periodMode === 'custom' ? (
          <View style={styles.rangeCard}>
            <Text style={styles.rangeEyebrow}>{tr('Rentang Tanggal Kustom', 'Custom Date Range')}</Text>
            <View style={styles.rangeRow}>
              <Pressable
                style={styles.rangeBtn}
                onPress={() => setPickingRangeTarget('start')}
                accessibilityLabel={tr('Pilih tanggal mulai', 'Select start date')}
              >
                <Text style={styles.rangeBtnLabel}>{tr('Dari Tanggal', 'From Date')}</Text>
                <View style={styles.rangeBtnValueRow}>
                  <Ionicons name="calendar-outline" size={15} color={colors.primary} />
                  <Text style={styles.rangeBtnValue} numberOfLines={1}>
                    {formatDateShort(customStartDate)}
                  </Text>
                </View>
              </Pressable>

              <Ionicons name="arrow-forward" size={16} color={colors.textMuted} />

              <Pressable
                style={styles.rangeBtn}
                onPress={() => setPickingRangeTarget('end')}
                accessibilityLabel={tr('Pilih tanggal akhir', 'Select end date')}
              >
                <Text style={styles.rangeBtnLabel}>{tr('Sampai Tanggal', 'To Date')}</Text>
                <View style={styles.rangeBtnValueRow}>
                  <Ionicons name="calendar-outline" size={15} color={colors.primary} />
                  <Text style={styles.rangeBtnValue} numberOfLines={1}>
                    {formatDateShort(customEndDate)}
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>
        ) : periodMode !== 'all' ? (
          <View style={styles.monthStepper}>
            <Pressable
              onPress={() => handleStepPeriod(-1)}
              hitSlop={8}
              accessibilityLabel={
                periodMode === 'day'
                  ? tr('Hari sebelumnya', 'Previous day')
                  : periodMode === 'week'
                    ? tr('7 hari sebelumnya', 'Previous 7 days')
                    : periodMode === 'year'
                      ? tr('Tahun sebelumnya', 'Previous year')
                      : tr('Bulan sebelumnya', 'Previous month')
              }
            >
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </Pressable>
            {periodMode === 'month' ? (
              <Pressable
                style={styles.monthLabelPressable}
                onPress={handleOpenMonthPicker}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={tr(
                  `Pilih bulan, saat ini ${periodLabel}`,
                  `Select month, currently ${periodLabel}`,
                )}
              >
                <Text style={styles.monthLabelInline} numberOfLines={1}>
                  {periodLabel}
                </Text>
                <Ionicons name="chevron-down" size={14} color={colors.primary} />
              </Pressable>
            ) : (
              <Text style={styles.monthLabel} numberOfLines={1}>
                {periodLabel}
              </Text>
            )}
            <Pressable
              onPress={() => handleStepPeriod(1)}
              disabled={isStepForwardDisabled}
              hitSlop={8}
              style={isStepForwardDisabled ? styles.stepperDisabled : undefined}
              accessibilityLabel={
                periodMode === 'day'
                  ? tr('Hari berikutnya', 'Next day')
                  : periodMode === 'week'
                    ? tr('7 hari berikutnya', 'Next 7 days')
                    : periodMode === 'year'
                      ? tr('Tahun berikutnya', 'Next year')
                      : tr('Bulan berikutnya', 'Next month')
              }
            >
              <Ionicons name="chevron-forward" size={18} color={colors.text} />
            </Pressable>
          </View>
        ) : null}

        {viewMode === 'calendar' ? (
          <AllTimeCalendarReport
            transactions={transactions}
            categories={categories}
            startDate={periodRange?.startDate}
            endDate={periodRange?.endDate}
            summaryTitle={`${tr('Ringkasan', 'Summary')} ${periodLabel}`}
            hideMonthHeader={
              periodMode === 'day' || (periodMode === 'month' && monthStartDay <= 1)
            }
            onEditTransaction={onEditTransaction}
            onAddTransactionForDate={onAddTransactionForDate}
          />
        ) : (
          <>
            <View style={styles.typeToggle}>
              <Pressable
                style={[styles.typeBtn, selectedType === 'expense' && styles.typeBtnExpense]}
                onPress={() => handleChangeType('expense')}
              >
                <Text
                  style={[styles.typeText, selectedType === 'expense' && styles.typeTextActive]}
                >
                  {tr('Pengeluaran', 'Expense')}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.typeBtn, selectedType === 'income' && styles.typeBtnIncome]}
                onPress={() => handleChangeType('income')}
              >
                <Text
                  style={[styles.typeText, selectedType === 'income' && styles.typeTextActive]}
                >
                  {tr('Pemasukan', 'Income')}
                </Text>
              </Pressable>
            </View>

            <View style={styles.chartCard}>
              <DonutChart
                data={breakdown}
                total={totalAmount}
                centerLabel={
                  selectedType === 'expense'
                    ? tr('Total Pengeluaran', 'Total Expense')
                    : tr('Total Pemasukan', 'Total Income')
                }
                selectedId={selectedCategoryId}
                onSelectSlice={setSelectedCategoryId}
              />
              {breakdown.length > 0 ? (
                <Text style={styles.hintText}>
                  {tr(
                    'Ketuk grafik atau kategori di bawah untuk melihat detailnya',
                    'Tap the chart or a category below to see details',
                  )}
                </Text>
              ) : null}
            </View>

            <BudgetProgressCard
              items={budgetItems}
              title={`${tr('Anggaran', 'Budgets')} (${periodLabel})`}
              periodEndDate={periodMode === 'month' ? periodRange?.endDate : undefined}
              hideBalances={hideBalances}
              onPressManage={onOpenBudgets}
            />

            <Text style={styles.sectionTitle}>{tr('Rincian per Kategori', 'Breakdown by Category')}</Text>

            {breakdown.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>
                  {selectedType === 'expense'
                    ? tr('Belum ada pengeluaran', 'No expenses yet')
                    : tr('Belum ada pemasukan', 'No income yet')}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {tr(`Tidak ada catatan pada ${periodLabel}.`, `No records for ${periodLabel}.`)}
                </Text>
              </View>
            ) : (
              <View style={styles.list}>
                {breakdown.map((item) => {
                  const isSelected = selectedCategoryId === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      style={[styles.categoryCard, isSelected && styles.categoryCardSelected]}
                      onPress={() => setSelectedCategoryId(isSelected ? null : item.id)}
                    >
                      <View style={styles.cardTop}>
                        <View style={styles.catIconBox}>
                          <Ionicons
                            name={
                              (item.icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'
                            }
                            size={18}
                            color={item.color}
                          />
                        </View>

                        <View style={styles.catInfo}>
                          <Text style={styles.catName} numberOfLines={1}>
                            {item.label}
                          </Text>
                          <Text style={styles.catCount}>
                            {item.count} {tr('transaksi', item.count === 1 ? 'transaction' : 'transactions')}
                          </Text>
                        </View>

                        <View style={styles.catNumbers}>
                          <Text style={styles.catAmount}>{formatRupiah(item.value)}</Text>
                          <Text style={[styles.catPercent, { color: item.color }]}>
                            {item.percentage.toFixed(1)}%
                          </Text>
                        </View>
                      </View>

                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              backgroundColor: item.color,
                              width: `${Math.min(100, Math.max(2, item.percentage))}%`,
                            },
                          ]}
                        />
                      </View>

                      {isSelected && item.subBreakdowns.length > 0 ? (
                        <View style={styles.subList}>
                          {item.subBreakdowns.map((sub) => (
                            <View key={sub.id} style={styles.subRow}>
                              <View style={styles.subLeft}>
                                <View style={[styles.subDot, { backgroundColor: item.color }]} />
                                <Text style={styles.subLabel} numberOfLines={1}>
                                  {sub.label}
                                </Text>
                                <Text style={styles.subCount}>({sub.count})</Text>
                              </View>
                              <Text style={styles.subAmount}>
                                {formatRupiah(sub.value)} • {sub.percentage.toFixed(0)}%
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : null}

                      {isSelected ? (
                        <Pressable
                          style={styles.viewTxBtn}
                          onPress={() =>
                            onViewCategoryTransactions(
                              item.id,
                              selectedType,
                              periodMode === 'month' ? selectedMonth : null,
                              periodMode !== 'month' && periodMode !== 'all' && periodRange
                                ? { ...periodRange, label: periodLabel }
                                : null,
                            )
                          }
                        >
                          <Text style={styles.viewTxText}>
                            {tr('Lihat Transaksi Kategori Ini', 'View Category Transactions')}
                          </Text>
                          <Ionicons name="arrow-forward" size={14} color={colors.primary} />
                        </Pressable>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </>
        )}
      </Pressable>
    </ScrollView>
    {pickingRangeTarget ? (
      <CalendarPickerOverlay
        value={pickingRangeTarget === 'start' ? customStartDate : customEndDate}
        onSelect={handleSelectCustomDate}
        onClose={() => setPickingRangeTarget(null)}
      />
    ) : null}

    <BottomSheetModal
      visible={periodPickerVisible}
      onClose={() => setPeriodPickerVisible(false)}
      title={tr('Pilih Kategori Periode', 'Select Period Type')}
      subtitle={tr('Atur rentang waktu laporan keuangan', 'Set date range for financial reports')}
      icon="calendar-outline"
    >
      <View style={styles.pickerList}>
        {periodOptions.map((option) => {
          const selected = periodMode === option.key;
          return (
            <Pressable
              key={option.key}
              style={[styles.pickerOption, selected && styles.pickerOptionSelected]}
              onPress={() => handleChangePeriod(option.key)}
            >
              <View
                style={[styles.pickerOptionIcon, selected && styles.pickerOptionIconSelected]}
              >
                <Ionicons
                  name={option.icon}
                  size={18}
                  color={selected ? colors.primary : colors.textMuted}
                />
              </View>
              <View style={styles.pickerOptionText}>
                <Text
                  style={[styles.pickerOptionTitle, selected && styles.pickerOptionTitleSelected]}
                >
                  {option.label}
                </Text>
                <Text style={styles.pickerOptionDesc}>{option.description}</Text>
              </View>
              {selected ? (
                <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </BottomSheetModal>

    <BottomSheetModal
      visible={monthPickerVisible}
      onClose={() => setMonthPickerVisible(false)}
      title={tr('Pilih Bulan', 'Select Month')}
      subtitle={
        monthStartDay > 1
          ? tr(`Siklus laporan mulai tanggal ${monthStartDay}`, `Report cycle starts on day ${monthStartDay}`)
          : tr('Pilih bulan & tahun laporan', 'Choose report month & year')
      }
      icon="calendar-outline"
      headerRight={
        selectedMonth !== getCurrentPeriodKey(monthStartDay) ? (
          <Pressable
            style={styles.currentMonthJumpBtn}
            onPress={() => handlePickMonth(getCurrentPeriodKey(monthStartDay))}
            hitSlop={6}
          >
            <Text style={styles.currentMonthJumpText}>{tr('Bulan Ini', 'This Month')}</Text>
          </Pressable>
        ) : undefined
      }
    >
      <View style={styles.monthPickerBody}>
        <View style={styles.yearBar}>
          <Pressable
            onPress={() => setPickerYear((prev) => prev - 1)}
            hitSlop={8}
            style={styles.yearNavBtn}
            accessibilityLabel={tr('Tahun sebelumnya', 'Previous year')}
          >
            <Ionicons name="chevron-back" size={18} color={colors.text} />
          </Pressable>
          <Text style={styles.yearBarTitle}>{pickerYear}</Text>
          <Pressable
            onPress={() => setPickerYear((prev) => prev + 1)}
            hitSlop={8}
            style={styles.yearNavBtn}
            accessibilityLabel={tr('Tahun berikutnya', 'Next year')}
          >
            <Ionicons name="chevron-forward" size={18} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.monthGrid}>
          {MONTH_GRID_ROWS.map((row, rowIdx) => (
            <View key={`month-row-${rowIdx}`} style={styles.monthGridRow}>
              {row.map((monthIdx) => {
                const monthPrefix = `${pickerYear}-${String(monthIdx + 1).padStart(2, '0')}`;
                const isSelected = monthPrefix === selectedMonth;
                const isCurrent = monthPrefix === getCurrentPeriodKey(monthStartDay);

                return (
                  <Pressable
                    key={monthPrefix}
                    style={[
                      styles.monthCell,
                      isCurrent && !isSelected && styles.monthCellCurrent,
                      isSelected && styles.monthCellSelected,
                    ]}
                    onPress={() => handlePickMonth(monthPrefix)}
                    accessibilityLabel={tr(
                      `Pilih ${fullMonthNames[monthIdx]} ${pickerYear}`,
                      `Select ${fullMonthNames[monthIdx]} ${pickerYear}`,
                    )}
                  >
                    <Text
                      style={[
                        styles.monthCellText,
                        isCurrent && !isSelected && styles.monthCellTextCurrent,
                        isSelected && styles.monthCellTextSelected,
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      {fullMonthNames[monthIdx]}
                    </Text>
                    {isCurrent ? (
                      <View
                        style={[
                          styles.monthCurrentDot,
                          isSelected && styles.monthCurrentDotSelected,
                        ]}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        {monthStartDay > 1 ? (
          <Text style={styles.monthCycleNote}>
            Periode terpilih: {formatPeriodLabel(selectedMonth, monthStartDay)}
          </Text>
        ) : null}
      </View>
    </BottomSheetModal>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screenRoot: {
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
    },
    container: {
      flexGrow: 1,
      padding: 16,
      paddingBottom: 32,
      gap: 14,
    },
    typeToggle: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 4,
      gap: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    typeBtn: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 9,
      alignItems: 'center',
    },
    typeBtnExpense: {
      backgroundColor: colors.expense,
    },
    typeBtnIncome: {
      backgroundColor: colors.income,
    },
    typeText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textMuted,
    },
    typeTextActive: {
      color: '#FFFFFF',
    },
    controlsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    periodPickerBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    periodPickerText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    viewSwitch: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 3,
      gap: 3,
    },
    viewSwitchBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 9,
    },
    viewSwitchBtnActive: {
      backgroundColor: colors.primary,
    },
    viewSwitchText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    viewSwitchTextActive: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
    rangeCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    rangeEyebrow: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    rangeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    rangeBtn: {
      flex: 1,
      backgroundColor: colors.surfaceElevated,
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: 9,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 4,
    },
    rangeBtnLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
    },
    rangeBtnValueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    rangeBtnValue: {
      flex: 1,
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    pickerList: {
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 10,
      gap: 10,
    },
    pickerOption: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 12,
    },
    pickerOptionSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    pickerOptionIcon: {
      width: 38,
      height: 38,
      borderRadius: 11,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pickerOptionIconSelected: {
      backgroundColor: colors.surface,
    },
    pickerOptionText: {
      flex: 1,
    },
    pickerOptionTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    pickerOptionTitleSelected: {
      color: colors.primary,
    },
    pickerOptionDesc: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    monthStepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: colors.border,
    },
    monthLabel: {
      flex: 1,
      textAlign: 'center',
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
      paddingHorizontal: 8,
    },
    monthLabelInline: {
      flexShrink: 1,
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    monthLabelPressable: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    currentMonthJumpBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    currentMonthJumpText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
    monthPickerBody: {
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 14,
      gap: 14,
    },
    yearBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceElevated,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    yearNavBtn: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    yearBarTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    monthGrid: {
      gap: 8,
    },
    monthGridRow: {
      flexDirection: 'row',
      gap: 8,
    },
    monthCell: {
      flex: 1,
      height: 46,
      borderRadius: 12,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
      position: 'relative',
    },
    monthCellCurrent: {
      borderColor: colors.primary,
    },
    monthCellSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    monthCellText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    monthCellTextCurrent: {
      color: colors.primary,
      fontWeight: '700',
    },
    monthCellTextSelected: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
    monthCurrentDot: {
      position: 'absolute',
      bottom: 5,
      width: 5,
      height: 5,
      borderRadius: 2.5,
      backgroundColor: colors.primary,
    },
    monthCurrentDotSelected: {
      backgroundColor: '#FFFFFF',
    },
    monthCycleNote: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
    },
    stepperDisabled: {
      opacity: 0.3,
    },
    chartCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      paddingVertical: 20,
      paddingHorizontal: 16,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      gap: 12,
    },
    hintText: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginTop: 2,
    },
    list: {
      gap: 10,
    },
    categoryCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    categoryCardSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.surfaceElevated,
    },
    cardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    catIconBox: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    catInfo: {
      flex: 1,
    },
    catName: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    catCount: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    catNumbers: {
      alignItems: 'flex-end',
    },
    catAmount: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    catPercent: {
      fontSize: 12,
      fontWeight: '700',
      marginTop: 2,
      fontVariant: ['tabular-nums'],
    },
    barTrack: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surfaceElevated,
      overflow: 'hidden',
    },
    barFill: {
      height: '100%',
      borderRadius: 3,
    },
    subList: {
      gap: 6,
      paddingTop: 4,
      paddingBottom: 2,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    subRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    subLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    subDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    subLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.text,
      flexShrink: 1,
    },
    subCount: {
      fontSize: 11,
      color: colors.textMuted,
    },
    subAmount: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    viewTxBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 4,
      paddingTop: 2,
    },
    viewTxText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
    emptyBox: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 22,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
    },
    emptySubtitle: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: 6,
    },
  });
