import type { Operation } from '../context/OperationsContext';
import type { Article } from './articles';
import { formatKopecks, parseAmountToKopeyks } from './money';
import { localDateKey } from './schedule';

export function signedAmount(op: Operation, net = false) {
  return (net && op.type === 'expense') || op.action === 'pay' || op.action === 'withdraw' ? '-' + op.amount : op.amount;
}

function sumOperations(operations: Operation[], initial = 0, net = false) {
  let total = initial;
  for (const operation of operations) {
    const kopecks = parseAmountToKopeyks(signedAmount(operation, net));
    if (kopecks === null) return 'Ошибка суммы';
    total += kopecks;
    if (!Number.isSafeInteger(total)) return 'Сумма слишком велика';
  }
  return total;
}

export function periodTotal(operations: Operation[], net = false) {
  if (!operations.length) return '—';
  const total = sumOperations(operations, 0, net);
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
