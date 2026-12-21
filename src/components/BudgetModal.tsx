import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { roundCurrencyAmount } from '../constants/currencies';
import { getLocalizedCategoryName } from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useCalculatorKeypad } from '../hooks/useCalculatorKeypad';
import { Category } from '../types/finance';
import {
  amountToCalcExpr,
  evaluateCalculatorExpression,
  formatCalculatorExpression,
} from '../utils/calculator';
import { formatRupiah } from '../utils/format';
import { AmountCalculatorKeypad } from './AmountCalculatorKeypad';
import { AppDialogOverlay, DialogConfig } from './AppDialog';
import { BottomSheetModal, BottomSheetSaveButton, BottomSheetScrollView } from './BottomSheetModal';

interface BudgetModalProps {
  visible: boolean;
  categories: Category[];
  onSaveBudgets: (budgetMap: Record<string, number | undefined>) => void;
  onClose: () => void;
}

export function BudgetModal({
  visible,
  categories,
  onSaveBudgets,
  onClose,
}: BudgetModalProps) {
  const { colors } = useTheme();
  const { currency } = useCurrency();
  const { language, tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories],
  );

  const [draftAmounts, setDraftAmounts] = useState<Record<string, string>>({});
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);
  const scrollViewRef = useRef<ComponentRef<typeof BottomSheetScrollView>>(null);
  const rowYRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!visible) return;
    setActiveCategoryId(null);
    setDialog(null);
    const initial: Record<string, string> = {};
    for (const cat of expenseCategories) {
      initial[cat.id] =
        cat.monthlyBudget && cat.monthlyBudget > 0
          ? amountToCalcExpr(cat.monthlyBudget)
          : '';
    }
    setDraftAmounts(initial);
  }, [visible, expenseCategories]);

  const activeExpr = activeCategoryId ? (draftAmounts[activeCategoryId] ?? '') : '';

  const setActiveExpr = useCallback(
    (updater: string | ((prev: string) => string)) => {
      if (!activeCategoryId) return;
      setDraftAmounts((prev) => {
        const current = prev[activeCategoryId] ?? '';
        const nextVal = typeof updater === 'function' ? updater(current) : updater;
        return { ...prev, [activeCategoryId]: nextVal };
      });
    },
    [activeCategoryId],
  );

  const showCalcError = useCallback((message: string) => {
    Keyboard.dismiss();
    setDialog({ title: tr('Perhitungan Tidak Valid', 'Invalid Calculation'), message, tone: 'warning' });
  }, [tr]);

  const { applyEvaluated, keypadProps } = useCalculatorKeypad({
    expr: activeExpr,
    setExpr: setActiveExpr,
    onDone: () => setActiveCategoryId(null),
    onError: showCalcError,
  });

  const handleSelectRow = (categoryId: string) => {
    Keyboard.dismiss();
    if (activeCategoryId === categoryId) {
      if (applyEvaluated()) {
        setActiveCategoryId(null);
      }
      return;
    }
    if (activeCategoryId && !applyEvaluated()) {
      return;
    }
    setActiveCategoryId(categoryId);
    requestAnimationFrame(() => {
      const targetY = rowYRef.current[categoryId];
      if (typeof targetY === 'number') {
        scrollViewRef.current?.scrollTo({ y: Math.max(0, targetY - 12), animated: true });
      }
    });
  };

  const totalBudget = useMemo(
    () =>
      expenseCategories.reduce(
        (sum, cat) => sum + (evaluateCalculatorExpression(draftAmounts[cat.id] ?? '').value ?? 0),
        0,
      ),
    [expenseCategories, draftAmounts],
  );

  const configuredCount = useMemo(
    () =>
      expenseCategories.filter(
        (cat) => (evaluateCalculatorExpression(draftAmounts[cat.id] ?? '').value ?? 0) > 0,
      ).length,
    [expenseCategories, draftAmounts],
  );

  const handleClearAmount = (categoryId: string) => {
    setDraftAmounts((prev) => ({
      ...prev,
      [categoryId]: '',
    }));
  };

  const handleSave = () => {
    Keyboard.dismiss();
    const budgetMap: Record<string, number | undefined> = {};
    for (const cat of expenseCategories) {
      const raw = draftAmounts[cat.id] ?? '';
      if (!raw) {
        budgetMap[cat.id] = undefined;
        continue;
      }
      const res = evaluateCalculatorExpression(raw);
      if (res.error) {
        setActiveCategoryId(cat.id);
        showCalcError(res.error);
        return;
      }
      const parsed = res.value ?? 0;
      budgetMap[cat.id] = parsed > 0 ? parsed : undefined;
    }
    onSaveBudgets(budgetMap);
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      onRequestClose={() => {
        if (dialog) {
          setDialog(null);
        } else if (activeCategoryId) {
          keypadProps.onPressDone();
        } else {
          onClose();
        }
      }}
      title={tr('Anggaran Bulanan', 'Monthly Budgets')}
      subtitle={tr(
        `${configuredCount} kategori diatur • Total ${formatRupiah(totalBudget)}`,
        `${configuredCount} categories set • Total ${formatRupiah(totalBudget)}`,
      )}
      icon="pie-chart-outline"
      closeAccessibilityLabel={tr('Tutup anggaran', 'Close budgets')}
      maxHeight="88%"
      footer={<BottomSheetSaveButton label={tr('Simpan Anggaran', 'Save Budgets')} onPress={handleSave} />}
      overlays={dialog ? <AppDialogOverlay dialog={dialog} onClose={() => setDialog(null)} /> : null}
    >
      <BottomSheetScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
            <Text style={styles.helperText}>
              {tr(
                'Ketuk kolom anggaran untuk mengatur batas pengeluaran dengan kalkulator. Kosongkan jika tidak dibatasi.',
                'Tap any budget field to set a spending limit with the calculator. Leave empty for no limit.',
              )}
            </Text>

            {expenseCategories.map((cat) => {
              const rawValue = draftAmounts[cat.id] ?? '';
              const hasValue = rawValue.length > 0;
              const isActive = activeCategoryId === cat.id;
              const displayExpr = hasValue ? formatCalculatorExpression(rawValue) : '';
              const catName = getLocalizedCategoryName(cat, language);
              return (
                <View
                  key={cat.id}
                  style={styles.row}
                  onLayout={(e) => {
                    rowYRef.current[cat.id] = e.nativeEvent.layout.y;
                  }}
                >
                  <View style={styles.catLeft}>
                    <View style={styles.iconBox}>
                      <Ionicons
                        name={(cat.icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'}
                        size={18}
                        color={cat.color}
                      />
                    </View>
                    <Text style={styles.catName} numberOfLines={1}>
                      {catName}
                    </Text>
                  </View>

                  <Pressable
                    style={[styles.inputBox, isActive && styles.inputBoxActive]}
                    onPress={() => handleSelectRow(cat.id)}
                    accessibilityRole="button"
                    accessibilityLabel={tr(`Atur anggaran ${catName}`, `Set budget for ${catName}`)}
                  >
                    <Text style={styles.rpPrefix}>{currency.symbol}</Text>
                    <Text
                      style={[styles.input, !hasValue && styles.inputPlaceholder]}
                      numberOfLines={1}
                    >
                      {hasValue ? displayExpr : tr('Tanpa batas', 'No limit')}
                    </Text>
                    {hasValue ? (
                      <Pressable
                        onPress={() => handleClearAmount(cat.id)}
                        hitSlop={6}
                        accessibilityLabel={tr(`Hapus anggaran ${catName}`, `Clear budget for ${catName}`)}
                      >
                        <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                      </Pressable>
                    ) : null}
                  </Pressable>
                </View>
              );
            })}

          </BottomSheetScrollView>

          {activeCategoryId ? <AmountCalculatorKeypad {...keypadProps} /> : null}
    </BottomSheetModal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    body: {
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 16,
      gap: 10,
    },
    helperText: {
      fontSize: 12,
      color: colors.textMuted,
      lineHeight: 17,
      marginBottom: 4,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    catLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    iconBox: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    catName: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    inputBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 8,
      width: 150,
    },
    inputBoxActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primaryLight,
    },
    rpPrefix: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textMuted,
    },
    input: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    inputPlaceholder: {
      color: colors.textMuted,
      fontWeight: '500',
    },
  });
