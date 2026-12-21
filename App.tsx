import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView as RNScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  GestureHandlerRootView,
  NativeGesture,
  ScrollView as RNGHScrollView,
} from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AddTransactionModal } from './src/components/AddTransactionModal';
import { AppLockScreen } from './src/components/AppLockScreen';
import { BudgetModal } from './src/components/BudgetModal';
import { RecurringTemplatesModal } from './src/components/RecurringTemplatesModal';
import { SettingsModal } from './src/components/SettingsModal';
import { WalletAdjustModal, WalletAdjustMode } from './src/components/WalletAdjustModal';
import { roundCents } from './src/constants/currencies';
import { getLocalizedWalletName } from './src/constants/languages';
import { ThemeColors } from './src/constants/theme';
import { CurrencyProvider, useCurrency } from './src/context/CurrencyContext';
import { DialogProvider, useDialog } from './src/context/DialogContext';
import { LanguageProvider, useLanguage } from './src/context/LanguageContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { useFinanceData } from './src/hooks/useFinanceData';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { ReportsScreen } from './src/screens/ReportsScreen';
import { TransactionsScreen } from './src/screens/TransactionsScreen';
import { WalletsScreen } from './src/screens/WalletsScreen';
import {
  AppLockSettings,
  BiometricSupportInfo,
  cancelBiometricAuthentication,
  clearStoredPin,
  DEFAULT_APP_LOCK_SETTINGS,
  getBiometricSupport,
  loadAppLockSettings,
  saveAppLockSettings,
  saveStoredPin,
} from './src/services/appLock';
import { BackupPayload } from './src/services/backup';
import {
  ACTION_OPEN_FORM,
  addQuickActionListener,
  consumePendingQuickAction,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_SHORTCUT_TEMPLATE,
  dismissQuickShortcutNotification,
  ensureNotificationPermission,
  initializeNotifications,
  NotificationSettings,
  ShortcutNotificationInfo,
  showQuickShortcutNotification,
  syncDailyReminderNotification,
} from './src/services/notifications';
import { calculatePeriodTotals } from './src/services/storage';
import {
  CategoryType,
  DailyAveragePeriod,
  NewTransactionInput,
  ReportPeriodMode,
  ReportViewPreset,
  SubCategorySettings,
  Transaction,
  TransactionDateRangeFilter,
  TransactionFilterPreset,
  Wallet,
} from './src/types/finance';
import { buildCategoryBudgetProgressList } from './src/utils/budget';
import {
  computeDailyAverageStats,
  formatRupiah,
  getCurrentPeriodKey,
  getPeriodRange,
  shiftMonthPrefix,
} from './src/utils/format';
import { triggerSubtleFeedback, triggerSuccessFeedback } from './src/utils/haptics';

const PRIVACY_STORAGE_KEY = '@money_manager_privacy_v1';
const SWIPE_ACTIONS_STORAGE_KEY = '@money_manager_swipe_actions_v1';
const SUB_CATEGORIES_STORAGE_KEY = '@money_manager_sub_categories_v1';
const MONTH_START_DAY_STORAGE_KEY = '@money_manager_month_start_day_v1';
const NOTIFICATION_SETTINGS_STORAGE_KEY = '@money_manager_notifications_v1';
const FIRST_USED_DATE_STORAGE_KEY = '@money_manager_first_used_date_v1';
const DAILY_AVG_PERIOD_STORAGE_KEY = '@money_manager_daily_avg_period_v1';
const ONBOARDING_DISMISSED_STORAGE_KEY = '@money_manager_onboarding_dismissed_v1';

type TabKey = 'dashboard' | 'transactions' | 'reports';

const TABS: { key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'dashboard', label: 'Ringkasan', icon: 'home-outline' },
  { key: 'transactions', label: 'Transaksi', icon: 'list-outline' },
  { key: 'reports', label: 'Laporan', icon: 'pie-chart-outline' },
];

const AnimatedPagerScrollView = Animated.createAnimatedComponent(RNGHScrollView);

function AppShell() {
  const { isDark, colors, setTheme, setAccent } = useTheme();
  const { currency, setCurrency } = useCurrency();
  const { language, setLanguage, tr } = useLanguage();
  const { showAlert, showToast } = useDialog();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const tabs = useMemo(
    () =>
      TABS.map((tab) => ({
        ...tab,
        label:
          tab.key === 'dashboard'
            ? tr('Ringkasan', 'Summary')
            : tab.key === 'transactions'
              ? tr('Transaksi', 'Transactions')
              : tr('Laporan', 'Reports'),
      })),
    [tr],
  );

  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [scrollTopSignals, setScrollTopSignals] = useState<Record<TabKey, number>>({
    dashboard: 0,
    transactions: 0,
    reports: 0,
  });
  const [manageSection, setManageSection] = useState<'wallets' | 'categories' | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [budgetVisible, setBudgetVisible] = useState(false);
  const [recurringVisible, setRecurringVisible] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [prefilledTxDate, setPrefilledTxDate] = useState<string | null>(null);
  const [adjustingWallet, setAdjustingWallet] = useState<Wallet | null>(null);
  const [hideBalances, setHideBalances] = useState(false);
  const [swipeActionsEnabled, setSwipeActionsEnabled] = useState(false);
  const [subCategorySettings, setSubCategorySettings] = useState<SubCategorySettings>({
    expense: false,
    income: false,
  });
  const [monthStartDay, setMonthStartDay] = useState(1);
  const [firstUsedDate, setFirstUsedDate] = useState<string | null>(null);
  const [firstUsedDateLoaded, setFirstUsedDateLoaded] = useState(false);
  const [dailyAveragePeriod, setDailyAveragePeriod] = useState<DailyAveragePeriod>('month');
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(
    DEFAULT_NOTIFICATION_SETTINGS,
  );
  const [notifSettingsLoaded, setNotifSettingsLoaded] = useState(false);
  const [appLockSettings, setAppLockSettings] = useState<AppLockSettings>(
    DEFAULT_APP_LOCK_SETTINGS,
  );
  const [biometricSupport, setBiometricSupport] = useState<BiometricSupportInfo>({
    available: false,
    label: 'Biometrik',
    icon: 'finger-print-outline',
  });
  const [lockSettingsLoaded, setLockSettingsLoaded] = useState(false);
  const [isLocked, setIsLocked] = useState(true);
  const [txFilterPreset, setTxFilterPreset] = useState<TransactionFilterPreset | null>(null);
  const [reportPreset, setReportPreset] = useState<ReportViewPreset | null>(null);
  const suppressNextBackgroundLockRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      AsyncStorage.getItem(PRIVACY_STORAGE_KEY),
      AsyncStorage.getItem(SWIPE_ACTIONS_STORAGE_KEY),
      AsyncStorage.getItem(SUB_CATEGORIES_STORAGE_KEY),
      AsyncStorage.getItem(MONTH_START_DAY_STORAGE_KEY),
      AsyncStorage.getItem(NOTIFICATION_SETTINGS_STORAGE_KEY),
      AsyncStorage.getItem(FIRST_USED_DATE_STORAGE_KEY),
      AsyncStorage.getItem(DAILY_AVG_PERIOD_STORAGE_KEY),
      AsyncStorage.getItem(ONBOARDING_DISMISSED_STORAGE_KEY),
      loadAppLockSettings(),
      getBiometricSupport(),
    ]).then(([savedPrivacy, savedSwipeActions, savedSubCategories, savedStartDay, savedNotifications, savedFirstUsedDate, savedDailyAvgPeriod, savedOnboardingDismissed, loadedLock, bioSupport]) => {
      if (!active) return;
      if (savedPrivacy === 'true') setHideBalances(true);
      if (savedSwipeActions === 'true') setSwipeActionsEnabled(true);
      if (savedSubCategories === 'true') {
        setSubCategorySettings({ expense: true, income: true });
      } else if (savedSubCategories) {
        try {
          const parsed = JSON.parse(savedSubCategories) as Partial<SubCategorySettings>;
          setSubCategorySettings({
            expense: Boolean(parsed.expense),
            income: Boolean(parsed.income),
          });
        } catch {
          // ignore malformed sub-category settings
        }
      }
      if (savedStartDay) {
        const parsedDay = Number(savedStartDay);
        if (Number.isInteger(parsedDay) && parsedDay >= 1 && parsedDay <= 31) {
          setMonthStartDay(parsedDay);
        }
      }
      if (savedNotifications) {
        try {
          const parsed = JSON.parse(savedNotifications) as Partial<NotificationSettings>;
          setNotificationSettings({
            dailyReminderEnabled: Boolean(parsed.dailyReminderEnabled),
            dailyReminderHour:
              typeof parsed.dailyReminderHour === 'number' &&
              parsed.dailyReminderHour >= 0 &&
              parsed.dailyReminderHour <= 23
                ? parsed.dailyReminderHour
                : DEFAULT_NOTIFICATION_SETTINGS.dailyReminderHour,
            dailyReminderMinute:
              typeof parsed.dailyReminderMinute === 'number' &&
              parsed.dailyReminderMinute >= 0 &&
              parsed.dailyReminderMinute <= 59
                ? parsed.dailyReminderMinute
                : DEFAULT_NOTIFICATION_SETTINGS.dailyReminderMinute,
            quickShortcutEnabled: Boolean(parsed.quickShortcutEnabled),
            shortcutTemplate:
              typeof parsed.shortcutTemplate === 'string' && parsed.shortcutTemplate.trim()
                ? parsed.shortcutTemplate === 'Pengeluaran Hari Ini: {pengeluaran}'
                  ? DEFAULT_SHORTCUT_TEMPLATE
                  : parsed.shortcutTemplate
                : DEFAULT_SHORTCUT_TEMPLATE,
          });
        } catch {
          // ignore corrupted notification settings
        }
      }
      if (savedFirstUsedDate && /^\d{4}-\d{2}-\d{2}$/.test(savedFirstUsedDate)) {
        setFirstUsedDate(savedFirstUsedDate);
      }
      setFirstUsedDateLoaded(true);
      if (
        savedDailyAvgPeriod === 'month' ||
        savedDailyAvgPeriod === '7d' ||
        savedDailyAvgPeriod === 'year' ||
        savedDailyAvgPeriod === 'all'
      ) {
        setDailyAveragePeriod(savedDailyAvgPeriod);
      }
      if (savedOnboardingDismissed === 'true') {
        setOnboardingDismissed(true);
      }
      setAppLockSettings(loadedLock);
      setIsLocked(loadedLock.enabled);
      setBiometricSupport(bioSupport);
      setLockSettingsLoaded(true);
      setNotifSettingsLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleHideBalances = useCallback(() => {
    setHideBalances((prev) => {
      const next = !prev;
      void AsyncStorage.setItem(PRIVACY_STORAGE_KEY, String(next));
      return next;
    });
  }, []);

  const toggleSwipeActions = useCallback(() => {
    setSwipeActionsEnabled((prev) => {
      const next = !prev;
      void AsyncStorage.setItem(SWIPE_ACTIONS_STORAGE_KEY, String(next));
      return next;
    });
  }, []);

  const toggleSubCategory = useCallback((targetType: CategoryType) => {
    setSubCategorySettings((prev) => {
      const next = { ...prev, [targetType]: !prev[targetType] };
      void AsyncStorage.setItem(SUB_CATEGORIES_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const updateMonthStartDay = useCallback((day: number) => {
    const safeDay = Math.max(1, Math.min(31, Math.round(day)));
    setMonthStartDay(safeDay);
    void AsyncStorage.setItem(MONTH_START_DAY_STORAGE_KEY, String(safeDay));
  }, []);

  const updateDailyAveragePeriod = useCallback((next: DailyAveragePeriod) => {
    setDailyAveragePeriod(next);
    void AsyncStorage.setItem(DAILY_AVG_PERIOD_STORAGE_KEY, next);
  }, []);

  const dismissOnboardingTip = useCallback(() => {
    triggerSubtleFeedback(8);
    setOnboardingDismissed(true);
    void AsyncStorage.setItem(ONBOARDING_DISMISSED_STORAGE_KEY, 'true');
  }, []);

  const {
    loading,
    todayIso,
    wallets,
    categories,
    transactions,
    recurringTemplates,
    walletBalances,
    totalBalance,
    monthlyTotals,
    currentPeriodLabel,
    currentPeriodRange,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    restoreTransaction,
    addWallet,
    updateWallet,
    deleteWallet,
    reorderWallets,
    addCategory,
    updateCategory,
    deleteCategory,
    reorderCategories,
    saveCategoryBudgets,
    addRecurringTemplate,
    updateRecurringTemplate,
    toggleRecurringTemplate,
    deleteRecurringTemplate,
    recordRecurringNow,
    replaceFinanceState,
    resetAllData,
  } = useFinanceData(monthStartDay);

  const financeState = useMemo(
    () => ({
      wallets,
      categories,
      transactions,
      recurringTemplates,
    }),
    [wallets, categories, transactions, recurringTemplates],
  );

  useEffect(() => {
    if (loading || !firstUsedDateLoaded || firstUsedDate !== null) return;
    let earliest = todayIso;
    for (const tx of transactions) {
      if (tx.date <= todayIso && tx.date < earliest) {
        earliest = tx.date;
      }
    }
    setFirstUsedDate(earliest);
    void AsyncStorage.setItem(FIRST_USED_DATE_STORAGE_KEY, earliest);
  }, [loading, firstUsedDateLoaded, firstUsedDate, transactions, todayIso]);

  const handleApplyBackup = useCallback(
    (payload: BackupPayload) => {
      replaceFinanceState(payload.data);
      let earliest = todayIso;
      for (const tx of payload.data.transactions) {
        if (tx.date <= todayIso && tx.date < earliest) {
          earliest = tx.date;
        }
      }
      setFirstUsedDate(earliest);
      void AsyncStorage.setItem(FIRST_USED_DATE_STORAGE_KEY, earliest);
      updateMonthStartDay(payload.preferences.monthStartDay);
      if (payload.preferences.theme) {
        setTheme(payload.preferences.theme);
      }
      if (payload.preferences.accent) {
        setAccent(payload.preferences.accent);
      }
      if (typeof payload.preferences.hideBalances === 'boolean') {
        const nextHide = payload.preferences.hideBalances;
        setHideBalances(nextHide);
        void AsyncStorage.setItem(PRIVACY_STORAGE_KEY, String(nextHide));
      }
      if (payload.preferences.currency) {
        setCurrency(payload.preferences.currency);
      }
      if (payload.preferences.language) {
        setLanguage(payload.preferences.language);
      }
    },
    [replaceFinanceState, todayIso, updateMonthStartDay, setTheme, setAccent, setCurrency, setLanguage],
  );

  const activeRecurringCount = useMemo(
    () => recurringTemplates.filter((tpl) => tpl.isActive).length,
    [recurringTemplates],
  );

  const configuredBudgetCount = useMemo(
    () =>
      categories.filter(
        (cat) => cat.type === 'expense' && cat.monthlyBudget && cat.monthlyBudget > 0,
      ).length,
    [categories],
  );

  const budgetItems = useMemo(
    () =>
      buildCategoryBudgetProgressList(
        categories,
        transactions,
        currentPeriodRange.startDate,
        currentPeriodRange.endDate,
      ),
    [categories, transactions, currentPeriodRange],
  );

  const updateAppLockSettings = useCallback(
    async (next: AppLockSettings, newPin?: string, clearPin?: boolean) => {
      if (newPin) {
        await saveStoredPin(newPin);
      } else if (clearPin) {
        await clearStoredPin();
      }
      setAppLockSettings(next);
      await saveAppLockSettings(next);
      if (!next.enabled) {
        setIsLocked(false);
      }
    },
    [],
  );

  const handleResetAllData = useCallback(() => {
    resetAllData();
    updateMonthStartDay(1);
    setFirstUsedDate(todayIso);
    void AsyncStorage.setItem(FIRST_USED_DATE_STORAGE_KEY, todayIso);
    setOnboardingDismissed(false);
    void AsyncStorage.setItem(ONBOARDING_DISMISSED_STORAGE_KEY, 'false');
    setTxFilterPreset(null);
    setReportPreset(null);
    setManageSection(null);
  }, [resetAllData, todayIso, updateMonthStartDay]);

  const appLockEnabledRef = useRef(appLockSettings.enabled);
  appLockEnabledRef.current = appLockSettings.enabled;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' && appLockEnabledRef.current) {
        if (!suppressNextBackgroundLockRef.current) {
          void cancelBiometricAuthentication();
          setIsLocked(true);
        }
      } else if (nextState === 'active') {
        suppressNextBackgroundLockRef.current = false;
        void getBiometricSupport().then(setBiometricSupport);
      }
    });
    return () => sub.remove();
  }, []);

  const openAddModal = useCallback(() => {
    setEditingTransaction(null);
    setPrefilledTxDate(null);
    setModalVisible(true);
  }, []);

  const openAddModalForDate = useCallback((dateIso: string) => {
    setEditingTransaction(null);
    setPrefilledTxDate(dateIso);
    setModalVisible(true);
  }, []);

  const todayTotals = useMemo(() => {
    let expense = 0;
    let income = 0;
    for (const tx of transactions) {
      if (tx.date !== todayIso) continue;
      if (tx.type === 'expense') expense += tx.amount;
      else if (tx.type === 'income') income += tx.amount;
    }
    return { expense, income };
  }, [transactions, todayIso]);

  const previousMonthlyExpense = useMemo(() => {
    const currentKey = getCurrentPeriodKey(monthStartDay);
    const prevKey = shiftMonthPrefix(currentKey, -1);
    const prevRange = getPeriodRange(prevKey, monthStartDay);
    const prevTotals = calculatePeriodTotals(
      transactions,
      prevRange.startDate,
      prevRange.endDate,
      todayIso,
    );
    return prevTotals.expense;
  }, [transactions, monthStartDay, todayIso]);

  const dailyAverageStats = useMemo(
    () =>
      computeDailyAverageStats(
        transactions,
        dailyAveragePeriod,
        todayIso,
        currentPeriodRange,
        firstUsedDate ?? todayIso,
      ),
    [transactions, dailyAveragePeriod, todayIso, currentPeriodRange, firstUsedDate],
  );

  const { width: windowWidth } = useWindowDimensions();
  const [pagerWidth, setPagerWidth] = useState(windowWidth);
  const [bottomNavWidth, setBottomNavWidth] = useState(0);
  const [pagerGesture, setPagerGesture] = useState<NativeGesture | undefined>(undefined);
  const safePageWidth = Math.max(1, pagerWidth);
  const scrollX = useRef(new Animated.Value(0)).current;
  const pagerScrollRef = useRef<ComponentRef<typeof RNScrollView>>(null);
  const activeTabRef = useRef<TabKey>(activeTab);
  activeTabRef.current = activeTab;

  const manageTransition = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!manageSection) return;
    manageTransition.setValue(0);
    Animated.timing(manageTransition, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [manageSection, manageTransition]);

  useEffect(() => {
    if (loading) return;
    const index = TABS.findIndex((t) => t.key === activeTabRef.current);
    if (index < 0) return;
    pagerScrollRef.current?.scrollTo({ x: index * safePageWidth, animated: false });
  }, [safePageWidth, loading]);

  const handlePagerGestureUpdate = useCallback((gesture: NativeGesture) => {
    setPagerGesture((prev) => (prev?.handlerTag === gesture.handlerTag ? prev : gesture));
  }, []);

  const navigateToTab = useCallback(
    (tab: TabKey, animated = true) => {
      const index = TABS.findIndex((t) => t.key === tab);
      setManageSection(null);
      setActiveTab(tab);
      if (index >= 0) {
        pagerScrollRef.current?.scrollTo({ x: index * safePageWidth, animated });
      }
    },
    [safePageWidth],
  );

  const syncActiveTabFromOffset = useCallback(
    (offsetX: number) => {
      const nextIndex = Math.max(
        0,
        Math.min(TABS.length - 1, Math.round(offsetX / safePageWidth)),
      );
      const nextTab = TABS[nextIndex].key;
      setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
    },
    [safePageWidth],
  );

  const handlePagerScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: true,
      }),
    [scrollX],
  );

  const scrollProgress = useMemo(
    () => Animated.divide(scrollX, safePageWidth),
    [scrollX, safePageWidth],
  );

  const getPageAnimatedStyle = (index: number) => ({
    width: safePageWidth,
    opacity: scrollProgress.interpolate({
      inputRange: [index - 1, index, index + 1],
      outputRange: [0.65, 1, 0.65],
      extrapolate: 'clamp',
    }),
    transform: [
      {
        scale: scrollProgress.interpolate({
          inputRange: [index - 1, index, index + 1],
          outputRange: [0.965, 1, 0.965],
          extrapolate: 'clamp',
        }),
      },
    ],
  });

  const buildShortcutInfo = useMemo(
    (): ShortcutNotificationInfo => ({
      todayExpense: todayTotals.expense,
      todayIncome: todayTotals.income,
      totalBalance,
      monthlyExpense: monthlyTotals.expense,
      todayIso,
      hideBalances,
      accentColor: colors.primary,
      template: notificationSettings.shortcutTemplate,
    }),
    [
      todayTotals,
      totalBalance,
      monthlyTotals.expense,
      todayIso,
      hideBalances,
      colors.primary,
      notificationSettings.shortcutTemplate,
      currency,
      language,
    ],
  );

  const buildShortcutInfoRef = useRef(() => buildShortcutInfo);
  buildShortcutInfoRef.current = () => buildShortcutInfo;

  const accentColorRef = useRef(colors.primary);
  accentColorRef.current = colors.primary;

  const updateNotificationSettings = useCallback(async (next: NotificationSettings) => {
    const needsPermission = next.dailyReminderEnabled || next.quickShortcutEnabled;
    if (needsPermission) {
      const granted = await ensureNotificationPermission();
      if (!granted) return false;
    } else {
      await initializeNotifications();
    }

    setNotificationSettings(next);
    await AsyncStorage.setItem(NOTIFICATION_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    await syncDailyReminderNotification(next, accentColorRef.current);
    if (next.quickShortcutEnabled) {
      await showQuickShortcutNotification({
        ...buildShortcutInfoRef.current(),
        template: next.shortcutTemplate,
      });
    } else {
      await dismissQuickShortcutNotification();
    }
    return true;
  }, []);

  const notificationHandlerRef = useRef({
    quickShortcutEnabled: notificationSettings.quickShortcutEnabled,
    openAddModal,
  });
  notificationHandlerRef.current = {
    quickShortcutEnabled: notificationSettings.quickShortcutEnabled,
    openAddModal,
  };

  const handleNotificationResponse = useCallback(
    (response: Notifications.NotificationResponse) => {
      const { quickShortcutEnabled, openAddModal: openAdd } = notificationHandlerRef.current;

      const actionId = response.actionIdentifier;
      if (
        actionId === ACTION_OPEN_FORM ||
        actionId === Notifications.DEFAULT_ACTION_IDENTIFIER
      ) {
        openAdd();
        if (quickShortcutEnabled) {
          void showQuickShortcutNotification(buildShortcutInfoRef.current()).catch(() => {});
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (Platform.OS === 'web' || !notifSettingsLoaded || loading) return;

    const {
      dailyReminderEnabled,
      dailyReminderHour,
      dailyReminderMinute,
      quickShortcutEnabled,
      shortcutTemplate,
    } = notificationSettings;

    if (!dailyReminderEnabled && !quickShortcutEnabled) return;

    void initializeNotifications()
      .then(async () => {
        if (dailyReminderEnabled) {
          await syncDailyReminderNotification(
            {
              dailyReminderEnabled,
              dailyReminderHour,
              dailyReminderMinute,
              quickShortcutEnabled,
              shortcutTemplate,
            },
            colors.primary,
          );
        }
        if (quickShortcutEnabled) {
          await showQuickShortcutNotification(buildShortcutInfo);
        }
      })
      .catch(() => {});
  }, [
    notifSettingsLoaded,
    loading,
    notificationSettings.dailyReminderEnabled,
    notificationSettings.dailyReminderHour,
    notificationSettings.dailyReminderMinute,
    notificationSettings.quickShortcutEnabled,
    notificationSettings.shortcutTemplate,
    colors.primary,
    buildShortcutInfo,
  ]);

  useEffect(() => {
    if (Platform.OS === 'web' || loading) return;

    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse) {
      handleNotificationResponse(lastResponse);
      Notifications.clearLastNotificationResponse();
    }

    const pendingNativeAction = consumePendingQuickAction();
    if (pendingNativeAction === 'add') {
      notificationHandlerRef.current.openAddModal();
    }

    const nativeSub = addQuickActionListener((event) => {
      if (event.action === 'add') {
        notificationHandlerRef.current.openAddModal();
      }
    });

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handleNotificationResponse(response);
    });

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && notificationHandlerRef.current.quickShortcutEnabled) {
        void showQuickShortcutNotification(buildShortcutInfoRef.current()).catch(() => {});
      }
    });

    return () => {
      nativeSub?.remove();
      sub.remove();
      appSub.remove();
    };
  }, [loading, handleNotificationResponse]);

  const openEditModal = (transaction: Transaction) => {
    setEditingTransaction(transaction);
    setPrefilledTxDate(null);
    setModalVisible(true);
  };

  const openTransactionsWithPreset = useCallback(
    (preset: Omit<TransactionFilterPreset, 'key'> | null) => {
      setTxFilterPreset(preset ? { ...preset, key: Date.now() } : null);
      navigateToTab('transactions');
    },
    [navigateToTab],
  );

  const handleViewCategoryTransactions = useCallback(
    (
      categoryId: string,
      type: CategoryType,
      month: string | null,
      dateRange?: TransactionDateRangeFilter | null,
    ) => {
      openTransactionsWithPreset({
        categoryId,
        type,
        month,
        dateRange: dateRange ?? null,
      });
    },
    [openTransactionsWithPreset],
  );

  const handleViewWalletTransactions = useCallback(
    (walletId: string) => {
      openTransactionsWithPreset({ walletId, month: null });
    },
    [openTransactionsWithPreset],
  );

  const handleViewReport = useCallback(
    (type: CategoryType, periodMode: ReportPeriodMode = 'month') => {
      setReportPreset({ key: Date.now(), type, periodMode });
      navigateToTab('reports');
    },
    [navigateToTab],
  );

  const handleSaveTransaction = (input: NewTransactionInput, editingId?: string) => {
    if (editingId) {
      updateTransaction(editingId, input);
      showToast(tr('Transaksi diperbarui', 'Transaction updated'), 'success');
    } else {
      addTransaction(input);
      showToast(tr('Transaksi dicatat', 'Transaction recorded'), 'success');
    }
    triggerSuccessFeedback();
  };

  const handleConfirmAdjustWallet = useCallback(
    (wallet: Wallet, targetBalance: number, mode: WalletAdjustMode) => {
      const currentBalance = walletBalances.get(wallet.id) ?? wallet.initialBalance;
      const delta = roundCents(targetBalance - currentBalance);
      if (delta === 0) return;
      const walletName = getLocalizedWalletName(wallet, language);

      if (mode === 'initial') {
        const nextInitialBalance = Math.max(0, roundCents(wallet.initialBalance + delta));
        updateWallet(wallet.id, {
          name: wallet.name,
          initialBalance: nextInitialBalance,
          icon: wallet.icon,
        });
        triggerSuccessFeedback();
        showToast(
          tr(
            `Saldo awal ${walletName} disesuaikan ke ${formatRupiah(targetBalance)}`,
            `${walletName} initial balance adjusted to ${formatRupiah(targetBalance)}`,
          ),
          'success',
        );
        return;
      }

      const txType: CategoryType = delta > 0 ? 'income' : 'expense';
      const preferredOtherId = txType === 'income' ? 'cat-other-inc' : 'cat-other-exp';
      const matchingCategories = categories.filter((c) => c.type === txType);
      const fallbackCategory =
        matchingCategories.find((c) => c.id === preferredOtherId) ??
        matchingCategories.find((c) => c.name.trim().toLowerCase() === 'lainnya') ??
        matchingCategories[0];

      if (!fallbackCategory) {
        showAlert(
          tr('Kategori Tidak Ditemukan', 'Category Not Found'),
          tr('Tambahkan minimal 1 kategori terlebih dahulu.', 'Please add at least 1 category first.'),
        );
        return;
      }

      addTransaction({
        amount: Math.abs(delta),
        type: txType,
        categoryId: fallbackCategory.id,
        walletId: wallet.id,
        date: todayIso,
        note: tr('Penyesuaian saldo', 'Balance adjustment'),
      });
      triggerSuccessFeedback();
      showToast(
        tr(
          `Saldo ${walletName} disesuaikan ke ${formatRupiah(targetBalance)}`,
          `${walletName} balance adjusted to ${formatRupiah(targetBalance)}`,
        ),
        'success',
      );
    },
    [
      walletBalances,
      updateWallet,
      categories,
      addTransaction,
      todayIso,
      showAlert,
      showToast,
      currency,
      language,
      tr,
    ],
  );

  const handleDeleteTransaction = useCallback(
    (id: string) => {
      const deletedTx = transactions.find((tx) => tx.id === id);
      deleteTransaction(id);
      triggerSuccessFeedback();
      showToast(
        tr('Transaksi berhasil dihapus', 'Transaction deleted'),
        'success',
        deletedTx
          ? {
              label: tr('Undo', 'Undo'),
              onPress: () => {
                restoreTransaction(deletedTx);
                showToast(
                  tr('Penghapusan transaksi dibatalkan', 'Transaction deletion undone'),
                  'info',
                );
              },
            }
          : undefined,
      );
    },
    [transactions, deleteTransaction, restoreTransaction, showToast, tr],
  );

  const handleSaveCategoryBudgets = useCallback(
    (budgets: Record<string, number | undefined>) => {
      saveCategoryBudgets(budgets);
      showToast(tr('Anggaran diperbarui', 'Budgets updated'), 'success');
    },
    [saveCategoryBudgets, showToast, tr],
  );

  const headerTitle =
    manageSection === 'wallets'
      ? tr('Kelola Dompet', 'Manage Wallets')
      : manageSection === 'categories'
        ? tr('Kelola Kategori', 'Manage Categories')
        : activeTab === 'dashboard'
          ? 'Money Manager'
          : activeTab === 'transactions'
            ? tr('Riwayat Transaksi', 'Transaction History')
            : tr('Laporan Kategori', 'Category Reports');

  if (!lockSettingsLoaded) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (appLockSettings.enabled && isLocked) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <AppLockScreen
          biometricEnabled={appLockSettings.biometricEnabled}
          biometricSupport={biometricSupport}
          onUnlock={() => setIsLocked(false)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          {manageSection ? (
            <Pressable
              onPress={() => setManageSection(null)}
              hitSlop={8}
              style={styles.backBtn}
              accessibilityLabel={tr('Kembali', 'Back')}
            >
              <Ionicons name="arrow-back" size={20} color={colors.text} />
            </Pressable>
          ) : null}
          <Text style={styles.topTitle}>{headerTitle}</Text>
        </View>
        <View style={styles.topActions}>
          <Pressable
            style={styles.themeToggleBtn}
            onPress={() => setSettingsVisible(true)}
            hitSlop={8}
            accessibilityLabel={tr('Buka pengaturan', 'Open settings')}
          >
            <Ionicons name="settings-outline" size={19} color={colors.text} />
          </Pressable>

          <Pressable
            style={styles.quickAddBtn}
            onPress={openAddModal}
            accessibilityLabel={tr('Tambah transaksi', 'Add transaction')}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
            <Text style={styles.quickAddText}>{tr('Catat', 'Add')}</Text>
          </Pressable>
        </View>
      </View>

      <View
        style={styles.content}
        onLayout={(e) => {
          const nextWidth = e.nativeEvent.layout.width;
          if (nextWidth > 0 && Math.abs(nextWidth - pagerWidth) > 0.5) {
            setPagerWidth(nextWidth);
          }
        }}
      >
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <>
            <View
              style={[styles.pagerHost, manageSection ? styles.hiddenPager : null]}
              pointerEvents={manageSection ? 'none' : 'auto'}
            >
              <AnimatedPagerScrollView
                ref={pagerScrollRef}
                horizontal
                pagingEnabled
                bounces={false}
                nestedScrollEnabled
                scrollEnabled={!manageSection}
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                scrollEventThrottle={16}
                onGestureUpdate_CAN_CAUSE_INFINITE_RERENDER={handlePagerGestureUpdate}
                onScroll={handlePagerScroll}
                onScrollEndDrag={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
                  const velocityX = e.nativeEvent.velocity?.x ?? 0;
                  if (Math.abs(velocityX) < 0.05) {
                    syncActiveTabFromOffset(e.nativeEvent.contentOffset.x);
                  }
                }}
                onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
                  syncActiveTabFromOffset(e.nativeEvent.contentOffset.x);
                }}
                contentContainerStyle={styles.pagerContent}
                style={styles.pagerScroll}
              >
                <Animated.View style={[styles.pagePane, getPageAnimatedStyle(0)]}>
                  <DashboardScreen
                    totalBalance={totalBalance}
                    monthlyIncome={monthlyTotals.income}
                    monthlyExpense={monthlyTotals.expense}
                    previousMonthlyExpense={previousMonthlyExpense}
                    dailyAverageExpense={dailyAverageStats.dailyAverageExpense}
                    hasAnyExpense={dailyAverageStats.hasAnyExpense}
                    dailyAveragePeriod={dailyAveragePeriod}
                    onboardingDismissed={onboardingDismissed}
                    todayExpense={todayTotals.expense}
                    periodLabel={currentPeriodLabel}
                    hideBalances={hideBalances}
                    wallets={wallets}
                    walletBalances={walletBalances}
                    categories={categories}
                    budgetItems={budgetItems}
                    budgetPeriodEndDate={currentPeriodRange.endDate}
                    todayIso={todayIso}
                    recentTransactions={transactions}
                    swipeEnabled={swipeActionsEnabled}
                    subCategorySettings={subCategorySettings}
                    scrollToTopSignal={scrollTopSignals.dashboard}
                    pagerGesture={pagerGesture}
                    onToggleHideBalances={toggleHideBalances}
                    onChangeDailyAveragePeriod={updateDailyAveragePeriod}
                    onDismissOnboarding={dismissOnboardingTip}
                    onPressMonthlyIncome={() => handleViewReport('income', 'month')}
                    onPressMonthlyExpense={() => handleViewReport('expense', 'month')}
                    onPressTodayExpense={() => handleViewReport('expense', 'day')}
                    onOpenAdd={openAddModal}
                    onOpenBudgets={() => setBudgetVisible(true)}
                    onPressWallet={handleViewWalletTransactions}
                    onAdjustWallet={setAdjustingWallet}
                    onManageWallets={() => setManageSection('wallets')}
                    onEditTransaction={openEditModal}
                    onDeleteTransaction={handleDeleteTransaction}
                    onSeeAllTransactions={() => openTransactionsWithPreset(null)}
                  />
                </Animated.View>

                <Animated.View style={[styles.pagePane, getPageAnimatedStyle(1)]}>
                  <TransactionsScreen
                    transactions={transactions}
                    categories={categories}
                    wallets={wallets}
                    monthStartDay={monthStartDay}
                    filterPreset={txFilterPreset}
                    swipeEnabled={swipeActionsEnabled}
                    subCategorySettings={subCategorySettings}
                    scrollToTopSignal={scrollTopSignals.transactions}
                    pagerGesture={pagerGesture}
                    onOpenAdd={openAddModal}
                    onEditTransaction={openEditModal}
                    onDeleteTransaction={handleDeleteTransaction}
                  />
                </Animated.View>

                <Animated.View style={[styles.pagePane, getPageAnimatedStyle(2)]}>
                  <ReportsScreen
                    transactions={transactions}
                    categories={categories}
                    monthStartDay={monthStartDay}
                    hideBalances={hideBalances}
                    subCategorySettings={subCategorySettings}
                    reportPreset={reportPreset}
                    scrollToTopSignal={scrollTopSignals.reports}
                    onOpenBudgets={() => setBudgetVisible(true)}
                    onEditTransaction={openEditModal}
                    onAddTransactionForDate={openAddModalForDate}
                    onViewCategoryTransactions={handleViewCategoryTransactions}
                  />
                </Animated.View>
              </AnimatedPagerScrollView>
            </View>

            {manageSection ? (
              <Animated.View
                style={[
                  styles.manageOverlay,
                  {
                    opacity: manageTransition.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.35, 1],
                    }),
                    transform: [
                      {
                        translateY: manageTransition.interpolate({
                          inputRange: [0, 1],
                          outputRange: [8, 0],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <WalletsScreen
                  section={manageSection}
                  wallets={wallets}
                  walletBalances={walletBalances}
                  transactions={transactions}
                  categories={categories}
                  hideBalances={hideBalances}
                  subCategorySettings={subCategorySettings}
                  onToggleHideBalances={toggleHideBalances}
                  onToggleSubCategory={toggleSubCategory}
                  onAdjustWallet={setAdjustingWallet}
                  onAddWallet={addWallet}
                  onUpdateWallet={updateWallet}
                  onDeleteWallet={deleteWallet}
                  onReorderWallets={reorderWallets}
                  onAddCategory={addCategory}
                  onUpdateCategory={updateCategory}
                  onDeleteCategory={deleteCategory}
                  onReorderCategories={reorderCategories}
                />
              </Animated.View>
            ) : null}
          </>
        )}
      </View>

      <View
        style={styles.bottomNav}
        onLayout={(e) => {
          const nextWidth = e.nativeEvent.layout.width;
          if (nextWidth > 0 && Math.abs(nextWidth - bottomNavWidth) > 0.5) {
            setBottomNavWidth(nextWidth);
          }
        }}
      >
        {!manageSection && bottomNavWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.navIndicator,
              {
                left: (bottomNavWidth / TABS.length - 36) / 2,
                transform: [
                  {
                    translateX: scrollProgress.interpolate({
                      inputRange: [0, 1, 2],
                      outputRange: [
                        0,
                        bottomNavWidth / TABS.length,
                        (bottomNavWidth / TABS.length) * 2,
                      ],
                      extrapolate: 'clamp',
                    }),
                  },
                ],
              },
            ]}
          />
        ) : null}
        {tabs.map((tab, index) => {
          const active = !manageSection && activeTab === tab.key;
          const itemScale = scrollProgress.interpolate({
            inputRange: [index - 1, index, index + 1],
            outputRange: [0.95, 1.07, 0.95],
            extrapolate: 'clamp',
          });
          const itemOpacity = scrollProgress.interpolate({
            inputRange: [index - 1, index, index + 1],
            outputRange: [0.68, 1, 0.68],
            extrapolate: 'clamp',
          });
          return (
            <Pressable
              key={tab.key}
              style={styles.navItem}
              onPress={() => {
                triggerSubtleFeedback(10);
                if (!manageSection && activeTab === tab.key) {
                  setScrollTopSignals((prev) => ({
                    ...prev,
                    [tab.key]: prev[tab.key] + 1,
                  }));
                  return;
                }
                if (tab.key === 'transactions') {
                  setTxFilterPreset(null);
                } else if (tab.key === 'reports') {
                  setReportPreset(null);
                }
                navigateToTab(tab.key);
              }}
            >
              <Animated.View
                style={[
                  styles.navItemContent,
                  !manageSection && {
                    opacity: itemOpacity,
                    transform: [{ scale: itemScale }],
                  },
                ]}
              >
                <Ionicons
                  name={tab.icon}
                  size={22}
                  color={active ? colors.primary : colors.textMuted}
                />
                <Text style={[styles.navLabel, active && styles.navLabelActive]}>{tab.label}</Text>
              </Animated.View>
            </Pressable>
          );
        })}
      </View>

      <AddTransactionModal
        visible={modalVisible}
        wallets={wallets}
        walletBalances={walletBalances}
        hideBalances={hideBalances}
        subCategorySettings={subCategorySettings}
        categories={categories}
        transactions={transactions}
        budgetPeriodRange={currentPeriodRange}
        defaultDate={prefilledTxDate}
        initialTransaction={editingTransaction}
        onClose={() => {
          setModalVisible(false);
          setEditingTransaction(null);
          setPrefilledTxDate(null);
        }}
        onSave={handleSaveTransaction}
      />

      <WalletAdjustModal
        visible={Boolean(adjustingWallet)}
        wallet={adjustingWallet}
        currentBalance={
          adjustingWallet
            ? (walletBalances.get(adjustingWallet.id) ?? adjustingWallet.initialBalance)
            : 0
        }
        onClose={() => setAdjustingWallet(null)}
        onConfirmAdjust={handleConfirmAdjustWallet}
      />

      <SettingsModal
        visible={settingsVisible}
        monthStartDay={monthStartDay}
        hideBalances={hideBalances}
        swipeActionsEnabled={swipeActionsEnabled}
        activeRecurringCount={activeRecurringCount}
        configuredBudgetCount={configuredBudgetCount}
        financeState={financeState}
        notificationSettings={notificationSettings}
        shortcutPreviewInfo={buildShortcutInfo}
        appLockSettings={appLockSettings}
        biometricSupport={biometricSupport}
        onChangeMonthStartDay={updateMonthStartDay}
        onToggleHideBalances={toggleHideBalances}
        onToggleSwipeActions={toggleSwipeActions}
        onOpenWallets={() => {
          setSettingsVisible(false);
          setManageSection('wallets');
        }}
        onOpenCategories={() => {
          setSettingsVisible(false);
          setManageSection('categories');
        }}
        onOpenBudgets={() => {
          setSettingsVisible(false);
          setBudgetVisible(true);
        }}
        onOpenRecurring={() => {
          setSettingsVisible(false);
          setRecurringVisible(true);
        }}
        onUpdateNotificationSettings={updateNotificationSettings}
        onUpdateAppLockSettings={updateAppLockSettings}
        onBeforeExternalPicker={() => {
          suppressNextBackgroundLockRef.current = true;
        }}
        onApplyBackup={handleApplyBackup}
        onResetAllData={handleResetAllData}
        onClose={() => setSettingsVisible(false)}
      />

      <BudgetModal
        visible={budgetVisible}
        categories={categories}
        onSaveBudgets={handleSaveCategoryBudgets}
        onClose={() => setBudgetVisible(false)}
      />

      <RecurringTemplatesModal
        visible={recurringVisible}
        templates={recurringTemplates}
        categories={categories}
        wallets={wallets}
        subCategorySettings={subCategorySettings}
        onAddTemplate={addRecurringTemplate}
        onUpdateTemplate={updateRecurringTemplate}
        onToggleTemplate={toggleRecurringTemplate}
        onDeleteTemplate={deleteRecurringTemplate}
        onRecordNow={recordRecurringNow}
        onClose={() => setRecurringVisible(false)}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <LanguageProvider>
            <CurrencyProvider>
              <DialogProvider>
                <AppShell />
              </DialogProvider>
            </CurrencyProvider>
          </LanguageProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    topLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    backBtn: {
      padding: 4,
      marginLeft: -4,
    },
    topTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
    },
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    themeToggleBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    quickAddBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
    },
    quickAddText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '700',
    },
    content: {
      flex: 1,
    },
    pagerHost: {
      flex: 1,
    },
    hiddenPager: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      opacity: 0,
    },
    pagerScroll: {
      flex: 1,
    },
    pagerContent: {
      flexGrow: 1,
    },
    pagePane: {
      height: '100%',
    },
    manageOverlay: {
      flex: 1,
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bottomNav: {
      position: 'relative',
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 10,
      paddingBottom: 8,
    },
    navIndicator: {
      position: 'absolute',
      top: 0,
      width: 36,
      height: 3,
      borderRadius: 2,
      backgroundColor: colors.primary,
    },
    navItem: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    navItemContent: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    navLabel: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.textMuted,
    },
    navLabelActive: {
      color: colors.primary,
      fontWeight: '700',
    },
  });
