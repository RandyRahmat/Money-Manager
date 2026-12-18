import { useCallback, useMemo } from 'react';
import { useDialog } from '../context/DialogContext';
import { Category, Transaction } from '../types/finance';
import { formatRupiah } from '../utils/format';

/** Returns a handler that prompts for confirmation before deleting a transaction. */
export function useConfirmDeleteTransaction(
  transactions: Transaction[],
  categories: Category[],
  onDeleteTransaction: (id: string) => void,
) {
  const { confirmAction } = useDialog();
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  return useCallback(
    (id: string) => {
      const target = transactions.find((tx) => tx.id === id);
      const label = target
        ? target.type === 'transfer'
          ? `Transfer Saldo (${formatRupiah(target.amount)})`
          : `${categoryMap.get(target.categoryId)?.name ?? 'Transaksi'} (${formatRupiah(target.amount)})`
        : 'catatan transaksi ini';

      confirmAction({
        title: 'Hapus Transaksi',
        message: `Yakin ingin menghapus ${label}?`,
        confirmLabel: 'Hapus',
        tone: 'danger',
        onConfirm: () => onDeleteTransaction(id),
      });
    },
    [transactions, categoryMap, confirmAction, onDeleteTransaction],
  );
}
