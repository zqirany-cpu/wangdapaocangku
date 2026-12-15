import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { createLanyardConfig, type DeskConfig, type LanyardAvatar, type LanyardConfig, type LanyardFace, type LanyardText, type Profile, type SocialLink } from '@folio/shared'
import { drawLanyardFace, lanyardTextLayout, type LanyardSide } from '../../site/src/lib/lanyard-card'
import { request, upload, useModule } from './editor-api'
import './editor.css'
import './lanyard-editor.css'

const mediaUrl = (filename: string) => '/api/editor/media/' + encodeURIComponent(filename)
const percent = (value: number) => Math.round(value * 10000) / 100
const bound = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

type NumberControl = { label: string; value: number; min: number; max: number; step?: number; slider?: boolean; onChange: (value: number) => void }
function NumberField({ label, value, min, max, step = 1, slider, onChange }: NumberControl) {
  const input = (next: number) => { if (Number.isFinite(next)) onChange(bound(next, min, max)) }
  return <label>{label}<span className="lanyard-number">{slider && <input aria-label={label + '滑块'} type="range" min={min} max={max} step={step} value={value} onChange={event => input(event.target.valueAsNumber)}/>}<input aria-label={label} type="number" min={min} max={max} step={step} value={value} onChange={event => input(event.target.valueAsNumber)}/></span></label>
}

function ImageField({ label, value, disabled, onChange, onError, onBusy }: { label: string; value?: string; disabled: boolean; onChange: (file?: string) => void; onError: (message: string) => void; onBusy: (busy: boolean) => void }) {
  return <div className="lanyard-image-field"><label>{label}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} onChange={event => {
    const input = event.currentTarget, file = input.files?.[0]
    if (!file) return
    onBusy(true)
    void upload(file).then(onChange).catch(error => onError(error instanceof Error ? error.message : String(error))).finally(() => { onBusy(false); input.value = '' })
  }}/></label>{value && <div className="edit-toolbar"><img src={mediaUrl(value)} alt={label + '预览'}/><button type="button" disabled={disabled} onClick={() => onChange(undefined)}>移除图片</button></div>}</div>
}

type Drag = { pointerId: number; id: string; x: number; y: number; clientX: number; clientY: number; width: number; height: number }
export default function LanyardEditor() {
  const editor = useModule<LanyardConfig>('lanyard')
  const [side, setSide] = useState<LanyardSide>('front')
  const [selected, setSelected] = useState('name')
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [defaults, setDefaults] = useState<LanyardConfig>()
  const [textHeights, setTextHeights] = useState<Record<string, number>>({})
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const surfaceRef = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const value = editor.value
  const previewKey = value === undefined ? '' : JSON.stringify({ face: value[side], width: value.width, height: value.height, cornerRadius: value.cornerRadius, borderColor: value.borderColor, borderWidth: value.borderWidth })
  useEffect(() => {
    if (value && selected !== 'avatar' && !value[side].texts.some(item => item.id === selected)) { setSelected('avatar'); drag.current = null }
  }, [side, selected, value])
  useEffect(() => {
    let alive = true
    Promise.all([
      request<{ records: Profile | null }>('/api/modules/profile'),
      request<{ records: SocialLink[] }>('/api/modules/socials'),
      request<DeskConfig>('/api/editor/desk')
    ]).then(([profile, socials, desk]) => {
      if (alive) setDefaults(createLanyardConfig(profile.records, socials.records.filter(link => link.status === 'published'), desk.bioOverride.trim() ? desk.bioOverride.trim() : undefined))
    }).catch(failure => { if (alive) setError(failure instanceof Error ? failure.message : String(failure)) })
    return () => { alive = false }
  }, [])
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !value) return
    let alive = true
    void drawLanyardFace(canvas, value, side, mediaUrl).then(() => {
      if (!alive) return
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('无法读取名片预览。')
      const logicalHeight = 1024 * value.height / value.width
      setTextHeights(Object.fromEntries(value[side].texts.map(text => [text.id, lanyardTextLayout(ctx, text).height / logicalHeight])))
      setError('')
    }).catch(failure => { if (alive) setError(failure instanceof Error ? failure.message : String(failure)) })
    return () => { alive = false }
  }, [previewKey, side])
  if (!value) return <p role="status">{editor.message}</p>
  const face = value[side]
  const text = face.texts.find(item => item.id === selected)
  const update = (change: Partial<LanyardConfig>) => editor.setValue({ ...value, ...change })
  const updateFace = (change: Partial<LanyardFace>) => update({ [side]: { ...face, ...change } })
  const updateAvatar = (change: Partial<LanyardAvatar>) => updateFace({ avatar: { ...face.avatar, ...change } })
  const updateText = (change: Partial<LanyardText>) => updateFace({ texts: face.texts.map(item => item.id === selected ? { ...item, ...change } : item) })
  const imageProps = { disabled: uploading || editor.saving, onError: setError, onBusy: setUploading }
  function beginDrag(event: PointerEvent<HTMLButtonElement>, id: string, x: number, y: number) {
    if (event.button > 0 || !surfaceRef.current) return
    const rect = surfaceRef.current.getBoundingClientRect()
    drag.current = { pointerId: event.pointerId, id, x, y, clientX: event.clientX, clientY: event.clientY, width: rect.width, height: rect.height }
    setSelected(id)
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
  }
  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || event.pointerId !== current.pointerId) return
    const position = { x: bound(current.x + (event.clientX - current.clientX) / current.width, 0, 1), y: bound(current.y + (event.clientY - current.clientY) / current.height, 0, 1) }
    if (current.id === 'avatar') updateAvatar(position)
    else updateFace({ texts: face.texts.map(item => item.id === current.id ? { ...item, ...position } : item) })
  }
  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    drag.current = null
  }
  function keyboardMove(event: KeyboardEvent<HTMLButtonElement>, id: string, x: number, y: number) {
    const distance = event.shiftKey ? 0.02 : 0.005
    const offsets: Record<string, [number, number]> = { ArrowLeft: [-distance, 0], ArrowRight: [distance, 0], ArrowUp: [0, -distance], ArrowDown: [0, distance] }
    const offset = offsets[event.key]
    if (!offset) return
    event.preventDefault()
    const position = { x: bound(x + offset[0], 0, 1), y: bound(y + offset[1], 0, 1) }
    setSelected(id)
    if (id === 'avatar') updateAvatar(position)
    else updateFace({ texts: face.texts.map(item => item.id === id ? { ...item, ...position } : item) })
  }
  const handle = (id: string, label: string, x: number, y: number, width: number, height: number) => <button key={id} type="button" className="lanyard-drag-handle" aria-label={`选择并拖动${label}`} aria-pressed={selected === id} title={label + '：拖动或方向键移动'} style={{ left: percent(x) + '%', top: percent(y) + '%', width: percent(width) + '%', height: percent(height) + '%' }} onFocus={() => setSelected(id)} onPointerDown={event => beginDrag(event, id, x, y)} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={() => { drag.current = null }} onKeyDown={event => keyboardMove(event, id, x, y)}/>
  return <section className="editor-form lanyard-editor">
    <div className="edit-toolbar lanyard-save"><button type="button" className="primary" disabled={editor.saving || uploading || !!error} onClick={() => void editor.save()}>{editor.saving ? '保存中' : '保存配置'}</button><button type="button" disabled={editor.saving || uploading} onClick={() => { if (editor.original) editor.setValue(structuredClone(editor.original)); setError('') }}>取消修改</button><button type="button" disabled={!defaults || uploading || editor.saving} onClick={() => { if (defaults) editor.setValue(structuredClone(defaults)) }}>恢复默认设置</button><p role="status">{uploading ? '正在上传图片…' : editor.message}</p></div>
    {error && <p role="alert" className="lanyard-error">{error}</p>}
    <div className="lanyard-editor-columns">
      <section className="edit-card lanyard-preview-panel">
        <div className="experience-tabs" role="tablist" aria-label="名片编辑面">{(['front', 'back'] as const).map(item => <button type="button" key={item} role="tab" aria-selected={side === item} onClick={() => { setSide(item); setSelected(item === 'front' ? 'name' : 'brand') }}>{item === 'front' ? '正面' : '背面'}</button>)}</div>
        <div className="lanyard-preview-surface" ref={surfaceRef} style={{ aspectRatio: `${value.width} / ${value.height}` }}>
          <canvas ref={canvasRef} aria-label={`${side === 'front' ? '正面' : '背面'}名片实时预览`}/>
          {face.avatar.visible && handle('avatar', '头像', face.avatar.x, face.avatar.y, face.avatar.width, face.avatar.height)}
          {face.texts.filter(item => item.visible).map(item => handle(item.id, item.label, item.x, item.y, item.width, Math.max(0.025, textHeights[item.id] === undefined ? item.fontSize * item.lineHeight / (1024 * value.height / value.width) : textHeights[item.id]!)))}
        </div>
        <p className="lanyard-help">直接拖动头像或文字；选中后也可用方向键微调，按住 Shift 加快。预览与前台共用高清绘制。</p>
        <label>选择编辑元素<select value={selected} onChange={event => setSelected(event.target.value)}><option value="avatar">头像</option>{face.texts.map(item => <option key={item.id} value={item.id}>{item.label}{item.visible ? '' : '（隐藏）'}</option>)}</select></label>
        <button type="button" disabled={face.texts.length >= 40} onClick={() => {
          const id = 'text-' + crypto.randomUUID()
          const next: LanyardText = { id, label: '自定义文字', content: '自定义文字', fontFamily: '"Microsoft YaHei", sans-serif', fontSize: 28, fontWeight: 400, color: '#1C1917', lineHeight: 1.5, letterSpacing: 0, x: 0.1, y: 0.5, width: 0.8, align: 'left', visible: true }
          updateFace({ texts: [...face.texts, next] }); setSelected(id)
        }}>添加自定义文字</button>
      </section>
      <div className="lanyard-controls">
        <details className="edit-card" open><summary>挂绳卡片设置</summary><div className="edit-fields">
          <NumberField label="卡片整体大小" min={0.25} max={3} step={0.01} slider value={value.scale} onChange={scale => update({ scale })}/>
          <NumberField label="卡片宽度" min={0.5} max={6} step={0.01} value={value.width} onChange={width => update({ width })}/>
          <NumberField label="卡片高度" min={0.5} max={6} step={0.01} value={value.height} onChange={height => update({ height })}/>
          <NumberField label="卡片圆角" min={0} max={1} step={0.01} slider value={value.cornerRadius} onChange={cornerRadius => update({ cornerRadius })}/>
          <label>边框颜色<input type="color" value={value.borderColor} onChange={event => update({ borderColor: event.target.value })}/></label>
          <NumberField label="边框粗细" min={0} max={32} step={0.5} value={value.borderWidth} onChange={borderWidth => update({ borderWidth })}/>
          <NumberField label="悬挂位置 X 偏移 px" min={-5000} max={5000} value={value.position.x} onChange={x => update({ position: { ...value.position, x } })}/>
          <NumberField label="悬挂位置 Y 偏移 px" min={-5000} max={5000} value={value.position.y} onChange={y => update({ position: { ...value.position, y } })}/>
          <NumberField label="挂绳长度" min={0} max={1} step={0.01} slider value={value.strap.length} onChange={length => update({ strap: { ...value.strap, length } })}/>
          <NumberField label="挂绳宽度" min={0.4} max={2} step={0.01} slider value={value.strap.width} onChange={width => update({ strap: { ...value.strap, width } })}/>
          <label>锚点位置<select value={value.anchor} onChange={event => update({ anchor: event.target.value as LanyardConfig['anchor'] })}><option value="left">左侧</option><option value="center">居中</option><option value="right">右侧</option></select></label>
          <label>表面质感<select value={value.finish} onChange={event => update({ finish: event.target.value as LanyardConfig['finish'] })}><option value="matte">哑光</option><option value="glossy">光面</option><option value="holographic">全息</option><option value="metallic">金属</option></select></label>
          <label>金属扣颜色<input type="color" value={value.metalColor} onChange={event => update({ metalColor: event.target.value })}/></label>
          <label className="inline"><input type="checkbox" checked={value.strap.solid} onChange={event => update({ strap: { ...value.strap, solid: event.target.checked } })}/>纯色丝带（保留已上传图案）</label>
          <label>挂绳颜色<input type="color" value={value.strap.color} onChange={event => update({ strap: { ...value.strap, color: event.target.value } })}/></label>
        </div><ImageField {...imageProps} label="挂绳纹理" value={value.strap.image} onChange={image => update({ strap: { ...value.strap, image } })}/><p className="lanyard-help">X 向右、Y 向下，0 保留原悬挂位置。宽高使用模型单位；整体大小同步缩放模型与物理范围。挂绳长度和位置保存后可在首页检查。</p></details>
        <details className="edit-card" open><summary>物理与交互</summary><div className="edit-fields">
          <NumberField label="重力倍数" min={0} max={3} step={0.01} slider value={value.physics.gravity} onChange={gravity => update({ physics: { ...value.physics, gravity } })}/>
          <NumberField label="阻尼" min={0} max={1} step={0.01} slider value={value.physics.damping} onChange={damping => update({ physics: { ...value.physics, damping } })}/>
          <NumberField label="弹性" min={0} max={1} step={0.01} slider value={value.physics.elasticity} onChange={elasticity => update({ physics: { ...value.physics, elasticity } })}/>
          <NumberField label="微风" min={0} max={1} step={0.01} slider value={value.physics.breeze} onChange={breeze => update({ physics: { ...value.physics, breeze } })}/>
          <label className="inline"><input type="checkbox" checked={value.physics.interactive} onChange={event => update({ physics: { ...value.physics, interactive: event.target.checked } })}/>开启拖拽与翻面交互</label>
        </div><p className="lanyard-help">物理、丝带和金属效果保存后在首页查看；侧边为正反面高清平面实时预览。恢复默认后需点击保存配置。</p></details>
        <details className="edit-card" open><summary>{side === 'front' ? '正面' : '背面'}背景</summary><label>背景颜色<input type="color" value={face.backgroundColor} onChange={event => updateFace({ backgroundColor: event.target.value })}/></label><ImageField {...imageProps} label="背景图片" value={face.backgroundImage} onChange={backgroundImage => updateFace({ backgroundImage })}/></details>
        {selected === 'avatar' ? <section className="edit-card"><h2>头像</h2><label className="inline"><input type="checkbox" checked={face.avatar.visible} onChange={event => updateAvatar({ visible: event.target.checked })}/>显示头像</label><ImageField {...imageProps} label="自定义头像" value={face.avatar.image} onChange={image => updateAvatar({ image })}/><div className="edit-fields">
          <NumberField label="横向位置 %" min={0} max={100} step={0.1} value={percent(face.avatar.x)} onChange={x => updateAvatar({ x: x / 100 })}/><NumberField label="纵向位置 %" min={0} max={100} step={0.1} value={percent(face.avatar.y)} onChange={y => updateAvatar({ y: y / 100 })}/>
          <NumberField label="头像宽度 %" min={1} max={100} step={0.1} value={percent(face.avatar.width)} slider onChange={width => updateAvatar({ width: width / 100 })}/><NumberField label="头像高度 %" min={1} max={100} step={0.1} value={percent(face.avatar.height)} slider onChange={height => updateAvatar({ height: height / 100 })}/><NumberField label="头像圆角 %" min={0} max={50} step={0.1} value={percent(face.avatar.radius)} slider onChange={radius => updateAvatar({ radius: radius / 100 })}/>
          <label>头像裁切方式<select value={face.avatar.fit} onChange={event => updateAvatar({ fit: event.target.value as 'cover' | 'contain' })}><option value="cover">等比填满并居中裁切</option><option value="contain">等比完整显示</option></select></label>
        </div></section> : text && <section className="edit-card"><h2>文字排版</h2><label>元素名称<input value={text.label} maxLength={80} onChange={event => updateText({ label: event.target.value })}/></label><label className="inline"><input type="checkbox" checked={text.visible} onChange={event => updateText({ visible: event.target.checked })}/>显示文字</label><label>文字内容<textarea value={text.content} maxLength={16000} onChange={event => updateText({ content: event.target.value })}/></label><label>字体<input list="lanyard-fonts" value={text.fontFamily} maxLength={160} onChange={event => updateText({ fontFamily: event.target.value })}/><datalist id="lanyard-fonts"><option value='"PingFang SC", "Microsoft YaHei", sans-serif'>中文黑体</option><option value='"Songti SC", "SimSun", serif'>中文宋体</option><option value='"Inter", sans-serif'>Inter</option><option value='"SFMono-Regular", Consolas, monospace'>等宽</option></datalist></label><div className="edit-fields">
          <NumberField label="字号" min={8} max={240} value={text.fontSize} slider onChange={fontSize => updateText({ fontSize })}/><NumberField label="字重" min={100} max={900} step={100} value={text.fontWeight} onChange={fontWeight => updateText({ fontWeight })}/><label>文字颜色<input type="color" value={text.color} onChange={event => updateText({ color: event.target.value })}/></label><NumberField label="行高倍数" min={0.8} max={3} step={0.05} value={text.lineHeight} onChange={lineHeight => updateText({ lineHeight })}/><NumberField label="字间距" min={-10} max={40} step={0.1} value={text.letterSpacing} onChange={letterSpacing => updateText({ letterSpacing })}/><NumberField label="文本宽度 %" min={1} max={100} step={0.1} value={percent(text.width)} onChange={width => updateText({ width: width / 100 })}/><NumberField label="横向位置 %" min={0} max={100} step={0.1} value={percent(text.x)} onChange={x => updateText({ x: x / 100 })}/><NumberField label="纵向位置 %" min={0} max={100} step={0.1} value={percent(text.y)} onChange={y => updateText({ y: y / 100 })}/><label>对齐方式<select value={text.align} onChange={event => updateText({ align: event.target.value as LanyardText['align'] })}><option value="left">左对齐</option><option value="center">居中</option><option value="right">右对齐</option></select></label><label>最多行数（留空不限制）<input type="number" min={1} max={100} value={text.maxLines === undefined ? '' : text.maxLines} onChange={event => { if (event.target.value === '') updateText({ maxLines: undefined }); else if (Number.isFinite(event.target.valueAsNumber)) updateText({ maxLines: Math.round(bound(event.target.valueAsNumber, 1, 100)) }) }}/></label>
        </div><button type="button" onClick={() => { updateFace({ texts: face.texts.filter(item => item.id !== selected) }); setSelected('avatar') }}>删除此文字元素</button></section>}
      </div>
    </div>
  </section>
}



