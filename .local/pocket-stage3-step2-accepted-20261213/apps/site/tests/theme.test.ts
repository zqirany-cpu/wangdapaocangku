import assert from 'node:assert/strict';
import test from 'node:test';
import { nextThemePreference, parseThemePreference, themeIsDark } from '../src/lib/theme-preference.ts';

test('first visits follow the system and repeated manual toggles remain reversible', () => {
  assert.equal(parseThemePreference(null), 'system');
  assert.equal(parseThemePreference('system'), 'system');
  assert.equal(themeIsDark('system', true), true); assert.equal(themeIsDark('system', false), false);
  assert.equal(nextThemePreference('system', true), 'light');
  assert.equal(nextThemePreference('light', true), 'dark');
  assert.equal(nextThemePreference('dark', false), 'light');
  assert.equal(themeIsDark(parseThemePreference('dark'), false), true);
  assert.equal(themeIsDark(parseThemePreference('light'), true), false);
});
