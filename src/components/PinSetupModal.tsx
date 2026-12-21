import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ThemeColors } from '../constants/theme';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { PIN_LENGTH, verifyStoredPin } from '../services/appLock';
import { BottomSheetModal } from './BottomSheetModal';
import { PinPad } from './PinPad';

export type PinSetupMode = 'create' | 'change' | 'disable';

interface PinSetupModalProps {
  visible: boolean;
  mode: PinSetupMode;
  onComplete: (newPin?: string) => void;
  onClose: () => void;
}

type Stage = 'verify-current' | 'enter-new' | 'confirm-new';

export function PinSetupModal({
  visible,
  mode,
  onComplete,
  onClose,
}: PinSetupModalProps) {
  const { colors } = useTheme();
  const { tr } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [stage, setStage] = useState<Stage>('enter-new');
  const [pinInput, setPinInput] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!visible) return;
    setPinInput('');
    setFirstPin('');
    setErrorMessage(null);
    busyRef.current = false;
    setStage(mode === 'create' ? 'enter-new' : 'verify-current');
  }, [visible, mode]);

  const headerTitle =
    mode === 'create'
      ? tr('Buat PIN Keamanan', 'Create Security PIN')
      : mode === 'change'
        ? tr('Ubah PIN Keamanan', 'Change Security PIN')
        : tr('Nonaktifkan Kunci PIN', 'Disable PIN Lock');

  const stageTitle =
    stage === 'verify-current'
      ? mode === 'disable'
        ? tr('Masukkan PIN Saat Ini', 'Enter Current PIN')
        : tr('Verifikasi PIN Lama', 'Verify Current PIN')
      : stage === 'enter-new'
        ? tr('Masukkan PIN Baru (6 Digit)', 'Enter New PIN (6 Digits)')
        : tr('Ulangi PIN Baru', 'Confirm New PIN');

  const stageSubtitle =
    stage === 'verify-current'
      ? tr('Konfirmasi PIN yang sedang aktif terlebih dahulu.', 'Confirm your current PIN first.')
      : stage === 'enter-new'
        ? tr(
            'Gunakan 6 angka yang mudah Anda ingat tapi aman.',
            'Choose 6 digits that are easy to remember but secure.',
          )
        : tr('Masukkan kembali 6 digit PIN yang sama.', 'Re-enter the same 6-digit PIN.');

  const handleChangePin = async (next: string) => {
    setPinInput(next);
    if (errorMessage) setErrorMessage(null);

    if (next.length < PIN_LENGTH || busyRef.current) return;
    busyRef.current = true;
    try {
      if (stage === 'verify-current') {
        const valid = await verifyStoredPin(next);
        if (!valid) {
          setPinInput('');
          setErrorMessage(tr('PIN saat ini salah.', 'Current PIN is incorrect.'));
          return;
        }
        setPinInput('');
        if (mode === 'disable') {
          onComplete();
          return;
        }
        setStage('enter-new');
        return;
      }

      if (stage === 'enter-new') {
        setFirstPin(next);
        setPinInput('');
        setStage('confirm-new');
        return;
      }

      if (next !== firstPin) {
        setPinInput('');
        setFirstPin('');
        setStage('enter-new');
        setErrorMessage(tr('PIN tidak cocok, silakan ulangi dari awal.', 'PINs do not match, please start over.'));
        return;
      }

      setPinInput('');
      onComplete(next);
    } finally {
      busyRef.current = false;
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title={headerTitle}
      subtitle={tr('Keamanan 6 digit PIN aplikasi', '6-digit app PIN security')}
      icon="lock-closed-outline"
      closeAccessibilityLabel={tr('Tutup PIN', 'Close PIN')}
    >
      <View style={styles.body}>
        <Text style={styles.stageTitle}>{stageTitle}</Text>
        <Text style={styles.stageSubtitle}>{stageSubtitle}</Text>

        <PinPad
          value={pinInput}
          errorMessage={errorMessage}
          onChange={(next) => void handleChangePin(next)}
        />
      </View>
    </BottomSheetModal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    body: {
      paddingHorizontal: 20,
      paddingTop: 20,
      paddingBottom: 12,
      alignItems: 'center',
    },
    stageTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      textAlign: 'center',
    },
    stageSubtitle: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: 4,
      marginBottom: 18,
    },
  });
