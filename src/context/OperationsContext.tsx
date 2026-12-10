
import React, {
  createContext,
  useContext,
  useRef,
  useState,
} from 'react';

// Список статей приложения
export const articles = [
  { id: '1', name: 'Доходы', type: 'header' },
  { id: '2', name: 'Подработка', type: 'row' },
  { id: '3', name: 'Взятие займа', type: 'row' },
  { id: '4', name: 'Баланс', type: 'balance' },
  { id: '5', name: 'Расходы', type: 'header_expense' },
  { id: '6', name: 'Еда', type: 'row' },
  { id: '7', name: 'Транспорт', type: 'row' },
  { id: '8', name: 'Аренда', type: 'row' },
  { id: '9', name: 'Интернет', type: 'row' },
  { id: '10', name: 'Мобильная связь', type: 'row' },
  { id: '11', name: 'Развлечения', type: 'row' },
  { id: '12', name: 'Депозиты', type: 'deposit' },
];

export interface Operation {
  id: string;
  articleId: string;
  date: string;
  amount: string;
  comment: string;
  isFact: boolean;
  regularity?: string;
  planName?: string;
}

type NewOperation = Omit<Operation, 'id'>;

export interface Operation {
  id: string;
  articleId: string;
  date: string;
  amount: string;
  comment: string;
  isFact: boolean;
  regularity?: string;
  planName?: string;
}


interface OperationsContextType {
  operations: Operation[];

  addOperation: (
    operation: Omit<Operation, 'id'>
  ) => void;

  updateOperation: (
    id: string,
    data: Pick<Operation, 'amount' | 'comment'>
  ) => void;

  deleteOperation: (id: string) => void;
}


const OperationsContext =
  createContext<OperationsContextType | undefined>(undefined);

// Сохраняем исходные тестовые операции
const initialOperations: Operation[] = [
  {
    id: '1',
    articleId: '3',
    date: '2026-11-01',
    amount: '1 000',
    comment: 'Первый займ',
    isFact: false,
  },
  {
    id: '2',
    articleId: '3',
    date: '2026-11-08',
    amount: '1 000',
    comment: 'Второй займ',
    isFact: true,
  },
  {
    id: '3',
    articleId: '6',
    date: '2026-11-08',
    amount: '5056',
    comment: 'Продукты',
    isFact: false,
  },
];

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
  const [operations, setOperations] =
    useState<Operation[]>(initialOperations);

  const nextId = useRef(4);

  const addOperation = (operation: NewOperation) => {
    const id = String(nextId.current++);

    setOperations((prev) => [
      ...prev,
      { ...operation, id },
    ]);
  };

  const updateOperation = (
    id: string,
    data: Pick<Operation, 'amount' | 'comment'>
  ) => {
    setOperations((prev) =>
      prev.map((operation) =>
        operation.id === id
          ? { ...operation, ...data }
          : operation
      )
    );
  };

  const deleteOperation = (id: string) => {
    setOperations((prev) =>
      prev.filter((operation) => operation.id !== id)
    );
  };

  return (
    <OperationsContext.Provider
      value={{
        operations,
        addOperation,
        updateOperation,
        deleteOperation,
      }}
    >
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
