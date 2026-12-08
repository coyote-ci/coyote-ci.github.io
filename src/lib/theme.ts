export const themeStorageKey = 'starlight-theme';
export const themeMediaQuery = '(prefers-color-scheme: dark)';

type Theme = 'dark' | 'light';
export type ThemePreference = Theme | 'system';
type ThemeStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function parseThemePreference(value: unknown): ThemePreference {
  return value === 'dark' || value === 'light' ? value : 'system';
}

export function readThemePreference(
  getStorage: () => ThemeStorage,
): ThemePreference {
  try {
    return parseThemePreference(getStorage().getItem(themeStorageKey));
  } catch {
    return 'system';
  }
}

export function writeThemePreference(
  getStorage: () => ThemeStorage,
  preference: ThemePreference,
) {
  try {
    getStorage().setItem(
      themeStorageKey,
      preference === 'system' ? '' : preference,
    );
  } catch {
    return;
  }
}

export function resolveTheme(
  preference: ThemePreference,
  systemIsDark: boolean,
): Theme {
  if (preference !== 'system') return preference;
  return systemIsDark ? 'dark' : 'light';
}
