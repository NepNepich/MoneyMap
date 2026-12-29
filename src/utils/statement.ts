import type { Account } from '../context/AccountsContext';
import type { Article } from './articles';
import type { Operation } from './finance';
import { formatKopecks, parseAmountToKopeyks } from './money';
import { localDateKey, parseDate } from './schedule';
import { creditsAccount } from './operationTotals';

export const source = { id: 'csv', name: 'Универсальный CSV' } as const;
export const maxBytes = 2 * 1024 * 1024;
export const maxRows = 5000;
export class FileProblem extends Error {}
export function checkSize(size: number) {
  if (!size) throw new FileProblem('Файл пуст или недоступен');
  if (size > maxBytes) throw new FileProblem('Размер выписки превышает 2 МБ');
}

export interface Draft {
  line: number;
  source: string;
  namespace: string;
  sourceId: string;
  date: string;
  amount: string;
  currency: string;
  description: string;
  type: 'income' | 'expense' | null;
  account: string;
  category: string;
  error: string;
}
export interface Mapped extends Draft {
  accountId: string;
  articleId: string;
  reviewed?: boolean;
}

// Разделитель определяется по строке заголовков. В кавычках допустимы переносы и "".
function records(text: string) {
  const header = text.split(/[\r\n]/, 1)[0];
  const delimiter = header.includes(';') ? ';' : header.includes('\t') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  const malformed = new FileProblem('Нарушена структура CSV. Проверьте разделители и кавычки');
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i] ?? '\n';
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === delimiter || ch === '\n' || ch === '\r') {
      row.push(field.trim());
      field = '';
      closed = false;
      if (row.length > 32) throw malformed;
      if (ch !== delimiter) {
        if (row.some(Boolean)) rows.push(row);
        if (rows.length > maxRows + 1) throw new FileProblem('В одном файле допускается до 5 000 операций');
        row = [];
        if (ch === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (closed) throw malformed;
    else if (ch === '"') {
      if (field) throw malformed;
      quoted = true;
    } else field += ch;
    if (field.length > 4096) throw new FileProblem('Слишком длинное поле CSV');
  }
  if (quoted) throw malformed;
  return rows;
}

const aliases = new Map(Object.entries({
  дата: 'date', сумма: 'amount', тип: 'type', 'тип операции': 'type',
  описание: 'description', комментарий: 'description', валюта: 'currency',
  счет: 'account', счёт: 'account', категория: 'category', идентификатор: 'id', режим: 'mode', источник: 'source',
}));
export function parseStatement(bank: string, name: string, bytes: Uint8Array): Draft[] {
  if (bank !== source.id || !/\.csv$/i.test(name)) throw new FileProblem('Выберите универсальный CSV');
  checkSize(bytes.length);
  const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, '');
  if (!text.trim()) throw new FileProblem('Файл пуст');
  if (text.includes('\uFFFD') || text.includes('\0')) throw new FileProblem('Сохраните CSV в кодировке UTF-8');
  const [header, ...data] = records(text);
  const keys = header.map(field => aliases.get(field.toLowerCase()) ?? field.toLowerCase());
  if (new Set(keys).size !== keys.length ||
      !['date','amount','type','currency','description'].every(key => keys.includes(key))) {
    throw new FileProblem('Проверьте заголовки CSV. Нужны дата, сумма, тип, валюта и описание');
  }
  if (!data.length) throw new FileProblem('В файле нет операций');
  return data.map((record, i): Draft => {
    const read = (key: string) => record[keys.indexOf(key)] ?? '';
    const raw = read('date');
    const day = /^(\d{4}-\d\d-\d\d|\d\d\.\d\d\.\d{4})$/.test(raw) && parseDate(raw);
    const kind = read('type').toLowerCase();
    const type = ['доход','income'].includes(kind) ? 'income' : ['расход','expense'].includes(kind) ? 'expense' : null;
    const currency = read('currency').toUpperCase();
    const amount = parseAmountToKopeyks(read('amount').replace(/^\+(?=\d)/, ''));
    const description = read('description');
    const error = record.length !== keys.length ? 'Проверьте число полей'
      : read('mode') && !['факт','actual'].includes(read('mode').toLowerCase()) ? 'Поддерживаются только фактические операции'
      : !day ? 'Некорректная дата'
      : !type ? 'Тип не поддерживается. Проверьте вручную'
      : !amount || (type === 'income' && amount < 0) ? 'Проверьте сумму и тип'
      : currency !== 'RUB' ? 'Поддерживается только RUB'
      : !description ? 'Нет описания'
      : read('id').length > 160 || read('source').length > 100 ? 'Слишком длинный ID или источник' : '';
    return { line: i + 2, source: bank, namespace: read('source'), sourceId: read('id'), description, type, currency, error,
      account: read('account'), category: read('category'), date: day ? localDateKey(day) : raw,
      amount: amount ? formatKopecks(Math.abs(amount)) : read('amount') };
  });
}

function signature(account: string, date: string, type: string, amount: string, comment: string) {
  return JSON.stringify([account, date, type, amount, 'RUB', comment.trim().toLowerCase().replace(/\s+/g,' ')]);
}
export function checkImport(rows: Mapped[], accounts: Account[], articles: Article[], operations: Operation[]) {
  const accountIds = new Set(accounts.map(item => item.id));
  const types = new Map(articles.map(item => [item.id, item.type]));
  const ids = new Set<string>();
  const matches = new Set<string>();
  for (const op of operations) {
    if (!op.isFact || op.type === 'adjustment') continue;
    if (op.importId) ids.add(op.importId);
    const direction = creditsAccount(op) ? 'income' : 'expense';
    if (op.accountId) matches.add(signature(op.accountId, op.date, direction, op.amount, op.comment));
  }
  return rows.map(row => {
    const importId = row.sourceId ? JSON.stringify([row.source, row.namespace, row.sourceId]) : undefined;
    const key = signature(row.accountId, row.date, row.type ?? '', row.amount, row.description);
    const duplicate = !!importId && ids.has(importId);
    const possible = !duplicate && matches.has(key);
    const amount = parseAmountToKopeyks(row.amount);
    const day = parseDate(row.date);
    const error = row.error || (row.source !== source.id || !['income','expense'].includes(row.type ?? '') ||
      !day || localDateKey(day) !== row.date || !amount || amount < 0 || formatKopecks(amount) !== row.amount ||
      !row.description.trim() || row.currency !== 'RUB' ? 'Ошибка данных' : '');
    if (!error) {
      if (importId) ids.add(importId);
      if (row.accountId) matches.add(key);
    }
    const blocked = error || (duplicate ? 'Подтвержденный дубликат'
      : !accountIds.has(row.accountId) ? 'Выберите счет'
      : types.get(row.articleId) !== row.type ? 'Требуется категория' : '');
    return { row, importId, duplicate, possible, error, blocked };
  });
}
