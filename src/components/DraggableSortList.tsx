import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { GestureDetector, NativeGesture, usePanGesture } from 'react-native-gesture-handler';
import { ThemeColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';

const ROW_GAP = 10;
const SHIFT_DURATION_MS = 130;
const SETTLE_DURATION_MS = 110;

interface DraggableSortListProps<T extends { id: string }> {
  items: T[];
  defaultRowHeight?: number;
  scrollGesture?: NativeGesture;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onDragStateChange: (dragging: boolean) => void;
  getHandleAccessibilityLabel?: (item: T) => string;
  renderContent: (item: T, isDragging: boolean) => ReactNode;
}

interface DraggableRowProps<T extends { id: string }> {
  item: T;
  isDragging: boolean;
  translateY: Animated.Value;
  scrollGesture?: NativeGesture;
  styles: ReturnType<typeof createStyles>;
  handleAccessibilityLabel: string;
  onMeasureRow: (height: number) => void;
  onDragStart: (itemId: string) => void;
  onDragMove: (dy: number) => void;
  onDragEnd: (commit: boolean) => void;
  renderContent: (item: T, isDragging: boolean) => ReactNode;
}

function DraggableSortRow<T extends { id: string }>({
  item,
  isDragging,
  translateY,
  scrollGesture,
  styles,
  handleAccessibilityLabel,
  onMeasureRow,
  onDragStart,
  onDragMove,
  onDragEnd,
  renderContent,
}: DraggableRowProps<T>) {
  const callbacksRef = useRef({ itemId: item.id, onDragStart, onDragMove, onDragEnd });
  callbacksRef.current = { itemId: item.id, onDragStart, onDragMove, onDragEnd };
  const activatedRef = useRef(false);

  const panGesture = usePanGesture({
    disableReanimated: true,
    runOnJS: true,
    minDistance: 0,
    shouldCancelWhenOutside: false,
    hitSlop: { top: 6, bottom: 6, left: 10, right: 10 },
    block: scrollGesture,
    onActivate: () => {
      activatedRef.current = true;
      callbacksRef.current.onDragStart(callbacksRef.current.itemId);
    },
    onUpdate: (event) => {
      if (!activatedRef.current) return;
      callbacksRef.current.onDragMove(event.translationY);
    },
    onFinalize: (event) => {
      if (!activatedRef.current) return;
      activatedRef.current = false;
      callbacksRef.current.onDragEnd(!event.canceled);
    },
  });

  return (
    <Animated.View
      onLayout={(e) => onMeasureRow(e.nativeEvent.layout.height)}
      style={[
        styles.row,
        isDragging && styles.rowDragging,
        { transform: [{ translateY }] },
      ]}
    >
      <GestureDetector gesture={panGesture}>
        <View style={styles.dragHandle} accessibilityLabel={handleAccessibilityLabel}>
          <View style={[styles.handleLine, isDragging && styles.handleLineActive]} />
          <View style={[styles.handleLine, isDragging && styles.handleLineActive]} />
        </View>
      </GestureDetector>

      {renderContent(item, isDragging)}
    </Animated.View>
  );
}

function getSlotForIndex(idx: number, startIdx: number, hoverIdx: number): number {
  if (idx === startIdx) return hoverIdx;
  if (startIdx < hoverIdx && idx > startIdx && idx <= hoverIdx) return idx - 1;
  if (startIdx > hoverIdx && idx >= hoverIdx && idx < startIdx) return idx + 1;
  return idx;
}

export function DraggableSortList<T extends { id: string }>({
  items,
  defaultRowHeight = 56,
  scrollGesture,
  onReorder,
  onDragStateChange,
  getHandleAccessibilityLabel,
  renderContent,
}: DraggableSortListProps<T>) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [rowHeight, setRowHeight] = useState(defaultRowHeight);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const stride = rowHeight + ROW_GAP;
  const strideRef = useRef(stride);
  strideRef.current = stride;

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const rowAnimsRef = useRef<Map<string, Animated.Value>>(new Map());
  const activeIdRef = useRef<string | null>(null);
  const startIndexRef = useRef<number | null>(null);
  const hoverIndexRef = useRef<number | null>(null);
  const isSettlingRef = useRef(false);

  const getRowAnim = useCallback((id: string, fallbackIndex: number) => {
    let anim = rowAnimsRef.current.get(id);
    if (!anim) {
      anim = new Animated.Value(fallbackIndex * strideRef.current);
      rowAnimsRef.current.set(id, anim);
    }
    return anim;
  }, []);

  useEffect(() => {
    if (activeIdRef.current !== null || isSettlingRef.current) return;
    items.forEach((item, idx) => {
      const anim = getRowAnim(item.id, idx);
      anim.stopAnimation();
      anim.setValue(idx * stride);
    });
  }, [items, stride, getRowAnim]);

  const handleMeasureRow = useCallback((measuredHeight: number) => {
    if (activeIdRef.current !== null || isSettlingRef.current) return;
    if (measuredHeight > 0 && Math.abs(measuredHeight - (strideRef.current - ROW_GAP)) > 0.5) {
      setRowHeight(measuredHeight);
    }
  }, []);

  const animateSiblings = useCallback(
    (startIdx: number, nextHover: number) => {
      const currentStride = strideRef.current;
      itemsRef.current.forEach((item, idx) => {
        if (idx === startIdx) return;
        const targetSlot = getSlotForIndex(idx, startIdx, nextHover);
        const anim = getRowAnim(item.id, idx);
        anim.stopAnimation();
        Animated.timing(anim, {
          toValue: targetSlot * currentStride,
          duration: SHIFT_DURATION_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      });
    },
    [getRowAnim],
  );

  const handleDragStart = useCallback(
    (itemId: string) => {
      if (isSettlingRef.current) return;
      const index = itemsRef.current.findIndex((item) => item.id === itemId);
      if (index === -1) return;

      activeIdRef.current = itemId;
      startIndexRef.current = index;
      hoverIndexRef.current = index;
      setDraggingId(itemId);
      onDragStateChange(true);
    },
    [onDragStateChange],
  );

  const handleDragMove = useCallback(
    (dy: number) => {
      if (isSettlingRef.current) return;
      const itemId = activeIdRef.current;
      const startIdx = startIndexRef.current;
      if (!itemId || startIdx === null) return;

      const currentStride = strideRef.current;
      const maxIdx = Math.max(0, itemsRef.current.length - 1);
      const rawY = startIdx * currentStride + dy;
      const clampedY = Math.max(0, Math.min(maxIdx * currentStride, rawY));

      getRowAnim(itemId, startIdx).setValue(clampedY);

      const nextHover = Math.max(0, Math.min(maxIdx, Math.round(clampedY / currentStride)));
      if (nextHover !== hoverIndexRef.current) {
        hoverIndexRef.current = nextHover;
        animateSiblings(startIdx, nextHover);
      }
    },
    [animateSiblings, getRowAnim],
  );

  const handleDragEnd = useCallback(
    (commit: boolean) => {
      if (isSettlingRef.current) return;
      const itemId = activeIdRef.current;
      const startIdx = startIndexRef.current;
      const hoverIdx = hoverIndexRef.current;

      if (!itemId || startIdx === null || hoverIdx === null) {
        activeIdRef.current = null;
        startIndexRef.current = null;
        hoverIndexRef.current = null;
        setDraggingId(null);
        onDragStateChange(false);
        return;
      }

      isSettlingRef.current = true;
      const finalHover = commit ? hoverIdx : startIdx;
      const currentStride = strideRef.current;

      const settleAnimations = itemsRef.current.map((item, idx) => {
        const finalSlot = getSlotForIndex(idx, startIdx, finalHover);
        const anim = getRowAnim(item.id, idx);
        anim.stopAnimation();
        return Animated.timing(anim, {
          toValue: finalSlot * currentStride,
          duration: SETTLE_DURATION_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        });
      });

      Animated.parallel(settleAnimations, { stopTogether: false }).start(() => {
        activeIdRef.current = null;
        startIndexRef.current = null;
        hoverIndexRef.current = null;
        isSettlingRef.current = false;

        setDraggingId(null);
        if (commit && startIdx !== finalHover) {
          onReorder(startIdx, finalHover);
        }
        onDragStateChange(false);
      });
    },
    [getRowAnim, onDragStateChange, onReorder],
  );

  const listHeight = items.length > 0 ? items.length * stride - ROW_GAP : 0;

  return (
    <View style={[styles.list, { height: listHeight }]}>
      {items.map((item, idx) => (
        <DraggableSortRow
          key={item.id}
          item={item}
          isDragging={draggingId === item.id}
          translateY={getRowAnim(item.id, idx)}
          scrollGesture={scrollGesture}
          styles={styles}
          handleAccessibilityLabel={
            getHandleAccessibilityLabel?.(item) ?? 'Tahan dan geser untuk mengurutkan'
          }
          onMeasureRow={handleMeasureRow}
          onDragStart={handleDragStart}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
          renderContent={renderContent}
        />
      ))}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    list: {
      position: 'relative',
      overflow: 'hidden',
    },
    row: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 12,
      paddingVertical: 10,
      paddingHorizontal: 10,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
      zIndex: 1,
    },
    rowDragging: {
      zIndex: 20,
      elevation: 6,
      backgroundColor: colors.surfaceElevated,
      borderColor: colors.primary,
    },
    dragHandle: {
      width: 34,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    handleLine: {
      width: 18,
      height: 2.5,
      borderRadius: 2,
      backgroundColor: colors.textMuted,
    },
    handleLineActive: {
      backgroundColor: colors.primary,
    },
  });
