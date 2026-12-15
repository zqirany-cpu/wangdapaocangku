/* From Uiverse.io by aymenthedeveloper - https://uiverse.io/aymenthedeveloper/polite-elephant-80
 * MIT License, Copyright (c) aymenthedeveloper. Full license: theme-toggle-LICENSE.txt
 * Adaptation: isolated class names, smaller dimensions, real persisted theme instead of :focus.
 */
import { useEffect, useRef, useState } from 'react';
import { nextThemePreference, parseThemePreference, themeIsDark, type ThemePreference } from '../lib/theme-preference';
import '../styles/theme-toggle.css';

export default function ThemeToggle() {
  const [preference, setPreference] = useState<ThemePreference>('system');
  const [systemDark, setSystemDark] = useState(false);
  const [settings, setSettings] = useState(false);
  const control = useRef<HTMLDivElement>(null);
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    function readPreference() {
      let saved: string | null = null;
      try { saved = localStorage.getItem('folio.theme'); } catch { /* Storage access is optional. */ }
      const next = parseThemePreference(saved);
      document.documentElement.dataset.theme = next;
      setPreference(next); setSystemDark(query.matches);
    }
    function followSystem() { setSystemDark(query.matches); }
    function outside(event: PointerEvent) { if (event.target instanceof Node && !control.current?.contains(event.target)) setSettings(false); }
    function reset(event: Event) {
      const next = (event as CustomEvent<{ preference: ThemePreference }>).detail.preference;
      if (!['system', 'light', 'dark'].includes(next)) return;
      document.documentElement.dataset.theme = next;
      setPreference(next);
      try { localStorage.setItem('folio.theme', next); } catch { /* Keep the current page preference. */ }
    }
    const observer = new MutationObserver(() => setPreference(parseThemePreference(document.documentElement.dataset.theme ?? null)));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    readPreference();
    query.addEventListener('change', followSystem);
    window.addEventListener('storage', readPreference);
    window.addEventListener('folio:theme-preference', reset);
    document.addEventListener('astro:page-load', readPreference);
    document.addEventListener('pointerdown', outside);
    return () => {
      observer.disconnect(); query.removeEventListener('change', followSystem);
      window.removeEventListener('storage', readPreference); window.removeEventListener('folio:theme-preference', reset);
      document.removeEventListener('astro:page-load', readPreference);
      document.removeEventListener('pointerdown', outside); clearTimeout(hold.current);
    };
  }, []);
  const dark = themeIsDark(preference, systemDark);
  return <div ref={control} className="folio-theme-control" onKeyDown={event => { if (event.key === 'Escape') setSettings(false); }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setSettings(false); }}>
    <button type="button" className="folio-theme-toggle" data-dark={dark} aria-label={dark ? '切换浅色模式' : '切换深色模式'} aria-pressed={dark} aria-haspopup="menu" aria-expanded={settings}
    title={(preference === 'system' ? '跟随系统主题' : dark ? '深色模式' : '浅色模式') + ' · 右键或长按打开设置'}
    onContextMenu={event => { event.preventDefault(); setSettings(true); }}
    onKeyDown={event => { if (event.key === 'ArrowDown') { event.preventDefault(); setSettings(true); } }}
    onPointerDown={event => { held.current = false; if (event.pointerType === 'touch') hold.current = setTimeout(() => { held.current = true; setSettings(true); }, 500); }}
    onPointerUp={() => clearTimeout(hold.current)} onPointerCancel={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)}
    onClick={() => {
      if (held.current) { held.current = false; return; }
      setSettings(false);
      const next = nextThemePreference(preference, systemDark);
      document.documentElement.dataset.theme = next; setPreference(next);
      try { localStorage.setItem('folio.theme', next); } catch { /* Keep the current page preference. */ }
    }}><span className="folio-theme-rays" aria-hidden="true"/><span className="folio-theme-circle" aria-hidden="true"/></button>
    {settings && <div className="folio-theme-settings" role="menu" aria-label="网站外观设置"><button type="button" role="menuitem" autoFocus onClick={() => {
      window.dispatchEvent(new CustomEvent('folio:theme-preference', { detail: { preference: 'system' } }));
      setSettings(false);
    }}>恢复跟随系统</button></div>}
  </div>;
}
