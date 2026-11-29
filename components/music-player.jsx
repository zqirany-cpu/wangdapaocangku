import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, MusicNote01Icon, NextIcon, PauseIcon, PlayIcon, PreviousIcon, VolumeHighIcon, VolumeLowIcon } from '@hugeicons/core-free-icons';
import ElasticSlider from './ElasticSlider';
import './music-player.css';

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
function MusicPlayer({ audio, dock, getTrack, onSkip, onChoose }) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => { dock.classList.toggle('is-collapsed', collapsed); }, [collapsed, dock]);
  const [track, setTrack] = useState(getTrack);
  const [paused, setPaused] = useState(audio.paused);
  const [position, setPosition] = useState(audio.currentTime);
  const [duration, setDuration] = useState(null);
  const [volume, setVolume] = useState(audio.volume);
  const [muted, setMuted] = useState(audio.muted);
  const [error, setError] = useState(null);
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
    <button className="player-edge-toggle" type="button" aria-label={collapsed ? '展开播放器' : '收起播放器'} aria-expanded={!collapsed} aria-controls="player-details" onClick={() => setCollapsed(!collapsed)}>
      <HugeiconsIcon icon={collapsed ? MusicNote01Icon : ArrowRight01Icon} size={19} />
      <span className="player-edge-label">{collapsed ? '展开播放器' : '收起播放器'}</span>
    </button>
    <div className="studio-player" id="player-details" inert={collapsed} aria-hidden={collapsed}>
    <button className="player-artwork" type="button" aria-label="重新选择音乐" title="重新选择音乐" onClick={onChoose}>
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
        trackColor="#e5e7fa" rangeColor="#6366f1" restOpacity={1} maxStretch={18} bounce={0.65} />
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
          trackColor="#e5e7fa" rangeColor="#8183e8" iconColor="#737a98" />
      </div>
    </div>
    {error !== null && <span className="player-error" role="alert">{error}</span>}
  </div></>;
}

window.mountMusicPlayer = function (container, audio, controls) {
  audio.volume = 0.5;
  const root = createRoot(container);
  flushSync(() => root.render(<MusicPlayer audio={audio} dock={container.closest('.playback')} {...controls} />));
};
