import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { gsap } from 'gsap';
import { Flip } from 'gsap/Flip';
import { ArrowDown, VolumeX } from 'lucide-react';
import type { ExperienceConfig, MusicAlbum, Track } from '@folio/shared';
import { getMusicStore } from '../lib/music-store';
import { nextIntroPhase, shouldShowIntro, type IntroPhase } from '../lib/home-intro-state';
import { animateEntrance } from '../lib/entrance-motion';
import RecordShelf from './RecordShelf';
import '../styles/immersive-home.css';
gsap.registerPlugin(Flip);

type Props = { config: ExperienceConfig; albums: MusicAlbum[]; tracks: Track[]; preview?: boolean; mediaUrl?: (file: string) => string };
const sessionKey = 'folio.intro.entered.v21';
export default function HomeIntro({ config, albums, tracks, preview = false, mediaUrl }: Props) {
  const element = useRef<HTMLDivElement>(null);
  const phaseRef = useRef<IntroPhase>('entered');
  const enterRef = useRef<(album?: MusicAlbum, cover?: HTMLImageElement | null) => void>(() => {});
  const [phase, setPhase] = useState<IntroPhase>('entered');
  const [selected, select] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const available = albums.filter(album => album.status === 'published' && album.showInShelf);
  useEffect(() => {
    const host = element.current, section = host?.closest<HTMLElement>('[data-home-profile]');
    if (!host || !section) return;
    const animations: gsap.core.Animation[] = [];
    const floatingCovers: HTMLImageElement[] = [];
    // Move the name block as one object. Making its individual grid children absolute
    // changes their containing block and can jump before the first Flip frame.
    const shared = [...section.querySelectorAll<HTMLElement>('[data-shared-avatar],[data-shared-name-group]')];
    const details = [...section.querySelectorAll<HTMLElement>('[data-profile-detail],.socials :is(a,button),.weather,.planner-month,.profile-introduction')];
    const header = preview ? null : document.querySelector<HTMLElement>('.masthead');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = true, shelfGestureAt = 0, touchY: number | null = null;
    const markSeen = () => { if (!preview) try { sessionStorage.setItem(sessionKey, '1'); } catch { /* Session storage is optional. */ } };
    const apply = (value: IntroPhase) => { phaseRef.current = value; section.dataset.phase = value; setPhase(value); };
    const resetVisuals = () => {
      animations.forEach(animation => animation.kill());
      floatingCovers.forEach(cover => cover.remove()); floatingCovers.length = 0;
      host.removeAttribute('style'); shared.forEach(item => item.removeAttribute('style'));
      // The animated children own opacity/transform; clearing only their detail
      // containers leaves them hidden when a delayed entrance is interrupted.
      gsap.killTweensOf(details);
      gsap.set(details, { clearProps: 'transform,opacity' });
      if (!preview) { delete document.documentElement.dataset.homeIntroActive; header?.removeAttribute('inert'); if (header) gsap.set(header, { clearProps: 'opacity,transform' }); }
    };
    const restore = () => {
      if (!preview) getMusicStore().stopAudition();
      apply('entered'); markSeen();
      resetVisuals();
      section.dispatchEvent(new Event('folio:home-entered'));
    };
    const addProfileEntrances = (timeline: gsap.core.Timeline, position: number) => {
      for (const key of ['social', 'weather', 'schedule'] as const) {
        const selector = key === 'social' ? '.socials :is(a,button)' : key === 'weather' ? '.weather' : '.planner-month';
        timeline.add(animateEntrance([...section.querySelectorAll(selector)], config.motion[key], { stagger: .045 }), position + (key === 'weather' ? .12 : key === 'schedule' ? .24 : 0));
      }
    };
    enterRef.current = (album, cover) => {
      if (!active || phaseRef.current === 'transitioning' || phaseRef.current === 'entered') return;
      // The explicit second click starts formal playback; first selection auditions separately.
      if (album && !preview) {
        try {
          const player = getMusicStore(); player.applyDefaults(config.player); player.configure(tracks); player.album(album);
          if (player.current()?.source === 'embed') document.dispatchEvent(new CustomEvent('folio:open-player'));
        }
        catch (error) { setMessage(error instanceof Error ? error.message : '音乐未能播放，已继续进入。'); }
      } else if (!preview) getMusicStore().stopAudition();
      if (reduced.matches || !config.motion.intro.enabled) { restore(); return; }
      try {
        const captures = (['avatar', 'name'] as const).flatMap(key => {
          const setting = config.motion[key];
          const targets = shared.filter(item => key === 'avatar' ? item.hasAttribute('data-shared-avatar') : item.hasAttribute('data-shared-name-group'));
          return setting.enabled && setting.intensity > 0 ? [{ key, setting, state: Flip.getState(targets) }] : [];
        });
        const hostBox = host.getBoundingClientRect(), parentBox = section.getBoundingClientRect();
        // Keep the departing shelf at its actual current location while the profile layout changes.
        Object.assign(host.style, { position: 'absolute', left: `${hostBox.left - parentBox.left}px`, top: `${hostBox.top - parentBox.top}px`, width: `${hostBox.width}px`, transform: 'none' });
        const coverState = cover && config.motion.album.enabled && config.motion.album.intensity > 0 ? Flip.getState(cover) : null;
        apply(nextIntroPhase(phaseRef.current, 'enter'));
        if (!preview) { delete document.documentElement.dataset.homeIntroActive; header?.removeAttribute('inert'); }
        const duration = config.intro.duration / config.motion.intro.speed;
        const timeline = gsap.timeline({ onComplete: restore }); animations.push(timeline);
        for (const capture of captures) {
          timeline.add(Flip.from(capture.state, { duration: duration / capture.setting.speed, scale: true, absolute: capture.key === 'avatar', nested: true,
            ease: capture.setting.intensity > 1 ? `back.inOut(${.7 * capture.setting.intensity})` : 'power3.inOut', stagger: .035,
            delay: config.motion.intro.delay + capture.setting.delay }), 0);
        }
        timeline.to(host, { opacity: 0, y: -14 * config.motion.intro.intensity, duration: .3 }, .08);
        if (header) timeline.add(animateEntrance([header], config.motion.intro, { y: -8 }), Math.min(.7, duration * .35));
        addProfileEntrances(timeline, duration * .45);
        if (cover && coverState && !preview) {
          const mini = document.querySelector<HTMLElement>('[data-mini-cover]');
          if (mini) {
            const floating = cover.cloneNode(true) as HTMLImageElement;
            floating.removeAttribute('data-intro-album-cover'); floating.setAttribute('aria-hidden', 'true');
            document.body.append(floating);
            floatingCovers.push(floating);
            const to = mini.getBoundingClientRect();
            Object.assign(floating.style, { position: 'fixed', left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, objectFit: 'cover', borderRadius: '50%', zIndex: '1000', pointerEvents: 'none' });
            // The source is the actual selected cover; Flip remaps its captured geometry to a flying visual copy.
            floating.dataset.flipId = cover.dataset.flipId!;
            const albumFlip = Flip.from(coverState, { targets: floating, scale: true, duration: Math.min(duration, config.intro.duration / config.motion.album.speed), ease: 'power3.inOut', onComplete: () => floating.remove() });
            timeline.add(albumFlip, config.motion.album.delay);
          }
        }
      } catch (error) { console.error('首页入场动画已降级', error); restore(); }
    };
    let seen = false;
    try { seen = sessionStorage.getItem(sessionKey) === '1'; } catch { /* Optional replay persistence. */ }
    if (shouldShowIntro(config.intro.enabled && config.motion.intro.enabled, config.intro.replay, preview ? false : seen, reduced.matches)) {
      apply('intro');
      if (!preview) { document.documentElement.dataset.homeIntroActive = 'true'; header?.setAttribute('inert', ''); }
    } else {
      restore();
      if (!reduced.matches) {
        const timeline = gsap.timeline(); animations.push(timeline);
        addProfileEntrances(timeline, 0);
      }
    }
    const isShelf = (target: EventTarget | null) => target instanceof Element && !!target.closest('[data-record-shelf]');
    const wheel = (event: WheelEvent) => { if (isShelf(event.target)) { shelfGestureAt = performance.now(); return; } if (event.deltaY > 6 && section.contains(event.target as Node)) enterRef.current(); };
    const touchStart = (event: TouchEvent) => { touchY = isShelf(event.target) ? null : event.touches[0]?.clientY ?? null; if (isShelf(event.target)) shelfGestureAt = performance.now(); };
    const touchMove = (event: TouchEvent) => { const current = event.touches[0]?.clientY; if (touchY !== null && current !== undefined && touchY - current > 24) { touchY = null; enterRef.current(); } };
    const scroll = () => { if (performance.now() - shelfGestureAt > 700 && window.scrollY > section.offsetTop + 35) enterRef.current(); };
    const preference = () => { if (reduced.matches) restore(); };
    const resize = () => { if (phaseRef.current === 'transitioning') restore(); };
    if (!preview) { section.addEventListener('wheel', wheel, { passive: true }); section.addEventListener('touchstart', touchStart, { passive: true }); section.addEventListener('touchmove', touchMove, { passive: true }); window.addEventListener('scroll', scroll, { passive: true }); }
    reduced.addEventListener('change', preference);
    window.addEventListener('resize', resize);
    return () => {
      if (!preview) getMusicStore().stopAudition();
      active = false; enterRef.current = () => {}; resetVisuals();
      section.removeEventListener('wheel', wheel); section.removeEventListener('touchstart', touchStart); section.removeEventListener('touchmove', touchMove); window.removeEventListener('scroll', scroll); reduced.removeEventListener('change', preference);
      window.removeEventListener('resize', resize);
      apply('entered');
    };
  }, [config, tracks, preview]);
  useEffect(() => {
    if (preview) return;
    const store = getMusicStore();
    const listener = (state: typeof store.state) => { if ((phaseRef.current === 'intro' || phaseRef.current === 'selecting') && state.error) setMessage(state.error); };
    store.listeners.add(listener); return () => { store.listeners.delete(listener); };
  }, [preview]);
  const controls = <div className={'intro-enter' + (preview ? '' : ' intro-enter-live')}><p><ArrowDown size={14}/>向下滚动，进入我的日常</p><button type="button" onClick={() => enterRef.current()} disabled={phase === 'transitioning'}><VolumeX size={15}/>{config.intro.silentLabel}</button></div>;
  return <><div ref={element} className="home-intro" data-intro-controller data-phase={phase}>
    {config.intro.showShelf && <RecordShelf albums={available} selectedId={selected} mediaUrl={mediaUrl} disabled={phase === 'transitioning'} onSelect={album => {
      if (phaseRef.current !== 'intro' && phaseRef.current !== 'selecting') return;
      select(album.id); phaseRef.current = nextIntroPhase(phaseRef.current, 'select'); setPhase(phaseRef.current);
      if (!preview) {
        const player = getMusicStore(); player.applyDefaults(config.player); player.configure(tracks); player.auditionAlbum(album); setMessage(player.state.error);
      }
      if (element.current?.closest('[data-home-profile]')) (element.current.closest('[data-home-profile]') as HTMLElement).dataset.phase = phaseRef.current;
    }} onPlay={(album, cover) => { if (!album.trackIds.length) { setMessage('这张专辑暂无公开歌曲，可以静音进入。'); return; } enterRef.current(album, cover); }}/>}
    {preview && controls}
    <p className="intro-feedback" role="status">{message}{preview && '此处预览未保存设置，播放按钮仅演示入场'}</p>
  </div>{!preview && (phase === 'intro' || phase === 'selecting') && createPortal(controls, document.body)}</>;
}
