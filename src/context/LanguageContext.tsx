import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  AppLanguage,
  DEFAULT_LANGUAGE,
  detectDeviceLanguage,
  getActiveLanguage,
  isValidLanguage,
  setActiveLanguage,
  tr as translateByLang,
} from '../constants/languages';

const LANGUAGE_STORAGE_KEY = '@money_manager_language_v1';

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  tr: (idText: string, enText: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: DEFAULT_LANGUAGE,
  setLanguage: () => {},
  tr: (idText, enText) => translateByLang(idText, enText, DEFAULT_LANGUAGE),
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => getActiveLanguage());

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(LANGUAGE_STORAGE_KEY).then((saved) => {
      if (!active) return;
      const resolved = isValidLanguage(saved) ? saved : detectDeviceLanguage();
      setActiveLanguage(resolved);
      setLanguageState(resolved);
    });
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback((next: AppLanguage) => {
    const safeLang = isValidLanguage(next) ? next : DEFAULT_LANGUAGE;
    setActiveLanguage(safeLang);
    setLanguageState(safeLang);
    void AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, safeLang);
  }, []);

  const tr = useCallback(
    (idText: string, enText: string) => (language === 'en' ? enText : idText),
    [language],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      tr,
    }),
    [language, setLanguage, tr],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
