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
const { createFinance, resetFinance, accountTotal } = require('../src/utils/finance.ts');
const { parseDate } = require('../src/utils/schedule.ts');
const { parseStatement, checkImport } = require('../src/utils/statement.ts');
const { exportData } = require('../src/utils/dataExport.ts');
const { reconciliationRows, compareBalances, staleBalances } = require('../src/utils/reconciliation.ts');
const { periodTotal, operationsInPeriod, articleBalance, currentBalances } = require('../src/utils/operationTotals.ts');
const { tablePeriods, tableCells, planSummary } = require('../src/utils/table.ts');
const { getTableRows } = require('../src/utils/articles.ts');
const { occurrenceDates, scheduleError } = require('../src/utils/occurrences.ts');
const { remindersFor, reconcileReminders } = require('../src/utils/reminders.ts');
hooks.deregister();

function disk() {
  let raw = null;
  return {
    read: () => raw,
    clear: () => { raw = null; },
    write: data => { raw = data; },
    change(fn) {
      const saved = JSON.parse(raw);
      fn(saved.state);
      raw = JSON.stringify(saved);
    },
  };
}

test('manual expense survives restart and can be edited without any accounts', () => {
  const storage = disk();
  const articles = [{ id: '6', name: 'Еда', type: 'expense' }];
  const store = createFinance(articles, storage);
  assert.equal(store.addOperation({ type: 'expense', articleId: '6', isFact: true,
    amount: '100', date: '2026-12-24', comment: '' }), null);
  const restored = createFinance(articles, storage);
  const [op] = restored.getSnapshot().operations;
  assert.equal(op.accountId, undefined);
  assert.equal(restored.updateOperation(op.id, { ...op, amount: '150' }), null);
  assert.equal(restored.deleteOperation(op.id), null);
  assert.deepEqual(restored.getSnapshot().accounts, []);
});

test('reset clears persisted data, restores defaults and allows new entries', () => {
  const storage = disk();
  const { store, income } = setup(storage);
  store.addOperation(income);
  store.savePreferences({ startDate: '2027-01-01' });
  const fresh = resetFinance([], storage);
  assert.equal(storage.read(), null);
  assert.deepEqual(fresh.getSnapshot(), createFinance([], storage).getSnapshot());
  assert.equal(fresh.saveArticle({ name: 'Еда', type: 'expense' }), null);
  assert.deepEqual(createFinance([], storage).getSnapshot().articles, fresh.getSnapshot().articles);
});

test('failed reset preserves the current session', () => {
  const storage = disk();
  const { store } = setup(storage);
  const before = store.getSnapshot();
  storage.clear = () => { throw new Error('denied'); };
  assert.throws(() => resetFinance([], storage), /denied/);
  assert.equal(store.getSnapshot(), before);
  assert.deepEqual(createFinance([], storage).getSnapshot(), before);
});

test('preferences change grouping only, survive restart and never alter postings', () => {
  const storage = disk();
  const { store, income } = setup(storage);
  assert.equal(store.addOperation(income), null);
  const { accounts, operations, accountRevision } = store.getSnapshot();
  assert.equal(store.savePreferences({ startDate: '2027-01-01' }), null);
  for (const [viewType, first] of [['Неделя','2026-12-28'], ['Месяц','2027-01-01'],
    ['Квартал','2027-01-01'], ['Год','2027-01-01']]) {
    assert.equal(store.savePreferences({ viewType }), null);
    const prefs = createFinance([], storage).getSnapshot().preferences;
    assert.deepEqual(prefs, { startDate:'2027-01-01', viewType });
    assert.equal(tablePeriods(parseDate(prefs.startDate), prefs.viewType)[0].from, first);
    assert.equal(store.getSnapshot().operations, operations);
    assert.equal(store.getSnapshot().accounts, accounts);
    assert.equal(store.getSnapshot().accountRevision, accountRevision);
  }
  const before = store.getSnapshot();
  assert.ok(store.savePreferences({ viewType:'Час' }));
  assert.ok(store.savePreferences({ startDate:'2026-02-29' }));
  storage.write = () => { throw Error('full'); };
  assert.ok(store.savePreferences({ startDate:'2020-12-12' }));
  assert.equal(store.getSnapshot(), before);
});

test('missing active plan and invalid preferences recover without overwriting legacy data', () => {
  const storage = disk();
  const { store, income } = setup(storage);
  store.addOperation(income);
  store.savePlan('Другой план');
  const id = store.getSnapshot().activePlanId;
  const reopened = createFinance([],storage);
  assert.equal(reopened.getSnapshot().activePlanId, id);
  assert.equal(reopened.deletePlan(id), null);
  assert.equal(createFinance([],storage).getSnapshot().activePlanId, 'main');
  storage.change(s => { s.activePlanId = 'missing'; s.preferences = { viewType:'x', startDate:'bad' }; });
  const original = storage.read();
  const state = createFinance([],storage).getSnapshot();
  assert.equal(storage.read(), original);
  assert.deepEqual(state.preferences,{ viewType:'Месяц' });
  assert.equal(state.activePlanId,'main');
  assert.equal(accountTotal(state.accounts),1500000);
  storage.change(s => { s.plans = []; delete s.preferences; });
  assert.equal(createFinance([],storage).getSnapshot().plans[0].id,'main');
  storage.change(s => { s.accounts = []; });
  assert.throws(() => createFinance([],storage));
});

test('large table groups 5000 transactions across 100 accounts and 250 articles without loss', () => {
  const store = createFinance(Array.from({ length:250 }, (_,i) => ({
    id:'test'+i, name:'Длинное название статьи '.repeat(5) + i, type:'income',
  })));
  for(let i=0;i<100;i++) {
    assert.equal(store.saveAccount({ title:'Карта ' + i, subtitle:'', balanceKopecks:0 }),null);
  }
  const { accounts, articles, accountRevision } = store.getSnapshot();
  const [sampleRow] = statement(csvHeader + '\n2026-12-15;Доход;0,01;RUB;Строка;1;Карта;Источник');
  const items = Array.from({length:5000}, (_,i) => ({
    ...sampleRow, sourceId:String(i), description:'Строка ' + i, accountId:accounts[i%100].id, articleId:articles[i%250].id,
  }));
  assert.equal(store.importOperations(accountRevision,items),null);
  for(const view of ['Неделя','Месяц','Квартал','Год']) {
    const read = grid(store,view,new Date(2026,11,15));
    assert.equal(read('header').value,'50,00');
    assert.equal(read('balance').operations.length,5000);
    assert.equal(read('test249').value,'0,20');
  }
  assert.ok(store.getSnapshot().accounts.every(a=>a.balanceKopecks === 50));
});

test('a stale account form cannot overwrite a more recent payment', () => {
  const { store, expense } = setup();
  const original = store.getSnapshot().accounts[0];
  store.addOperation(expense);
  const before = store.getSnapshot();
  assert.ok(store.saveAccount(original, original.id, original.balanceKopecks));
  assert.equal(store.getSnapshot(), before);
  assert.equal(accountTotal(before.accounts),800000);
});

test('invalid recurrence and malformed notification are never posted', () => {
  const { store, income } = setup();
  const before = store.getSnapshot();
  for (const recurrence of [{ ...once, frequency:'unknown' }, { ...custom, frequency:'daily', end:null },
    { ...custom, frequency:'none' }, { ...custom, frequency:'monthly', monthDays:[2], end:{kind:'invalid'} }]) {
    assert.ok(store.addOperation({...income, recurrence}));
  }
  assert.ok(store.addOperation({...income,notifications:{...notification,message:null}}));
  assert.equal(store.getSnapshot(),before);
});

test('demo journey: accounts, posted edits, plans, series, loan, savings, reconciliation, import, export and restart', () => {
  const storage = disk();
  const {store,income,expense} = setup(storage);
  const state = store.getSnapshot;
  const cash = () => accountTotal(state().accounts);
  assert.equal(store.addOperation(income),null);
  assert.equal(store.addOperation(expense),null);
  const second = state().operations[1];
  assert.equal(store.updateOperation(second.id,{amount:'750.15',comment:'Правка'}),null);
  assert.equal(cash(),1424985);
  assert.equal(grid(store)('balance',1).value,'4249,85');
  assert.equal(store.deleteOperation(second.id),null);
  assert.equal(store.savePlan('Цель'),null);
  const planId = state().activePlanId;
  for (const op of [income,expense]) assert.equal(store.addOperation(planned(op,planId)),null);
  assert.equal(forecast(store).difference,'3000,00');
  assert.equal(store.selectPlan('main'),null);
  assert.equal(forecast(store).difference,'0,00');
  assert.equal(store.selectPlan(planId),null);
  assert.equal(store.addOperation({...expense,recurrence:monthly,notifications:notification}),null);
  const series = state().schedules[0];
  assert.equal(store.updateSchedule(series.id,{...expense,recurrence:weekly,notifications:notification}),null);
  assert.equal(grid(store)(expense.articleId,1).expected.length,3);
  assert.equal(cash(),1500000);
  for (const [type,actions] of [['credit',[['get','50000'],['pay','20000']]],['deposit',[['deposit','10000'],['withdraw','5000']]]]) {
    assert.equal(store.saveArticle({type, name:type, rate:'10', initialKopecks:0}),null);
    for (const [action, amount] of actions) {
      assert.equal(store.addOperation({...income,type,articleId:state().articles.at(-1).id,action,amount}),null);
    }
  }
  assert.equal(cash(),4000000);
  const rev = state().accountRevision;
  const input = reconciliationRows(state().accounts,new Map([[income.accountId,'39500']]));
  assert.equal(store.reconcileAccounts(rev,input),null);
  assert.ok(store.reconcileAccounts(rev,input));
  const batch = sample(store);
  assert.equal(store.importOperations(state().accountRevision,batch),null);
  assert.equal(cash(),3958990);
  assert.equal(store.savePreferences({startDate:'2026-12-15',viewType:'Неделя'}),null);
  const raw = storage.read();
  const restored = createFinance([],storage);
  const next = restored.getSnapshot();
  assert.equal(storage.read(), raw);
  assert.deepEqual(next,JSON.parse(JSON.stringify(state())));
  assert.ok(restored.importOperations(next.accountRevision,batch));
  assert.equal(articleBalance('credit',next.articles,next.operations,planId,true),3000000);
  assert.equal(articleBalance('deposit',next.articles,next.operations,planId,true),500000);
  assert.equal(next.schedules.length,1);
  assert.deepEqual(next.schedules[0].notifications,notification);
  assert.equal(forecast(restored).difference,'3000,00');
  for(const kind of ['facts','plan','table']) for(const format of ['CSV','XLSX']) {
    assert.ok(exportData(next,2026,kind,format,planId).bytes.length);
  }
  assert.equal(storage.read(),raw);
});

const csvHeader = 'Дата;Тип;Сумма;Валюта;Описание;ID;Счет;Источник';
const statement = (text, name = 'выписка.csv') => parseStatement('csv', name, new TextEncoder().encode(text));
function sample(store) {
  const { accounts, articles } = store.getSnapshot();
  return statement([csvHeader, '15.12.2026;Доход;100,05;RUB;Зарплата;abc;А;Банк',
    '2026-12-16;Расход;-10.15;RUB;"Кафе; ""Волна""\nчай";def;Б;Банк'].join('\r\n'))
    .map((row, i) => ({ ...row, accountId: (accounts[i] ?? accounts[0]).id, articleId: articles[i].id }));
}

test('CSV supports BOM, quotes, multiline descriptions, separators and strict types', () => {
  const { store } = setup();
  const rows = sample(store);
  assert.equal(rows[1].description, 'Кафе; "Волна"\nчай');
  assert.deepEqual(rows.map(r => [r.date, r.amount, r.error]), [['2026-12-15','100.05',''],['2026-12-16','10.15','']]);
  for (const delimiter of [',',';','\t']) {
    const text = '\uFEFFdate,type,amount,currency,description\n2026-05-01,income,10.01,RUB,Оплата'.replaceAll(',', delimiter);
    assert.equal(statement(text)[0].error, '');
  }
  for (const invalid of ['', 'abc', csvHeader, csvHeader + '\n"unfinished', 'PK\0', 'a'.repeat(2097153)]) {
    assert.throws(() => statement(invalid));
  }
  assert.throws(() => statement(csvHeader, 'данные.xlsx'));
  assert.throws(() => parseStatement('csv','данные.csv', Uint8Array.of(255,255)));
  assert.throws(() => statement(csvHeader + '\n' + '2026-12-12;Доход;100;RUB;Тест;;;\n'.repeat(5001)));
});

test('invalid lines, credit, transfer and deposit are blocked while valid lines stay selectable', () => {
  const { store } = setup();
  const [good] = sample(store);
  for (const line of ['31.02.2026;Доход;10;RUB', '01.02.2026;Доход;0;RUB','01.02.2026;Расход;10;EUR',
    '01.02.2026;Перевод;10;RUB','01.02.2026;Депозит;10;RUB','01.02.2026;Кредит;10;RUB']) {
    const [bad] = statement(csvHeader + '\n' + line + ';Текст;;;');
    assert.ok(bad.error);
    const before = store.getSnapshot();
    assert.ok(store.importOperations(before.accountRevision, [good, { ...bad, articleId:good.articleId, accountId:good.accountId }]));
    assert.equal(store.getSnapshot(), before);
  }
});

test('preview does not mutate, atomic multi-account import survives restart and stays editable', () => {
  let raw = null;
  const storage = { read: () => raw, write: value => { raw = value; } };
  const { store } = setup(storage);
  store.saveAccount({ title:'Вторая', subtitle:'', balanceKopecks:3000 });
  const before = store.getSnapshot();
  const rows = sample(store);
  const checked = checkImport(rows, before.accounts, before.articles, before.operations);
  assert.ok(checked.every(i => !i.blocked));
  assert.equal(store.getSnapshot(), before);
  let commits = 0;
  store.subscribe(() => commits++);
  assert.equal(store.importOperations(before.accountRevision, rows), null);
  assert.ok(store.importOperations(before.accountRevision, rows));
  assert.equal(commits, 1);
  const restored = createFinance([], storage);
  const after = restored.getSnapshot();
  assert.deepEqual(after.accounts.map(a => a.balanceKopecks), [1010005,1985]);
  assert.ok(restored.importOperations(after.accountRevision, rows));
  for (const view of ['Неделя','Месяц','Квартал']) {
    assert.equal(grid(restored, view, new Date(2026,11,15))('balance').value, '89,90');
  }
  assert.equal(restored.updateOperation(after.operations[0].id, { amount:'1',comment:'Правка' }), null);
  assert.ok(restored.importOperations(restored.getSnapshot().accountRevision, [rows[0]]));
  assert.equal(restored.deleteOperation(after.operations[1].id), null);
  assert.equal(restored.getSnapshot().accounts[1].balanceKopecks, 3000);
});

test('stable IDs are scoped to source, possible matches need individual review', () => {
  const { store, income } = setup();
  const [one] = sample(store);
  const before = store.getSnapshot();
  const inspect = input => checkImport(input, before.accounts, before.articles, store.getSnapshot().operations);
  assert.ok(inspect([one,one])[1].duplicate);
  assert.ok(!inspect([one,{ ...one, namespace:'Другой' }])[1].duplicate);
  assert.ok(store.importOperations(before.accountRevision, [one,one]));
  assert.equal(store.getSnapshot(), before);
  const anonymous = { ...one, sourceId:'' };
  assert.ok(inspect([anonymous,anonymous])[1].possible);
  store.addOperation({ ...income, amount:one.amount, comment:one.description });
  const revision = store.getSnapshot().accountRevision;
  assert.ok(inspect([anonymous])[0].possible);
  assert.ok(store.importOperations(revision, [anonymous]));
  assert.equal(store.importOperations(revision, [{ ...anonymous, reviewed:true }]), null);
});

test('5000 statement rows publish one update and persist exactly once', () => {
  let writes = 0;
  const { store, income } = setup({ read:()=>null,write:()=>{ writes++; } });
  const text = Array.from({length:5000}, (_,i) => '2026-03-05;Доход;0,01;RUB;Строка ' + i + ';' + i + ';А;Источник');
  const rows = statement([csvHeader,...text].join('\n')).map(row => ({
    ...row, accountId:income.accountId, articleId:income.articleId,
  }));
  const before = writes;
  let events = 0;
  store.subscribe(() => events++);
  assert.equal(store.importOperations(store.getSnapshot().accountRevision, rows), null);
  assert.equal(writes, before + 1);
  assert.equal(events, 1);
  assert.equal(accountTotal(store.getSnapshot().accounts), 1005000);
  assert.ok(store.importOperations(store.getSnapshot().accountRevision, rows));
  assert.equal(writes, before + 1);
});

test('invalid mapping or failed storage rolls back the full import, then retry succeeds', () => {
  let fail = false;
  const { store } = setup({ read:()=>null,write:()=>{ if (fail) throw Error('full'); } });
  const [a,b] = sample(store);
  const before = store.getSnapshot();
  for (const patch of [{ accountId:'deleted' }, { articleId:a.articleId }, {articleId:''}, { currency:'USD' }]) {
    assert.ok(store.importOperations(before.accountRevision, [a,{...b,...patch}]));
    assert.equal(store.getSnapshot(), before);
  }
  fail = true;
  assert.match(store.importOperations(before.accountRevision, [a,b]), /сохранить/);
  assert.equal(store.getSnapshot(), before);
  fail = false;
  assert.equal(store.importOperations(before.accountRevision, [a,b]), null);
  assert.equal(store.getSnapshot().operations.length, 2);
});

test('CSV and Excel preserve Russian text, amounts, quotes and year, plans stay separate', () => {
  const { store, income, expense } = setup();
  store.addOperation({ ...income, amount:'17.05', comment:'=1+1;"Текст"\nвторая строка' });
  store.addOperation({ ...expense, date:'2025-12-31', comment:'Другой год' });
  store.addOperation({ ...planned(income, 'main'), comment:'Будущее', recurrence:monthly });
  const output = (kind, format, year = 2026) => exportData(store.getSnapshot(),year,kind,format,'main').bytes;
  const decode = bytes => new TextDecoder().decode(bytes);
  const csv = output('facts','CSV');
  assert.deepEqual([...csv.slice(0,3)],[239,187,191]);
  const [row] = parseStatement('csv','экспорт.csv',csv);
  assert.equal(row.description, '\'=1+1;"Текст"\nвторая строка');
  assert.equal(row.amount,'17.05');
  assert.equal(row.category,'Зарплата');
  assert.doesNotMatch(decode(csv), /Будущее|Другой год/);
  assert.match(decode(output('table','CSV')), /17,05/);
  const plannedCsv = output('plan','CSV',2027);
  assert.equal(parseStatement('csv','план.csv',plannedCsv).filter(r => r.error).length,12);
  assert.throws(() => output('facts','CSV',2024), /нет операций/);
  const book = output('facts','XLSX');
  assert.deepEqual([...book.slice(0,4)], [80,75,3,4]);
  assert.match(decode(book), /Финансовая таблица/);
  assert.doesNotMatch(decode(book), /<f>|Будущее|Другой год/);
  assert.match(decode(book), /<v>17.05<\/v>/);
});

function setup(storage) {
  const store = createFinance([], storage);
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
  const rows = getTableRows(articles, fact && operations.some(op => op.type === 'adjustment'));
  const cells = tableCells(rows, tablePeriods(anchor, view), operations, store.getSnapshot().activePlanId, fact,
    store.getSnapshot().schedules);
  return (key, index = 0) => cells[index].get(rows.find(r => r.type === key)?.id ?? key);
}

function reconciliation(balances, values, storage) {
  const store = createFinance([], storage);
  balances.forEach((balanceKopecks, i) => {
    assert.equal(store.saveAccount({ title: 'Карта ' + i, subtitle: '', balanceKopecks }), null);
  });
  const before = store.getSnapshot();
  const rows = reconciliationRows(before.accounts, new Map(before.accounts.map((a, i) => [a.id, values[i]])));
  const confirm = () => store.reconcileAccounts(before.accountRevision, rows);
  return { store, before, rows, confirm };
}

test('reconciliation preview and cancellation are read-only, matching accounts create no history', () => {
  const { store, before, rows, confirm } = reconciliation([1000000, 0], ['10000', '0,00']);
  assert.equal(compareBalances(before.accounts, rows).count, 0);
  assert.ok(confirm());
  rows[0].actual = '9000';
  assert.equal(compareBalances(before.accounts, rows).difference, -100000);
  assert.equal(store.getSnapshot(), before);
});

test('shortage, surplus, negative balances and cents use signed adjustments', () => {
  for (const [balance, text, delta] of [[1500000,'14500',-50000], [800000,'8300',30000],
    [10,'0.30',20], [-1,'-0,05',-4], [0,'-1 000,01',-100001]]) {
    const { store, before, rows, confirm } = reconciliation([balance], [text]);
    assert.equal(compareBalances(before.accounts, rows).difference, delta);
    assert.equal(confirm(), null);
    const { accounts, operations } = store.getSnapshot();
    assert.equal(accounts[0].balanceKopecks, balance + delta);
    assert.equal(operations.length, 1);
    const [op] = operations;
    assert.equal(op.type, 'adjustment');
    assert.equal(op.accountId, accounts[0].id);
    assert.equal(op.beforeKopecks, balance);
    assert.equal(op.afterKopecks, balance + delta);
    assert.ok(op.comment && op.batchId && op.date);
    assert.ok(store.deleteOperation(op.id));
    assert.ok(store.updateOperation(op.id, { amount: '1', comment: '' }));
    assert.ok(store.addOperation(op));
    assert.equal(store.getSnapshot().operations.length, 1);
  }
});

test('three accounts commit together in any input order, repeated confirmation is rejected', () => {
  const { store, before, rows, confirm } = reconciliation([3000000,500000,1000000], ['29500','5000','10200']);
  rows.reverse();
  const result = compareBalances(before.accounts, rows);
  assert.deepEqual([result.expectedTotal, result.actualTotal, result.difference], [4500000,4470000,-30000]);
  const events = [];
  store.subscribe(() => events.push(store.getSnapshot()));
  assert.equal(confirm(), null);
  assert.equal(confirm(), staleBalances);
  assert.equal(events.length, 1);
  const { operations, accounts } = events[0];
  assert.deepEqual(accounts.map(a => a.balanceKopecks), [2950000,500000,1020000]);
  assert.deepEqual(operations.map(op => op.amount), ['-500.00','200.00']);
  assert.equal(new Set(operations.map(op => op.batchId)).size, 1);
  assert.equal(new Set(operations.map(op => op.id)).size, 2);
});

test('opposite corrections are retained even when the total matches', () => {
  const { store, before, rows, confirm } = reconciliation([100,200], ['2','1']);
  const result = compareBalances(before.accounts, rows);
  assert.equal(result.count, 2);
  assert.equal(result.difference, 0);
  assert.equal(confirm(), null);
  assert.equal(store.getSnapshot().operations.length, 2);
});

test('stale revision is rejected even when later operations restore the original balance', () => {
  const { store, income } = setup();
  const before = store.getSnapshot();
  const rows = reconciliationRows(before.accounts, new Map([[income.accountId, '2000']]));
  store.addOperation(income);
  const after = store.getSnapshot();
  assert.equal(store.reconcileAccounts(before.accountRevision, rows), staleBalances);
  assert.equal(store.reconcileAccounts(after.accountRevision, rows), staleBalances);
  assert.equal(store.getSnapshot(), after);
  store.deleteOperation(after.operations[0].id);
  assert.equal(store.reconcileAccounts(before.accountRevision, rows), staleBalances);
  assert.equal(rows[0].actual, '2000');
});

test('invalid inputs, missing, duplicate or unsupported accounts cannot partially post', () => {
  assert.ok(reconciliation([], []).confirm());
  for (const value of ['', '-', '0,', '1.001', '5x', '99999999999999999']) {
    const { store, before, confirm } = reconciliation([500, 300], ['2', value]);
    assert.ok(confirm());
    assert.equal(store.getSnapshot(), before);
  }
  const { store, before, rows } = reconciliation([500, 300], ['2', '1']);
  for (const input of [[rows[0]], [rows[0],rows[0]], [rows[0],{...rows[1],accountId:'missing'}]]) {
    assert.ok(store.reconcileAccounts(before.accountRevision, input));
  }
  assert.equal(store.getSnapshot(), before);
  assert.equal(typeof compareBalances(before.accounts.map(a => ({...a,currency:'USD'})), rows), 'string');
  assert.ok(reconciliation([Number.MAX_SAFE_INTEGER], ['-1']).confirm());
});

test('failed batch can retry and restart without replay even from a legacy snapshot', () => {
  let raw = null;
  let fail = false;
  const storage = { read: () => raw, write: value => {
    if (fail) throw Error('disk');
    raw = value;
  } };
  const { before, store, rows, confirm } = reconciliation([500, 300], ['2','4'], storage);
  const legacy = JSON.parse(raw);
  delete legacy.state.accountRevision;
  raw = JSON.stringify(legacy);
  assert.equal(createFinance([], storage).getSnapshot().accountRevision, 0);
  const original = raw;
  fail = true;
  assert.match(confirm(), /сохранить/);
  assert.equal(store.getSnapshot(), before);
  assert.equal(raw, original);
  fail = false;
  assert.equal(confirm(), null);
  const reopened = createFinance([], storage);
  assert.deepEqual(reopened.getSnapshot(), store.getSnapshot());
  assert.equal(reopened.reconcileAccounts(before.accountRevision, rows), staleBalances);
  assert.equal(accountTotal(reopened.getSnapshot().accounts), 600);
  const corrupt = JSON.parse(raw);
  corrupt.state.operations[0].amount = '999';
  raw = JSON.stringify(corrupt);
  assert.throws(() => createFinance([], storage));
});

test('only the factual adjustment row changes across all periods, plans and contracts stay intact', () => {
  const { store, state, loan, deposit } = transfers();
  store.addOperation(loan);
  store.addOperation(deposit);
  store.addOperation({ ...loan, accountId: undefined, isFact: false, planId: 'main' });
  const before = state();
  const rows = reconciliationRows(before.accounts, new Map([[loan.accountId, '49999,99']]));
  assert.equal(store.reconcileAccounts(before.accountRevision, rows), null);
  assert.deepEqual(state().operations.slice(0,-1), before.operations);
  assert.equal(state().articles, before.articles);
  for (const view of ['Неделя','Месяц','Квартал','Год']) {
    const read = grid(store, view, new Date());
    assert.equal(read('adjustments').value, '-0,01');
    assert.equal(read('adjustments').operations.length, 1);
    for (const key of ['header','header_expense','balance']) assert.equal(read(key), undefined);
    assert.equal(grid(store, view, new Date(), false)('adjustments'), undefined);
  }
});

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
    assert.deepEqual(periods.filter(period => period.isSelected), [periods[0]]);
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
    assert.equal(store.addOperation({ ...income, type, articleId, action, amount: '50' }), null);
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

function transfers(cash = 10000, initial = 0, storage) {
  const { store, income } = setup(storage);
  const state = store.getSnapshot;
  assert.equal(store.saveAccount({ ...state().accounts[0], balanceKopecks: cash * 100 }, income.accountId), null);
  function create(type, name, rubles) {
    assert.equal(store.saveArticle({ type, name, rate: '8', initialKopecks: rubles * 100 }), null);
    return state().articles.at(-1).id;
  }
  const loan = { ...income, type: 'credit', articleId: create('credit', 'Заем', 0), action: 'get', amount: '50000' };
  const deposit = { ...income, type: 'deposit', articleId: create('deposit', 'Вклад', initial), action: 'deposit', amount: '10000' };
  function check(wallet, debt, savings) {
    const { articles, accounts, operations } = state();
    assert.equal(accountTotal(accounts), wallet * 100);
    for (const [type, value] of [['credit', debt], ['deposit', savings]]) {
      assert.equal(articleBalance(type, articles, operations, 'main', true), value * 100);
    }
  }
  return { store, state, loan, deposit, check, create };
}

test('restart restores one snapshot including confirmations without replaying transactions', () => {
  let raw = null;
  const storage = { read: () => raw, write: value => { raw = value; } };
  const { store, state, loan, deposit } = transfers(10000, 20000, storage);
  assert.equal(store.addOperation(loan), null);
  assert.equal(store.addOperation({ ...loan, action: 'pay', amount: '20000' }), null);
  assert.equal(store.addOperation({ ...deposit, recurrence: monthly }), null);
  const id = state().schedules[0].id;
  assert.equal(store.confirmOccurrence(id, deposit.date), null);
  assert.equal(store.addOperation({ ...deposit, action: 'withdraw', amount: '5000' }), null);
  assert.equal(store.addOperation({ ...loan, action: 'pay', planId: 'main', accountId: undefined, isFact: false }), null);
  const reopened = createFinance([], storage);
  assert.deepEqual(reopened.getSnapshot(), JSON.parse(JSON.stringify(state())));
  assert.ok(reopened.confirmOccurrence(id, deposit.date));
  const { accounts, articles, operations } = reopened.getSnapshot();
  assert.equal(accountTotal(accounts), 3500000);
  assert.equal(articleBalance('credit', articles, operations, 'main', true), 3000000);
  assert.equal(articleBalance('deposit', articles, operations, 'main', true), 2500000);
  assert.equal(reopened.addOperation(deposit), null);
  const ids = createFinance([], storage).getSnapshot().operations.map(op => op.id);
  assert.equal(new Set(ids).size, 6);
});

test('failed write does not post, notify or discard saved history, invalid input fails closed', () => {
  let raw = null;
  const storage = { read: () => raw, write: value => { raw = value; } };
  const { store, state, loan } = transfers(10000, 0, storage);
  const before = state();
  let published = false;
  store.subscribe(() => { published = true; });
  storage.write = () => { throw Error('full'); };
  assert.match(store.addOperation(loan), /сохранить/);
  assert.equal(state(), before);
  assert.equal(published, false);
  assert.deepEqual(createFinance([], storage).getSnapshot(), before);
  for (raw of ['{', '{}', JSON.stringify({ version: 1, nextId: 1, state: before })]) {
    assert.throws(() => createFinance([], storage));
  }
});

test('loan, partial and full repayment, undo and dependent deletion', () => {
  const { store, state, loan, check } = transfers();
  assert.equal(store.addOperation(loan), null);
  check(60000, 50000, 0);
  const pay = { ...loan, action: 'pay', amount: '20000' };
  assert.equal(store.addOperation(pay), null);
  check(40000, 30000, 0);
  const snapshot = state();
  assert.ok(store.addOperation({ ...pay, amount: '30000.01' }));
  assert.ok(store.deleteOperation(snapshot.operations[0].id));
  assert.equal(state(), snapshot);
  assert.equal(store.addOperation({ ...pay, amount: '30000' }), null);
  check(10000, 0, 0);
  assert.equal(grid(store)('credits', 1).value, '0,00');
  for (const row of ['header','header_expense','balance']) assert.equal(grid(store)(row, 1), undefined);
  for (const op of [...state().operations].reverse()) {
    assert.equal(store.deleteOperation(op.id), null);
    assert.ok(store.deleteOperation(op.id));
  }
  check(10000, 0, 0);
});

test('one payment, principal reduces debt and only interest affects expenses', () => {
  const { store, state, loan, check } = transfers();
  store.addOperation(loan);
  const pay = { ...loan, action: 'pay', amount: '10000', interestKopecks: 200000 };
  assert.equal(store.addOperation(pay), null);
  check(50000, 42000, 0);
  const read = grid(store);
  assert.equal(read('credits', 1).value, '42000,00');
  assert.equal(read('header_expense', 1).value, '2000,00');
  assert.equal(read('balance', 1).value, '-2000,00');
  const op = state().operations[1];
  assert.equal(read('interest', 1).operations[0], op);
  assert.equal(store.updateOperation(op.id, { ...pay, interestKopecks: 100001 }), null);
  check(50000, 41000.01, 0);
  assert.equal(store.deleteOperation(op.id), null);
  check(60000, 50000, 0);
  assert.equal(grid(store)('interest', 1), undefined);
});

test('deposit movements preserve total assets and operation chronology', () => {
  const { store, state, deposit, check } = transfers(50000, 20000);
  assert.equal(store.addOperation(deposit), null);
  check(40000, 0, 30000);
  const out = { ...deposit, action: 'withdraw', amount: '5000' };
  assert.equal(store.addOperation(out), null);
  check(45000, 0, 25000);
  assert.equal(grid(store)('deposits', 1).value, '5000,00');
  assert.equal(grid(store)('balance', 1), undefined);
  assert.ok(store.addOperation({ ...out, amount: '25000.01' }));
  const [first, second] = state().operations;
  assert.equal(store.updateOperation(second.id, { ...out, amount: '25000' }), null);
  const snapshot = state();
  assert.ok(store.updateOperation(first.id, { ...deposit, date: '2026-12-16' }));
  assert.ok(store.deleteOperation(first.id));
  assert.ok(store.saveArticle({ ...snapshot.articles.at(-1), initialKopecks: 0 }, deposit.articleId));
  assert.equal(state(), snapshot);
  assert.equal(store.deleteOperation(second.id), null);
  assert.equal(store.deleteOperation(first.id), null);
  check(50000, 0, 20000);
});

test('moving an operation to another account and article replaces its effect exactly once', () => {
  const { store, state, loan, deposit, create, check } = transfers();
  store.saveAccount({ title: 'Вторая карта', subtitle: '', balanceKopecks: 0 });
  const accountId = state().accounts[1].id;
  for (const op of [loan, deposit]) {
    const articleId = create(op.type, 'Другой', 0);
    assert.equal(store.addOperation(op), null);
    const id = state().operations[0].id;
    const patch = { ...op, articleId, accountId, amount: '8000', comment: 'Перенос' };
    assert.equal(store.updateOperation(id, patch), null);
    assert.equal(store.updateOperation(id, patch), null);
    assert.deepEqual(state().operations.map(x => x.id), [id]);
    assert.deepEqual(state().accounts.map(a => a.balanceKopecks), [1000000, op === loan ? 800000 : -800000]);
    const balances = currentBalances(state().articles, state().operations);
    assert.equal(balances.get(op.articleId), 0);
    assert.equal(balances.get(articleId), 800000);
    assert.equal(store.deleteOperation(id), null);
    check(10000, 0, 0);
  }
});

test('invalid article, action, account, interest, date or rate cannot mutate balances', () => {
  const { store, state, loan, deposit } = transfers();
  const snapshot = state();
  for (const patch of [{ accountId: '' }, { articleId: deposit.articleId }, { action: 'withdraw' },
    { action: 'pay', interestKopecks: 5000001 }, { interestKopecks: 1 }, { rate: '-1' },
    { repaymentDate: '2025-01-01' }, { amount: '0' }, { date: '2026-02-29' }]) {
    assert.ok(store.addOperation({ ...loan, ...patch }));
    assert.equal(state(), snapshot);
  }
});

test('planned loans and deposits stay isolated, schedules post only once after confirmation', () => {
  const { store, state, loan, deposit, check } = transfers();
  for (const op of [loan, deposit, { ...loan, action: 'pay', amount: '500', interestKopecks: 1000 }]) {
    assert.equal(store.addOperation({ ...op, accountId: undefined, isFact: false, planId: 'main' }), null);
  }
  check(10000, 0, 0);
  assert.deepEqual(forecast(store), { income: '0,00', expense: '10,00', difference: '-10,00' });
  const pay = { ...loan, action: 'pay', amount: '1000' };
  for (const op of [pay, deposit]) {
    assert.equal(store.addOperation({ ...op, recurrence: monthly, notifications: notification }), null);
  }
  const [a,b] = state().schedules;
  assert.ok(remindersFor([a,b], new Date(2026,11,1)).desired.length >= 2);
  assert.ok(store.confirmOccurrence(a.id, loan.date));
  check(10000, 0, 0);
  assert.equal(store.addOperation(loan), null);
  for (const s of [a,b]) {
    assert.equal(store.confirmOccurrence(s.id, loan.date), null);
    assert.ok(store.confirmOccurrence(s.id, loan.date));
    assert.equal(store.deleteSchedule(s.id), null);
  }
  check(49000, 49000, 10000);
});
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
