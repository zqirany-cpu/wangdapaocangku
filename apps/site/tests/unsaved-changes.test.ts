import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test, { type TestContext } from 'node:test';
import { adminRoute, legacyAdminRoutes } from '../../local-server/src/contracts.ts';
import { confirmDiscardChanges, hasUnsavedChanges, setUnsavedChanges } from '../../admin/src/unsaved-changes.ts';

const source = readFileSync(new URL('../../admin/src/App.tsx', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
function editor(t: TestContext) {
  const token = Symbol('test-editor');
  t.after(() => setUnsavedChanges(token, false));
  return token;
}
function browser(t: TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const state = { approved: false, prompts: 0, scrolls: 0 };
  const window = { confirm: () => { state.prompts++; return state.approved; }, scrollTo: () => state.scrolls++ };
  Object.defineProperty(globalThis, 'window', { value: window, configurable: true });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'window', previous); else Reflect.deleteProperty(globalThis, 'window'); });
  return { state, window };
}

test('one shared decision covers multiple dirty editors and clears when saved or unmounted', t => {
  const first = editor(t), second = editor(t), { state } = browser(t);
  assert.equal(hasUnsavedChanges(), false);
  setUnsavedChanges(first, true); setUnsavedChanges(second, true);
  assert.equal(confirmDiscardChanges(), false); assert.equal(state.prompts, 1);
  setUnsavedChanges(first, false);
  assert.equal(hasUnsavedChanges(), true);
  setUnsavedChanges(second, false);
  assert.equal(confirmDiscardChanges(), true); assert.equal(state.prompts, 1);
});

test('actual hash handler restores rejected navigation without unloading the editor or prompting twice', t => {
  const token = editor(t), { state, window } = browser(t);
  setUnsavedChanges(token, true);
  const location = { hash: '#music', pathname: '/', search: '' };
  const currentHash = { current: '#appearance' }, currentView = { current: { page: 'appearance', settingsTab: 'main' } };
  const pages: string[] = [], tabs: string[] = [], replacements: string[] = [];
  const history = { state: null, replaceState: (_state: unknown, _title: string, url: string) => { replacements.push(url); location.hash = url.startsWith('#') ? url : ''; } };
  const handler = source.slice(source.indexOf('    const change = () => {'), source.indexOf('    const beforeUnload ='));
  const change = new Function('location', 'currentHash', 'currentView', 'confirmDiscardChanges', 'history', 'adminRoute', 'legacyAdminRoutes', 'setSettingsTab', 'setPage', 'setMobileNav', 'window', handler + '\nreturn change;')(
    location, currentHash, currentView, confirmDiscardChanges, history, adminRoute, legacyAdminRoutes, (tab: string) => tabs.push(tab), (page: string) => pages.push(page), () => {}, window);
  change();
  assert.equal(location.hash, '#appearance'); assert.deepEqual(replacements, ['#appearance']);
  assert.deepEqual(pages, []); assert.deepEqual(tabs, []); assert.equal(state.prompts, 1);
  change(); // replaceState does not dispatch hashchange; a redundant read is harmless too.
  assert.equal(state.prompts, 1); assert.equal(currentView.current.page, 'appearance');
  location.hash = '#music'; state.approved = true; change();
  assert.equal(state.prompts, 2); assert.equal(pages.at(-1), 'music'); assert.equal(currentHash.current, '#music');
  location.hash = '#musicAlbums'; change();
  assert.equal(state.prompts, 2); assert.equal(location.hash, '#music');
});

test('actual settings tab handler preserves rejected drafts and accepts a single explicit discard', t => {
  const token = editor(t), { state } = browser(t);
  setUnsavedChanges(token, true);
  const currentView = { current: { page: 'appearance', settingsTab: 'main' } }, tabs: string[] = [];
  const start = source.indexOf('  function selectSettingsTab(');
  const handler = stripTypeScriptTypes(source.slice(start, source.indexOf('  return <div className="workbench"', start)));
  const select = new Function('settingsTab', 'page', 'confirmDiscardChanges', 'currentView', 'setSettingsTab', handler + '\nreturn selectSettingsTab;')('main', 'appearance', confirmDiscardChanges, currentView, (tab: string) => tabs.push(tab));
  select('main'); assert.equal(state.prompts, 0);
  select('components'); assert.deepEqual(tabs, []); assert.equal(currentView.current.settingsTab, 'main');
  state.approved = true; select('components');
  assert.deepEqual(tabs, ['components']); assert.equal(currentView.current.settingsTab, 'components'); assert.equal(state.prompts, 2);
});

test('actual beforeunload handler only requests native protection while changes remain', t => {
  const token = editor(t);
  const start = source.indexOf('    const beforeUnload =');
  const handler = stripTypeScriptTypes(source.slice(start, source.indexOf('    change()', start)));
  const beforeUnload = new Function('hasUnsavedChanges', handler + '\nreturn beforeUnload;')(hasUnsavedChanges);
  let prevented = 0;
  const event = { preventDefault: () => prevented++, returnValue: undefined as string | undefined };
  beforeUnload(event); assert.equal(prevented, 0);
  setUnsavedChanges(token, true); beforeUnload(event);
  assert.equal(prevented, 1); assert.equal(event.returnValue, '');
  setUnsavedChanges(token, false); beforeUnload(event); assert.equal(prevented, 1);
});
