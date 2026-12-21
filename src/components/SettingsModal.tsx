import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import appConfig from '../../app.json';
import { LANGUAGE_OPTIONS } from '../constants/languages';
import { ACCENT_PALETTES, ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { ActiveTheme, useTheme } from '../context/ThemeContext';
import { AppLockSettings, authenticateWithBiometric, BiometricSupportInfo } from '../services/appLock';
import {
  BackupPayload,
  buildBackupJson,
  buildTransactionsCsv,
  parseAndValidateBackup,
  pickBackupJsonFile,
  saveTextFileToDevice,
  shareTextFile,
} from '../services/backup';
import {
  DEFAULT_SHORTCUT_TEMPLATE,
  formatShortcutTitle,
  formatTimeLabel,
  getDefaultShortcutTemplate,
  getShortcutTemplatePresets,
  getShortcutTemplateVariables,
  hasShortcutTemplateVariable,
  insertShortcutTemplateVariable,
  NotificationSettings,
  ShortcutNotificationInfo,
} from '../services/notifications';
import { FinanceState } from '../types/finance';
import {
  formatCurrency,
  formatNominal,
  formatPeriodLabel,
  getCurrentPeriodKey,
  getPeriodRange,
  getTodayIsoDate,
} from '../utils/format';
import { AppDialogOverlay, DialogConfig } from './AppDialog';
import { BottomSheetModal, BottomSheetScrollView } from './BottomSheetModal';
import { CurrencyPickerModal } from './CurrencyPickerModal';
import { PinSetupModal, PinSetupMode } from './PinSetupModal';

interface SettingsModalProps {
  visible: boolean;
  monthStartDay: number;
  hideBalances: boolean;
  swipeActionsEnabled: boolean;
  activeRecurringCount: number;
  configuredBudgetCount: number;
  financeState: FinanceState;
  notificationSettings: NotificationSettings;
  shortcutPreviewInfo: ShortcutNotificationInfo;
  appLockSettings: AppLockSettings;
  biometricSupport: BiometricSupportInfo;
  onChangeMonthStartDay: (day: number) => void;
  onToggleHideBalances: () => void;
  onToggleSwipeActions: () => void;
  onOpenWallets: () => void;
  onOpenCategories: () => void;
  onOpenBudgets: () => void;
  onOpenRecurring: () => void;
  onUpdateNotificationSettings: (next: NotificationSettings) => Promise<boolean>;
  onUpdateAppLockSettings: (
    next: AppLockSettings,
    newPin?: string,
    clearPin?: boolean,
  ) => Promise<void>;
  onBeforeExternalPicker?: () => void;
  onApplyBackup: (payload: BackupPayload) => void;
  onResetAllData: () => void;
  onClose: () => void;
}

const DAYS_OF_MONTH = Array.from({ length: 31 }, (_, i) => i + 1);

const THEME_OPTIONS: { key: ActiveTheme; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'light', label: 'Terang', icon: 'sunny-outline' },
  { key: 'dark', label: 'Gelap', icon: 'moon-outline' },
  { key: 'oled', label: 'OLED', icon: 'contrast-outline' },
];

export function SettingsModal({
  visible,
  monthStartDay,
  hideBalances,
  swipeActionsEnabled,
  activeRecurringCount,
  configuredBudgetCount,
  financeState,
  notificationSettings,
  shortcutPreviewInfo,
  appLockSettings,
  biometricSupport,
  onChangeMonthStartDay,
  onToggleHideBalances,
  onToggleSwipeActions,
  onOpenWallets,
  onOpenCategories,
  onOpenBudgets,
  onOpenRecurring,
  onUpdateNotificationSettings,
  onUpdateAppLockSettings,
  onBeforeExternalPicker,
  onApplyBackup,
  onResetAllData,
  onClose,
}: SettingsModalProps) {
  const { activeTheme, accentId, colors, setTheme, setAccent } = useTheme();
  const { currencyCode, currency, setCurrency } = useCurrency();
  const { language, setLanguage, tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [cycleExpanded, setCycleExpanded] = useState(false);
  const [currencyPickerVisible, setCurrencyPickerVisible] = useState(false);
  const [shortcutEditorExpanded, setShortcutEditorExpanded] = useState(false);
  const [busyAction, setBusyAction] = useState<'json' | 'csv' | 'import' | null>(null);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);
  const [pinModalMode, setPinModalMode] = useState<PinSetupMode | null>(null);
  const [draftTemplate, setDraftTemplate] = useState(notificationSettings.shortcutTemplate);
  const [templateSelection, setTemplateSelection] = useState<{ start: number; end: number } | null>(
    null,
  );
  const [draftHour, setDraftHour] = useState(() =>
    String(notificationSettings.dailyReminderHour).padStart(2, '0'),
  );
  const [draftMinute, setDraftMinute] = useState(() =>
    String(notificationSettings.dailyReminderMinute).padStart(2, '0'),
  );
  const minuteInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (visible) {
      setShortcutEditorExpanded(false);
    }
  }, [visible]);

  useEffect(() => {
    if (visible) {
      setCycleExpanded(false);
      setCurrencyPickerVisible(false);
      setDialog(null);
      setPinModalMode(null);
      setDraftTemplate(notificationSettings.shortcutTemplate);
      setTemplateSelection(null);
      setDraftHour(String(notificationSettings.dailyReminderHour).padStart(2, '0'));
      setDraftMinute(String(notificationSettings.dailyReminderMinute).padStart(2, '0'));
    }
  }, [
    visible,
    notificationSettings.shortcutTemplate,
    notificationSettings.dailyReminderHour,
    notificationSettings.dailyReminderMinute,
  ]);

  const defaultShortcutTemplate = getDefaultShortcutTemplate(language);
  const trimmedDraftTemplate = draftTemplate.trim() || DEFAULT_SHORTCUT_TEMPLATE;
  const isTemplateDirty = trimmedDraftTemplate !== notificationSettings.shortcutTemplate;
  const shortcutVariables = useMemo(() => getShortcutTemplateVariables(language), [language]);
  const shortcutPresets = useMemo(
    () => getShortcutTemplatePresets(currency, language),
    [currency, language],
  );
  const liveShortcutPreview = useMemo(
    () => formatShortcutTitle(draftTemplate, shortcutPreviewInfo),
    [draftTemplate, shortcutPreviewInfo, currency, language],
  );

  const handleSaveShortcutTemplate = async (nextTemplate: string) => {
    const resolved = nextTemplate.trim() || defaultShortcutTemplate;
    setDraftTemplate(resolved);
    Keyboard.dismiss();
    await handleNotificationChange({
      ...notificationSettings,
      shortcutTemplate: resolved,
    });
  };

  const handleInsertVariable = (variableKey: string) => {
    const { nextCursor } = insertShortcutTemplateVariable(
      draftTemplate,
      variableKey,
      templateSelection,
    );
    setDraftTemplate((current) =>
      insertShortcutTemplateVariable(current, variableKey, templateSelection).text,
    );
    if (nextCursor !== null) {
      setTemplateSelection({ start: nextCursor, end: nextCursor });
    }
  };

  const handlePinCompleted = async (newPin?: string) => {
    const mode = pinModalMode;
    setPinModalMode(null);
    if (!mode) return;

    if (mode === 'create' && newPin) {
      await onUpdateAppLockSettings(
        {
          enabled: true,
          biometricEnabled: appLockSettings.biometricEnabled && biometricSupport.available,
        },
        newPin,
        false,
      );
      setDialog({
        title: tr('Kunci Aplikasi Aktif', 'App Lock Enabled'),
        message: tr(
          'PIN 6 digit berhasil dibuat dan akan diminta saat aplikasi dibuka kembali.',
          'Your 6-digit PIN has been set and will be required when reopening the app.',
        ),
        tone: 'success',
      });
      return;
    }

    if (mode === 'change' && newPin) {
      await onUpdateAppLockSettings(appLockSettings, newPin, false);
      setDialog({
        title: tr('PIN Diperbarui', 'PIN Updated'),
        message: tr('PIN keamanan baru Anda telah disimpan.', 'Your new security PIN has been saved.'),
        tone: 'success',
      });
      return;
    }

    if (mode === 'disable') {
      await onUpdateAppLockSettings(
        { enabled: false, biometricEnabled: false },
        undefined,
        true,
      );
      setDialog({
        title: tr('Kunci Aplikasi Dinonaktifkan', 'App Lock Disabled'),
        message: tr('Aplikasi kini dapat dibuka tanpa PIN.', 'The app can now be opened without a PIN.'),
        tone: 'default',
      });
    }
  };

  const handleToggleBiometric = async () => {
    if (!appLockSettings.enabled) return;
    if (!biometricSupport.available) {
      setDialog({
        title: tr('Biometrik Belum Tersedia', 'Biometric Unavailable'),
        message: tr(
          'Pastikan perangkat mendukung sidik jari atau pengenalan wajah dan sudah didaftarkan di pengaturan HP.',
          'Make sure your device supports fingerprint or face recognition and it is enrolled in your device settings.',
        ),
        tone: 'warning',
      });
      return;
    }

    if (!appLockSettings.biometricEnabled) {
      const ok = await authenticateWithBiometric(
        tr(
          `Konfirmasi ${biometricSupport.label} untuk membuka aplikasi`,
          `Confirm ${biometricSupport.label} to unlock the app`,
        ),
      );
      if (!ok) {
        setDialog({
          title: tr('Verifikasi Dibatalkan', 'Verification Canceled'),
          message: tr(`${biometricSupport.label} belum diaktifkan.`, `${biometricSupport.label} was not enabled.`),
          tone: 'default',
        });
        return;
      }
      await onUpdateAppLockSettings({ ...appLockSettings, biometricEnabled: true });
      return;
    }

    await onUpdateAppLockSettings({ ...appLockSettings, biometricEnabled: false });
  };

  const handleConfirmResetData = () => {
    setDialog({
      title: tr('Reset Semua Data? (1/2)', 'Reset All Data? (1/2)'),
      message:
        tr(
          `Seluruh transaksi (${financeState.transactions.length}), dompet (${financeState.wallets.length}), kategori kustom, anggaran, template rutin, dan siklus bulan akan dihapus/dikembalikan ke bawaan awal (tema, kunci PIN & notifikasi tetap dipertahankan).\n\nDisarankan ekspor backup (.json) terlebih dahulu sebelum melanjutkan.`,
          `All transactions (${financeState.transactions.length}), wallets (${financeState.wallets.length}), custom categories, budgets, recurring templates, and billing cycle will be erased/reset to defaults (theme, PIN lock, and notifications remain).\n\nWe recommend exporting a backup (.json) before continuing.`,
        ),
      tone: 'warning',
      icon: 'alert-circle-outline',
      buttons: [
        { label: tr('Batal', 'Cancel'), variant: 'cancel' },
        {
          label: tr('Lanjutkan', 'Continue'),
          variant: 'danger',
          onPress: () => {
            setDialog({
              title: tr('Konfirmasi Terakhir (2/2)', 'Final Confirmation (2/2)'),
              message: tr(
                'Tindakan ini TIDAK DAPAT DIBATALKAN. Semua catatan keuangan Anda di perangkat ini akan hilang permanen.\n\nYakin ingin menghapus seluruh data sekarang?',
                'This action CANNOT BE UNDONE. All your financial records on this device will be permanently lost.\n\nAre you sure you want to delete all data now?',
              ),
              tone: 'danger',
              icon: 'trash-outline',
              buttons: [
                { label: tr('Batal', 'Cancel'), variant: 'cancel' },
                {
                  label: tr('Ya, Hapus Permanen', 'Yes, Delete Permanently'),
                  variant: 'danger',
                  onPress: () => {
                    onResetAllData();
                    setDialog({
                      title: tr('Data Berhasil Direset', 'Data Reset Successfully'),
                      message: tr(
                        'Semua catatan keuangan, dompet, kategori, anggaran, dan template rutin telah dikembalikan ke kondisi awal.',
                        'All transactions, wallets, categories, budgets, and recurring templates have been restored to defaults.',
                      ),
                      tone: 'success',
                    });
                  },
                },
              ],
            });
          },
        },
      ],
    });
  };

  const handleOpenPrivacyPolicy = () => {
    setDialog({
      title: tr('Kebijakan Privasi & Data Lokal', 'Privacy Policy & Local Data'),
      message: tr(
        'Money Manager dirancang 100% offline-first untuk menjaga privasi finansial Anda:\n\n' +
          '• Seluruh transaksi, dompet, kategori, anggaran, dan template rutin disimpan hanya di memori lokal perangkat.\n' +
          '• Tidak ada pengiriman data ke server luar, tanpa akun cloud, dan tanpa pelacakan analitik.\n' +
          '• PIN keamanan disimpan di penyimpanan terenkripsi perangkat (SecureStore).\n' +
          '• File backup .json/.csv hanya dibuat saat Anda mengekspornya sendiri.\n' +
          '• Anda dapat menghapus seluruh data kapan saja lewat menu Reset Data.',
        'Money Manager is built 100% offline-first to protect your financial privacy:\n\n' +
          '• All transactions, wallets, categories, budgets, and recurring templates are stored strictly in local device storage.\n' +
          '• No data is sent to external servers, no cloud accounts, and no analytics tracking.\n' +
          '• Your security PIN is stored in encrypted device storage (SecureStore).\n' +
          '• Backup .json/.csv files are created only when you manually export them.\n' +
          '• You can erase all data at any time via Reset All Data.',
      ),
      tone: 'default',
      icon: 'shield-checkmark-outline',
    });
  };

  const handleNotificationChange = async (next: NotificationSettings) => {
    if (Platform.OS === 'web') {
      setDialog({
        title: tr('Khusus Android & iOS', 'Android & iOS Only'),
        message: tr(
          'Pengingat harian dan notifikasi shortcut hanya tersedia di perangkat seluler.',
          'Daily reminders and shortcut notifications are only available on mobile devices.',
        ),
        tone: 'default',
      });
      return;
    }

    try {
      const ok = await onUpdateNotificationSettings(next);
      if (!ok) {
        setDialog({
          title: tr('Izin Notifikasi Ditolak', 'Notification Permission Denied'),
          message: tr(
            'Aktifkan izin notifikasi untuk aplikasi ini di pengaturan perangkat agar pengingat dan shortcut dapat muncul.',
            'Enable notification permission for this app in your device settings so reminders and shortcuts can appear.',
          ),
          tone: 'warning',
        });
      }
    } catch {
      setDialog({
        title: tr('Gagal Mengatur Notifikasi', 'Notification Setup Failed'),
        message: tr(
          'Terjadi kendala saat menyiapkan notifikasi di perangkat ini. Pastikan izin notifikasi aktif.',
          'Something went wrong while setting up notifications. Make sure notification permission is enabled.',
        ),
        tone: 'danger',
      });
    }
  };

  const parsedDraftHour = draftHour.length > 0 ? Number(draftHour) : NaN;
  const parsedDraftMinute = draftMinute.length > 0 ? Number(draftMinute) : NaN;
  const isReminderTimeDirty =
    parsedDraftHour !== notificationSettings.dailyReminderHour ||
    parsedDraftMinute !== notificationSettings.dailyReminderMinute;

  const handleSaveReminderTime = async () => {
    if (
      !Number.isInteger(parsedDraftHour) ||
      !Number.isInteger(parsedDraftMinute) ||
      parsedDraftHour < 0 ||
      parsedDraftHour > 23 ||
      parsedDraftMinute < 0 ||
      parsedDraftMinute > 59
    ) {
      Keyboard.dismiss();
      setDialog({
        title: tr('Jam Pengingat Tidak Valid', 'Invalid Reminder Time'),
        message: tr(
          'Masukkan jam antara 00–23 dan menit antara 00–59 (contoh: 21:00).',
          'Enter an hour between 00–23 and minute between 00–59 (e.g., 21:00).',
        ),
        tone: 'warning',
      });
      return;
    }

    Keyboard.dismiss();
    setDraftHour(String(parsedDraftHour).padStart(2, '0'));
    setDraftMinute(String(parsedDraftMinute).padStart(2, '0'));
    await handleNotificationChange({
      ...notificationSettings,
      dailyReminderHour: parsedDraftHour,
      dailyReminderMinute: parsedDraftMinute,
    });
  };

  const shareExportedFile = async (
    filename: string,
    content: string,
    mimeType: string,
    dialogTitle: string,
  ) => {
    try {
      onBeforeExternalPicker?.();
      const { shared } = await shareTextFile(filename, content, mimeType, dialogTitle);
      if (!shared) {
        setDialog({
          title: tr('Berbagi Tidak Tersedia', 'Sharing Unavailable'),
          message: tr(
            'Perangkat ini tidak mendukung dialog berbagi file.',
            'This device does not support the file share sheet.',
          ),
          tone: 'warning',
        });
      }
    } catch {
      setDialog({
        title: tr('Gagal Membagikan', 'Failed to Share'),
        message: tr(
          'Terjadi kesalahan saat membuka dialog berbagi file.',
          'An error occurred while opening the file share dialog.',
        ),
        tone: 'danger',
      });
    }
  };

  const handleExportJson = async () => {
    if (busyAction) return;
    setBusyAction('json');
    try {
      const json = buildBackupJson(financeState, {
        monthStartDay,
        theme: activeTheme,
        accent: accentId,
        hideBalances,
        currency: currencyCode,
        language,
      });
      const filename = `money-manager-backup-${getTodayIsoDate()}.json`;
      onBeforeExternalPicker?.();
      const result = await saveTextFileToDevice(filename, json, 'application/json');
      if (result.status === 'canceled') return;

      setDialog({
        title: tr('Backup Tersimpan', 'Backup Saved'),
        message: tr(
          `File "${result.fileName}" berhasil disimpan ke folder ${result.folderName}.`,
          `File "${result.fileName}" was saved to ${result.folderName}.`,
        ),
        tone: 'success',
        buttons:
          Platform.OS === 'web'
            ? [{ label: tr('Selesai', 'Done'), variant: 'primary' }]
            : [
                {
                  label: tr('Bagikan', 'Share'),
                  variant: 'cancel',
                  onPress: () =>
                    void shareExportedFile(
                      filename,
                      json,
                      'application/json',
                      tr('Bagikan Backup Money Manager', 'Share Money Manager Backup'),
                    ),
                },
                { label: tr('Selesai', 'Done'), variant: 'primary' },
              ],
      });
    } catch {
      setDialog({
        title: tr('Gagal Menyimpan Backup', 'Backup Export Failed'),
        message: tr(
          'Terjadi kesalahan saat menyimpan file backup JSON ke perangkat.',
          'An error occurred while saving the JSON backup file to your device.',
        ),
        tone: 'danger',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportCsv = async () => {
    if (busyAction) return;
    if (financeState.transactions.length === 0) {
      setDialog({
        title: tr('Belum Ada Transaksi', 'No Transactions Yet'),
        message: tr(
          'Catat minimal 1 transaksi terlebih dahulu sebelum mengekspor ke CSV/Excel.',
          'Please record at least 1 transaction before exporting to CSV/Excel.',
        ),
        tone: 'warning',
      });
      return;
    }
    setBusyAction('csv');
    try {
      const csv = buildTransactionsCsv(financeState);
      const filename = `money-manager-${tr('transaksi', 'transactions')}-${getTodayIsoDate()}.csv`;
      onBeforeExternalPicker?.();
      const result = await saveTextFileToDevice(filename, csv, 'text/csv');
      if (result.status === 'canceled') return;

      setDialog({
        title: tr('CSV Tersimpan', 'CSV Saved'),
        message: tr(
          `File "${result.fileName}" berhasil disimpan ke folder ${result.folderName} dan siap dibuka di Excel.`,
          `File "${result.fileName}" was saved to ${result.folderName} and is ready to open in Excel.`,
        ),
        tone: 'success',
        buttons:
          Platform.OS === 'web'
            ? [{ label: tr('Selesai', 'Done'), variant: 'primary' }]
            : [
                {
                  label: tr('Bagikan', 'Share'),
                  variant: 'cancel',
                  onPress: () =>
                    void shareExportedFile(
                      filename,
                      csv,
                      'text/csv',
                      tr('Bagikan Laporan Transaksi (CSV)', 'Share Transaction Report (CSV)'),
                    ),
                },
                { label: tr('Selesai', 'Done'), variant: 'primary' },
              ],
      });
    } catch {
      setDialog({
        title: tr('Gagal Menyimpan CSV', 'CSV Export Failed'),
        message: tr(
          'Terjadi kesalahan saat menyimpan file CSV ke perangkat.',
          'An error occurred while saving the CSV file to your device.',
        ),
        tone: 'danger',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportJson = async () => {
    if (busyAction) return;
    setBusyAction('import');
    try {
      onBeforeExternalPicker?.();
      const picked = await pickBackupJsonFile();
      if (picked.canceled) return;

      const parsed = parseAndValidateBackup(picked.content);
      if (!parsed.ok) {
        setDialog({
          title: tr('Backup Tidak Valid', 'Invalid Backup'),
          message: parsed.error,
          tone: 'warning',
        });
        return;
      }

      const { wallets, categories, transactions, recurringTemplates } = parsed.payload.data;
      setDialog({
        title: tr('Pulihkan Data Backup?', 'Restore Backup Data?'),
        message: tr(
          `File "${picked.name}" berisi ${wallets.length} dompet, ${categories.length} kategori, ${transactions.length} transaksi, dan ${recurringTemplates.length} template rutin.\n\nSeluruh data di perangkat ini akan diganti dengan isi backup tersebut.`,
          `File "${picked.name}" contains ${wallets.length} wallets, ${categories.length} categories, ${transactions.length} transactions, and ${recurringTemplates.length} recurring templates.\n\nAll current data on this device will be replaced with this backup.`,
        ),
        tone: 'warning',
        icon: 'cloud-upload-outline',
        buttons: [
          { label: tr('Batal', 'Cancel'), variant: 'cancel' },
          {
            label: tr('Pulihkan', 'Restore'),
            variant: 'primary',
            onPress: () => {
              onApplyBackup(parsed.payload);
              setDialog({
                title: tr('Berhasil Dipulihkan', 'Backup Restored'),
                message: tr(
                  'Seluruh data dan pengaturan berhasil dipulihkan ke perangkat ini.',
                  'All data and preferences have been restored to this device.',
                ),
                tone: 'success',
              });
            },
          },
        ],
      });
    } catch {
      setDialog({
        title: tr('Gagal Membaca File', 'Failed to Read File'),
        message: tr(
          'Pastikan file yang dipilih adalah file backup .json yang valid.',
          'Please make sure the selected file is a valid .json backup file.',
        ),
        tone: 'danger',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const currentPeriodKey = getCurrentPeriodKey(monthStartDay);
  const currentPeriodLabel = formatPeriodLabel(currentPeriodKey, monthStartDay);
  const { startDate, endDate } = getPeriodRange(currentPeriodKey, monthStartDay);
  const dayBadgeLabel =
    monthStartDay === 31
      ? tr('Akhir Bulan (31)', 'End of Month (31)')
      : tr(`Tanggal ${monthStartDay}`, `Day ${monthStartDay}`);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      onRequestClose={() => {
        if (dialog) {
          setDialog(null);
        } else {
          onClose();
        }
      }}
      title={tr('Pengaturan', 'Settings')}
      subtitle={tr('Siklus bulan, tampilan, keamanan, dan data', 'Billing cycle, display, security, and data')}
      icon="settings-outline"
      closeAccessibilityLabel={tr('Tutup pengaturan', 'Close settings')}
      maxHeight="88%"
      overlays={
        <>
          {dialog ? <AppDialogOverlay dialog={dialog} onClose={() => setDialog(null)} /> : null}
          <CurrencyPickerModal
            visible={currencyPickerVisible}
            selectedCode={currencyCode}
            onSelect={setCurrency}
            onClose={() => setCurrencyPickerVisible(false)}
          />
          <PinSetupModal
            visible={Boolean(pinModalMode)}
            mode={pinModalMode ?? 'create'}
            onComplete={(pin) => void handlePinCompleted(pin)}
            onClose={() => setPinModalMode(null)}
          />
        </>
      }
    >
      <BottomSheetScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
            <Text style={styles.sectionTitle}>{tr('Siklus Awal Bulan', 'Monthly Billing Cycle')}</Text>
            <Pressable
              style={styles.cycleSummaryRow}
              onPress={() => setCycleExpanded((prev) => !prev)}
              accessibilityLabel={tr('Ubah tanggal awal bulan', 'Change billing start date')}
            >
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <View style={styles.cycleTitleRow}>
                    <Text style={styles.toggleTitle}>{tr('Mulai Periode', 'Period Start')}</Text>
                    <View style={styles.dayBadge}>
                      <Text style={styles.dayBadgeText}>{dayBadgeLabel}</Text>
                    </View>
                  </View>
                  <Text style={styles.toggleSubtitle}>
                    {monthStartDay === 1
                      ? `${currentPeriodLabel} (${startDate} ${tr('s/d', 'to')} ${endDate})`
                      : `${tr('Periode aktif', 'Active period')}: ${currentPeriodLabel}`}
                  </Text>
                </View>
              </View>
              <Ionicons
                name={cycleExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colors.textMuted}
              />
            </Pressable>

            {cycleExpanded ? (
              <View style={styles.cyclePanel}>
                <View style={styles.dayGrid}>
                  {DAYS_OF_MONTH.map((day) => {
                    const selected = day === monthStartDay;
                    return (
                      <Pressable
                        key={day}
                        style={[styles.dayCell, selected && styles.dayCellSelected]}
                        onPress={() => onChangeMonthStartDay(day)}
                        accessibilityLabel={tr(
                          `Pilih tanggal ${day} sebagai awal bulan`,
                          `Select day ${day} as billing start date`,
                        )}
                      >
                        <Text
                          style={[styles.dayCellText, selected && styles.dayCellTextSelected]}
                        >
                          {day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.helperNote}>
                  {tr(
                    'Untuk tanggal 29–31, bulan yang lebih pendek otomatis menyesuaikan ke hari terakhir bulan tersebut.',
                    'For days 29–31, shorter months automatically clamp to the last day of the month.',
                  )}
                </Text>
              </View>
            ) : null}

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>{tr('Tampilan & Privasi', 'Display & Privacy')}</Text>
            <Text style={styles.fieldLabel}>{tr('Bahasa / Language', 'Language')}</Text>
            <View style={styles.themeRow}>
              {LANGUAGE_OPTIONS.map((opt) => {
                const selected = language === opt.code;
                return (
                  <Pressable
                    key={opt.code}
                    style={[styles.themeChip, selected && styles.themeChipSelected]}
                    onPress={() => setLanguage(opt.code)}
                    accessibilityLabel={tr(
                      `Pilih bahasa ${opt.name}`,
                      `Select ${opt.name} language`,
                    )}
                  >
                    <Ionicons
                      name="language-outline"
                      size={16}
                      color={selected ? colors.primary : colors.textMuted}
                    />
                    <Text style={[styles.themeText, selected && styles.themeTextSelected]}>
                      {opt.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>{tr('Tema Aplikasi', 'App Theme')}</Text>
            <View style={styles.themeRow}>
              {THEME_OPTIONS.map((opt) => {
                const selected = activeTheme === opt.key;
                const themeLabel =
                  opt.key === 'light'
                    ? tr('Terang', 'Light')
                    : opt.key === 'dark'
                      ? tr('Gelap', 'Dark')
                      : 'OLED';
                return (
                  <Pressable
                    key={opt.key}
                    style={[styles.themeChip, selected && styles.themeChipSelected]}
                    onPress={() => setTheme(opt.key)}
                  >
                    <Ionicons
                      name={opt.icon}
                      size={16}
                      color={selected ? colors.primary : colors.textMuted}
                    />
                    <Text style={[styles.themeText, selected && styles.themeTextSelected]}>
                      {themeLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>{tr('Warna Aksen', 'Accent Color')}</Text>
            <View style={styles.accentGrid}>
              {ACCENT_PALETTES.map((palette) => {
                const selected = accentId === palette.id;
                const swatchColor = palette[activeTheme].primary;
                return (
                  <Pressable
                    key={palette.id}
                    style={[
                      styles.accentDot,
                      { backgroundColor: swatchColor },
                      selected && styles.accentDotSelected,
                    ]}
                    onPress={() => setAccent(palette.id)}
                    accessibilityLabel={tr(
                      `Pilih warna aksen ${palette.label}`,
                      `Select accent color ${palette.label}`,
                    )}
                  >
                    {selected ? <Ionicons name="checkmark" size={16} color="#FFFFFF" /> : null}
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>{tr('Mata Uang', 'Currency')}</Text>
            <Pressable
              style={styles.currencySummaryRow}
              onPress={() => setCurrencyPickerVisible(true)}
              accessibilityLabel={tr('Pilih mata uang aplikasi', 'Select app currency')}
            >
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Text style={styles.currencyRowFlag}>{currency.flag}</Text>
                </View>
                <View style={styles.toggleInfo}>
                  <View style={styles.cycleTitleRow}>
                    <Text style={styles.toggleTitle}>
                      {language === 'id' ? currency.nameId : currency.name}
                    </Text>
                    <View style={styles.dayBadge}>
                      <Text style={styles.dayBadgeText}>
                        {currency.displayCode} ({currency.symbol})
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.toggleSubtitle}>
                    {tr('Contoh tampilan', 'Display preview')}: {formatCurrency(150000, currency)}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>

            <Pressable style={styles.toggleRow} onPress={onToggleHideBalances}>
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons
                    name={hideBalances ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>{tr('Sembunyikan Saldo', 'Hide Balances')}</Text>
                  <Text style={styles.toggleSubtitle}>
                    {tr(
                      'Samarkan total saldo dan rincian nominal di Ringkasan & Dompet',
                      'Mask total balances and amounts on Summary & Wallets',
                    )}
                  </Text>
                </View>
              </View>
              <View style={[styles.switchTrack, hideBalances && styles.switchTrackActive]}>
                <View style={[styles.switchThumb, hideBalances && styles.switchThumbActive]} />
              </View>
            </Pressable>

            <Pressable style={styles.toggleRow} onPress={onToggleSwipeActions}>
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="swap-horizontal-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>
                    {tr('Geser Transaksi (Edit & Hapus)', 'Swipe Transactions (Edit & Delete)')}
                  </Text>
                  <Text style={styles.toggleSubtitle}>
                    {tr(
                      'Geser kartu transaksi ke kiri untuk edit atau hapus cepat',
                      'Swipe a transaction card left to quickly edit or delete it',
                    )}
                  </Text>
                </View>
              </View>
              <View style={[styles.switchTrack, swipeActionsEnabled && styles.switchTrackActive]}>
                <View
                  style={[styles.switchThumb, swipeActionsEnabled && styles.switchThumbActive]}
                />
              </View>
            </Pressable>

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>{tr('Keamanan Aplikasi', 'App Security')}</Text>
            <Pressable
              style={styles.toggleRow}
              onPress={() => setPinModalMode(appLockSettings.enabled ? 'disable' : 'create')}
            >
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>
                    {tr('Kunci Aplikasi (PIN 6 Digit)', 'App Lock (6-Digit PIN)')}
                  </Text>
                  <Text style={styles.toggleSubtitle}>
                    {tr(
                      'Minta PIN setiap kali membuka aplikasi dari awal atau latar belakang',
                      'Require PIN whenever opening the app or returning from background',
                    )}
                  </Text>
                </View>
              </View>
              <View style={[styles.switchTrack, appLockSettings.enabled && styles.switchTrackActive]}>
                <View
                  style={[styles.switchThumb, appLockSettings.enabled && styles.switchThumbActive]}
                />
              </View>
            </Pressable>

            {appLockSettings.enabled ? (
              <>
                <Pressable style={styles.toggleRow} onPress={() => setPinModalMode('change')}>
                  <View style={styles.toggleLeft}>
                    <View style={styles.toggleIconBox}>
                      <Ionicons name="key-outline" size={18} color={colors.primary} />
                    </View>
                    <View style={styles.toggleInfo}>
                      <Text style={styles.toggleTitle}>{tr('Ubah PIN Keamanan', 'Change Security PIN')}</Text>
                      <Text style={styles.toggleSubtitle}>
                        {tr('Ganti 6 digit PIN kunci aplikasi', 'Update your 6-digit app lock PIN')}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </Pressable>

                <Pressable style={styles.toggleRow} onPress={() => void handleToggleBiometric()}>
                  <View style={styles.toggleLeft}>
                    <View style={styles.toggleIconBox}>
                      <Ionicons name={biometricSupport.icon} size={18} color={colors.primary} />
                    </View>
                    <View style={styles.toggleInfo}>
                      <Text style={styles.toggleTitle}>
                        {tr(`Buka dengan ${biometricSupport.label}`, `Unlock with ${biometricSupport.label}`)}
                      </Text>
                      <Text style={styles.toggleSubtitle}>
                        {biometricSupport.available
                          ? tr(
                              'Gunakan verifikasi biometrik perangkat selain PIN',
                              'Use device biometric verification in addition to PIN',
                            )
                          : tr(
                              'Biometrik belum terdaftar di perangkat ini',
                              'No biometrics enrolled on this device',
                            )}
                      </Text>
                    </View>
                  </View>
                  <View
                    style={[
                      styles.switchTrack,
                      appLockSettings.biometricEnabled &&
                        biometricSupport.available &&
                        styles.switchTrackActive,
                    ]}
                  >
                    <View
                      style={[
                        styles.switchThumb,
                        appLockSettings.biometricEnabled &&
                          biometricSupport.available &&
                          styles.switchThumbActive,
                      ]}
                    />
                  </View>
                </Pressable>
              </>
            ) : null}

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>{tr('Kelola & Otomatisasi', 'Manage & Automation')}</Text>
            <Pressable style={styles.toggleRow} onPress={onOpenWallets}>
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="wallet-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>{tr('Kelola Dompet', 'Manage Wallets')}</Text>
                  <Text style={styles.toggleSubtitle}>
                    {tr(
                      `${financeState.wallets.length} dompet aktif • atur urutan & saldo awal`,
                      `${financeState.wallets.length} active wallets • reorder & set initial balances`,
                    )}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>

            <Pressable style={styles.toggleRow} onPress={onOpenCategories}>
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="pricetags-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>{tr('Kelola Kategori', 'Manage Categories')}</Text>
                  <Text style={styles.toggleSubtitle}>
                    {tr(
                      `${financeState.categories.length} kategori pemasukan & pengeluaran`,
                      `${financeState.categories.length} income & expense categories`,
                    )}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>

            <Pressable style={styles.toggleRow} onPress={onOpenBudgets}>
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="speedometer-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>{tr('Anggaran Bulanan', 'Monthly Budgets')}</Text>
                  <Text style={styles.toggleSubtitle}>
                    {configuredBudgetCount > 0
                      ? tr(
                          `${configuredBudgetCount} kategori pengeluaran memiliki batas bulanan`,
                          `${configuredBudgetCount} expense categories have monthly limits`,
                        )
                      : tr(
                          'Pasang batas pengeluaran bulanan per kategori',
                          'Set monthly spending limits per category',
                        )}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>

            <Pressable style={styles.toggleRow} onPress={onOpenRecurring}>
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="repeat-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>
                    {tr('Template Rutin (Gaji & Tagihan)', 'Recurring Templates (Salary & Bills)')}
                  </Text>
                  <Text style={styles.toggleSubtitle}>
                    {activeRecurringCount > 0
                      ? tr(
                          `${activeRecurringCount} template aktif tercatat otomatis tiap bulan`,
                          `${activeRecurringCount} active templates auto-recorded monthly`,
                        )
                      : tr(
                          'Catat gaji atau tagihan rutin otomatis di tanggal tertentu',
                          'Auto-record recurring salary or bills on a chosen date',
                        )}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>{tr('Notifikasi & Shortcut', 'Notifications & Shortcut')}</Text>
            <Pressable
              style={styles.toggleRow}
              onPress={() =>
                void handleNotificationChange({
                  ...notificationSettings,
                  dailyReminderEnabled: !notificationSettings.dailyReminderEnabled,
                })
              }
            >
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="notifications-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <View style={styles.cycleTitleRow}>
                    <Text style={styles.toggleTitle}>
                      {tr('Pengingat Catat Harian', 'Daily Recording Reminder')}
                    </Text>
                    {notificationSettings.dailyReminderEnabled ? (
                      <View style={styles.dayBadge}>
                        <Text style={styles.dayBadgeText}>
                          {formatTimeLabel(
                            notificationSettings.dailyReminderHour,
                            notificationSettings.dailyReminderMinute,
                          )}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.toggleSubtitle}>
                    {tr(
                      'Kirim pengingat harian otomatis agar catatan keuangan tidak terlewat',
                      'Send daily automatic reminders so you never miss logging transactions',
                    )}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  styles.switchTrack,
                  notificationSettings.dailyReminderEnabled && styles.switchTrackActive,
                ]}
              >
                <View
                  style={[
                    styles.switchThumb,
                    notificationSettings.dailyReminderEnabled && styles.switchThumbActive,
                  ]}
                />
              </View>
            </Pressable>

            {notificationSettings.dailyReminderEnabled ? (
              <View style={styles.cyclePanel}>
                <View style={styles.timeStepperRow}>
                  <Text style={styles.timeStepperLabel}>{tr('Jam Pengingat', 'Reminder Time')}</Text>
                  <View style={styles.timeInputGroup}>
                    <TextInput
                      style={styles.timeDigitInput}
                      keyboardType="number-pad"
                      maxLength={2}
                      selectTextOnFocus
                      placeholder="21"
                      placeholderTextColor={colors.textMuted}
                      value={draftHour}
                      onChangeText={(text) => {
                        const digits = text.replace(/[^0-9]/g, '').slice(0, 2);
                        setDraftHour(digits);
                        if (digits.length === 2) {
                          minuteInputRef.current?.focus();
                        }
                      }}
                      returnKeyType="next"
                      blurOnSubmit={false}
                      onSubmitEditing={() => minuteInputRef.current?.focus()}
                      accessibilityLabel={tr('Jam pengingat (00 sampai 23)', 'Reminder hour (00 to 23)')}
                    />
                    <Text style={styles.timeColon}>:</Text>
                    <TextInput
                      ref={minuteInputRef}
                      style={styles.timeDigitInput}
                      keyboardType="number-pad"
                      maxLength={2}
                      selectTextOnFocus
                      placeholder="00"
                      placeholderTextColor={colors.textMuted}
                      value={draftMinute}
                      onChangeText={(text) => {
                        const digits = text.replace(/[^0-9]/g, '').slice(0, 2);
                        setDraftMinute(digits);
                      }}
                      returnKeyType="done"
                      onSubmitEditing={() => void handleSaveReminderTime()}
                      accessibilityLabel={tr('Menit pengingat (00 sampai 59)', 'Reminder minute (00 to 59)')}
                    />
                    <Pressable
                      style={[
                        styles.shortcutSaveBtn,
                        !isReminderTimeDirty && styles.shortcutSaveBtnDisabled,
                      ]}
                      disabled={!isReminderTimeDirty}
                      onPress={() => void handleSaveReminderTime()}
                    >
                      <Text
                        style={[
                          styles.shortcutSaveText,
                          !isReminderTimeDirty && styles.shortcutSaveTextDisabled,
                        ]}
                      >
                        {isReminderTimeDirty ? tr('Terapkan', 'Apply') : tr('Aktif', 'Active')}
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <Text style={styles.helperNote}>
                  {tr('Format 24 jam (00–23 : 00–59) • Default 21:00', '24-hour format (00–23 : 00–59) • Default 21:00')}
                </Text>
              </View>
            ) : null}

            <Pressable
              style={styles.toggleRow}
              onPress={() =>
                void handleNotificationChange({
                  ...notificationSettings,
                  quickShortcutEnabled: !notificationSettings.quickShortcutEnabled,
                })
              }
            >
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="flash-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>
                    {tr('Notifikasi Shortcut Selalu Ada', 'Persistent Shortcut Notification')}
                  </Text>
                  <Text style={styles.toggleSubtitle}>
                    {tr(
                      'Tampilkan ringkasan pilihan Anda & tombol + Tambah di panel notifikasi',
                      'Show your custom summary & + Add button in the notification shade',
                    )}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  styles.switchTrack,
                  notificationSettings.quickShortcutEnabled && styles.switchTrackActive,
                ]}
              >
                <View
                  style={[
                    styles.switchThumb,
                    notificationSettings.quickShortcutEnabled && styles.switchThumbActive,
                  ]}
                />
              </View>
            </Pressable>

            {notificationSettings.quickShortcutEnabled ? (
              <View style={styles.cyclePanel}>
                <Text style={[styles.shortcutLabel, styles.shortcutLabelFirst]}>
                  {tr('Pratinjau Notifikasi', 'Notification Preview')}
                </Text>
                <View style={styles.notifPreviewCard}>
                  <Text style={styles.notifPreviewText} numberOfLines={1}>
                    {liveShortcutPreview}
                  </Text>
                  <View style={[styles.notifPreviewBtn, { backgroundColor: colors.primary }]}>
                    <Text style={styles.notifPreviewBtnText}>{tr('+ Tambah', '+ Add')}</Text>
                  </View>
                </View>

                <Pressable
                  style={styles.shortcutEditToggleRow}
                  onPress={() => setShortcutEditorExpanded((prev) => !prev)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: shortcutEditorExpanded }}
                  accessibilityLabel={tr('Edit teks notifikasi kustom', 'Edit custom notification text')}
                >
                  <View style={styles.shortcutEditToggleLeft}>
                    <Ionicons name="create-outline" size={15} color={colors.primary} />
                    <Text style={styles.shortcutEditToggleText}>
                      {tr('Edit Notifikasi Kustom', 'Customize Notification Text')}
                    </Text>
                  </View>
                  <Ionicons
                    name={shortcutEditorExpanded ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={colors.textMuted}
                  />
                </Pressable>

                {shortcutEditorExpanded ? (
                  <>
                    <Text style={styles.shortcutLabel}>
                      {tr('Teks Notifikasi Kustom', 'Custom Notification Text')}
                    </Text>
                    <View style={styles.shortcutInputBox}>
                      <TextInput
                        style={styles.shortcutInput}
                        value={draftTemplate}
                        onChangeText={setDraftTemplate}
                        onSelectionChange={(e) => setTemplateSelection(e.nativeEvent.selection)}
                        placeholder={tr('Contoh: Catat Keuanganmu di sini', 'Example: Track your finances here')}
                        placeholderTextColor={colors.textMuted}
                        returnKeyType="done"
                        onSubmitEditing={() => void handleSaveShortcutTemplate(draftTemplate)}
                      />
                      {draftTemplate.length > 0 ? (
                        <Pressable
                          onPress={() => {
                            setDraftTemplate('');
                            setTemplateSelection(null);
                          }}
                          hitSlop={8}
                          accessibilityLabel={tr('Kosongkan teks notifikasi', 'Clear notification text')}
                        >
                          <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                        </Pressable>
                      ) : null}
                    </View>

                    <View style={styles.shortcutActionsRow}>
                      <Pressable
                        style={styles.shortcutResetBtn}
                        onPress={() => void handleSaveShortcutTemplate(defaultShortcutTemplate)}
                      >
                        <Text style={styles.shortcutResetText}>{tr('Reset Default', 'Reset Default')}</Text>
                      </Pressable>
                      <Pressable
                        style={[
                          styles.shortcutSaveBtn,
                          !isTemplateDirty && styles.shortcutSaveBtnDisabled,
                        ]}
                        disabled={!isTemplateDirty}
                        onPress={() => void handleSaveShortcutTemplate(draftTemplate)}
                      >
                        <Text
                          style={[
                            styles.shortcutSaveText,
                            !isTemplateDirty && styles.shortcutSaveTextDisabled,
                          ]}
                        >
                          {isTemplateDirty ? tr('Terapkan Teks', 'Apply Text') : tr('Tersimpan', 'Saved')}
                        </Text>
                      </Pressable>
                    </View>

                    <Text style={styles.shortcutLabel}>{tr('Sisipkan Fungsi Otomatis', 'Insert Dynamic Variables')}</Text>
                    <View style={styles.presetRow}>
                      {shortcutVariables.map((item) => {
                        const isInserted = hasShortcutTemplateVariable(draftTemplate, item.key);
                        return (
                          <Pressable
                            key={item.key}
                            style={[styles.presetChip, isInserted && styles.presetChipDisabled]}
                            disabled={isInserted}
                            onPress={() => handleInsertVariable(item.key)}
                            accessibilityState={{ disabled: isInserted }}
                          >
                            <Text style={styles.presetText}>
                              {isInserted ? `✓ ${item.label}` : `+ ${item.label}`}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <Text style={styles.shortcutLabel}>{tr('Contoh Cepat', 'Quick Presets')}</Text>
                    <View style={styles.presetRow}>
                      {shortcutPresets.map((preset) => {
                        const selected =
                          notificationSettings.shortcutTemplate === preset.template &&
                          !isTemplateDirty;
                        return (
                          <Pressable
                            key={preset.label}
                            style={[styles.presetChip, selected && styles.presetChipSelected]}
                            onPress={() => void handleSaveShortcutTemplate(preset.template)}
                          >
                            <Text style={[styles.presetText, selected && styles.presetTextSelected]}>
                              {preset.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <Text style={styles.helperNote}>
                      {tr(
                        `Variabel nominal menampilkan angka saja (misal ${formatNominal(50000)}) tanpa simbol mata uang, jadi kamu bebas menulis "${currency.symbol}" atau format sendiri. Warna tombol otomatis mengikuti Warna Aksen aplikasi.`,
                        `Amount variables output numbers only (e.g. ${formatNominal(50000)}) without a currency symbol, so you can freely type "${currency.symbol}" or your own text. Button color automatically follows your Accent Color.`,
                      )}
                    </Text>
                  </>
                ) : null}
              </View>
            ) : null}

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>{tr('Backup & Migrasi Data', 'Backup & Data Migration')}</Text>
            <View style={styles.backupGroup}>
              <Pressable
                style={[styles.toggleRow, busyAction === 'json' && styles.rowBusy]}
                onPress={handleExportJson}
                disabled={Boolean(busyAction)}
              >
                <View style={styles.toggleLeft}>
                  <View style={styles.toggleIconBox}>
                    <Ionicons name="download-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={styles.toggleInfo}>
                    <Text style={styles.toggleTitle}>{tr('Ekspor Backup (.json)', 'Export Backup (.json)')}</Text>
                    <Text style={styles.toggleSubtitle}>
                      {tr(
                        'Simpan semua dompet, kategori, transaksi & jadwal untuk pindah HP',
                        'Save all wallets, categories, transactions & recurring rules to transfer devices',
                      )}
                    </Text>
                  </View>
                </View>
                <Ionicons name="folder-outline" size={18} color={colors.textMuted} />
              </Pressable>

              <Pressable
                style={[styles.toggleRow, busyAction === 'import' && styles.rowBusy]}
                onPress={handleImportJson}
                disabled={Boolean(busyAction)}
              >
                <View style={styles.toggleLeft}>
                  <View style={styles.toggleIconBox}>
                    <Ionicons name="cloud-upload-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={styles.toggleInfo}>
                    <Text style={styles.toggleTitle}>{tr('Impor / Pulihkan Backup (.json)', 'Import / Restore Backup (.json)')}</Text>
                    <Text style={styles.toggleSubtitle}>
                      {tr(
                        'Pulihkan data dari file backup perangkat sebelumnya',
                        'Restore data from a previous device backup file',
                      )}
                    </Text>
                  </View>
                </View>
                <Ionicons name="folder-open-outline" size={18} color={colors.textMuted} />
              </Pressable>

              <Pressable
                style={[styles.toggleRow, busyAction === 'csv' && styles.rowBusy]}
                onPress={handleExportCsv}
                disabled={Boolean(busyAction)}
              >
                <View style={styles.toggleLeft}>
                  <View style={styles.toggleIconBox}>
                    <Ionicons name="document-text-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={styles.toggleInfo}>
                    <Text style={styles.toggleTitle}>{tr('Ekspor Excel / CSV (.csv)', 'Export Excel / CSV (.csv)')}</Text>
                    <Text style={styles.toggleSubtitle}>
                      {tr(
                        'Unduh tabel riwayat transaksi untuk dibuka di Excel / Sheets',
                        'Download transaction history table for Excel / Sheets',
                      )}
                    </Text>
                  </View>
                </View>
                <Ionicons name="folder-outline" size={18} color={colors.textMuted} />
              </Pressable>

              <Pressable
                style={[styles.toggleRow, styles.dangerRow]}
                onPress={handleConfirmResetData}
                disabled={Boolean(busyAction)}
              >
                <View style={styles.toggleLeft}>
                  <View style={[styles.toggleIconBox, styles.dangerIconBox]}>
                    <Ionicons name="trash-outline" size={18} color={colors.expense} />
                  </View>
                  <View style={styles.toggleInfo}>
                    <Text style={[styles.toggleTitle, styles.dangerTitle]}>
                      {tr('Reset / Hapus Semua Data', 'Reset / Delete All Data')}
                    </Text>
                    <Text style={styles.toggleSubtitle}>
                      {tr(
                        'Kembalikan dompet, kategori & transaksi ke kondisi awal (nol)',
                        'Restore wallets, categories & transactions back to initial defaults',
                      )}
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.expense} />
              </Pressable>
            </View>

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>{tr('Tentang & Privasi', 'About & Privacy')}</Text>
            <View style={styles.aboutCard}>
              <View style={styles.aboutHeader}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <View style={styles.cycleTitleRow}>
                    <Text style={styles.toggleTitle}>Money Manager</Text>
                    <View style={styles.dayBadge}>
                      <Text style={styles.dayBadgeText}>v{appConfig.expo.version}</Text>
                    </View>
                  </View>
                  <Text style={styles.toggleSubtitle}>
                    {tr(
                      '100% Offline & Lokal • Semua catatan hanya tersimpan di perangkat Anda',
                      '100% Offline & Local • All records stay strictly on your device',
                    )}
                  </Text>
                </View>
              </View>

              <Pressable style={styles.privacyLinkRow} onPress={handleOpenPrivacyPolicy}>
                <Ionicons name="document-lock-outline" size={16} color={colors.primary} />
                <Text style={styles.privacyLinkText}>
                  {tr('Kebijakan Privasi & Penyimpanan Data', 'Privacy Policy & Data Storage')}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.primary} />
              </Pressable>
            </View>
          </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    body: {
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 12,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    cycleSummaryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      marginTop: 10,
      gap: 12,
    },
    currencySummaryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      gap: 12,
    },
    currencyRowFlag: {
      fontSize: 18,
    },
    cycleTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },
    dayBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    dayBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primary,
    },
    cyclePanel: {
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      marginTop: 8,
    },
    presetRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    presetChip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    presetChipSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    presetChipDisabled: {
      opacity: 0.5,
      backgroundColor: colors.surface,
    },
    presetText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    presetTextSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    dayGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 12,
    },
    dayCell: {
      width: 38,
      height: 36,
      borderRadius: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayCellSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    dayCellText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    dayCellTextSelected: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
    helperNote: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 8,
      lineHeight: 16,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: 18,
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
      marginTop: 10,
      marginBottom: 8,
    },
    themeRow: {
      flexDirection: 'row',
      gap: 8,
    },
    themeChip: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    themeChipSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    themeText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textMuted,
    },
    themeTextSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    accentGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    accentDot: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accentDotSelected: {
      borderWidth: 2,
      borderColor: colors.text,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      marginTop: 14,
      gap: 12,
    },
    toggleLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    toggleIconBox: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    toggleInfo: {
      flex: 1,
    },
    toggleTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    toggleSubtitle: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    switchTrack: {
      width: 44,
      height: 26,
      borderRadius: 13,
      backgroundColor: colors.border,
      padding: 3,
      justifyContent: 'center',
    },
    switchTrackActive: {
      backgroundColor: colors.primary,
    },
    switchThumb: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: '#FFFFFF',
    },
    switchThumbActive: {
      alignSelf: 'flex-end',
    },
    backupGroup: {
      gap: 2,
    },
    dangerRow: {
      borderColor: colors.expenseBg,
    },
    dangerIconBox: {
      backgroundColor: colors.expenseBg,
    },
    dangerTitle: {
      color: colors.expense,
    },
    aboutCard: {
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      marginTop: 10,
      gap: 10,
    },
    aboutHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    privacyLinkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    privacyLinkText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
    rowBusy: {
      opacity: 0.6,
    },
    timeStepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    timeStepperLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    timeInputGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    timeDigitInput: {
      width: 44,
      height: 36,
      borderRadius: 9,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      textAlign: 'center',
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
      paddingVertical: 0,
    },
    timeColon: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    shortcutLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textMuted,
      marginTop: 10,
      marginBottom: 6,
    },
    shortcutLabelFirst: {
      marginTop: 0,
    },
    shortcutEditToggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 10,
      paddingHorizontal: 11,
      paddingVertical: 9,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    shortcutEditToggleLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    shortcutEditToggleText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    notifPreviewCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    notifPreviewText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    notifPreviewBtn: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
    },
    notifPreviewBtnText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    shortcutInputBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      minHeight: 42,
    },
    shortcutInput: {
      flex: 1,
      fontSize: 13,
      color: colors.text,
      paddingVertical: 8,
    },
    shortcutActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 8,
      marginTop: 8,
    },
    shortcutResetBtn: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 9,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    shortcutResetText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    shortcutSaveBtn: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 9,
      backgroundColor: colors.primary,
    },
    shortcutSaveBtnDisabled: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    shortcutSaveText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    shortcutSaveTextDisabled: {
      color: colors.textMuted,
    },
  });
