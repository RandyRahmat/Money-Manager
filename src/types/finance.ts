export type CategoryType = 'income' | 'expense';
export type TransactionType = CategoryType | 'transfer';

export interface SubCategorySettings {
  expense: boolean;
  income: boolean;
}

export interface Wallet {
  id: string;
  name: string;
  initialBalance: number;
  icon: string;
}

export interface SubCategory {
  id: string;
  name: string;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  subCategories?: SubCategory[];
  monthlyBudget?: number;
}

export interface Transaction {
  id: string;
  amount: number;
  type: TransactionType;
  categoryId: string;
  subCategoryId?: string;
  walletId: string;
  toWalletId?: string;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt: number;
}

export interface RecurringTemplate {
  id: string;
  title: string;
  amount: number;
  type: CategoryType;
  categoryId: string;
  subCategoryId?: string;
  walletId: string;
  dayOfMonth: number; // 1..31
  note: string;
  isActive: boolean;
  lastRecordedMonth?: string; // YYYY-MM
  createdAt: number;
}

export interface FinanceState {
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  recurringTemplates: RecurringTemplate[];
}

export type NewTransactionInput = Omit<Transaction, 'id' | 'createdAt'>;
export type NewCategoryInput = Omit<Category, 'id'>;
export type NewWalletInput = Omit<Wallet, 'id'>;
export type NewRecurringTemplateInput = Omit<
  RecurringTemplate,
  'id' | 'createdAt' | 'lastRecordedMonth'
>;

export interface TransactionDateRangeFilter {
  startDate: string;
  endDate: string;
  label?: string;
}

export interface TransactionFilterPreset {
  key: number;
  type?: 'all' | TransactionType;
  walletId?: string | null;
  categoryId?: string | null;
  month?: string | null;
  dateRange?: TransactionDateRangeFilter | null;
}

export type ReportPeriodMode = 'day' | 'week' | 'month' | 'year' | 'all' | 'custom';

export type DailyAveragePeriod = 'month' | '7d' | 'year' | 'all';

export interface ReportViewPreset {
  key: number;
  type: CategoryType;
  periodMode?: ReportPeriodMode;
}
