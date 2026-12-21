import { useMemo } from 'react';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import {
  amountToCalcExpr,
  appendCalcDigits,
  appendCalcOperator,
  CalcOperator,
  evaluateCalculatorExpression,
  formatCalculatorExpression,
} from '../utils/calculator';

interface UseCalculatorKeypadOptions {
  expr: string;
  setExpr: (updater: string | ((prev: string) => string)) => void;
  onDone: () => void;
  onError?: (message: string) => void;
}

/**
 * Shared state and keypad handlers for nominal inputs backed by AmountCalculatorKeypad.
 */
export function useCalculatorKeypad({
  expr,
  setExpr,
  onDone,
  onError,
}: UseCalculatorKeypadOptions) {
  const { currency } = useCurrency();
  const { language } = useLanguage();
  const calcResult = useMemo(() => evaluateCalculatorExpression(expr), [expr, currency, language]);
  const formattedExpr = useMemo(() => formatCalculatorExpression(expr), [expr, currency]);

  const applyEvaluated = () => {
    if (calcResult.error) {
      onError?.(calcResult.error);
      return false;
    }
    if (calcResult.hasOperator) {
      const val = calcResult.value ?? 0;
      setExpr(amountToCalcExpr(val));
    }
    return true;
  };

  const keypadProps = {
    hasOperator: calcResult.hasOperator,
    onPressDigit: (digits: string) => setExpr((prev) => appendCalcDigits(prev, digits)),
    onPressOperator: (op: CalcOperator) => setExpr((prev) => appendCalcOperator(prev, op)),
    onPressBackspace: () => setExpr((prev) => prev.slice(0, -1)),
    onPressClear: () => setExpr(''),
    onPressEquals: () => {
      if (calcResult.error) {
        onError?.(calcResult.error);
        return;
      }
      if (!expr) return;
      const val = calcResult.value ?? 0;
      setExpr(amountToCalcExpr(val));
    },
    onPressDone: () => {
      if (!applyEvaluated()) return;
      onDone();
    },
  };

  return { calcResult, formattedExpr, applyEvaluated, keypadProps };
}
