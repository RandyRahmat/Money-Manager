import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NativeGesture } from 'react-native-gesture-handler';
import { getLocalizedCategoryName } from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { Category } from '../types/finance';
import { formatRupiah } from '../utils/format';
import { DraggableSortList } from './DraggableSortList';

interface DraggableCategoryListProps {
  categories: Category[];
  scrollGesture?: NativeGesture;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onManageSubCategories?: (category: Category) => void;
  onEdit: (category: Category) => void;
  onDelete: (category: Category) => void;
  onDragStateChange: (dragging: boolean) => void;
}

export function DraggableCategoryList({
  categories,
  scrollGesture,
  onReorder,
  onManageSubCategories,
  onEdit,
  onDelete,
  onDragStateChange,
}: DraggableCategoryListProps) {
  const { colors } = useTheme();
  useCurrency();
  const { language, tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const canDelete = categories.length > 1;

  return (
    <DraggableSortList
      items={categories}
      defaultRowHeight={56}
      scrollGesture={scrollGesture}
      onReorder={onReorder}
      onDragStateChange={onDragStateChange}
      getHandleAccessibilityLabel={(cat) =>
        tr(
          `Tahan dan geser untuk mengurutkan ${getLocalizedCategoryName(cat, language)}`,
          `Hold and drag to reorder ${getLocalizedCategoryName(cat, language)}`,
        )
      }
      renderContent={(cat) => {
        const catName = getLocalizedCategoryName(cat, language);
        return (
          <>
            <View style={styles.catIconBox}>
              <Ionicons
                name={(cat.icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'}
                size={18}
                color={cat.color}
              />
            </View>

            <View style={styles.catInfo}>
              <Text style={styles.catName} numberOfLines={1}>
                {catName}
              </Text>
              {cat.type === 'expense' && cat.monthlyBudget && cat.monthlyBudget > 0 ? (
                <Text style={styles.catBudget} numberOfLines={1}>
                  {tr(
                    `Anggaran ${formatRupiah(cat.monthlyBudget)}/bln`,
                    `Budget ${formatRupiah(cat.monthlyBudget)}/mo`,
                  )}
                </Text>
              ) : null}
            </View>

            {onManageSubCategories ? (
              <Pressable
                style={styles.subActionBtn}
                onPress={() => onManageSubCategories(cat)}
                hitSlop={6}
                accessibilityLabel={tr(`Kelola sub-kategori ${catName}`, `Manage ${catName} subcategories`)}
              >
                <Ionicons name="add" size={13} color={colors.primary} />
                <Text style={styles.subActionText}>
                  {cat.subCategories && cat.subCategories.length > 0
                    ? `${cat.subCategories.length} sub`
                    : 'Sub'}
                </Text>
              </Pressable>
            ) : null}

            <View style={styles.catActions}>
              <Pressable
                onPress={() => onEdit(cat)}
                hitSlop={6}
                accessibilityLabel={tr(`Edit kategori ${catName}`, `Edit category ${catName}`)}
                style={styles.iconActionBtn}
              >
                <Ionicons name="create-outline" size={17} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={() => onDelete(cat)}
                hitSlop={6}
                accessibilityLabel={tr(`Hapus kategori ${catName}`, `Delete category ${catName}`)}
                style={styles.iconActionBtn}
              >
                <Ionicons
                  name="trash-outline"
                  size={17}
                  color={canDelete ? colors.textMuted : colors.border}
                />
              </Pressable>
            </View>
          </>
        );
      }}
    />
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    catIconBox: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    catInfo: {
      flex: 1,
    },
    catName: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    catBudget: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 1,
    },
    subActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    subActionText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primary,
    },
    catActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    iconActionBtn: {
      padding: 3,
    },
  });
