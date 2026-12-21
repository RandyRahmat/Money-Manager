import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { NativeGesture, ScrollView } from 'react-native-gesture-handler';
import { TransactionItem } from '../components/TransactionItem';
import {
  getLocalizedCategoryName,
  getLocalizedSubCategoryName,
  getLocalizedWalletName,
} from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useConfirmDeleteTransaction } from '../hooks/useConfirmDeleteTransaction';
import {
  Category,
  SubCategorySettings,
  Transaction,
  TransactionDateRangeFilter,
  TransactionFilterPreset,
  TransactionType,
  Wallet,
} from '../types/finance';
import {
  formatDateGroupHeader,
  formatDateRangeLabel,
  formatPeriodLabel,
  formatRupiah,
  getCurrentPeriodKey,
  getOffsetIsoDate,
  getPeriodRange,
  getTodayIsoDate,
  shiftMonthPrefix,
} from '../utils/format';

interface TransactionsScreenProps {
  transactions: Transaction[];
  categories: Category[];
  wallets: Wallet[];
  monthStartDay: number;
  filterPreset?: TransactionFilterPreset | null;
  swipeEnabled?: boolean;
  subCategorySettings?: SubCategorySettings;
  scrollToTopSignal?: number;
  pagerGesture?: NativeGesture;
  onOpenAdd?: () => void;
  onEditTransaction: (transaction: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
}

type FilterOption = 'all' | TransactionType;
type SortOption = 'newest' | 'highest' | 'lowest';

const FILTERS: { key: FilterOption; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'expense', label: 'Pengeluaran' },
  { key: 'income', label: 'Pemasukan' },
  { key: 'transfer', label: 'Transfer' },
];

const SORT_OPTIONS: { key: SortOption; label: string }[] = [
  { key: 'newest', label: 'Terbaru' },
  { key: 'highest', label: 'Terbesar' },
  { key: 'lowest', label: 'Terkecil' },
];

interface TransactionSection {
  date: string;
  title: string;
  income: number;
  expense: number;
  data: Transaction[];
}

export function TransactionsScreen({
  transactions,
  categories,
  wallets,
  monthStartDay,
  filterPreset,
  swipeEnabled = false,
  subCategorySettings = { expense: false, income: false },
  scrollToTopSignal = 0,
  pagerGesture,
  onOpenAdd,
  onEditTransaction,
  onDeleteTransaction,
}: TransactionsScreenProps) {
  const { colors } = useTheme();
  useCurrency();
  const { language, tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const filterOptions = useMemo(
    () =>
      FILTERS.map((item) => ({
        ...item,
        label:
          item.key === 'all'
            ? tr('Semua', 'All')
            : item.key === 'expense'
              ? tr('Pengeluaran', 'Expense')
              : item.key === 'income'
                ? tr('Pemasukan', 'Income')
                : tr('Transfer', 'Transfer'),
      })),
    [tr],
  );
  const sortOptions = useMemo(
    () =>
      SORT_OPTIONS.map((item) => ({
        ...item,
        label:
          item.key === 'newest'
            ? tr('Terbaru', 'Newest')
            : item.key === 'highest'
              ? tr('Terbesar', 'Highest')
              : tr('Terkecil', 'Lowest'),
      })),
    [tr],
  );
  const sectionListRef = useRef<SectionList<Transaction, TransactionSection>>(null);

  useEffect(() => {
    if (!scrollToTopSignal) return;
    sectionListRef.current?.getScrollResponder()?.scrollTo({ y: 0, animated: true });
  }, [scrollToTopSignal]);
  const confirmDelete = useConfirmDeleteTransaction(
    transactions,
    categories,
    onDeleteTransaction,
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [filter, setFilter] = useState<FilterOption>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [onlyScheduled, setOnlyScheduled] = useState(false);
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [monthFilterEnabled, setMonthFilterEnabled] = useState(true);
  const [activeMonth, setActiveMonth] = useState(() => getCurrentPeriodKey(monthStartDay));
  const [presetDateRange, setPresetDateRange] = useState<TransactionDateRangeFilter | null>(null);

  useEffect(() => {
    setActiveMonth(getCurrentPeriodKey(monthStartDay));
  }, [monthStartDay]);

  useEffect(() => {
    if (!filterPreset) return;
    setFilter(filterPreset.type ?? 'all');
    setSortBy('newest');
    setOnlyScheduled(false);
    setSelectedWalletId(filterPreset.walletId ?? null);
    setSelectedCategoryId(filterPreset.categoryId ?? null);
    if (filterPreset.month) {
      setMonthFilterEnabled(true);
      setActiveMonth(filterPreset.month);
      setPresetDateRange(null);
    } else if (filterPreset.dateRange) {
      setMonthFilterEnabled(false);
      setPresetDateRange(filterPreset.dateRange);
    } else {
      setMonthFilterEnabled(false);
      setPresetDateRange(null);
    }
    setSearchQuery('');
    setFiltersExpanded(false);
  }, [filterPreset]);

  useEffect(() => {
    if (selectedWalletId && !wallets.some((w) => w.id === selectedWalletId)) {
      setSelectedWalletId(null);
    }
  }, [wallets, selectedWalletId]);

  useEffect(() => {
    if (selectedCategoryId && !categories.some((c) => c.id === selectedCategoryId)) {
      setSelectedCategoryId(null);
    }
  }, [categories, selectedCategoryId]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);

  const periodRange = useMemo(
    () => getPeriodRange(activeMonth, monthStartDay),
    [activeMonth, monthStartDay],
  );
  const periodLabel = useMemo(
    () => formatPeriodLabel(activeMonth, monthStartDay),
    [activeMonth, monthStartDay, language],
  );

  const todayIso = getTodayIsoDate();

  const scheduledCount = useMemo(
    () => transactions.filter((tx) => tx.date > todayIso).length,
    [transactions, todayIso],
  );

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return transactions.filter((tx) => {
      if (filter !== 'all' && tx.type !== filter) return false;
      if (onlyScheduled && tx.date <= todayIso) return false;
      if (selectedWalletId && tx.walletId !== selectedWalletId && tx.toWalletId !== selectedWalletId) {
        return false;
      }
      if (selectedCategoryId && (tx.type === 'transfer' || tx.categoryId !== selectedCategoryId)) {
        return false;
      }
      if (monthFilterEnabled && (tx.date < periodRange.startDate || tx.date > periodRange.endDate)) {
        return false;
      }
      if (
        !monthFilterEnabled &&
        presetDateRange &&
        (tx.date < presetDateRange.startDate || tx.date > presetDateRange.endDate)
      ) {
        return false;
      }
      if (query) {
        const noteText = tx.note.toLowerCase();
        const cat = tx.type === 'transfer' ? undefined : categoryMap.get(tx.categoryId);
        const catName =
          tx.type === 'transfer'
            ? tr('transfer saldo', 'balance transfer')
            : (cat ? getLocalizedCategoryName(cat, language) : '').toLowerCase();
        const subObj =
          tx.type !== 'transfer' && tx.subCategoryId
            ? cat?.subCategories?.find((s) => s.id === tx.subCategoryId)
            : undefined;
        const subCatName = subObj ? getLocalizedSubCategoryName(subObj, language).toLowerCase() : '';
        const sourceWallet = walletMap.get(tx.walletId);
        const targetWallet = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
        const sourceWalletName = (sourceWallet ? getLocalizedWalletName(sourceWallet, language) : '').toLowerCase();
        const targetWalletName = (targetWallet ? getLocalizedWalletName(targetWallet, language) : '').toLowerCase();
        if (
          !noteText.includes(query) &&
          !catName.includes(query) &&
          !subCatName.includes(query) &&
          !sourceWalletName.includes(query) &&
          !targetWalletName.includes(query)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    transactions,
    filter,
    onlyScheduled,
    todayIso,
    selectedWalletId,
    selectedCategoryId,
    monthFilterEnabled,
    periodRange,
    presetDateRange,
    searchQuery,
    categoryMap,
    walletMap,
    language,
    tr,
  ]);

  const filteredTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    return { count: filtered.length, income, expense };
  }, [filtered]);

  const sections = useMemo(() => {
    if (sortBy !== 'newest') {
      if (filtered.length === 0) return [];
      const sorted = [...filtered].sort((a, b) => {
        const diff = sortBy === 'highest' ? b.amount - a.amount : a.amount - b.amount;
        if (diff !== 0) return diff;
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.createdAt - a.createdAt;
      });
      return [
        {
          date: `sorted-${sortBy}`,
          title:
            sortBy === 'highest'
              ? tr('Urutan: Nominal Terbesar', 'Sorted: Highest Amount')
              : tr('Urutan: Nominal Terkecil', 'Sorted: Lowest Amount'),
          income: filteredTotals.income,
          expense: filteredTotals.expense,
          data: sorted,
        },
      ];
    }

    const yesterdayIso = getOffsetIsoDate(-1);
    const groups = new Map<string, TransactionSection>();

    for (const tx of filtered) {
      let group = groups.get(tx.date);
      if (!group) {
        group = {
          date: tx.date,
          title: formatDateGroupHeader(tx.date, todayIso, yesterdayIso),
          income: 0,
          expense: 0,
          data: [],
        };
        groups.set(tx.date, group);
      }
      if (tx.type === 'income') group.income += tx.amount;
      if (tx.type === 'expense') group.expense += tx.amount;
      group.data.push(tx);
    }

    return Array.from(groups.values());
  }, [filtered, filteredTotals.expense, filteredTotals.income, sortBy, todayIso, language, tr]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    filter !== 'all' ||
    onlyScheduled ||
    sortBy !== 'newest' ||
    selectedWalletId !== null ||
    selectedCategoryId !== null ||
    monthFilterEnabled ||
    presetDateRange !== null;

  const resetFilters = () => {
    setSearchQuery('');
    setFilter('all');
    setSortBy('newest');
    setOnlyScheduled(false);
    setSelectedWalletId(null);
    setSelectedCategoryId(null);
    setMonthFilterEnabled(false);
    setPresetDateRange(null);
  };

  const handleStepMonth = (delta: number) => {
    setPresetDateRange(null);
    if (!monthFilterEnabled) {
      setMonthFilterEnabled(true);
      setActiveMonth((prev) => shiftMonthPrefix(prev, delta));
      return;
    }
    setActiveMonth((prev) => shiftMonthPrefix(prev, delta));
  };

  const selectedCategory = selectedCategoryId ? categoryMap.get(selectedCategoryId) : undefined;
  const selectedWallet = selectedWalletId ? walletMap.get(selectedWalletId) : undefined;
  const activeFilterCount =
    (filter !== 'all' ? 1 : 0) +
    (onlyScheduled ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0) +
    (selectedWallet ? 1 : 0) +
    (selectedCategory ? 1 : 0) +
    (presetDateRange ? 1 : 0);
  const presetRangeLabel = presetDateRange
    ? presetDateRange.label ?? formatDateRangeLabel(presetDateRange.startDate, presetDateRange.endDate)
    : null;

  return (
    <View style={styles.container}>
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder={tr(
            'Cari catatan, kategori, atau dompet...',
            'Search notes, category, or wallet...',
          )}
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
          returnKeyType="search"
        />
        {searchQuery ? (
          <Pressable
            onPress={() => setSearchQuery('')}
            hitSlop={8}
            accessibilityLabel={tr('Hapus pencarian', 'Clear search')}
          >
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}

        <View style={styles.searchDivider} />
        <Pressable
          style={[
            styles.filterToggleBtn,
            (filtersExpanded || activeFilterCount > 0) && styles.filterToggleBtnActive,
          ]}
          onPress={() => setFiltersExpanded((prev) => !prev)}
          hitSlop={6}
          accessibilityLabel={
            filtersExpanded ? tr('Tutup filter', 'Close filters') : tr('Buka filter', 'Open filters')
          }
        >
          <Ionicons
            name="options-outline"
            size={18}
            color={filtersExpanded || activeFilterCount > 0 ? colors.primary : colors.textMuted}
          />
          {activeFilterCount > 0 ? (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <View style={styles.monthRow}>
        <Pressable
          style={[
            styles.filterChip,
            !monthFilterEnabled && !presetDateRange && styles.filterChipActive,
          ]}
          onPress={() => {
            setMonthFilterEnabled(false);
            setPresetDateRange(null);
          }}
        >
          <Text
            style={[
              styles.filterText,
              !monthFilterEnabled && !presetDateRange && styles.filterTextActive,
            ]}
          >
            {tr('Semua Bulan', 'All Months')}
          </Text>
        </Pressable>

        <View
          style={[
            styles.monthStepper,
            monthFilterEnabled && styles.monthStepperActive,
          ]}
        >
          <Pressable
            onPress={() => handleStepMonth(-1)}
            hitSlop={8}
            accessibilityLabel={tr('Bulan sebelumnya', 'Previous month')}
          >
            <Ionicons
              name="chevron-back"
              size={16}
              color={monthFilterEnabled ? colors.primary : colors.textMuted}
            />
          </Pressable>
          <Pressable
            onPress={() => {
              setPresetDateRange(null);
              setMonthFilterEnabled(true);
            }}
            style={styles.monthLabelBtn}
            accessibilityLabel={tr(`Filter bulan ${periodLabel}`, `Filter month ${periodLabel}`)}
          >
            <Text
              style={[
                styles.monthLabel,
                monthFilterEnabled && styles.monthLabelActive,
              ]}
            >
              {periodLabel}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleStepMonth(1)}
            hitSlop={8}
            accessibilityLabel={tr('Bulan berikutnya', 'Next month')}
          >
            <Ionicons
              name="chevron-forward"
              size={16}
              color={monthFilterEnabled ? colors.primary : colors.textMuted}
            />
          </Pressable>
        </View>
      </View>

      {filtersExpanded ? (
        <View style={styles.filterBlock}>
          <ScrollView
            horizontal
            nestedScrollEnabled
            block={pagerGesture}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {filterOptions.map((item) => {
              const active = filter === item.key;
              const isTransferActive = active && item.key === 'transfer';
              return (
                <Pressable
                  key={item.key}
                  style={[
                    styles.filterChip,
                    active && styles.filterChipActive,
                    isTransferActive && styles.filterChipTransferActive,
                  ]}
                  onPress={() => setFilter(item.key)}
                >
                  <Text
                    style={[
                      styles.filterText,
                      active && styles.filterTextActive,
                      isTransferActive && styles.filterTextTransferActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView
            horizontal
            nestedScrollEnabled
            block={pagerGesture}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            <Pressable
              style={[styles.filterChip, !selectedWalletId && styles.filterChipActive]}
              onPress={() => setSelectedWalletId(null)}
            >
              <Text style={[styles.filterText, !selectedWalletId && styles.filterTextActive]}>
                {tr('Semua Dompet', 'All Wallets')}
              </Text>
            </Pressable>
            {wallets.map((w) => {
              const active = selectedWalletId === w.id;
              return (
                <Pressable
                  key={w.id}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setSelectedWalletId(active ? null : w.id)}
                >
                  <Ionicons
                    name={(w.icon as keyof typeof Ionicons.glyphMap) || 'wallet-outline'}
                    size={13}
                    color={active ? colors.primary : colors.textMuted}
                  />
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {getLocalizedWalletName(w, language)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView
            horizontal
            nestedScrollEnabled
            block={pagerGesture}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            <Pressable
              style={[styles.filterChip, onlyScheduled && styles.filterChipActive]}
              onPress={() => setOnlyScheduled((prev) => !prev)}
            >
              <Ionicons
                name="time-outline"
                size={13}
                color={onlyScheduled ? colors.primary : colors.textMuted}
              />
              <Text style={[styles.filterText, onlyScheduled && styles.filterTextActive]}>
                {scheduledCount > 0
                  ? `${tr('Terjadwal', 'Scheduled')} (${scheduledCount})`
                  : tr('Terjadwal', 'Scheduled')}
              </Text>
            </Pressable>

            <View style={styles.chipSeparator} />

            {sortOptions.map((option) => {
              const active = sortBy === option.key;
              return (
                <Pressable
                  key={option.key}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setSortBy(option.key)}
                >
                  <Ionicons
                    name={
                      option.key === 'highest'
                        ? 'arrow-down-outline'
                        : option.key === 'lowest'
                          ? 'arrow-up-outline'
                          : 'swap-vertical-outline'
                    }
                    size={13}
                    color={active ? colors.primary : colors.textMuted}
                  />
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {selectedCategory || presetRangeLabel ? (
            <View style={styles.activeTagRow}>
              {selectedCategory ? (
                <Pressable
                  style={styles.activeCategoryTag}
                  onPress={() => setSelectedCategoryId(null)}
                  accessibilityLabel={tr(
                    `Hapus filter kategori ${getLocalizedCategoryName(selectedCategory, language)}`,
                    `Remove category filter ${getLocalizedCategoryName(selectedCategory, language)}`,
                  )}
                >
                  <Ionicons
                    name={(selectedCategory.icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'}
                    size={13}
                    color={selectedCategory.color}
                  />
                  <Text style={styles.activeCategoryTagText}>
                    {tr('Kategori', 'Category')}: {getLocalizedCategoryName(selectedCategory, language)}
                  </Text>
                  <Ionicons name="close" size={14} color={colors.primary} />
                </Pressable>
              ) : null}
              {presetRangeLabel ? (
                <Pressable
                  style={styles.activeCategoryTag}
                  onPress={() => setPresetDateRange(null)}
                  accessibilityLabel={tr(
                    `Hapus filter rentang ${presetRangeLabel}`,
                    `Remove range filter ${presetRangeLabel}`,
                  )}
                >
                  <Ionicons name="calendar-outline" size={13} color={colors.primary} />
                  <Text style={styles.activeCategoryTagText} numberOfLines={1}>
                    {presetRangeLabel}
                  </Text>
                  <Ionicons name="close" size={14} color={colors.primary} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : activeFilterCount > 0 ? (
        <ScrollView
          horizontal
          nestedScrollEnabled
          block={pagerGesture}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.activeSummaryChips}
          style={styles.activeSummaryScroll}
        >
          {filter !== 'all' ? (
            <Pressable
              style={[
                styles.activeCategoryTag,
                filter === 'transfer' && styles.filterChipTransferActive,
              ]}
              onPress={() => setFilter('all')}
            >
              <Text
                style={[
                  styles.activeCategoryTagText,
                  filter === 'transfer' && styles.filterTextTransferActive,
                ]}
              >
                {filterOptions.find((item) => item.key === filter)?.label}
              </Text>
              <Ionicons
                name="close"
                size={14}
                color={filter === 'transfer' ? colors.transfer : colors.primary}
              />
            </Pressable>
          ) : null}
          {selectedWallet ? (
            <Pressable
              style={styles.activeCategoryTag}
              onPress={() => setSelectedWalletId(null)}
            >
              <Ionicons
                name={(selectedWallet.icon as keyof typeof Ionicons.glyphMap) || 'wallet-outline'}
                size={13}
                color={colors.primary}
              />
              <Text style={styles.activeCategoryTagText}>
                {getLocalizedWalletName(selectedWallet, language)}
              </Text>
              <Ionicons name="close" size={14} color={colors.primary} />
            </Pressable>
          ) : null}
          {selectedCategory ? (
            <Pressable
              style={styles.activeCategoryTag}
              onPress={() => setSelectedCategoryId(null)}
            >
              <Ionicons
                name={(selectedCategory.icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'}
                size={13}
                color={selectedCategory.color}
              />
              <Text style={styles.activeCategoryTagText}>
                {getLocalizedCategoryName(selectedCategory, language)}
              </Text>
              <Ionicons name="close" size={14} color={colors.primary} />
            </Pressable>
          ) : null}
          {presetRangeLabel ? (
            <Pressable
              style={styles.activeCategoryTag}
              onPress={() => setPresetDateRange(null)}
            >
              <Ionicons name="calendar-outline" size={13} color={colors.primary} />
              <Text style={styles.activeCategoryTagText} numberOfLines={1}>
                {presetRangeLabel}
              </Text>
              <Ionicons name="close" size={14} color={colors.primary} />
            </Pressable>
          ) : null}
          {onlyScheduled ? (
            <Pressable
              style={styles.activeCategoryTag}
              onPress={() => setOnlyScheduled(false)}
            >
              <Ionicons name="time-outline" size={13} color={colors.primary} />
              <Text style={styles.activeCategoryTagText}>{tr('Terjadwal', 'Scheduled')}</Text>
              <Ionicons name="close" size={14} color={colors.primary} />
            </Pressable>
          ) : null}
          {sortBy !== 'newest' ? (
            <Pressable
              style={styles.activeCategoryTag}
              onPress={() => setSortBy('newest')}
            >
              <Ionicons name="swap-vertical-outline" size={13} color={colors.primary} />
              <Text style={styles.activeCategoryTagText}>
                {sortBy === 'highest'
                  ? tr('Nominal Terbesar', 'Highest Amount')
                  : tr('Nominal Terkecil', 'Lowest Amount')}
              </Text>
              <Ionicons name="close" size={14} color={colors.primary} />
            </Pressable>
          ) : null}
        </ScrollView>
      ) : null}

      {hasActiveFilters ? (
        filtered.length > 0 ? (
          <View style={styles.filterSummaryCard}>
            <View style={styles.filterSummaryTop}>
              <Text style={styles.filterSummaryCount}>
                {tr(
                  `${filteredTotals.count} transaksi ditemukan`,
                  `${filteredTotals.count} transactions found`,
                )}
              </Text>
              <Pressable onPress={resetFilters} hitSlop={6}>
                <Text style={styles.resetText}>{tr('Reset Filter', 'Reset Filters')}</Text>
              </Pressable>
            </View>
            <View style={styles.filterSummaryAmounts}>
              <View style={styles.filterAmountItem}>
                <Text style={styles.filterAmountLabel}>{tr('Pemasukan', 'Income')}</Text>
                <Text
                  style={[styles.filterAmountValue, { color: colors.income }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  +{formatRupiah(filteredTotals.income)}
                </Text>
              </View>
              <View style={styles.filterAmountDivider} />
              <View style={styles.filterAmountItem}>
                <Text style={styles.filterAmountLabel}>{tr('Pengeluaran', 'Expense')}</Text>
                <Text
                  style={[styles.filterAmountValue, { color: colors.expense }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  -{formatRupiah(filteredTotals.expense)}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.summaryBar}>
            <Pressable onPress={resetFilters} hitSlop={6}>
              <Text style={styles.resetText}>{tr('Reset Filter', 'Reset Filters')}</Text>
            </Pressable>
          </View>
        )
      ) : null}

      <SectionList
        ref={sectionListRef}
        sections={sections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        SectionSeparatorComponent={() => <View style={styles.sectionSeparator} />}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.sectionSubtotals}>
              {section.income > 0 ? (
                <Text style={[styles.sectionSubtotalText, { color: colors.income }]}>
                  +{formatRupiah(section.income)}
                </Text>
              ) : null}
              {section.expense > 0 ? (
                <Text style={[styles.sectionSubtotalText, { color: colors.expense }]}>
                  -{formatRupiah(section.expense)}
                </Text>
              ) : null}
            </View>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <View style={styles.emptyIconBadge}>
              <Ionicons
                name={hasActiveFilters ? 'search-outline' : 'receipt-outline'}
                size={24}
                color={colors.primary}
              />
            </View>
            <Text style={styles.emptyTitle}>
              {hasActiveFilters
                ? tr('Tidak ada transaksi yang cocok', 'No matching transactions')
                : tr('Belum ada transaksi', 'No transactions yet')}
            </Text>
            <Text style={styles.emptyText}>
              {hasActiveFilters
                ? tr(
                    'Coba ubah kata kunci pencarian atau reset filter yang aktif.',
                    'Try changing your search keywords or resetting active filters.',
                  )
                : tr(
                    'Catat pemasukan, pengeluaran, atau transfer pertamamu untuk mulai melacak arus kas.',
                    'Record your first income, expense, or transfer to start tracking your cash flow.',
                  )}
            </Text>
            {hasActiveFilters ? (
              <Pressable style={styles.emptyResetBtn} onPress={resetFilters}>
                <Text style={styles.emptyResetText}>{tr('Reset Semua Filter', 'Reset All Filters')}</Text>
              </Pressable>
            ) : onOpenAdd ? (
              <Pressable style={styles.emptyResetBtn} onPress={onOpenAdd}>
                <Text style={styles.emptyResetText}>{tr('+ Catat Sekarang', '+ Add Now')}</Text>
              </Pressable>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <TransactionItem
            transaction={item}
            category={categoryMap.get(item.categoryId)}
            wallet={walletMap.get(item.walletId)}
            toWallet={item.toWalletId ? walletMap.get(item.toWalletId) : undefined}
            showSubCategory={item.type !== 'transfer' && subCategorySettings[item.type]}
            swipeEnabled={swipeEnabled}
            pagerGesture={pagerGesture}
            onEdit={onEditTransaction}
            onDelete={confirmDelete}
          />
        )}
      />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: 16,
      paddingTop: 12,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 8,
      marginBottom: 10,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.text,
      paddingVertical: 2,
    },
    searchDivider: {
      width: 1,
      height: 20,
      backgroundColor: colors.border,
    },
    filterToggleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 6,
      paddingVertical: 4,
      borderRadius: 8,
    },
    filterToggleBtnActive: {
      backgroundColor: colors.primaryLight,
    },
    filterBadge: {
      minWidth: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
    },
    filterBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    activeSummaryScroll: {
      flexGrow: 0,
      marginBottom: 8,
    },
    activeSummaryChips: {
      flexDirection: 'row',
      gap: 8,
    },
    filterBlock: {
      gap: 8,
      marginBottom: 10,
    },
    chipRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    chipSeparator: {
      width: 1,
      height: 18,
      backgroundColor: colors.border,
    },
    filterChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterChipActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    filterChipTransferActive: {
      backgroundColor: colors.transferBg,
      borderColor: colors.transfer,
    },
    filterText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    filterTextActive: {
      color: colors.primary,
    },
    filterTextTransferActive: {
      color: colors.transfer,
    },
    monthRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 10,
    },
    monthStepper: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    monthStepperActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    monthLabelBtn: {
      paddingHorizontal: 8,
    },
    monthLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    monthLabelActive: {
      color: colors.primary,
      fontWeight: '700',
    },
    activeTagRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    activeCategoryTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    activeCategoryTagText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
    },
    summaryBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingVertical: 4,
      paddingHorizontal: 4,
      marginBottom: 4,
    },
    filterSummaryCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 8,
      gap: 8,
    },
    filterSummaryTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    filterSummaryCount: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    filterSummaryAmounts: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceElevated,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 7,
      gap: 10,
    },
    filterAmountItem: {
      flex: 1,
      gap: 2,
    },
    filterAmountLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
    },
    filterAmountValue: {
      fontSize: 13,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    filterAmountDivider: {
      width: 1,
      height: 26,
      backgroundColor: colors.border,
    },
    resetText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
    listContent: {
      paddingBottom: 32,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 8,
      paddingBottom: 6,
      paddingHorizontal: 2,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textMuted,
    },
    sectionSubtotals: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    sectionSubtotalText: {
      fontSize: 12,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    separator: {
      height: 8,
    },
    sectionSeparator: {
      height: 4,
    },
    emptyBox: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 24,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      marginTop: 8,
      gap: 8,
    },
    emptyIconBadge: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
    },
    emptyText: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
    },
    emptyResetBtn: {
      marginTop: 4,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    emptyResetText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
  });
