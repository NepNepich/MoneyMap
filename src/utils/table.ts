import type { TableRow, ArticleType, Article } from './articles';
import type { Operation } from './finance';
import { periodTotal } from './operationTotals';
import { localDateKey } from './schedule';

export type TableView = 'Неделя' | 'Месяц' | 'Квартал' | 'Год';
const shortMonths = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const quarters = ['I кв', 'II кв', 'III кв', 'IV кв'];

export function tablePeriods(anchor: Date, view: TableView) {
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const monday = anchor.getDate() - (anchor.getDay() + 6) % 7;
  const step = view === 'Год' ? 12 : view === 'Квартал' ? 3 : 1;
  const firstMonth = Math.floor(month / step) * step;
  return Array.from({ length: 12 }, (_, i) => {
    const start = view === 'Неделя' ? new Date(year, month, monday + i * 7)
      : new Date(year, firstMonth + i * step, 1);
    const end = view === 'Неделя' ? new Date(year, month, monday + i * 7 + 6)
      : new Date(year, firstMonth + (i + 1) * step, 0);
    const m = start.getMonth();
    const y = start.getFullYear();
    const label = view === 'Неделя'
      ? `${start.getDate()} ${shortMonths[m]}\n${end.getDate()} ${shortMonths[end.getMonth()]}`
      : view === 'Месяц' ? `${months[m]}\n${y}`
      : view === 'Квартал' ? `${quarters[Math.floor(m / 3)]}\n${y}` : String(y);
    return { label, from: localDateKey(start), to: localDateKey(end) };
  });
}

type Period = ReturnType<typeof tablePeriods>[number];
type Cell = { operations: Operation[]; value: string };

const sections: Record<ArticleType, TableRow['type']> = {
  income: 'header', expense: 'header_expense', credit: 'credits', deposit: 'deposits',
};

// Индекс хранит ссылки на операции. Итоговые строки включают только движения за период.
export function tableCells(rows: TableRow[], periods: Period[], operations: Operation[], planId: string, fact: boolean) {
  const articles = rows.filter((row): row is Article => row.type in sections);
  const byId = new Map(articles.map(row => [row.id, row]));
  const byType = new Map(rows.map(row => [row.type, row]));
  const columns = periods.map(() => new Map<string, Cell>());
  for (const op of operations) {
    if (op.isFact !== fact || (!fact && op.planId !== planId)) continue;
    const index = periods.findIndex(period => op.date >= period.from && op.date <= period.to);
    const article = byId.get(op.articleId);
    if (index < 0 || !article) continue;
    const column = columns[index];
    const include = (row?: TableRow) => {
      if (!row) return;
      const cell = column.get(row.id) ?? { operations: [], value: '' };
      cell.operations.push(op);
      column.set(row.id, cell);
    };
    include(article);
    include(byType.get(sections[article.type]));
    if (article.type === 'income' || article.type === 'expense') include(byType.get('balance'));
  }
  for (const column of columns) {
    for (const [id, cell] of column) {
      cell.value = periodTotal(cell.operations, id === byType.get('balance')?.id);
    }
  }
  return columns;
}

export function planSummary(rows: TableRow[], column: Map<string, Cell>) {
  const value = (type: TableRow['type']) => {
    const row = rows.find(item => item.type === type);
    return (row && column.get(row.id)?.value) ?? '0,00';
  };
  return { income: value('header'), expense: value('header_expense'), difference: value('balance') };
}
