import { Platform, Vibration } from 'react-native';

/**
 * Triggers a brief tactile pulse on Android without adding extra native dependencies.
 */
export function triggerSubtleFeedback(durationMs = 10): void {
  if (Platform.OS !== 'android') return;
  try {
    Vibration.vibrate(durationMs);
  } catch {
    // Ignore on devices/builds without vibrate permission or vibrator hardware.
  }
}

/**
 * Slightly firmer pulse for completed actions such as saving or deleting a transaction.
 */
export function triggerSuccessFeedback(): void {
  triggerSubtleFeedback(16);
}
