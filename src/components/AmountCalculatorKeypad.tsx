import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ThemeColors } from '../constants/theme';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { CalcOperator } from '../utils/calculator';
import { triggerSubtleFeedback } from '../utils/haptics';

interface AmountCalculatorKeypadProps {
  hasOperator: boolean;
  onPressDigit: (digits: string) => void;
  onPressOperator: (op: CalcOperator) => void;
  onPressBackspace: () => void;
  onPressClear: () => void;
  onPressEquals: () => void;
  onPressDone: () => void;
}

type KeyAction =
  | { type: 'digit'; value: string; label: string }
  | { type: 'op'; value: CalcOperator; label: string }
  | { type: 'clear'; label: string }
  | { type: 'backspace' }
  | { type: 'equals'; label: string }
  | { type: 'done'; label: string };

const KEY_ROWS: KeyAction[][] = [
  [
    { type: 'clear', label: 'C' },
    { type: 'op', value: '/', label: '÷' },
    { type: 'op', value: '*', label: '×' },
    { type: 'backspace' },
  ],
  [
    { type: 'digit', value: '7', label: '7' },
    { type: 'digit', value: '8', label: '8' },
    { type: 'digit', value: '9', label: '9' },
    { type: 'op', value: '-', label: '-' },
  ],
  [
    { type: 'digit', value: '4', label: '4' },
    { type: 'digit', value: '5', label: '5' },
    { type: 'digit', value: '6', label: '6' },
    { type: 'op', value: '+', label: '+' },
  ],
  [
    { type: 'digit', value: '1', label: '1' },
    { type: 'digit', value: '2', label: '2' },
    { type: 'digit', value: '3', label: '3' },
    { type: 'equals', label: '=' },
  ],
  [
    { type: 'digit', value: '000', label: '000' },
    { type: 'digit', value: '0', label: '0' },
    { type: 'digit', value: '00', label: '00' },
    { type: 'done', label: 'OK' },
  ],
];

export function AmountCalculatorKeypad({
  hasOperator,
  onPressDigit,
  onPressOperator,
  onPressBackspace,
  onPressClear,
  onPressEquals,
  onPressDone,
}: AmountCalculatorKeypadProps) {
  const { colors } = useTheme();
  const { tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handlePress = (key: KeyAction) => {
    triggerSubtleFeedback(8);
    switch (key.type) {
      case 'digit':
        onPressDigit(key.value);
        break;
      case 'op':
        onPressOperator(key.value);
        break;
      case 'clear':
        onPressClear();
        break;
      case 'backspace':
        onPressBackspace();
        break;
      case 'equals':
        onPressEquals();
        break;
      case 'done':
        onPressDone();
        break;
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topStrip}>
        <Text style={styles.stripLabel}>{tr('Kalkulator Nominal', 'Amount Calculator')}</Text>
        <Pressable
          onPress={onPressDone}
          hitSlop={8}
          style={styles.hideBtn}
          accessibilityLabel={tr('Tutup kalkulator', 'Close calculator')}
        >
          <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
          <Text style={styles.hideBtnText}>{tr('Tutup', 'Close')}</Text>
        </Pressable>
      </View>

      <View style={styles.grid}>
        {KEY_ROWS.map((row, rowIdx) => (
          <View key={`calc-row-${rowIdx}`} style={styles.row}>
            {row.map((item, colIdx) => {
              const isClear = item.type === 'clear';
              const isOp = item.type === 'op';
              const isEquals = item.type === 'equals';
              const isDone = item.type === 'done';
              const isBackspace = item.type === 'backspace';

              const a11yLabel = isBackspace
                ? tr('Hapus satu karakter', 'Backspace')
                : isClear
                  ? tr('Bersihkan nominal', 'Clear amount')
                  : isDone
                    ? tr('Selesai mengisi nominal', 'Done entering amount')
                    : isEquals
                      ? tr('Hitung hasil', 'Calculate result')
                      : item.label;

              return (
                <Pressable
                  key={`calc-${rowIdx}-${colIdx}`}
                  onPress={() => handlePress(item)}
                  onLongPress={isBackspace ? onPressClear : undefined}
                  accessibilityLabel={a11yLabel}
                  style={({ pressed }) => [
                    styles.key,
                    isClear && styles.keyClear,
                    isOp && styles.keyOperator,
                    isEquals && (hasOperator ? styles.keyEqualsActive : styles.keyOperator),
                    isDone && styles.keyDone,
                    pressed && styles.keyPressed,
                  ]}
                >
                  {isBackspace ? (
                    <Ionicons name="backspace-outline" size={20} color={colors.text} />
                  ) : isDone ? (
                    <View style={styles.doneContent}>
                      <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                      <Text style={styles.keyDoneText}>{item.label}</Text>
                    </View>
                  ) : (
                    <Text
                      style={[
                        styles.keyText,
                        item.type === 'digit' && item.value.length > 1 && styles.keyTextCompact,
                        isClear && styles.keyClearText,
                        (isOp || isEquals) && styles.keyOperatorText,
                      ]}
                    >
                      {item.label}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingHorizontal: 14,
      paddingTop: 8,
      paddingBottom: 10,
      gap: 8,
    },
    topStrip: {
      height: 22,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 2,
    },
    stripLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
    },
    hideBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingVertical: 2,
      paddingHorizontal: 4,
    },
    hideBtnText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textMuted,
    },
    grid: {
      height: 220,
      gap: 5,
    },
    row: {
      flexDirection: 'row',
      gap: 5,
    },
    key: {
      flex: 1,
      height: 40,
      borderRadius: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    keyClear: {
      backgroundColor: colors.expenseBg,
      borderColor: 'transparent',
    },
    keyOperator: {
      backgroundColor: colors.primaryLight,
      borderColor: 'transparent',
    },
    keyEqualsActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    keyDone: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    keyPressed: {
      opacity: 0.72,
    },
    keyText: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
    },
    keyTextCompact: {
      fontSize: 15,
    },
    keyClearText: {
      color: colors.expense,
      fontSize: 16,
    },
    keyOperatorText: {
      color: colors.primary,
      fontSize: 20,
    },
    doneContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    keyDoneText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '700',
    },
  });
