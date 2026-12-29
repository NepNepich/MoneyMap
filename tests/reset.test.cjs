const { test } = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');

test('web reset only removes MoneyMap and rejects a stale tab', t => {
  const data = new Map([['other', 'keep']]);
  global.window = { localStorage: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  } };
  t.after(() => { delete global.window; });
  const { financeStorage } = require('../src/utils/financeStorage.ts');
  financeStorage.write('first');
  data.set('moneymap.finance.v1', 'newer');
  assert.throws(() => financeStorage.clear());
  assert.equal(financeStorage.read(), 'newer');
  financeStorage.clear();
  assert.deepEqual([...data], [['other', 'keep']]);
  financeStorage.write('fresh');
  assert.equal(financeStorage.read(), 'fresh');
});

test('native reset removes backup before snapshot and leaves unrelated files alone', async t => {
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name !== 'expo-file-system') return next(name, context);
      const source = `
        export const Paths = { document: new Set() };
        export class File {
          constructor(dir, name) { this.dir = dir; this.name = name; }
          get exists() { return this.dir.has(this.name); }
          delete() {
            if (this.name.endsWith('.json') && this.dir.has('moneymap.finance.v1.bak')) {
              throw new Error('backup still present');
            }
            this.dir.delete(this.name);
          }
        }`;
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(source) };
    },
  });
  t.after(() => hooks.deregister());
  const { Paths } = await import('expo-file-system');
  const { financeStorage } = await import('../src/utils/financeStorage.native.ts');
  for (const ext of ['json', 'bak', 'tmp']) Paths.document.add('moneymap.finance.v1.' + ext);
  Paths.document.add('other');
  financeStorage.clear();
  assert.deepEqual([...Paths.document], ['other']);
  assert.equal(financeStorage.read(), null);
  financeStorage.clear();
});
