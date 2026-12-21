import { useCallback, useMemo } from 'react';
import { getLocalizedCategoryName } from '../constants/languages';
import { useCurrency } from '../context/CurrencyContext';
import { useDialog } from '../context/DialogContext';
import { useLanguage } from '../context/LanguageContext';
import { Category, Transaction } from '../types/finance';
import { formatRupiah } from '../utils/format';

/** Returns a handler that prompts for confirmation before deleting a transaction. */
export function useConfirmDeleteTransaction(
  transactions: Transaction[],
  categories: Category[],
  onDeleteTransaction: (id: string) => void,
) {
  const { confirmAction } = useDialog();
  const { currency } = useCurrency();
  const { language, tr } = useLanguage();
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  return useCallback(
    (id: string) => {
      const target = transactions.find((tx) => tx.id === id);
      const cat = target ? categoryMap.get(target.categoryId) : undefined;
      const catLabel = cat
        ? getLocalizedCategoryName(cat, language)
        : tr('Transaksi', 'Transaction');
      const label = target
        ? target.type === 'transfer'
          ? `${tr('Transfer Saldo', 'Balance Transfer')} (${formatRupiah(target.amount)})`
          : `${catLabel} (${formatRupiah(target.amount)})`
        : tr('catatan transaksi ini', 'this transaction');

      confirmAction({
        title: tr('Hapus Transaksi', 'Delete Transaction'),
        message: tr(
          `Yakin ingin menghapus ${label}?`,
          `Are you sure you want to delete ${label}?`,
        ),
        confirmLabel: tr('Hapus', 'Delete'),
        tone: 'danger',
        onConfirm: () => onDeleteTransaction(id),
      });
    },
    [transactions, categoryMap, confirmAction, onDeleteTransaction, currency, language, tr],
  );
}
