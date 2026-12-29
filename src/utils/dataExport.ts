import { getTableRows } from './articles';
import type { Snapshot, Operation } from './finance';
import { occurrenceDates } from './occurrences';
import { actionLabels } from './operationTotals';
import { tableCells, tablePeriods, planSummary } from './table';
import { formatKopecks } from './money';
import { FileProblem } from './statement';
import { workbook, type Sheet } from './workbook';

export const datasets = { facts: 'Фактические операции', table: 'Финансовая таблица', plan: 'Плановые операции' };
export type Dataset = keyof typeof datasets;
export type Format = 'CSV' | 'XLSX';
export interface ExportFile { name: string; mime: string; bytes: Uint8Array<ArrayBuffer> }

export function csv(sheet: Sheet) {
  const lines = sheet.rows.map(row => row.map((field, j) => {
    const numeric = sheet.money.includes(j) && /^-?\d+[.,]\d{2}$/.test(field);
    const safe = !numeric && /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/.test(field) ? "'" + field : field;
    return '"' + safe.replace(/"/g, '""') + '"';
  }).join(';'));
  return new TextEncoder().encode('\uFEFF' + lines.join('\r\n') + '\r\n');
}

export function exportData(state: Snapshot, year: number, kind: Dataset, format: Format, planId: string): ExportFile {
  if (!Number.isInteger(year) || year < 1000 || year > 9999) throw new FileProblem('Выберите календарный год');
  const facts = kind !== 'plan';
  const plan = state.plans.find(p => p.id === planId);
  if (!facts && !plan) throw new FileProblem('Выберите существующий план');
  const start = year + '-01-01';
  const end = year + '-12-31';
  const articles = new Map(state.articles.map(a => [a.id, a.name]));
  const accounts = new Map(state.accounts.map(a => [a.id, a.title]));
  const entries: Operation[] = [];
  for (const op of state.operations) {
    if (op.isFact !== facts || (!facts && op.planId !== planId)) continue;
    if (op.isFact) {
      if (op.date >= start && op.date <= end) entries.push(op);
    } else {
      for (const date of occurrenceDates(op.date, op.recurrence, start, end)) entries.push({ ...op, date });
    }
    if (entries.length > 10000) throw new FileProblem('За год больше 10 000 операций. Выберите другой период');
  }
  if (!entries.length) throw new FileProblem('За выбранный год нет операций для экспорта');
  entries.sort((a,b) => a.date.localeCompare(b.date));
  const sheets: Sheet[] = [];
  if (kind !== 'table') {
    const rows = [['Дата','Тип','Счет','Категория','Сумма','Валюта','Описание','Проценты','Режим','План']];
    for (const op of entries) {
      const adjustment = op.type === 'adjustment';
      const label = adjustment ? 'Сверка баланса' : op.action ? actionLabels[op.action] : op.type === 'income' ? 'Доход' : 'Расход';
      rows.push([op.date, label, op.accountId ? accounts.get(op.accountId) ?? '' : '',
        adjustment ? 'Сверка баланса' : articles.get(op.articleId) ?? '', op.amount.replace('.', ','), 'RUB',
        op.comment, op.interestKopecks ? formatKopecks(op.interestKopecks).replace('.', ',') : '',
        facts ? 'Факт' : 'План', facts ? '' : plan?.name ?? '']);
    }
    sheets.push({ name: facts ? 'Операции' : 'План', rows, money: [4,7] });
  }
  if (kind === 'table' || (format === 'XLSX' && facts)) {
    const rows = getTableRows(state.articles, entries.some(op => op.type === 'adjustment'));
    const date = new Date(year, 0, 1);
    const periods = tablePeriods(date, 'Месяц');
    const cells = tableCells(rows, periods, entries, planId, true);
    sheets.push({ name: 'Финансовая таблица', money: periods.map((_, i) => i+1),
      rows: [['Статья, ₽', ...periods.map(p => p.label.replace('\n',' '))],
        ...rows.map(row => [row.name, ...cells.map(col => col.get(row.id)?.value ?? '—')])] });
    if (format === 'XLSX') {
      const annual = tableCells(rows, tablePeriods(date, 'Год').slice(0,1), entries, planId, true);
      const totals = planSummary(rows, annual[0]);
      sheets.push({ name: 'Итоги', money: [1], rows: [['Показатель', 'За ' + year + ', ₽'],
        ['Доходы', totals.income], ['Расходы', totals.expense], ['Разница', totals.difference]] });
    }
  }
  let size = 0;
  for (const sheet of sheets) for (const row of sheet.rows) for (const text of row) {
    if (text.length > 32767 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(text)) {
      throw new FileProblem('Недопустимый текст в данных для экспорта');
    }
    size += text.length;
    if (size > 3000000) throw new FileProblem('Слишком много данных для одного файла');
  }
  const excel = format === 'XLSX';
  return { name: 'MoneyMap-' + kind + '-' + year + '-' + Date.now() + '.' + format.toLowerCase(),
    mime: excel ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv',
    bytes: excel ? workbook(sheets) : csv(sheets[0]) };
}
