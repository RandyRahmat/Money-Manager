export type CalcOperator = '+' | '-' | '*' | '/';

const OPERATORS: readonly CalcOperator[] = ['+', '-', '*', '/'];
const MAX_SEGMENT_DIGITS = 12;

export function isCalcOperator(char: string): char is CalcOperator {
  return (OPERATORS as readonly string[]).includes(char);
}

/** Format raw calculator expression (e.g. "10000+5000") for display ("10.000 + 5.000"). */
export function formatCalculatorExpression(expr: string): string {
  if (!expr) return '';
  let result = '';
  let currentDigits = '';

  const flushDigits = () => {
    if (!currentDigits) return;
    const cleaned = currentDigits.replace(/^0+(?=\d)/, '');
    result += cleaned.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    currentDigits = '';
  };

  for (const ch of expr) {
    if (ch >= '0' && ch <= '9') {
      currentDigits += ch;
    } else if (isCalcOperator(ch)) {
      flushDigits();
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

/** Evaluate arithmetic expression with standard * / precedence over + -. */
export function evaluateCalculatorExpression(expr: string): CalcEvaluationResult {
  if (!expr) {
    return { value: 0, hasOperator: false, error: null };
  }

  const hasOp = expressionHasOperator(expr);
  const trimmed = isCalcOperator(expr[expr.length - 1]) ? expr.slice(0, -1) : expr;
  if (!trimmed) {
    return { value: 0, hasOperator: hasOp, error: null };
  }

  const numbers: number[] = [];
  const ops: CalcOperator[] = [];
  let numBuf = '';

  for (const ch of trimmed) {
    if (ch >= '0' && ch <= '9') {
      numBuf += ch;
    } else if (isCalcOperator(ch)) {
      if (!numBuf) {
        return { value: null, hasOperator: hasOp, error: 'Format hitung tidak valid' };
      }
      numbers.push(Number(numBuf));
      ops.push(ch);
      numBuf = '';
    }
  }
  if (numBuf) {
    numbers.push(Number(numBuf));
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
          return { value: null, hasOperator: hasOp, error: 'Tidak bisa dibagi 0' };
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
    return { value: null, hasOperator: hasOp, error: 'Hasil terlalu besar' };
  }

  return {
    value: Math.max(0, Math.round(total)),
    hasOperator: hasOp,
    error: null,
  };
}
