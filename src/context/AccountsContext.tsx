
import React, {
  createContext,
  useContext,
  useState,
} from 'react';

export interface Account {
  id: string;
  title: string;
  subtitle: string;
  balanceKopecks: number;
}

interface AccountsContextType {
  accounts: Account[];
  addAccount: (
    title: string,
    balanceKopecks: number
  ) => void;
  updateAccount: (id: string, changes: Omit<Account, 'id'>) => void;
  totalBalanceKopecks: number;
}

const initialAccounts: Account[] = [
  {
    id: '1',
    title: 'Счет №1',
    subtitle: 'Основной счет',
    balanceKopecks: 1000000,
  },
  {
    id: '2',
    title: 'Счет №2',
    subtitle: 'Основной счет',
    balanceKopecks: 500000,
  },
  {
    id: '3',
    title: 'Счет №3',
    subtitle: 'Основной счет',
    balanceKopecks: 2050000,
  },
];

const AccountsContext = createContext<
  AccountsContextType | undefined
>(undefined);

export const formatAccountBalance = (
  kopecks: number
): string => {
  const rubles = Math.floor(Math.abs(kopecks) / 100).toLocaleString('ru-RU');
  const fraction = String(Math.abs(kopecks) % 100).padStart(2, '0');
  return `${kopecks < 0 ? '-' : ''}${rubles},${fraction} ₽`;
};

export const AccountsProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [accounts, setAccounts] =
    useState<Account[]>(initialAccounts);

  const addAccount = (
    title: string,
    balanceKopecks: number
  ) => {
    const newAccount: Account = {
      id: `${Date.now()}-${Math.random()}`,
      title: title.trim(),
      subtitle: 'Основной счет',
      balanceKopecks,
    };

    setAccounts((prev) => [...prev, newAccount]);
  };

  const updateAccount = (id: string, changes: Omit<Account, 'id'>) => {
    setAccounts((prev) => prev.map((account) =>
      account.id === id ? { ...account, ...changes } : account
    ));
  };

  const totalBalanceKopecks = accounts.reduce(
    (sum, account) => sum + account.balanceKopecks,
    0
  );

  return (
    <AccountsContext.Provider
      value={{
        accounts,
        addAccount,
        updateAccount,
        totalBalanceKopecks,
      }}
    >
      {children}
    </AccountsContext.Provider>
  );
};

export const useAccounts = () => {
  const context = useContext(AccountsContext);

  if (!context) {
    throw new Error(
      'useAccounts must be used inside AccountsProvider'
    );
  }

  return context;
};
