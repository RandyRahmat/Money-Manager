import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CATEGORY_COLOR_OPTIONS, CATEGORY_ICON_OPTIONS } from '../constants/defaults';
import { ThemeColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useCalculatorKeypad } from '../hooks/useCalculatorKeypad';
import { Category, CategoryType, NewCategoryInput } from '../types/finance';
import { formatRupiah } from '../utils/format';
import { AmountCalculatorKeypad } from './AmountCalculatorKeypad';
import { AppDialogOverlay, DialogConfig } from './AppDialog';
import { BottomSheetModal, BottomSheetSaveButton, BottomSheetScrollView } from './BottomSheetModal';

interface CategoryFormModalProps {
  visible: boolean;
  defaultType: CategoryType;
  initialCategory?: Category | null;
  canChangeType?: boolean;
  relatedRecordCount?: number;
  onClose: () => void;
  onSave: (input: NewCategoryInput, editingId?: string) => void;
}

export function CategoryFormModal({
  visible,
  defaultType,
  initialCategory,
  canChangeType = true,
  relatedRecordCount = 0,
  onClose,
  onSave,
}: CategoryFormModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const scrollViewRef = useRef<ComponentRef<typeof BottomSheetScrollView>>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<CategoryType>(defaultType);
  const [icon, setIcon] = useState(CATEGORY_ICON_OPTIONS[0]);
  const [color, setColor] = useState(CATEGORY_COLOR_OPTIONS[0]);
  const [budgetExpr, setBudgetExpr] = useState('');
  const [calculatorVisible, setCalculatorVisible] = useState(false);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);

  const isEditing = Boolean(initialCategory);

  useEffect(() => {
    if (!visible) return;
    setDialog(null);
    setCalculatorVisible(false);
    if (initialCategory) {
      setName(initialCategory.name);
      setType(initialCategory.type);
      setIcon(initialCategory.icon);
      setColor(initialCategory.color);
      setBudgetExpr(
        initialCategory.type === 'expense' &&
          initialCategory.monthlyBudget &&
          initialCategory.monthlyBudget > 0
          ? String(Math.round(initialCategory.monthlyBudget))
          : '',
      );
      return;
    }

    setName('');
    setType(defaultType);
    setIcon(CATEGORY_ICON_OPTIONS[0]);
    setColor(CATEGORY_COLOR_OPTIONS[0]);
    setBudgetExpr('');
  }, [visible, defaultType, initialCategory]);

  const { calcResult, formattedExpr, keypadProps } = useCalculatorKeypad({
    expr: budgetExpr,
    setExpr: setBudgetExpr,
    onDone: () => setCalculatorVisible(false),
    onError: (message) => {
      Keyboard.dismiss();
      setDialog({ title: 'Perhitungan Tidak Valid', message, tone: 'warning' });
    },
  });

  const iconChoices = useMemo(() => {
    if (CATEGORY_ICON_OPTIONS.includes(icon)) return CATEGORY_ICON_OPTIONS;
    return [icon, ...CATEGORY_ICON_OPTIONS];
  }, [icon]);

  const colorChoices = useMemo(() => {
    if (CATEGORY_COLOR_OPTIONS.includes(color)) return CATEGORY_COLOR_OPTIONS;
    return [color, ...CATEGORY_COLOR_OPTIONS];
  }, [color]);

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Keyboard.dismiss();
      setDialog({
        title: 'Nama Kategori Kosong',
        message: 'Masukkan nama kategori terlebih dahulu.',
        tone: 'warning',
      });
      return;
    }

    if (type === 'expense' && calcResult.error) {
      Keyboard.dismiss();
      setDialog({
        title: 'Perhitungan Tidak Valid',
        message: calcResult.error,
        tone: 'warning',
      });
      return;
    }

    const parsedBudget = type === 'expense' ? calcResult.value ?? 0 : 0;

    Keyboard.dismiss();
    onSave(
      {
        name: trimmed,
        type,
        icon,
        color,
        subCategories: initialCategory?.subCategories ?? [],
        monthlyBudget: parsedBudget > 0 ? parsedBudget : undefined,
      },
      initialCategory?.id,
    );
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      onRequestClose={() => {
        if (dialog) {
          setDialog(null);
        } else if (calculatorVisible) {
          keypadProps.onPressDone();
        } else {
          onClose();
        }
      }}
      title={isEditing ? 'Edit Kategori' : 'Tambah Kategori'}
      subtitle="Atur jenis, nama, ikon, dan warna kategori"
      icon={(icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'}
      iconColor={color}
      maxHeight="88%"
      footer={
        <BottomSheetSaveButton
          label={isEditing ? 'Simpan Perubahan' : 'Simpan Kategori'}
          onPress={handleSubmit}
        />
      }
      overlays={dialog ? <AppDialogOverlay dialog={dialog} onClose={() => setDialog(null)} /> : null}
    >
      <BottomSheetScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
            <Text style={styles.fieldLabel}>Jenis Kategori</Text>
            <View style={styles.typeToggle}>
              <Pressable
                style={[
                  styles.typeBtn,
                  type === 'expense' && styles.typeBtnExpense,
                  isEditing && !canChangeType && type !== 'expense' && styles.typeBtnDisabled,
                ]}
                onPress={() => {
                  if (!isEditing || canChangeType) setType('expense');
                }}
              >
                <Text style={[styles.typeText, type === 'expense' && styles.typeTextActive]}>
                  Pengeluaran
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.typeBtn,
                  type === 'income' && styles.typeBtnIncome,
                  isEditing && !canChangeType && type !== 'income' && styles.typeBtnDisabled,
                ]}
                onPress={() => {
                  if (!isEditing || canChangeType) {
                    setCalculatorVisible(false);
                    setType('income');
                  }
                }}
              >
                <Text style={[styles.typeText, type === 'income' && styles.typeTextActive]}>
                  Pemasukan
                </Text>
              </Pressable>
            </View>
            {isEditing && !canChangeType ? (
              <Text style={styles.typeHint}>
                Minimal harus ada 1 kategori pada jenis ini.
              </Text>
            ) : isEditing &&
              initialCategory &&
              type !== initialCategory.type &&
              relatedRecordCount > 0 ? (
              <Text style={styles.typeHint}>
                {relatedRecordCount} transaksi lama pada kategori ini akan dipindahkan ke kategori
                Lainnya agar saldo tetap akurat.
              </Text>
            ) : null}

            <Text style={styles.fieldLabel}>Nama Kategori</Text>
            <TextInput
              style={styles.input}
              placeholder="Contoh: Kopi, Hiburan, Freelance"
              placeholderTextColor={colors.textMuted}
              value={name}
              onChangeText={setName}
              onFocus={() => setCalculatorVisible(false)}
              returnKeyType={type === 'expense' ? 'next' : 'done'}
              blurOnSubmit={type !== 'expense'}
              onSubmitEditing={() => {
                if (type === 'expense') {
                  Keyboard.dismiss();
                  setCalculatorVisible(true);
                } else {
                  Keyboard.dismiss();
                }
              }}
            />

            {type === 'expense' ? (
              <>
                <Text style={styles.fieldLabel}>Anggaran Bulanan (Opsional)</Text>
                <Pressable
                  style={[
                    styles.budgetInputBox,
                    calculatorVisible && styles.budgetInputBoxActive,
                  ]}
                  onPress={() => {
                    Keyboard.dismiss();
                    setCalculatorVisible(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Masukkan anggaran bulanan dengan kalkulator"
                >
                  <Text style={styles.budgetPrefix}>Rp</Text>
                  <View style={styles.budgetDisplayCol}>
                    <Text
                      style={[
                        styles.budgetInput,
                        !budgetExpr && styles.budgetPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {budgetExpr ? formattedExpr : 'Kosongkan jika tanpa batas'}
                    </Text>
                    {calcResult.hasOperator ? (
                      <Text
                        style={[
                          styles.calcPreviewText,
                          calcResult.error ? styles.calcPreviewError : null,
                        ]}
                        numberOfLines={1}
                      >
                        {calcResult.error
                          ? calcResult.error
                          : `= ${formatRupiah(calcResult.value ?? 0)}`}
                      </Text>
                    ) : null}
                  </View>
                  {budgetExpr.length > 0 ? (
                    <Pressable
                      onPress={() => setBudgetExpr('')}
                      hitSlop={6}
                      accessibilityLabel="Hapus anggaran"
                    >
                      <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                    </Pressable>
                  ) : (
                    <Ionicons
                      name="calculator-outline"
                      size={18}
                      color={calculatorVisible ? colors.primary : colors.textMuted}
                    />
                  )}
                </Pressable>
              </>
            ) : null}

            <Text style={styles.fieldLabel}>Pilih Ikon</Text>
            <View style={styles.iconGrid}>
              {iconChoices.map((iconName) => {
                const selected = iconName === icon;
                return (
                  <Pressable
                    key={iconName}
                    style={[styles.iconCell, selected && styles.iconCellSelected]}
                    onPress={() => setIcon(iconName)}
                  >
                    <Ionicons
                      name={iconName as keyof typeof Ionicons.glyphMap}
                      size={22}
                      color={selected ? color : colors.textMuted}
                    />
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Warna Ikon</Text>
            <View style={styles.colorRow}>
              {colorChoices.map((c) => {
                const selected = c === color;
                const isLightSwatch =
                  c === '#FACC15' || c === '#EAB308' || c === '#F59E0B';
                return (
                  <Pressable
                    key={c}
                    style={[
                      styles.colorDot,
                      { backgroundColor: c },
                      selected && styles.colorDotSelected,
                    ]}
                    onPress={() => setColor(c)}
                  >
                    {selected ? (
                      <Ionicons
                        name="checkmark"
                        size={16}
                        color={isLightSwatch ? '#0F172A' : '#FFFFFF'}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            </BottomSheetScrollView>

            {calculatorVisible && type === 'expense' ? (
              <AmountCalculatorKeypad {...keypadProps} />
            ) : null}
    </BottomSheetModal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    body: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 12,
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
      marginTop: 14,
      marginBottom: 8,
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
      paddingVertical: 10,
      borderRadius: 10,
      alignItems: 'center',
    },
    typeBtnExpense: {
      backgroundColor: colors.expense,
    },
    typeBtnIncome: {
      backgroundColor: colors.income,
    },
    typeBtnDisabled: {
      opacity: 0.45,
    },
    typeHint: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 6,
      lineHeight: 16,
    },
    typeText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textMuted,
    },
    typeTextActive: {
      color: '#FFFFFF',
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
    iconGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    iconCell: {
      width: 42,
      height: 42,
      borderRadius: 11,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconCellSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
      borderWidth: 2,
    },
    colorRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    colorDot: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
    },
    colorDotSelected: {
      borderWidth: 2,
      borderColor: colors.text,
    },
    budgetInputBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    budgetInputBoxActive: {
      borderColor: colors.primary,
    },
    budgetPrefix: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textMuted,
    },
    budgetDisplayCol: {
      flex: 1,
      gap: 2,
    },
    budgetInput: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    budgetPlaceholder: {
      color: colors.textMuted,
      fontWeight: '500',
    },
    calcPreviewText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
      fontVariant: ['tabular-nums'],
    },
    calcPreviewError: {
      color: colors.expense,
    },
  });
