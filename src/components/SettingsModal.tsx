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
import { ACCENT_PALETTES, ThemeColors } from '../constants/theme';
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
  hasShortcutTemplateVariable,
  insertShortcutTemplateVariable,
  NotificationSettings,
  SHORTCUT_TEMPLATE_PRESETS,
  SHORTCUT_TEMPLATE_VARIABLES,
  ShortcutNotificationInfo,
} from '../services/notifications';
import { FinanceState } from '../types/finance';
import {
  formatPeriodLabel,
  getCurrentPeriodKey,
  getPeriodRange,
  getTodayIsoDate,
} from '../utils/format';
import { AppDialogOverlay, DialogConfig } from './AppDialog';
import { BottomSheetModal, BottomSheetScrollView } from './BottomSheetModal';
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
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [cycleExpanded, setCycleExpanded] = useState(false);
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

  const trimmedDraftTemplate = draftTemplate.trim() || DEFAULT_SHORTCUT_TEMPLATE;
  const isTemplateDirty = trimmedDraftTemplate !== notificationSettings.shortcutTemplate;
  const liveShortcutPreview = useMemo(
    () => formatShortcutTitle(draftTemplate, shortcutPreviewInfo),
    [draftTemplate, shortcutPreviewInfo],
  );

  const handleSaveShortcutTemplate = async (nextTemplate: string) => {
    const resolved = nextTemplate.trim() || DEFAULT_SHORTCUT_TEMPLATE;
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
        title: 'Kunci Aplikasi Aktif',
        message: 'PIN 6 digit berhasil dibuat dan akan diminta saat aplikasi dibuka kembali.',
        tone: 'success',
      });
      return;
    }

    if (mode === 'change' && newPin) {
      await onUpdateAppLockSettings(appLockSettings, newPin, false);
      setDialog({
        title: 'PIN Diperbarui',
        message: 'PIN keamanan baru Anda telah disimpan.',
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
        title: 'Kunci Aplikasi Dinonaktifkan',
        message: 'Aplikasi kini dapat dibuka tanpa PIN.',
        tone: 'default',
      });
    }
  };

  const handleToggleBiometric = async () => {
    if (!appLockSettings.enabled) return;
    if (!biometricSupport.available) {
      setDialog({
        title: 'Biometrik Belum Tersedia',
        message:
          'Pastikan perangkat mendukung sidik jari atau pengenalan wajah dan sudah didaftarkan di pengaturan HP.',
        tone: 'warning',
      });
      return;
    }

    if (!appLockSettings.biometricEnabled) {
      const ok = await authenticateWithBiometric(
        `Konfirmasi ${biometricSupport.label} untuk membuka aplikasi`,
      );
      if (!ok) {
        setDialog({
          title: 'Verifikasi Dibatalkan',
          message: `${biometricSupport.label} belum diaktifkan.`,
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
      title: 'Reset Semua Data? (1/2)',
      message:
        `Seluruh transaksi (${financeState.transactions.length}), dompet (${financeState.wallets.length}), kategori kustom, anggaran, template rutin, dan siklus bulan akan dihapus/dikembalikan ke bawaan awal (tema, kunci PIN & notifikasi tetap dipertahankan).\n\n` +
        'Disarankan ekspor backup (.json) terlebih dahulu sebelum melanjutkan.',
      tone: 'warning',
      icon: 'alert-circle-outline',
      buttons: [
        { label: 'Batal', variant: 'cancel' },
        {
          label: 'Lanjutkan',
          variant: 'danger',
          onPress: () => {
            setDialog({
              title: 'Konfirmasi Terakhir (2/2)',
              message:
                'Tindakan ini TIDAK DAPAT DIBATALKAN. Semua catatan keuangan Anda di perangkat ini akan hilang permanen.\n\nYakin ingin menghapus seluruh data sekarang?',
              tone: 'danger',
              icon: 'trash-outline',
              buttons: [
                { label: 'Batal', variant: 'cancel' },
                {
                  label: 'Ya, Hapus Permanen',
                  variant: 'danger',
                  onPress: () => {
                    onResetAllData();
                    setDialog({
                      title: 'Data Berhasil Direset',
                      message:
                        'Semua catatan keuangan, dompet, kategori, anggaran, dan template rutin telah dikembalikan ke kondisi awal.',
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
      title: 'Kebijakan Privasi & Data Lokal',
      message:
        'Money Manager dirancang 100% offline-first untuk menjaga privasi finansial Anda:\n\n' +
        '• Seluruh transaksi, dompet, kategori, anggaran, dan template rutin disimpan hanya di memori lokal perangkat.\n' +
        '• Tidak ada pengiriman data ke server luar, tanpa akun cloud, dan tanpa pelacakan analitik.\n' +
        '• PIN keamanan disimpan di penyimpanan terenkripsi perangkat (SecureStore).\n' +
        '• File backup .json/.csv hanya dibuat saat Anda mengekspornya sendiri.\n' +
        '• Anda dapat menghapus seluruh data kapan saja lewat menu Reset Data.',
      tone: 'default',
      icon: 'shield-checkmark-outline',
    });
  };

  const handleNotificationChange = async (next: NotificationSettings) => {
    if (Platform.OS === 'web') {
      setDialog({
        title: 'Khusus Android & iOS',
        message: 'Pengingat harian dan notifikasi shortcut hanya tersedia di perangkat seluler.',
        tone: 'default',
      });
      return;
    }

    try {
      const ok = await onUpdateNotificationSettings(next);
      if (!ok) {
        setDialog({
          title: 'Izin Notifikasi Ditolak',
          message:
            'Aktifkan izin notifikasi untuk aplikasi ini di pengaturan perangkat agar pengingat dan shortcut dapat muncul.',
          tone: 'warning',
        });
      }
    } catch {
      setDialog({
        title: 'Gagal Mengatur Notifikasi',
        message:
          'Terjadi kendala saat menyiapkan notifikasi di perangkat ini. Pastikan izin notifikasi aktif.',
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
        title: 'Jam Pengingat Tidak Valid',
        message: 'Masukkan jam antara 00–23 dan menit antara 00–59 (contoh: 21:00).',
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
          title: 'Berbagi Tidak Tersedia',
          message: 'Perangkat ini tidak mendukung dialog berbagi file.',
          tone: 'warning',
        });
      }
    } catch {
      setDialog({
        title: 'Gagal Membagikan',
        message: 'Terjadi kesalahan saat membuka dialog berbagi file.',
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
      });
      const filename = `money-manager-backup-${getTodayIsoDate()}.json`;
      onBeforeExternalPicker?.();
      const result = await saveTextFileToDevice(filename, json, 'application/json');
      if (result.status === 'canceled') return;

      setDialog({
        title: 'Backup Tersimpan',
        message: `File "${result.fileName}" berhasil disimpan ke folder ${result.folderName}.`,
        tone: 'success',
        buttons:
          Platform.OS === 'web'
            ? [{ label: 'Selesai', variant: 'primary' }]
            : [
                {
                  label: 'Bagikan',
                  variant: 'cancel',
                  onPress: () =>
                    void shareExportedFile(
                      filename,
                      json,
                      'application/json',
                      'Bagikan Backup Money Manager',
                    ),
                },
                { label: 'Selesai', variant: 'primary' },
              ],
      });
    } catch {
      setDialog({
        title: 'Gagal Menyimpan Backup',
        message: 'Terjadi kesalahan saat menyimpan file backup JSON ke perangkat.',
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
        title: 'Belum Ada Transaksi',
        message: 'Catat minimal 1 transaksi terlebih dahulu sebelum mengekspor ke CSV/Excel.',
        tone: 'warning',
      });
      return;
    }
    setBusyAction('csv');
    try {
      const csv = buildTransactionsCsv(financeState);
      const filename = `money-manager-transaksi-${getTodayIsoDate()}.csv`;
      onBeforeExternalPicker?.();
      const result = await saveTextFileToDevice(filename, csv, 'text/csv');
      if (result.status === 'canceled') return;

      setDialog({
        title: 'CSV Tersimpan',
        message: `File "${result.fileName}" berhasil disimpan ke folder ${result.folderName} dan siap dibuka di Excel.`,
        tone: 'success',
        buttons:
          Platform.OS === 'web'
            ? [{ label: 'Selesai', variant: 'primary' }]
            : [
                {
                  label: 'Bagikan',
                  variant: 'cancel',
                  onPress: () =>
                    void shareExportedFile(
                      filename,
                      csv,
                      'text/csv',
                      'Bagikan Laporan Transaksi (CSV)',
                    ),
                },
                { label: 'Selesai', variant: 'primary' },
              ],
      });
    } catch {
      setDialog({
        title: 'Gagal Menyimpan CSV',
        message: 'Terjadi kesalahan saat menyimpan file CSV ke perangkat.',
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
          title: 'Backup Tidak Valid',
          message: parsed.error,
          tone: 'warning',
        });
        return;
      }

      const { wallets, categories, transactions, recurringTemplates } = parsed.payload.data;
      setDialog({
        title: 'Pulihkan Data Backup?',
        message: `File "${picked.name}" berisi ${wallets.length} dompet, ${categories.length} kategori, ${transactions.length} transaksi, dan ${recurringTemplates.length} template rutin.\n\nSeluruh data di perangkat ini akan diganti dengan isi backup tersebut.`,
        tone: 'warning',
        icon: 'cloud-upload-outline',
        buttons: [
          { label: 'Batal', variant: 'cancel' },
          {
            label: 'Pulihkan',
            variant: 'primary',
            onPress: () => {
              onApplyBackup(parsed.payload);
              setDialog({
                title: 'Berhasil Dipulihkan',
                message: 'Seluruh data dan pengaturan berhasil dipulihkan ke perangkat ini.',
                tone: 'success',
              });
            },
          },
        ],
      });
    } catch {
      setDialog({
        title: 'Gagal Membaca File',
        message: 'Pastikan file yang dipilih adalah file backup .json yang valid.',
        tone: 'danger',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const currentPeriodKey = getCurrentPeriodKey(monthStartDay);
  const currentPeriodLabel = formatPeriodLabel(currentPeriodKey, monthStartDay);
  const { startDate, endDate } = getPeriodRange(currentPeriodKey, monthStartDay);
  const dayBadgeLabel = monthStartDay === 31 ? 'Akhir Bulan (31)' : `Tanggal ${monthStartDay}`;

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
      title="Pengaturan"
      subtitle="Siklus bulan, tampilan, keamanan, dan data"
      icon="settings-outline"
      closeAccessibilityLabel="Tutup pengaturan"
      maxHeight="88%"
      overlays={
        <>
          {dialog ? <AppDialogOverlay dialog={dialog} onClose={() => setDialog(null)} /> : null}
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
            <Text style={styles.sectionTitle}>Siklus Awal Bulan</Text>
            <Pressable
              style={styles.cycleSummaryRow}
              onPress={() => setCycleExpanded((prev) => !prev)}
              accessibilityLabel="Ubah tanggal awal bulan"
            >
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <View style={styles.cycleTitleRow}>
                    <Text style={styles.toggleTitle}>Mulai Periode</Text>
                    <View style={styles.dayBadge}>
                      <Text style={styles.dayBadgeText}>{dayBadgeLabel}</Text>
                    </View>
                  </View>
                  <Text style={styles.toggleSubtitle}>
                    {monthStartDay === 1
                      ? `${currentPeriodLabel} (${startDate} s/d ${endDate})`
                      : `Periode aktif: ${currentPeriodLabel}`}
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
                        accessibilityLabel={`Pilih tanggal ${day} sebagai awal bulan`}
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
                  Untuk tanggal 29–31, bulan yang lebih pendek otomatis menyesuaikan ke hari
                  terakhir bulan tersebut.
                </Text>
              </View>
            ) : null}

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>Tampilan & Privasi</Text>
            <Text style={styles.fieldLabel}>Tema Aplikasi</Text>
            <View style={styles.themeRow}>
              {THEME_OPTIONS.map((opt) => {
                const selected = activeTheme === opt.key;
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
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Warna Aksen</Text>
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
                    accessibilityLabel={`Pilih warna aksen ${palette.label}`}
                  >
                    {selected ? <Ionicons name="checkmark" size={16} color="#FFFFFF" /> : null}
                  </Pressable>
                );
              })}
            </View>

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
                  <Text style={styles.toggleTitle}>Sembunyikan Saldo</Text>
                  <Text style={styles.toggleSubtitle}>
                    Samarkan total saldo dan rincian nominal di Ringkasan & Dompet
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
                  <Text style={styles.toggleTitle}>Geser Transaksi (Edit &amp; Hapus)</Text>
                  <Text style={styles.toggleSubtitle}>
                    Geser kartu transaksi ke kiri untuk edit atau hapus cepat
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

            <Text style={styles.sectionTitle}>Keamanan Aplikasi</Text>
            <Pressable
              style={styles.toggleRow}
              onPress={() => setPinModalMode(appLockSettings.enabled ? 'disable' : 'create')}
            >
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>Kunci Aplikasi (PIN 6 Digit)</Text>
                  <Text style={styles.toggleSubtitle}>
                    Minta PIN setiap kali membuka aplikasi dari awal atau latar belakang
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
                      <Text style={styles.toggleTitle}>Ubah PIN Keamanan</Text>
                      <Text style={styles.toggleSubtitle}>Ganti 6 digit PIN kunci aplikasi</Text>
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
                      <Text style={styles.toggleTitle}>Buka dengan {biometricSupport.label}</Text>
                      <Text style={styles.toggleSubtitle}>
                        {biometricSupport.available
                          ? 'Gunakan verifikasi biometrik perangkat selain PIN'
                          : 'Biometrik belum terdaftar di perangkat ini'}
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

            <Text style={styles.sectionTitle}>Kelola & Otomatisasi</Text>
            <Pressable style={styles.toggleRow} onPress={onOpenWallets}>
              <View style={styles.toggleLeft}>
                <View style={styles.toggleIconBox}>
                  <Ionicons name="wallet-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.toggleInfo}>
                  <Text style={styles.toggleTitle}>Kelola Dompet</Text>
                  <Text style={styles.toggleSubtitle}>
                    {financeState.wallets.length} dompet aktif • atur urutan & saldo awal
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
                  <Text style={styles.toggleTitle}>Kelola Kategori</Text>
                  <Text style={styles.toggleSubtitle}>
                    {financeState.categories.length} kategori pemasukan & pengeluaran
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
                  <Text style={styles.toggleTitle}>Anggaran Bulanan</Text>
                  <Text style={styles.toggleSubtitle}>
                    {configuredBudgetCount > 0
                      ? `${configuredBudgetCount} kategori pengeluaran memiliki batas bulanan`
                      : 'Pasang batas pengeluaran bulanan per kategori'}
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
                  <Text style={styles.toggleTitle}>Template Rutin (Gaji & Tagihan)</Text>
                  <Text style={styles.toggleSubtitle}>
                    {activeRecurringCount > 0
                      ? `${activeRecurringCount} template aktif tercatat otomatis tiap bulan`
                      : 'Catat gaji atau tagihan rutin otomatis di tanggal tertentu'}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>Notifikasi & Shortcut</Text>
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
                    <Text style={styles.toggleTitle}>Pengingat Catat Harian</Text>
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
                    Kirim pengingat harian otomatis agar catatan keuangan tidak terlewat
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
                  <Text style={styles.timeStepperLabel}>Jam Pengingat</Text>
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
                      accessibilityLabel="Jam pengingat (00 sampai 23)"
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
                      accessibilityLabel="Menit pengingat (00 sampai 59)"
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
                        {isReminderTimeDirty ? 'Terapkan' : 'Aktif'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <Text style={styles.helperNote}>
                  Format 24 jam (00–23 : 00–59) • Default 21:00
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
                  <Text style={styles.toggleTitle}>Notifikasi Shortcut Selalu Ada</Text>
                  <Text style={styles.toggleSubtitle}>
                    Tampilkan ringkasan pilihan Anda &amp; tombol + Tambah di panel notifikasi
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
                  Pratinjau Notifikasi
                </Text>
                <View style={styles.notifPreviewCard}>
                  <Text style={styles.notifPreviewText} numberOfLines={1}>
                    {liveShortcutPreview}
                  </Text>
                  <View style={[styles.notifPreviewBtn, { backgroundColor: colors.primary }]}>
                    <Text style={styles.notifPreviewBtnText}>+ Tambah</Text>
                  </View>
                </View>

                <Pressable
                  style={styles.shortcutEditToggleRow}
                  onPress={() => setShortcutEditorExpanded((prev) => !prev)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: shortcutEditorExpanded }}
                  accessibilityLabel="Edit teks notifikasi kustom"
                >
                  <View style={styles.shortcutEditToggleLeft}>
                    <Ionicons name="create-outline" size={15} color={colors.primary} />
                    <Text style={styles.shortcutEditToggleText}>Edit Notifikasi Kustom</Text>
                  </View>
                  <Ionicons
                    name={shortcutEditorExpanded ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={colors.textMuted}
                  />
                </Pressable>

                {shortcutEditorExpanded ? (
                  <>
                    <Text style={styles.shortcutLabel}>Teks Notifikasi Kustom</Text>
                    <View style={styles.shortcutInputBox}>
                      <TextInput
                        style={styles.shortcutInput}
                        value={draftTemplate}
                        onChangeText={setDraftTemplate}
                        onSelectionChange={(e) => setTemplateSelection(e.nativeEvent.selection)}
                        placeholder="Contoh: Catat Keuanganmu di sini"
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
                          accessibilityLabel="Kosongkan teks notifikasi"
                        >
                          <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                        </Pressable>
                      ) : null}
                    </View>

                    <View style={styles.shortcutActionsRow}>
                      <Pressable
                        style={styles.shortcutResetBtn}
                        onPress={() => void handleSaveShortcutTemplate(DEFAULT_SHORTCUT_TEMPLATE)}
                      >
                        <Text style={styles.shortcutResetText}>Reset Default</Text>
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
                          {isTemplateDirty ? 'Terapkan Teks' : 'Tersimpan'}
                        </Text>
                      </Pressable>
                    </View>

                    <Text style={styles.shortcutLabel}>Sisipkan Fungsi Otomatis</Text>
                    <View style={styles.presetRow}>
                      {SHORTCUT_TEMPLATE_VARIABLES.map((item) => {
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

                    <Text style={styles.shortcutLabel}>Contoh Cepat</Text>
                    <View style={styles.presetRow}>
                      {SHORTCUT_TEMPLATE_PRESETS.map((preset) => {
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
                      Variabel nominal menampilkan angka saja (misal 50.000) tanpa &quot;Rp&quot;,
                      jadi kamu bebas menulis &quot;Rp&quot; atau format sendiri. Warna tombol
                      otomatis mengikuti Warna Aksen aplikasi.
                    </Text>
                  </>
                ) : null}
              </View>
            ) : null}

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>Backup & Migrasi Data</Text>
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
                    <Text style={styles.toggleTitle}>Ekspor Backup (.json)</Text>
                    <Text style={styles.toggleSubtitle}>
                      Simpan semua dompet, kategori, transaksi & jadwal untuk pindah HP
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
                    <Text style={styles.toggleTitle}>Impor / Pulihkan Backup (.json)</Text>
                    <Text style={styles.toggleSubtitle}>
                      Pulihkan data dari file backup perangkat sebelumnya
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
                    <Text style={styles.toggleTitle}>Ekspor Excel / CSV (.csv)</Text>
                    <Text style={styles.toggleSubtitle}>
                      Unduh tabel riwayat transaksi untuk dibuka di Excel / Sheets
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
                      Reset / Hapus Semua Data
                    </Text>
                    <Text style={styles.toggleSubtitle}>
                      Kembalikan dompet, kategori & transaksi ke kondisi awal (nol)
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.expense} />
              </Pressable>
            </View>

            <View style={styles.divider} />

            <Text style={styles.sectionTitle}>Tentang & Privasi</Text>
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
                    100% Offline &amp; Lokal • Semua catatan hanya tersimpan di perangkat Anda
                  </Text>
                </View>
              </View>

              <Pressable style={styles.privacyLinkRow} onPress={handleOpenPrivacyPolicy}>
                <Ionicons name="document-lock-outline" size={16} color={colors.primary} />
                <Text style={styles.privacyLinkText}>Kebijakan Privasi &amp; Penyimpanan Data</Text>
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
