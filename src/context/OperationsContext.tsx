import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { syncNotifications } from '../utils/localNotifications';
import { createFinance } from '../utils/finance';
import type { Article } from '../utils/articles';

export type { Operation, NewOperation } from '../utils/finance';

const initialArticles: Article[] = [
  { id: '2', name: 'Подработка', type: 'income' },
  { id: '3', name: 'Взятие займа', type: 'income' },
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

export const OperationsProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [finance] = useState(() => createFinance(initialArticles));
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
    <OperationsContext.Provider value={{ ...snapshot, ...actions, getArticle }}>
      {children}
    </OperationsContext.Provider>
  );
};

export const useOperations = () => {
  const context = useContext(OperationsContext);

  if (!context) {
    throw new Error(
      'useOperations must be used inside OperationsProvider'
    );
  }

  return context;
};
