import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { tr } from '../constants/languages';

export const PIN_LENGTH = 6;

const LOCK_SETTINGS_STORAGE_KEY = '@money_manager_lock_settings_v1';
const PIN_SECURE_STORE_KEY = 'money_manager_app_pin_v1';

export interface AppLockSettings {
  enabled: boolean;
  biometricEnabled: boolean;
}

export const DEFAULT_APP_LOCK_SETTINGS: AppLockSettings = {
  enabled: false,
  biometricEnabled: false,
};

export interface BiometricSupportInfo {
  available: boolean;
  label: string;
  icon: 'finger-print-outline' | 'scan-outline';
}

async function writeSecretPin(pin: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(PIN_SECURE_STORE_KEY, pin);
    return;
  }
  await SecureStore.setItemAsync(PIN_SECURE_STORE_KEY, pin);
}

async function readSecretPin(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(PIN_SECURE_STORE_KEY);
  }
  try {
    return await SecureStore.getItemAsync(PIN_SECURE_STORE_KEY);
  } catch {
    return null;
  }
}

export async function clearStoredPin(): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.removeItem(PIN_SECURE_STORE_KEY);
    return;
  }
  try {
    await SecureStore.deleteItemAsync(PIN_SECURE_STORE_KEY);
  } catch {
    // ignore if already removed
  }
}

export async function saveStoredPin(pin: string): Promise<void> {
  await writeSecretPin(pin);
}

export async function verifyStoredPin(pin: string): Promise<boolean> {
  const saved = await readSecretPin();
  return Boolean(saved && saved === pin);
}

export async function hasStoredPin(): Promise<boolean> {
  const saved = await readSecretPin();
  return Boolean(saved && saved.length === PIN_LENGTH);
}

export async function loadAppLockSettings(): Promise<AppLockSettings> {
  try {
    const [raw, pinExists] = await Promise.all([
      AsyncStorage.getItem(LOCK_SETTINGS_STORAGE_KEY),
      hasStoredPin(),
    ]);
    if (!raw || !pinExists) {
      return DEFAULT_APP_LOCK_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<AppLockSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      biometricEnabled: Boolean(parsed.biometricEnabled),
    };
  } catch {
    return DEFAULT_APP_LOCK_SETTINGS;
  }
}

export async function saveAppLockSettings(settings: AppLockSettings): Promise<void> {
  await AsyncStorage.setItem(LOCK_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

export async function getBiometricSupport(): Promise<BiometricSupportInfo> {
  if (Platform.OS === 'web') {
    return { available: false, label: tr('Biometrik', 'Biometric'), icon: 'finger-print-outline' };
  }

  try {
    const [hasHardware, isEnrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);

    if (!hasHardware || !isEnrolled || types.length === 0) {
      return { available: false, label: tr('Biometrik', 'Biometric'), icon: 'finger-print-outline' };
    }

    const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);

    if (hasFace && !hasFingerprint) {
      return { available: true, label: tr('Face ID / Wajah', 'Face ID'), icon: 'scan-outline' };
    }
    return {
      available: true,
      label: hasFace ? tr('Sidik Jari / Wajah', 'Fingerprint / Face ID') : tr('Sidik Jari', 'Fingerprint'),
      icon: 'finger-print-outline',
    };
  } catch {
    return { available: false, label: tr('Biometrik', 'Biometric'), icon: 'finger-print-outline' };
  }
}

export async function authenticateWithBiometric(
  promptMessage = tr('Buka kunci Money Manager', 'Unlock Money Manager'),
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: tr('Gunakan PIN', 'Use PIN'),
      disableDeviceFallback: true,
    });
    return result.success;
  } catch {
    return false;
  }
}

export async function cancelBiometricAuthentication(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await LocalAuthentication.cancelAuthenticate();
  } catch {
    // ignore if no authentication is active
  }
}
