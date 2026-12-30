
import type { TableRow, ArticleType, Article } from './articles';
import { occurrenceDates, occurrenceId, repeats } from './occurrences';
import type { Operation, Schedule } from './finance';
import { periodTotal , signedAmount } from './operationTotals';
import { formatKopecks, parseAmountToKopeyks } from './money';

import { localDateKey } from './schedule';

export const tableViews = ['Неделя', 'Месяц', 'Квартал', 'Год'] as const;
export type TableView = typeof tableViews[number];

const shortMonths = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const quarters = ['I кв', 'II кв', 'III кв', 'IV кв'];

export function tablePeriods(anchor: Date, view: TableView) {
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const monday = anchor.getDate() - (anchor.getDay() + 6) % 7;

  const count = view === 'Неделя' ? 52
    : view === 'Месяц' ? 12
    : view === 'Квартал' ? 4
    : 1;

  const step = view === 'Неделя' ? 7
    : view === 'Месяц' ? 1
    : view === 'Квартал' ? 3
    : 12;

  const firstMonth = Math.floor(month / step) * step;

  return Array.from({ length: count }, (_, i) => {
    const start = view === 'Неделя'
      ? new Date(year, month, monday + i * 7)
      : new Date(year, firstMonth + i * step, 1);

    const end = view === 'Неделя'
      ? new Date(year, month, monday + i * 7 + 6)
      : new Date(year, firstMonth + (i + 1) * step, 0);

    const m = start.getMonth();
    const y = start.getFullYear();

    const label = view === 'Неделя'
      ? `${start.getDate()} ${shortMonths[m]}\n${end.getDate()} ${shortMonths[end.getMonth()]}`
      : view === 'Месяц' ? `${months[m]}\n${y}`
      : view === 'Квартал' ? `${quarters[Math.floor(m / 3)]}\n${y}`
      : String(y);

    return {
      label,
      from: localDateKey(start),
      to: localDateKey(end),
      isSelected: i === 0,
    };
  });
}

type Period = ReturnType<typeof tablePeriods>[number];
type Cell = {
  operations: Operation[];
  expected: { series: Schedule; date: string }[];
  value: string;
};

const sections: Record<ArticleType, TableRow['type']> = {
  income: 'header',
  expense: 'header_expense',
  credit: 'credits',
  deposit: 'deposits',
};

// Индекс хранит ссылки на операции.
export function tableCells(
  rows: TableRow[],
  periods: Period[],
  operations: Operation[],
  planId: string,
  fact: boolean,
  schedules: Schedule[] = []
) {
  const articles = rows.filter((row): row is Article => row.type in sections);
  const byId = new Map(articles.map(row => [row.id, row]));
  const byType = new Map(rows.map(row => [row.type, row]));
  const columns = periods.map(() => new Map<string, Cell>());

  if (!periods.length) return columns;

  const from = periods[0].from;
  const to = periods[periods.length - 1].to;

  function place(op: Operation, series?: Schedule) {
    const index = periods.findIndex(period => op.date >= period.from && op.date <= period.to);
    const article = byId.get(op.articleId);

    if (index < 0) return;

    const column = columns[index];

    const include = (row?: TableRow) => {
      if (!row) return;

      const cell: Cell = column.get(row.id) ?? {
        operations: [],
        expected: [],
        value: '',
      };

      if (series) cell.expected.push({ series, date: op.date });
      else cell.operations.push(op);

      column.set(row.id, cell);
    };

    if (op.type === 'adjustment') return include(byType.get('adjustments'));
    if (!article) return;

    include(article);
    include(byType.get(sections[article.type]));

    if (article.type === 'income' || article.type === 'expense') {
      include(byType.get('balance'));
    }

    // В расходах отображаем только процентную часть того же платежа.
    if (op.action === 'pay' && op.interestKopecks) {
      include(byType.get('interest'));
      include(byType.get('header_expense'));
      include(byType.get('balance'));
    }
  }

  for (const op of operations) {
    // В режиме "Факт" показываем только факты (без изменений)
    if (fact && !op.isFact) continue;
    
    // В режиме "План" показываем:
    // 1. Плановые операции для текущего плана
    // 2. Фактические операции (чтобы видеть, что уже выполнено)
    if (!fact) {
      if (!op.isFact && op.planId !== planId) continue; // плановые — только для текущего плана
      // фактические пропускаем все (они покажут, что уже сделано)
    }
    
    if (!op.isFact && op.type && repeats(op.recurrence)) {
      for (const date of occurrenceDates(op.date, op.recurrence, from, to)) {
        place({ ...op, date, occurrenceId: occurrenceId(op.id, date) });
      }
    } else {
      place(op);
    }
  }

  if (fact) {
    for (const series of schedules) {
      const confirmed = new Set(series.confirmed);

      for (const date of occurrenceDates(series.date, series.recurrence, from, to)) {
        if (!confirmed.has(date)) place({ ...series, date }, series);
      }
    }
  }

  // Сначала рассчитываем обычные суммы всех периодов.
  for (const column of columns) {
    for (const [id, cell] of column) {
      cell.value = periodTotal(
        cell.operations,
        id === byType.get('balance')?.id,
        id === byType.get('header_expense')?.id || id === byType.get('interest')?.id
      );
    }
  }


  // Затем рассчитываем накопительный баланс по периодам.
  const balanceRow = byType.get('balance');

  if (balanceRow) {
    let accumulated = 0;

    for (const column of columns) {
      const balanceCell = column.get(balanceRow.id);

      if (balanceCell) {
        const periodBalance = parseAmountToKopeyks(balanceCell.value);

        if (periodBalance === null) {
          balanceCell.value = 'Ошибка суммы';
          continue;
        }

        accumulated += periodBalance;

        if (!Number.isSafeInteger(accumulated)) {
          balanceCell.value = 'Сумма слишком велика';
          continue;
        }
      } else {
        column.set(balanceRow.id, {
          operations: [],
          expected: [],
          value: '',
        });
      }

      column.get(balanceRow.id)!.value =
        formatKopecks(accumulated).replace('.', ',');
    }
  }

  return columns;
}

export function planSummary(rows: TableRow[], column: Map<string, Cell>) {
  const value = (type: TableRow['type']) => {
    const row = rows.find(item => item.type === type);
    return (row && column.get(row.id)?.value) ?? '0,00';
  };

  return {
    income: value('header'),
    expense: value('header_expense'),
    difference: value('balance'),
  };
}
