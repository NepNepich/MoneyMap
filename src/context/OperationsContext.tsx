import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { financeStorage } from '../utils/financeStorage';
import { syncNotifications } from '../utils/localNotifications';
import { createFinance, resetFinance } from '../utils/finance';
import type { Article } from '../utils/articles';

export type { Operation, NewOperation } from '../utils/finance';

const initialArticles: Article[] = [
  { id: '2', name: 'Подработка', type: 'income' },
  { id: '6', name: 'Еда', type: 'expense' },
  { id: '7', name: 'Транспорт', type: 'expense' },
  { id: '8', name: 'Аренда', type: 'expense' },
  { id: '9', name: 'Интернет', type: 'expense' },
  { id: '10', name: 'Мобильная связь', type: 'expense' },
  { id: '11', name: 'Развлечения', type: 'expense' },
];

type Finance = ReturnType<typeof createFinance>;
type OperationsContextType = ReturnType<Finance['getSnapshot']> &
  Omit<Finance, 'getSnapshot' | 'subscribe'> & {
    getArticle: (id: string) => Article | undefined;
    resetData: () => string | null;
  };

const OperationsContext = createContext<OperationsContextType | undefined>(undefined);

// Преобразование ДД.ММ.ГГГГ в YYYY-MM-DD
export const toIsoDate = (
  date: string,
  fallbackYear: number = new Date().getFullYear()
): string => {
  const [day, month, year] = date.split('.');

  return [
    year || String(fallbackYear),
    month.padStart(2, '0'),
    day.padStart(2, '0'),
  ].join('-');
};

function openFinance() {
  try {
    return createFinance(initialArticles, financeStorage);
  } catch (err) {
    console.warn('[MoneyMap] createFinance failed, resetting storage', err);
    try {
      // Хранилище повреждено — сбрасываем к initialArticles
      return resetFinance(initialArticles, financeStorage);
    } catch (err2) {
      console.error('[MoneyMap] reset also failed', err2);
      return null;
    }
  }
}

export function OperationsProvider({ children }: { children: React.ReactNode }) {
  const [finance, setFinance] = useState(openFinance);
  const [generation, setGeneration] = useState(0);
  function resetData() {
    try {
      setFinance(resetFinance(initialArticles, financeStorage));
      // Убираем черновики и выбранные записи со всех открытых экранов.
      setGeneration(value => value + 1);
      return null;
    } catch {
      return 'Не удалось сбросить данные. Обновите страницу или перезапустите приложение и повторите попытку.';
    }
  }
  if (!finance) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 16 }}>
        <Text>Не удалось прочитать данные MoneyMap. Чтобы сохранить историю, запись приостановлена.</Text>
        <Pressable accessibilityRole="button" onPress={() => setFinance(openFinance())}>
          <Text style={{ color: '#116F63' }}>Повторить загрузку</Text>
        </Pressable>
      </View>
    );
  }
  return <FinanceProvider key={generation} finance={finance} resetData={resetData}>{children}</FinanceProvider>;
}

function FinanceProvider({ finance, children, resetData }: {
  finance: Finance; children: React.ReactNode; resetData: OperationsContextType['resetData'];
}) {
  const { getSnapshot, subscribe, ...actions } = finance;
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const { operations, schedules } = snapshot;
  useEffect(() => {
    syncNotifications(operations, schedules);
  }, [operations, schedules]);
  useEffect(() => {
    const refresh = () => {
      const current = getSnapshot();
      syncNotifications(current.operations, current.schedules);
    };
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    const timer = setInterval(refresh, 60 * 60 * 1000);
    return () => { listener.remove(); clearInterval(timer); };
  }, [getSnapshot]);
  const getArticle = (id: string) => snapshot.articles.find(item => item.id === id);

  return (
    <OperationsContext.Provider value={{ ...snapshot, ...actions, getArticle, resetData }}>
      {children}
    </OperationsContext.Provider>
  );
}

export const useOperations = () => {
  const context = useContext(OperationsContext);

  if (!context) {
    throw new Error(
      'useOperations must be used inside OperationsProvider'
    );
  }

  return context;
};
