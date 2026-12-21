import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  getLocalizedCategoryName,
  getLocalizedSubCategoryName,
  getLocalizedWalletName,
} from '../constants/languages';
import { ThemeColors } from '../constants/theme';
import { useCurrency } from '../context/CurrencyContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useCalculatorKeypad } from '../hooks/useCalculatorKeypad';
import { AmountCalculatorKeypad } from './AmountCalculatorKeypad';
import { BottomSheetModal, BottomSheetSaveButton, BottomSheetScrollView } from './BottomSheetModal';
import { CategoryPickerPanel } from './CategoryPickerPanel';
import { WalletPickerPanel } from './WalletPickerPanel';
import {
  Category,
  CategoryType,
  NewRecurringTemplateInput,
  RecurringTemplate,
  SubCategorySettings,
  Wallet,
} from '../types/finance';
import {
  amountToCalcExpr,
} from '../utils/calculator';
import {
  formatMonthLabel,
  formatNominal,
  formatRupiah,
  getCurrentMonthPrefix,
  getTodayIsoDate,
} from '../utils/format';
import { triggerSubtleFeedback } from '../utils/haptics';
import { AppDialogOverlay, DialogConfig } from './AppDialog';

interface RecurringTemplatesModalProps {
  visible: boolean;
  templates: RecurringTemplate[];
  categories: Category[];
  wallets: Wallet[];
  subCategorySettings?: SubCategorySettings;
  onAddTemplate: (input: NewRecurringTemplateInput) => void;
  onUpdateTemplate: (templateId: string, input: NewRecurringTemplateInput) => void;
  onToggleTemplate: (templateId: string) => void;
  onDeleteTemplate: (templateId: string) => void;
  onRecordNow: (templateId: string) => void;
  onClose: () => void;
}

const DAYS_OF_MONTH = Array.from({ length: 31 }, (_, i) => i + 1);

export function RecurringTemplatesModal({
  visible,
  templates,
  categories,
  wallets,
  subCategorySettings = { expense: false, income: false },
  onAddTemplate,
  onUpdateTemplate,
  onToggleTemplate,
  onDeleteTemplate,
  onRecordNow,
  onClose,
}: RecurringTemplatesModalProps) {
  const { colors } = useTheme();
  const { currency } = useCurrency();
  const { language, tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const formScrollRef = useRef<ComponentRef<typeof BottomSheetScrollView>>(null);

  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [editingTemplate, setEditingTemplate] = useState<RecurringTemplate | null>(null);

  const [type, setType] = useState<CategoryType>('expense');
  const [title, setTitle] = useState('');
  const [amountExpr, setAmountExpr] = useState('');
  const [activeBottomPanel, setActiveBottomPanel] = useState<
    'none' | 'calculator' | 'category' | 'wallet'
  >('none');
  const calculatorVisible = activeBottomPanel === 'calculator';
  const categoryPickerVisible = activeBottomPanel === 'category';
  const walletPickerVisible = activeBottomPanel === 'wallet';
  const [dayPickerExpanded, setDayPickerExpanded] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [subCategoryId, setSubCategoryId] = useState('');
  const [walletId, setWalletId] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState(25);
  const [note, setNote] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);

  const activeSubCategoriesEnabled = subCategorySettings[type];

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);
  const selectedWallet = walletMap.get(walletId);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type],
  );

  const selectedCategory = useMemo(
    () => filteredCategories.find((c) => c.id === categoryId),
    [filteredCategories, categoryId],
  );
  const availableSubCategories = useMemo(
    () => selectedCategory?.subCategories ?? [],
    [selectedCategory],
  );
  const selectedSubCategory = useMemo(
    () => availableSubCategories.find((sub) => sub.id === subCategoryId),
    [availableSubCategories, subCategoryId],
  );

  useEffect(() => {
    if (!visible) return;
    setMode('list');
    setEditingTemplate(null);
    setActiveBottomPanel('none');
    setDayPickerExpanded(false);
    setDialog(null);
  }, [visible]);

  useEffect(() => {
    if (mode !== 'form') return;
    if (categoryId && !filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId('');
      setSubCategoryId('');
    }
  }, [mode, filteredCategories, categoryId]);

  useEffect(() => {
    if (subCategoryId && !availableSubCategories.some((sub) => sub.id === subCategoryId)) {
      setSubCategoryId('');
    }
  }, [availableSubCategories, subCategoryId]);

  const openCreateForm = () => {
    setEditingTemplate(null);
    setType('expense');
    setTitle('');
    setAmountExpr('');
    setActiveBottomPanel('none');
    setDayPickerExpanded(false);
    setWalletId(wallets[0]?.id ?? '');
    setCategoryId('');
    setSubCategoryId('');
    setDayOfMonth(25);
    setNote('');
    setIsActive(true);
    setMode('form');
  };

  const openEditForm = (tpl: RecurringTemplate) => {
    setEditingTemplate(tpl);
    setType(tpl.type);
    setTitle(tpl.title);
    setAmountExpr(amountToCalcExpr(tpl.amount));
    setActiveBottomPanel('none');
    setDayPickerExpanded(false);
    setCategoryId(tpl.categoryId);
    setSubCategoryId(tpl.subCategoryId ?? '');
    setWalletId(tpl.walletId);
    setDayOfMonth(tpl.dayOfMonth);
    setNote(tpl.note);
    setIsActive(tpl.isActive);
    setMode('form');
  };

  const showWarning = (warnTitle: string, message: string) => {
    Keyboard.dismiss();
    setDialog({ title: warnTitle, message, tone: 'warning' });
  };

  const { calcResult, formattedExpr, applyEvaluated, keypadProps } = useCalculatorKeypad({
    expr: amountExpr,
    setExpr: setAmountExpr,
    onDone: () => setActiveBottomPanel('none'),
    onError: (message) => showWarning(tr('Perhitungan Tidak Valid', 'Invalid Calculation'), message),
  });

  const dismissBottomPanel = () => {
    if (activeBottomPanel === 'calculator') {
      applyEvaluated();
    }
    setActiveBottomPanel('none');
  };

  const handleToggleCategoryPicker = () => {
    triggerSubtleFeedback(8);
    Keyboard.dismiss();
    if (categoryPickerVisible) {
      setActiveBottomPanel('none');
      return;
    }
    if (calculatorVisible) {
      applyEvaluated();
    }
    setActiveBottomPanel('category');
  };

  const handleToggleWalletPicker = () => {
    triggerSubtleFeedback(8);
    Keyboard.dismiss();
    if (walletPickerVisible) {
      setActiveBottomPanel('none');
      return;
    }
    if (calculatorVisible) {
      applyEvaluated();
    }
    setActiveBottomPanel('wallet');
  };

  const handleSelectCategory = (nextCategoryId: string) => {
    if (nextCategoryId !== categoryId) {
      setCategoryId(nextCategoryId);
      setSubCategoryId('');
    }
  };

  const handleSaveForm = () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      showWarning(
        tr('Nama Template Kosong', 'Template Name Empty'),
        tr(
          'Masukkan nama template (misal: Gaji, Internet).',
          'Please enter a template name (e.g., Salary, Internet).',
        ),
      );
      return;
    }
    if (calcResult.error) {
      showWarning(tr('Perhitungan Tidak Valid', 'Invalid Calculation'), calcResult.error);
      return;
    }
    const amount = calcResult.value ?? 0;
    if (!amount || amount <= 0) {
      showWarning(tr('Nominal Tidak Valid', 'Invalid Amount'), tr('Masukkan nominal lebih dari 0.', 'Enter an amount greater than 0.'));
      return;
    }
    if (!categoryId || !walletId) {
      showWarning(tr('Data Belum Lengkap', 'Incomplete Data'), tr('Pilih kategori dan dompet terlebih dahulu.', 'Please select a category and wallet first.'));
      return;
    }

    const payload: NewRecurringTemplateInput = {
      title: trimmedTitle,
      amount,
      type,
      categoryId,
      subCategoryId: subCategoryId || undefined,
      walletId,
      dayOfMonth,
      note: note.trim(),
      isActive,
    };

    if (editingTemplate) {
      onUpdateTemplate(editingTemplate.id, payload);
    } else {
      onAddTemplate(payload);
    }
    setMode('list');
    setEditingTemplate(null);
  };

  const confirmDelete = (tpl: RecurringTemplate) => {
    setDialog({
      title: tr('Hapus Template', 'Delete Template'),
      message: tr(
        `Hapus template rutin "${tpl.title}"? Transaksi yang sudah tercatat sebelumnya tidak akan terhapus.`,
        `Delete recurring template "${tpl.title}"? Previously recorded transactions will not be affected.`,
      ),
      tone: 'danger',
      buttons: [
        { label: tr('Batal', 'Cancel'), variant: 'cancel' },
        { label: tr('Hapus', 'Delete'), variant: 'danger', onPress: () => onDeleteTemplate(tpl.id) },
      ],
    });
  };

  const handleRecordNow = (tpl: RecurringTemplate) => {
    const currentMonth = getCurrentMonthPrefix();
    if (tpl.lastRecordedMonth === currentMonth) {
      setDialog({
        title: tr('Catat Lagi?', 'Record Again?'),
        message: tr(
          `Template "${tpl.title}" sudah dicatat pada bulan ${formatMonthLabel(currentMonth)}. Tetap catat lagi hari ini?`,
          `Template "${tpl.title}" was already recorded in ${formatMonthLabel(currentMonth)}. Record again today?`,
        ),
        tone: 'default',
        icon: 'flash-outline',
        buttons: [
          { label: tr('Batal', 'Cancel'), variant: 'cancel' },
          {
            label: tr('Catat Hari Ini', 'Record Today'),
            variant: 'primary',
            onPress: () => onRecordNow(tpl.id),
          },
        ],
      });
      return;
    }
    onRecordNow(tpl.id);
    setDialog({
      title: tr('Berhasil Dicatat', 'Recorded Successfully'),
      message: tr(
        `"${tpl.title}" telah ditambahkan ke transaksi hari ini.`,
        `"${tpl.title}" has been added to today's transactions.`,
      ),
      tone: 'success',
    });
  };

  const currentMonth = getCurrentMonthPrefix();
  const todayIso = getTodayIsoDate();
  const todayDay = Number(todayIso.split('-')[2]);

  const scheduleHint = useMemo(() => {
    if (editingTemplate) {
      if (editingTemplate.lastRecordedMonth !== currentMonth && dayOfMonth < todayDay) {
        return tr(
          `Tanggal ${dayOfMonth} bulan ini sudah lewat. Perubahan akan aktif otomatis mulai bulan depan.`,
          `Day ${dayOfMonth} of this month has passed. Changes will take effect next month.`,
        );
      }
      return tr(
        `Akan dicatat otomatis setiap bulan pada tanggal ${dayOfMonth}.`,
        `Will be automatically recorded on day ${dayOfMonth} of every month.`,
      );
    }
    if (dayOfMonth === todayDay) {
      return tr(
        `Hari ini tanggal ${todayDay} — template aktif akan langsung dicatat hari ini dan setiap tanggal ${dayOfMonth}.`,
        `Today is day ${todayDay} — active templates will be recorded today and every month on day ${dayOfMonth}.`,
      );
    }
    if (dayOfMonth > todayDay) {
      return tr(
        `Akan dicatat otomatis mulai tanggal ${dayOfMonth} bulan ini dan setiap bulan berikutnya.`,
        `Will be automatically recorded starting day ${dayOfMonth} this month and every month after.`,
      );
    }
    return tr(
      `Tanggal ${dayOfMonth} bulan ini sudah lewat. Mulai otomatis bulan depan, atau tekan "Catat" setelah disimpan.`,
      `Day ${dayOfMonth} this month has passed. Auto-recording starts next month, or tap "Record" after saving.`,
    );
  }, [editingTemplate, currentMonth, dayOfMonth, todayDay, tr]);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      onRequestClose={() => {
        if (dialog) {
          setDialog(null);
        } else if (mode === 'form' && calculatorVisible) {
          keypadProps.onPressDone();
        } else if (mode === 'form' && (categoryPickerVisible || walletPickerVisible)) {
          setActiveBottomPanel('none');
        } else if (mode === 'form') {
          setMode('list');
        } else {
          onClose();
        }
      }}
      title={
        mode === 'form'
          ? editingTemplate
            ? tr('Edit Template Rutin', 'Edit Recurring Template')
            : tr('Tambah Template Rutin', 'Add Recurring Template')
          : tr('Template Rutin', 'Recurring Templates')
      }
      subtitle={
        mode === 'form'
          ? tr('Jadwalkan pemasukan atau tagihan bulanan', 'Schedule recurring monthly income or bills')
          : tr(`${templates.length} template tersimpan`, `${templates.length} saved templates`)
      }
      icon="repeat-outline"
      onBack={mode === 'form' ? () => setMode('list') : undefined}
      backAccessibilityLabel={tr('Kembali ke daftar template', 'Back to template list')}
      closeAccessibilityLabel={tr('Tutup template rutin', 'Close recurring templates')}
      headerRight={
        mode === 'list' ? (
          <Pressable style={styles.smallAddBtn} onPress={openCreateForm}>
            <Ionicons name="add" size={16} color={colors.primary} />
            <Text style={styles.smallAddText}>{tr('Tambah', 'Add')}</Text>
          </Pressable>
        ) : undefined
      }
      footer={
        mode === 'form' ? (
          <BottomSheetSaveButton
            label={editingTemplate ? tr('Simpan Perubahan', 'Save Changes') : tr('Simpan Template', 'Save Template')}
            onPress={() => {
              Keyboard.dismiss();
              handleSaveForm();
            }}
          />
        ) : undefined
      }
      overlays={dialog ? <AppDialogOverlay dialog={dialog} onClose={() => setDialog(null)} /> : null}
    >
      {mode === 'list' ? (
        <BottomSheetScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.body}
        >
              <Text style={styles.infoText}>
                {tr(
                  'Template aktif otomatis dicatat ke transaksi tiap bulan saat tanggalnya tiba.',
                  'Active templates are automatically recorded each month when their scheduled date arrives.',
                )}
              </Text>

              {templates.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="repeat-outline" size={34} color={colors.primary} />
                  <Text style={styles.emptyTitle}>
                    {tr('Belum ada template rutin', 'No recurring templates yet')}
                  </Text>
                  <Text style={styles.emptyDesc}>
                    {tr(
                      'Buat template untuk gaji bulanan, tagihan listrik, kos, atau langganan supaya tercatat otomatis pada tanggal tertentu.',
                      'Create templates for monthly salary, rent, bills, or subscriptions so they are recorded automatically on a specific day.',
                    )}
                  </Text>
                  <Pressable style={styles.emptyBtn} onPress={openCreateForm}>
                    <Text style={styles.emptyBtnText}>
                      {tr('Buat Template Pertama', 'Create First Template')}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.list}>
                  {templates.map((tpl) => {
                    const cat = categoryMap.get(tpl.categoryId);
                    const subCat =
                      subCategorySettings[tpl.type] && tpl.subCategoryId && cat?.subCategories
                        ? cat.subCategories.find((s) => s.id === tpl.subCategoryId)
                        : undefined;
                    const wallet = walletMap.get(tpl.walletId);
                    const isIncome = tpl.type === 'income';
                    const recordedThisMonth = tpl.lastRecordedMonth === currentMonth;
                    const catName = cat
                      ? getLocalizedCategoryName(cat, language)
                      : tr('Kategori', 'Category');
                    const subCatName = subCat
                      ? getLocalizedSubCategoryName(subCat, language)
                      : undefined;
                    const walletName = wallet
                      ? getLocalizedWalletName(wallet, language)
                      : tr('Dompet', 'Wallet');

                    return (
                      <View
                        key={tpl.id}
                        style={[styles.card, !tpl.isActive && styles.cardPaused]}
                      >
                        <View style={styles.cardTop}>
                          <View style={styles.catIconBox}>
                            <Ionicons
                              name={
                                (cat?.icon as keyof typeof Ionicons.glyphMap) || 'repeat-outline'
                              }
                              size={19}
                              color={cat?.color || colors.primary}
                            />
                          </View>

                          <View style={styles.cardInfo}>
                            <Text style={styles.cardTitle} numberOfLines={1}>
                              {tpl.title}
                            </Text>
                            <Text style={styles.cardSub} numberOfLines={1}>
                              {tr(`Setiap tgl ${tpl.dayOfMonth}`, `Every day ${tpl.dayOfMonth}`)} • {catName}
                              {subCatName ? ` (${subCatName})` : ''} • {walletName}
                            </Text>
                          </View>

                          <Text
                            style={[
                              styles.cardAmount,
                              { color: isIncome ? colors.income : colors.expense },
                            ]}
                          >
                            {isIncome ? '+' : '-'}
                            {formatRupiah(tpl.amount)}
                          </Text>
                        </View>

                        <View style={styles.cardBottom}>
                          <View style={styles.statusRow}>
                            <Pressable
                              style={[
                                styles.statusBadge,
                                tpl.isActive ? styles.statusActive : styles.statusPaused,
                              ]}
                              onPress={() => onToggleTemplate(tpl.id)}
                            >
                              <Text
                                style={[
                                  styles.statusText,
                                  tpl.isActive
                                    ? styles.statusTextActive
                                    : styles.statusTextPaused,
                                ]}
                              >
                                {tpl.isActive ? tr('Aktif', 'Active') : tr('Dijeda', 'Paused')}
                              </Text>
                            </Pressable>
                            <Text style={styles.recordedHint}>
                              {recordedThisMonth
                                ? tr('Tercatat bulan ini', 'Recorded this month')
                                : tpl.isActive
                                  ? tr(`Jadwal tgl ${tpl.dayOfMonth}`, `Scheduled day ${tpl.dayOfMonth}`)
                                  : tr('Nonaktif', 'Inactive')}
                            </Text>
                          </View>

                          <View style={styles.cardActions}>
                            <Pressable
                              style={styles.recordNowBtn}
                              onPress={() => handleRecordNow(tpl)}
                            >
                              <Ionicons name="flash-outline" size={13} color={colors.primary} />
                              <Text style={styles.recordNowText}>{tr('Catat', 'Record')}</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => openEditForm(tpl)}
                              hitSlop={6}
                              style={styles.iconBtn}
                              accessibilityLabel={`Edit ${tpl.title}`}
                            >
                              <Ionicons name="create-outline" size={17} color={colors.primary} />
                            </Pressable>
                            <Pressable
                              onPress={() => confirmDelete(tpl)}
                              hitSlop={6}
                              style={styles.iconBtn}
                              accessibilityLabel={tr(`Hapus ${tpl.title}`, `Delete ${tpl.title}`)}
                            >
                              <Ionicons name="trash-outline" size={17} color={colors.textMuted} />
                            </Pressable>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </BottomSheetScrollView>
          ) : (
            <BottomSheetScrollView
              ref={formScrollRef}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
            >
              <View style={styles.typeToggle}>
                <Pressable
                  style={[styles.typeBtn, type === 'expense' && styles.typeBtnExpense]}
                  onPress={() => setType('expense')}
                >
                  <Text style={[styles.typeText, type === 'expense' && styles.typeTextActive]}>
                    {tr('Pengeluaran', 'Expense')}
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.typeBtn, type === 'income' && styles.typeBtnIncome]}
                  onPress={() => setType('income')}
                >
                  <Text style={[styles.typeText, type === 'income' && styles.typeTextActive]}>
                    {tr('Pemasukan', 'Income')}
                  </Text>
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>{tr('Nama Template', 'Template Name')}</Text>
              <TextInput
                style={styles.input}
                placeholder={
                  type === 'income'
                    ? tr('Contoh: Gaji Bulanan, Sewa Masuk', 'Example: Monthly Salary, Rental Income')
                    : tr('Contoh: Tagihan Internet, Kos, Listrik', 'Example: Internet Bill, Rent, Electricity')
                }
                placeholderTextColor={colors.textMuted}
                value={title}
                onChangeText={setTitle}
                onFocus={() => setActiveBottomPanel('none')}
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => {
                  Keyboard.dismiss();
                  setActiveBottomPanel('calculator');
                }}
              />

              <Text style={styles.fieldLabel}>
                {tr(`Nominal (${currency.symbol})`, `Amount (${currency.symbol})`)}
              </Text>
              <Pressable
                style={[styles.amountInput, calculatorVisible && styles.amountInputActive]}
                onPress={() => {
                  Keyboard.dismiss();
                  setActiveBottomPanel('calculator');
                }}
                accessibilityRole="button"
                accessibilityLabel={tr('Masukkan nominal template dengan kalkulator', 'Enter template amount with calculator')}
              >
                <View style={styles.amountDisplayCol}>
                  <Text
                    style={[
                      styles.amountDisplayText,
                      !amountExpr && styles.amountPlaceholderText,
                    ]}
                    numberOfLines={1}
                  >
                    {amountExpr
                      ? formattedExpr
                      : `${tr('Contoh', 'Example')}: ${formatNominal(currency.decimalDigits > 0 ? 150.5 : 500000)}`}
                  </Text>
                  {calcResult.hasOperator ? (
                    <Text
                      style={[
                        styles.calcPreviewText,
                        calcResult.error ? styles.calcPreviewError : null,
                      ]}
                      numberOfLines={1}
                    >
                      {calcResult.error
                        ? calcResult.error
                        : `= ${formatRupiah(calcResult.value ?? 0)}`}
                    </Text>
                  ) : null}
                </View>
                {amountExpr.length > 0 ? (
                  <Pressable
                    onPress={() => setAmountExpr('')}
                    hitSlop={8}
                    accessibilityLabel={tr('Hapus nominal', 'Clear amount')}
                  >
                    <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                  </Pressable>
                ) : (
                  <Ionicons
                    name="calculator-outline"
                    size={18}
                    color={calculatorVisible ? colors.primary : colors.textMuted}
                  />
                )}
              </Pressable>

              <Text style={styles.fieldLabel}>{tr('Kategori', 'Category')}</Text>
              <Pressable
                style={[
                  styles.categorySelectBtn,
                  categoryPickerVisible && styles.categorySelectBtnActive,
                ]}
                onPress={handleToggleCategoryPicker}
                accessibilityRole="button"
                accessibilityLabel={tr('Pilih kategori dan sub-kategori', 'Select category and subcategory')}
              >
                <View
                  style={[
                    styles.categorySelectIconBox,
                    {
                      backgroundColor: selectedCategory
                        ? `${selectedCategory.color}18`
                        : colors.surface,
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      (selectedCategory?.icon as keyof typeof Ionicons.glyphMap) ||
                      'pricetag-outline'
                    }
                    size={17}
                    color={selectedCategory?.color || colors.textMuted}
                  />
                </View>
                <View style={styles.categorySelectTextWrap}>
                  <Text
                    style={[
                      styles.categorySelectTitle,
                      !selectedCategory && styles.categorySelectPlaceholder,
                    ]}
                    numberOfLines={1}
                  >
                    {selectedCategory
                      ? getLocalizedCategoryName(selectedCategory, language)
                      : tr('Pilih Kategori', 'Select Category')}
                  </Text>
                  {activeSubCategoriesEnabled && selectedSubCategory ? (
                    <Text style={styles.categorySelectSub} numberOfLines={1}>
                      {getLocalizedSubCategoryName(selectedSubCategory, language)}
                    </Text>
                  ) : null}
                </View>
                <Ionicons
                  name={categoryPickerVisible ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={categoryPickerVisible ? colors.primary : colors.textMuted}
                />
              </Pressable>

              <Text style={styles.fieldLabel}>{tr('Dompet', 'Wallet')}</Text>
              <Pressable
                style={[
                  styles.categorySelectBtn,
                  walletPickerVisible && styles.categorySelectBtnActive,
                ]}
                onPress={handleToggleWalletPicker}
                accessibilityRole="button"
                accessibilityLabel={tr('Pilih dompet', 'Select wallet')}
              >
                <View
                  style={[
                    styles.categorySelectIconBox,
                    {
                      backgroundColor: selectedWallet ? colors.primaryLight : colors.surface,
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      (selectedWallet?.icon as keyof typeof Ionicons.glyphMap) || 'wallet-outline'
                    }
                    size={17}
                    color={selectedWallet ? colors.primary : colors.textMuted}
                  />
                </View>
                <View style={styles.categorySelectTextWrap}>
                  <Text
                    style={[
                      styles.categorySelectTitle,
                      !selectedWallet && styles.categorySelectPlaceholder,
                    ]}
                    numberOfLines={1}
                  >
                    {selectedWallet
                      ? getLocalizedWalletName(selectedWallet, language)
                      : tr('Pilih Dompet', 'Select Wallet')}
                  </Text>
                </View>
                <Ionicons
                  name={walletPickerVisible ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={walletPickerVisible ? colors.primary : colors.textMuted}
                />
              </Pressable>

              <Text style={styles.fieldLabel}>{tr('Jadwal Bulanan', 'Monthly Schedule')}</Text>
              <Pressable
                style={styles.daySummaryRow}
                onPress={() => {
                  Keyboard.dismiss();
                  dismissBottomPanel();
                  setDayPickerExpanded((prev) => !prev);
                }}
                accessibilityRole="button"
                accessibilityState={{ expanded: dayPickerExpanded }}
                accessibilityLabel={tr('Ubah tanggal pencatatan tiap bulan', 'Change monthly recording day')}
              >
                <View style={styles.daySummaryLeft}>
                  <View style={styles.daySummaryIconBox}>
                    <Ionicons name="calendar-outline" size={16} color={colors.primary} />
                  </View>
                  <View style={styles.daySummaryInfo}>
                    <View style={styles.daySummaryTitleRow}>
                      <Text style={styles.daySummaryTitle}>
                        {tr('Dicatat Tiap Bulan', 'Recorded Monthly')}
                      </Text>
                      <View style={styles.dayBadge}>
                        <Text style={styles.dayBadgeText}>
                          {tr(`Tgl ${dayOfMonth}`, `Day ${dayOfMonth}`)}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.daySummarySub} numberOfLines={1}>
                      {dayPickerExpanded
                        ? tr('Ketuk tanggal 1–31 di bawah', 'Tap day 1–31 below')
                        : tr('Ketuk untuk ubah tanggal', 'Tap to change day')}
                    </Text>
                  </View>
                </View>
                <Ionicons
                  name={dayPickerExpanded ? 'chevron-up' : 'chevron-down'}
                  size={17}
                  color={colors.textMuted}
                />
              </Pressable>

              {dayPickerExpanded ? (
                <View style={styles.dayPanel}>
                  <View style={styles.dayGrid}>
                    {DAYS_OF_MONTH.map((day) => {
                      const selected = day === dayOfMonth;
                      return (
                        <Pressable
                          key={day}
                          style={[styles.dayCell, selected && styles.dayCellSelected]}
                          onPress={() => setDayOfMonth(day)}
                        >
                          <Text style={[styles.dayCellText, selected && styles.dayCellTextSelected]}>
                            {day}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={styles.helperText}>{scheduleHint}</Text>
                </View>
              ) : (
                <Text style={styles.helperText}>{scheduleHint}</Text>
              )}

              <Text style={styles.fieldLabel}>{tr('Catatan Tambahan (Opsional)', 'Extra Note (Optional)')}</Text>
              <TextInput
                style={styles.input}
                placeholder={tr('Contoh: Pembayaran otomatis', 'Example: Auto payment')}
                placeholderTextColor={colors.textMuted}
                value={note}
                onChangeText={setNote}
                returnKeyType="done"
                onSubmitEditing={() => Keyboard.dismiss()}
                onFocus={() => {
                  setActiveBottomPanel('none');
                  setTimeout(() => {
                    formScrollRef.current?.scrollToEnd({ animated: true });
                  }, 120);
                }}
              />
              </BottomSheetScrollView>
          )}

          {mode === 'form' && calculatorVisible ? (
            <AmountCalculatorKeypad {...keypadProps} />
          ) : mode === 'form' && categoryPickerVisible ? (
            <CategoryPickerPanel
              categories={filteredCategories}
              selectedCategoryId={categoryId}
              selectedSubCategoryId={subCategoryId}
              subCategoriesEnabled={activeSubCategoriesEnabled}
              onSelectCategory={handleSelectCategory}
              onSelectSubCategory={setSubCategoryId}
              onDone={() => setActiveBottomPanel('none')}
            />
          ) : mode === 'form' && walletPickerVisible ? (
            <WalletPickerPanel
              variant="docked"
              title={tr('Pilih Dompet', 'Select Wallet')}
              wallets={wallets}
              selectedWalletId={walletId}
              onSelectWallet={setWalletId}
              onDone={() => setActiveBottomPanel('none')}
            />
          ) : null}
    </BottomSheetModal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    smallAddBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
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
    body: {
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 12,
    },
    infoText: {
      fontSize: 12,
      color: colors.textMuted,
      lineHeight: 18,
      marginBottom: 12,
    },
    emptyBox: {
      backgroundColor: colors.surfaceElevated,
      borderRadius: 14,
      padding: 24,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      gap: 8,
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    emptyDesc: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 19,
    },
    emptyBtn: {
      marginTop: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 999,
    },
    emptyBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    list: {
      gap: 10,
    },
    card: {
      backgroundColor: colors.surfaceElevated,
      borderRadius: 14,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 10,
    },
    cardPaused: {
      opacity: 0.72,
    },
    cardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    catIconBox: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    cardInfo: {
      flex: 1,
    },
    cardTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    cardSub: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    cardAmount: {
      fontSize: 14,
      fontWeight: '700',
    },
    cardBottom: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 8,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    statusBadge: {
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
      borderWidth: 1,
    },
    statusActive: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    statusPaused: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    statusText: {
      fontSize: 11,
      fontWeight: '700',
    },
    statusTextActive: {
      color: colors.primary,
    },
    statusTextPaused: {
      color: colors.textMuted,
    },
    recordedHint: {
      fontSize: 11,
      color: colors.textMuted,
    },
    cardActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    recordNowBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    recordNowText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primary,
    },
    iconBtn: {
      padding: 3,
    },
    typeToggle: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceElevated,
      borderRadius: 12,
      padding: 4,
      gap: 6,
    },
    typeBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 10,
      alignItems: 'center',
    },
    typeBtnExpense: {
      backgroundColor: colors.expense,
    },
    typeBtnIncome: {
      backgroundColor: colors.income,
    },
    typeText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textMuted,
    },
    typeTextActive: {
      color: '#FFFFFF',
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
      marginTop: 14,
      marginBottom: 8,
    },
    input: {
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: 14,
      color: colors.text,
    },
    amountInput: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      minHeight: 48,
    },
    amountInputActive: {
      borderColor: colors.primary,
    },
    amountDisplayCol: {
      flex: 1,
      gap: 2,
    },
    amountDisplayText: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    amountPlaceholderText: {
      color: colors.textMuted,
      fontWeight: '600',
      fontSize: 15,
    },
    calcPreviewText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
      fontVariant: ['tabular-nums'],
    },
    calcPreviewError: {
      color: colors.expense,
    },
    horizontalChipRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    categorySelectBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    categorySelectBtnActive: {
      borderColor: colors.primary,
    },
    categorySelectIconBox: {
      width: 30,
      height: 30,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    categorySelectTextWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    categorySelectTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      flexShrink: 1,
    },
    categorySelectPlaceholder: {
      color: colors.textMuted,
      fontWeight: '500',
    },
    categorySelectSub: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
      overflow: 'hidden',
      flexShrink: 1,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceElevated,
    },
    chipSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    chipText: {
      fontSize: 13,
      color: colors.textMuted,
      fontWeight: '500',
    },
    chipTextSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    daySummaryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    daySummaryLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    daySummaryIconBox: {
      width: 30,
      height: 30,
      borderRadius: 9,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    daySummaryInfo: {
      flex: 1,
      gap: 2,
    },
    daySummaryTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    daySummaryTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    dayBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
      backgroundColor: colors.primaryLight,
    },
    dayBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.primary,
    },
    daySummarySub: {
      fontSize: 11,
      color: colors.textMuted,
    },
    dayPanel: {
      marginTop: 8,
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    dayGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    dayCell: {
      width: 38,
      height: 36,
      borderRadius: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayCellSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    dayCellText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    dayCellTextSelected: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
    helperText: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 8,
      lineHeight: 16,
    },
  });
