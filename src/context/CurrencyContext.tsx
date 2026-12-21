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
  CurrencyCode,
  CurrencyOption,
  DEFAULT_CURRENCY_CODE,
  detectDeviceCurrency,
  getActiveCurrencyCode,
  getCurrencyOption,
  normalizeSavedCurrency,
  setActiveCurrencyCode,
} from '../constants/currencies';

const CURRENCY_STORAGE_KEY = '@money_manager_currency_v1';

interface CurrencyContextValue {
  currencyCode: CurrencyCode;
  currency: CurrencyOption;
  setCurrency: (code: CurrencyCode) => void;
}

const initialDetectedOption = getCurrencyOption(getActiveCurrencyCode());

const CurrencyContext = createContext<CurrencyContextValue>({
  currencyCode: initialDetectedOption.code,
  currency: initialDetectedOption,
  setCurrency: () => {},
});

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>(() => getActiveCurrencyCode());

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(CURRENCY_STORAGE_KEY).then((saved) => {
      if (!active) return;
      const resolved = normalizeSavedCurrency(saved) ?? detectDeviceCurrency();
      setActiveCurrencyCode(resolved);
      setCurrencyCode(resolved);
    });
    return () => {
      active = false;
    };
  }, []);

  const setCurrency = useCallback((next: CurrencyCode) => {
    const safeCode = normalizeSavedCurrency(next) ?? DEFAULT_CURRENCY_CODE;
    setActiveCurrencyCode(safeCode);
    setCurrencyCode(safeCode);
    void AsyncStorage.setItem(CURRENCY_STORAGE_KEY, safeCode);
  }, []);

  const currency = useMemo(() => getCurrencyOption(currencyCode), [currencyCode]);

  const value = useMemo<CurrencyContextValue>(
    () => ({
      currencyCode,
      currency,
      setCurrency,
    }),
    [currencyCode, currency, setCurrency],
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextValue {
  return useContext(CurrencyContext);
}
