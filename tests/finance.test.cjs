// Node 24: node --test tests/finance.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');

// Metro resolves extensionless TypeScript imports. Use the same files in Node.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(/^\.\/\w+$/.test(specifier) ? specifier + '.ts' : specifier, context);
  },
});
const { createFinance, accountTotal } = require('../src/utils/finance.ts');
const { periodTotal, operationsInPeriod } = require('../src/utils/operationTotals.ts');
const { tablePeriods, tableCells, planSummary } = require('../src/utils/table.ts');
const { getTableRows } = require('../src/utils/articles.ts');
const { occurrenceDates, scheduleError } = require('../src/utils/occurrences.ts');
const { remindersFor, reconcileReminders } = require('../src/utils/reminders.ts');
hooks.deregister();

function setup() {
  const store = createFinance([]);
  store.saveAccount({ title: 'Основная карта', subtitle: '', balanceKopecks: 1000000 });
  store.saveArticle({ name: 'Зарплата', type: 'income' });
  store.saveArticle({ name: 'Продукты', type: 'expense' });
  const { accounts, articles } = store.getSnapshot();
  const income = {
    type: 'income', accountId: accounts[0].id, articleId: articles[0].id,
    isFact: true, date: '2026-12-15', amount: '5000', comment: 'Зарплата\nза декабрь',
  };
  const expense = { ...income, type: 'expense', articleId: articles[1].id, amount: '2000', comment: '' };
  return { store, income, expense };
}

test('one snapshot per change, exact balances and comments', () => {
  const { store, income, expense } = setup();
  const snapshots = [];
  store.subscribe(() => {
    const state = store.getSnapshot();
    snapshots.push([state.operations.length, accountTotal(state.accounts)]);
  });
  assert.equal(store.addOperation(income), null);
  assert.equal(store.addOperation(expense), null);
  assert.deepEqual(snapshots, [[1, 1500000], [2, 1300000]]);
  const snapshot = store.getSnapshot();
  assert.equal(snapshot.operations[0].comment, income.comment);
  assert.equal(snapshot.operations[1].comment, '');
  assert.equal(snapshot.accounts[0].balanceKopecks, 1300000);
  assert.equal(store.getSnapshot(), snapshot);
});

test('only the selected account changes, including fractional amounts', () => {
  const { store, expense } = setup();
  for (const title of ['Карта', 'Наличные']) {
    store.saveAccount({ title, subtitle: '', balanceKopecks: 200000 });
  }
  const [first, second, third] = store.getSnapshot().accounts;
  for (const amount of ['0,29', '1.01']) {
    assert.equal(store.addOperation({ ...expense, amount, accountId: second.id }), null);
  }
  const { accounts } = store.getSnapshot();
  assert.equal(accounts[0], first);
  assert.equal(accounts[1].balanceKopecks, 199870);
  assert.equal(accounts[2], third);
  assert.equal(accountTotal(accounts), 1399870);
});

test('invalid input, missing references, wrong category, plan and overflow are atomic failures', () => {
  const { store, income, expense } = setup();
  const before = store.getSnapshot();
  for (const fields of [
    { type: undefined }, { isFact: false }, { accountId: '' }, { accountId: 'missing' },
    { articleId: expense.articleId }, { articleId: '' }, { date: '' }, { date: '2026-02-29' },
    ...['', '0', '-1', '1,234', 'abc', '90071992547409.91'].map(amount => ({ amount })),
  ]) {
    assert.ok(store.addOperation({ ...income, ...fields }));
    assert.equal(store.getSnapshot(), before);
  }
  assert.equal(store.deleteArticle(income.articleId), null);
  assert.ok(store.addOperation(income));
  assert.equal(store.getSnapshot().operations.length, 0);
  assert.equal(store.getSnapshot().accounts, before.accounts);
});

test('editing and deleting reverse the original movement exactly once', () => {
  const { store, expense } = setup();
  store.addOperation(expense);
  const { id } = store.getSnapshot().operations[0];
  assert.ok(store.deleteArticle(expense.articleId));
  assert.equal(store.updateOperation(id, { amount: '1500.55', comment: 'Изменено' }), null);
  assert.equal(accountTotal(store.getSnapshot().accounts), 849945);
  assert.equal(store.deleteOperation(id), null);
  assert.ok(store.deleteOperation(id));
  assert.equal(accountTotal(store.getSnapshot().accounts), 1000000);
});

test('table groups the last day of a previous month by local week, month and quarter', () => {
  const { store, expense } = setup();
  store.addOperation({ ...expense, date: '2024-02-29', amount: '1500,55' });
  const { operations } = store.getSnapshot();
  const total = (a, b) => periodTotal(operationsInPeriod(operations, a, b));
  assert.equal(total(new Date(2024, 1, 26), new Date(2024, 2, 3)), '1500,55');
  assert.equal(total(new Date(2024, 1, 1), new Date(2024, 1, 29)), '1500,55');
  assert.equal(total(new Date(2024, 2, 1), new Date(2024, 2, 31)), '—');
  assert.equal(total(new Date(2024, 0, 1), new Date(2024, 2, 31)), '1500,55');
});

function grid(store, view = 'Месяц', anchor = new Date(2026, 10, 30), fact = true) {
  const { articles, operations } = store.getSnapshot();
  const rows = getTableRows(articles);
  const cells = tableCells(rows, tablePeriods(anchor, view), operations, store.getSnapshot().activePlanId, fact,
    store.getSnapshot().schedules);
  return (key, index = 0) => cells[index].get(rows.find(r => r.type === key)?.id ?? key);
}

test('calendar periods keep the anchor, cross years and count each date once', () => {
  const { store, expense } = setup();
  const anchor = new Date(2027, 0, 3, 18);
  for (const date of ['2026-12-27','2026-12-28','2027-01-03','2027-01-04','2027-04-01']) {
    assert.equal(store.addOperation({ ...expense, date }), null);
  }
  for (const [view, start, end, count] of [
    ['Неделя', '2026-12-28', '2027-01-03', 3],
    ['Месяц', '2027-01-01', '2027-01-31', 3],
    ['Квартал', '2027-01-01', '2027-03-31', 3],
    ['Год', '2027-01-01', '2027-12-31', 3],
  ]) {
    const periods = tablePeriods(anchor, view);
    assert.equal(periods[0].from, start);
    assert.equal(periods[0].to, end);
    const read = grid(store, view, anchor);
    const ids = periods.flatMap((_, i) => read(expense.articleId, i)?.operations.map(op => op.id) ?? []);
    assert.equal(ids.length, count);
    assert.equal(new Set(ids).size, count);
  }
  assert.equal(anchor.getDate(), 3);
  assert.equal(store.getSnapshot().operations.length, 5);
});

test('edit amount, month, account, category and direction without changing identity', () => {
  const { store, expense, income } = setup();
  store.saveAccount({ title: 'Второй', subtitle: '', balanceKopecks: 400000 });
  const second = store.getSnapshot().accounts[1].id;
  const balances = () => store.getSnapshot().accounts.map(a => a.balanceKopecks);
  store.addOperation({ ...expense, amount: '1000', date: '2026-11-30' });
  const id = store.getSnapshot().operations[0].id;
  const edit = changes => assert.equal(store.updateOperation(id, {
    amount: '1500', comment: 'Тест', ...changes,
  }), null);
  edit({});
  assert.deepEqual(balances(), [850000, 400000]);
  assert.equal(grid(store)(expense.articleId).value, '1500,00');
  edit({ date: '2026-12-01' });
  assert.deepEqual(balances(), [850000, 400000]);
  assert.equal(grid(store)(expense.articleId), undefined);
  assert.equal(grid(store)(expense.articleId, 1).value, '1500,00');
  edit({ accountId: second });
  edit({ accountId: second });
  assert.deepEqual(balances(), [1000000, 250000]);
  assert.equal(grid(store)('balance', 1).value, '-1500,00');
  edit({ type: 'income', articleId: income.articleId });
  assert.deepEqual(balances(), [1000000, 550000]);
  assert.equal(grid(store)('header_expense', 1), undefined);
  assert.equal(grid(store)('header', 1).operations[0].id, id);
  assert.equal(store.getSnapshot().operations.length, 1);
  const before = store.getSnapshot();
  for (const patch of [{ accountId: 'missing' }, { date: '2026-02-29' }, { type: 'expense' }]) {
    assert.ok(store.updateOperation(id, { amount: '99', comment: '', ...patch }));
    assert.equal(store.getSnapshot(), before);
  }
  store.deleteOperation(id);
  assert.ok(store.deleteOperation(id));
  assert.deepEqual(balances(), [1000000, 400000]);
  assert.equal(grid(store)('balance', 1), undefined);
});

test('totals combine three accounts and exclude other plans, credit and deposits', () => {
  const { store, expense, income } = setup();
  for (const title of ['Наличные','Карта']) store.saveAccount({ title, subtitle: '', balanceKopecks: 300000 });
  store.getSnapshot().accounts.forEach(({ id }, index) => {
    store.addOperation({ ...expense, accountId: id, amount: ['1000','500','2000'][index] });
  });
  store.addOperation(income);
  store.savePlan('Другой');
  assert.equal(store.addOperation(planned(income, store.getSnapshot().activePlanId)), null);
  store.selectPlan('main');
  for (const [type, action] of [['credit','get'],['deposit','deposit']]) {
    store.saveArticle({ type, name: type, initialKopecks: 100, rate: '1' });
    const articleId = store.getSnapshot().articles.at(-1).id;
    store.addOperation({ articleId, action, isFact: true, date: income.date, amount: '50', comment: '' });
  }
  store.saveArticle({ type: 'expense', name: 'Покупки' }, expense.articleId);
  const read = grid(store);
  assert.equal(read(expense.articleId, 1).value, '3500,00');
  assert.equal(read('header_expense', 1).operations.length, 3);
  assert.equal(read('header', 1).value, '5000,00');
  assert.equal(read('balance', 1).value, '1500,00');
  assert.equal(read('credits', 1).value, '50,00');
  assert.equal(read('deposits', 1).value, '50,00');
  assert.equal(grid(store, 'Месяц', new Date(2026,11,1), false)('balance'), undefined);
});

function planned({ type, articleId, amount, date, comment }, planId) {
  return { type, articleId, amount, date, comment, isFact: false, planId };
}

function forecast(store, view = 'Месяц', date = new Date(2026, 11, 15)) {
  const { articles, activePlanId, operations } = store.getSnapshot();
  const rows = getTableRows(articles);
  return planSummary(rows, tableCells(rows, tablePeriods(date, view), operations, activePlanId, false)[0]);
}

test('create, select, rename and delete empty plans safely', () => {
  const { store } = setup();
  const original = store.getSnapshot();
  const main = original.activePlanId;
  assert.ok(store.savePlan('    '));
  assert.ok(store.selectPlan('unknown'));
  assert.ok(store.deletePlan(main));
  assert.equal(store.getSnapshot(), original);
  assert.equal(store.savePlan('  Отпуск '), null);
  const id = store.getSnapshot().activePlanId;
  assert.notEqual(id, main);
  assert.equal(store.getPlan(id).name, 'Отпуск');
  assert.ok(store.savePlan('отпуск'));
  assert.equal(store.getSnapshot().plans.length, 2);
  assert.equal(store.savePlan('Поездка', id), null);
  assert.equal(store.getPlan(id).name, 'Поездка');
  assert.equal(store.deletePlan(id), null);
  assert.equal(store.getSnapshot().activePlanId, main);
  assert.ok(store.savePlan('Повтор', id));
  assert.ok(store.deletePlan(id));
  assert.equal(store.getSnapshot().accounts, original.accounts);
  assert.equal(store.getSnapshot().operations, original.operations);
});

test('forecasts use only the selected plan, facts stay global and balances stay untouched', () => {
  const { store, income, expense } = setup();
  store.addOperation(income);
  const { accounts, operations, activePlanId: main } = store.getSnapshot();
  store.addOperation({ ...planned(expense, main), amount: '20000' });
  store.savePlan('Отпуск');
  const id = store.getSnapshot().activePlanId;
  assert.equal(forecast(store).expense, '0,00');
  assert.equal(store.addOperation({ ...planned(income, id), amount: '30000' }), null);
  assert.equal(store.addOperation({ ...planned(expense, id), amount: '10000' }), null);
  for (const view of ['Неделя', 'Месяц', 'Квартал']) {
    assert.deepEqual(forecast(store, view), { income: '30000,00', expense: '10000,00', difference: '20000,00' });
  }
  assert.equal(store.savePlan('Экономный', id), null);
  assert.ok(store.deletePlan(id));
  const op = store.getSnapshot().operations.at(-1);
  assert.equal(store.updateOperation(op.id, { planId: id, amount: '12000', comment: 'Новый' }), null);
  assert.equal(forecast(store).expense, '12000,00');
  assert.equal(grid(store)('balance', 1).value, '5000,00');
  store.selectPlan(main);
  assert.equal(forecast(store).expense, '20000,00');
  assert.equal(grid(store)('balance', 1).value, '5000,00');
  store.selectPlan(id);
  assert.equal(forecast(store).difference, '18000,00');
  assert.equal(store.deleteOperation(op.id, id), null);
  assert.ok(store.deleteOperation(op.id, id));
  assert.equal(forecast(store).difference, '30000,00');
  assert.equal(store.getSnapshot().accounts, accounts);
  assert.deepEqual(store.getSnapshot().operations.filter(op => op.isFact), operations);
});

test('plan edits move between dates and categories without an account or a new ID', () => {
  const store = createFinance([]);
  store.saveArticle({ type: 'expense', name: 'Проезд' });
  store.saveArticle({ type: 'expense', name: 'Еда' });
  const { accounts, articles, activePlanId: planId } = store.getSnapshot();
  const input = { isFact: false, planId, articleId: articles[0].id, type: 'expense',
    date: '2026-12-15', amount: '5000', comment: '' };
  assert.equal(store.addOperation(input), null);
  const { id } = store.getSnapshot().operations[0];
  assert.equal(store.updateOperation(id, { planId, amount: '8000', comment: 'Обед' }), null);
  assert.equal(forecast(store).difference, '-8000,00');
  assert.equal(store.updateOperation(id, { planId, amount: '8000', comment: 'Обед',
    date: '2027-01-01', articleId: articles[1].id }), null);
  assert.equal(forecast(store).difference, '0,00');
  assert.equal(forecast(store, 'Квартал', new Date(2027, 0, 1)).expense, '8000,00');
  assert.equal(store.getSnapshot().operations[0].id, id);
  assert.equal(store.getSnapshot().operations[0].articleId, articles[1].id);
  assert.equal(store.getSnapshot().accounts, accounts);
  assert.equal(store.deleteOperation(id, planId), null);
  assert.equal(store.getSnapshot().operations.length, 0);
});

test('invalid plans and cross-mode writes fail without publishing a change', () => {
  const { store, income } = setup();
  const planId = store.getSnapshot().activePlanId;
  const input = planned(income, planId);
  store.addOperation(income);
  store.addOperation(input);
  const snapshot = store.getSnapshot();
  const [fact, plan] = snapshot.operations;
  for (const patch of [{ planId: 'missing' }, { planId: '' }, { accountId: income.accountId },
    { isFact: true }, { articleId: 'missing' }, { amount: '0' }, { date: '' }]) {
    assert.ok(store.addOperation({ ...input, ...patch }));
  }
  assert.ok(store.updateOperation(fact.id, input));
  assert.ok(store.updateOperation(plan.id, income));
  assert.ok(store.updateOperation(plan.id, { ...input, planId: 'other' }));
  assert.ok(store.deleteOperation(fact.id, planId));
  assert.ok(store.deleteOperation(plan.id));
  assert.ok(store.deleteOperation(plan.id, 'other'));
  assert.equal(store.getSnapshot(), snapshot);
});

const once = { frequency: 'none', custom: false, interval: 1 };
const monthly = { ...once, frequency: 'monthly' };
const weekly = { ...once, frequency: 'weekly' };
const custom = { custom: true, interval: 2, startDate: '2026-12-01', end: { kind: 'never' } };
const notification = { enabled: true, message: 'Аренда', startDate: null, endDate: null,
  time: { hours: 9, minutes: 15 } };

test('daily interval and count are anchored at the start, even in a later window', () => {
  const rule = { ...custom, frequency: 'daily', interval: 5, end: { kind: 'count', occurrenceCount: 4 } };
  assert.deepEqual(occurrenceDates(custom.startDate, rule, '2026-12-07', '2027-01-01'),
    ['2026-12-11', '2026-12-16']);
  assert.deepEqual(occurrenceDates('2026-12-31', { ...once, frequency: 'daily' }, '2026-12-01','2027-01-02'),
    ['2026-12-31','2027-01-01','2027-01-02']);
});

test('ISO weeks, multiple weekdays, duplicate removal and inclusive end date', () => {
  const rule = { ...custom, frequency: 'weekly', weekdays: [5,1,3,3], end: { kind: 'date', endDate: '2026-12-16' } };
  assert.deepEqual(occurrenceDates(custom.startDate, rule, '2026-11-30', '2027-01-31'),
    ['2026-12-02','2026-12-04','2026-12-14','2026-12-16']);
  assert.deepEqual(occurrenceDates('2026-12-28', weekly, '2026-12-28','2027-01-05'), ['2026-12-28','2027-01-04']);
});

test('missing days are skipped without shifting later months or leap years', () => {
  assert.deepEqual(occurrenceDates('2024-01-31', monthly, '2024-01-01', '2024-05-31'),
    ['2024-01-31','2024-03-31','2024-05-31']);
  assert.deepEqual(occurrenceDates('2024-02-29', { ...once, frequency: 'yearly' }, '2024-01-01', '2028-12-31'),
    ['2024-02-29','2028-02-29']);
  const rule = { ...custom, frequency: 'monthly', monthDays: [5,20,20,29,30,31] };
  assert.deepEqual(occurrenceDates(custom.startDate, rule, '2027-01-01','2027-03-31'), ['2027-02-05','2027-02-20']);
  assert.deepEqual(occurrenceDates(custom.startDate, { ...custom, frequency: 'yearly' }, '2027-01-01','2030-12-01'),
    ['2028-12-01','2030-12-01']);
});

test('invalid schedule or time cannot publish a financial change', () => {
  const { store, expense } = setup();
  const before = store.getSnapshot();
  for (const recurrence of [
    { ...custom, frequency: 'weekly', weekdays: [] },
    { ...custom, frequency: 'monthly', monthDays: [32] },
    { ...custom, frequency: 'daily', interval: 0 },
    { ...custom, frequency: 'daily', end: { kind: 'count', occurrenceCount: 0 } },
    { ...custom, frequency: 'daily', end: { kind: 'date', endDate: '2026-11-30' } },
  ]) assert.ok(store.addOperation({ ...expense, date: custom.startDate, recurrence }));
  assert.ok(scheduleError(expense.date, once, { ...notification, time: { hours: 24, minutes: 0 } }));
  assert.equal(store.getSnapshot(), before);
});

test('planned salary is projected once per month and stops without touching accounts', () => {
  const { store, income } = setup();
  const { accounts, activePlanId: planId } = store.getSnapshot();
  const salary = { ...planned(income, planId), amount: '50000', recurrence: monthly, notifications: notification };
  assert.equal(store.addOperation(salary), null);
  const read = grid(store, 'Месяц', new Date(2026,11,1), false);
  for (let i = 0; i < 12; i++) assert.equal(read(income.articleId, i).value, '50000,00');
  const op = read(income.articleId).operations[0];
  assert.equal(op.occurrenceId, op.id + '@2026-12-15');
  assert.equal(forecast(store, 'Квартал', new Date(2027,0,1)).income, '150000,00');
  store.savePlan('Другой');
  assert.equal(forecast(store).income, '0,00');
  store.selectPlan(planId);
  assert.equal(store.updateOperation(op.id, { ...salary, recurrence: once }), null);
  assert.equal(forecast(store).income, '50000,00');
  assert.equal(forecast(store, 'Месяц', new Date(2027,0,1)).income, '0,00');
  assert.equal(store.getSnapshot().operations[0].notifications, undefined);
  assert.equal(store.getSnapshot().accounts, accounts);
});

test('expected payments require confirmation, retain history across edits and cannot post twice', () => {
  const { store, expense } = setup();
  const draft = { ...expense, recurrence: monthly, notifications: notification };
  assert.equal(store.addOperation(draft), null);
  const series = store.getSnapshot().schedules[0];
  assert.equal(store.getSnapshot().operations.length, 0);
  assert.equal(grid(store)(expense.articleId, 1).value, '—');
  assert.equal(grid(store)(expense.articleId, 1).expected.length, 1);
  assert.equal(accountTotal(store.getSnapshot().accounts), 1000000);
  assert.ok(store.confirmOccurrence(series.id, '2026-12-16'));
  assert.equal(store.confirmOccurrence(series.id, expense.date), null);
  assert.ok(store.confirmOccurrence(series.id, expense.date));
  assert.equal(accountTotal(store.getSnapshot().accounts), 800000);
  const posted = store.getSnapshot().operations[0];
  assert.equal(grid(store)(expense.articleId, 1).expected.length, 0);
  assert.equal(store.updateSchedule(series.id, { ...draft, recurrence: weekly, amount: '500' }), null);
  assert.equal(grid(store)(expense.articleId, 1).expected.length, 2);
  assert.equal(grid(store)(expense.articleId, 1).value, '2000,00');
  assert.ok(store.confirmOccurrence(series.id, expense.date));
  assert.equal(store.updateSchedule(series.id, { ...draft, recurrence: once }), null);
  assert.equal(store.getSnapshot().schedules.length, 0);
  assert.equal(store.getSnapshot().operations[0], posted);
  assert.ok(store.confirmOccurrence(series.id, '2026-12-22'));
  assert.equal(accountTotal(store.getSnapshot().accounts), 800000);
});

test('turning a posted operation into a schedule preserves its payment', () => {
  const { store, income } = setup();
  store.addOperation(income);
  const { operations, accounts } = store.getSnapshot();
  assert.equal(store.updateOperation(operations[0].id, { ...income, recurrence: monthly }), null);
  assert.equal(store.getSnapshot().accounts, accounts);
  assert.equal(grid(store)(income.articleId, 1).expected.length, 0);
  assert.equal(grid(store)(income.articleId, 2).expected.length, 1);
  assert.ok(store.deleteOperation(operations[0].id));
  assert.equal(store.deleteSchedule(store.getSnapshot().schedules[0].id), null);
  assert.equal(store.deleteOperation(operations[0].id), null);
  assert.equal(store.getSnapshot().schedules.length, 0);
});

test('one-off and recurring local reminders respect time, bounds, confirmations and queue size', () => {
  const { store, expense } = setup();
  const now = new Date(2026,11,1);
  store.addOperation({ ...expense, notifications: notification });
  const result = () => remindersFor([...store.getSnapshot().operations, ...store.getSnapshot().schedules], now).desired;
  assert.equal(result()[0].at, new Date(2026,11,15,9,15).getTime());
  const id = store.getSnapshot().operations[0].id;
  store.updateOperation(id, { ...expense, notifications: { ...notification, enabled: false } });
  assert.equal(result().length, 0);
  store.addOperation({ ...expense, recurrence: monthly, notifications: { ...notification,
    startDate: '2027-01-01', endDate: '2027-02-15' } });
  assert.equal(result().length, 2);
  const series = store.getSnapshot().schedules[0];
  store.confirmOccurrence(series.id, '2027-01-15');
  assert.equal(result().length, 1);
  store.updateSchedule(series.id, { ...expense, recurrence: { ...once, frequency: 'daily' }, notifications: notification });
  assert.equal(result().length, 48);
  store.deleteSchedule(series.id);
  assert.equal(result().length, 0);
});

test('reconciliation is idempotent and reports permission, scheduling and cancellation failures', async () => {
  const items = new Map([['unrelated', { id: 'unrelated' }]]);
  const desired = [{ id: 'moneymap:op@2026-12-01', at: 100, message: 'Оплата', sourceId: 'op' }];
  let calls = 0;
  const driver = { list: async () => [...items.values()], allowed: async () => true,
    schedule: async item => { calls++; items.set(item.id, item); return item.id; },
    cancel: async id => { items.delete(id); } };
  assert.deepEqual(await reconcileReminders(driver, desired), []);
  await reconcileReminders(driver, desired);
  assert.equal(calls, 1);
  await reconcileReminders(driver, [{ ...desired[0], at: 200 }]);
  assert.equal(calls, 2);
  const fail = async () => { throw Error('OS error'); };
  assert.equal((await reconcileReminders({ ...driver, cancel: fail }, desired)).length, 1);
  assert.equal(calls, 2);
  assert.equal((await reconcileReminders({ ...driver, allowed: async () => false }, desired)).length, 1);
  assert.equal(items.size, 1);
  assert.equal((await reconcileReminders({ ...driver, schedule: fail }, desired)).length, 1);
  await reconcileReminders(driver, desired);
  await reconcileReminders(driver, []);
  assert.deepEqual([...items.keys()], ['unrelated']);
});
