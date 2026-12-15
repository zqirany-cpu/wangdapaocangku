import { gsap } from 'gsap';
import type { MotionSetting } from '@folio/shared';

export function animateEntrance(elements: Element[], setting: MotionSetting, options: { y?: number; stagger?: number; opacityOnly?: boolean; onComplete?: () => void } = {}) {
  const targets = elements.filter(element => element.isConnected);
  if (!targets.length || !setting.enabled || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.set(targets, { clearProps: options.opacityOnly ? 'opacity' : 'transform,opacity' }); options.onComplete?.(); return gsap.timeline();
  }
  const timeline = gsap.timeline({ onComplete: options.onComplete });
  timeline.fromTo(targets, { opacity: 0, ...(options.opacityOnly ? {} : { y: (options.y === undefined ? 12 : options.y) * setting.intensity }) }, {
    opacity: 1, ...(options.opacityOnly ? {} : { y: 0 }), duration: Math.min(.4, .32 / setting.speed), delay: setting.delay,
    stagger: Math.min(.12, (options.stagger === undefined ? .045 : options.stagger) / setting.speed),
    ease: 'power2.out', clearProps: options.opacityOnly ? 'opacity' : 'transform,opacity'
  });
  return timeline;
}
