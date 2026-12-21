import { CurrencyOption, getActiveCurrency, roundCurrencyAmount } from '../constants/currencies';
import { getActiveLanguage, tr } from '../constants/languages';
import { DailyAveragePeriod, Transaction } from '../types/finance';

const MONTH_NAMES_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTH_NAMES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const FULL_MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const SHORT_WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const SHORT_WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getMonthNames(): string[] {
  return getActiveLanguage() === 'en' ? MONTH_NAMES_EN : MONTH_NAMES_ID;
}

function getFullMonths(): string[] {
  return getActiveLanguage() === 'en' ? FULL_MONTHS_EN : FULL_MONTHS_ID;
}

function getShortWeekdays(): string[] {
  return getActiveLanguage() === 'en' ? SHORT_WEEKDAYS_EN : SHORT_WEEKDAYS_ID;
}

/** Currency symbol prefix with optional trailing space (e.g. "Rp ", "$", "RM "). */
export function getCurrencyPrefix(currency?: CurrencyOption): string {
  const opt = currency ?? getActiveCurrency();
  return `${opt.symbol}${opt.spaceAfterSymbol ? ' ' : ''}`;
}

/** Format number with thousand separators and fixed minor-unit decimals for active/given currency (e.g. 150.000, 20.99, 1.250). */
export function formatNominal(amount: number, currency?: CurrencyOption): string {
  const opt = currency ?? getActiveCurrency();
  const isNegative = amount < 0;
  const absRounded = roundCurrencyAmount(Math.abs(amount), opt);

  let formatted: string;
  if (opt.decimalDigits === 0) {
    formatted = Math.round(absRounded)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, opt.thousandSeparator);
  } else {
    const scale = 10 ** opt.decimalDigits;
    const totalMinorUnits = Math.round(absRounded * scale);
    const intPart = Math.floor(totalMinorUnits / scale);
    const minorPart = totalMinorUnits % scale;
    const intFormatted = String(intPart).replace(/\B(?=(\d{3})+(?!\d))/g, opt.thousandSeparator);
    formatted = `${intFormatted}${opt.decimalSeparator}${String(minorPart).padStart(opt.decimalDigits, '0')}`;
  }

  return isNegative && absRounded > 0 ? `-${formatted}` : formatted;
}

/** Format number using the active currency symbol (e.g. Rp 150.000, $20.99). */
export function formatCurrency(amount: number, currency?: CurrencyOption): string {
  const opt = currency ?? getActiveCurrency();
  const absRounded = roundCurrencyAmount(Math.abs(amount), opt);
  const formatted = formatNominal(absRounded, opt);
  const prefix = getCurrencyPrefix(opt);
  return amount < 0 && absRounded > 0 ? `-${prefix}${formatted}` : `${prefix}${formatted}`;
}

/** Format number using the active currency symbol without decimals. */
export function formatRupiah(amount: number): string {
  return formatCurrency(amount);
}

/** Format number into compact notation for tight spaces like calendar cells (e.g. 150rb / 1.5K). */
export function formatCompactCurrency(amount: number, currency?: CurrencyOption): string {
  const opt = currency ?? getActiveCurrency();
  const abs = Math.abs(amount);
  const decimalSep = opt.thousandSeparator === '.' ? ',' : '.';
  const formatUnit = (value: number) =>
    value >= 100
      ? String(Math.round(value))
      : value.toFixed(1).replace(/\.0$/, '').replace('.', decimalSep);

  if (opt.compactStyle === 'id') {
    if (abs >= 1_000_000_000) {
      return `${formatUnit(abs / 1_000_000_000)}M`;
    }
    if (abs >= 1_000_000) {
      return `${formatUnit(abs / 1_000_000)}jt`;
    }
    if (abs >= 1_000) {
      return `${formatUnit(abs / 1_000)}rb`;
    }
    return formatNominal(abs, opt);
  }

  if (abs >= 1_000_000_000) {
    return `${formatUnit(abs / 1_000_000_000)}B`;
  }
  if (abs >= 1_000_000) {
    return `${formatUnit(abs / 1_000_000)}M`;
  }
  if (abs >= 1_000) {
    return `${formatUnit(abs / 1_000)}K`;
  }
  if (opt.decimalDigits > 0) {
    const scale = 10 ** opt.decimalDigits;
    const totalMinorUnits = Math.round(abs * scale);
    const intPart = Math.floor(totalMinorUnits / scale);
    const minorPart = totalMinorUnits % scale;
    if (minorPart === 0) {
      return String(intPart);
    }
    const trimmedFraction = String(minorPart).padStart(opt.decimalDigits, '0').replace(/0+$/, '');
    return `${intPart}${opt.decimalSeparator}${trimmedFraction}`;
  }
  return String(Math.round(abs));
}

/** Format number into compact notation using the active currency style. */
export function formatCompactRupiah(amount: number): string {
  return formatCompactCurrency(amount);
}

export const MASKED_NOMINAL = '••••••';
export const MASKED_RUPIAH = `Rp ${MASKED_NOMINAL}`;

export function getMaskedCurrency(currency?: CurrencyOption): string {
  return `${getCurrencyPrefix(currency)}${MASKED_NOMINAL}`;
}

/** Parse digits from a formatted currency input string (e.g. "25.000" -> 25000). */
export function parseDigitsAmount(text: string): number {
  const cleanDigits = text.replace(/[^0-9]/g, '');
  if (!cleanDigits) return 0;
  const parsed = Number(cleanDigits);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Format raw numeric input text with thousand separators for active currency. */
export function formatAmountInput(text: string): string {
  const cleanDigits = text.replace(/[^0-9]/g, '');
  if (!cleanDigits) return '';
  const numeric = Number(cleanDigits);
  if (!Number.isFinite(numeric) || numeric === 0) return '';
  return Math.round(numeric)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, getActiveCurrency().thousandSeparator);
}

/** Format YYYY-MM-DD into a compact localized date label. */
export function formatDateShort(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthLabel = getMonthNames()[monthIdx] ?? parts[1];
  return `${day} ${monthLabel} ${year}`;
}

export function getOffsetIsoDate(daysOffset: number): string {
  const target = new Date();
  target.setDate(target.getDate() + daysOffset);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIsoDate(): string {
  return getOffsetIsoDate(0);
}

export function getCurrentMonthPrefix(): string {
  return getTodayIsoDate().slice(0, 7);
}

export function shiftMonthPrefix(monthPrefix: string, delta: number): string {
  const [yearStr, monthStr] = monthPrefix.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  const date = new Date(year, monthIndex + delta, 1);
  const nextYear = date.getFullYear();
  const nextMonth = String(date.getMonth() + 1).padStart(2, '0');
  return `${nextYear}-${nextMonth}`;
}

export function formatMonthLabel(monthPrefix: string): string {
  const [yearStr, monthStr] = monthPrefix.split('-');
  const monthIdx = Number(monthStr) - 1;
  return `${getFullMonths()[monthIdx] ?? monthStr} ${yearStr}`;
}

function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function formatDateObjToIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getClampedCycleStart(year: number, monthIndex: number, monthStartDay: number): Date {
  const safeDay = Math.max(1, Math.min(31, Math.round(monthStartDay)));
  const maxDay = getDaysInMonth(year, monthIndex);
  return new Date(year, monthIndex, Math.min(safeDay, maxDay));
}

export function getPeriodRange(
  periodKey: string,
  monthStartDay: number,
): { startDate: string; endDate: string } {
  const [yearStr, monthStr] = periodKey.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;

  const start = getClampedCycleStart(year, monthIndex, monthStartDay);
  const nextMonthDate = new Date(year, monthIndex + 1, 1);
  const nextStart = getClampedCycleStart(
    nextMonthDate.getFullYear(),
    nextMonthDate.getMonth(),
    monthStartDay,
  );
  const end = new Date(
    nextStart.getFullYear(),
    nextStart.getMonth(),
    nextStart.getDate() - 1,
  );

  return {
    startDate: formatDateObjToIso(start),
    endDate: formatDateObjToIso(end),
  };
}

export function getCurrentPeriodKey(monthStartDay: number): string {
  const now = new Date();
  const safeDay = Math.max(1, Math.min(31, Math.round(monthStartDay)));
  const clampedStartDay = Math.min(safeDay, getDaysInMonth(now.getFullYear(), now.getMonth()));

  if (now.getDate() >= clampedStartDay) {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${prevMonth.getFullYear()}-${String(prevMonth.getMonth() + 1).padStart(2, '0')}`;
}

/** Formats an inclusive YYYY-MM-DD range as a compact localized date range label. */
export function formatDateRangeLabel(startDate: string, endDate: string): string {
  const [y1, m1, d1] = startDate.split('-');
  const [y2, m2, d2] = endDate.split('-');
  const monthNames = getMonthNames();
  const month1 = monthNames[Number(m1) - 1] ?? m1;
  const month2 = monthNames[Number(m2) - 1] ?? m2;
  const day1 = Number(d1);
  const day2 = Number(d2);

  if (y1 === y2) {
    return `${day1} ${month1} – ${day2} ${month2} ${y2}`;
  }
  return `${day1} ${month1} ${y1} – ${day2} ${month2} ${y2}`;
}

export function formatPeriodLabel(periodKey: string, monthStartDay: number): string {
  if (monthStartDay <= 1) {
    return formatMonthLabel(periodKey);
  }

  const { startDate, endDate } = getPeriodRange(periodKey, monthStartDay);
  return formatDateRangeLabel(startDate, endDate);
}

export function formatDateGroupHeader(
  isoDate: string,
  todayIso: string,
  yesterdayIso: string,
): string {
  const shortDate = formatDateShort(isoDate);
  if (isoDate === todayIso) return `${tr('Hari Ini', 'Today')} • ${shortDate}`;
  if (isoDate === yesterdayIso) return `${tr('Kemarin', 'Yesterday')} • ${shortDate}`;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return shortDate;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const weekday = getShortWeekdays()[parsed.getDay()];
  return weekday ? `${weekday}, ${shortDate}` : shortDate;
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Shift a YYYY-MM-DD date string by the specified number of calendar days. */
export function shiftIsoDate(isoDate: string, daysOffset: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(y, m - 1, d + daysOffset);
  return formatDateObjToIso(target);
}

/** Return the inclusive start date for a rolling 1-year window ending on isoDate. */
export function getRollingYearStartIso(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(y - 1, m - 1, d + 1);
  return formatDateObjToIso(target);
}

/** Return the inclusive calendar day count between two YYYY-MM-DD dates (minimum 1). */
export function diffDaysInclusive(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.max(1, Math.round((endUtc - startUtc) / 86_400_000) + 1);
}

/**
 * Compute daily average expense stats for Dashboard insight.
 * Anchors active period start to at least firstUsedDate (unless an earlier
 * non-future expense exists) so new users aren't divided by days prior to download,
 * then naturally resets to the full billing period from the next cycle onward.
 */
export function computeDailyAverageStats(
  transactions: Transaction[],
  mode: DailyAveragePeriod,
  todayIso: string,
  currentPeriodRange: { startDate: string; endDate: string },
  firstUsedDate: string,
): {
  dailyAverageExpense: number;
  totalExpense: number;
  daysCount: number;
  hasAnyExpense: boolean;
} {
  let earliestExpenseDate: string | null = null;
  let hasAnyExpense = false;

  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.date > todayIso) continue;
    hasAnyExpense = true;
    if (!earliestExpenseDate || tx.date < earliestExpenseDate) {
      earliestExpenseDate = tx.date;
    }
  }

  const safeFirstUsed = firstUsedDate <= todayIso ? firstUsedDate : todayIso;
  const anchorDate =
    earliestExpenseDate && earliestExpenseDate < safeFirstUsed
      ? earliestExpenseDate
      : safeFirstUsed;

  let rawStartDate: string;
  let endDate = todayIso;

  if (mode === 'month') {
    rawStartDate = currentPeriodRange.startDate;
    if (currentPeriodRange.endDate < endDate) {
      endDate = currentPeriodRange.endDate;
    }
  } else if (mode === '7d') {
    rawStartDate = shiftIsoDate(todayIso, -6);
  } else if (mode === 'year') {
    rawStartDate = getRollingYearStartIso(todayIso);
  } else {
    rawStartDate = anchorDate;
  }

  const effectiveStart = rawStartDate > anchorDate ? rawStartDate : anchorDate;
  const boundedStart = effectiveStart <= endDate ? effectiveStart : endDate;

  let totalExpense = 0;
  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.date > endDate || tx.date < boundedStart) continue;
    totalExpense += tx.amount;
  }

  const daysCount = diffDaysInclusive(boundedStart, endDate);
  const dailyAverageExpense = roundCurrencyAmount(totalExpense / Math.max(1, daysCount));

  return {
    dailyAverageExpense,
    totalExpense,
    daysCount,
    hasAnyExpense,
  };
}
