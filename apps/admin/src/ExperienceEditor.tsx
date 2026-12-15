import { useState } from 'react'
import { defaultExperience, motionKeys, motionLabels, type ExperienceConfig } from '@folio/shared'
import AvailabilityStrip from '../../site/src/components/AvailabilityStrip'
import { currentMonth } from '../../site/src/lib/planner'
import { useModule } from './editor-api'
import IntroSettings from './IntroSettings'
import PlayerSettings from './PlayerSettings'
import MotionSettings from './MotionSettings'
import NavigationSettings from './NavigationSettings'
import './experience.css'

const panels = { intro: '首页开场', player: '悬浮播放器', motion: '分组动效', pinboard: '访客互动', schedule: '排期外观', navigation: '导航行为' } as const
export default function ExperienceEditor() {
  const editor = useModule<ExperienceConfig>('experience')
  const [panel, setPanel] = useState<keyof typeof panels>('intro')
  if (!editor.value) return <p role="status">{editor.message}</p>
  const value = editor.value
  const update = (next: ExperienceConfig) => editor.setValue(next)
  return <section className="experience-editor editor-form">
    <div className="experience-tabs" role="tablist" aria-label="体验管理分组">{Object.entries(panels).map(([id, label]) => <button key={id} role="tab" aria-selected={panel === id} onClick={() => setPanel(id as keyof typeof panels)}>{label}</button>)}</div>
    <div role="tabpanel" aria-label={panels[panel]}>
      {panel === 'intro' && <IntroSettings value={value} onChange={update}/>}
      {panel === 'player' && <PlayerSettings value={value} onChange={update}/>}
      {panel === 'motion' && <MotionSettings value={value} onChange={update}/>}
      {panel === 'navigation' && <NavigationSettings value={value.navigation} onChange={navigation => update({ ...value, navigation })}/>}
      {panel === 'pinboard' && <div className="edit-card"><h2>访客临时拖动</h2><p>只影响访客当前页面，不修改管理员保存的内容、尺寸、角度或图层。</p>{([['enabled', '允许访客拖动物品'], ['text', '文字便签'], ['image', '图片便签'], ['magnet', '冰箱贴']] as const).map(([key, label]) => <label className="inline" key={key}><input type="checkbox" checked={value.pinboard[key]} onChange={event => update({ ...value, pinboard: { ...value.pinboard, [key]: event.target.checked } })}/>{label}</label>)}<p>可在<a href="#notes">灵感板可视化编辑器</a>的访客预览中检查。</p></div>}
      {panel === 'schedule' && <div className="edit-card"><h2>轻量月份卡片</h2><div className="edit-fields"><label>月份背景<input type="color" value={value.schedule.monthBackground} onChange={event => update({ ...value, schedule: { ...value.schedule, monthBackground: event.target.value } })}/></label><label>状态条厚度 px<input type="number" min="4" max="8" value={value.schedule.barThickness} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) update({ ...value, schedule: { ...value.schedule, barThickness: event.target.valueAsNumber } }) }}/></label><label>卡片间距 px<input type="number" min="3" max="14" value={value.schedule.gap} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) update({ ...value, schedule: { ...value.schedule, gap: event.target.valueAsNumber } }) }}/></label></div><div className="editor-preview"><AvailabilityStrip initialMonth={currentMonth()} records={[{ month: currentMonth(), firstStatus: 'busy', secondStatus: 'free' }]} styleConfig={value.schedule}/></div><button onClick={() => update({ ...value, schedule: { ...defaultExperience.schedule } })}>恢复默认排期外观</button><p>这里只预览外观，实际状态仍在<a href="#schedule">半年排期</a>管理。</p></div>}
    </div>
    <div className="edit-toolbar experience-save"><button className="primary" disabled={editor.saving} onClick={() => void editor.save()}>{editor.saving ? '保存中' : '保存体验设置'}</button><p role="status">{editor.message}</p></div>
    <p className="experience-note">{panel === 'motion' && `共 ${motionKeys.length} 组动效，${motionLabels.telegram}可以单独关闭。`}</p>
  </section>
}
