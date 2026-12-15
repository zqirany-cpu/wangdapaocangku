export type ThemePreference = 'system' | 'light' | 'dark';
export function parseThemePreference(value: string | null): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}
export function themeIsDark(preference: ThemePreference, systemDark: boolean): boolean {
  return preference === 'dark' || preference === 'system' && systemDark;
}
export function nextThemePreference(preference: ThemePreference, systemDark: boolean): ThemePreference {
  return themeIsDark(preference, systemDark) ? 'light' : 'dark';
}
