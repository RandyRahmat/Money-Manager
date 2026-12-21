import { EventSubscription, requireOptionalNativeModule } from 'expo-modules-core';

type QuickActionEvent = {
  action: string;
};

interface QuickShortcutNativeModule {
  consumePendingQuickAction(): string | null;
  showShortcutNotification(titleText: string, buttonText: string, accentColor?: string): Promise<void>;
  dismissShortcutNotification(): Promise<void>;
  addListener(
    eventName: 'onQuickAction',
    listener: (event: QuickActionEvent) => void,
  ): EventSubscription;
}

const nativeModule =
  requireOptionalNativeModule<QuickShortcutNativeModule>('QuickShortcutNotification');

export function isCustomShortcutNativeAvailable(): boolean {
  return nativeModule !== null;
}

export function consumePendingQuickAction(): string | null {
  if (!nativeModule) return null;
  return nativeModule.consumePendingQuickAction();
}

export async function showCustomShortcutNotification(
  titleText: string,
  buttonText = '+ Tambah',
  accentColor = '#4F46E5',
): Promise<boolean> {
  if (!nativeModule) return false;
  await nativeModule.showShortcutNotification(titleText, buttonText, accentColor);
  return true;
}

export async function dismissCustomShortcutNotification(): Promise<void> {
  if (!nativeModule) return;
  await nativeModule.dismissShortcutNotification();
}

export function addQuickActionListener(
  listener: (event: QuickActionEvent) => void,
): EventSubscription | null {
  if (!nativeModule) return null;
  return nativeModule.addListener('onQuickAction', listener);
}
