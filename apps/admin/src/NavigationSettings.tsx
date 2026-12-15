import { useEffect, useRef, useState } from 'react'
import type { NavigationConfig } from '@folio/shared'

export default function NavigationSettings({ value, onChange }: { value: NavigationConfig; onChange: (value: NavigationConfig) => void }) {
  const [hidden, setHidden] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [value.delay, value.autoHide])
  const concealed = value.autoHide && hidden
  return <div className="edit-card"><h2>导航自动隐藏</h2><div className="edit-fields">
    <label className="inline"><input type="checkbox" checked={value.autoHide} onChange={event => onChange({ ...value, autoHide: event.target.checked })}/>启用自动隐藏</label>
    {([['hideDuration', '收起速度 ms', 80, 400], ['showDuration', '展开速度 ms', 80, 400], ['delay', '离开后延迟 ms', 100, 2000]] as const).map(([key, label, min, max]) => <label key={key}>{label}<input type="number" min={min} max={max} value={value[key]} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) onChange({ ...value, [key]: event.target.valueAsNumber }) }}/></label>)}
  </div><div className="navigation-settings-preview" onPointerEnter={() => { clearTimeout(timer.current); setHidden(false) }} onPointerLeave={() => { if (value.autoHide) timer.current = setTimeout(() => setHidden(true), value.delay) }}>
    <header style={{ transform: concealed ? 'translateY(-110%)' : 'translateY(0)', opacity: concealed ? 0 : 1, transitionDuration: (concealed ? value.hideDuration : value.showDuration) + 'ms' }}><span>Day Miyoshi.</span><span>首页　照片　文章</span></header>
  </div><button type="button" disabled={!value.autoHide} onClick={() => { clearTimeout(timer.current); setHidden(!hidden) }}>{concealed ? '预览展开' : '预览收起'}</button></div>
}
