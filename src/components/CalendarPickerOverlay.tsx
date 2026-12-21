import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ThemeColors } from '../constants/theme';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { getTodayIsoDate } from '../utils/format';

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

const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const WEEKDAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface CalendarPickerOverlayProps {
  value: string;
  onSelect: (isoDate: string) => void;
  onClose: () => void;
}

function parseIsoParts(isoDate: string): { year: number; monthIndex: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (match) {
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    if (monthIndex >= 0 && monthIndex <= 11) {
      return { year, monthIndex };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), monthIndex: now.getMonth() };
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function CalendarPickerOverlay({
  value,
  onSelect,
  onClose,
}: CalendarPickerOverlayProps) {
  const { colors } = useTheme();
  const { language, tr } = useLanguage();
  const fullMonths = language === 'en' ? FULL_MONTHS_EN : FULL_MONTHS_ID;
  const weekdays = language === 'en' ? WEEKDAYS_EN : WEEKDAYS_ID;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const initial = parseIsoParts(value);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.monthIndex);

  useEffect(() => {
    const parsed = parseIsoParts(value);
    setViewYear(parsed.year);
    setViewMonth(parsed.monthIndex);
  }, [value]);

  const todayIso = getTodayIsoDate();

  const weeks = useMemo(() => {
    const firstWeekdaySun = new Date(viewYear, viewMonth, 1).getDay();
    const leadingBlanks = (firstWeekdaySun + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: (number | null)[] = [];
    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push(day);
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }

    const rows: (number | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [viewYear, viewMonth]);

  const stepMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleSelectToday = () => {
    onSelect(todayIso);
    onClose();
  };

  return (
    <View style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={styles.card}>
        <View style={styles.header}>
          <Text style={styles.title}>{tr('Pilih Tanggal', 'Select Date')}</Text>
          <Pressable onPress={onClose} hitSlop={8} accessibilityLabel={tr('Tutup kalender', 'Close calendar')}>
            <Ionicons name="close" size={22} color={colors.textMuted} />
          </Pressable>
        </View>

        <View style={styles.monthBar}>
          <Pressable
            onPress={() => stepMonth(-1)}
            hitSlop={8}
            style={styles.monthNavBtn}
            accessibilityLabel={tr('Bulan sebelumnya', 'Previous month')}
          >
            <Ionicons name="chevron-back" size={18} color={colors.text} />
          </Pressable>
          <Text
            style={styles.monthTitle}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            {fullMonths[viewMonth]} {viewYear}
          </Text>
          <Pressable
            onPress={() => stepMonth(1)}
            hitSlop={8}
            style={styles.monthNavBtn}
            accessibilityLabel={tr('Bulan berikutnya', 'Next month')}
          >
            <Ionicons name="chevron-forward" size={18} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.weekRow}>
          {weekdays.map((dayLabel) => (
            <View key={dayLabel} style={styles.dayCell}>
              <Text style={styles.weekdayText}>{dayLabel}</Text>
            </View>
          ))}
        </View>

        <View style={styles.grid}>
          {weeks.map((week, rowIdx) => (
            <View key={`week-${rowIdx}`} style={styles.weekRow}>
              {week.map((day, colIdx) => {
                if (day === null) {
                  return <View key={`empty-${rowIdx}-${colIdx}`} style={styles.dayCell} />;
                }
                const cellIso = toIsoDate(viewYear, viewMonth, day);
                const isSelected = cellIso === value;
                const isToday = cellIso === todayIso;
                return (
                  <Pressable
                    key={cellIso}
                    style={styles.dayCell}
                    onPress={() => {
                      onSelect(cellIso);
                      onClose();
                    }}
                    accessibilityLabel={tr(
                      `Pilih tanggal ${day} ${fullMonths[viewMonth]} ${viewYear}`,
                      `Select date ${fullMonths[viewMonth]} ${day}, ${viewYear}`,
                    )}
                  >
                    <View
                      style={[
                        styles.dayCircle,
                        isToday && !isSelected && styles.dayCircleToday,
                        isSelected && styles.dayCircleSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          isToday && !isSelected && styles.dayTextToday,
                          isSelected && styles.dayTextSelected,
                        ]}
                      >
                        {day}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        <View style={styles.footer}>
          <Pressable style={styles.todayBtn} onPress={handleSelectToday}>
            <Text style={styles.todayBtnText}>{tr('Pilih Hari Ini', 'Select Today')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: colors.backdrop,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
      zIndex: 20,
    },
    card: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    title: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    monthBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      backgroundColor: colors.surfaceElevated,
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 12,
    },
    monthNavBtn: {
      padding: 4,
    },
    monthTitle: {
      flex: 1,
      textAlign: 'center',
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    grid: {
      gap: 4,
    },
    weekRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    dayCell: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      height: 38,
    },
    weekdayText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    dayCircle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayCircleToday: {
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    dayCircleSelected: {
      backgroundColor: colors.primary,
    },
    dayText: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.text,
    },
    dayTextToday: {
      color: colors.primary,
      fontWeight: '700',
    },
    dayTextSelected: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
    footer: {
      marginTop: 12,
      alignItems: 'flex-end',
    },
    todayBtn: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    todayBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
  });
