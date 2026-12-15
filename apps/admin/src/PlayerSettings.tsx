import { useEffect, useState } from 'react';
import type { ExperienceConfig, PlayerConfig, Track } from '@folio/shared';
import MusicPlayer from '../../site/src/components/MusicPlayer';
import './music-editor.css';

export default function PlayerSettings({ value, onChange }: { value: ExperienceConfig; onChange: (value: ExperienceConfig) => void }) {
  const [tracks, setTracks] = useState<Track[]>([]), [message, setMessage] = useState('');
  const config = value.player;
  const patch = (next: Partial<PlayerConfig>) => onChange({ ...value, player: { ...config, ...next } });
  useEffect(() => {
    let active = true;
    fetch('/api/modules/music').then(async response => { const body = await response.json(); if (!response.ok) throw new Error(body.error); return body.records; })
      .then(music => { if (active) setTracks(music); }).catch(error => { if (active) setMessage(String(error)); });
    return () => { active = false; };
  }, []);
  return <div className="music-settings"><div className="music-settings-fields music-field-grid">
    {([{ key: 'width', label: '窗口宽度', min: 320, max: 380, step: 1 }, { key: 'coverSize', label: '封面尺寸', min: 32, max: 72, step: 1 },
      { key: 'listMaxHeight', label: '列表最大高度', min: 120, max: 400, step: 1 }, { key: 'radius', label: '窗口圆角', min: 6, max: 24, step: 1 },
      { key: 'defaultVolume', label: '默认音量', min: 0, max: 1, step: .05 }] as const).map(field => <label key={field.key}>{field.label}<input type="number" min={field.min} max={field.max} step={field.step}
        value={config[field.key]} onChange={event => { if (event.target.value !== '') patch({ [field.key]: Number(event.target.value) }); }}/></label>)}
    <label>展开动画<select value={config.animation} onChange={event => patch({ animation: event.target.value as PlayerConfig['animation'] })}><option value="elastic">弹性展开</option><option value="fade">淡入</option></select></label>
    <label>默认循环<select value={config.repeat} onChange={event => patch({ repeat: event.target.value as PlayerConfig['repeat'] })}><option value="all">列表循环</option><option value="one">单曲循环</option><option value="none">不循环</option></select></label>
    <label>默认随机<select value={String(config.shuffle)} onChange={event => patch({ shuffle: event.target.value === 'true' })}><option value="false">关闭</option><option value="true">开启</option></select></label>
    {([{ key: 'maxStretch', label: '滑块最大拉伸', min: 0, max: 20 }, { key: 'thickness', label: '滑块厚度', min: 2, max: 8 }, { key: 'activeThickness', label: '活动滑块厚度', min: 4, max: 12 }] as const).map(field =>
      <label key={field.key}>{field.label}<input type="number" min={field.min} max={field.max} value={config.slider[field.key]} onChange={event => { if (event.target.value !== '') patch({ slider: { ...config.slider, [field.key]: Number(event.target.value) } }); }}/></label>)}
    {([{ key: 'radius', label: '列表圆角', min: 0, max: 24, step: 1 }, { key: 'gap', label: '列表间距', min: 0, max: 12, step: 1 }, { key: 'stagger', label: '列表入场间隔', min: 0, max: .1, step: .01 }] as const).map(field =>
      <label key={field.key}>{field.label}<input type="number" min={field.min} max={field.max} step={field.step} value={config.list[field.key]} onChange={event => { if (event.target.value !== '') patch({ list: { ...config.list, [field.key]: Number(event.target.value) } }); }}/></label>)}
  </div><section className="music-settings-preview"><h3>真实播放器预览</h3><p>使用当前曲库，预览音频独立于访客播放状态</p>{message && <p role="status">{message}</p>}
    <MusicPlayer key={`${config.defaultVolume}-${config.shuffle}-${config.repeat}`} tracks={tracks} config={config} motion={value.motion.player} preview mediaBase="/api/editor/media/"/>
  </section></div>;
}
