import { occurrenceDates, occurrenceId, repeats, scheduleError, scheduleSaveError } from './occurrences';
import type { Account } from '../context/AccountsContext';
import { creditsAccount, principal, validateHistory } from './operationTotals';
import { parseRate, type Article, type ArticleData, type ArticleType } from './articles';
import type { NotificationSettings, RecurrenceRule } from './schedule';
import { localDateKey, parseDate, validTime } from './schedule';
import { formatKopecks, parseAmountToKopeyks } from './money';
import { compareBalances, staleBalances, type ReconciliationInput } from './reconciliation';
import { checkImport, maxRows, type Mapped } from './statement';
import { tableViews, type TableView } from './table';

export type ActualType = ArticleType;
export type OperationKind =
  | { type: 'income' | 'expense'; action?: never }
  | { type: 'credit'; action: 'get' | 'pay' }
  | { type: 'deposit'; action: 'deposit' | 'withdraw' };

type Action = OperationKind['action'];

export function operationKind(type: ArticleType, action?: Action): OperationKind | undefined {
  if (type === 'credit') return action === 'get' || action === 'pay' ? { type, action } : undefined;
  if (type === 'deposit') return action === 'deposit' || action === 'withdraw' ? { type, action } : undefined;
  if ((type === 'income' || type === 'expense') && action === undefined) return { type };
}

function checkKind(op: NewOperation, article: Article) {
  if (op.type !== article.type || !operationKind(op.type, op.action)) return 'Проверьте тип операции и статью';
  if (op.action === 'pay') {
    if (principal(op) === null) return 'Проценты не могут превышать платеж';
  } else if (op.interestKopecks !== undefined) return 'Проценты указываются только для погашения';
  if (op.action === 'get') {
    if (op.rate !== undefined && parseRate(op.rate) === null) return 'Проверьте процентную ставку';
    if (op.repaymentDate && (repeats(op.recurrence) || scheduleError(op.repaymentDate) || op.repaymentDate < op.date)) {
      return 'Проверьте дату погашения займа';
    }
  } else if (op.rate !== undefined || op.repaymentDate !== undefined) return 'Проверьте условия займа';
  return null;
}

interface OperationFields {
  articleId: string;
  amount: string;
  date: string;
  comment: string;
  interestKopecks?: number;
  rate?: string;
  repaymentDate?: string;
  recurrence?: RecurrenceRule;
  notifications?: NotificationSettings;
  systemLink?:
    | {
        kind: 'initial';
        articleId: string;
      }
    | {
        kind: 'credit-payment';
        operationId: string;
      }
    | {
    kind: 'deposit-withdrawal';
    operationId: string;
  };
}

export interface FinancialPlan {
  id: string;
  name: string;
}

export const mainPlanId = 'main';

export type PlannedOperation = OperationFields & OperationKind & {
  isFact: false;
  planId: string;
  accountId?: never;
};

export type ActualOperation = OperationFields & OperationKind & {
  isFact: true;
  planId?: never;
  accountId?: string;
};

export type NewOperation = ActualOperation | PlannedOperation;
type Adjustment = {
  type: 'adjustment';
  isFact: true;
  batchId: string;
  accountId: string;
  articleId: 'adjustments';
  amount: string;
  date: string;
  comment: string;
  beforeKopecks: number;
  afterKopecks: number;
  action?: never;
  planId?: never;
  recurrence?: never;
  notifications?: never;
  repaymentDate?: never;
  interestKopecks?: never;
  rate?: never;
};
export type Operation = (NewOperation | Adjustment) & { id: string; occurrenceId?: string; importId?: string };
export type Schedule = ActualOperation & { id: string; confirmed: string[]; originId?: string };

type Preferences = { startDate?: string; viewType: TableView };

export interface Snapshot {
  preferences: Preferences;
  accountRevision: number;
  plans: FinancialPlan[];
  activePlanId: string;
  accounts: Account[];
  operations: Operation[];
  schedules: Schedule[];
  articles: Article[];
}

export function accountTotal(accounts: Account[]) {
  return accounts.reduce((sum, account) => sum + account.balanceKopecks, 0);
}

function safeBalances(accounts: Account[]) {
  let total = 0;
  return accounts.every(account => {
    total += account.balanceKopecks;
    return Number.isSafeInteger(account.balanceKopecks) && Number.isSafeInteger(total);
  });
}

const overflow = 'Сумма слишком велика для точного расчета баланса';
const missingPlan = 'План не найден. Выберите существующий план';
const wrongMode = 'Операция не относится к выбранному режиму или плану';

export interface FinanceStorage {
  read(): string | null;
  write(value: string): void;
  clear(): void;
}

function restore(value: string) {
  const { version, state, nextId }: { version: number; state: Snapshot; nextId: number } = JSON.parse(value);
  const invalid = new Error('Повреждены данные MoneyMap');
  // Снимки до появления сверки не содержали номера версии счетов.
  state.accountRevision ??= 0;
  if (!Number.isSafeInteger(state.accountRevision) || state.accountRevision < 0) throw invalid;
  if (version !== 1 || !Number.isSafeInteger(nextId) || nextId < 1 ||
      ![state.accounts, state.articles, state.operations, state.schedules, state.plans].every(Array.isArray) ||
      !safeBalances(state.accounts)) throw invalid;
  // Отсутствие настроек в ранних снимках не должно блокировать финансовую историю.
  const prefs = state.preferences;
  state.preferences = {
    viewType: tableViews.includes(prefs?.viewType) ? prefs.viewType : 'Месяц',
    ...(typeof prefs?.startDate === 'string' && !scheduleError(prefs.startDate) ? { startDate: prefs.startDate } : {}),
  };
  if (!state.plans.some(p => p.id === mainPlanId)) state.plans.unshift({ id: mainPlanId, name: 'Основной план' });
  if (!state.plans.some(p => p.id === state.activePlanId)) state.activePlanId = mainPlanId;
  const ids = new Set<string>();
  for (const list of [state.accounts, state.articles, state.operations, state.schedules, state.plans]) {
    for (const item of list) {
      const generated = /^(?:account|article|operation|series|plan)-(\d+)$/.exec(item.id);
      if (typeof item.id !== 'string' || !item.id || ids.has(item.id) || (generated && Number(generated[1]) >= nextId)) throw invalid;
      ids.add(item.id);
    }
  }
  const articles = new Map(state.articles.map(a => [a.id, a]));
  const accountIds = new Set(state.accounts.map(a => a.id));
  const planIds = new Set(state.plans.map(p => p.id));
  const requiredText = (value: string) => typeof value === 'string' && value.trim().length > 0;
  if (state.accounts.some(a => !requiredText(a.title) || typeof a.subtitle !== 'string') ||
      state.plans.some(p => !requiredText(p.name)) ||
      state.articles.some(a => !requiredText(a.name) || !['income','expense','credit','deposit'].includes(a.type))) throw invalid;
  const corrections = new Set<string>();
  const imported = new Set<string>();
  const occurrenceIds = new Set<string>();
  for (const op of [...state.operations, ...state.schedules]) {
    if (typeof op.comment !== 'string') throw invalid;
    if ('occurrenceId' in op) {
      const key = op.occurrenceId;
      if (!op.isFact || op.type === 'adjustment' || 'confirmed' in op ||
          typeof key !== 'string' || occurrenceIds.has(key)) throw invalid;
      const match = /^series-([1-9]\d*)@(\d{4}-\d{2}-\d{2})$/.exec(key);
      if (!match || Number(match[1]) >= nextId || scheduleError(match[2])) throw invalid;
      occurrenceIds.add(key);
    }
    if ('importId' in op && op.importId) {
      if (!op.isFact || typeof op.importId !== 'string' || imported.has(op.importId)) throw invalid;
      imported.add(op.importId);
    }
    if (op.type === 'adjustment') {
      const key = op.batchId + '/' + op.accountId;
      const batch = /^reconciliation-(\d+)$/.exec(op.batchId);
      const delta = op.afterKopecks - op.beforeKopecks;
      if (op.isFact !== true || op.planId !== undefined || op.action !== undefined || op.recurrence || op.notifications ||
          !batch || Number(batch[1]) >= state.accountRevision || !op.comment ||
          op.articleId !== 'adjustments' || corrections.has(key) || scheduleError(op.date) ||
          !accountIds.has(op.accountId) || !delta ||
          ![op.beforeKopecks, op.afterKopecks, delta].every(Number.isSafeInteger) ||
          parseAmountToKopeyks(op.amount) !== delta) throw invalid;
      corrections.add(key);
      continue;
    }
    const settings = op.notifications;
    if (settings?.enabled === false && (!settings.time || !validTime(settings.time))) {
      settings.time = { hours: 9, minutes: 0 };
    }
    const article = articles.get(op.articleId);
    if (!article || checkKind(op, article) || scheduleError(op.date, op.recurrence, op.notifications) ||
        (parseAmountToKopeyks(op.amount) ?? 0) <= 0) throw invalid;
    if (op.isFact === true) {
      if (op.planId !== undefined || (op.accountId !== undefined && !accountIds.has(op.accountId))) throw invalid;
    } else if (op.isFact !== false || op.accountId !== undefined || !planIds.has(op.planId)) throw invalid;
  }
  for (const series of state.schedules) {
    if (!series.isFact || !repeats(series.recurrence) || !Array.isArray(series.confirmed) ||
        series.confirmed.some(date => scheduleError(date))) throw invalid;
  }
  for (const article of state.articles) {
    if ((article.type === 'credit' || article.type === 'deposit') &&
        (!Number.isSafeInteger(article.initialKopecks) || parseRate(article.rate) === null ||
          validateHistory(article, state.operations))) throw invalid;
  }
  return { state, nextId };
}

// Снимок уже содержит проведенные остатки. При запуске операции второй раз не применяются.
export function createFinance(initialArticles: Article[], storage?: FinanceStorage) {
  const raw = storage?.read();
  const saved = raw == null ? undefined : restore(raw);
  let state: Snapshot = saved?.state ?? {
    preferences: { viewType: 'Месяц' },
    accountRevision: 0, accounts: [], operations: [], schedules: [], articles: initialArticles,
    plans: [{ id: mainPlanId, name: 'Основной план' }], activePlanId: mainPlanId,
  };
  const listeners = new Set<() => void>();
  let nextId = saved?.nextId ?? 1;
  const systemArticles = [
    { id: 'system-income-loans', type: 'income' as const, name: 'Заемные' },
    { id: 'system-expense-debt', type: 'expense' as const, name: 'Закрытие долга' },
    { id: 'system-income-deposits', type: 'income' as const, name: 'Снятие с депозитов' },
    { id: 'system-expense-deposits', type: 'expense' as const, name: 'Пополнение депозитов' },
  ];

  function ensureSystemArticles(
    type: 'credit' | 'deposit',
    articles: Article[]
  ) {
    const required = type === 'credit'
      ? systemArticles.slice(0, 2)
      : systemArticles.slice(2, 4);

    const result = [...articles];

    for (const item of required) {
      const exists = result.some(article =>
        article.id === item.id ||
        (article.type === item.type &&
          article.name.toLowerCase() === item.name.toLowerCase())
      );

      if (!exists) {
        result.push({
          id: item.id,
          type: item.type,
          name: item.name,
        });
      }
    }

    return result;
  }

  function findSystemArticle(
    type: 'credit' | 'deposit',
    articles: Article[]
  ) {
    const id = type === 'credit'
      ? 'system-income-loans'
      : 'system-expense-deposits';

    const name = type === 'credit'
      ? 'Заемные'
      : 'Пополнение депозитов';

    return articles.find(article =>
      article.id === id ||
      (article.type === (type === 'credit' ? 'income' : 'expense') &&
        article.name.toLowerCase() === name.toLowerCase())
    );
  }

  function commit(changes: Partial<Snapshot>) {
    const candidate = { ...state, ...changes };
    if (candidate.accounts.length !== state.accounts.length ||
        candidate.accounts.some((account, i) => account !== state.accounts[i])) candidate.accountRevision++;
    if (!Number.isSafeInteger(candidate.accountRevision)) return 'Не удалось обновить версию счетов';
    try {
      storage?.write(JSON.stringify({ version: 1, state: candidate, nextId }));
    } catch {
      return 'Не удалось сохранить данные. Проверьте свободное место и доступ к хранилищу. Если открыта другая вкладка, обновите страницу.';
    }
    state = candidate;
    listeners.forEach(notify => notify());
    return null;
  }

  const getPlan = (id: string) => state.plans.find(plan => plan.id === id);

  function savePreferences(changes: Partial<Preferences>) {
    const preferences = { ...state.preferences, ...changes };
    if (!tableViews.includes(preferences.viewType)) return 'Выберите вид таблицы';
    if (preferences.startDate !== undefined &&
        (typeof preferences.startDate !== 'string' || scheduleError(preferences.startDate))) {
      return 'Проверьте дату начала периода';
    }
    return commit({ preferences });
  }

  function selectPlan(id: string) {
    if (!getPlan(id)) return missingPlan;
    return commit({ activePlanId: id });
  }

  function savePlan(input: string, id?: string) {
    const name = input.trim().replace(/\s+/g, ' ');
    if (!name) return 'Введите название плана';
    if (id !== undefined && !getPlan(id)) return missingPlan;
    if (state.plans.some(plan => plan.id !== id && plan.name.toLowerCase() === name.toLowerCase())) {
      return 'План с таким названием уже существует';
    }
    if (id !== undefined) {
      return commit({ plans: state.plans.map(plan => plan.id === id ? { id, name } : plan) });
    }
    const plan = { id: `plan-${nextId++}`, name };
    return commit({ plans: [...state.plans, plan], activePlanId: plan.id });
  }

  function deletePlan(id: string) {
    if (!getPlan(id)) return missingPlan;
    if (id === mainPlanId) return 'Основной план нельзя удалить';
    if (state.operations.some(op => !op.isFact && op.planId === id)) {
      return 'В плане есть операции. Сначала удалите их из таблицы этого плана.';
    }
    return commit({
      plans: state.plans.filter(plan => plan.id !== id),
      activePlanId: state.activePlanId === id ? mainPlanId : state.activePlanId,
    });
  }

  function saveAccount(changes: Omit<Account, 'id'>, id?: string, expectedBalance?: number) {
    if (!changes.title.trim()) return 'Введите название счета';
    const current = state.accounts.find(account => account.id === id);
    if (id !== undefined && !current) return 'Счет не найден';
    if (expectedBalance !== undefined && current?.balanceKopecks !== expectedBalance) {
      return 'Остаток изменился. Откройте счет заново и проверьте сумму';
    }
    const account = { ...changes, id: id ?? `account-${nextId++}` };
    const accounts = id === undefined ? [...state.accounts, account]
      : state.accounts.map(item => item.id === id ? account : item);
    if (!safeBalances(accounts)) return overflow;
    return commit({ accounts });
  }

  function reconcileAccounts(revision: number, input: ReconciliationInput[]) {
    if (revision !== state.accountRevision) return staleBalances;
    const result = compareBalances(state.accounts, input);
    if (typeof result === 'string') return result;
    if (result.difference === null) return 'Проверьте фактические остатки';
    if (!result.count) return 'Все остатки совпадают';

    const date = localDateKey(new Date());
    const batchId = `reconciliation-${revision}`;
    const adjustments: Operation[] = [];
    const accounts = result.rows.map(({ account, delta, value }) => {
      if (!delta || value === null) return account;
      adjustments.push({
        type: 'adjustment', id: `operation-${nextId++}`, batchId,
        accountId: account.id, articleId: 'adjustments', isFact: true,
        date, comment: 'Сверка баланса', amount: formatKopecks(delta),
        beforeKopecks: account.balanceKopecks, afterKopecks: value,
      });
      return { ...account, balanceKopecks: value };
    });
    if (!safeBalances(accounts)) return overflow;
    return commit({ accounts, operations: [...state.operations, ...adjustments] });
  }

  function importOperations(revision: number, rows: Mapped[]) {
    if (revision !== state.accountRevision) return 'Счета изменились. Проверьте выписку заново';
    if (!rows.length || rows.length > maxRows) return 'Проверьте количество выбранных операций';
    const checked = checkImport(rows, state.accounts, state.articles, state.operations);
    const accounts = state.accounts.map(account => ({ ...account }));
    const byId = new Map(accounts.map(account => [account.id, account]));
    const batch: Operation[] = [];
    for (const { row, importId, blocked, possible } of checked) {
      if (blocked) return blocked;
      if (possible && !row.reviewed) return 'Проверьте возможные дубликаты';
      const account = byId.get(row.accountId);
      const amount = parseAmountToKopeyks(row.amount);
      if (!row.type || !account || !amount) return 'Проверьте данные операции';
      const op: Operation = {
        id: `operation-${nextId++}`, importId, type: row.type, isFact: true,
        accountId: account.id, articleId: row.articleId, date: row.date,
        amount: row.amount, comment: row.description,
      };
      account.balanceKopecks += creditsAccount(op) ? amount : -amount;
      if (!Number.isSafeInteger(account.balanceKopecks)) return overflow;
      batch.push(op);
    }
    if (!safeBalances(accounts)) return overflow;
    return commit({ accounts, operations: [...state.operations, ...batch] });
  }

  function saveArticle(data: ArticleData, id?: string) {
    if (!data.name.trim()) return 'Введите название статьи';

    if (id !== undefined) {
      const current = state.articles.find(item => item.id === id);
      if (!current) return 'Статья не найдена';
      if (current.type !== data.type) return 'Нельзя изменить тип статьи';
    }

    if (state.articles.some(item =>
      item.id !== id &&
      item.type === data.type &&
      item.name.toLowerCase() === data.name.toLowerCase()
    )) {
      return 'Статья этого типа с таким названием уже существует';
    }

    const article = { ...data, id: id ?? `article-${nextId++}` };

    if (article.type === 'credit' || article.type === 'deposit') {
      if (!Number.isSafeInteger(article.initialKopecks)) {
        return 'Проверьте начальную сумму';
      }

      if (article.type === 'credit' && article.date && !parseDate(article.date)) {
        return 'Проверьте дату получения';
      }

      // Для кредита ставка теперь необязательна — считаем её нулевой
      const effectiveRate = article.type === 'credit' && !article.rate ? '0' : article.rate;
      if (parseRate(effectiveRate) === null) {
        return 'Проверьте процентную ставку';
      }

      const problem = validateHistory(article, state.operations);
      if (problem) return problem;
    }

    let articles = id === undefined
      ? [...state.articles, article]
      : state.articles.map(item => item.id === id ? article : item);

    let operations = [...state.operations];

    if (article.type === 'credit' || article.type === 'deposit') {
      articles = ensureSystemArticles(article.type, articles);

      const systemArticle = findSystemArticle(article.type, articles);

      if (!systemArticle) {
        return 'Не удалось создать системную статью';
      }

      const existingInitial = operations.find(op =>
        op.isFact &&
        'systemLink' in op &&
        op.systemLink?.kind === 'initial' &&
        op.systemLink.articleId === article.id
      );

      const initialDate = article.type === 'credit' && article.date
        ? localDateKey(parseDate(article.date)!)
        : existingInitial?.date ?? localDateKey(new Date());

      const initialOperation: ActualOperation & {
        id: string;
        systemLink: { kind: 'initial'; articleId: string };
      } = {
        id: existingInitial?.id ?? `operation-${nextId++}`,
        type: article.type === 'credit' ? 'income' : 'expense',
        isFact: true,
        articleId: systemArticle.id,
        amount: formatKopecks(article.initialKopecks),
        date: initialDate,
        comment: article.type === 'credit'
          ? `Получение кредита: ${article.name}`
          : `Начальное пополнение депозита: ${article.name}`,
        systemLink: {
          kind: 'initial',
          articleId: article.id,
        },
      };

      if (existingInitial) {
        operations = operations.map(op =>
          op.id === existingInitial.id ? initialOperation : op
        );
      } else {
        operations.push(initialOperation);
      }
    }

    return commit({ articles, operations });
  }

  function deleteArticle(id: string) {
    if (!state.articles.some(item => item.id === id)) return 'Статья не найдена';
    const article = state.articles.find(item => item.id === id)!;

    if (article.type === 'credit' || article.type === 'deposit') {
      return 'Удаление кредитов и депозитов пока недоступно';
    }

    if (systemArticles.some(item =>
      item.id === id ||
      (item.type === article.type &&
        item.name.toLowerCase() === article.name.toLowerCase())
    )) {
      return 'Системную статью нельзя удалить';
    }
    if (state.operations.some(op => op.articleId === id) || state.schedules.some(op => op.articleId === id)) {
      return 'Невозможно удалить статью, поскольку с ней связаны финансовые операции.';
    }
    return commit({ articles: state.articles.filter(item => item.id !== id) });
  }

  // Снимаем старое движение и применяем новое до единственной публикации состояния.
  function changeOperation(previous: Operation | null, next: Operation | null, schedules = state.schedules) {
    if (previous?.type === 'adjustment' || next?.type === 'adjustment') return 'Корректировки доступны только через сверку';
    const operation = next ?? previous;
    if (!operation) return 'Операция не найдена';
    if (next) {
      const date = parseDate(next.date);
      if (!date || localDateKey(date) !== next.date) return 'Выберите корректную дату операции';
    }
    const before = previous ? parseAmountToKopeyks(previous.amount) : 0;
    const after = next ? parseAmountToKopeyks(next.amount) : 0;
    if (before === null || after === null || (next && after <= 0)) {
      return 'Введите сумму больше нуля с точностью до копеек';
    }
    const article = state.articles.find(item => item.id === operation.articleId);
    if (!article) return 'Статья не найдена. Выберите другую статью';
    if (operation.isFact === false) {
      if (!getPlan(operation.planId)) return missingPlan;
      if (operation.accountId !== undefined) return wrongMode;
    } else if (operation.isFact !== true || operation.planId !== undefined) return wrongMode;

    if (next) {
      const problem = scheduleSaveError(next.date, next.recurrence, next.notifications);
      if (problem) return problem;
    }
    let accounts = state.accounts;
    const invalid = checkKind(operation, article);
    if (invalid) return invalid;
    if (operation.isFact) {
      if (operation.accountId !== undefined && !accounts.some(item => item.id === operation.accountId)) return 'Счет не найден';
      if (next?.isFact && repeats(next.recurrence)) {
        if (previous && (previous.occurrenceId || state.schedules.some(item => item.originId === previous.id))) {
          return 'У этой операции уже есть расписание. Измените серию через таблицу.';
        }
        // Включение повторения на уже проведенной записи оставляет саму запись без изменений.
        const series: Schedule & { importId?: string } = {
          ...next, id: `series-${nextId++}`, amount: formatKopecks(after),
          originId: previous?.id, confirmed: previous ? [previous.date] : [],
        };
        // Идентификатор выписки принадлежит только исходной проведенной операции.
        delete series.importId;
        return commit({ schedules: [...schedules, series] });
      }
    }
    if (operation.isFact && (previous?.accountId !== undefined || next?.accountId !== undefined)) {
      const oldMovement = previous && creditsAccount(previous) ? before : -before;
      const newMovement = next && creditsAccount(next) ? after : -after;
      accounts = accounts.map(item => {
        const remove = item.id === previous?.accountId ? oldMovement : 0;
        const apply = item.id === next?.accountId ? newMovement : 0;
        if (remove === apply) return item;
        const restored = item.balanceKopecks - remove;
        return { ...item, balanceKopecks: Number.isSafeInteger(restored) ? restored + apply : NaN };
      });
      if (!safeBalances(accounts)) return overflow;
    }

    let operations = state.operations;

    if (next) {
      const saved = { ...next, amount: formatKopecks(after) };

      operations = previous
        ? operations.map(item => item.id === previous.id ? saved : item)
        : [...operations, saved];
    } else {
      operations = operations.filter(item => item.id !== operation.id);
    }

    // Синхронизация расхода по основному долгу кредита.
    const linkedExpense = operations.find(item =>
      item.isFact &&
      'systemLink' in item &&
      item.systemLink?.kind === 'credit-payment' &&
      item.systemLink.operationId === operation.id
    );

    const isCreditPayment =
      next?.isFact === true &&
      next.type === 'credit' &&
      next.action === 'pay';

    if (isCreditPayment && next) {
      const principalAmount = principal(next);

      if (principalAmount === null) {
        return 'Не удалось определить сумму основного долга';
      }

      if (principalAmount > 0) {
        const expenseArticle = state.articles.find(
          item => item.id === 'system-expense-debt'
        );

        if (!expenseArticle) {
          return 'Не найдена системная статья «Закрытие долга»';
        }

        const expenseOperation: ActualOperation & {
          id: string;
          systemLink: { kind: 'credit-payment'; operationId: string };
        } = {
          id: linkedExpense?.id ?? `operation-${nextId++}`,
          type: 'expense',
          isFact: true,
          articleId: expenseArticle.id,
          amount: formatKopecks(principalAmount),
          date: next.date,
          comment: `Погашение основного долга: ${
            state.articles.find(item => item.id === next.articleId)?.name ?? 'Кредит'
          }`,
          systemLink: {
            kind: 'credit-payment',
            operationId: operation.id,
          },
        };

        operations = linkedExpense
          ? operations.map(item =>
              item.id === linkedExpense.id ? expenseOperation : item
            )
          : [...operations, expenseOperation];
      } else if (linkedExpense) {
        operations = operations.filter(item => item.id !== linkedExpense.id);
      }
    } else if (linkedExpense) {
      operations = operations.filter(item => item.id !== linkedExpense.id);
    } 
    // Синхронизация дохода при снятии с депозита.
  const linkedWithdrawal = operations.find(item =>
    item.isFact &&
    'systemLink' in item &&
    item.systemLink?.kind === 'deposit-withdrawal' &&
    item.systemLink.operationId === operation.id
  );

  const isDepositWithdrawal =
    next?.isFact === true &&
    next.type === 'deposit' &&
    next.action === 'withdraw';

  if (isDepositWithdrawal && next) {
    const incomeArticle = state.articles.find(
      item => item.id === 'system-income-deposits'
    );

    if (!incomeArticle) {
      return 'Не найдена системная статья «Снятие с депозитов»';
    }

    const incomeOperation: ActualOperation & {
      id: string;
      systemLink: { kind: 'deposit-withdrawal'; operationId: string };
    } = {
      id: linkedWithdrawal?.id ?? `operation-${nextId++}`,
      type: 'income',
      isFact: true,
      articleId: incomeArticle.id,
      amount: formatKopecks(after),
      date: next.date,
      comment: `Снятие с депозита: ${
        state.articles.find(item => item.id === next.articleId)?.name ?? 'Депозит'
      }`,
      systemLink: {
        kind: 'deposit-withdrawal',
        operationId: operation.id,
      },
    };

    operations = linkedWithdrawal
      ? operations.map(item =>
          item.id === linkedWithdrawal.id ? incomeOperation : item
        )
      : [...operations, incomeOperation];
  } else if (linkedWithdrawal) {
    operations = operations.filter(item => item.id !== linkedWithdrawal.id);
  }
    if (operation.isFact && (previous?.action || next?.action)) {
      const affected = new Set([previous?.articleId, next?.articleId]);
      for (const item of state.articles) {
        if (!affected.has(item.id)) continue;
        const problem = validateHistory(item, operations);
        if (problem) return problem;
      }
    }
    return commit({ accounts, operations, schedules });
  }

  function addOperation(input: NewOperation) {
    return changeOperation(null, { ...input, id: `operation-${nextId++}` });
  }

  function updateOperation(id: string, changes: Pick<Operation, 'amount' | 'comment'> &
    Partial<Pick<ActualOperation, 'type' | 'articleId' | 'accountId' | 'date'>> &
    Partial<Pick<NewOperation, 'recurrence' | 'notifications' | 'action' | 'rate' | 'repaymentDate' | 'interestKopecks'>> & { planId?: string; isFact?: boolean }) {
    const previous = state.operations.find(item => item.id === id);
    if (!previous) return 'Операция не найдена';
    if (previous && 'systemLink' in previous && previous.systemLink) {
      return 'Первоначальную операцию нельзя редактировать отдельно от кредита или депозита';
    }
    if (previous.type === 'adjustment') return 'Для исправления остатка выполните новую сверку';
    if (previous.planId !== changes.planId ||
        (changes.isFact !== undefined && changes.isFact !== previous.isFact) ||
        (!previous.isFact && changes.accountId !== undefined)) return wrongMode;
    const { amount, comment } = changes;
    const type = changes.type ?? previous.type;
    const kind = operationKind(type, changes.action ?? (type === previous.type ? previous.action : undefined));
    if (!kind) return 'Проверьте действие операции';
    const fields = {
      ...kind, amount, comment,
      articleId: changes.articleId ?? previous.articleId,
      date: changes.date ?? previous.date,
      interestKopecks: kind.action === 'pay' ? changes.interestKopecks ?? previous.interestKopecks : undefined,
      rate: kind.action === 'get' ? changes.rate ?? previous.rate : undefined,
      repaymentDate: kind.action === 'get' ? ('repaymentDate' in changes ? changes.repaymentDate : previous.repaymentDate) : undefined,
    };
    const recurrence = changes.recurrence ?? previous.recurrence;
    const stopped = repeats(previous.recurrence) && !repeats(recurrence);
    const notifications = previous.isFact || stopped ? undefined : changes.notifications ?? previous.notifications;
    const base = { ...fields, recurrence, notifications, id, occurrenceId: previous.occurrenceId, importId: previous.importId };
    return changeOperation(previous, previous.isFact
      ? { ...base, isFact: true, accountId: changes.accountId ?? previous.accountId }
      : { ...base, isFact: false, planId: previous.planId });
  }

  function updateSchedule(id: string, input: ActualOperation) {
    const current = state.schedules.find(item => item.id === id);
    if (!current) return 'Расписание не найдено';
    if (!input.isFact || input.planId !== undefined) return wrongMode;
    if (!repeats(input.recurrence)) return deleteSchedule(id);
    const problem = scheduleSaveError(input.date, input.recurrence, input.notifications);
    if (problem) return problem;
    const amount = parseAmountToKopeyks(input.amount);
    if (!amount || amount < 0) return 'Введите положительную сумму';
    if (!state.accounts.some(account => account.id === input.accountId)) return 'Счет не найден';
    const article = state.articles.find(a => a.id === input.articleId);
    if (!article) return 'Проверьте статью';
    const invalid = checkKind(input, article);
    if (invalid) return invalid;
    const updated = { ...input, id, amount: formatKopecks(amount), confirmed: current.confirmed, originId: current.originId };
    return commit({ schedules: state.schedules.map(item => item.id === id ? updated : item) });
  }

  function deleteSchedule(id: string) {
    if (!state.schedules.some(item => item.id === id)) return 'Расписание не найдено';
    return commit({ schedules: state.schedules.filter(item => item.id !== id) });
  }

  function confirmOccurrence(id: string, date: string) {
    const series = state.schedules.find(item => item.id === id);
    if (!series || !occurrenceDates(series.date, series.recurrence, date, date).length) {
      return 'Событие больше не входит в расписание';
    }
    const key = occurrenceId(id, date);
    if (series.confirmed.includes(date) || state.operations.some(op => op.occurrenceId === key)) {
      return 'Событие уже проведено';
    }
    const { confirmed, originId, recurrence, notifications, ...payment } = series;
    const posted: Operation = { ...payment, date, id: `operation-${nextId++}`, occurrenceId: key };
    const schedules = state.schedules.map(item => item.id === id
      ? { ...item, confirmed: [...item.confirmed, date] } : item);
    return changeOperation(null, posted, schedules);
  }

  function deleteOperation(id: string, planId?: string) {
    const previous = state.operations.find(item => item.id === id);
    if (previous && 'systemLink' in previous && previous.systemLink) {
      return 'Первоначальную операцию нельзя удалить отдельно от кредита или депозита';
    }
    if (previous && previous.planId !== planId) return wrongMode;
    if (state.schedules.some(item => item.originId === id)) {
      return 'Сначала отключите повторение в расписании статьи.';
    }
    return changeOperation(previous ?? null, null);
  }

  return {
    getSnapshot: () => state,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    updateSchedule, deleteSchedule, confirmOccurrence,
    getPlan, selectPlan, savePlan, deletePlan, savePreferences,
    saveAccount, reconcileAccounts, importOperations, saveArticle, deleteArticle, addOperation, updateOperation, deleteOperation,
  };
}

export function resetFinance(initialArticles: Article[], storage: FinanceStorage) {
  storage.clear();
  return createFinance(initialArticles, storage);
}
