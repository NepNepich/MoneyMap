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
  const cells = tableCells(rows, tablePeriods(anchor, view), operations, store.getSnapshot().activePlanId, fact);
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
