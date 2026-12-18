import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ThemeColors } from '../constants/theme';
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
      ? 'Buat PIN Keamanan'
      : mode === 'change'
        ? 'Ubah PIN Keamanan'
        : 'Nonaktifkan Kunci PIN';

  const stageTitle =
    stage === 'verify-current'
      ? mode === 'disable'
        ? 'Masukkan PIN Saat Ini'
        : 'Verifikasi PIN Lama'
      : stage === 'enter-new'
        ? 'Masukkan PIN Baru (6 Digit)'
        : 'Ulangi PIN Baru';

  const stageSubtitle =
    stage === 'verify-current'
      ? 'Konfirmasi PIN yang sedang aktif terlebih dahulu.'
      : stage === 'enter-new'
        ? 'Gunakan 6 angka yang mudah Anda ingat tapi aman.'
        : 'Masukkan kembali 6 digit PIN yang sama.';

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
          setErrorMessage('PIN saat ini salah.');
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
        setErrorMessage('PIN tidak cocok, silakan ulangi dari awal.');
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
      subtitle="Keamanan 6 digit PIN aplikasi"
      icon="lock-closed-outline"
      closeAccessibilityLabel="Tutup PIN"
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
