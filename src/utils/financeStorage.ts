import type { FinanceStorage } from './finance';

const key = 'moneymap.finance.v1';
let previous: string | null = null;
export const financeStorage: FinanceStorage = {
  read() {
    previous = typeof window === 'undefined' ? null : window.localStorage.getItem(key);
    return previous;
  },
  write(value) {
    if (window.localStorage.getItem(key) !== previous) throw new Error('Состояние изменилось');
    window.localStorage.setItem(key, value);
    previous = value;
  },
  clear() {
    if (window.localStorage.getItem(key) !== previous) throw new Error('Состояние изменилось');
    window.localStorage.removeItem(key);
    previous = null;
  },
};
