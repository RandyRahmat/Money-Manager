import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CURRENCY_OPTIONS,
  CurrencyCode,
  CurrencyOption,
  POPULAR_CURRENCY_CODES,
} from '../constants/currencies';
import { ThemeColors } from '../constants/theme';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { formatCurrency } from '../utils/format';
import { BottomSheetModal } from './BottomSheetModal';

interface CurrencyPickerModalProps {
  visible: boolean;
  selectedCode: CurrencyCode;
  onSelect: (code: CurrencyCode) => void;
  onClose: () => void;
}

type CurrencyListItem =
  | { kind: 'header'; key: string; title: string }
  | { kind: 'currency'; key: string; option: CurrencyOption };

export function CurrencyPickerModal({
  visible,
  selectedCode,
  onSelect,
  onClose,
}: CurrencyPickerModalProps) {
  const { colors } = useTheme();
  const { language, tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (visible) {
      setSearchQuery('');
    }
  }, [visible]);

  const listData = useMemo<CurrencyListItem[]>(() => {
    const query = searchQuery.trim().toLowerCase();

    if (query) {
      const matched = CURRENCY_OPTIONS.filter((opt) => {
        const haystack = `${opt.code} ${opt.displayCode} ${opt.symbol} ${opt.name} ${opt.nameId} ${opt.countries}`.toLowerCase();
        return haystack.includes(query);
      });
      return matched.map((option) => ({
        kind: 'currency',
        key: `cur-${option.code}`,
        option,
      }));
    }

    const popularSet = new Set(POPULAR_CURRENCY_CODES);
    const popularItems = POPULAR_CURRENCY_CODES.map((code) =>
      CURRENCY_OPTIONS.find((opt) => opt.code === code),
    ).filter((opt): opt is CurrencyOption => Boolean(opt));

    const otherItems = CURRENCY_OPTIONS.filter((opt) => !popularSet.has(opt.code)).sort((a, b) =>
      (language === 'id' ? a.nameId : a.name).localeCompare(
        language === 'id' ? b.nameId : b.name,
      ),
    );

    const items: CurrencyListItem[] = [
      { kind: 'header', key: 'hdr-popular', title: tr('Populer', 'Popular') },
      ...popularItems.map((option) => ({
        kind: 'currency' as const,
        key: `pop-${option.code}`,
        option,
      })),
      {
        kind: 'header',
        key: 'hdr-all',
        title: tr(
          `Semua Negara (${otherItems.length})`,
          `All Countries (${otherItems.length})`,
        ),
      },
      ...otherItems.map((option) => ({
        kind: 'currency' as const,
        key: `other-${option.code}`,
        option,
      })),
    ];

    return items;
  }, [searchQuery, language, tr]);

  const handleSelect = (code: CurrencyCode) => {
    Keyboard.dismiss();
    onSelect(code);
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title={tr('Pilih Mata Uang', 'Select Currency')}
      subtitle={tr(
        `${CURRENCY_OPTIONS.length} mata uang dunia tersedia`,
        `${CURRENCY_OPTIONS.length} world currencies available`,
      )}
      icon="globe-outline"
      closeAccessibilityLabel={tr('Tutup daftar mata uang', 'Close currency list')}
      maxHeight="88%"
    >
      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder={tr(
              'Cari negara, mata uang, atau simbol...',
              'Search country, currency, or symbol...',
            )}
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCorrect={false}
            returnKeyType="search"
          />
          {searchQuery.length > 0 ? (
            <Pressable
              onPress={() => setSearchQuery('')}
              hitSlop={8}
              accessibilityLabel={tr('Hapus pencarian', 'Clear search')}
            >
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <FlatList
        data={listData}
        keyExtractor={(item) => item.key}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={16}
        maxToRenderPerBatch={20}
        windowSize={8}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          if (item.kind === 'header') {
            return <Text style={styles.sectionHeader}>{item.title}</Text>;
          }

          const opt = item.option;
          const selected = opt.code === selectedCode;
          const displayName = language === 'id' ? opt.nameId : opt.name;

          return (
            <Pressable
              style={({ pressed }) => [
                styles.row,
                selected && styles.rowSelected,
                pressed && styles.rowPressed,
              ]}
              onPress={() => handleSelect(opt.code)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${displayName} (${opt.displayCode})`}
            >
              <View style={[styles.flagBox, selected && styles.flagBoxSelected]}>
                <Text style={styles.flagText}>{opt.flag}</Text>
              </View>

              <View style={styles.infoCol}>
                <Text
                  style={[styles.currencyName, selected && styles.currencyNameSelected]}
                  numberOfLines={1}
                >
                  {displayName}
                </Text>
                <Text style={styles.currencySub} numberOfLines={1}>
                  {opt.displayCode} • {formatCurrency(150000, opt)}
                </Text>
              </View>

              <View style={styles.rightCol}>
                <View style={[styles.symbolPill, selected && styles.symbolPillSelected]}>
                  <Text style={[styles.symbolText, selected && styles.symbolTextSelected]}>
                    {opt.symbol}
                  </Text>
                </View>
                {selected ? (
                  <Ionicons name="checkmark-circle" size={19} color={colors.primary} />
                ) : null}
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="search-outline" size={26} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>
              {tr('Mata uang tidak ditemukan', 'No matching currency')}
            </Text>
            <Text style={styles.emptySub}>
              {tr(
                'Coba cari nama negara (misal: Jepang, Korea), kode (USD, EUR), atau simbol ($).',
                'Try searching by country name (e.g. Japan, France), code (USD, EUR), or symbol ($).',
              )}
            </Text>
          </View>
        }
      />
    </BottomSheetModal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    searchWrap: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 8,
    },
    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.text,
      paddingVertical: 0,
    },
    listContent: {
      paddingHorizontal: 20,
      paddingBottom: 20,
      gap: 8,
    },
    sectionHeader: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
      marginTop: 6,
      marginBottom: 2,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    rowSelected: {
      backgroundColor: colors.primaryLight,
      borderColor: colors.primary,
    },
    rowPressed: {
      opacity: 0.8,
    },
    flagBox: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    flagBoxSelected: {
      backgroundColor: colors.surface,
    },
    flagText: {
      fontSize: 22,
    },
    infoCol: {
      flex: 1,
      gap: 2,
    },
    currencyName: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    currencyNameSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    currencySub: {
      fontSize: 12,
      color: colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    rightCol: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    symbolPill: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    symbolPillSelected: {
      borderColor: colors.primary,
    },
    symbolText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    symbolTextSelected: {
      color: colors.primary,
    },
    emptyBox: {
      alignItems: 'center',
      paddingVertical: 36,
      paddingHorizontal: 20,
      gap: 8,
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    emptySub: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 18,
    },
  });
