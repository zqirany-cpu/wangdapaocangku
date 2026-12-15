import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Play, Pause, SkipBack, SkipForward, Shuffle, Repeat, Repeat1, Volume1, Volume2, AudioLines, X, Disc3, ListMusic, ChevronDown } from 'lucide-react';
import { gsap } from 'gsap';
import { defaultExperience, type Track, type PlayerConfig, type MotionSetting } from '@folio/shared';
import { useMusic, musicTime } from '../lib/music-store';
import { mediaPath } from '../lib/paths';
import ElasticSlider from './reactbits/ElasticSlider';
import AnimatedList from './reactbits/AnimatedList';
import '../styles/music.css';

type Props = { tracks: Track[]; config?: PlayerConfig; motion?: MotionSetting; mini?: boolean; mediaBase?: string; preview?: boolean };
export default function MusicPlayer({ tracks, config = defaultExperience.player, motion = defaultExperience.motion.player, mediaBase, preview = false }: Props) {
  const { state, track, queue, player } = useMusic(tracks, { config, preview, mediaBase });
  const [open, setOpen] = useState(preview);
  const [rendered, setRendered] = useState(preview);
  const [hasOpened, setHasOpened] = useState(preview);
  const lyricWindow = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const imageUrl = (file: string) => mediaBase ? mediaBase + encodeURIComponent(file) : mediaPath(file);
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!preview && event.target instanceof Node && !anchor.current?.contains(event.target) && !(event.target instanceof Element && event.target.closest('[data-player-toggle]'))) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && open) { setOpen(false); trigger.current?.focus(); } };
    const externalOpen = () => setOpen(true), externalToggle = () => setOpen(value => !value), route = () => setOpen(false);
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
    document.addEventListener('folio:open-player', externalOpen); document.addEventListener('folio:toggle-player', externalToggle); document.addEventListener('astro:before-preparation', route);
    return () => {
      document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape);
      document.removeEventListener('folio:open-player', externalOpen); document.removeEventListener('folio:toggle-player', externalToggle); document.removeEventListener('astro:before-preparation', route);
    };
  }, [open, preview]);
  useLayoutEffect(() => {
    if (open && !rendered) { setRendered(true); setHasOpened(true); return; }
    if (!open && !rendered) return;
    const element = panel.current;
    if (!element) return;
    const reduced = !motion.enabled || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduced ? 0 : Math.min(.4, (open ? .32 : .18) / motion.speed);
    const tween = open ? gsap.fromTo(element,
      { opacity: 0, y: config.animation === 'elastic' ? -8 * motion.intensity : 0, scale: config.animation === 'elastic' ? .96 : 1 },
      { opacity: 1, y: 0, scale: 1, duration, delay: reduced ? 0 : motion.delay, repeat: !reduced && motion.repeat ? 1 : 0, repeatDelay: .08, ease: config.animation === 'elastic' ? 'back.out(1.2)' : 'power2.out' }) :
      gsap.to(element, { opacity: 0, y: -4 * motion.intensity, scale: config.animation === 'elastic' ? .98 : 1, duration, onComplete: () => setRendered(false) });
    return () => { tween.kill(); };
  }, [open, rendered, config.animation, motion.enabled, motion.speed, motion.intensity, motion.delay, motion.repeat]);
  const entries = useMemo(() => queue.map(item => ({
    id: item.id, title: item.title, description: item.artist, image: item.cover ? imageUrl(item.cover) : undefined, icon: <Disc3 size={18}/>,
    meta: <span className="music-list-meta">{state.trackId === item.id && state.playing && <AudioLines size={14} aria-label="正在播放"/>}
      <span>{(state.durations[item.id] ?? item.durationSeconds) ? musicTime(state.durations[item.id] ?? item.durationSeconds!) : '--:--'}</span></span>
  })), [queue, state.trackId, state.playing, state.durations, mediaBase]);
  const close = () => { setOpen(false); trigger.current?.focus(); };
  const activeLyric = track?.lyrics.reduce((active, line, index) => line.time <= state.time ? index : active, -1);
  const embedded = track?.source === 'embed';
  useEffect(() => {
    const container = lyricWindow.current, active = container?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!container || !active || embedded) return;
    const top = active.offsetTop - container.offsetTop - (container.clientHeight - active.clientHeight) / 2;
    container.scrollTo({ top: Math.max(0, top), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [activeLyric, track?.id, rendered, embedded]);
  return <div ref={anchor} className={`music-anchor ${preview ? 'music-preview-anchor' : ''}`} data-mini-player data-playing={state.playing}>
    <div className="mini-player live-mini">
      <button ref={trigger} className="mini-launch" aria-label={open ? '收起音乐播放器' : '展开音乐播放器'} aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}>
        {track?.cover ? <img className="mini-cover" data-mini-cover src={imageUrl(track.cover)} alt={track.title + ' 封面'}/> : <Disc3 size={20} strokeWidth={1.5}/>}
        <span className="track-name" lang="en">{track?.title ?? '音乐'}</span><ChevronDown className={open ? 'mini-chevron expanded' : 'mini-chevron'} size={13} strokeWidth={1.5}/>
      </button>
      <button className="mini-toggle" aria-label={state.playing ? '暂停音乐' : embedded ? '展开官方播放器' : '播放音乐'} disabled={!track}
        onClick={() => embedded ? setOpen(true) : player().toggle()}>{state.playing ? <Pause size={13} strokeWidth={1.5}/> : <Play size={13} strokeWidth={1.5}/>}</button>
      <span className="mini-progress" aria-hidden="true" style={{ transform: `scaleX(${state.duration ? state.time / state.duration : 0})` }}/>
    </div>
    {(rendered || (embedded && hasOpened)) && <div ref={panel} id={id} role="dialog" aria-label="音乐播放器" className="music-popover" hidden={!rendered} inert={!open} aria-hidden={!open} style={{
      '--player-width': `${config.width}px`, '--player-radius': `${config.radius}px`, '--player-cover': `${config.coverSize}px`
    } as CSSProperties}>
      <header className="music-popover-header"><ListMusic size={14} aria-hidden="true"/><button className="music-icon" aria-label="关闭音乐播放器" onClick={close}><X size={16}/></button></header>
      {track ? <><div className="music-current">{track.cover ? <img src={imageUrl(track.cover)} alt={track.title + ' 封面'}/> : <Disc3 size={36}/>}<div><strong>{track.title}</strong>{track.artist && <span>{track.artist}</span>}</div></div>
        {embedded ? <div className="music-official"><p>使用平台官方控件播放</p><iframe title={track.title + ' 官方音乐播放器'} src={track.embedUrl}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" referrerPolicy="strict-origin-when-cross-origin"/></div> : <>
          <ElasticSlider value={state.time} startingValue={0} maxValue={Math.max(state.duration, 1)} onChange={value => player().seek(value)} ariaLabel="播放进度"
            disabled={state.duration <= 0} motionEnabled={motion.enabled} valuePosition="none" leftIcon={null} rightIcon={null} thickness={config.slider.thickness} activeThickness={config.slider.activeThickness}
            maxStretch={config.slider.maxStretch} formatValue={musicTime} trackColor="var(--line)" rangeColor="var(--accent)"/>
          <div className="music-times"><span>{musicTime(state.time)}</span><span>{state.duration > 0 ? musicTime(state.duration) : '--:--'}</span></div>
          <div className="music-controls"><button className="music-icon" aria-label="随机播放" aria-pressed={state.shuffle} onClick={() => player().update({ shuffle: !state.shuffle })}><Shuffle size={15}/></button>
            <button className="music-icon" aria-label="上一首" onClick={() => player().next(-1)}><SkipBack size={18}/></button>
            <button className="music-icon primary-play" aria-label={state.playing ? '暂停' : '播放'} onClick={() => player().toggle()}>{state.playing ? <Pause size={19}/> : <Play size={19}/>}</button>
            <button className="music-icon" aria-label="下一首" onClick={() => player().next(1)}><SkipForward size={18}/></button>
            <button className="music-icon" aria-label={`循环模式：${state.repeat === 'one' ? '单曲循环' : state.repeat === 'all' ? '列表循环' : '不循环'}`}
              aria-pressed={state.repeat !== 'none'} onClick={() => player().update({ repeat: state.repeat === 'all' ? 'one' : state.repeat === 'one' ? 'none' : 'all' })}>{state.repeat === 'one' ? <Repeat1 size={15}/> : <Repeat size={15}/>}</button></div>
          <ElasticSlider className="music-volume" value={state.volume} startingValue={0} maxValue={1} onChange={value => player().volume(value)} ariaLabel="音量"
            valuePosition="none" motionEnabled={motion.enabled} leftIcon={<Volume1 size={14}/>} rightIcon={<Volume2 size={14}/>} thickness={config.slider.thickness} activeThickness={config.slider.activeThickness}
            maxStretch={config.slider.maxStretch} formatValue={value => `${Math.round(value * 100)}%`} trackColor="var(--line)" rangeColor="var(--muted)"/>
        </>}
        {track.lyrics.length > 0 && <div ref={lyricWindow} className="music-lyrics" aria-label="歌词">{track.lyrics.map((line, index) => <button key={index}
          className={!embedded && activeLyric === index ? 'active-lyric' : ''} aria-current={!embedded && activeLyric === index ? 'true' : undefined} disabled={embedded} onClick={() => player().seek(line.time)}>{line.text}</button>)}</div>}
      </> : <p className="music-no-tracks">{tracks.length ? '此队列暂无公开曲目' : '暂无公开曲目'}</p>}
      <AnimatedList items={entries} selectedIndex={queue.findIndex(item => item.id === state.trackId)} onItemSelect={(_item, index) => player().select(queue[index]!.id)}
        selectOnHover={false} enableArrowNavigation={false} frame={false} displayScrollbar={false} radius={config.list.radius} gap={config.list.gap} stagger={config.list.stagger}
        animation={!motion.enabled ? 'none' : 'pop'} width="100%" maxHeight={config.listMaxHeight} showGradients={false} className="music-animated-list"/>
      {state.error && <p className="music-error" role="alert">{state.error}</p>}
    </div>}
  </div>;
}
