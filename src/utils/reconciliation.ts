import type { Account } from '../context/AccountsContext';
import { formatKopecks, parseAmountToKopeyks } from './money';

export type ReconciliationInput = {
  accountId: string;
  expected: number;
  actual: string;
};

export const staleBalances = 'Счета изменились. Проверьте обновленные остатки и подтвердите сверку заново.';

export function reconciliationRows(accounts: Account[], edits: ReadonlyMap<string, string>) {
  return accounts.map(({ id, balanceKopecks }) => ({
    accountId: id,
    expected: balanceKopecks,
    actual: edits.get(id) ?? formatKopecks(balanceKopecks).replace('.', ','),
  }));
}

// Все денежные значения, кроме текста в полях, выражены в копейках.
export function compareBalances(accounts: Account[], input: ReconciliationInput[]) {
  if (!accounts.length) return 'У вас пока нет счетов для сверки';
  const byId = new Map(input.map(item => [item.accountId, item]));
  if (input.length !== accounts.length || byId.size !== accounts.length ||
      new Set(accounts.map(a => a.id)).size !== accounts.length) return staleBalances;

  let expectedTotal = 0;
  let actualTotal = 0;
  let count = 0;
  let invalid = false;
  const rows = [];
  for (const account of accounts) {
    const item = byId.get(account.id);
    if (!item || item.expected !== account.balanceKopecks) return staleBalances;
    if ('currency' in account && account.currency !== 'RUB') return 'Сверка доступна только для рублевых счетов';
    const value = typeof item.actual === 'string' ? parseAmountToKopeyks(item.actual) : null;
    const delta = value === null ? null : value - item.expected;
    if (delta === null) invalid = true;
    else if (delta !== 0) count++;
    expectedTotal += item.expected;
    actualTotal += value ?? 0;
    if (![item.expected, expectedTotal, actualTotal, delta ?? 0].every(Number.isSafeInteger)) {
      return 'Сумма слишком велика для точного расчета';
    }
    rows.push({ account, text: item.actual, value, delta });
  }
  const difference = actualTotal - expectedTotal;
  if (!invalid && !Number.isSafeInteger(difference)) return 'Общая разница слишком велика';
  return { rows, count, expectedTotal, actualTotal: invalid ? null : actualTotal, difference: invalid ? null : difference };
}
