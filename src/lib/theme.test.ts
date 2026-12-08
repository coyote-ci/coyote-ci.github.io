import assert from 'node:assert/strict';
import test from 'node:test';
import {
  readThemePreference,
  resolveTheme,
  themeStorageKey,
  writeThemePreference,
} from './theme.ts';

test('stores explicit preferences and clears the override for System', () => {
  const values = new Map<string, string>();
  const getStorage = () => ({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  });
  assert.equal(readThemePreference(getStorage), 'system');
  for (const preference of ['dark', 'light'] as const) {
    writeThemePreference(getStorage, preference);
    assert.equal(values.get('starlight-theme'), preference);
    assert.equal(readThemePreference(getStorage), preference);
  }
  writeThemePreference(getStorage, 'system');
  assert.equal(values.get('starlight-theme'), '');
  assert.equal(readThemePreference(getStorage), 'system');
  values.set(themeStorageKey, 'invalid');
  assert.equal(readThemePreference(getStorage), 'system');
});

test('falls back safely when access to storage is denied or writes are blocked', () => {
  const denied = () => {
    throw new Error('Storage denied');
  };
  assert.equal(readThemePreference(denied), 'system');
  assert.doesNotThrow(() => writeThemePreference(denied, 'dark'));
  assert.doesNotThrow(() =>
    writeThemePreference(
      () => ({ getItem: () => null, setItem: denied }),
      'light',
    ),
  );
});

test('uses the system preference only in System mode', () => {
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
});
