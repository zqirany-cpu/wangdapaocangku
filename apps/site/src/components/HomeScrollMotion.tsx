import { useEffect } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { ExperienceConfig } from '@folio/shared';
import { animateEntrance } from '../lib/entrance-motion';
gsap.registerPlugin(ScrollTrigger);

export default function HomeScrollMotion({ config }: { config: ExperienceConfig }) {
  useEffect(() => {
    const triggers: ScrollTrigger[] = [], animations: gsap.core.Timeline[] = [];
    const signal = (section: HTMLElement) => {
      section.dataset.revealComplete = 'true';
      if (section.dataset.homeSection === 'photos') window.dispatchEvent(new CustomEvent('folio:photos-ready', { detail: { element: section } }));
    };
    for (const section of document.querySelectorAll<HTMLElement>('[data-home-section]')) {
      const key = section.dataset.homeSection as 'board' | 'photos' | 'articles';
      const setting = config.motion[key];
      if (!setting.enabled || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { signal(section); continue; }
      const play = () => {
        const selector = key === 'board' ? '.board-note-content,.board-magnet' : key === 'photos' ? '.album-deck' : '.entry-card';
        const children = [...section.querySelectorAll(selector)];
        animations.push(animateEntrance([section], setting, { onComplete: () => signal(section) }));
        if (children.length) animations.push(animateEntrance(children, { ...setting, delay: setting.delay + .08 }, { y: 9, opacityOnly: key === 'board', stagger: .065 }));
      };
      triggers.push(ScrollTrigger.create({ trigger: section, start: 'top 88%', once: !setting.repeat, onEnter: play, onEnterBack: setting.repeat ? play : undefined }));
    }
    return () => { triggers.forEach(trigger => trigger.kill()); animations.forEach(animation => animation.revert()); };
  }, [config]);
  return null;
}
