export interface ContentAnimation {
  order: number;
  withPrevious: boolean;
  delay: number;
  duration: number;
}

export interface ScheduledContent {
  id: string;
  type: string;
  animation?: ContentAnimation;
}

/** Playback order is independent from the array used to paint the layers. */
export function animationSchedule(elements: readonly ScheduledContent[]) {
  const ordered = elements.map((element, layer) => ({ element, layer }))
    .sort((a, b) => (a.element.animation?.order ?? a.layer) - (b.element.animation?.order ?? b.layer) || a.layer - b.layer);
  let previousStart = 0;
  let end = 0;
  return ordered.map(({ element, layer }, index) => {
    const animation = element.animation ?? { order: layer, withPrevious: false, delay: 0, duration: .4 };
    const start = (index && animation.withPrevious ? previousStart : end) + animation.delay;
    const finish = start + animation.duration;
    previousStart = start;
    end = Math.max(end, finish);
    return { element, start, end: finish, duration: animation.duration };
  });
}

export function residentPages(active: number, pages: number) {
  if (!pages) return [];
  const first = Math.max(0, Math.min(active - 2, pages - 5));
  const last = Math.min(pages - 1, first + 4);
  return Array.from({ length: last - first + 1 }, (_, offset) => first + offset);
}
