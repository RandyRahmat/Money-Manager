import { parseDeviceLocale } from '../utils/locale';

export type AppLanguage = 'id' | 'en';

export const DEFAULT_LANGUAGE: AppLanguage = 'id';

export interface LanguageOption {
  code: AppLanguage;
  name: string;
  shortLabel: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'id',
    name: 'Indonesia',
    shortLabel: 'ID',
  },
  {
    code: 'en',
    name: 'English',
    shortLabel: 'EN',
  },
];

/**
 * Detect initial app language from device locale:
 * uses Indonesian for Indonesian locales (`id` / legacy Android `in`), otherwise English.
 */
export function detectDeviceLanguage(): AppLanguage {
  const { languageCode } = parseDeviceLocale();
  if (!languageCode) return DEFAULT_LANGUAGE;
  if (languageCode === 'id' || languageCode === 'in') {
    return 'id';
  }
  return 'en';
}

let activeLanguage: AppLanguage = detectDeviceLanguage();

export function isValidLanguage(value: unknown): value is AppLanguage {
  return value === 'id' || value === 'en';
}

export function getActiveLanguage(): AppLanguage {
  return activeLanguage;
}

export function setActiveLanguage(lang: AppLanguage): void {
  activeLanguage = isValidLanguage(lang) ? lang : DEFAULT_LANGUAGE;
}

/** Pick Indonesian or English string based on active or explicit language. */
export function tr(idText: string, enText: string, lang: AppLanguage = activeLanguage): string {
  return lang === 'en' ? enText : idText;
}

const DEFAULT_WALLET_EN_MAP: Record<string, { idName: string; enName: string }> = {
  'wallet-cash': { idName: 'Tunai', enName: 'Cash' },
  'wallet-bank': { idName: 'Bank', enName: 'Bank' },
  'wallet-ewallet': { idName: 'E-Wallet', enName: 'E-Wallet' },
};

const DEFAULT_CATEGORY_EN_MAP: Record<string, { idName: string; enName: string }> = {
  'cat-food': { idName: 'Makan & Minum', enName: 'Food & Drink' },
  'cat-transport': { idName: 'Transportasi', enName: 'Transport' },
  'cat-shopping': { idName: 'Belanja', enName: 'Shopping' },
  'cat-housing': { idName: 'Tempat Tinggal', enName: 'Housing' },
  'cat-health': { idName: 'Kesehatan', enName: 'Health' },
  'cat-entertainment': { idName: 'Hiburan', enName: 'Entertainment' },
  'cat-education': { idName: 'Pendidikan', enName: 'Education' },
  'cat-bills': { idName: 'Tagihan', enName: 'Bills' },
  'cat-family': { idName: 'Sosial', enName: 'Social' },
  'cat-other-exp': { idName: 'Lainnya', enName: 'Other' },
  'cat-salary': { idName: 'Gaji', enName: 'Salary' },
  'cat-bonus': { idName: 'Bonus & THR', enName: 'Bonus & Allowance' },
  'cat-side': { idName: 'Usaha & Sampingan', enName: 'Business & Side Hustle' },
  'cat-invest-inc': { idName: 'Hasil Investasi', enName: 'Investment Returns' },
  'cat-cashback': { idName: 'Cashback & Hadiah', enName: 'Cashback & Rewards' },
  'cat-other-inc': { idName: 'Lainnya', enName: 'Other' },
};

const DEFAULT_SUBCATEGORY_EN_MAP: Record<string, { idName: string; enName: string }> = {
  'sub-food-daily': { idName: 'Makan Harian', enName: 'Daily Meals' },
  'sub-food-coffee': { idName: 'Kopi & Jajan', enName: 'Coffee & Snacks' },
  'sub-food-delivery': { idName: 'Pesan Antar', enName: 'Delivery' },
  'sub-transport-fuel': { idName: 'Bensin & Parkir', enName: 'Fuel & Parking' },
  'sub-transport-ride': { idName: 'Ojek / Taksi Online', enName: 'Ride-Hailing' },
  'sub-transport-public': { idName: 'Transport Umum', enName: 'Public Transit' },
  'sub-shop-groceries': { idName: 'Kebutuhan Harian', enName: 'Groceries' },
  'sub-shop-fashion': { idName: 'Pakaian', enName: 'Clothing' },
  'sub-shop-tech': { idName: 'Elektronik', enName: 'Electronics' },
  'sub-house-rent': { idName: 'Kos / Sewa', enName: 'Rent' },
  'sub-house-maint': { idName: 'Perawatan Rumah', enName: 'Home Maintenance' },
  'sub-health-med': { idName: 'Obat & Dokter', enName: 'Medical & Pharmacy' },
  'sub-health-sport': { idName: 'Olahraga', enName: 'Fitness & Sports' },
  'sub-ent-stream': { idName: 'Nonton & Musik', enName: 'Movies & Music' },
  'sub-ent-hobby': { idName: 'Game & Hobi', enName: 'Games & Hobbies' },
  'sub-ent-travel': { idName: 'Liburan', enName: 'Travel' },
  'sub-edu-book': { idName: 'Kursus & Buku', enName: 'Courses & Books' },
  'sub-edu-gear': { idName: 'Perlengkapan', enName: 'Supplies' },
  'sub-bills-util': { idName: 'Listrik & Air', enName: 'Electricity & Water' },
  'sub-bills-internet': { idName: 'Internet & Pulsa', enName: 'Internet & Mobile' },
  'sub-bills-subs': { idName: 'Langganan & Cicilan', enName: 'Subscriptions' },
  'sub-fam-gift': { idName: 'Hadiah & Donasi', enName: 'Gifts & Charity' },
  'sub-fam-family': { idName: 'Keluarga', enName: 'Family' },
};

function localizeDefaultEntityName(
  entity: { id: string; name: string },
  map: Record<string, { idName: string; enName: string }>,
  lang: AppLanguage,
): string {
  if (lang !== 'en') return entity.name;
  const entry = map[entity.id];
  if (entry && entity.name === entry.idName) {
    return entry.enName;
  }
  return entity.name;
}

export function getLocalizedWalletName(
  wallet: { id: string; name: string },
  lang: AppLanguage = activeLanguage,
): string {
  return localizeDefaultEntityName(wallet, DEFAULT_WALLET_EN_MAP, lang);
}

export function getLocalizedCategoryName(
  category: { id: string; name: string },
  lang: AppLanguage = activeLanguage,
): string {
  return localizeDefaultEntityName(category, DEFAULT_CATEGORY_EN_MAP, lang);
}

export function getLocalizedSubCategoryName(
  subCategory: { id: string; name: string },
  lang: AppLanguage = activeLanguage,
): string {
  return localizeDefaultEntityName(subCategory, DEFAULT_SUBCATEGORY_EN_MAP, lang);
}
