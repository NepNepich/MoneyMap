import type { Account } from '../context/AccountsContext';
import type { Article, ArticleData } from './articles';
import type { NotificationSettings, RecurrenceRule } from './schedule';
import { localDateKey, parseDate } from './schedule';
import { formatKopecks, parseAmountToKopeyks } from './money';

export type ActualType = 'income' | 'expense';

interface OperationFields {
  articleId: string;
  amount: string;
  date: string;
  comment: string;

}

export interface FinancialPlan {
  id: string;
  name: string;
}

export const mainPlanId = 'main';

export type PlannedOperation = OperationFields & {
  isFact: false;
  planId: string;
  type: ActualType;
  accountId?: never;
  action?: never;
  recurrence?: RecurrenceRule;
  notifications?: NotificationSettings;
};

export type ActualOperation = OperationFields & {
  isFact: true;
  planId?: never;
  type: ActualType;
  accountId: string;
  action?: never;
};

type SpecialOperation = OperationFields & (
  | { isFact: true; planId?: never }
  | { isFact: false; planId: string }
) & {
  type?: never;
  accountId?: never;
  action: 'get' | 'pay' | 'deposit' | 'withdraw';
  rate?: string;
  repaymentDate?: string;
  regularity?: string;
  recurrence?: RecurrenceRule;
  notifications?: NotificationSettings;
};

export type NewOperation = ActualOperation | PlannedOperation | SpecialOperation;
export type Operation = NewOperation & { id: string };

interface Snapshot {
  plans: FinancialPlan[];
  activePlanId: string;
  accounts: Account[];
  operations: Operation[];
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

// Один снимок на экземпляр провайдера. Проверяем всю запись до публикации изменений.
export function createFinance(initialArticles: Article[]) {
  let state: Snapshot = {
    accounts: [], operations: [], articles: initialArticles,
    plans: [{ id: mainPlanId, name: 'Основной план' }], activePlanId: mainPlanId,
  };
  const listeners = new Set<() => void>();
  let nextId = 1;

  function commit(changes: Partial<Snapshot>) {
    state = { ...state, ...changes };
    listeners.forEach(notify => notify());
    return null;
  }

  const getPlan = (id: string) => state.plans.find(plan => plan.id === id);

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

  function saveAccount(changes: Omit<Account, 'id'>, id?: string) {
    if (!changes.title.trim()) return 'Введите название счета';
    if (id !== undefined && !state.accounts.some(account => account.id === id)) return 'Счет не найден';
    const account = { ...changes, id: id ?? `account-${nextId++}` };
    const accounts = id === undefined ? [...state.accounts, account]
      : state.accounts.map(item => item.id === id ? account : item);
    if (!safeBalances(accounts)) return overflow;
    return commit({ accounts });
  }

  function saveArticle(data: ArticleData, id?: string) {
    if (id !== undefined) {
      const current = state.articles.find(item => item.id === id);
      if (!current) return 'Статья не найдена';
      if (current.type !== data.type) return 'Нельзя изменить тип статьи';
    }
    if (state.articles.some(item => item.id !== id && item.type === data.type &&
      item.name.toLowerCase() === data.name.toLowerCase())) {
      return 'Статья этого типа с таким названием уже существует';
    }
    const article = { ...data, id: id ?? `article-${nextId++}` };
    return commit({ articles: id === undefined ? [...state.articles, article]
      : state.articles.map(item => item.id === id ? article : item) });
  }

  function deleteArticle(id: string) {
    if (!state.articles.some(item => item.id === id)) return 'Статья не найдена';
    if (state.operations.some(op => op.articleId === id)) {
      return 'Невозможно удалить статью, поскольку с ней связаны финансовые операции.';
    }
    return commit({ articles: state.articles.filter(item => item.id !== id) });
  }

  // Снимаем старое движение и применяем новое до единственной публикации состояния.
  function changeOperation(previous: Operation | null, next: Operation | null) {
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

    let accounts = state.accounts;
    if (article.type === 'income' || article.type === 'expense') {
      if (operation.type !== article.type || operation.action !== undefined) {
        return 'Тип операции не соответствует категории';
      }
      if (operation.isFact) {
        const account = accounts.find(item => item.id === operation.accountId);
        if (!account) return 'Счет не найден. Выберите другой счет';
        const oldMovement = previous?.type === 'expense' ? -before : before;
        const newMovement = next?.type === 'expense' ? -after : after;
        accounts = accounts.map(item => {
          const remove = item.id === previous?.accountId ? oldMovement : 0;
          const apply = item.id === next?.accountId ? newMovement : 0;
          if (remove === apply) return item;
          const restored = item.balanceKopecks - remove;
          return { ...item, balanceKopecks: Number.isSafeInteger(restored) ? restored + apply : NaN };
        });
        if (!safeBalances(accounts)) return overflow;
      }
    } else {
      const validAction = article.type === 'credit'
        ? operation.action === 'get' || operation.action === 'pay'
        : operation.action === 'deposit' || operation.action === 'withdraw';
      if (!validAction || operation.accountId !== undefined) return 'Тип операции не соответствует статье';
    }

    let operations = state.operations;
    if (next) {
      const saved = { ...next, amount: formatKopecks(after) };
      operations = previous ? operations.map(item => item.id === previous.id ? saved : item)
        : [...operations, saved];
    } else {
      operations = operations.filter(item => item.id !== operation.id);
    }
    return commit({ accounts, operations });
  }

  function addOperation(input: NewOperation) {
    return changeOperation(null, { ...input, id: `operation-${nextId++}` });
  }

  function updateOperation(id: string, changes: Pick<Operation, 'amount' | 'comment'> &
    Partial<Pick<ActualOperation, 'type' | 'articleId' | 'accountId' | 'date'>> &
    Partial<Pick<PlannedOperation, 'recurrence' | 'notifications'>> & { planId?: string; isFact?: boolean }) {
    const previous = state.operations.find(item => item.id === id);
    if (!previous) return 'Операция не найдена';
    if (previous.planId !== changes.planId ||
        (changes.isFact !== undefined && changes.isFact !== previous.isFact) ||
        (!previous.isFact && changes.accountId !== undefined)) return wrongMode;
    const { amount, comment } = changes;
    if (previous.type === undefined) {
      return changeOperation(previous, { ...previous, amount, comment });
    }
    const fields = {
      amount, comment, type: changes.type ?? previous.type,
      articleId: changes.articleId ?? previous.articleId,
      date: changes.date ?? previous.date,
    };
    return changeOperation(previous, previous.isFact
      ? { ...previous, ...fields, accountId: changes.accountId ?? previous.accountId }
      : { ...previous, ...fields, recurrence: changes.recurrence ?? previous.recurrence,
          notifications: changes.notifications ?? previous.notifications });

  }

  function deleteOperation(id: string, planId?: string) {
    const previous = state.operations.find(item => item.id === id);
    if (previous && previous.planId !== planId) return wrongMode;
    return changeOperation(previous ?? null, null);
  }

  return {
    getSnapshot: () => state,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    getPlan, selectPlan, savePlan, deletePlan,
    saveAccount, saveArticle, deleteArticle, addOperation, updateOperation, deleteOperation,
  };
}
