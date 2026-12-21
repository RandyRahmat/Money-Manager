import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  getLocalizedCategoryName,
  getLocalizedSubCategoryName,
} from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { Category } from '../types/finance';
import { triggerSubtleFeedback } from '../utils/haptics';

interface CategoryPickerPanelProps {
  categories: Category[];
  selectedCategoryId: string;
  selectedSubCategoryId: string;
  subCategoriesEnabled?: boolean;
  onSelectCategory: (categoryId: string) => void;
  onSelectSubCategory: (subCategoryId: string) => void;
  onDone: () => void;
}

/**
 * Docked bottom panel for picking a category (left) and optional sub-category (right),
 * matching the footprint and strip header of AmountCalculatorKeypad.
 */
export function CategoryPickerPanel({
  categories,
  selectedCategoryId,
  selectedSubCategoryId,
  subCategoriesEnabled = false,
  onSelectCategory,
  onSelectSubCategory,
  onDone,
}: CategoryPickerPanelProps) {
  const { colors } = useTheme();
  const { language, tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId),
    [categories, selectedCategoryId],
  );
  const subCategories = selectedCategory?.subCategories ?? [];
  const hasAnySubCategoriesInList = useMemo(
    () => subCategoriesEnabled && categories.some((c) => (c.subCategories?.length ?? 0) > 0),
    [categories, subCategoriesEnabled],
  );

  const categoryGridRows = useMemo(() => {
    const rows: Category[][] = [];
    for (let i = 0; i < categories.length; i += 3) {
      rows.push(categories.slice(i, i + 3));
    }
    return rows;
  }, [categories]);

  const handlePressCategory = (cat: Category) => {
    triggerSubtleFeedback(8);
    onSelectCategory(cat.id);
    if (!subCategoriesEnabled || !cat.subCategories || cat.subCategories.length === 0) {
      onDone();
    }
  };

  const handlePressSubCategory = (subId: string) => {
    triggerSubtleFeedback(8);
    onSelectSubCategory(subId);
    onDone();
  };

  return (
    <View style={styles.container}>
      <View style={styles.topStrip}>
        <Text style={styles.stripLabel}>
          {hasAnySubCategoriesInList
            ? tr('Pilih Kategori & Sub-Kategori', 'Select Category & Subcategory')
            : tr('Pilih Kategori', 'Select Category')}
        </Text>
        <Pressable
          onPress={onDone}
          hitSlop={8}
          style={styles.doneBtn}
          accessibilityLabel={tr('Selesai memilih kategori', 'Done selecting category')}
        >
          <Ionicons name="chevron-down" size={16} color={colors.primary} />
          <Text style={styles.doneBtnText}>{tr('Selesai', 'Done')}</Text>
        </Pressable>
      </View>

      <View style={styles.splitRow}>
        {hasAnySubCategoriesInList ? (
          <ScrollView
            style={styles.categoryColumn}
            contentContainerStyle={styles.columnContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {categories.map((cat) => {
              const selected = cat.id === selectedCategoryId;
              const hasSub = (cat.subCategories?.length ?? 0) > 0;
              const catName = getLocalizedCategoryName(cat, language);
              return (
                <Pressable
                  key={cat.id}
                  style={({ pressed }) => [
                    styles.categoryItem,
                    selected && styles.categoryItemSelected,
                    pressed && styles.itemPressed,
                  ]}
                  onPress={() => handlePressCategory(cat)}
                  accessibilityRole="button"
                  accessibilityLabel={`${tr('Kategori', 'Category')} ${catName}`}
                >
                  <View
                    style={[
                      styles.catIconBox,
                      { backgroundColor: selected ? colors.primary : `${cat.color}18` },
                    ]}
                  >
                    <Ionicons
                      name={(cat.icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'}
                      size={15}
                      color={selected ? '#FFFFFF' : cat.color}
                    />
                  </View>
                  <Text
                    style={[styles.categoryText, selected && styles.categoryTextSelected]}
                    numberOfLines={1}
                  >
                    {catName}
                  </Text>
                  {hasSub ? (
                    <Ionicons
                      name="chevron-forward"
                      size={13}
                      color={selected ? colors.primary : colors.textMuted}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        ) : (
          <ScrollView
            style={styles.categoryColumnFull}
            contentContainerStyle={styles.gridContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {categoryGridRows.map((row, rowIdx) => (
              <View key={`picker-grid-row-${rowIdx}`} style={styles.gridRow}>
                {row.map((cat) => {
                  const selected = cat.id === selectedCategoryId;
                  const catName = getLocalizedCategoryName(cat, language);
                  return (
                    <View key={cat.id} style={styles.gridCol}>
                      <Pressable
                        style={({ pressed }) => [
                          styles.gridTile,
                          selected && styles.categoryItemSelected,
                          pressed && styles.itemPressed,
                        ]}
                        onPress={() => handlePressCategory(cat)}
                        accessibilityRole="button"
                        accessibilityLabel={`${tr('Kategori', 'Category')} ${catName}`}
                      >
                        <View
                          style={[
                            styles.gridIconBox,
                            { backgroundColor: selected ? colors.primary : `${cat.color}18` },
                          ]}
                        >
                          <Ionicons
                            name={(cat.icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'}
                            size={13}
                            color={selected ? '#FFFFFF' : cat.color}
                          />
                        </View>
                        <Text
                          style={[styles.gridTileText, selected && styles.categoryTextSelected]}
                          numberOfLines={1}
                        >
                          {catName}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
                {Array.from({ length: 3 - row.length }).map((_, emptyIdx) => (
                  <View
                    key={`picker-grid-spacer-${rowIdx}-${emptyIdx}`}
                    style={styles.gridCol}
                  />
                ))}
              </View>
            ))}
          </ScrollView>
        )}

        {hasAnySubCategoriesInList ? (
          <View style={styles.subColumnWrap}>
            {subCategories.length > 0 ? (
              <ScrollView
                style={styles.subColumn}
                contentContainerStyle={styles.columnContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <Text style={styles.subHeader}>{tr('Sub-Kategori', 'Subcategories')}</Text>
                <Pressable
                  style={({ pressed }) => [
                    styles.subItem,
                    !selectedSubCategoryId && styles.subItemSelected,
                    pressed && styles.itemPressed,
                  ]}
                  onPress={() => handlePressSubCategory('')}
                >
                  <Text
                    style={[
                      styles.subItemText,
                      !selectedSubCategoryId && styles.subItemTextSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {tr('Umum (Semua)', 'General (All)')}
                  </Text>
                </Pressable>
                {subCategories.map((sub) => {
                  const selected = sub.id === selectedSubCategoryId;
                  return (
                    <Pressable
                      key={sub.id}
                      style={({ pressed }) => [
                        styles.subItem,
                        selected && styles.subItemSelected,
                        pressed && styles.itemPressed,
                      ]}
                      onPress={() => handlePressSubCategory(sub.id)}
                    >
                      <Text
                        style={[styles.subItemText, selected && styles.subItemTextSelected]}
                        numberOfLines={1}
                      >
                        {getLocalizedSubCategoryName(sub, language)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.emptySubBox}>
                <Ionicons name="layers-outline" size={20} color={colors.textMuted} />
                <Text style={styles.emptySubText}>{tr('Tanpa sub-kategori', 'No subcategories')}</Text>
              </View>
            )}
          </View>
        ) : null}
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
    doneBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingVertical: 2,
      paddingHorizontal: 6,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
    },
    doneBtnText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primary,
    },
    splitRow: {
      flexDirection: 'row',
      height: 220,
      gap: 8,
    },
    categoryColumn: {
      flex: 1.15,
    },
    categoryColumnFull: {
      flex: 1,
    },
    columnContent: {
      gap: 6,
      paddingBottom: 4,
    },
    gridContent: {
      gap: 6,
      paddingBottom: 4,
    },
    gridRow: {
      flexDirection: 'row',
      gap: 6,
    },
    gridCol: {
      flex: 1,
      flexBasis: 0,
      minWidth: 0,
    },
    gridTile: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 8,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    gridIconBox: {
      width: 24,
      height: 24,
      borderRadius: 7,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gridTileText: {
      flex: 1,
      minWidth: 0,
      fontSize: 11.5,
      fontWeight: '600',
      color: colors.text,
    },
    categoryItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 9,
      paddingVertical: 7,
      borderRadius: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    categoryItemSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    itemPressed: {
      opacity: 0.75,
    },
    catIconBox: {
      width: 26,
      height: 26,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    categoryText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.text,
    },
    categoryTextSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    subColumnWrap: {
      flex: 0.85,
      borderLeftWidth: 1,
      borderLeftColor: colors.border,
      paddingLeft: 8,
    },
    subColumn: {
      flex: 1,
    },
    subHeader: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textMuted,
      marginBottom: 2,
      paddingHorizontal: 2,
    },
    subItem: {
      paddingHorizontal: 10,
      paddingVertical: 9,
      borderRadius: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    subItemSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    subItemText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    subItemTextSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    emptySubBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 8,
    },
    emptySubText: {
      fontSize: 11,
      color: colors.textMuted,
      textAlign: 'center',
    },
  });
