import { useEffect } from 'react';
import type { NavigationConfig } from '@folio/shared';

// Headroom's direction/threshold pattern, using the existing header and CSS transforms.
export default function HeaderMotion({ config }: { config: NavigationConfig }) {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>('.masthead');
    if (!header) return;
    let previous = scrollY, travelled = 0, direction = 0, timer: number | undefined, hidden = false;
    const cancel = () => { clearTimeout(timer); timer = undefined; };
    const protectedInteraction = () => header.matches(':hover') || header.contains(document.activeElement) || !!header.querySelector('[aria-expanded="true"]');
    const show = () => { cancel(); hidden = false; header.dataset.navHidden = 'false'; };
    const hide = () => {
      timer = undefined;
      if (!config.autoHide || scrollY < 12 || protectedInteraction()) return;
      hidden = true; header.dataset.navHidden = 'true';
    };
    const schedule = () => { if (timer === undefined && !hidden) timer = window.setTimeout(hide, config.delay); };
    const scroll = () => {
      const y = scrollY, delta = y - previous;
      previous = y;
      if (delta === 0) return;
      const nextDirection = Math.sign(delta);
      if (direction !== nextDirection) { direction = nextDirection; travelled = 0; }
      travelled += delta;
      if (y < 12 || travelled < -6) show();
      else if (travelled > 6 && !protectedInteraction()) hide();
      if (Math.abs(travelled) > 6) travelled = 0;
    };
    const pointer = (event: PointerEvent) => {
      if (event.clientY <= 14) show();
      else if (!protectedInteraction() && scrollY > 12) schedule();
    };
    const changed = () => { if (protectedInteraction()) show(); else if (scrollY > 12) schedule(); };
    header.style.setProperty('--nav-hide-duration', config.hideDuration + 'ms');
    header.style.setProperty('--nav-show-duration', config.showDuration + 'ms');
    const observer = new MutationObserver(changed);
    observer.observe(header, { subtree: true, attributes: true, attributeFilter: ['aria-expanded'] });
    header.addEventListener('pointerenter', show); header.addEventListener('pointerleave', schedule);
    header.addEventListener('focusin', show); header.addEventListener('focusout', changed);
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('pointermove', pointer, { passive: true });
    show();
    return () => {
      cancel(); observer.disconnect(); delete header.dataset.navHidden;
      header.removeEventListener('pointerenter', show); header.removeEventListener('pointerleave', schedule);
      header.removeEventListener('focusin', show); header.removeEventListener('focusout', changed);
      window.removeEventListener('scroll', scroll); window.removeEventListener('pointermove', pointer);
    };
  }, [config]);
  return null;
}
