import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { NativeGesture } from 'react-native-gesture-handler';
import { ThemeColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { Category, SubCategory } from '../types/finance';
import { createId } from '../utils/format';
import { AppDialogOverlay, DialogConfig } from './AppDialog';
import { BottomSheetModal, BottomSheetSaveButton, BottomSheetScrollView } from './BottomSheetModal';
import { DraggableSortList } from './DraggableSortList';

interface SubCategoryModalProps {
  visible: boolean;
  category: Category | null;
  onClose: () => void;
  onSave: (categoryId: string, subCategories: SubCategory[]) => void;
}

export function SubCategoryModal({
  visible,
  category,
  onClose,
  onSave,
}: SubCategoryModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [subCategories, setSubCategories] = useState<SubCategory[]>([]);
  const [inputText, setInputText] = useState('');
  const [dialog, setDialog] = useState<DialogConfig | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [scrollGesture, setScrollGesture] = useState<NativeGesture | undefined>(undefined);

  const handleScrollGestureUpdate = useCallback((gesture: NativeGesture) => {
    setScrollGesture((prev) => (prev?.handlerTag === gesture.handlerTag ? prev : gesture));
  }, []);

  useEffect(() => {
    if (!visible || !category) return;
    setSubCategories(category.subCategories ?? []);
    setInputText('');
    setDialog(null);
    setIsDragging(false);
  }, [visible, category]);

  const handleAddSub = () => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      Keyboard.dismiss();
      setDialog({
        title: 'Nama Sub-Kategori Kosong',
        message: 'Masukkan nama sub-kategori terlebih dahulu.',
        tone: 'warning',
      });
      return;
    }

    const exists = subCategories.some(
      (sub) => sub.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (exists) {
      Keyboard.dismiss();
      setDialog({
        title: 'Sub-Kategori Sudah Ada',
        message: `Sub-kategori "${trimmed}" sudah ada di kategori ini.`,
        tone: 'warning',
      });
      return;
    }

    setSubCategories((prev) => [...prev, { id: createId('sub'), name: trimmed }]);
    setInputText('');
  };

  const handleRemoveSub = (subId: string) => {
    setSubCategories((prev) => prev.filter((sub) => sub.id !== subId));
  };

  const handleReorderSub = useCallback((fromIndex: number, toIndex: number) => {
    setSubCategories((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const handleSave = () => {
    if (!category) return;
    let nextSubs = subCategories;
    const pendingName = inputText.trim();
    if (pendingName) {
      const exists = nextSubs.some(
        (sub) => sub.name.toLowerCase() === pendingName.toLowerCase(),
      );
      if (exists) {
        Keyboard.dismiss();
        setDialog({
          title: 'Sub-Kategori Sudah Ada',
          message: `Sub-kategori "${pendingName}" sudah ada di kategori ini.`,
          tone: 'warning',
        });
        return;
      }
      nextSubs = [...nextSubs, { id: createId('sub'), name: pendingName }];
    }

    Keyboard.dismiss();
    onSave(category.id, nextSubs);
    onClose();
  };

  if (!category) return null;

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      onRequestClose={() => {
        if (dialog) {
          setDialog(null);
        } else {
          onClose();
        }
      }}
      title="Sub-Kategori"
      subtitle={category.name}
      icon={(category.icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'}
      iconColor={category.color}
      iconBackgroundColor={colors.surfaceElevated}
      maxHeight="85%"
      useGestureHandlerRoot
      footer={<BottomSheetSaveButton label="Simpan Sub-Kategori" onPress={handleSave} />}
      overlays={dialog ? <AppDialogOverlay dialog={dialog} onClose={() => setDialog(null)} /> : null}
    >
      <BottomSheetScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
        scrollEnabled={!isDragging}
        disallowInterruption={false}
        onScrollGestureChange={handleScrollGestureUpdate}
      >
              <Text style={styles.fieldLabel}>Tambah Sub-Kategori Baru</Text>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  placeholder="Contoh: Kopi, Bensin, Listrik"
                  placeholderTextColor={colors.textMuted}
                  value={inputText}
                  onChangeText={setInputText}
                  onSubmitEditing={handleAddSub}
                  returnKeyType="done"
                />
                <Pressable
                  style={styles.addBtn}
                  onPress={handleAddSub}
                  accessibilityLabel="Tambah sub-kategori"
                >
                  <Ionicons name="add" size={18} color="#FFFFFF" />
                  <Text style={styles.addBtnText}>Tambah</Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>
                Daftar Sub-Kategori ({subCategories.length})
              </Text>
              {subCategories.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>
                    Belum ada sub-kategori untuk &quot;{category.name}&quot;.
                  </Text>
                </View>
              ) : (
                <>
                  <DraggableSortList
                    items={subCategories}
                    defaultRowHeight={56}
                    scrollGesture={scrollGesture}
                    onReorder={handleReorderSub}
                    onDragStateChange={setIsDragging}
                    getHandleAccessibilityLabel={(sub) =>
                      `Tahan dan geser untuk mengurutkan ${sub.name}`
                    }
                    renderContent={(sub) => (
                      <>
                        <View style={[styles.dot, { backgroundColor: category.color }]} />
                        <Text style={styles.subName} numberOfLines={1}>
                          {sub.name}
                        </Text>
                        <Pressable
                          onPress={() => handleRemoveSub(sub.id)}
                          hitSlop={8}
                          accessibilityLabel={`Hapus sub-kategori ${sub.name}`}
                          style={styles.deleteBtn}
                        >
                          <Ionicons name="trash-outline" size={17} color={colors.textMuted} />
                        </Pressable>
                      </>
                    )}
                  />
                  {subCategories.length > 1 ? (
                    <Text style={styles.dragHint}>
                      Tahan dan geser garis di sebelah kiri untuk mengatur urutan.
                    </Text>
                  ) : null}
                </>
              )}

            </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    body: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 12,
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
      marginTop: 12,
      marginBottom: 8,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    input: {
      flex: 1,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 14,
      color: colors.text,
    },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 11,
    },
    addBtnText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '700',
    },
    emptyBox: {
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 16,
      alignItems: 'center',
    },
    emptyText: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
    },
    dragHint: {
      fontSize: 11,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: 8,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    subName: {
      flex: 1,
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    deleteBtn: {
      padding: 2,
    },
  });
