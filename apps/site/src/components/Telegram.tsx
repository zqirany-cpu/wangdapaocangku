// Codrops TextCharacterAnimations v03 Telegram, MIT (Codrops 2009-2026).
// Source: js/variations/telegram.js; see immersive-LICENSE.txt.
import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import type { MotionSetting } from '@folio/shared';
import { telegramPackedOffsets, telegramTokens } from '../lib/telegram-text';
import '../styles/telegram.css';

export default function Telegram({ text, config, introDelay = 0 }: { text: string; config: MotionSetting; introDelay?: number }) {
  const element = useRef<HTMLDivElement>(null);
  const tokens = telegramTokens(text);
  useEffect(() => {
    const root = element.current;
    if (!root) return;
    const section = root.closest<HTMLElement>('[data-home-profile]');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const words = [...root.querySelectorAll<HTMLElement>('[data-telegram-token]')];
    const chars = [...root.querySelectorAll<HTMLElement>('.telegram-char')];
    let timeline: gsap.core.Timeline | undefined, timer: ReturnType<typeof setTimeout> | undefined;
    let generation = 0, active = true, played = false, pending = false;
    const show = () => {
      generation++; pending = false; clearTimeout(timer); timeline?.kill(); timeline = undefined;
      gsap.set([...words, ...chars], { clearProps: 'transform,opacity' }); root.dataset.ready = 'true';
    };
    function play() {
      if (!active || reduced.matches) { show(); return; }
      pending = false;
      const box = root!.getBoundingClientRect();
      if (box.width === 0) { played = false; return; }
      const positions = words.map((word, index) => { const rect = word.getBoundingClientRect(); return { left: rect.left, top: rect.top, width: rect.width, kind: tokens[index]!.kind }; });
      const measure = document.createElement('span'); measure.textContent = ' '; measure.style.cssText = 'position:absolute;white-space:pre;visibility:hidden'; root!.append(measure);
      const gap = measure.getBoundingClientRect().width; measure.remove();
      const { offsets, lines } = telegramPackedOffsets(positions, box.left, gap);
      gsap.set(chars, { opacity: 0 });
      for (const [index, x] of offsets) gsap.set(words[index]!, { x });
      root!.dataset.ready = 'true';
      const duration = (value: number) => Math.min(.39, value / config.speed);
      timeline = gsap.timeline({ delay: config.delay, onComplete: show });
      lines.forEach((line, lineIndex) => {
        const start = lineIndex * .3 / config.speed;
        const content = line.filter(index => tokens[index]!.kind === 'content');
        const small = line.filter(index => tokens[index]!.kind === 'small').flatMap(index => [...words[index]!.children]);
        const punctuation = line.filter(index => tokens[index]!.kind === 'punctuation').flatMap(index => [...words[index]!.children]);
        content.forEach((index, wordIndex) => {
          timeline!.fromTo(words[index]!.children, { opacity: 0, yPercent: 40 * config.intensity }, { opacity: 1, yPercent: 0, duration: duration(.35), stagger: .015 / config.speed, ease: 'expo.out' }, start + wordIndex * .09 / config.speed);
        });
        const open = start + (Math.max(0, content.length - 1) * .09 + .12) / config.speed;
        content.forEach((index, wordIndex) => timeline!.to(words[index]!, { x: 0, duration: duration(.36), ease: 'power3.inOut' }, open + wordIndex * .025 / config.speed));
        if (small.length) timeline!.fromTo(small, { opacity: 0, yPercent: 40 * config.intensity }, { opacity: 1, yPercent: 0, duration: duration(.35), stagger: .015 / config.speed, ease: 'power3.out' }, open + .1 / config.speed);
        if (punctuation.length) timeline!.fromTo(punctuation, { opacity: 0, yPercent: -60 * config.intensity }, { opacity: 1, yPercent: 0, duration: duration(.35), stagger: .07 / config.speed, ease: 'power3.out' }, open + .3 / config.speed);
      });
    }
    function begin(delay: number, replay = false) {
      if (!config.enabled || reduced.matches) { show(); return; }
      if (pending || (played && !replay) || timeline?.isActive()) return;
      played = true; pending = true;
      const current = ++generation;
      void document.fonts.ready.then(() => {
        if (!active || current !== generation) return;
        timer = setTimeout(() => {
          if (!active || current !== generation) return;
          const phase = section?.dataset.phase;
          if (phase === 'intro' || phase === 'selecting') { pending = false; played = false; return; }
          play();
        }, delay * 1000);
      });
    }
    const phase = () => {
      const state = section?.dataset.phase;
      if (state === 'intro' || state === 'selecting') { show(); played = false; root!.dataset.ready = 'false'; }
      else if (state === 'transitioning') begin(introDelay);
      else begin(0);
    };
    const phases = new MutationObserver(phase);
    if (section) phases.observe(section, { attributes: true, attributeFilter: ['data-phase'] });
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting) && section?.dataset.phase !== 'intro' && section?.dataset.phase !== 'selecting') begin(0, config.repeat);
    }, { threshold: .15 }); observer.observe(root);
    let width = root.getBoundingClientRect().width;
    const resize = new ResizeObserver(() => { const next = root.getBoundingClientRect().width; if (Math.abs(next - width) > 1) { width = next; if (timeline) show(); } }); resize.observe(root);
    const preference = () => { played = true; show(); };
    const visibility = () => { if (document.hidden) timeline?.pause(); else timeline?.resume(); };
    reduced.addEventListener('change', preference); document.addEventListener('visibilitychange', visibility);
    if (config.enabled) phase(); else show();
    return () => { active = false; phases.disconnect(); observer.disconnect(); resize.disconnect(); reduced.removeEventListener('change', preference); document.removeEventListener('visibilitychange', visibility); show(); };
  }, [text, config, introDelay]);
  return <div ref={element} className="biography telegram profile-introduction" data-effect="telegram" data-motion-enabled={config.enabled} data-ready="false">
    <span className="telegram-accessible">{text}</span><span aria-hidden="true">{tokens.map((token, index) => <span key={index} className={'telegram-token telegram-' + token.kind} data-telegram-token data-kind={token.kind}>{token.chars.map((char, position) => <span className="telegram-char" key={position}>{char}</span>)}</span>)}</span>
  </div>;
}
