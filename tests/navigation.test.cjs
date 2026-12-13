// Static checks for the Expo Router entry, menu targets and packaged resources.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join, dirname } = require('node:path');
const project = join(dirname(module.filename), '..');
const read = file => readFileSync(join(project, file), 'utf8');

test('all sidebar actions have an Expo Router target', () => {
  assert.equal(JSON.parse(read('package.json')).main, 'expo-router/entry');
  const menu = read('src/components/ui/SidebarMenu.tsx');
  const routes = read('src/components/GlobalMenu.tsx');
  const actions = [...menu.matchAll(/(?:id:\s*|onItemPress\?\.\()'([^']+)'/g)].map(m => m[1]);
  assert.ok(actions.includes('settings') && actions.includes('home'));
  for (const action of actions) {
    const target = routes.match(new RegExp(action + ":\\s*'(/[^']*)'"))?.[1];
    assert.ok(target, action);
    assert.ok(existsSync(join(project,'src/app',target === '/' ? 'index.tsx' : target.slice(1) + '.tsx')), target);
  }
});

test('Expo icon and adaptive icon files are present in the project', () => {
  const { expo } = JSON.parse(read('app.json'));
  const { foregroundImage, backgroundImage, monochromeImage } = expo.android.adaptiveIcon;
  for (const file of [expo.icon, foregroundImage, backgroundImage, monochromeImage, expo.web.favicon]) {
    const png = readFileSync(join(project, file));
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', file);
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20), file);
  }
});
