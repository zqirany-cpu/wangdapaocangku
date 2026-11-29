import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, MusicNote01Icon, NextIcon, PauseIcon, PlayIcon, PreviousIcon, VolumeHighIcon, VolumeLowIcon } from '@hugeicons/core-free-icons';
import ElasticSlider from './ElasticSlider';
import AnimatedList from './AnimatedList';
import './music-player.css';

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
function MusicPlayer({ audio, dock, getTrack, getTracks, onSkip, onChoose }) {
  const [collapsed, setCollapsed] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [listMounted, setListMounted] = useState(false);
  const [tracks] = useState(getTracks);
  useEffect(() => {
    if (listOpen) return;
    const timer = setTimeout(() => setListMounted(false), window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160);
    return () => clearTimeout(timer);
  }, [listOpen]);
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
    <button className="player-edge-toggle" type="button" aria-label={collapsed ? '展开播放器' : '收起播放器'} aria-expanded={!collapsed} aria-controls="player-details" onClick={() => { setCollapsed(!collapsed); setListOpen(false); }}>
      <HugeiconsIcon icon={collapsed ? MusicNote01Icon : ArrowRight01Icon} size={19} />
      <span className="player-edge-label">{collapsed ? '展开播放器' : '收起播放器'}</span>
    </button>
    <div className="studio-player" id="player-details" inert={collapsed} aria-hidden={collapsed}>
    <button className="player-artwork" type="button" aria-label={listOpen ? '收起音乐列表' : '展开音乐列表'} title={listOpen ? '收起音乐列表' : '展开音乐列表'} aria-expanded={listOpen} aria-controls={listMounted ? 'player-playlist' : undefined} onClick={() => { setListMounted(true); setListOpen(!listOpen); }}>
      <img key={track.cover} src={track.cover} alt={`${track.title} 专辑封面`} />
    </button>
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
    {listMounted && <div id="player-playlist" className={`player-playlist${listOpen ? '' : ' is-closing'}`} inert={!listOpen} aria-hidden={!listOpen} onKeyDown={event => {
      if (event.key === 'Escape') { setListOpen(false); dock.querySelector('.player-artwork').focus(); }
    }}>
      <div className="player-playlist-heading"><span>我的音乐</span><small>示例歌单</small></div>
      <AnimatedList items={playlistItems} onItemSelect={(_, index) => onChoose(index)}
        animation="slide" theme="light" radius={18} gap={6} stagger={0.04} fadeSize={16} showGradients={false}
        style={{
          '--al-frame': '#eeedf8', '--al-frame-edge': '#ddddf0', '--al-frame-highlight': '#ffffffb3',
          '--al-frame-shadow': '0 4px 12px #6366f108',
          '--al-tile': 'linear-gradient(160deg, #ffffff, #f7f6fd)',
          '--al-tile-edge': '#e0e0f0', '--al-tile-shadow': '0 3px 8px #6366f10a',
          '--al-well': '#e6e5f5', '--al-ink': 'var(--player-ink)', '--al-muted': 'var(--player-muted)',
          '--al-thumb': '#c5c4e6', '--al-accent': 'var(--player-accent)',
          '--al-ring': '#a6a4df', '--al-ring-fill': '#8e8cdd08'
        }}
        initialSelectedIndex={track.index} selectedIndex={track.index} selectOnHover={false} width="100%"
        maxHeight="min(280px, 38dvh)" ariaLabel="音乐列表，使用上下方向键选曲，回车播放" />
    </div>}
  </div></>;
}

window.mountMusicPlayer = function (container, audio, controls) {
  audio.volume = 0.5;
  const root = createRoot(container);
  flushSync(() => root.render(<MusicPlayer audio={audio} dock={container.closest('.playback')} {...controls} />));
};
