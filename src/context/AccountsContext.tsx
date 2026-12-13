
import React, {
  createContext,
  useContext,
} from 'react';
import { useOperations } from './OperationsContext';
import { accountTotal } from '../utils/finance';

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
  ) => string | null;
  updateAccount: (id: string, changes: Omit<Account, 'id'>, expectedBalance?: number) => string | null;
  totalBalanceKopecks: number;
}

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
  const { accounts, saveAccount } = useOperations();
  const addAccount = (title: string, balanceKopecks: number) =>
    saveAccount({ title: title.trim(), subtitle: 'Основной счет', balanceKopecks });
  const updateAccount = (id: string, changes: Omit<Account, 'id'>, expectedBalance?: number) =>
    saveAccount(changes, id, expectedBalance);
  const totalBalanceKopecks = accountTotal(accounts);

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
