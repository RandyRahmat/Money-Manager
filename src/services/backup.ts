import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { CurrencyCode, normalizeSavedCurrency } from '../constants/currencies';
import {
  AppLanguage,
  getLocalizedCategoryName,
  getLocalizedSubCategoryName,
  getLocalizedWalletName,
  isValidLanguage,
  tr,
} from '../constants/languages';
import { AccentPaletteId, isValidAccentPaletteId } from '../constants/theme';
import { ActiveTheme } from '../context/ThemeContext';
import {
  Category,
  FinanceState,
  RecurringTemplate,
  SubCategory,
  Transaction,
  Wallet,
} from '../types/finance';

export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_APP_ID = 'money-manager';

export interface BackupPreferences {
  monthStartDay: number;
  theme?: ActiveTheme;
  accent?: AccentPaletteId;
  hideBalances?: boolean;
  currency?: CurrencyCode;
  language?: AppLanguage;
}

export interface BackupPayload {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: string;
  data: FinanceState;
  preferences: BackupPreferences;
}

export type ParseBackupResult =
  | { ok: true; payload: BackupPayload }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidWallet(value: unknown): value is Wallet {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    typeof value.initialBalance === 'number' &&
    Number.isFinite(value.initialBalance)
  );
}

function isValidSubCategory(value: unknown): value is SubCategory {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0
  );
}

function isValidCategory(value: unknown): value is Category {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    (value.type === 'income' || value.type === 'expense') &&
    typeof value.icon === 'string' &&
    typeof value.color === 'string'
  );
}

function isValidTransaction(value: unknown): value is Transaction {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.amount === 'number' &&
    Number.isFinite(value.amount) &&
    value.amount > 0 &&
    (value.type === 'income' || value.type === 'expense' || value.type === 'transfer') &&
    typeof value.walletId === 'string' &&
    value.walletId.length > 0 &&
    typeof value.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.date)
  );
}

function isValidRecurringTemplate(value: unknown): value is RecurringTemplate {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.title === 'string' &&
    value.title.trim().length > 0 &&
    typeof value.amount === 'number' &&
    Number.isFinite(value.amount) &&
    value.amount > 0 &&
    (value.type === 'income' || value.type === 'expense') &&
    typeof value.categoryId === 'string' &&
    typeof value.walletId === 'string' &&
    typeof value.dayOfMonth === 'number' &&
    Number.isFinite(value.dayOfMonth)
  );
}

export function buildBackupJson(state: FinanceState, preferences: BackupPreferences): string {
  const payload: BackupPayload = {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      wallets: state.wallets,
      categories: state.categories,
      transactions: state.transactions,
      recurringTemplates: state.recurringTemplates ?? [],
    },
    preferences,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateBackup(rawJson: string): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: tr('File tidak berisi format JSON yang valid.', 'The file does not contain valid JSON format.') };
  }

  if (!isRecord(parsed) || parsed.app !== BACKUP_APP_ID || !isRecord(parsed.data)) {
    return { ok: false, error: tr('File ini bukan backup resmi Money Manager.', 'This file is not a valid Money Manager backup.') };
  }

  const rawData = parsed.data;
  if (!Array.isArray(rawData.wallets) || !Array.isArray(rawData.categories) || !Array.isArray(rawData.transactions)) {
    return { ok: false, error: tr('Struktur data di dalam file backup tidak lengkap.', 'The data structure inside the backup file is incomplete.') };
  }

  const wallets: Wallet[] = rawData.wallets.filter(isValidWallet).map((w) => ({
    id: w.id,
    name: w.name.trim(),
    initialBalance: w.initialBalance,
    icon: typeof w.icon === 'string' && w.icon ? w.icon : 'wallet-outline',
  }));

  const categories: Category[] = rawData.categories.filter(isValidCategory).map((c) => ({
    id: c.id,
    name: c.name.trim(),
    type: c.type,
    icon: c.icon,
    color: c.color,
    subCategories: Array.isArray(c.subCategories)
      ? c.subCategories
          .filter(isValidSubCategory)
          .map((sub) => ({ id: sub.id, name: sub.name.trim() }))
      : undefined,
    monthlyBudget:
      typeof c.monthlyBudget === 'number' &&
      Number.isFinite(c.monthlyBudget) &&
      c.monthlyBudget > 0
        ? c.monthlyBudget
        : undefined,
  }));

  if (wallets.length === 0 || categories.length === 0) {
    return {
      ok: false,
      error: tr(
        'Backup harus memiliki minimal 1 dompet dan 1 kategori yang valid.',
        'Backup must contain at least 1 valid wallet and 1 valid category.',
      ),
    };
  }

  const transactions: Transaction[] = rawData.transactions.filter(isValidTransaction).map((tx) => ({
    id: tx.id,
    amount: tx.amount,
    type: tx.type,
    categoryId: typeof tx.categoryId === 'string' ? tx.categoryId : '',
    subCategoryId: typeof tx.subCategoryId === 'string' && tx.subCategoryId ? tx.subCategoryId : undefined,
    walletId: tx.walletId,
    toWalletId: typeof tx.toWalletId === 'string' ? tx.toWalletId : undefined,
    date: tx.date,
    note: typeof tx.note === 'string' ? tx.note : '',
    createdAt: typeof tx.createdAt === 'number' && Number.isFinite(tx.createdAt) ? tx.createdAt : Date.now(),
  }));

  const rawRecurring = Array.isArray(rawData.recurringTemplates) ? rawData.recurringTemplates : [];
  const recurringTemplates: RecurringTemplate[] = rawRecurring
    .filter(isValidRecurringTemplate)
    .map((tpl) => ({
      id: tpl.id,
      title: tpl.title.trim(),
      amount: tpl.amount,
      type: tpl.type,
      categoryId: tpl.categoryId,
      subCategoryId:
        typeof tpl.subCategoryId === 'string' && tpl.subCategoryId ? tpl.subCategoryId : undefined,
      walletId: tpl.walletId,
      dayOfMonth: Math.max(1, Math.min(31, Math.round(tpl.dayOfMonth))),
      note: typeof tpl.note === 'string' ? tpl.note : '',
      isActive: typeof tpl.isActive === 'boolean' ? tpl.isActive : true,
      lastRecordedMonth:
        typeof tpl.lastRecordedMonth === 'string' ? tpl.lastRecordedMonth : undefined,
      createdAt:
        typeof tpl.createdAt === 'number' && Number.isFinite(tpl.createdAt)
          ? tpl.createdAt
          : Date.now(),
    }));

  const rawPrefs = isRecord(parsed.preferences) ? parsed.preferences : {};
  const rawDay = typeof rawPrefs.monthStartDay === 'number' ? rawPrefs.monthStartDay : 1;
  const monthStartDay = Math.max(1, Math.min(31, Math.round(rawDay)));
  const theme: ActiveTheme | undefined =
    rawPrefs.theme === 'light' || rawPrefs.theme === 'dark' || rawPrefs.theme === 'oled'
      ? rawPrefs.theme
      : undefined;
  const accent: AccentPaletteId | undefined = isValidAccentPaletteId(rawPrefs.accent)
    ? rawPrefs.accent
    : undefined;
  const hideBalances = typeof rawPrefs.hideBalances === 'boolean' ? rawPrefs.hideBalances : undefined;
  const currency: CurrencyCode | undefined = normalizeSavedCurrency(rawPrefs.currency) ?? undefined;
  const language: AppLanguage | undefined = isValidLanguage(rawPrefs.language)
    ? rawPrefs.language
    : undefined;

  return {
    ok: true,
    payload: {
      app: BACKUP_APP_ID,
      schemaVersion: typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : BACKUP_SCHEMA_VERSION,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      data: {
        wallets,
        categories,
        transactions,
        recurringTemplates,
      },
      preferences: {
        monthStartDay,
        theme,
        accent,
        hideBalances,
        currency,
        language,
      },
    },
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTransactionsCsv(state: FinanceState): string {
  const categoryMap = new Map(state.categories.map((c) => [c.id, c]));
  const walletMap = new Map(state.wallets.map((w) => [w.id, getLocalizedWalletName(w)]));

  const sorted = [...state.transactions].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt - a.createdAt;
  });

  const rows: string[] = [
    [
      tr('Tanggal', 'Date'),
      tr('Jenis', 'Type'),
      tr('Kategori', 'Category'),
      tr('Sub-Kategori', 'Subcategory'),
      tr('Dompet', 'Wallet'),
      tr('Dompet Tujuan', 'Destination Wallet'),
      tr('Nominal', 'Amount'),
      tr('Catatan', 'Note'),
    ]
      .map(escapeCsvCell)
      .join(','),
  ];

  for (const tx of sorted) {
    const typeLabel =
      tx.type === 'income'
        ? tr('Pemasukan', 'Income')
        : tx.type === 'expense'
          ? tr('Pengeluaran', 'Expense')
          : 'Transfer';
    const category = tx.type === 'transfer' ? undefined : categoryMap.get(tx.categoryId);
    const categoryLabel =
      tx.type === 'transfer'
        ? tr('Transfer Saldo', 'Balance Transfer')
        : category
          ? getLocalizedCategoryName(category)
          : '';
    const subCategory =
      tx.type !== 'transfer' && tx.subCategoryId
        ? category?.subCategories?.find((s) => s.id === tx.subCategoryId)
        : undefined;
    const subCategoryLabel = subCategory ? getLocalizedSubCategoryName(subCategory) : '';
    const walletLabel = walletMap.get(tx.walletId) ?? '';
    const toWalletLabel = tx.toWalletId ? walletMap.get(tx.toWalletId) ?? '' : '';

    rows.push(
      [
        tx.date,
        typeLabel,
        categoryLabel,
        subCategoryLabel,
        walletLabel,
        toWalletLabel,
        tx.amount,
        tx.note,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  return `\uFEFF${rows.join('\n')}`;
}

export type SaveFileResult =
  | { status: 'saved'; fileName: string; folderName: string }
  | { status: 'canceled' };

function formatPickedFolderName(rawName: string | undefined): string {
  const fallback = tr('penyimpanan perangkat', 'device storage');
  if (!rawName) return fallback;
  let decoded = rawName;
  try {
    decoded = decodeURIComponent(rawName);
  } catch {
    // keep rawName if malformed URI sequence
  }
  const colonIdx = decoded.lastIndexOf(':');
  const clean = (colonIdx >= 0 ? decoded.slice(colonIdx + 1) : decoded).trim();
  return clean || fallback;
}

function isPickerCancelledError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return msg.includes('cancel');
}

export async function saveTextFileToDevice(
  filename: string,
  content: string,
  mimeType: string,
): Promise<SaveFileResult> {
  if (Platform.OS === 'web') {
    const doc = (globalThis as { document?: Document }).document;
    if (!doc) {
      throw new Error(tr('Download tidak didukung di lingkungan ini.', 'Downloads are not supported in this environment.'));
    }
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = doc.createElement('a');
    link.href = url;
    link.download = filename;
    doc.body.appendChild(link);
    link.click();
    doc.body.removeChild(link);
    URL.revokeObjectURL(url);
    return { status: 'saved', fileName: filename, folderName: tr('Unduhan', 'Downloads') };
  }

  let directory: Directory;
  try {
    directory = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (isPickerCancelledError(error)) {
      return { status: 'canceled' };
    }
    throw error;
  }

  const targetFile = directory.createFile(filename, mimeType);
  targetFile.write(content);

  return {
    status: 'saved',
    fileName: targetFile.name || filename,
    folderName: formatPickedFolderName(directory.name),
  };
}

export async function shareTextFile(
  filename: string,
  content: string,
  mimeType: string,
  dialogTitle: string,
): Promise<{ shared: boolean }> {
  if (Platform.OS === 'web') {
    await saveTextFileToDevice(filename, content, mimeType);
    return { shared: true };
  }

  const file = new File(Paths.cache, filename);
  if (file.exists) {
    file.delete();
  }
  file.create();
  file.write(content);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    return { shared: false };
  }

  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle,
  });
  return { shared: true };
}

export async function pickBackupJsonFile(): Promise<
  { canceled: true } | { canceled: false; content: string; name: string }
> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { canceled: true };
  }

  const asset = result.assets[0];
  if (Platform.OS === 'web') {
    if (asset.file) {
      const content = await asset.file.text();
      return { canceled: false, content, name: asset.name };
    }
    const response = await fetch(asset.uri);
    const content = await response.text();
    return { canceled: false, content, name: asset.name };
  }

  const pickedFile = new File(asset.uri);
  const content = await pickedFile.text();
  return { canceled: false, content, name: asset.name };
}
