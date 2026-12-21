export interface ParsedDeviceLocale {
  raw: string;
  languageCode: string;
  regionCode: string;
}

/**
 * Reads the device/browser BCP 47 locale using built-in JS APIs (Hermes/Web),
 * avoiding extra native modules so it remains compatible with existing builds and OTA updates.
 */
export function getDeviceLocale(): string {
  try {
    const intlLocale = Intl.DateTimeFormat().resolvedOptions().locale;
    if (intlLocale && intlLocale !== 'und') {
      return intlLocale;
    }
  } catch {
    // Ignore if Intl is unavailable in the runtime
  }

  try {
    const nav = (
      globalThis as { navigator?: { language?: string; languages?: readonly string[] } }
    ).navigator;
    const browserLocale = nav?.languages?.[0] ?? nav?.language;
    if (browserLocale) {
      return browserLocale;
    }
  } catch {
    // Ignore navigator access errors
  }

  return '';
}

export function parseDeviceLocale(locale: string = getDeviceLocale()): ParsedDeviceLocale {
  const normalized = locale.trim().replace(/_/g, '-');
  if (!normalized) {
    return { raw: '', languageCode: '', regionCode: '' };
  }

  const parts = normalized.split('-').filter(Boolean);
  const languageCode = (parts[0] ?? '').toLowerCase();

  let regionCode = '';
  for (let i = 1; i < parts.length; i += 1) {
    const subtag = parts[i];
    if (/^[A-Za-z]{2}$/.test(subtag)) {
      regionCode = subtag.toUpperCase();
      break;
    }
  }

  return {
    raw: normalized,
    languageCode,
    regionCode,
  };
}
