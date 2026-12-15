import { useEffect, useState, type CSSProperties } from 'react';
import type { ExperienceConfig, MusicAlbum, Profile, ScheduleMonth, SocialLink, Track, Weather } from '@folio/shared';
import HomeIntro from '../../site/src/components/HomeIntro';
import Telegram from '../../site/src/components/Telegram';
import SocialLinks from '../../site/src/components/SocialLinks';
import WeatherWidget from '../../site/src/components/WeatherWidget';
import AvailabilityStrip from '../../site/src/components/AvailabilityStrip';
import { currentMonth } from '../../site/src/lib/planner';
import './editor.css';

type PreviewData = { profile: Profile | null; musicAlbums: MusicAlbum[]; music: Track[]; socials: SocialLink[]; weather: Weather | null; schedule: ScheduleMonth[] };
async function read(path: string) {
  const response = await fetch(path);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data.records;
}
export function IntroLivePreview({ value, profileOverride }: { value: ExperienceConfig; profileOverride?: Profile }) {
  const [data, setData] = useState<PreviewData>();
  const [error, setError] = useState('');
  const [revision, replay] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([read('/api/modules/profile'), read('/api/modules/musicAlbums'), read('/api/modules/music'), read('/api/modules/socials'), read('/api/modules/weather'), read('/api/modules/schedule')])
      .then(([profile, musicAlbums, music, socials, weather, schedule]) => { if (active) setData({ profile, musicAlbums, music, socials, weather, schedule }); })
      .catch((failure: Error) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, []);
  if (!data) return <p role="status">{error || '正在读取真实资料与唱片数据…'}</p>;
  const profile = profileOverride === undefined ? data.profile : profileOverride;
  if (!profile) return <p>请先在<a href="#profile">个人资料</a>中创建站主信息。</p>;
  const avatarRadius = profile.avatarShape === 'circle' ? '50%' : profile.avatarShape === 'square' ? '0' : profile.avatarRadius + 'px';
  return <section className="intro-settings-preview">
    <div className="edit-toolbar"><h2>未保存设置实时预览</h2><button type="button" onClick={() => replay(previous => previous + 1)}>重新预览</button><a href="#profile">修改头像和姓名</a></div>
    <div className="intro-preview" key={revision}>
      <section className="profile-sheet immersive-profile" data-home-profile data-phase="entered" data-intro-layout={value.intro.layout} style={{ '--intro-avatar-size': value.intro.avatarSize + 'px', '--avatar-radius': avatarRadius } as CSSProperties}>
        <div className="profile-band"><div className="identity-aside">
          <img data-shared-avatar className="portrait" src={'/api/editor/media/' + encodeURIComponent(profile.avatar)} alt={profile.name + '的头像'}/>
          <SocialLinks links={data.socials.filter(link => link.status === 'published')} mediaUrl={file => '/api/editor/media/' + encodeURIComponent(file)}/>
          {data.weather && <div data-profile-detail><WeatherWidget config={data.weather}/></div>}
        </div><div className="profile-copy"><div className="identity-line" data-shared-name-group><h1 data-shared-name>{profile.name}</h1><p data-shared-name className="english-name">{profile.englishName}</p></div>
          {profile.introduction && <div data-profile-detail><Telegram text={profile.introduction} config={value.motion.telegram} introDelay={value.intro.duration / value.motion.intro.speed * .4}/></div>}
          <div className="profile-planner" data-profile-detail><AvailabilityStrip initialMonth={currentMonth()} records={data.schedule.filter(row => row.status === 'published').map(row => ({ month: row.month, firstStatus: row.firstStatus === undefined ? 'unset' : row.firstStatus, secondStatus: row.secondStatus === undefined ? 'unset' : row.secondStatus }))} styleConfig={value.schedule}/></div>
        </div><HomeIntro config={value} albums={data.musicAlbums} tracks={data.music} preview mediaUrl={file => '/api/editor/media/' + encodeURIComponent(file)}/></div>
      </section>
    </div>
  </section>;
}
export default function IntroSettings({ value, onChange }: { value: ExperienceConfig; onChange: (value: ExperienceConfig) => void }) {
  const update = (change: Partial<ExperienceConfig['intro']>) => onChange({ ...value, intro: { ...value.intro, ...change } });
  return <div className="editor-form"><div className="edit-fields">
    <label className="inline"><input type="checkbox" checked={value.intro.enabled} onChange={event => update({ enabled: event.target.checked })}/>启用首页开场</label>
    <label>初始头像大小<input type="number" min="160" max="360" value={value.intro.avatarSize} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) update({ avatarSize: event.target.valueAsNumber }); }}/></label>
    <label>欢迎布局<select value={value.intro.layout} onChange={event => update({ layout: event.target.value as 'split' | 'centered' })}><option value="split">左右分区</option><option value="centered">向中央收拢</option></select></label>
    <label className="inline"><input type="checkbox" checked={value.intro.showShelf} onChange={event => update({ showShelf: event.target.checked })}/>显示音乐唱片架</label>
    <label>静音入口文字<input value={value.intro.silentLabel} maxLength={40} onChange={event => update({ silentLabel: event.target.value })}/></label>
    <label>进入过渡时长 秒<input type="number" min="1.5" max="2.5" step="0.1" value={value.intro.duration} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) update({ duration: event.target.valueAsNumber }); }}/></label>
    <label>重复规则<select value={value.intro.replay} onChange={event => update({ replay: event.target.value as ExperienceConfig['intro']['replay'] })}><option value="session">每次会话一次</option><option value="always">每次返回首页</option><option value="never">直接进入首页</option></select></label>
  </div><p>头像、中文名和英文名共用个人资料，不另存一套身份。</p><IntroLivePreview value={value}/></div>;
}
