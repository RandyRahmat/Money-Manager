import { useMemo } from 'react';
import { GestureResponderEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { formatRupiah, getMaskedCurrency } from '../utils/format';

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  data: DonutSlice[];
  total: number;
  centerLabel: string;
  selectedId?: string | null;
  hideBalances?: boolean;
  onSelectSlice?: (id: string | null) => void;
  size?: number;
  strokeWidth?: number;
}

export function DonutChart({
  data,
  total,
  centerLabel,
  selectedId = null,
  hideBalances = false,
  onSelectSlice,
  size = 216,
  strokeWidth = 28,
}: DonutChartProps) {
  const { colors } = useTheme();
  const { currency } = useCurrency();
  useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const center = size / 2;
  const radius = (size - strokeWidth - 8) / 2;
  const circumference = 2 * Math.PI * radius;

  const selectedSlice = useMemo(
    () => (selectedId ? data.find((item) => item.id === selectedId) ?? null : null),
    [data, selectedId],
  );

  const slices = useMemo(() => {
    if (total <= 0 || data.length === 0) return [];

    let offset = 0;
    return data.map((item) => {
      const rawLength = (item.value / total) * circumference;
      const gap = data.length > 1 && rawLength > 8 ? 2 : 0;
      const dashLength = Math.max(1.5, rawLength - gap);
      const slice = {
        ...item,
        dashLength,
        offset,
        rawLength,
      };
      offset += rawLength;
      return slice;
    });
  }, [data, total, circumference]);

  const handlePressChart = (event: GestureResponderEvent) => {
    if (!onSelectSlice || slices.length === 0 || total <= 0) return;

    const { locationX, locationY } = event.nativeEvent;
    if (!Number.isFinite(locationX) || !Number.isFinite(locationY)) return;

    const dx = locationX - center;
    const dy = locationY - center;
    const distance = Math.hypot(dx, dy);

    const innerRadius = Math.max(0, radius - strokeWidth / 2 - 3);
    const outerRadius = radius + strokeWidth / 2 + 4;
    if (distance < innerRadius || distance > outerRadius) {
      if (selectedId) {
        onSelectSlice(null);
      }
      return;
    }

    // G rotated -90deg puts offset 0 at 12 o'clock and sweeps clockwise.
    const angle = (Math.atan2(dx, -dy) + 2 * Math.PI) % (2 * Math.PI);
    const arcPosition = (angle / (2 * Math.PI)) * circumference;

    const hitSlice = slices.find(
      (slice) => arcPosition >= slice.offset && arcPosition <= slice.offset + slice.rawLength,
    );
    if (!hitSlice) {
      if (selectedId) {
        onSelectSlice(null);
      }
      return;
    }

    onSelectSlice(hitSlice.id === selectedId ? null : hitSlice.id);
  };

  const displayTitle = selectedSlice
    ? `${selectedSlice.label} (${((selectedSlice.value / total) * 100).toFixed(1)}%)`
    : centerLabel;
  const displayValue = selectedSlice ? selectedSlice.value : total;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size} pointerEvents="none">
        <G origin={`${center}, ${center}`} rotation={-90}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={colors.surfaceElevated}
            strokeWidth={strokeWidth}
            fill="none"
          />

          {slices.map((slice) => {
            const isSelected = slice.id === selectedId;
            const dimmed = Boolean(selectedId && !isSelected);

            return (
              <Circle
                key={slice.id}
                cx={center}
                cy={center}
                r={radius}
                stroke={slice.color}
                strokeWidth={isSelected ? strokeWidth + 5 : strokeWidth}
                strokeOpacity={dimmed ? 0.35 : 1}
                strokeDasharray={`${slice.dashLength} ${circumference}`}
                strokeDashoffset={-slice.offset}
                strokeLinecap="butt"
                fill="none"
              />
            );
          })}
        </G>
      </Svg>

      <View
        pointerEvents="none"
        style={[
          styles.centerContent,
          {
            width: size - strokeWidth * 2 - 22,
          },
        ]}
      >
        <Text style={styles.centerLabel} numberOfLines={2}>
          {displayTitle}
        </Text>
        <Text
          style={styles.centerAmount}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.65}
        >
          {hideBalances ? getMaskedCurrency(currency) : formatRupiah(displayValue)}
        </Text>
      </View>

      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={handlePressChart}
        disabled={!onSelectSlice || slices.length === 0 || total <= 0}
      />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    centerContent: {
      position: 'absolute',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
    },
    centerLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
      textAlign: 'center',
    },
    centerAmount: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.text,
      marginTop: 4,
      textAlign: 'center',
      fontVariant: ['tabular-nums'],
    },
  });
