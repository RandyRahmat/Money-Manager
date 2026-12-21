import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  addQuickActionListener,
  consumePendingQuickAction,
  dismissCustomShortcutNotification,
  isCustomShortcutNativeAvailable,
  showCustomShortcutNotification,
} from '../../modules/quick-shortcut-notification';
import { CurrencyOption, getActiveCurrency } from '../constants/currencies';
import { AppLanguage, getActiveLanguage, tr } from '../constants/languages';
import {
  formatDateShort,
  formatNominal,
  getCurrencyPrefix,
  getTodayIsoDate,
  MASKED_NOMINAL,
} from '../utils/format';

export const DAILY_REMINDER_ID = 'money-manager-daily-reminder';
export const QUICK_SHORTCUT_ID = 'money-manager-quick-shortcut';
export const QUICK_ACTION_CATEGORY_ID = 'money-manager-quick-record';

export const ACTION_OPEN_FORM = 'open-form';

const DAILY_CHANNEL_ID = 'daily-reminder';
const SHORTCUT_CHANNEL_ID = 'quick-shortcut';

export const DEFAULT_SHORTCUT_TEMPLATE = 'Pengeluaran Hari Ini: Rp {pengeluaran}';
export const DEFAULT_SHORTCUT_TEMPLATE_EN = 'Today Expense: Rp {pengeluaran}';

export function getDefaultShortcutTemplate(lang: AppLanguage = getActiveLanguage()): string {
  return lang === 'en' ? DEFAULT_SHORTCUT_TEMPLATE_EN : DEFAULT_SHORTCUT_TEMPLATE;
}

export const SHORTCUT_TEMPLATE_VARIABLES: { key: string; label: string }[] = [
  { key: '{pengeluaran}', label: 'Pengeluaran Hari Ini' },
  { key: '{pemasukan}', label: 'Pendapatan Hari Ini' },
  { key: '{tanggal}', label: 'Tanggal Hari Ini' },
  { key: '{saldo}', label: 'Total Saldo' },
  { key: '{pengeluaran_bulan}', label: 'Pengeluaran Bulan Ini' },
];

export function getShortcutTemplateVariables(
  lang: AppLanguage = getActiveLanguage(),
): { key: string; label: string }[] {
  return [
    { key: '{pengeluaran}', label: tr('Pengeluaran Hari Ini', "Today's Expense", lang) },
    { key: '{pemasukan}', label: tr('Pendapatan Hari Ini', "Today's Income", lang) },
    { key: '{tanggal}', label: tr('Tanggal Hari Ini', "Today's Date", lang) },
    { key: '{saldo}', label: tr('Total Saldo', 'Total Balance', lang) },
    { key: '{pengeluaran_bulan}', label: tr('Pengeluaran Bulan Ini', 'Monthly Expense', lang) },
  ];
}

export const SHORTCUT_TEMPLATE_PRESETS: { label: string; template: string }[] = [
  { label: 'Default', template: DEFAULT_SHORTCUT_TEMPLATE },
  { label: 'Ajakan Catat', template: 'Catat Keuanganmu di sini' },
  { label: 'Pengeluaran Saat Ini', template: 'Pengeluaranmu saat ini: Rp {pengeluaran}' },
  { label: 'Tanggal & Keluar', template: '{tanggal} • Keluar Rp {pengeluaran}' },
  { label: 'Masuk & Keluar', template: 'Masuk Rp {pemasukan} • Keluar Rp {pengeluaran}' },
];

export function getShortcutTemplatePresets(
  currency?: CurrencyOption,
  lang: AppLanguage = getActiveLanguage(),
): { label: string; template: string }[] {
  const prefix = getCurrencyPrefix(currency);
  const presets =
    lang === 'en'
      ? [
          { label: 'Default', template: DEFAULT_SHORTCUT_TEMPLATE_EN },
          { label: 'Quick Prompt', template: 'Track your finances here' },
          { label: 'Current Expense', template: 'Your expenses today: Rp {pengeluaran}' },
          { label: 'Date & Expense', template: '{tanggal} • Spent Rp {pengeluaran}' },
          { label: 'In & Out', template: 'In Rp {pemasukan} • Out Rp {pengeluaran}' },
        ]
      : SHORTCUT_TEMPLATE_PRESETS;
  return presets.map((preset) => ({
    ...preset,
    template: preset.template.replace(/\bRp\s+(?=\{)/gi, prefix),
  }));
}

export interface ShortcutNotificationInfo {
  todayExpense: number;
  todayIncome: number;
  totalBalance: number;
  monthlyExpense: number;
  todayIso?: string;
  hideBalances: boolean;
  accentColor?: string;
  template?: string;
}

export interface NotificationSettings {
  dailyReminderEnabled: boolean;
  dailyReminderHour: number;
  dailyReminderMinute: number;
  quickShortcutEnabled: boolean;
  shortcutTemplate: string;
}

const BRAND_NOTIFICATION_COLOR = '#4F46E5';

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  dailyReminderEnabled: false,
  dailyReminderHour: 21,
  dailyReminderMinute: 0,
  quickShortcutEnabled: false,
  shortcutTemplate: DEFAULT_SHORTCUT_TEMPLATE,
};

/**
 * Checks whether a shortcut template already contains a given variable placeholder.
 */
export function hasShortcutTemplateVariable(template: string, variableKey: string): boolean {
  return template.toLowerCase().includes(variableKey.toLowerCase());
}

/**
 * Inserts a shortcut template variable at the current selection (or end) if not already present.
 */
export function insertShortcutTemplateVariable(
  template: string,
  variableKey: string,
  selection?: { start: number; end: number } | null,
): { text: string; nextCursor: number | null } {
  if (hasShortcutTemplateVariable(template, variableKey)) {
    return { text: template, nextCursor: null };
  }

  if (selection) {
    const start = Math.min(selection.start, template.length);
    const end = Math.min(selection.end, template.length);
    const before = template.slice(0, start);
    const after = template.slice(end);
    const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
    const needsTrailingSpace = after.length > 0 && !/^\s/.test(after);
    const inserted = `${needsLeadingSpace ? ' ' : ''}${variableKey}${needsTrailingSpace ? ' ' : ''}`;
    return {
      text: `${before}${inserted}${after}`,
      nextCursor: before.length + inserted.length,
    };
  }

  const separator = template.length > 0 && !/\s$/.test(template) ? ' ' : '';
  return {
    text: `${template}${separator}${variableKey}`,
    nextCursor: null,
  };
}

/**
 * Formats the shortcut notification title using user-defined template variables.
 */
export function formatShortcutTitle(
  template: string | undefined,
  info?: ShortcutNotificationInfo,
): string {
  const prefix = getCurrencyPrefix(getActiveCurrency());
  const trimmed = template?.trim();
  const baseTemplate =
    !trimmed || trimmed === DEFAULT_SHORTCUT_TEMPLATE
      ? getDefaultShortcutTemplate()
      : trimmed;
  const raw = baseTemplate.replace(/\bRp\s+(?=\{)/gi, prefix);
  const formatMoney = (amount: number) =>
    info?.hideBalances ? MASKED_NOMINAL : formatNominal(amount);

  const todayExpenseLabel = formatMoney(info?.todayExpense ?? 0);
  const todayIncomeLabel = formatMoney(info?.todayIncome ?? 0);
  const totalBalanceLabel = formatMoney(info?.totalBalance ?? 0);
  const monthlyExpenseLabel = formatMoney(info?.monthlyExpense ?? 0);
  const todayDateLabel = formatDateShort(info?.todayIso ?? getTodayIsoDate());

  return raw
    .replace(/\{pengeluaran_bulan\}/gi, monthlyExpenseLabel)
    .replace(/\{pengeluaran\}/gi, todayExpenseLabel)
    .replace(/\{pemasukan\}/gi, todayIncomeLabel)
    .replace(/\{saldo\}/gi, totalBalanceLabel)
    .replace(/\{tanggal\}/gi, todayDateLabel);
}

let initialized = false;
let dailyChannelReady = false;
let shortcutChannelReady = false;

export function formatTimeLabel(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export async function initializeNotifications(): Promise<void> {
  if (Platform.OS === 'web') return;

  if (!initialized) {
    initialized = true;
    Notifications.setNotificationHandler({
      handleNotification: async (notification) => {
        const isShortcut = notification.request.identifier === QUICK_SHORTCUT_ID;
        return {
          shouldShowBanner: !isShortcut,
          shouldShowList: true,
          shouldPlaySound: !isShortcut,
          shouldSetBadge: false,
        };
      },
    });
  }

  if (Platform.OS === 'android') {
    if (!dailyChannelReady) {
      try {
        await Notifications.setNotificationChannelAsync(DAILY_CHANNEL_ID, {
          name: tr('Pengingat Harian', 'Daily Reminder'),
          importance: Notifications.AndroidImportance.DEFAULT,
        });
        dailyChannelReady = true;
      } catch {
        dailyChannelReady = false;
      }
    }

    if (!shortcutChannelReady) {
      try {
        await Notifications.setNotificationChannelAsync(SHORTCUT_CHANNEL_ID, {
          name: tr('Shortcut Catat Cepat', 'Quick Record Shortcut'),
          importance: Notifications.AndroidImportance.LOW,
          enableVibrate: false,
          showBadge: false,
        });
        shortcutChannelReady = true;
      } catch {
        shortcutChannelReady = false;
      }
    }
  }

  try {
    await Notifications.setNotificationCategoryAsync(QUICK_ACTION_CATEGORY_ID, [
      {
        identifier: ACTION_OPEN_FORM,
        buttonTitle: tr('+ Tambah Transaksi', '+ Add Transaction'),
        options: {
          opensAppToForeground: true,
        },
      },
    ]);
  } catch {
    // Ignore category setup failures on unsupported runtimes
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  const existing = await Notifications.getPermissionsAsync();
  let granted = existing.granted;
  if (!granted) {
    const requested = await Notifications.requestPermissionsAsync();
    granted = requested.granted;
  }

  if (!granted) return false;
  await initializeNotifications();
  return true;
}

export async function syncDailyReminderNotification(
  settings: NotificationSettings,
  accentColor = BRAND_NOTIFICATION_COLOR,
): Promise<void> {
  if (Platform.OS === 'web') return;
  await initializeNotifications();

  await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_ID).catch(() => {});

  if (!settings.dailyReminderEnabled) return;

  await Notifications.scheduleNotificationAsync({
    identifier: DAILY_REMINDER_ID,
    content: {
      title: tr('Waktunya Catat Keuangan Hari Ini', 'Time to Log Today’s Finances'),
      subtitle: tr('Money Manager • Pengingat Harian', 'Money Manager • Daily Reminder'),
      body: tr(
        'Ada pengeluaran atau pemasukan hari ini yang belum dicatat? Ketuk untuk catat cepat.',
        'Have any unrecorded expenses or income today? Tap for a quick entry.',
      ),
      color: accentColor,
      sound: 'default',
      categoryIdentifier: QUICK_ACTION_CATEGORY_ID,
      data: { kind: 'daily-reminder' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: settings.dailyReminderHour,
      minute: settings.dailyReminderMinute,
      channelId: Platform.OS === 'android' && dailyChannelReady ? DAILY_CHANNEL_ID : undefined,
    },
  });
}

export async function showQuickShortcutNotification(
  info?: ShortcutNotificationInfo,
): Promise<void> {
  if (Platform.OS === 'web') return;

  const accentColor = info?.accentColor || BRAND_NOTIFICATION_COLOR;
  const titleText = formatShortcutTitle(info?.template, info);

  if (Platform.OS === 'android' && isCustomShortcutNativeAvailable()) {
    await Notifications.dismissNotificationAsync(QUICK_SHORTCUT_ID).catch(() => {});
    const shown = await showCustomShortcutNotification(titleText, tr('+ Tambah', '+ Add'), accentColor);
    if (shown) return;
  }

  await initializeNotifications();

  await Notifications.scheduleNotificationAsync({
    identifier: QUICK_SHORTCUT_ID,
    content: {
      title: titleText,
      color: accentColor,
      sticky: true,
      autoDismiss: false,
      sound: false,
      categoryIdentifier: QUICK_ACTION_CATEGORY_ID,
      data: { kind: 'quick-shortcut' },
    },
    trigger:
      Platform.OS === 'android' && shortcutChannelReady
        ? { channelId: SHORTCUT_CHANNEL_ID }
        : null,
  });
}

export async function dismissQuickShortcutNotification(): Promise<void> {
  if (Platform.OS === 'web') return;
  await dismissCustomShortcutNotification().catch(() => {});
  await Notifications.dismissNotificationAsync(QUICK_SHORTCUT_ID).catch(() => {});
  await Notifications.cancelScheduledNotificationAsync(QUICK_SHORTCUT_ID).catch(() => {});
}

export { addQuickActionListener, consumePendingQuickAction, isCustomShortcutNativeAvailable };
