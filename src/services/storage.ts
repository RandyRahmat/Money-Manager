import AsyncStorage from '@react-native-async-storage/async-storage';
import { roundCents } from '../constants/currencies';
import { DEFAULT_CATEGORIES, DEFAULT_WALLETS } from '../constants/defaults';
import { FinanceState, RecurringTemplate, Transaction, Wallet } from '../types/finance';
import { createId, getTodayIsoDate } from '../utils/format';

const STORAGE_KEY = '@money_manager_state_v1';

export function getInitialFinanceState(): FinanceState {
  return {
    wallets: DEFAULT_WALLETS,
    categories: DEFAULT_CATEGORIES,
    transactions: [],
    recurringTemplates: [],
  };
}

export function applyDueRecurringTemplates(
  state: FinanceState,
  todayIso: string = getTodayIsoDate(),
): { nextState: FinanceState; addedCount: number } {
  const templates = state.recurringTemplates ?? [];
  if (templates.length === 0 || state.wallets.length === 0) {
    return { nextState: state, addedCount: 0 };
  }

  const [yearStr, monthStr, dayStr] = todayIso.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  const todayDay = Number(dayStr);
  const currentMonth = `${yearStr}-${monthStr}`;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const addedTransactions: Transaction[] = [];
  let changed = false;

  const nextTemplates: RecurringTemplate[] = templates.map((tpl, idx) => {
    if (!tpl.isActive) return tpl;
    if (tpl.lastRecordedMonth === currentMonth) return tpl;

    const clampedDay = Math.min(Math.max(1, Math.round(tpl.dayOfMonth)), daysInMonth);
    if (todayDay < clampedDay) return tpl;

    const wallet = state.wallets.find((w) => w.id === tpl.walletId) ?? state.wallets[0];
    const category =
      state.categories.find((c) => c.id === tpl.categoryId && c.type === tpl.type) ??
      state.categories.find((c) => c.type === tpl.type);

    if (!wallet || !category) return tpl;

    const scheduledDate = `${currentMonth}-${String(clampedDay).padStart(2, '0')}`;
    const noteText = tpl.note.trim() ? `${tpl.title} • ${tpl.note.trim()}` : tpl.title;
    const validSubCategoryId =
      tpl.subCategoryId &&
      category.subCategories?.some((sub) => sub.id === tpl.subCategoryId)
        ? tpl.subCategoryId
        : undefined;

    addedTransactions.push({
      id: createId(`rec-${idx}`),
      amount: tpl.amount,
      type: tpl.type,
      categoryId: category.id,
      subCategoryId: validSubCategoryId,
      walletId: wallet.id,
      date: scheduledDate,
      note: noteText,
      createdAt: Date.now() + idx,
    });

    changed = true;
    return {
      ...tpl,
      lastRecordedMonth: currentMonth,
    };
  });

  if (!changed) {
    return { nextState: state, addedCount: 0 };
  }

  return {
    nextState: {
      ...state,
      transactions: [...addedTransactions, ...state.transactions],
      recurringTemplates: nextTemplates,
    },
    addedCount: addedTransactions.length,
  };
}

export async function loadFinanceState(): Promise<FinanceState> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const initial = getInitialFinanceState();
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<FinanceState>;
    const hydrated: FinanceState = {
      wallets: Array.isArray(parsed.wallets) && parsed.wallets.length > 0 ? parsed.wallets : DEFAULT_WALLETS,
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : DEFAULT_CATEGORIES,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      recurringTemplates: Array.isArray(parsed.recurringTemplates) ? parsed.recurringTemplates : [],
    };
    const { nextState, addedCount } = applyDueRecurringTemplates(hydrated);
    if (addedCount > 0) {
      await saveFinanceState(nextState);
    }
    return nextState;
  } catch {
    return getInitialFinanceState();
  }
}

export async function saveFinanceState(state: FinanceState): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function calculateWalletBalance(
  wallet: Wallet,
  transactions: Transaction[],
  asOfDate: string = getTodayIsoDate(),
): number {
  const raw = transactions.reduce((acc, tx) => {
    if (tx.date > asOfDate) return acc;
    if (tx.type === 'transfer') {
      let next = acc;
      if (tx.walletId === wallet.id) next -= tx.amount;
      if (tx.toWalletId === wallet.id) next += tx.amount;
      return next;
    }
    if (tx.walletId !== wallet.id) return acc;
    return tx.type === 'income' ? acc + tx.amount : acc - tx.amount;
  }, wallet.initialBalance);
  return roundCents(raw);
}

export function calculatePeriodTotals(
  transactions: Transaction[],
  startDate: string,
  endDate: string,
  asOfDate: string = getTodayIsoDate(),
) {
  let income = 0;
  let expense = 0;

  for (const tx of transactions) {
    if (tx.date > asOfDate) continue;
    if (tx.date < startDate || tx.date > endDate) continue;
    if (tx.type === 'income') {
      income += tx.amount;
    } else if (tx.type === 'expense') {
      expense += tx.amount;
    }
  }

  return { income: roundCents(income), expense: roundCents(expense) };
}
