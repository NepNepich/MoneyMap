import type { NewOperation, Operation } from './finance';
import type { Article } from './articles';
import { formatKopecks, parseAmountToKopeyks } from './money';
import { localDateKey } from './schedule';

export const actionLabels = {
  get: 'Получить заем', pay: 'Погасить заем', deposit: 'Пополнить', withdraw: 'Снять',
};

export function creditsAccount(op: Pick<NewOperation, 'type' | 'action'>) {
  return op.type === 'income' || op.action === 'get' || op.action === 'withdraw';
}

// Сумма платежа включает проценты. Долг меняется только на тело займа.
export function principal(op: NewOperation) {
  const total = parseAmountToKopeyks(op.amount);
  if (total === null) return null;
  const interest = op.interestKopecks ?? 0;
  if (!Number.isSafeInteger(interest) || interest < 0 || interest > total) return null;
  return total - interest;
}

export function signedAmount(op: Operation, net = false, expense = false) {
  if (op.action === 'pay') {
    if (expense || net) return formatKopecks((net ? -1 : 1) * (op.interestKopecks ?? 0));
    const value = principal(op);
    return value === null ? '' : formatKopecks(-value);
  }
  return (net && op.type === 'expense') || op.action === 'withdraw' ? '-' + op.amount : op.amount;
}

export function validateHistory(article: Article, operations: Operation[]) {
  if (!('initialKopecks' in article)) return null;
  let balance = article.initialKopecks;
  if (!Number.isSafeInteger(balance) || balance < 0) return 'Проверьте начальную сумму';
  // В пределах одной даты сохраняем порядок ввода. Проверяем и промежуточные остатки.
  const history = operations.filter(op => op.isFact && op.articleId === article.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const op of history) {
    const movement = parseAmountToKopeyks(signedAmount(op));
    if (movement === null || !Number.isSafeInteger(balance + movement)) return 'Ошибка суммы операции';
    balance += movement;
    if (balance < 0) {
      const problem = article.type === 'credit' ? 'Погашение превышает основной долг' : 'Недостаточно средств на депозите';
      return problem + ' на ' + op.date.split('-').reverse().join('.');
    }
  }
  return null;
}

export function currentBalances(articles: Article[], operations: Operation[]) {
  const totals = new Map<string, number>();
  for (const article of articles) {
    if ('initialKopecks' in article) totals.set(article.id, article.initialKopecks);
  }
  for (const op of operations) {
    if (!op.isFact || !op.action) continue;
    const value = totals.get(op.articleId);
    const delta = parseAmountToKopeyks(signedAmount(op));
    if (value !== undefined && delta !== null) totals.set(op.articleId, value + delta);
  }
  return totals;
}

function sumOperations(operations: Operation[], initial = 0, net = false, expense = false) {
  let total = initial;
  for (const operation of operations) {
    const kopecks = parseAmountToKopeyks(signedAmount(operation, net, expense));
    if (kopecks === null) return 'Ошибка суммы';
    total += kopecks;
    if (!Number.isSafeInteger(total)) return 'Сумма слишком велика';
  }
  return total;
}

export function periodTotal(operations: Operation[], net = false, expense = false) {
  if (!operations.length) return '—';
  const total = sumOperations(operations, 0, net, expense);
  return typeof total === 'number' ? formatKopecks(total).replace('.', ',') : total;
}

// Начальные суммы не являются оборотом за период.
export function articleBalance(
  type: 'credit' | 'deposit',
  articles: Article[],
  operations: Operation[],
  planId: string,
  isFact: boolean
) {
  let initial = 0;
  const ids = new Set<string>();
  for (const article of articles) {
    if (article.type !== type) continue;
    ids.add(article.id);
    initial += article.initialKopecks;
    if (!Number.isSafeInteger(initial)) return 'Сумма слишком велика';
  }
  const movements = operations.filter(op =>
    ids.has(op.articleId) && op.isFact === isFact &&
    (isFact || op.planId === planId)
  );
  return sumOperations(movements, initial);
}

export function operationsInPeriod(group: Operation[] | undefined, start: Date, end: Date) {
  if (!group) return [];
  const from = localDateKey(start);
  const to = localDateKey(end);
  return group.filter(op => op.date >= from && op.date <= to);
}
