import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NativeGesture, ScrollView } from 'react-native-gesture-handler';
import { CategoryFormModal } from '../components/CategoryFormModal';
import { DraggableCategoryList } from '../components/DraggableCategoryList';
import { DraggableWalletList } from '../components/DraggableWalletList';
import { SubCategoryModal } from '../components/SubCategoryModal';
import { WalletFormModal } from '../components/WalletFormModal';
import { getLocalizedCategoryName, getLocalizedWalletName } from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useDialog } from '../context/DialogContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  Category,
  CategoryType,
  NewCategoryInput,
  NewWalletInput,
  SubCategory,
  SubCategorySettings,
  Transaction,
  Wallet,
} from '../types/finance';

interface WalletsScreenProps {
  section: 'wallets' | 'categories';
  wallets: Wallet[];
  walletBalances: Map<string, number>;
  transactions: Transaction[];
  categories: Category[];
  hideBalances: boolean;
  subCategorySettings?: SubCategorySettings;
  onToggleHideBalances: () => void;
  onToggleSubCategory?: (type: CategoryType) => void;
  onAdjustWallet: (wallet: Wallet) => void;
  onAddWallet: (name: string, initialBalance: number, icon?: string) => void;
  onUpdateWallet: (walletId: string, input: NewWalletInput) => void;
  onDeleteWallet: (walletId: string) => void;
  onReorderWallets: (fromIndex: number, toIndex: number) => void;
  onAddCategory: (input: NewCategoryInput) => void;
  onUpdateCategory: (categoryId: string, input: NewCategoryInput) => void;
  onDeleteCategory: (categoryId: string) => void;
  onReorderCategories: (type: CategoryType, fromIndex: number, toIndex: number) => void;
}

export function WalletsScreen({
  section,
  wallets,
  walletBalances,
  transactions,
  categories,
  hideBalances,
  subCategorySettings = { expense: false, income: false },
  onToggleHideBalances,
  onToggleSubCategory,
  onAdjustWallet,
  onAddWallet,
  onUpdateWallet,
  onDeleteWallet,
  onReorderWallets,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onReorderCategories,
}: WalletsScreenProps) {
  const { colors } = useTheme();
  const { language, tr } = useLanguage();
  const { showAlert, confirmAction } = useDialog();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [walletModalVisible, setWalletModalVisible] = useState(false);
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [categoryTab, setCategoryTab] = useState<CategoryType>('expense');
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [subCategoryTarget, setSubCategoryTarget] = useState<Category | null>(null);
  const [isDraggingWallet, setIsDraggingWallet] = useState(false);
  const [isDraggingCategory, setIsDraggingCategory] = useState(false);
  const [scrollGesture, setScrollGesture] = useState<NativeGesture | undefined>(undefined);

  const handleScrollGestureUpdate = useCallback((gesture: NativeGesture) => {
    setScrollGesture((prev) => (prev?.handlerTag === gesture.handlerTag ? prev : gesture));
  }, []);

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.type === categoryTab),
    [categories, categoryTab],
  );

  const openAddWallet = () => {
    setEditingWallet(null);
    setWalletModalVisible(true);
  };

  const openEditWallet = (wallet: Wallet) => {
    setEditingWallet(wallet);
    setWalletModalVisible(true);
  };

  const handleSaveWallet = (input: NewWalletInput, editingId?: string) => {
    if (editingId) {
      onUpdateWallet(editingId, input);
    } else {
      onAddWallet(input.name, input.initialBalance, input.icon);
    }
  };

  const confirmDeleteWallet = (wallet: Wallet) => {
    if (wallets.length <= 1) {
      showAlert(
        tr('Tidak Bisa Menghapus', 'Cannot Delete'),
        tr('Minimal harus ada 1 dompet yang aktif.', 'At least 1 active wallet is required.'),
      );
      return;
    }

    const walletName = getLocalizedWalletName(wallet, language);
    const relatedTxCount = transactions.filter(
      (tx) => tx.walletId === wallet.id || tx.toWalletId === wallet.id,
    ).length;
    const message =
      relatedTxCount > 0
        ? tr(
            `Dompet "${walletName}" memiliki ${relatedTxCount} transaksi. Menghapus dompet ini juga akan menghapus transaksi terkait. Lanjutkan?`,
            `Wallet "${walletName}" has ${relatedTxCount} transactions. Deleting this wallet will also remove its transactions. Continue?`,
          )
        : tr(
            `Yakin ingin menghapus dompet "${walletName}"?`,
            `Are you sure you want to delete wallet "${walletName}"?`,
          );

    confirmAction({
      title: tr('Hapus Dompet', 'Delete Wallet'),
      message,
      confirmLabel: tr('Hapus', 'Delete'),
      tone: 'danger',
      onConfirm: () => onDeleteWallet(wallet.id),
    });
  };

  const openAddCategory = () => {
    setEditingCategory(null);
    setCategoryModalVisible(true);
  };

  const openEditCategory = (cat: Category) => {
    setEditingCategory(cat);
    setCategoryModalVisible(true);
  };

  const handleSaveCategory = (input: NewCategoryInput, editingId?: string) => {
    if (editingId) {
      onUpdateCategory(editingId, input);
      if (editingCategory && input.type !== editingCategory.type) {
        setCategoryTab(input.type);
      }
    } else {
      onAddCategory(input);
      setCategoryTab(input.type);
    }
  };

  const canChangeEditingCategoryType = useMemo(() => {
    if (!editingCategory) return true;
    return categories.some(
      (c) => c.type === editingCategory.type && c.id !== editingCategory.id,
    );
  }, [categories, editingCategory]);

  const editingCategoryRelatedCount = useMemo(() => {
    if (!editingCategory) return 0;
    return transactions.filter(
      (tx) => tx.type !== 'transfer' && tx.categoryId === editingCategory.id,
    ).length;
  }, [transactions, editingCategory]);

  const handleSaveSubCategories = (categoryId: string, subCategories: SubCategory[]) => {
    const target = categories.find((c) => c.id === categoryId);
    if (!target) return;
    onUpdateCategory(categoryId, {
      name: target.name,
      type: target.type,
      icon: target.icon,
      color: target.color,
      subCategories,
      monthlyBudget: target.monthlyBudget,
    });
  };

  const confirmDeleteCategory = (cat: Category) => {
    const sameTypeOthers = categories.filter((c) => c.type === cat.type && c.id !== cat.id);
    if (sameTypeOthers.length === 0) {
      showAlert(
        tr('Tidak Bisa Menghapus', 'Cannot Delete'),
        tr('Minimal harus ada 1 kategori untuk jenis ini.', 'At least 1 category is required for this type.'),
      );
      return;
    }

    const relatedTxCount = transactions.filter((tx) => tx.categoryId === cat.id).length;
    const catName = getLocalizedCategoryName(cat, language);
    const fallbackName = getLocalizedCategoryName(sameTypeOthers[0], language);
    const message =
      relatedTxCount > 0
        ? tr(
            `Kategori "${catName}" dipakai pada ${relatedTxCount} transaksi. Jika dihapus, transaksi terkait akan dipindahkan ke kategori "${fallbackName}". Lanjutkan?`,
            `Category "${catName}" is used by ${relatedTxCount} transactions. If deleted, those transactions will move to "${fallbackName}". Continue?`,
          )
        : tr(
            `Yakin ingin menghapus kategori "${catName}"?`,
            `Are you sure you want to delete category "${catName}"?`,
          );

    confirmAction({
      title: tr('Hapus Kategori', 'Delete Category'),
      message,
      confirmLabel: tr('Hapus', 'Delete'),
      tone: 'danger',
      onConfirm: () => onDeleteCategory(cat.id),
    });
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
      scrollEnabled={!isDraggingWallet && !isDraggingCategory}
      disallowInterruption={false}
      onGestureUpdate_CAN_CAUSE_INFINITE_RERENDER={handleScrollGestureUpdate}
    >
      {section === 'wallets' ? (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} numberOfLines={1}>
              {tr('Daftar Dompet', 'Wallets List')}
            </Text>
            <View style={styles.sectionActions}>
              <Pressable
                onPress={onToggleHideBalances}
                hitSlop={8}
                style={styles.eyeToggleBtn}
                accessibilityLabel={
                  hideBalances
                    ? tr('Tampilkan saldo', 'Show balances')
                    : tr('Sembunyikan saldo', 'Hide balances')
                }
              >
                <Ionicons
                  name={hideBalances ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={colors.textMuted}
                />
              </Pressable>
              <Pressable
                style={styles.smallAddBtn}
                onPress={openAddWallet}
                accessibilityLabel={tr('Tambah dompet', 'Add wallet')}
              >
                <Ionicons name="add" size={15} color={colors.primary} />
                <Text style={styles.smallAddText}>{tr('Tambah', 'Add')}</Text>
              </Pressable>
            </View>
          </View>
          <DraggableWalletList
            wallets={wallets}
            walletBalances={walletBalances}
            hideBalances={hideBalances}
            scrollGesture={scrollGesture}
            onReorder={onReorderWallets}
            onAdjust={onAdjustWallet}
            onEdit={openEditWallet}
            onDelete={confirmDeleteWallet}
            onDragStateChange={setIsDraggingWallet}
          />
          <Text style={styles.dragHint}>
            {tr(
              'Tahan dan geser garis kiri untuk mengurutkan, ketuk ikon pengatur untuk sesuaikan saldo.',
              'Hold and drag the left handle to reorder; tap the sliders icon to adjust balance.',
            )}
          </Text>
        </>
      ) : (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} numberOfLines={1}>
              {tr('Daftar Kategori', 'Categories List')}
            </Text>
            <Pressable
              style={styles.smallAddBtn}
              onPress={openAddCategory}
              accessibilityLabel={tr('Tambah kategori', 'Add category')}
            >
              <Ionicons name="add" size={15} color={colors.primary} />
              <Text style={styles.smallAddText}>{tr('Tambah', 'Add')}</Text>
            </Pressable>
          </View>

          <View style={styles.typeFilterRow}>
            <Pressable
              style={[
                styles.typeFilterChip,
                categoryTab === 'expense' && styles.typeFilterChipActive,
              ]}
              onPress={() => setCategoryTab('expense')}
            >
              <Text
                style={[
                  styles.typeFilterText,
                  categoryTab === 'expense' && styles.typeFilterTextActive,
                ]}
              >
                {tr('Pengeluaran', 'Expense')}
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.typeFilterChip,
                categoryTab === 'income' && styles.typeFilterChipActive,
              ]}
              onPress={() => setCategoryTab('income')}
            >
              <Text
                style={[
                  styles.typeFilterText,
                  categoryTab === 'income' && styles.typeFilterTextActive,
                ]}
              >
                {tr('Pemasukan', 'Income')}
              </Text>
            </Pressable>
          </View>

          {onToggleSubCategory ? (
            <Pressable
              style={styles.subToggleCard}
              onPress={() => onToggleSubCategory(categoryTab)}
              accessibilityRole="switch"
              accessibilityState={{ checked: subCategorySettings[categoryTab] }}
            >
              <View style={styles.subToggleLeft}>
                <View style={styles.subToggleIconBox}>
                  <Ionicons name="layers-outline" size={17} color={colors.primary} />
                </View>
                <View style={styles.subToggleInfo}>
                  <Text style={styles.subToggleTitle}>
                    {categoryTab === 'expense'
                      ? tr('Sub-Kategori Pengeluaran', 'Expense Subcategories')
                      : tr('Sub-Kategori Pemasukan', 'Income Subcategories')}
                  </Text>
                  <Text style={styles.subToggleSubtitle}>
                    {categoryTab === 'expense'
                      ? tr(
                          'Aktifkan rincian sub-kategori untuk pengeluaran',
                          'Enable subcategory breakdown for expenses',
                        )
                      : tr(
                          'Aktifkan rincian sub-kategori untuk pemasukan',
                          'Enable subcategory breakdown for income',
                        )}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  styles.switchTrack,
                  subCategorySettings[categoryTab] && styles.switchTrackActive,
                ]}
              >
                <View
                  style={[
                    styles.switchThumb,
                    subCategorySettings[categoryTab] && styles.switchThumbActive,
                  ]}
                />
              </View>
            </Pressable>
          ) : null}

          <DraggableCategoryList
            categories={visibleCategories}
            scrollGesture={scrollGesture}
            onReorder={(fromIndex, toIndex) => onReorderCategories(categoryTab, fromIndex, toIndex)}
            onManageSubCategories={
              subCategorySettings[categoryTab] ? setSubCategoryTarget : undefined
            }
            onEdit={openEditCategory}
            onDelete={confirmDeleteCategory}
            onDragStateChange={setIsDraggingCategory}
          />
          <Text style={styles.dragHint}>
            {tr(
              'Tahan dan geser garis di sebelah kiri untuk mengatur urutan kategori.',
              'Hold and drag the left handle to reorder categories.',
            )}
          </Text>
        </>
      )}

      <WalletFormModal
        visible={walletModalVisible}
        initialWallet={editingWallet}
        onClose={() => {
          setWalletModalVisible(false);
          setEditingWallet(null);
        }}
        onSave={handleSaveWallet}
      />

      <CategoryFormModal
        visible={categoryModalVisible}
        defaultType={categoryTab}
        initialCategory={editingCategory}
        canChangeType={canChangeEditingCategoryType}
        relatedRecordCount={editingCategoryRelatedCount}
        onClose={() => {
          setCategoryModalVisible(false);
          setEditingCategory(null);
        }}
        onSave={handleSaveCategory}
      />

      <SubCategoryModal
        visible={Boolean(subCategoryTarget)}
        category={subCategoryTarget}
        onClose={() => setSubCategoryTarget(null)}
        onSave={handleSaveSubCategories}
      />
    </ScrollView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    scroll: {
      flex: 1,
    },
    container: {
      padding: 16,
      paddingBottom: 32,
      gap: 12,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 6,
    },
    sectionActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexShrink: 0,
    },
    sectionTitle: {
      flex: 1,
      flexShrink: 1,
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    smallAddBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 20,
      overflow: 'hidden',
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    smallAddText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
    eyeToggleBtn: {
      padding: 4,
    },
    typeFilterRow: {
      flexDirection: 'row',
      gap: 8,
    },
    typeFilterChip: {
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    typeFilterChipActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    typeFilterText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textMuted,
    },
    typeFilterTextActive: {
      color: colors.primary,
    },
    dragHint: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: 4,
    },
    subToggleCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    subToggleLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    subToggleIconBox: {
      width: 32,
      height: 32,
      borderRadius: 9,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    subToggleInfo: {
      flex: 1,
    },
    subToggleTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    subToggleSubtitle: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 1,
    },
    switchTrack: {
      width: 44,
      height: 24,
      borderRadius: 999,
      backgroundColor: colors.border,
      padding: 2,
      justifyContent: 'center',
    },
    switchTrackActive: {
      backgroundColor: colors.primary,
    },
    switchThumb: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: '#FFFFFF',
    },
    switchThumbActive: {
      alignSelf: 'flex-end',
    },
  });
