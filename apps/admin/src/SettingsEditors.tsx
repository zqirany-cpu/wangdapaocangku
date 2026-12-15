import type { Background } from '@folio/shared'
import BackgroundEffects, { defaultEffects } from '../../site/src/components/BackgroundEffects'
import { upload, useModule } from './editor-api'
import './editor.css'

export function BackgroundEditor() {
  const { value, setValue, save, saving, message, setMessage } = useModule<Background>('background')
  if (!value) return <p role="status">{message}</p>
  const effects = value.effects ?? defaultEffects
  const update = (change: Partial<typeof effects>) => setValue({ ...value, effects: { ...effects, ...change } })
  return <div className="editor-form">
    <div className="edit-fields"><label className="inline"><input type="checkbox" checked={effects.enabled} onChange={event => update({ enabled: event.target.checked })}/>开启背景动效</label>
      <label>动效类型<select value={effects.type} onChange={event => update({ type: event.target.value as typeof effects.type })}><option value="drift">轻盈圆环</option><option value="dots">漂浮微点</option><option value="lines">流动细线</option></select></label>
      <label>强度 {effects.intensity}<input type="range" min="1" max="12" value={effects.intensity} onChange={event => update({ intensity: Number(event.target.value) })}/></label>
      <label>速度 {effects.speed}×<input type="range" min="0.25" max="3" step="0.25" value={effects.speed} onChange={event => update({ speed: Number(event.target.value) })}/></label>
      <label>页面底色<input type="color" value={value.color} onChange={event => setValue({ ...value, color: event.target.value })}/></label>
      <label>背景类型<select value={value.type} onChange={event => { if (event.target.value === 'solid') { const { image, ...rest } = value; setValue({ ...rest, type: 'solid' }) } else setMessage('选择背景图片后启用图片模式。') }}><option value="solid">纯色</option><option value="image">图片</option></select></label>
      <label>上传背景图片<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file).then(image => setValue({ ...value, type: 'image', image })).catch(error => setMessage(error.message)) }}/></label>
    </div>
    <section className="editor-preview" style={{ minHeight: 260, backgroundColor: value.color, backgroundImage: value.type === 'image' && value.image ? `url(/api/editor/media/${value.image})` : undefined, backgroundSize: 'cover' }}><BackgroundEffects config={effects} contained/><h2>动效实时预览</h2><p>此设置独立于灵感板背景</p></section>
    <div className="edit-toolbar"><button className="primary" disabled={saving} onClick={() => void save()}>保存外观</button><button onClick={() => setValue({ ...value, effects: { ...defaultEffects } })}>恢复默认动效</button><p role="status">{message}</p></div>
  </div>
}
