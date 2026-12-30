import { parseAmountToKopeyks } from './money';

export const articleLabels = {
  income: 'Доход',
  expense: 'Расход',
  credit: 'Кредит',
  deposit: 'Депозит',
};

export type ArticleType = keyof typeof articleLabels;
type Terms = { initialKopecks: number; rate: string };
export type ArticleData = { name: string } & (
  | { type: 'income' | 'expense' }
  | ({ type: 'credit'; date?: string } & Terms)
  | ({ type: 'deposit' } & Terms)
);
export type Article = ArticleData & { id: string };

export function parseRate(value: string) {
  const rate = value.trim().replace(',', '.');
  return /^\d+(?:\.\d+)?$/.test(rate) && Number.isFinite(Number(rate))
    ? rate.replace('.', ',')
    : null;
}

export function parseArticle(input: {
  type: ArticleType;
  name: string;
  amount: string;
  percent: string;
  date: string;
}): ArticleData | string {
  const { type, date } = input;
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name) return 'Введите название статьи';
  if (type === 'income' || type === 'expense') return { type, name };
  
  const initialKopecks = parseAmountToKopeyks(input.amount);
  if (initialKopecks === null || initialKopecks < 0) {
    return 'Введите сумму от 0 с точностью до копеек';
  }

  let rate: string | undefined;
  const percentTrimmed = input.percent.trim();

  if (type === 'credit' && percentTrimmed === '') {
    // У кредита ставка необязательна — по умолчанию 0
    rate = '0';
  } else {
    const parsed = parseRate(input.percent);
    if (parsed === null) return 'Введите неотрицательную ставку, например 12,5';
    rate = parsed;
  }

  const terms = { name, initialKopecks, rate };

  if (type === 'deposit') return { type, ...terms };
  return { type, ...terms, date: date || undefined };
}

type Section = {
  id: string;
  name: string;
  type: 'header' | 'header_expense' | 'balance' | 'credits' | 'deposits' | 'interest' | 'adjustments';
};
export type TableRow = Section | Article;


export function getTableRows(articles: Article[], showAdjustments = false): TableRow[] {
  const group = (type: ArticleType) => articles.filter(item => item.type === type);
  const credits = group('credit');

  const rows: TableRow[] = [
    { id: '1', name: 'Доходы', type: 'header' },
    ...group('income'),
    { id: '4', name: 'Баланс', type: 'balance' },
    { id: '5', name: 'Расходы', type: 'header_expense' },
    ...group('expense'),
  ];

  if (credits.length) {
    rows.push(...credits);
  }

  rows.push({ id: '12', name: 'Депозиты', type: 'deposits' }, ...group('deposit'));

  if (showAdjustments) {
    rows.push({ id: 'adjustments', name: 'Сверка баланса', type: 'adjustments' });
  }

  return rows;
}
