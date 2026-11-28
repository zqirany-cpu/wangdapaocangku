import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { PauseIcon, PlayIcon, VolumeHighIcon, VolumeOffIcon } from '@hugeicons/core-free-icons';
import ElasticSlider from './ElasticSlider';
import './music-player.css';

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
function MusicPlayer({ audio }) {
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
  }, [audio]);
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
  return <div className="studio-player">
    <div className="player-row">
      <button className="player-control player-toggle" type="button" aria-label={paused ? '播放音乐' : '暂停音乐'} onClick={toggle}>
        <HugeiconsIcon icon={paused ? PlayIcon : PauseIcon} size={18} strokeWidth={1.75} />
      </button>
      <ElasticSlider className="player-seek" value={position} maxValue={duration === null ? 1 : duration}
        onChange={seek} disabled={duration === null} ariaLabel="播放进度" formatValue={clock}
        leftIcon={<span className="player-time">{clock(position)}</span>}
        rightIcon={<span className="player-time">{duration === null ? '--:--' : clock(duration)}</span>}
        valuePosition="bubble" thickness={4} activeThickness={8} maxStretch={18} />
    </div>
    <div className="player-row player-volume">
      <button className="player-control player-mute" type="button" aria-label={muted ? '取消静音' : '静音'} aria-pressed={muted} onClick={() => { audio.muted = !audio.muted; }}>
        <HugeiconsIcon icon={muted || volume === 0 ? VolumeOffIcon : VolumeHighIcon} size={19} strokeWidth={1.75} />
      </button>
      <ElasticSlider className="player-volume-slider" value={muted ? 0 : volume * 100} onChange={changeVolume}
        ariaLabel="音量" formatValue={value => `${Math.round(value)}%`} valuePosition="bubble"
        leftIcon={null} thickness={5} activeThickness={10} maxStretch={18} />
      <output className="player-volume-value" aria-hidden="true">{muted ? 0 : Math.round(volume * 100)}%</output>
    </div>
    {error !== null && <span className="player-error" role="alert">{error}</span>}
  </div>;
}

window.mountMusicPlayer = function (container, audio) {
  const root = createRoot(container);
  flushSync(() => root.render(<MusicPlayer audio={audio} />));
};
