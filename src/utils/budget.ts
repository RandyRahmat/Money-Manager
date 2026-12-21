import { roundCents } from '../constants/currencies';
import { ThemeColors } from '../constants/theme';
import { Category, Transaction } from '../types/finance';
import { getTodayIsoDate } from './format';

export type BudgetStatus = 'safe' | 'warning' | 'over';

export interface CategoryBudgetProgress {
  category: Category;
  budget: number;
  spent: number;
  remaining: number;
  percentage: number;
  status: BudgetStatus;
}

export function getBudgetStatus(percentage: number): BudgetStatus {
  if (percentage >= 100) return 'over';
  if (percentage >= 80) return 'warning';
  return 'safe';
}

export function getBudgetBarColor(status: BudgetStatus, colors: ThemeColors): string {
  if (status === 'over') return colors.expense;
  if (status === 'warning') return '#D97706';
  return colors.primary;
}

/** Build sorted monthly budget progress items for expense categories in a date range. */
export function buildCategoryBudgetProgressList(
  categories: Category[],
  transactions: Transaction[],
  startDate: string,
  endDate: string,
  asOfDate: string = getTodayIsoDate(),
): CategoryBudgetProgress[] {
  const spentByCategory = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (tx.date > asOfDate) continue;
    if (tx.date < startDate || tx.date > endDate) continue;
    spentByCategory.set(tx.categoryId, (spentByCategory.get(tx.categoryId) ?? 0) + tx.amount);
  }

  const items: CategoryBudgetProgress[] = [];

  for (const category of categories) {
    if (category.type !== 'expense') continue;
    const budget = category.monthlyBudget ?? 0;
    if (!Number.isFinite(budget) || budget <= 0) continue;

    const spent = roundCents(spentByCategory.get(category.id) ?? 0);
    const percentage = (spent / budget) * 100;

    items.push({
      category,
      budget,
      spent,
      remaining: roundCents(budget - spent),
      percentage,
      status: getBudgetStatus(percentage),
    });
  }

  items.sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return b.spent - a.spent;
  });

  return items;
}
