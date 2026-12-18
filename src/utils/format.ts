import { DailyAveragePeriod, Transaction } from '../types/finance';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const FULL_MONTHS = [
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
const SHORT_WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/** Format number with Indonesian thousand separators without currency prefix (e.g. 150.000). */
export function formatNominal(amount: number): string {
  const absRounded = Math.round(Math.abs(amount));
  const formatted = absRounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return amount < 0 ? `-${formatted}` : formatted;
}

/** Format number as Indonesian Rupiah without decimals (e.g. Rp 150.000). */
export function formatRupiah(amount: number): string {
  const formatted = formatNominal(Math.abs(amount));
  return amount < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

/** Format number into compact Indonesian notation for tight spaces like calendar cells (e.g. 150rb, 1,5jt). */
export function formatCompactRupiah(amount: number): string {
  const abs = Math.abs(amount);
  const formatUnit = (value: number) =>
    value >= 100
      ? String(Math.round(value))
      : value.toFixed(1).replace(/\.0$/, '').replace('.', ',');

  if (abs >= 1_000_000_000) {
    return `${formatUnit(abs / 1_000_000_000)}M`;
  }
  if (abs >= 1_000_000) {
    return `${formatUnit(abs / 1_000_000)}jt`;
  }
  if (abs >= 1_000) {
    return `${formatUnit(abs / 1_000)}rb`;
  }
  return String(Math.round(abs));
}

export const MASKED_NOMINAL = '••••••';
export const MASKED_RUPIAH = `Rp ${MASKED_NOMINAL}`;

/** Parse digits from a formatted currency input string (e.g. "25.000" -> 25000). */
export function parseDigitsAmount(text: string): number {
  const cleanDigits = text.replace(/[^0-9]/g, '');
  if (!cleanDigits) return 0;
  const parsed = Number(cleanDigits);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Format raw numeric input text with Indonesian thousand separators (e.g. "25000" -> "25.000"). */
export function formatAmountInput(text: string): string {
  const cleanDigits = text.replace(/[^0-9]/g, '');
  if (!cleanDigits) return '';
  const numeric = Number(cleanDigits);
  if (!Number.isFinite(numeric) || numeric === 0) return '';
  return Math.round(numeric)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Format YYYY-MM-DD into a compact Indonesian date label. */
export function formatDateShort(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthLabel = MONTH_NAMES[monthIdx] ?? parts[1];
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
  return `${FULL_MONTHS[monthIdx] ?? monthStr} ${yearStr}`;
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

/** Formats an inclusive YYYY-MM-DD range as a compact Indonesian date range label. */
export function formatDateRangeLabel(startDate: string, endDate: string): string {
  const [y1, m1, d1] = startDate.split('-');
  const [y2, m2, d2] = endDate.split('-');
  const month1 = MONTH_NAMES[Number(m1) - 1] ?? m1;
  const month2 = MONTH_NAMES[Number(m2) - 1] ?? m2;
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
  if (isoDate === todayIso) return `Hari Ini • ${shortDate}`;
  if (isoDate === yesterdayIso) return `Kemarin • ${shortDate}`;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return shortDate;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const weekday = SHORT_WEEKDAYS[parsed.getDay()];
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
  const dailyAverageExpense = Math.round(totalExpense / Math.max(1, daysCount));

  return {
    dailyAverageExpense,
    totalExpense,
    daysCount,
    hasAnyExpense,
  };
}
