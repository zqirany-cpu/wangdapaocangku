import { useEffect, useRef, useState } from 'react'
import { BookOpen, Camera, GitFork, Mail, Music2, Sparkles } from 'lucide-react'
import { defaultExperience, motionKeys, motionLabels, defaultBoard, type ExperienceConfig, type PublicContent } from '@folio/shared'
import { animateEntrance } from '../../site/src/lib/entrance-motion'
import WeatherWidget from '../../site/src/components/WeatherWidget'
import BoardCanvas from '../../site/src/components/BoardCanvas'
import AlbumPhotos from '../../site/src/components/AlbumPhotos'
import AvailabilityStrip from '../../site/src/components/AvailabilityStrip'
import { currentMonth } from '../../site/src/lib/planner'
import { IntroLivePreview } from './IntroSettings'
import { request } from './editor-api'

export default function MotionSettings({ value, onChange }: { value: ExperienceConfig; onChange: (value: ExperienceConfig) => void }) {
  const [group, setGroup] = useState<typeof motionKeys[number]>('intro')
  const [content, setContent] = useState<PublicContent>()
  const [message, setMessage] = useState('')
  const [revision, replay] = useState(0)
  const preview = useRef<HTMLDivElement>(null)
  const setting = value.motion[group]
  useEffect(() => {
    const controller = new AbortController()
    request<PublicContent>('/api/editor/preview-content', { signal: controller.signal }).then(setContent).catch(error => { if (!controller.signal.aborted) setMessage(error.message) })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    if (!preview.current) return
    const elements = Array.from(preview.current.querySelectorAll('[data-motion-preview-item]'))
    const timeline = animateEntrance(elements, setting)
    return () => { timeline.kill(); timeline.revert() }
  }, [setting, group, content, revision])
  const patch = (next: Partial<typeof setting>) => onChange({ ...value, motion: { ...value.motion, [group]: { ...setting, ...next } } })
  const introGroup = ['intro', 'avatar', 'name', 'album', 'telegram'].includes(group)
  const media = (file: string) => '/api/editor/media/' + encodeURIComponent(file)
  return <div className="motion-controls">
    <label>动效分组<select value={group} onChange={event => setGroup(event.target.value as typeof group)}>{motionKeys.map(key => <option key={key} value={key}>{motionLabels[key]}</option>)}</select></label>
    <div className="edit-fields">
      <label className="inline"><input type="checkbox" checked={setting.enabled} onChange={event => patch({ enabled: event.target.checked })}/>启用{motionLabels[group]}动画</label>
      <label>播放速度 {setting.speed}×<input type="range" min="0.25" max="3" step="0.25" value={setting.speed} onChange={event => patch({ speed: Number(event.target.value) })}/></label>
      <label>强度 {setting.intensity}<input type="range" min="0" max="2" step="0.1" value={setting.intensity} onChange={event => patch({ intensity: Number(event.target.value) })}/></label>
      <label>延迟 {setting.delay}s<input type="range" min="0" max="2" step="0.1" value={setting.delay} onChange={event => patch({ delay: Number(event.target.value) })}/></label>
      {['telegram', 'board', 'photos', 'articles', 'player'].includes(group) && <label className="inline"><input type="checkbox" checked={setting.repeat} onChange={event => patch({ repeat: event.target.checked })}/>再次触发时重播</label>}
    </div>
    <div className="edit-toolbar"><button onClick={() => onChange({ ...value, motion: { ...value.motion, [group]: { ...defaultExperience.motion[group] } } })}>恢复本组默认参数</button><button onClick={() => replay(number => number + 1)}>重新预览</button></div>
    {introGroup ? <IntroLivePreview key={revision} value={value}/> : <div className="motion-preview" ref={preview}>
      {!content ? <p role="status">{message || '正在载入预览内容'}</p> : group === 'weather' ? <div data-motion-preview-item>{content.weather ? <WeatherWidget config={content.weather}/> : <p>尚未设置天气</p>}</div> :
        group === 'schedule' ? <div data-motion-preview-item><AvailabilityStrip records={content.schedule.map(item => ({ month: item.month, firstStatus: item.firstStatus ?? 'unset', secondStatus: item.secondStatus ?? 'unset' }))} initialMonth={currentMonth()} styleConfig={value.schedule}/></div> :
        group === 'board' ? <div data-motion-preview-item><BoardCanvas notes={content.notes} board={content.components.board ?? defaultBoard} mediaBase="/api/editor/media/" interactions={value.pinboard}/></div> :
        group === 'photos' ? <div data-motion-preview-item><AlbumPhotos albums={content.albums} photos={content.photos} mediaUrl={media}/></div> :
        group === 'articles' ? <div>{content.articles.map(article => <div className="motion-article" data-motion-preview-item key={article.id}>{article.cover && <img src={media(article.cover)} alt=""/>}<span>{article.title}<small>{article.date}</small></span></div>)}</div> :
        <div className="motion-preview-items">{(group === 'social' ? [GitFork, Mail] : [Music2, Camera, BookOpen, Sparkles]).map((Icon, index) => <span data-motion-preview-item key={index}><Icon size={24}/></span>)}</div>}
    </div>}
    <p>预览与前台共用入场引擎。关闭动画或系统减少动态效果时，内容直接完整显示。开场时长在首页开场中设置。</p>
  </div>
}
