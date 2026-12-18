import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeGesture } from 'react-native-gesture-handler';
import { BudgetProgressCard } from '../components/BudgetProgressCard';
import { SummaryCard } from '../components/SummaryCard';
import { TransactionItem } from '../components/TransactionItem';
import { ThemeColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useConfirmDeleteTransaction } from '../hooks/useConfirmDeleteTransaction';
import {
  Category,
  DailyAveragePeriod,
  SubCategorySettings,
  Transaction,
  Wallet,
} from '../types/finance';
import { CategoryBudgetProgress } from '../utils/budget';
import { formatRupiah, MASKED_RUPIAH } from '../utils/format';

const DAILY_AVERAGE_OPTIONS: { key: DailyAveragePeriod; label: string }[] = [
  { key: 'month', label: 'Bulan ini' },
  { key: '7d', label: '7 hari terakhir' },
  { key: 'year', label: 'Setahun terakhir' },
  { key: 'all', label: 'Selamanya' },
];

interface DashboardScreenProps {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  previousMonthlyExpense?: number;
  dailyAverageExpense?: number;
  hasAnyExpense?: boolean;
  dailyAveragePeriod?: DailyAveragePeriod;
  todayExpense: number;
  periodLabel?: string | null;
  hideBalances: boolean;
  wallets: Wallet[];
  walletBalances: Map<string, number>;
  categories: Category[];
  budgetItems: CategoryBudgetProgress[];
  recentTransactions: Transaction[];
  swipeEnabled?: boolean;
  subCategorySettings?: SubCategorySettings;
  scrollToTopSignal?: number;
  pagerGesture?: NativeGesture;
  onToggleHideBalances: () => void;
  onChangeDailyAveragePeriod?: (period: DailyAveragePeriod) => void;
  onPressMonthlyIncome: () => void;
  onPressMonthlyExpense: () => void;
  onPressTodayExpense: () => void;
  onOpenAdd: () => void;
  onOpenBudgets: () => void;
  onPressWallet: (walletId: string) => void;
  onManageWallets: () => void;
  onEditTransaction: (transaction: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onSeeAllTransactions: () => void;
}

export function DashboardScreen({
  totalBalance,
  monthlyIncome,
  monthlyExpense,
  previousMonthlyExpense = 0,
  dailyAverageExpense = 0,
  hasAnyExpense = false,
  dailyAveragePeriod = 'month',
  todayExpense,
  periodLabel,
  hideBalances,
  wallets,
  walletBalances,
  categories,
  budgetItems,
  recentTransactions,
  swipeEnabled = false,
  subCategorySettings = { expense: false, income: false },
  scrollToTopSignal = 0,
  pagerGesture,
  onToggleHideBalances,
  onChangeDailyAveragePeriod,
  onPressMonthlyIncome,
  onPressMonthlyExpense,
  onPressTodayExpense,
  onOpenAdd,
  onOpenBudgets,
  onPressWallet,
  onManageWallets,
  onEditTransaction,
  onDeleteTransaction,
  onSeeAllTransactions,
}: DashboardScreenProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [avgSelectorOpen, setAvgSelectorOpen] = useState(false);

  useEffect(() => {
    if (!scrollToTopSignal) return;
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  }, [scrollToTopSignal]);
  const confirmDelete = useConfirmDeleteTransaction(
    recentTransactions,
    categories,
    onDeleteTransaction,
  );

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const walletMap = new Map(wallets.map((w) => [w.id, w]));

  const activePeriodOption = useMemo(
    () => DAILY_AVERAGE_OPTIONS.find((opt) => opt.key === dailyAveragePeriod) ?? DAILY_AVERAGE_OPTIONS[0],
    [dailyAveragePeriod],
  );
  const showOnboardingTip = useMemo(
    () =>
      recentTransactions.length === 0 &&
      totalBalance === 0 &&
      wallets.length > 0 &&
      wallets.every((w) => w.initialBalance === 0),
    [recentTransactions.length, totalBalance, wallets],
  );
  const showInsight = hasAnyExpense || monthlyExpense > 0 || previousMonthlyExpense > 0;
  const insightTrend = useMemo(() => {
    if (dailyAveragePeriod !== 'month' || previousMonthlyExpense <= 0) {
      return null;
    }
    const deltaPct = Math.round(
      ((monthlyExpense - previousMonthlyExpense) / previousMonthlyExpense) * 100,
    );
    if (deltaPct < 0) {
      return {
        label: `Hemat ${Math.abs(deltaPct)}% vs periode lalu`,
        icon: 'trending-down-outline' as const,
        fg: colors.income,
        bg: colors.incomeBg,
      };
    }
    if (deltaPct > 0) {
      return {
        label: `Naik ${deltaPct}% vs periode lalu`,
        icon: 'trending-up-outline' as const,
        fg: colors.expense,
        bg: colors.expenseBg,
      };
    }
    return {
      label: 'Sama dg periode lalu',
      icon: 'remove-outline' as const,
      fg: colors.primary,
      bg: colors.primaryLight,
    };
  }, [dailyAveragePeriod, monthlyExpense, previousMonthlyExpense, colors]);

  return (
    <ScrollView
      ref={scrollViewRef}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      <SummaryCard
        totalBalance={totalBalance}
        monthlyIncome={monthlyIncome}
        monthlyExpense={monthlyExpense}
        todayExpense={todayExpense}
        periodLabel={periodLabel}
        hideBalances={hideBalances}
        onToggleHideBalances={onToggleHideBalances}
        onPressIncome={onPressMonthlyIncome}
        onPressExpense={onPressMonthlyExpense}
        onPressTodayExpense={onPressTodayExpense}
      />

      {showOnboardingTip ? (
        <Pressable
          style={({ pressed }) => [styles.onboardingCard, pressed && styles.onboardingCardPressed]}
          onPress={onManageWallets}
          accessibilityRole="button"
          accessibilityLabel="Atur saldo awal dompet"
        >
          <View style={styles.onboardingIconBox}>
            <Ionicons name="wallet-outline" size={18} color={colors.primary} />
          </View>
          <View style={styles.onboardingContent}>
            <Text style={styles.onboardingTitle}>Baru mulai? Atur saldo awal dompet dulu</Text>
            <Text style={styles.onboardingSubtitle}>
              Isi saldo Tunai, Bank, atau E-Wallet agar saldo tidak minus saat mencatat pengeluaran.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.primary} />
        </Pressable>
      ) : null}

      {showInsight ? (
        <View style={styles.insightCard}>
          <View style={styles.insightTopRow}>
            <Pressable
              style={({ pressed }) => [styles.insightLeft, pressed && styles.insightLeftPressed]}
              onPress={onPressTodayExpense}
              accessibilityRole="button"
              accessibilityLabel="Lihat rincian laporan pengeluaran harian"
            >
              <Ionicons name="sparkles-outline" size={15} color={colors.primary} />
              <Text style={styles.insightLabel} numberOfLines={1}>
                Rata-rata/hari:{' '}
                <Text style={styles.insightValue}>
                  {hideBalances ? MASKED_RUPIAH : formatRupiah(dailyAverageExpense)}
                </Text>
              </Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.insightBadge,
                avgSelectorOpen && styles.insightBadgeActive,
                pressed && styles.insightBadgePressed,
              ]}
              onPress={() => setAvgSelectorOpen((prev) => !prev)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Ubah rentang rata-rata harian, saat ini ${activePeriodOption.label}`}
            >
              <Text style={styles.insightBadgeText} numberOfLines={1}>
                {activePeriodOption.label}
              </Text>
              <Ionicons
                name={avgSelectorOpen ? 'chevron-up' : 'chevron-down'}
                size={12}
                color={colors.primary}
              />
            </Pressable>
          </View>

          {insightTrend ? (
            <View style={styles.insightTrendRow}>
              <View style={[styles.insightTrendPill, { backgroundColor: insightTrend.bg }]}>
                <Ionicons name={insightTrend.icon} size={11} color={insightTrend.fg} />
                <Text style={[styles.insightTrendText, { color: insightTrend.fg }]}>
                  {insightTrend.label}
                </Text>
              </View>
            </View>
          ) : null}

          {avgSelectorOpen ? (
            <View style={styles.periodOptionsRow}>
              {DAILY_AVERAGE_OPTIONS.map((option) => {
                const selected = option.key === dailyAveragePeriod;
                return (
                  <Pressable
                    key={option.key}
                    style={({ pressed }) => [
                      styles.periodOptionChip,
                      selected && styles.periodOptionChipSelected,
                      pressed && styles.periodOptionChipPressed,
                    ]}
                    onPress={() => {
                      onChangeDailyAveragePeriod?.(option.key);
                      setAvgSelectorOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.periodOptionText,
                        selected && styles.periodOptionTextSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}

      <Pressable style={styles.addBtn} onPress={onOpenAdd}>
        <Ionicons name="add-circle" size={20} color="#FFFFFF" />
        <Text style={styles.addBtnText}>Tambah Transaksi</Text>
      </Pressable>

      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleGroup}>
          <Ionicons name="wallet-outline" size={18} color={colors.primary} />
          <Text style={styles.sectionTitle}>Dompet</Text>
        </View>
        <Pressable onPress={onManageWallets} hitSlop={8} accessibilityLabel="Kelola dompet">
          <Text style={styles.linkText}>Kelola</Text>
        </Pressable>
      </View>
      <View style={styles.walletRow}>
        {wallets.map((wallet) => (
          <Pressable
            key={wallet.id}
            style={({ pressed }) => [styles.walletCard, pressed && styles.walletCardPressed]}
            onPress={() => onPressWallet(wallet.id)}
            accessibilityLabel={`Lihat transaksi dompet ${wallet.name}`}
          >
            <View style={styles.walletCardTop}>
              <Ionicons
                name={(wallet.icon as keyof typeof Ionicons.glyphMap) || 'wallet-outline'}
                size={16}
                color={colors.primary}
              />
              <Text style={styles.walletName} numberOfLines={1}>
                {wallet.name}
              </Text>
            </View>
            <Text style={styles.walletBalance} numberOfLines={1}>
              {hideBalances ? MASKED_RUPIAH : formatRupiah(walletBalances.get(wallet.id) ?? 0)}
            </Text>
          </Pressable>
        ))}
      </View>

      <BudgetProgressCard
        items={budgetItems}
        title={periodLabel ? `Anggaran (${periodLabel})` : 'Anggaran Bulan Ini'}
        hideBalances={hideBalances}
        onPressManage={onOpenBudgets}
      />

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Transaksi Terbaru</Text>
        <Pressable onPress={onSeeAllTransactions}>
          <Text style={styles.linkText}>Lihat Semua</Text>
        </Pressable>
      </View>

      {recentTransactions.length === 0 ? (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIconBadge}>
            <Ionicons name="receipt-outline" size={24} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Belum ada transaksi</Text>
          <Text style={styles.emptySubtitle}>
            Mulai catat pemasukan, pengeluaran, atau transfer dompet pertamamu sekarang.
          </Text>
          <Pressable style={styles.emptyActionBtn} onPress={onOpenAdd}>
            <Ionicons name="add" size={16} color={colors.primary} />
            <Text style={styles.emptyActionText}>Catat Sekarang</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.list}>
          {recentTransactions.slice(0, 5).map((tx) => (
            <TransactionItem
              key={tx.id}
              transaction={tx}
              category={categoryMap.get(tx.categoryId)}
              wallet={walletMap.get(tx.walletId)}
              toWallet={tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined}
              hideBalances={hideBalances}
              showSubCategory={tx.type !== 'transfer' && subCategorySettings[tx.type]}
              swipeEnabled={swipeEnabled}
              pagerGesture={pagerGesture}
              onEdit={onEditTransaction}
              onDelete={confirmDelete}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      padding: 16,
      paddingBottom: 32,
      gap: 14,
    },
    addBtn: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    addBtnText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '700',
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 6,
    },
    sectionTitleGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    linkText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.primary,
    },
    walletRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    walletCard: {
      flexGrow: 1,
      minWidth: '30%',
      backgroundColor: colors.surface,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 6,
    },
    walletCardPressed: {
      opacity: 0.78,
      borderColor: colors.primary,
    },
    walletCardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    walletName: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    walletBalance: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    onboardingCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.primaryLight,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    onboardingCardPressed: {
      opacity: 0.82,
    },
    onboardingIconBox: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    onboardingContent: {
      flex: 1,
      gap: 2,
    },
    onboardingTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    onboardingSubtitle: {
      fontSize: 12,
      lineHeight: 16,
      color: colors.textMuted,
    },
    insightCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 8,
    },
    insightTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    insightLeft: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    insightLeftPressed: {
      opacity: 0.72,
    },
    insightLabel: {
      flex: 1,
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '500',
    },
    insightValue: {
      fontWeight: '700',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    insightBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 0,
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    insightBadgeActive: {
      borderColor: colors.primary,
    },
    insightBadgePressed: {
      opacity: 0.75,
    },
    insightBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primary,
      fontVariant: ['tabular-nums'],
    },
    insightTrendRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    insightTrendPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    insightTrendText: {
      fontSize: 11,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    periodOptionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    periodOptionChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    periodOptionChipSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primaryLight,
    },
    periodOptionChipPressed: {
      opacity: 0.75,
    },
    periodOptionText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
    },
    periodOptionTextSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    list: {
      gap: 10,
    },
    emptyBox: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 22,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      gap: 6,
    },
    emptyIconBadge: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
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
    },
    emptyActionBtn: {
      marginTop: 6,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    emptyActionText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
  });
