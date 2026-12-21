import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useLanguage } from '../context/LanguageContext';
import {
  applyDueRecurringTemplates,
  calculatePeriodTotals,
  calculateWalletBalance,
  getInitialFinanceState,
  loadFinanceState,
  saveFinanceState,
} from '../services/storage';
import {
  Category,
  CategoryType,
  FinanceState,
  NewCategoryInput,
  NewRecurringTemplateInput,
  NewTransactionInput,
  NewWalletInput,
  RecurringTemplate,
  Transaction,
} from '../types/finance';
import {
  createId,
  formatPeriodLabel,
  getCurrentPeriodKey,
  getPeriodRange,
  getTodayIsoDate,
} from '../utils/format';

function pickFallbackCategoryId(
  categories: Category[],
  type: CategoryType,
  excludeCategoryId: string,
): string | null {
  const candidates = categories.filter((c) => c.type === type && c.id !== excludeCategoryId);
  if (candidates.length === 0) return null;
  const preferredOtherId = type === 'expense' ? 'cat-other-exp' : 'cat-other-inc';
  const preferred =
    candidates.find((c) => c.id === preferredOtherId) ??
    candidates.find((c) => c.name.trim().toLowerCase() === 'lainnya');
  return (preferred ?? candidates[0]).id;
}

function reassignCategoryReferences(
  transactions: Transaction[],
  recurringTemplates: RecurringTemplate[],
  fromCategoryId: string,
  fallbackCategoryId: string,
) {
  return {
    transactions: transactions.map((tx) =>
      tx.type !== 'transfer' && tx.categoryId === fromCategoryId
        ? { ...tx, categoryId: fallbackCategoryId, subCategoryId: undefined }
        : tx,
    ),
    recurringTemplates: recurringTemplates.map((tpl) =>
      tpl.categoryId === fromCategoryId
        ? { ...tpl, categoryId: fallbackCategoryId, subCategoryId: undefined }
        : tpl,
    ),
  };
}

export function useFinanceData(monthStartDay = 1) {
  const { language } = useLanguage();
  const [state, setState] = useState<FinanceState>(getInitialFinanceState);
  const [loading, setLoading] = useState(true);
  const [todayIso, setTodayIso] = useState(() => getTodayIsoDate());

  useEffect(() => {
    let active = true;
    loadFinanceState()
      .then((loaded) => {
        if (active) setState(loaded);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState !== 'active') return;
      const latestToday = getTodayIsoDate();
      setTodayIso((prev) => (prev === latestToday ? prev : latestToday));
      setState((prev) => {
        const { nextState, addedCount } = applyDueRecurringTemplates(prev, latestToday);
        if (addedCount === 0) return prev;
        void saveFinanceState(nextState);
        return nextState;
      });
    });
    return () => subscription.remove();
  }, []);

  const persist = useCallback((updater: (prev: FinanceState) => FinanceState) => {
    setState((prev) => {
      const next = updater(prev);
      void saveFinanceState(next);
      return next;
    });
  }, []);

  const addTransaction = useCallback(
    (input: NewTransactionInput) => {
      const tx: Transaction = {
        ...input,
        id: createId('tx'),
        createdAt: Date.now(),
      };
      persist((prev) => ({
        ...prev,
        transactions: [tx, ...prev.transactions],
      }));
    },
    [persist],
  );

  const deleteTransaction = useCallback(
    (transactionId: string) => {
      persist((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((tx) => tx.id !== transactionId),
      }));
    },
    [persist],
  );

  const restoreTransaction = useCallback(
    (transaction: Transaction) => {
      persist((prev) => {
        if (prev.transactions.some((tx) => tx.id === transaction.id)) {
          return prev;
        }
        return {
          ...prev,
          transactions: [transaction, ...prev.transactions],
        };
      });
    },
    [persist],
  );

  const updateTransaction = useCallback(
    (transactionId: string, input: NewTransactionInput) => {
      persist((prev) => ({
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === transactionId ? { ...tx, ...input } : tx,
        ),
      }));
    },
    [persist],
  );

  const addWallet = useCallback(
    (name: string, initialBalance: number, icon = 'wallet-outline') => {
      const trimmed = name.trim();
      if (!trimmed) return;
      persist((prev) => ({
        ...prev,
        wallets: [
          ...prev.wallets,
          {
            id: createId('wallet'),
            name: trimmed,
            initialBalance: Number.isFinite(initialBalance) ? initialBalance : 0,
            icon: icon || 'wallet-outline',
          },
        ],
      }));
    },
    [persist],
  );

  const updateWallet = useCallback(
    (walletId: string, input: NewWalletInput) => {
      const trimmed = input.name.trim();
      if (!trimmed) return;
      persist((prev) => ({
        ...prev,
        wallets: prev.wallets.map((w) =>
          w.id === walletId
            ? {
                ...w,
                name: trimmed,
                initialBalance: Number.isFinite(input.initialBalance) ? input.initialBalance : 0,
                icon: input.icon || w.icon,
              }
            : w,
        ),
      }));
    },
    [persist],
  );

  const deleteWallet = useCallback(
    (walletId: string) => {
      persist((prev) => {
        if (prev.wallets.length <= 1) return prev;
        const remainingWallets = prev.wallets.filter((w) => w.id !== walletId);
        const fallbackWalletId = remainingWallets[0]?.id;
        return {
          ...prev,
          wallets: remainingWallets,
          transactions: prev.transactions.filter(
            (tx) => tx.walletId !== walletId && tx.toWalletId !== walletId,
          ),
          recurringTemplates: (prev.recurringTemplates ?? []).map((tpl) =>
            tpl.walletId === walletId && fallbackWalletId
              ? { ...tpl, walletId: fallbackWalletId }
              : tpl,
          ),
        };
      });
    },
    [persist],
  );

  const reorderWallets = useCallback(
    (fromIndex: number, toIndex: number) => {
      persist((prev) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= prev.wallets.length ||
          toIndex >= prev.wallets.length ||
          fromIndex === toIndex
        ) {
          return prev;
        }
        const nextWallets = [...prev.wallets];
        const [moved] = nextWallets.splice(fromIndex, 1);
        nextWallets.splice(toIndex, 0, moved);
        return {
          ...prev,
          wallets: nextWallets,
        };
      });
    },
    [persist],
  );


  const addCategory = useCallback(
    (input: NewCategoryInput) => {
      const trimmed = input.name.trim();
      if (!trimmed) return;
      persist((prev) => ({
        ...prev,
        categories: [
          ...prev.categories,
          {
            ...input,
            name: trimmed,
            id: createId('cat'),
          },
        ],
      }));
    },
    [persist],
  );

  const updateCategory = useCallback(
    (categoryId: string, input: NewCategoryInput) => {
      const trimmed = input.name.trim();
      if (!trimmed) return;
      const validSubIds = new Set((input.subCategories ?? []).map((s) => s.id));

      persist((prev) => {
        const target = prev.categories.find((cat) => cat.id === categoryId);
        if (!target) return prev;

        const typeChanged = input.type !== target.type;
        let nextType = input.type;
        let nextTransactions = prev.transactions;
        let nextTemplates = prev.recurringTemplates ?? [];

        if (typeChanged) {
          const fallbackId = pickFallbackCategoryId(prev.categories, target.type, categoryId);
          if (!fallbackId) {
            nextType = target.type;
          } else {
            const reassigned = reassignCategoryReferences(
              nextTransactions,
              nextTemplates,
              categoryId,
              fallbackId,
            );
            nextTransactions = reassigned.transactions;
            nextTemplates = reassigned.recurringTemplates;
          }
        }

        if (nextType === target.type) {
          nextTransactions = nextTransactions.map((tx) =>
            tx.categoryId === categoryId && tx.subCategoryId && !validSubIds.has(tx.subCategoryId)
              ? { ...tx, subCategoryId: undefined }
              : tx,
          );
          nextTemplates = nextTemplates.map((tpl) =>
            tpl.categoryId === categoryId && tpl.subCategoryId && !validSubIds.has(tpl.subCategoryId)
              ? { ...tpl, subCategoryId: undefined }
              : tpl,
          );
        }

        return {
          ...prev,
          categories: prev.categories.map((cat) =>
            cat.id === categoryId
              ? {
                  ...cat,
                  ...input,
                  type: nextType,
                  name: trimmed,
                  subCategories: input.subCategories ?? [],
                  monthlyBudget: nextType === 'expense' ? input.monthlyBudget : undefined,
                }
              : cat,
          ),
          transactions: nextTransactions,
          recurringTemplates: nextTemplates,
        };
      });
    },
    [persist],
  );

  const deleteCategory = useCallback(
    (categoryId: string) => {
      persist((prev) => {
        const target = prev.categories.find((c) => c.id === categoryId);
        if (!target) return prev;

        const fallbackId = pickFallbackCategoryId(prev.categories, target.type, categoryId);
        if (!fallbackId) return prev;

        const reassigned = reassignCategoryReferences(
          prev.transactions,
          prev.recurringTemplates ?? [],
          categoryId,
          fallbackId,
        );

        return {
          ...prev,
          categories: prev.categories.filter((c) => c.id !== categoryId),
          transactions: reassigned.transactions,
          recurringTemplates: reassigned.recurringTemplates,
        };
      });
    },
    [persist],
  );


  const reorderCategories = useCallback(
    (type: CategoryType, fromIndex: number, toIndex: number) => {
      persist((prev) => {
        const typeItems = prev.categories.filter((c) => c.type === type);
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= typeItems.length ||
          toIndex >= typeItems.length ||
          fromIndex === toIndex
        ) {
          return prev;
        }

        const reordered = [...typeItems];
        const [moved] = reordered.splice(fromIndex, 1);
        reordered.splice(toIndex, 0, moved);

        let cursor = 0;
        const nextCategories = prev.categories.map((cat) =>
          cat.type === type ? reordered[cursor++] : cat,
        );

        return {
          ...prev,
          categories: nextCategories,
        };
      });
    },
    [persist],
  );


  const addRecurringTemplate = useCallback(
    (input: NewRecurringTemplateInput) => {
      const trimmedTitle = input.title.trim();
      if (!trimmedTitle || input.amount <= 0) return;

      const todayIso = getTodayIsoDate();
      const [yearStr, monthStr, dayStr] = todayIso.split('-');
      const currentMonth = `${yearStr}-${monthStr}`;
      const todayDay = Number(dayStr);
      const daysInMonth = new Date(Number(yearStr), Number(monthStr), 0).getDate();
      const clampedDay = Math.min(Math.max(1, Math.round(input.dayOfMonth)), daysInMonth);

      const newTemplate: RecurringTemplate = {
        ...input,
        title: trimmedTitle,
        note: input.note.trim(),
        dayOfMonth: Math.max(1, Math.min(31, Math.round(input.dayOfMonth))),
        id: createId('rec'),
        createdAt: Date.now(),
        lastRecordedMonth: clampedDay < todayDay ? currentMonth : undefined,
      };

      persist((prev) => {
        const updated: FinanceState = {
          ...prev,
          recurringTemplates: [newTemplate, ...(prev.recurringTemplates ?? [])],
        };
        return applyDueRecurringTemplates(updated, todayIso).nextState;
      });
    },
    [persist],
  );


  const updateRecurringTemplate = useCallback(
    (templateId: string, input: NewRecurringTemplateInput) => {
      const trimmedTitle = input.title.trim();
      if (!trimmedTitle || input.amount <= 0) return;
      const todayIsoNow = getTodayIsoDate();
      const [yearStr, monthStr, dayStr] = todayIsoNow.split('-');
      const currentMonth = `${yearStr}-${monthStr}`;
      const todayDay = Number(dayStr);
      const daysInMonth = new Date(Number(yearStr), Number(monthStr), 0).getDate();
      const normalizedDay = Math.max(1, Math.min(31, Math.round(input.dayOfMonth)));
      const clampedDay = Math.min(normalizedDay, daysInMonth);

      persist((prev) => {
        const updated: FinanceState = {
          ...prev,
          recurringTemplates: (prev.recurringTemplates ?? []).map((tpl) => {
            if (tpl.id !== templateId) return tpl;
            const shouldDeferToNextMonth =
              tpl.lastRecordedMonth !== currentMonth && clampedDay < todayDay;
            return {
              ...tpl,
              ...input,
              title: trimmedTitle,
              note: input.note.trim(),
              dayOfMonth: normalizedDay,
              lastRecordedMonth: shouldDeferToNextMonth ? currentMonth : tpl.lastRecordedMonth,
            };
          }),
        };
        return applyDueRecurringTemplates(updated, todayIsoNow).nextState;
      });
    },
    [persist],
  );


  const toggleRecurringTemplate = useCallback(
    (templateId: string) => {
      const todayIso = getTodayIsoDate();
      persist((prev) => {
        const updated: FinanceState = {
          ...prev,
          recurringTemplates: (prev.recurringTemplates ?? []).map((tpl) =>
            tpl.id === templateId ? { ...tpl, isActive: !tpl.isActive } : tpl,
          ),
        };
        return applyDueRecurringTemplates(updated, todayIso).nextState;
      });
    },
    [persist],
  );


  const deleteRecurringTemplate = useCallback(
    (templateId: string) => {
      persist((prev) => ({
        ...prev,
        recurringTemplates: (prev.recurringTemplates ?? []).filter((tpl) => tpl.id !== templateId),
      }));
    },
    [persist],
  );

  const recordRecurringNow = useCallback(
    (templateId: string) => {
      const todayIso = getTodayIsoDate();
      const currentMonth = todayIso.slice(0, 7);

      persist((prev) => {
        const tpl = (prev.recurringTemplates ?? []).find((t) => t.id === templateId);
        if (!tpl) return prev;

        const wallet = prev.wallets.find((w) => w.id === tpl.walletId) ?? prev.wallets[0];
        const category =
          prev.categories.find((c) => c.id === tpl.categoryId && c.type === tpl.type) ??
          prev.categories.find((c) => c.type === tpl.type);
        if (!wallet || !category) return prev;

        const noteText = tpl.note.trim() ? `${tpl.title} • ${tpl.note.trim()}` : tpl.title;
        const validSubCategoryId =
          tpl.subCategoryId &&
          category.subCategories?.some((sub) => sub.id === tpl.subCategoryId)
            ? tpl.subCategoryId
            : undefined;
        const tx: Transaction = {
          id: createId('tx'),
          amount: tpl.amount,
          type: tpl.type,
          categoryId: category.id,
          subCategoryId: validSubCategoryId,
          walletId: wallet.id,
          date: todayIso,
          note: noteText,
          createdAt: Date.now(),
        };

        return {
          ...prev,
          transactions: [tx, ...prev.transactions],
          recurringTemplates: (prev.recurringTemplates ?? []).map((item) =>
            item.id === templateId ? { ...item, lastRecordedMonth: currentMonth } : item,
          ),
        };
      });
    },
    [persist],
  );


  const replaceFinanceState = useCallback(
    (nextState: FinanceState) => {
      const { nextState: synced } = applyDueRecurringTemplates(nextState);
      setState(synced);
      void saveFinanceState(synced);
    },
    [],
  );

  const saveCategoryBudgets = useCallback(
    (budgetMap: Record<string, number | undefined>) => {
      persist((prev) => ({
        ...prev,
        categories: prev.categories.map((cat) => {
          if (cat.type !== 'expense' || !(cat.id in budgetMap)) return cat;
          const nextBudget = budgetMap[cat.id];
          return {
            ...cat,
            monthlyBudget:
              typeof nextBudget === 'number' && Number.isFinite(nextBudget) && nextBudget > 0
                ? nextBudget
                : undefined,
          };
        }),
      }));
    },
    [persist],
  );

  const resetAllData = useCallback(() => {
    const initial = getInitialFinanceState();
    setState(initial);
    void saveFinanceState(initial);
  }, []);

  const walletBalances = useMemo(() => {
    const map = new Map<string, number>();
    for (const wallet of state.wallets) {
      map.set(wallet.id, calculateWalletBalance(wallet, state.transactions, todayIso));
    }
    return map;
  }, [state.wallets, state.transactions, todayIso]);

  const totalBalance = useMemo(() => {
    let total = 0;
    walletBalances.forEach((balance) => {
      total += balance;
    });
    return total;
  }, [walletBalances]);

  const currentPeriodKey = useMemo(
    () => getCurrentPeriodKey(monthStartDay),
    [monthStartDay, todayIso],
  );

  const currentPeriodRange = useMemo(
    () => getPeriodRange(currentPeriodKey, monthStartDay),
    [currentPeriodKey, monthStartDay],
  );

  const monthlyTotals = useMemo(
    () =>
      calculatePeriodTotals(
        state.transactions,
        currentPeriodRange.startDate,
        currentPeriodRange.endDate,
        todayIso,
      ),
    [state.transactions, currentPeriodRange, todayIso],
  );

  const currentPeriodLabel = useMemo(
    () => (monthStartDay > 1 ? formatPeriodLabel(currentPeriodKey, monthStartDay) : null),
    [currentPeriodKey, monthStartDay, language],
  );

  const sortedTransactions = useMemo(
    () =>
      [...state.transactions].sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.createdAt - a.createdAt;
      }),
    [state.transactions],
  );

  return {
    loading,
    todayIso,
    wallets: state.wallets,
    categories: state.categories,
    transactions: sortedTransactions,
    recurringTemplates: state.recurringTemplates ?? [],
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
  };
}
