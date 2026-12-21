import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { roundCents } from '../constants/currencies';
import {
  getLocalizedCategoryName,
  getLocalizedSubCategoryName,
  getLocalizedWalletName,
} from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  Category,
  NewTransactionInput,
  SubCategorySettings,
  Transaction,
  TransactionType,
  Wallet,
} from '../types/finance';
import { getBudgetBarColor, getBudgetStatus } from '../utils/budget';
import {
  amountToCalcExpr,
  appendCalcDigits,
  appendCalcOperator,
  CalcOperator,
  evaluateCalculatorExpression,
  formatCalculatorExpression,
} from '../utils/calculator';
import {
  formatDateShort,
  formatNominal,
  formatRupiah,
  getCurrentPeriodKey,
  getMaskedCurrency,
  getOffsetIsoDate,
  getPeriodRange,
  getTodayIsoDate,
} from '../utils/format';
import { triggerSubtleFeedback } from '../utils/haptics';
import { AmountCalculatorKeypad } from './AmountCalculatorKeypad';
import { AppDialogOverlay, DialogConfig } from './AppDialog';
import { BottomSheetModal, BottomSheetSaveButton, BottomSheetScrollView } from './BottomSheetModal';
import { CalendarPickerOverlay } from './CalendarPickerOverlay';
import { CategoryPickerPanel } from './CategoryPickerPanel';
import { WalletPickerPanel } from './WalletPickerPanel';

interface AddTransactionModalProps {
  visible: boolean;
  wallets: Wallet[];
  walletBalances?: Map<string, number>;
  hideBalances?: boolean;
  subCategorySettings?: SubCategorySettings;
  categories: Category[];
  transactions?: Transaction[];
  budgetPeriodRange?: { startDate: string; endDate: string };
  defaultDate?: string | null;
  initialTransaction?: Transaction | null;
  onClose: () => void;
  onSave: (input: NewTransactionInput, editingId?: string) => void;
}

export function AddTransactionModal({
  visible,
  wallets,
  walletBalances,
  hideBalances = false,
  subCategorySettings = { expense: false, income: false },
  categories,
  transactions = [],
  budgetPeriodRange,
  defaultDate,
  initialTransaction,
  onClose,
  onSave,
}: AddTransactionModalProps) {
  const { colors } = useTheme();
  const { currency } = useCurrency();
  const { language, tr } = useLanguage();
  const maskedCurrency = getMaskedCurrency(currency);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const scrollViewRef = useRef<ComponentRef<typeof BottomSheetScrollView>>(null);
  const amountSectionYRef = useRef(0);
  const categorySectionYRef = useRef(0);
  const walletSectionYRef = useRef(0);

  const [type, setType] = useState<TransactionType>('expense');
  const [amountExpr, setAmountExpr] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [activeBottomPanel, setActiveBottomPanel] = useState<
    'none' | 'calculator' | 'category' | 'wallet' | 'wallet-source' | 'wallet-target'
  >('none');
  const calculatorVisible = activeBottomPanel === 'calculator';
  const categoryPickerVisible = activeBottomPanel === 'category';
  const walletPickerVisible = activeBottomPanel === 'wallet';
  const walletSourcePickerVisible = activeBottomPanel === 'wallet-source';
  const walletTargetPickerVisible = activeBottomPanel === 'wallet-target';
  const [categoryId, setCategoryId] = useState('');
  const [subCategoryId, setSubCategoryId] = useState('');
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [note, setNote] = useState('');
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);

  const activeSubCategoriesEnabled =
    type !== 'transfer' && subCategorySettings[type];

  const filteredCategories = useMemo(
    () => (type === 'transfer' ? [] : categories.filter((c) => c.type === type)),
    [categories, type],
  );

  const selectedCategory = useMemo(
    () => filteredCategories.find((c) => c.id === categoryId),
    [filteredCategories, categoryId],
  );
  const availableSubCategories = useMemo(
    () => selectedCategory?.subCategories ?? [],
    [selectedCategory],
  );
  const selectedSubCategory = useMemo(
    () => availableSubCategories.find((sub) => sub.id === subCategoryId),
    [availableSubCategories, subCategoryId],
  );

  const todayIso = getTodayIsoDate();

  const isEditing = Boolean(initialTransaction) && !isDuplicating;

  const effectiveBalances = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of wallets) {
      map.set(w.id, walletBalances?.get(w.id) ?? w.initialBalance);
    }
    if (isEditing && initialTransaction && initialTransaction.date <= todayIso) {
      const prevWalletBal = map.get(initialTransaction.walletId) ?? 0;
      if (initialTransaction.type === 'income') {
        map.set(initialTransaction.walletId, roundCents(prevWalletBal - initialTransaction.amount));
      } else if (initialTransaction.type === 'expense') {
        map.set(initialTransaction.walletId, roundCents(prevWalletBal + initialTransaction.amount));
      } else if (initialTransaction.type === 'transfer') {
        map.set(initialTransaction.walletId, roundCents(prevWalletBal + initialTransaction.amount));
        if (initialTransaction.toWalletId) {
          const prevTargetBal = map.get(initialTransaction.toWalletId) ?? 0;
          map.set(
            initialTransaction.toWalletId,
            roundCents(prevTargetBal - initialTransaction.amount),
          );
        }
      }
    }
    return map;
  }, [wallets, walletBalances, isEditing, initialTransaction, todayIso]);

  useEffect(() => {
    if (!visible) return;
    setDatePickerVisible(false);
    setDialog(null);
    setAmountError(null);
    setCategoryError(null);
    setIsDuplicating(false);
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    });
    if (initialTransaction) {
      setType(initialTransaction.type);
      setAmountExpr(amountToCalcExpr(initialTransaction.amount));
      setActiveBottomPanel('none');
      setCategoryId(initialTransaction.categoryId);
      setSubCategoryId(initialTransaction.subCategoryId ?? '');
      setWalletId(initialTransaction.walletId);
      setToWalletId(
        initialTransaction.toWalletId ??
          wallets.find((w) => w.id !== initialTransaction.walletId)?.id ??
          '',
      );
      setDate(initialTransaction.date);
      setNote(initialTransaction.note);
      return;
    }

    setType('expense');
    setAmountExpr('');
    setActiveBottomPanel('calculator');
    setDate(
      defaultDate && /^\d{4}-\d{2}-\d{2}$/.test(defaultDate)
        ? defaultDate
        : getTodayIsoDate(),
    );
    setNote('');
    const firstWalletId = wallets[0]?.id ?? '';
    const secondWalletId = wallets[1]?.id ?? '';
    setWalletId(firstWalletId);
    setToWalletId(secondWalletId);
    setCategoryId('');
    setSubCategoryId('');
  }, [visible, initialTransaction, defaultDate, wallets, categories]);

  useEffect(() => {
    if (type === 'transfer') return;
    if (categoryId && !filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId('');
      setSubCategoryId('');
    }
  }, [type, filteredCategories, categoryId]);

  useEffect(() => {
    if (subCategoryId && !availableSubCategories.some((sub) => sub.id === subCategoryId)) {
      setSubCategoryId('');
    }
  }, [availableSubCategories, subCategoryId]);

  useEffect(() => {
    if (type !== 'transfer') return;
    if (wallets.length >= 2 && (!toWalletId || toWalletId === walletId)) {
      const other = wallets.find((w) => w.id !== walletId);
      if (other) setToWalletId(other.id);
    }
  }, [type, walletId, toWalletId, wallets]);

  const calcResult = useMemo(
    () => evaluateCalculatorExpression(amountExpr),
    [amountExpr, currency, language],
  );
  const formattedExpr = useMemo(() => formatCalculatorExpression(amountExpr), [amountExpr, currency]);

  const handleOpenCalculator = () => {
    Keyboard.dismiss();
    setActiveBottomPanel('calculator');
  };

  const focusAmountInput = () => {
    triggerSubtleFeedback(14);
    Keyboard.dismiss();
    setActiveBottomPanel('calculator');
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, amountSectionYRef.current - 8),
        animated: true,
      });
    });
  };

  const handlePressDigit = (digits: string) => {
    setAmountError(null);
    setAmountExpr((prev) => appendCalcDigits(prev, digits));
  };

  const handlePressOperator = (op: CalcOperator) => {
    setAmountError(null);
    setAmountExpr((prev) => appendCalcOperator(prev, op));
  };

  const handlePressBackspace = () => {
    setAmountError(null);
    setAmountExpr((prev) => prev.slice(0, -1));
  };

  const handlePressClear = () => {
    setAmountError(null);
    setAmountExpr('');
  };

  const handlePressEquals = () => {
    if (calcResult.error) {
      showWarning(tr('Perhitungan Tidak Valid', 'Invalid Calculation'), calcResult.error);
      return;
    }
    if (!amountExpr) return;
    const val = calcResult.value ?? 0;
    setAmountExpr(amountToCalcExpr(val));
  };

  const handleCalculatorDone = () => {
    if (calcResult.error) {
      showWarning(tr('Perhitungan Tidak Valid', 'Invalid Calculation'), calcResult.error);
      return;
    }
    if (calcResult.hasOperator) {
      const val = calcResult.value ?? 0;
      setAmountExpr(amountToCalcExpr(val));
    }
    setActiveBottomPanel('none');
  };

  const dismissCalculatorIfOpen = () => {
    if (activeBottomPanel === 'none') return;
    if (
      activeBottomPanel === 'calculator' &&
      !calcResult.error &&
      calcResult.hasOperator
    ) {
      const val = calcResult.value ?? 0;
      setAmountExpr(amountToCalcExpr(val));
    }
    setActiveBottomPanel('none');
  };

  const handleToggleCategoryPicker = () => {
    triggerSubtleFeedback(8);
    Keyboard.dismiss();
    if (activeBottomPanel === 'category') {
      setActiveBottomPanel('none');
      return;
    }
    if (
      activeBottomPanel === 'calculator' &&
      !calcResult.error &&
      calcResult.hasOperator
    ) {
      const val = calcResult.value ?? 0;
      setAmountExpr(amountToCalcExpr(val));
    }
    setActiveBottomPanel('category');
  };

  const focusCategoryInput = () => {
    triggerSubtleFeedback(14);
    Keyboard.dismiss();
    setActiveBottomPanel('category');
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, categorySectionYRef.current - 8),
        animated: true,
      });
    });
  };

  const focusWalletInput = () => {
    triggerSubtleFeedback(10);
    Keyboard.dismiss();
    setActiveBottomPanel('wallet');
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, walletSectionYRef.current - 8),
        animated: true,
      });
    });
  };

  const handleSelectCategory = (nextCategoryId: string) => {
    setCategoryError(null);
    if (nextCategoryId !== categoryId) {
      setCategoryId(nextCategoryId);
      setSubCategoryId('');
    }
  };

  const handleSelectSourceWallet = (nextId: string) => {
    dismissCalculatorIfOpen();
    if (type === 'transfer' && nextId === toWalletId) {
      const fallback =
        walletId && walletId !== nextId
          ? walletId
          : wallets.find((w) => w.id !== nextId)?.id ?? '';
      setToWalletId(fallback);
    }
    setWalletId(nextId);
  };

  const handleSelectTargetWallet = (nextId: string) => {
    dismissCalculatorIfOpen();
    if (nextId === walletId) {
      const fallback =
        toWalletId && toWalletId !== nextId
          ? toWalletId
          : wallets.find((w) => w.id !== nextId)?.id ?? '';
      setWalletId(fallback);
    }
    setToWalletId(nextId);
  };

  const handleSwapWallets = () => {
    triggerSubtleFeedback(8);
    dismissCalculatorIfOpen();
    if (!walletId || !toWalletId) return;
    setWalletId(toWalletId);
    setToWalletId(walletId);
  };

  const handleToggleWalletPicker = (target: 'single' | 'source' | 'target') => {
    triggerSubtleFeedback(8);
    Keyboard.dismiss();
    const nextPanel =
      target === 'single' ? 'wallet' : target === 'source' ? 'wallet-source' : 'wallet-target';
    if (activeBottomPanel === nextPanel) {
      setActiveBottomPanel('none');
      return;
    }
    if (
      activeBottomPanel === 'calculator' &&
      !calcResult.error &&
      calcResult.hasOperator
    ) {
      const val = calcResult.value ?? 0;
      setAmountExpr(val > 0 ? String(val) : '');
    }
    setActiveBottomPanel(nextPanel);
  };

  const showWarning = (title: string, message: string) => {
    Keyboard.dismiss();
    setDialog({ title, message, tone: 'warning' });
  };

  const hasConflictingPreviousTransferTarget = (
    nextType: TransactionType,
    nextToWalletId: string,
    cleanDate: string,
  ): boolean => {
    if (
      !initialTransaction ||
      initialTransaction.type !== 'transfer' ||
      initialTransaction.date > todayIso ||
      !initialTransaction.toWalletId
    ) {
      return false;
    }

    const oldTargetId = initialTransaction.toWalletId;
    const removedFromOldTarget =
      nextType !== 'transfer' || cleanDate > todayIso || nextToWalletId !== oldTargetId;
    if (!removedFromOldTarget) return false;

    const oldTargetWallet = wallets.find((w) => w.id === oldTargetId);
    const currentOldTargetBal =
      walletBalances?.get(oldTargetId) ?? oldTargetWallet?.initialBalance ?? 0;
    const nextOldTargetBal = effectiveBalances.get(oldTargetId) ?? 0;

    if (nextOldTargetBal < 0 && currentOldTargetBal >= 0) {
      const oldTargetName = oldTargetWallet
        ? getLocalizedWalletName(oldTargetWallet, language)
        : tr('dompet tujuan sebelumnya', 'previous destination wallet');
      showWarning(
        tr('Saldo Dompet Akan Minus', 'Wallet Balance Would Go Negative'),
        tr(
          `Perubahan transaksi ini akan membuat saldo "${oldTargetName}" menjadi minus (${formatRupiah(nextOldTargetBal)}).`,
          `This transaction change would make "${oldTargetName}" balance negative (${formatRupiah(nextOldTargetBal)}).`,
        ),
      );
      return true;
    }
    return false;
  };

  const handleSubmit = () => {
    if (calcResult.error) {
      setAmountError(calcResult.error);
      focusAmountInput();
      return;
    }
    const amount = calcResult.value ?? 0;
    if (!amount || amount <= 0) {
      setAmountError(
        tr(
          'Nominal belum diisi. Masukkan nominal lebih dari 0.',
          'Amount is required. Enter an amount greater than 0.',
        ),
      );
      focusAmountInput();
      return;
    }
    setAmountError(null);
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(date.trim()) ? date.trim() : getTodayIsoDate();

    if (hasConflictingPreviousTransferTarget(type, toWalletId, cleanDate)) {
      return;
    }

    if (type === 'transfer') {
      if (wallets.length < 2) {
        showWarning(
          tr('Dompet Belum Cukup', 'Not Enough Wallets'),
          tr(
            'Tambahkan minimal 2 dompet di tab Dompet untuk melakukan transfer.',
            'Add at least 2 wallets in Manage Wallets to make a transfer.',
          ),
        );
        return;
      }
      if (!walletId || !toWalletId || walletId === toWalletId) {
        showWarning(
          tr('Dompet Tidak Valid', 'Invalid Wallet Selection'),
          tr(
            'Pilih dompet asal dan dompet tujuan yang berbeda.',
            'Choose different source and destination wallets.',
          ),
        );
        return;
      }

      const sourceWallet = wallets.find((w) => w.id === walletId);
      const targetWallet = wallets.find((w) => w.id === toWalletId);
      const effectiveSourceBal = effectiveBalances.get(walletId) ?? 0;
      const effectiveTargetBal = effectiveBalances.get(toWalletId) ?? 0;
      const nextSourceBal = roundCents(effectiveSourceBal - amount);
      const nextTargetBal = roundCents(effectiveTargetBal + amount);

      if (cleanDate <= todayIso) {
        if (nextSourceBal < 0) {
          const sourceName = sourceWallet
            ? getLocalizedWalletName(sourceWallet, language)
            : tr('dompet asal', 'source wallet');
          showWarning(
            tr('Saldo Dompet Tidak Cukup', 'Insufficient Wallet Balance'),
            tr(
              `Saldo "${sourceName}" saat ini ${formatRupiah(effectiveSourceBal)}. Transfer tidak boleh membuat saldo dompet menjadi minus.`,
              `"${sourceName}" currently has ${formatRupiah(effectiveSourceBal)}. Transfers cannot make a wallet balance negative.`,
            ),
          );
          return;
        }

        const currentTargetBal = walletBalances?.get(toWalletId) ?? targetWallet?.initialBalance ?? 0;
        if (nextTargetBal < 0 && currentTargetBal >= 0) {
          const targetName = targetWallet
            ? getLocalizedWalletName(targetWallet, language)
            : tr('dompet tujuan', 'destination wallet');
          showWarning(
            tr('Saldo Dompet Akan Minus', 'Wallet Balance Would Go Negative'),
            tr(
              `Perubahan transfer ini akan membuat saldo "${targetName}" menjadi minus (${formatRupiah(nextTargetBal)}).`,
              `This transfer change would make "${targetName}" balance negative (${formatRupiah(nextTargetBal)}).`,
            ),
          );
          return;
        }
      }

      onSave(
        {
          amount,
          type: 'transfer',
          categoryId: '',
          walletId,
          toWalletId,
          date: cleanDate,
          note: note.trim(),
        },
        isEditing ? initialTransaction?.id : undefined,
      );
      onClose();
      return;
    }

    if (!categoryId) {
      setCategoryError(
        tr('Kategori belum dipilih. Pilih kategori terlebih dahulu.', 'Category is required. Please choose a category.'),
      );
      focusCategoryInput();
      return;
    }
    if (!walletId) {
      showWarning(
        tr('Data Belum Lengkap', 'Incomplete Data'),
        tr('Pilih dompet terlebih dahulu.', 'Please select a wallet first.'),
      );
      return;
    }
    setCategoryError(null);

    onSave(
      {
        amount,
        type,
        categoryId,
        subCategoryId: subCategoryId || undefined,
        walletId,
        date: cleanDate,
        note: note.trim(),
      },
      isEditing ? initialTransaction?.id : undefined,
    );
    onClose();
  };

  const yesterdayIso = getOffsetIsoDate(-1);
  const parsedAmount = calcResult.value ?? 0;
  const hasAmount = amountExpr.length > 0;
  const hasValidAmount = !calcResult.error && parsedAmount > 0;

  const getFooterAction = (): {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
  } => {
    if (isEditing) {
      return {
        label: tr('Simpan Perubahan', 'Save Changes'),
        icon: 'checkmark-circle-outline',
        onPress: () => {
          Keyboard.dismiss();
          handleSubmit();
        },
      };
    }

    if (type === 'transfer') {
      if (calculatorVisible) {
        return {
          label: tr('Lanjutkan', 'Continue'),
          icon: 'arrow-forward-outline',
          onPress: () => {
            Keyboard.dismiss();
            if (calcResult.error) {
              setAmountError(calcResult.error);
              focusAmountInput();
              return;
            }
            const amount = calcResult.value ?? 0;
            if (!amount || amount <= 0) {
              setAmountError(
                tr(
                  'Nominal belum diisi. Masukkan nominal lebih dari 0.',
                  'Amount is required. Enter an amount greater than 0.',
                ),
              );
              focusAmountInput();
              return;
            }
            setAmountError(null);
            if (calcResult.hasOperator) {
              setAmountExpr(amountToCalcExpr(amount));
            }
            setActiveBottomPanel('none');
          },
        };
      }
      return {
        label: tr('Simpan Transaksi', 'Save Transaction'),
        icon: 'checkmark-circle-outline',
        onPress: () => {
          Keyboard.dismiss();
          handleSubmit();
        },
      };
    }

    const shouldAdvanceFromAmount =
      calculatorVisible || (!hasValidAmount && !walletPickerVisible);
    if (shouldAdvanceFromAmount) {
      return {
        label: tr('Lanjutkan', 'Continue'),
        icon: 'arrow-forward-outline',
        onPress: () => {
          Keyboard.dismiss();
          if (calcResult.error) {
            setAmountError(calcResult.error);
            focusAmountInput();
            return;
          }
          const amount = calcResult.value ?? 0;
          if (!amount || amount <= 0) {
            setAmountError(
              tr(
                'Nominal belum diisi. Masukkan nominal lebih dari 0.',
                'Amount is required. Enter an amount greater than 0.',
              ),
            );
            focusAmountInput();
            return;
          }
          setAmountError(null);
          if (calcResult.hasOperator) {
            setAmountExpr(amountToCalcExpr(amount));
          }
          focusCategoryInput();
        },
      };
    }

    const shouldAdvanceFromCategory = categoryPickerVisible || !categoryId;
    if (shouldAdvanceFromCategory) {
      return {
        label: tr('Lanjutkan', 'Continue'),
        icon: 'arrow-forward-outline',
        onPress: () => {
          Keyboard.dismiss();
          if (!hasValidAmount) {
            setAmountError(
              calcResult.error ??
                tr(
                  'Nominal belum diisi. Masukkan nominal lebih dari 0.',
                  'Amount is required. Enter an amount greater than 0.',
                ),
            );
            focusAmountInput();
            return;
          }
          if (!categoryId) {
            setCategoryError(
              tr(
                'Kategori belum dipilih. Pilih kategori terlebih dahulu.',
                'Category is required. Please choose a category.',
              ),
            );
            focusCategoryInput();
            return;
          }
          setCategoryError(null);
          focusWalletInput();
        },
      };
    }

    return {
      label: tr('Simpan Transaksi', 'Save Transaction'),
      icon: 'checkmark-circle-outline',
      onPress: () => {
        Keyboard.dismiss();
        handleSubmit();
      },
    };
  };

  const footerAction = getFooterAction();
  const sourceWallet = wallets.find((w) => w.id === walletId);
  const targetWallet = wallets.find((w) => w.id === toWalletId);
  const effectiveSourceBalance = effectiveBalances.get(walletId) ?? 0;
  const effectiveTargetBalance = effectiveBalances.get(toWalletId) ?? 0;
  const isScheduledDate = date > todayIso;
  const transferInsufficient =
    type === 'transfer' &&
    !isScheduledDate &&
    parsedAmount > 0 &&
    roundCents(effectiveSourceBalance - parsedAmount) < 0;

  const resolvedBudgetRange = useMemo(
    () => budgetPeriodRange ?? getPeriodRange(getCurrentPeriodKey(1), 1),
    [budgetPeriodRange],
  );

  const categoryBudgetHint = useMemo(() => {
    if (type !== 'expense' || !selectedCategory) return null;
    const budget = selectedCategory.monthlyBudget ?? 0;
    if (!Number.isFinite(budget) || budget <= 0) return null;

    let spentInPeriod = 0;
    for (const tx of transactions) {
      if (tx.type !== 'expense') continue;
      if (tx.categoryId !== selectedCategory.id) continue;
      if (tx.date > todayIso) continue;
      if (tx.date < resolvedBudgetRange.startDate || tx.date > resolvedBudgetRange.endDate) {
        continue;
      }
      if (isEditing && initialTransaction && tx.id === initialTransaction.id) {
        continue;
      }
      spentInPeriod += tx.amount;
    }

    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(date.trim()) ? date.trim() : todayIso;
    const affectsCurrentPeriod =
      cleanDate <= todayIso &&
      cleanDate >= resolvedBudgetRange.startDate &&
      cleanDate <= resolvedBudgetRange.endDate;

    const remainingBefore = roundCents(budget - spentInPeriod);
    const projectedRemaining = affectsCurrentPeriod
      ? roundCents(remainingBefore - parsedAmount)
      : remainingBefore;
    const projectedSpent = roundCents(budget - projectedRemaining);
    const projectedPct = budget > 0 ? (projectedSpent / budget) * 100 : 0;
    const status = getBudgetStatus(projectedPct);
    const barColor = getBudgetBarColor(status, colors);

    const selectedCatName = getLocalizedCategoryName(selectedCategory, language);
    let text: string;
    if (hideBalances) {
      text = tr(
        `Sisa anggaran ${selectedCatName}: ${maskedCurrency}`,
        `Remaining ${selectedCatName} budget: ${maskedCurrency}`,
      );
    } else if (projectedRemaining < 0) {
      text = tr(
        `Melebihi anggaran ${selectedCatName} sebesar ${formatRupiah(Math.abs(projectedRemaining))} (batas ${formatRupiah(budget)})`,
        `Exceeds ${selectedCatName} budget by ${formatRupiah(Math.abs(projectedRemaining))} (limit ${formatRupiah(budget)})`,
      );
    } else if (affectsCurrentPeriod && parsedAmount > 0) {
      text = tr(
        `Sisa anggaran ${selectedCatName} setelah transaksi: ${formatRupiah(projectedRemaining)}`,
        `Remaining ${selectedCatName} budget after transaction: ${formatRupiah(projectedRemaining)}`,
      );
    } else {
      text = tr(
        `Sisa anggaran ${selectedCatName}: ${formatRupiah(remainingBefore)} dari ${formatRupiah(budget)}`,
        `Remaining ${selectedCatName} budget: ${formatRupiah(remainingBefore)} of ${formatRupiah(budget)}`,
      );
    }

    return { text, status, barColor };
  }, [
    type,
    selectedCategory,
    transactions,
    todayIso,
    resolvedBudgetRange,
    isEditing,
    initialTransaction,
    date,
    parsedAmount,
    colors,
    hideBalances,
    currency,
    maskedCurrency,
    language,
    tr,
  ]);

  const noteSuggestions = useMemo(() => {
    if (isEditing) return [];
    const query = note.trim().toLowerCase();
    if (query.length < 2 || transactions.length === 0) return [];

    const seen = new Set<string>();
    const results: Transaction[] = [];
    for (const tx of transactions) {
      const cleanNote = tx.note.trim();
      if (!cleanNote || !cleanNote.toLowerCase().includes(query)) continue;
      if (
        cleanNote === note.trim() &&
        tx.type === type &&
        tx.amount === parsedAmount &&
        tx.walletId === walletId &&
        (tx.type === 'transfer' || tx.categoryId === categoryId)
      ) {
        continue;
      }
      const dedupeKey = `${tx.type}|${cleanNote.toLowerCase()}|${tx.categoryId}|${tx.amount}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      results.push(tx);
      if (results.length >= 3) break;
    }
    return results;
  }, [isEditing, note, transactions, type, parsedAmount, walletId, categoryId]);

  const handleApplySuggestion = (tx: Transaction) => {
    Keyboard.dismiss();
    setActiveBottomPanel('none');
    setAmountError(null);
    setType(tx.type);
    setAmountExpr(amountToCalcExpr(tx.amount));
    setNote(tx.note.trim());

    if (wallets.some((w) => w.id === tx.walletId)) {
      setWalletId(tx.walletId);
    }
    if (tx.type === 'transfer') {
      if (tx.toWalletId && wallets.some((w) => w.id === tx.toWalletId)) {
        setToWalletId(tx.toWalletId);
      }
      return;
    }

    const matchedCategory = categories.find((c) => c.id === tx.categoryId && c.type === tx.type);
    if (matchedCategory) {
      setCategoryError(null);
      setCategoryId(matchedCategory.id);
      const hasSub =
        tx.subCategoryId &&
        matchedCategory.subCategories?.some((sub) => sub.id === tx.subCategoryId);
      setSubCategoryId(hasSub ? tx.subCategoryId! : '');
    }
  };

  const handleDuplicateFromEdit = () => {
    Keyboard.dismiss();
    setActiveBottomPanel('none');
    setIsDuplicating(true);
    setDate(todayIso);
  };

  const handleOpenDatePicker = () => {
    Keyboard.dismiss();
    setActiveBottomPanel('none');
    setDatePickerVisible(true);
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      onRequestClose={() => {
        if (dialog) {
          setDialog(null);
        } else if (datePickerVisible) {
          setDatePickerVisible(false);
        } else if (calculatorVisible) {
          handleCalculatorDone();
        } else if (
          categoryPickerVisible ||
          walletPickerVisible ||
          walletSourcePickerVisible ||
          walletTargetPickerVisible
        ) {
          setActiveBottomPanel('none');
        } else {
          onClose();
        }
      }}
      title={isEditing ? tr('Edit Transaksi', 'Edit Transaction') : tr('Catat Transaksi', 'Add Transaction')}
      subtitle={
        isDuplicating
          ? tr('Salin sebagai transaksi baru', 'Copy as new transaction')
          : type === 'transfer'
            ? tr('Pindah saldo antar dompet', 'Move balance between wallets')
            : type === 'income'
              ? tr('Catat pemasukan baru', 'Record new income')
              : tr('Catat pengeluaran baru', 'Record new expense')
      }
      headerRight={
        isEditing ? (
          <Pressable
            style={styles.duplicateHeaderBtn}
            onPress={handleDuplicateFromEdit}
            hitSlop={6}
            accessibilityLabel={tr('Catat lagi sebagai transaksi baru', 'Duplicate as new transaction')}
          >
            <Ionicons name="copy-outline" size={14} color={colors.primary} />
            <Text style={styles.duplicateHeaderText}>{tr('Catat Lagi', 'Duplicate')}</Text>
          </Pressable>
        ) : undefined
      }
      icon={
        type === 'transfer'
          ? 'swap-horizontal-outline'
          : type === 'income'
            ? 'arrow-down-circle-outline'
            : 'arrow-up-circle-outline'
      }
      iconColor={
        type === 'transfer'
          ? colors.primary
          : type === 'income'
            ? colors.income
            : colors.expense
      }
      iconBackgroundColor={
        type === 'transfer'
          ? colors.primaryLight
          : type === 'income'
            ? colors.incomeBg
            : colors.expenseBg
      }
      maxHeight="92%"
      footer={
        <BottomSheetSaveButton
          label={footerAction.label}
          icon={footerAction.icon}
          onPress={footerAction.onPress}
        />
      }
      overlays={
        <>
          {datePickerVisible ? (
            <CalendarPickerOverlay
              value={date}
              onSelect={setDate}
              onClose={() => setDatePickerVisible(false)}
            />
          ) : null}
          {dialog ? <AppDialogOverlay dialog={dialog} onClose={() => setDialog(null)} /> : null}
        </>
      }
    >
      <BottomSheetScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
            <View style={styles.typeToggle}>
              <Pressable
                style={[styles.typeBtn, type === 'expense' && styles.typeBtnExpense]}
                onPress={() => {
                  if (walletSourcePickerVisible || walletTargetPickerVisible) {
                    setActiveBottomPanel('none');
                  }
                  setType('expense');
                }}
              >
                <Text style={[styles.typeText, type === 'expense' && styles.typeTextActive]}>
                  {tr('Pengeluaran', 'Expense')}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.typeBtn, type === 'income' && styles.typeBtnIncome]}
                onPress={() => {
                  if (walletSourcePickerVisible || walletTargetPickerVisible) {
                    setActiveBottomPanel('none');
                  }
                  setType('income');
                }}
              >
                <Text style={[styles.typeText, type === 'income' && styles.typeTextActive]}>
                  {tr('Pemasukan', 'Income')}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.typeBtn, type === 'transfer' && styles.typeBtnTransfer]}
                onPress={() => {
                  if (categoryPickerVisible) setActiveBottomPanel('none');
                  setType('transfer');
                }}
              >
                <Text style={[styles.typeText, type === 'transfer' && styles.typeTextActive]}>
                  Transfer
                </Text>
              </Pressable>
            </View>

            <View
              onLayout={(e) => {
                amountSectionYRef.current = e.nativeEvent.layout.y;
              }}
            >
              <Text style={styles.fieldLabel}>
                {tr(`Nominal (${currency.symbol})`, `Amount (${currency.symbol})`)}
              </Text>
              <Pressable
                style={[
                  styles.amountInputWrap,
                  calculatorVisible && styles.amountInputWrapActive,
                  amountError ? styles.amountInputWrapError : null,
                ]}
                onPress={handleOpenCalculator}
                accessibilityLabel={tr('Masukkan nominal dengan kalkulator', 'Enter amount with calculator')}
              >
                <View style={styles.amountDisplayCol}>
                  <Text
                    style={[
                      styles.amountDisplayText,
                      !hasAmount && styles.amountPlaceholderText,
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {hasAmount
                      ? formattedExpr
                      : currency.decimalDigits > 0
                        ? `${tr('Contoh', 'Example')}: ${formatNominal(12.5)} + ${formatNominal(8.49)}`
                        : `${tr('Contoh', 'Example')}: ${formatNominal(10000)} + ${formatNominal(5000)}`}
                  </Text>
                  {calcResult.hasOperator ? (
                    <Text
                      style={[
                        styles.calcPreviewText,
                        calcResult.error ? styles.calcPreviewError : null,
                      ]}
                      numberOfLines={1}
                    >
                      {calcResult.error ? calcResult.error : `= ${formatRupiah(parsedAmount)}`}
                    </Text>
                  ) : null}
                </View>
                {hasAmount ? (
                  <Pressable
                    style={styles.clearAmountBtn}
                    onPress={handlePressClear}
                    hitSlop={8}
                    accessibilityLabel={tr('Hapus nominal', 'Clear amount')}
                  >
                    <Ionicons name="close-circle" size={20} color={colors.textMuted} />
                  </Pressable>
                ) : (
                  <Ionicons
                    name="calculator-outline"
                    size={20}
                    color={
                      amountError
                        ? colors.expense
                        : calculatorVisible
                          ? colors.primary
                          : colors.textMuted
                    }
                  />
                )}
              </Pressable>
              {amountError ? (
                <Pressable
                  style={styles.amountErrorRow}
                  onPress={focusAmountInput}
                  accessibilityRole="button"
                  accessibilityLabel={tr('Isi nominal transaksi', 'Enter transaction amount')}
                >
                  <View style={styles.amountErrorLeft}>
                    <Ionicons name="alert-circle-outline" size={15} color={colors.expense} />
                    <Text style={styles.amountErrorText}>{amountError}</Text>
                  </View>
                  {!calculatorVisible ? (
                    <Text style={styles.amountErrorAction}>{tr('Isi nominal', 'Enter amount')}</Text>
                  ) : null}
                </Pressable>
              ) : null}
            </View>

            {type !== 'transfer' ? (
              <>
                <View
                  onLayout={(e) => {
                    categorySectionYRef.current = e.nativeEvent.layout.y;
                  }}
                >
                  <Text style={styles.fieldLabel}>{tr('Kategori', 'Category')}</Text>
                  <Pressable
                    style={[
                      styles.categorySelectBtn,
                      categoryPickerVisible && styles.categorySelectBtnActive,
                      categoryError ? styles.amountInputWrapError : null,
                    ]}
                    onPress={handleToggleCategoryPicker}
                    accessibilityRole="button"
                    accessibilityLabel={tr('Pilih kategori dan sub-kategori', 'Select category and subcategory')}
                  >
                    <View
                      style={[
                        styles.categorySelectIconBox,
                        {
                          backgroundColor: selectedCategory
                            ? `${selectedCategory.color}18`
                            : colors.surface,
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          (selectedCategory?.icon as keyof typeof Ionicons.glyphMap) ||
                          'pricetag-outline'
                        }
                        size={17}
                        color={
                          selectedCategory?.color ||
                          (categoryError ? colors.expense : colors.textMuted)
                        }
                      />
                    </View>
                    <View style={styles.categorySelectTextWrap}>
                      <Text
                        style={[
                          styles.categorySelectTitle,
                          !selectedCategory && styles.categorySelectPlaceholder,
                        ]}
                        numberOfLines={1}
                      >
                        {selectedCategory
                          ? getLocalizedCategoryName(selectedCategory, language)
                          : tr('Pilih Kategori', 'Select Category')}
                      </Text>
                      {activeSubCategoriesEnabled && selectedSubCategory ? (
                        <Text style={styles.categorySelectSub} numberOfLines={1}>
                          {getLocalizedSubCategoryName(selectedSubCategory, language)}
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons
                      name={categoryPickerVisible ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={
                        categoryError
                          ? colors.expense
                          : categoryPickerVisible
                            ? colors.primary
                            : colors.textMuted
                      }
                    />
                  </Pressable>
                  {categoryError ? (
                    <Pressable
                      style={styles.amountErrorRow}
                      onPress={focusCategoryInput}
                      accessibilityRole="button"
                      accessibilityLabel={tr('Pilih kategori transaksi', 'Select transaction category')}
                    >
                      <View style={styles.amountErrorLeft}>
                        <Ionicons name="alert-circle-outline" size={15} color={colors.expense} />
                        <Text style={styles.amountErrorText}>{categoryError}</Text>
                      </View>
                      {!categoryPickerVisible ? (
                        <Text style={styles.amountErrorAction}>
                          {tr('Pilih kategori', 'Choose category')}
                        </Text>
                      ) : null}
                    </Pressable>
                  ) : null}
                </View>

                {categoryBudgetHint ? (
                  <View style={styles.budgetHintRow}>
                    <Ionicons
                      name={
                        categoryBudgetHint.status === 'over'
                          ? 'alert-circle-outline'
                          : categoryBudgetHint.status === 'warning'
                            ? 'warning-outline'
                            : 'pie-chart-outline'
                      }
                      size={14}
                      color={
                        categoryBudgetHint.status === 'safe'
                          ? colors.textMuted
                          : categoryBudgetHint.barColor
                      }
                    />
                    <Text
                      style={[
                        styles.budgetHintText,
                        categoryBudgetHint.status === 'warning' && styles.budgetHintWarning,
                        categoryBudgetHint.status === 'over' && styles.budgetHintOver,
                      ]}
                    >
                      {categoryBudgetHint.text}
                    </Text>
                  </View>
                ) : null}

                <View
                  onLayout={(e) => {
                    walletSectionYRef.current = e.nativeEvent.layout.y;
                  }}
                >
                  <Text style={styles.fieldLabel}>{tr('Dompet', 'Wallet')}</Text>
                  <Pressable
                  style={[
                    styles.categorySelectBtn,
                    walletPickerVisible && styles.categorySelectBtnActive,
                    transferInsufficient && styles.amountInputWrapError,
                  ]}
                  onPress={() => handleToggleWalletPicker('single')}
                  accessibilityRole="button"
                  accessibilityLabel={tr('Pilih dompet', 'Select wallet')}
                >
                  <View
                    style={[
                      styles.categorySelectIconBox,
                      {
                        backgroundColor: sourceWallet ? colors.primaryLight : colors.surface,
                      },
                    ]}
                  >
                    <Ionicons
                      name={
                        (sourceWallet?.icon as keyof typeof Ionicons.glyphMap) || 'wallet-outline'
                      }
                      size={17}
                      color={sourceWallet ? colors.primary : colors.textMuted}
                    />
                  </View>
                  <View style={styles.categorySelectTextWrap}>
                    <Text
                      style={[
                        styles.categorySelectTitle,
                        !sourceWallet && styles.categorySelectPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {sourceWallet
                        ? getLocalizedWalletName(sourceWallet, language)
                        : tr('Pilih Dompet', 'Select Wallet')}
                    </Text>
                    {sourceWallet ? (
                      <Text
                        style={[
                          styles.walletSelectBalancePill,
                          transferInsufficient && styles.walletSelectBalancePillError,
                        ]}
                        numberOfLines={1}
                      >
                        {hideBalances ? maskedCurrency : formatRupiah(effectiveSourceBalance)}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons
                    name={walletPickerVisible ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={walletPickerVisible ? colors.primary : colors.textMuted}
                  />
                </Pressable>
                {sourceWallet && transferInsufficient ? (
                  <Text style={[styles.balanceHint, styles.balanceHintError]}>
                    {tr(
                      `Saldo ${getLocalizedWalletName(sourceWallet, language)} tidak mencukupi (tersedia ${hideBalances ? maskedCurrency : formatRupiah(effectiveSourceBalance)})`,
                      `${getLocalizedWalletName(sourceWallet, language)} has insufficient balance (available ${hideBalances ? maskedCurrency : formatRupiah(effectiveSourceBalance)})`,
                    )}
                  </Text>
                ) : null}
                </View>
              </>
            ) : wallets.length < 2 ? (
              <View style={styles.transferNotice}>
                <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
                <Text style={styles.transferNoticeText}>
                  {tr(
                    'Tambahkan minimal 2 dompet di tab Dompet untuk memindahkan saldo antar dompet.',
                    'Add at least 2 wallets in Manage Wallets to transfer balances between wallets.',
                  )}
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.transferCard}>
                  <Text style={styles.transferEyebrow}>{tr('Transfer Antar Dompet', 'Wallet Transfer')}</Text>
                  <View style={styles.transferRangeRow}>
                    <Pressable
                      style={[
                        styles.transferWalletBtn,
                        walletSourcePickerVisible && styles.transferWalletBtnActive,
                        transferInsufficient && styles.transferWalletBtnError,
                      ]}
                      onPress={() => handleToggleWalletPicker('source')}
                      accessibilityRole="button"
                      accessibilityLabel={tr('Pilih dompet asal', 'Select source wallet')}
                    >
                      <Text style={styles.transferWalletLabel}>{tr('Dari Dompet', 'From Wallet')}</Text>
                      <View style={styles.transferWalletValueRow}>
                        <Ionicons
                          name={
                            (sourceWallet?.icon as keyof typeof Ionicons.glyphMap) ||
                            'wallet-outline'
                          }
                          size={15}
                          color={colors.primary}
                        />
                        <Text style={styles.transferWalletName} numberOfLines={1}>
                          {sourceWallet
                            ? getLocalizedWalletName(sourceWallet, language)
                            : tr('Pilih', 'Select')}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.transferWalletBalance,
                          transferInsufficient && styles.balanceHintError,
                        ]}
                        numberOfLines={1}
                      >
                        {hideBalances ? maskedCurrency : formatRupiah(effectiveSourceBalance)}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={styles.transferSwapIconBtn}
                      onPress={handleSwapWallets}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={tr('Tukar dompet asal dan tujuan', 'Swap source and destination wallets')}
                    >
                      <Ionicons name="swap-horizontal" size={16} color={colors.primary} />
                    </Pressable>

                    <Pressable
                      style={[
                        styles.transferWalletBtn,
                        walletTargetPickerVisible && styles.transferWalletBtnActive,
                      ]}
                      onPress={() => handleToggleWalletPicker('target')}
                      accessibilityRole="button"
                      accessibilityLabel={tr('Pilih dompet tujuan', 'Select destination wallet')}
                    >
                      <Text style={styles.transferWalletLabel}>{tr('Ke Dompet', 'To Wallet')}</Text>
                      <View style={styles.transferWalletValueRow}>
                        <Ionicons
                          name={
                            (targetWallet?.icon as keyof typeof Ionicons.glyphMap) ||
                            'wallet-outline'
                          }
                          size={15}
                          color={colors.primary}
                        />
                        <Text style={styles.transferWalletName} numberOfLines={1}>
                          {targetWallet
                            ? getLocalizedWalletName(targetWallet, language)
                            : tr('Pilih', 'Select')}
                        </Text>
                      </View>
                      <Text style={styles.transferWalletBalance} numberOfLines={1}>
                        {hideBalances ? maskedCurrency : formatRupiah(effectiveTargetBalance)}
                      </Text>
                    </Pressable>
                  </View>

                  {walletSourcePickerVisible || walletTargetPickerVisible ? (
                    <WalletPickerPanel
                      title={
                        walletSourcePickerVisible
                          ? tr('Pilih Dompet Asal', 'Select Source Wallet')
                          : tr('Pilih Dompet Tujuan', 'Select Destination Wallet')
                      }
                      wallets={wallets}
                      selectedWalletId={walletSourcePickerVisible ? walletId : toWalletId}
                      oppositeWalletId={walletSourcePickerVisible ? toWalletId : walletId}
                      oppositeLabel={
                        walletSourcePickerVisible
                          ? tr('Tujuan', 'Target')
                          : tr('Asal', 'Source')
                      }
                      balances={effectiveBalances}
                      hideBalances={hideBalances}
                      onSelectWallet={
                        walletSourcePickerVisible
                          ? handleSelectSourceWallet
                          : handleSelectTargetWallet
                      }
                      onDone={() => setActiveBottomPanel('none')}
                    />
                  ) : null}
                </View>
                {sourceWallet && transferInsufficient ? (
                  <Text style={[styles.balanceHint, styles.balanceHintError]}>
                    {tr(
                      `Saldo ${getLocalizedWalletName(sourceWallet, language)} tidak mencukupi (tersedia ${hideBalances ? maskedCurrency : formatRupiah(effectiveSourceBalance)})`,
                      `${getLocalizedWalletName(sourceWallet, language)} has insufficient balance (available ${hideBalances ? maskedCurrency : formatRupiah(effectiveSourceBalance)})`,
                    )}
                  </Text>
                ) : null}
              </>
            )}

            <Text style={styles.fieldLabel}>{tr('Tanggal', 'Date')}</Text>
            <View style={styles.dateSingleRow}>
              <Pressable
                style={styles.datePickerCompactBtn}
                onPress={handleOpenDatePicker}
                accessibilityLabel={tr('Pilih tanggal dari kalender', 'Pick date from calendar')}
              >
                <Ionicons name="calendar-outline" size={16} color={colors.primary} />
                <Text
                  style={styles.datePickerText}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {formatDateShort(date)}
                </Text>
                <Ionicons name="chevron-down" size={15} color={colors.textMuted} />
              </Pressable>
              <View style={styles.quickDateRow}>
                <Pressable
                  style={[styles.quickDateChip, date === todayIso && styles.quickDateChipSelected]}
                  onPress={() => {
                    dismissCalculatorIfOpen();
                    setDate(todayIso);
                  }}
                >
                  <Text
                    style={[
                      styles.quickDateText,
                      date === todayIso && styles.quickDateTextSelected,
                    ]}
                  >
                    {tr('Hari Ini', 'Today')}
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.quickDateChip,
                    date === yesterdayIso && styles.quickDateChipSelected,
                  ]}
                  onPress={() => {
                    dismissCalculatorIfOpen();
                    setDate(yesterdayIso);
                  }}
                >
                  <Text
                    style={[
                      styles.quickDateText,
                      date === yesterdayIso && styles.quickDateTextSelected,
                    ]}
                  >
                    {tr('Kemarin', 'Yesterday')}
                  </Text>
                </Pressable>
              </View>
            </View>

            {isScheduledDate ? (
              <View style={styles.scheduledNotice}>
                <Ionicons name="time-outline" size={16} color={colors.primary} />
                <Text style={styles.scheduledNoticeText}>
                  {tr(
                    'Tanggal mendatang: transaksi berstatus terjadwal dan saldo dompet baru akan berubah otomatis saat tanggalnya tiba.',
                    'Future date: this transaction is marked as scheduled and wallet balance will update automatically when that date arrives.',
                  )}
                </Text>
              </View>
            ) : null}

            <Text style={styles.fieldLabel}>{tr('Catatan (Opsional)', 'Note (Optional)')}</Text>
            {noteSuggestions.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.suggestionRow}
                style={styles.suggestionScroll}
              >
                {noteSuggestions.map((tx) => {
                  const cat =
                    tx.type === 'transfer'
                      ? undefined
                      : categories.find((c) => c.id === tx.categoryId);
                  const labelPrefix =
                    tx.type === 'transfer'
                      ? 'Transfer'
                      : cat
                        ? getLocalizedCategoryName(cat, language)
                        : tr('Transaksi', 'Transaction');
                  return (
                    <Pressable
                      key={tx.id}
                      style={styles.suggestionChip}
                      onPress={() => handleApplySuggestion(tx)}
                    >
                      <Ionicons name="sparkles-outline" size={13} color={colors.primary} />
                      <Text style={styles.suggestionText} numberOfLines={1}>
                        {tx.note.trim()} • {labelPrefix}
                        {hideBalances ? '' : ` • ${formatRupiah(tx.amount)}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
            <TextInput
              style={styles.input}
              value={note}
              onChangeText={setNote}
              returnKeyType="done"
              onSubmitEditing={() => Keyboard.dismiss()}
              onFocus={() => {
                setActiveBottomPanel('none');
                setTimeout(() => {
                  scrollViewRef.current?.scrollToEnd({ animated: true });
                }, 120);
              }}
              placeholder={
                type === 'transfer'
                  ? tr('Contoh: Tarik tunai ATM / Top-up e-wallet', 'Example: ATM withdrawal / E-wallet top-up')
                  : tr('Contoh: Makan siang', 'Example: Lunch')
              }
              placeholderTextColor={colors.textMuted}
            />
          </BottomSheetScrollView>

          {calculatorVisible ? (
            <AmountCalculatorKeypad
              hasOperator={calcResult.hasOperator}
              onPressDigit={handlePressDigit}
              onPressOperator={handlePressOperator}
              onPressBackspace={handlePressBackspace}
              onPressClear={handlePressClear}
              onPressEquals={handlePressEquals}
              onPressDone={handleCalculatorDone}
            />
          ) : categoryPickerVisible && type !== 'transfer' ? (
            <CategoryPickerPanel
              categories={filteredCategories}
              selectedCategoryId={categoryId}
              selectedSubCategoryId={subCategoryId}
              subCategoriesEnabled={activeSubCategoriesEnabled}
              onSelectCategory={handleSelectCategory}
              onSelectSubCategory={setSubCategoryId}
              onDone={() => {
                if (!isEditing) {
                  focusWalletInput();
                } else {
                  setActiveBottomPanel('none');
                }
              }}
            />
          ) : walletPickerVisible && type !== 'transfer' ? (
            <WalletPickerPanel
              variant="docked"
              title={tr('Pilih Dompet', 'Select Wallet')}
              wallets={wallets}
              selectedWalletId={walletId}
              balances={effectiveBalances}
              hideBalances={hideBalances}
              onSelectWallet={handleSelectSourceWallet}
              onDone={() => setActiveBottomPanel('none')}
            />
          ) : null}
    </BottomSheetModal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    body: {
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 14,
    },
    typeToggle: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceElevated,
      borderRadius: 12,
      padding: 4,
      gap: 6,
    },
    typeBtn: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 10,
      alignItems: 'center',
    },
    typeBtnExpense: {
      backgroundColor: colors.expense,
    },
    typeBtnIncome: {
      backgroundColor: colors.income,
    },
    typeBtnTransfer: {
      backgroundColor: colors.transferBtn,
    },
    typeText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textMuted,
    },
    typeTextActive: {
      color: '#FFFFFF',
    },
    fieldLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.text,
      marginTop: 12,
      marginBottom: 6,
    },
    amountInputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 8,
      minHeight: 48,
      gap: 10,
    },
    amountInputWrapActive: {
      borderColor: colors.primary,
    },
    amountInputWrapError: {
      borderColor: colors.expense,
    },
    amountErrorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.expenseBg,
    },
    amountErrorLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    amountErrorText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.expense,
    },
    amountErrorAction: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
    amountDisplayCol: {
      flex: 1,
      gap: 2,
    },
    amountDisplayText: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    amountPlaceholderText: {
      color: colors.textMuted,
      fontWeight: '600',
      fontSize: 16,
    },
    calcPreviewText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primary,
      fontVariant: ['tabular-nums'],
    },
    calcPreviewError: {
      color: colors.expense,
    },
    clearAmountBtn: {
      padding: 4,
    },
    dateSingleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    datePickerCompactBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 11,
      paddingHorizontal: 11,
      paddingVertical: 8,
    },
    fieldLabelInline: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.text,
    },
    quickDateRow: {
      flexDirection: 'row',
      gap: 6,
    },
    quickDateChip: {
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    quickDateChipSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    quickDateText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    quickDateTextSelected: {
      color: colors.primary,
    },
    datePickerText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    transferCard: {
      marginTop: 12,
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 10,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 8,
    },
    transferEyebrow: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    transferRangeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    transferWalletBtn: {
      flex: 1,
      backgroundColor: colors.surfaceElevated,
      borderRadius: 11,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 3,
    },
    transferWalletBtnActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    transferWalletBtnError: {
      borderColor: colors.expense,
    },
    transferWalletLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
    },
    transferWalletValueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    transferWalletName: {
      flex: 1,
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    transferWalletBalance: {
      fontSize: 11,
      color: colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    transferSwapIconBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    balanceHint: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 6,
      fontVariant: ['tabular-nums'],
    },
    balanceHintError: {
      color: colors.expense,
      fontWeight: '600',
    },
    budgetHintRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 8,
    },
    budgetHintText: {
      flex: 1,
      fontSize: 12,
      color: colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    budgetHintWarning: {
      color: '#D97706',
      fontWeight: '600',
    },
    budgetHintOver: {
      color: colors.expense,
      fontWeight: '600',
    },
    transferNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 16,
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    transferNoticeText: {
      flex: 1,
      fontSize: 13,
      color: colors.text,
    },
    scheduledNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 8,
      padding: 10,
      borderRadius: 10,
      backgroundColor: colors.primaryLight,
    },
    scheduledNoticeText: {
      flex: 1,
      fontSize: 12,
      color: colors.text,
      lineHeight: 16,
    },
    input: {
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: 14,
      color: colors.text,
    },
    horizontalChipRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    categorySelectBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    categorySelectBtnActive: {
      borderColor: colors.primary,
    },
    categorySelectIconBox: {
      width: 30,
      height: 30,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    categorySelectTextWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    categorySelectTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      flexShrink: 1,
    },
    categorySelectPlaceholder: {
      color: colors.textMuted,
      fontWeight: '500',
    },
    categorySelectSub: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
      overflow: 'hidden',
      flexShrink: 1,
    },
    walletSelectBalancePill: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
      backgroundColor: colors.surface,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
      overflow: 'hidden',
      fontVariant: ['tabular-nums'],
      flexShrink: 1,
    },
    walletSelectBalancePillError: {
      color: colors.expense,
      backgroundColor: colors.expenseBg,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceElevated,
    },
    chipSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    chipText: {
      fontSize: 13,
      color: colors.textMuted,
      fontWeight: '500',
    },
    chipTextSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    duplicateHeaderBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    duplicateHeaderText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
    suggestionScroll: {
      marginBottom: 8,
    },
    suggestionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    suggestionChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    suggestionText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
      maxWidth: 240,
      fontVariant: ['tabular-nums'],
    },
  });
