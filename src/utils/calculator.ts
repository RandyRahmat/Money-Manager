import { getActiveCurrency, roundCurrencyAmount } from '../constants/currencies';
import { tr } from '../constants/languages';

export type CalcOperator = '+' | '-' | '*' | '/';

const OPERATORS: readonly CalcOperator[] = ['+', '-', '*', '/'];
const MAX_SEGMENT_DIGITS = 12;

export function isCalcOperator(char: string): char is CalcOperator {
  return (OPERATORS as readonly string[]).includes(char);
}

/** Convert stored numeric currency amount into raw keypad digits (auto-cent/auto-minor-unit when decimalDigits > 0). */
export function amountToCalcExpr(amount: number, allowZero = false): string {
  if (!Number.isFinite(amount) || amount < 0 || (!allowZero && amount === 0)) {
    return '';
  }
  if (amount === 0) return '0';
  const { decimalDigits } = getActiveCurrency();
  const scale = decimalDigits > 0 ? 10 ** decimalDigits : 1;
  const scaled = Math.round(amount * scale);
  return scaled > 0 || allowZero ? String(Math.max(0, scaled)) : '';
}

/**
 * Format raw calculator expression for display.
 * For 2- or 3-decimal currencies, monetary operands display in auto-minor-unit mode
 * (e.g. "2000" -> "20.00" for 2 decimals, "2.000" for 3 decimals),
 * while operands immediately after "*" or "/" display as plain multipliers/divisors ("12.50 × 3").
 */
export function formatCalculatorExpression(expr: string): string {
  if (!expr) return '';
  const currency = getActiveCurrency();
  const thousandSep = currency.thousandSeparator;
  const decimalSep = currency.decimalSeparator;
  const { decimalDigits } = currency;
  let result = '';
  let currentDigits = '';
  let prevOperator: CalcOperator | null = null;

  const flushDigits = () => {
    if (!currentDigits) return;
    const cleaned = currentDigits.replace(/^0+(?=\d)/, '') || '0';
    const isScalarOperand = prevOperator === '*' || prevOperator === '/';

    if (decimalDigits > 0 && !isScalarOperand) {
      const padded = cleaned.padStart(decimalDigits + 1, '0');
      const intPart = padded.slice(0, -decimalDigits);
      const minorPart = padded.slice(-decimalDigits);
      const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, thousandSep);
      result += `${formattedInt}${decimalSep}${minorPart}`;
    } else {
      result += cleaned.replace(/\B(?=(\d{3})+(?!\d))/g, thousandSep);
    }
    currentDigits = '';
  };

  for (const ch of expr) {
    if (ch >= '0' && ch <= '9') {
      currentDigits += ch;
    } else if (isCalcOperator(ch)) {
      flushDigits();
      prevOperator = ch;
      const symbol = ch === '*' ? '×' : ch === '/' ? '÷' : ch;
      result += ` ${symbol} `;
    }
  }
  flushDigits();
  return result.trimStart();
}

export function expressionHasOperator(expr: string): boolean {
  for (const ch of expr) {
    if (isCalcOperator(ch)) return true;
  }
  return false;
}

/** Append digits ("0"-"9", "00", "000") to the raw calculator expression. */
export function appendCalcDigits(expr: string, digits: string): string {
  if (!digits) return expr;

  let lastOpIndex = -1;
  for (let i = expr.length - 1; i >= 0; i -= 1) {
    if (isCalcOperator(expr[i])) {
      lastOpIndex = i;
      break;
    }
  }

  const prefix = expr.slice(0, lastOpIndex + 1);
  const currentSegment = expr.slice(lastOpIndex + 1);

  if (currentSegment === '' || currentSegment === '0') {
    const trimmed = digits.replace(/^0+/, '');
    if (!trimmed) {
      return currentSegment === '0' ? expr : `${prefix}0`;
    }
    return `${prefix}${trimmed.slice(0, MAX_SEGMENT_DIGITS)}`;
  }

  if (currentSegment.length >= MAX_SEGMENT_DIGITS) {
    return expr;
  }

  const available = MAX_SEGMENT_DIGITS - currentSegment.length;
  return `${expr}${digits.slice(0, available)}`;
}

/** Append or replace a trailing arithmetic operator in the raw expression. */
export function appendCalcOperator(expr: string, op: CalcOperator): string {
  if (!expr) return '';
  const lastChar = expr[expr.length - 1];
  if (isCalcOperator(lastChar)) {
    return `${expr.slice(0, -1)}${op}`;
  }
  return `${expr}${op}`;
}

export interface CalcEvaluationResult {
  value: number | null;
  hasOperator: boolean;
  error: string | null;
}

/**
 * Evaluate arithmetic expression with standard * / precedence over + -.
 * Monetary operands are scaled by 10^decimalDigits for decimal currencies (auto-cent/auto-fils mode);
 * operands after * or / are treated as plain numeric multipliers/divisors.
 */
export function evaluateCalculatorExpression(expr: string): CalcEvaluationResult {
  if (!expr) {
    return { value: 0, hasOperator: false, error: null };
  }

  const currency = getActiveCurrency();
  const scale = currency.decimalDigits > 0 ? 10 ** currency.decimalDigits : 1;
  const hasOp = expressionHasOperator(expr);
  const trimmed = isCalcOperator(expr[expr.length - 1]) ? expr.slice(0, -1) : expr;
  if (!trimmed) {
    return { value: 0, hasOperator: hasOp, error: null };
  }

  const numbers: number[] = [];
  const ops: CalcOperator[] = [];
  let numBuf = '';
  let prevOperator: CalcOperator | null = null;

  const pushNumber = () => {
    const raw = Number(numBuf);
    const isScalar = prevOperator === '*' || prevOperator === '/';
    numbers.push(!isScalar ? raw / scale : raw);
    numBuf = '';
  };

  for (const ch of trimmed) {
    if (ch >= '0' && ch <= '9') {
      numBuf += ch;
    } else if (isCalcOperator(ch)) {
      if (!numBuf) {
        return {
          value: null,
          hasOperator: hasOp,
          error: tr('Format hitung tidak valid', 'Invalid calculation format'),
        };
      }
      pushNumber();
      prevOperator = ch;
      ops.push(ch);
    }
  }
  if (numBuf) {
    pushNumber();
  }

  if (numbers.length === 0) {
    return { value: 0, hasOperator: hasOp, error: null };
  }

  // Pass 1: resolve * and /
  const reducedNumbers: number[] = [numbers[0]];
  const reducedOps: ('+' | '-')[] = [];

  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    const nextVal = numbers[i + 1];
    if (op === '*' || op === '/') {
      const prevVal = reducedNumbers[reducedNumbers.length - 1];
      if (op === '/') {
        if (nextVal === 0) {
          return {
            value: null,
            hasOperator: hasOp,
            error: tr('Tidak bisa dibagi 0', 'Cannot divide by zero'),
          };
        }
        reducedNumbers[reducedNumbers.length - 1] = prevVal / nextVal;
      } else {
        reducedNumbers[reducedNumbers.length - 1] = prevVal * nextVal;
      }
    } else {
      reducedOps.push(op);
      reducedNumbers.push(nextVal);
    }
  }

  // Pass 2: resolve + and -
  let total = reducedNumbers[0];
  for (let i = 0; i < reducedOps.length; i += 1) {
    const op = reducedOps[i];
    const nextVal = reducedNumbers[i + 1];
    total = op === '+' ? total + nextVal : total - nextVal;
  }

  if (!Number.isFinite(total)) {
    return {
      value: null,
      hasOperator: hasOp,
      error: tr('Hasil terlalu besar', 'Result is too large'),
    };
  }

  return {
    value: roundCurrencyAmount(Math.max(0, total)),
    hasOperator: hasOp,
    error: null,
  };
}
