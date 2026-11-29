import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon, NextIcon, PauseIcon, PlayIcon, PreviousIcon, VolumeHighIcon, VolumeLowIcon } from '@hugeicons/core-free-icons';
import ElasticSlider from './ElasticSlider';
import AnimatedList from './AnimatedList';
import './music-player.css';

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
function MusicPlayer({ audio, dock, getTrack, getTracks, onSkip, onChoose }) {
  const [collapsed, setCollapsed] = useState(true);
  const [tracks] = useState(getTracks);
  const panelRef = useRef(null), surfaceRef = useRef(null), coverRef = useRef(null), slotRef = useRef(null), contentRef = useRef(null);
  const expandedRef = useRef(false), animationsRef = useRef([]), generationRef = useRef(0);
  const setExpanded = useCallback((expanded, instant = false) => {
    if (dock.hidden) return;
    const generation = ++generationRef.current;
    animationsRef.current.forEach(animation => animation.stop());
    animationsRef.current = [];
    expandedRef.current = expanded; setCollapsed(!expanded);
    dock.classList.toggle('is-collapsed', !expanded);
    const panel = panelRef.current, surface = surfaceRef.current, cover = coverRef.current, content = contentRef.current;
    const anchor = dock.getBoundingClientRect(), bounds = panel.getBoundingClientRect(), slot = slotRef.current.getBoundingClientRect();
    const closedSurface = `scale(${anchor.width / bounds.width},${anchor.height / bounds.height})`;
    const coverTarget = expanded ? `translate(${slot.left - anchor.left}px,${slot.top - anchor.top}px) scale(${slot.width / anchor.width})` : 'translate(0px,0px) scale(1)';
    const surfaceTarget = expanded ? 'scale(1,1)' : closedSurface;
    if (instant || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      surface.style.transform = surfaceTarget; surface.style.opacity = expanded ? '1' : '0';
      content.style.opacity = expanded ? '1' : '0'; cover.style.transform = coverTarget;
      panel.style.visibility = expanded ? 'visible' : 'hidden';
      return;
    }
    if (panel.style.visibility !== 'visible') { surface.style.transform = closedSurface; surface.style.opacity = '0'; content.style.opacity = '0'; }
    panel.style.visibility = 'visible';
    const transition = { duration: .32, ease: [.22, 1, .36, 1] };
    const shape = window.Motion.animate(surface, { transform: [getComputedStyle(surface).transform, surfaceTarget], opacity: [Number(getComputedStyle(surface).opacity), expanded ? 1 : 0] }, transition);
    animationsRef.current = [shape,
      window.Motion.animate(cover, { transform: [getComputedStyle(cover).transform, coverTarget] }, transition),
      window.Motion.animate(content, { opacity: [Number(getComputedStyle(content).opacity), expanded ? 1 : 0] }, { duration: .14, delay: expanded ? .08 : 0 })
    ];
    shape.then(() => { if (generation === generationRef.current && !expandedRef.current) panel.style.visibility = 'hidden'; });
  }, [dock]);
  useEffect(() => {
    const observer = new ResizeObserver(() => setExpanded(expandedRef.current, true));
    observer.observe(panelRef.current);
    return () => { observer.disconnect(); animationsRef.current.forEach(animation => animation.stop()); };
  }, [setExpanded]);
  useEffect(() => {
    if (collapsed) return;
    const dismiss = event => {
      if (!dock.hidden && event.button === 0 && !event.composedPath().includes(dock)) setExpanded(false);
    };
    document.addEventListener('pointerdown', dismiss, true);
    return () => document.removeEventListener('pointerdown', dismiss, true);
  }, [collapsed, dock, setExpanded]);
  useEffect(() => { dock.classList.toggle('is-collapsed', collapsed); }, [collapsed, dock]);
  const [track, setTrack] = useState(getTrack);
  const [paused, setPaused] = useState(audio.paused);
  const [position, setPosition] = useState(audio.currentTime);
  const [duration, setDuration] = useState(null);
  const [volume, setVolume] = useState(audio.volume);
  const [muted, setMuted] = useState(audio.muted);
  const [error, setError] = useState(null);
  const playlistItems = useMemo(() => tracks.map(item => ({ ...item, meta: item.id === track.index ? (paused ? '已暂停' : '播放中') : undefined })), [tracks, track.index, paused]);
  useEffect(() => {
    const sync = () => {
      setPaused(audio.paused); setPosition(audio.currentTime);
      setDuration(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null);
      setVolume(audio.volume); setMuted(audio.muted);
      setTrack(getTrack());
    };
    const failure = () => setError('音频未能播放，请重试');
    const clearError = () => setError(null);
    const events = ['timeupdate', 'loadedmetadata', 'durationchange', 'play', 'pause', 'ended', 'seeking', 'seeked', 'volumechange', 'emptied'];
    events.forEach(name => audio.addEventListener(name, sync));
    audio.addEventListener('error', failure); audio.addEventListener('loadstart', clearError); audio.addEventListener('playing', clearError);
    sync();
    return () => {
      events.forEach(name => audio.removeEventListener(name, sync));
      audio.removeEventListener('error', failure); audio.removeEventListener('loadstart', clearError); audio.removeEventListener('playing', clearError);
    };
  }, [audio, getTrack]);
  async function toggle() {
    if (!audio.paused && !audio.ended) { audio.pause(); return; }
    setError(null);
    if (!audio.getAttribute('src')) { setError('请先选择一首音乐'); return; }
    if (audio.error) audio.load();
    if (audio.ended) audio.currentTime = 0;
    try { await audio.play(); }
    catch (failure) { if (failure.name !== 'AbortError') setError('暂时无法播放，请再点一次'); }
  }
  function seek(value) { audio.currentTime = value; setPosition(value); }
  function changeVolume(value) {
    audio.volume = value / 100; audio.muted = false;
    setVolume(value / 100); setMuted(false);
  }
  return <>
    <button ref={coverRef} className="player-cover-toggle" type="button" aria-label={collapsed ? `展开播放器：${track.title}` : '收起播放器：专辑封面'} aria-expanded={!collapsed} aria-controls="player-details" onClick={() => setExpanded(!expandedRef.current)}>
      <img key={track.cover} src={track.cover} alt={`${track.title} 专辑封面`} />
    </button>
    <div ref={panelRef} className="player-panel" id="player-details" inert={collapsed} aria-hidden={collapsed} onKeyDown={event => {
      if (event.key === 'Escape') { setExpanded(false); coverRef.current.focus(); }
    }}>
    <div ref={surfaceRef} className="player-surface" aria-hidden="true" />
    <div ref={contentRef} className="studio-player">
    <div ref={slotRef} className="player-artwork" aria-hidden="true" />
    <button className="player-close" type="button" aria-label="收起播放器" onClick={() => { setExpanded(false); coverRef.current.focus(); }}><HugeiconsIcon icon={Cancel01Icon} size={17} /></button>
    <div className="player-content">
      <div className="player-info" aria-live="polite" aria-atomic="true">
        <strong className="player-title">{track.title}</strong>
        <span className="player-artist">{track.artist}</span>
      </div>
      <ElasticSlider className="player-seek" value={position} maxValue={duration === null ? 1 : duration}
        onChange={seek} disabled={duration === null} ariaLabel="播放进度" formatValue={clock}
        leftIcon={null} rightIcon={null} valuePosition="none" thickness={5} activeThickness={7}
        trackColor="var(--player-track)" rangeColor="var(--player-accent)" restOpacity={1} maxStretch={18} bounce={0.65} />
      <div className="player-times" aria-hidden="true">
        <span>{clock(position)}</span>
        <span>{duration === null ? '--:--' : `−${clock(duration - position)}`}</span>
      </div>
      <div className="player-bottom">
        <div className="player-transport">
          <button className="player-control" type="button" aria-label="上一首" onClick={() => onSkip(-1)}>
            <HugeiconsIcon icon={PreviousIcon} size={23} strokeWidth={1.8} />
          </button>
          <button className="player-control player-toggle" type="button" aria-label={paused ? '播放音乐' : '暂停音乐'} onClick={toggle}>
            <HugeiconsIcon icon={paused ? PlayIcon : PauseIcon} size={25} strokeWidth={1.8} />
          </button>
          <button className="player-control" type="button" aria-label="下一首" onClick={() => onSkip(1)}>
            <HugeiconsIcon icon={NextIcon} size={23} strokeWidth={1.8} />
          </button>
        </div>
        <ElasticSlider className="player-volume-slider" defaultValue={50} value={muted ? 0 : volume * 100}
          leftIcon={<HugeiconsIcon icon={VolumeLowIcon} size={19} />}
          rightIcon={<HugeiconsIcon icon={VolumeHighIcon} size={19} />}
          onChange={changeVolume} bounce={0.65} ariaLabel="音量" valuePosition="none"
          thickness={5} activeThickness={7} maxStretch={16} restOpacity={1}
          trackColor="var(--player-track)" rangeColor="var(--player-accent)" iconColor="var(--player-muted)" />
      </div>
    </div>
    {error !== null && <span className="player-error" role="alert">{error}</span>}
    <div id="player-playlist" className="player-playlist">
      <AnimatedList items={playlistItems} onItemSelect={(_, index) => onChoose(index)}
        animation="slide" theme="light" frame={false} radius={18} gap={6} stagger={0.04} fadeSize={16} showGradients={false}
        enableArrowNavigation={!collapsed}
        style={{
          '--al-tile': 'linear-gradient(160deg, #ffffff, #f7f6fd)',
          '--al-tile-edge': '#e0e0f0', '--al-tile-shadow': '0 3px 8px #6366f10a',
          '--al-well': '#e6e5f5', '--al-ink': 'var(--player-ink)', '--al-muted': 'var(--player-muted)',
          '--al-thumb': '#c5c4e6', '--al-accent': 'var(--player-accent)',
          '--al-ring': '#a6a4df', '--al-ring-fill': '#8e8cdd08'
        }}
        initialSelectedIndex={track.index} selectedIndex={track.index} selectOnHover={false} width="100%"
        maxHeight="min(280px, 38dvh, max(70px, calc(100dvh - 290px)))" ariaLabel="音乐列表，使用上下方向键选曲，回车播放" />
    </div>
  </div></div></>;
}

window.mountMusicPlayer = function (container, audio, controls) {
  audio.volume = 0.5;
  const root = createRoot(container);
  flushSync(() => root.render(<MusicPlayer audio={audio} dock={container.closest('.playback')} {...controls} />));
};
