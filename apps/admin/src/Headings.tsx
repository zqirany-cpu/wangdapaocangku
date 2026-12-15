import { useEffect, useState, type FormEvent } from 'react'
import { headingIds, sectionLabels, type HeadingId, type SectionHeading } from '@folio/shared'
import { confirmDiscardChanges, useUnsavedChanges } from './unsaved-changes'
import './headings.css'

type Line = SectionHeading['primary']
type Settings = Record<HeadingId, SectionHeading>

function LineFields({ label, value, change }: { label: string; value: Line; change: (value: Line) => void }) {
  return <fieldset className="heading-line-fields">
    <legend>{label}</legend>
    <label className="show-line"><input type="checkbox" checked={value.visible}
      onChange={event => change({ ...value, visible: event.target.checked })}/>显示{label}</label>
    <label>文字<input required maxLength={120} value={value.text} onChange={event => change({ ...value, text: event.target.value })}/></label>
    <label>字体名称<input value={value.font ?? ''} placeholder="沿用设计系统" maxLength={100}
      onChange={event => change({ ...value, font: event.target.value || undefined })}/></label>
    <label>字号（px）<input type="number" min="10" max="120" step="any" placeholder="沿用设计系统" value={value.size ?? ''}
      onChange={event => change({ ...value, size: event.target.value ? Number(event.target.value) : undefined })}/></label>
    {(['color', 'darkColor'] as const).map(key => <label key={key}>{key === 'color' ? '文字颜色' : '深色模式颜色'}
      <input pattern="#[0-9a-fA-F]{6}" placeholder={key === 'color' ? '默认 · 可填 #64778B' : '默认 · 可单独覆盖'}
        maxLength={7} value={value[key] ?? ''} onChange={event => change({ ...value, [key]: event.target.value || undefined })}/>
    </label>)}
  </fieldset>
}

function Form({ id, initial, saved }: { id: HeadingId; initial: SectionHeading; saved: (value: SectionHeading) => void }) {
  const [draft, edit] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useUnsavedChanges(JSON.stringify(draft) !== JSON.stringify(initial))
  async function submit(value: SectionHeading | null) {
    setBusy(true)
    try {
      const response = await fetch('/api/headings/' + id, { method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' },
        body: JSON.stringify({ previous: initial, value }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      saved(result.heading)
      edit(result.heading)
      setMessage(value === null ? '已恢复本板块的默认标题。' : '标题已保存，刷新本地网站即可查看。')
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)) }
    finally { setBusy(false) }
  }
  function save(event: FormEvent) { event.preventDefault(); void submit(draft) }
  return <form onSubmit={save}><fieldset className="heading-controls" disabled={busy}>
    <div className="heading-lines">{(['primary','secondary'] as const).map(key =>
      <LineFields key={key} label={key === 'primary' ? '中文主标题' : '英文副标题'} value={draft[key]}
        change={line => edit({ ...draft, [key]: line })}/>)}</div>
    <label className="heading-align">标题对齐<select value={draft.align} onChange={event =>
      edit({ ...draft, align: event.target.value as SectionHeading['align'] })}>
      <option value="left">居左</option><option value="center">居中</option><option value="right">居右</option>
    </select></label>
    <div className="heading-actions"><button type="submit">保存标题</button>
      <button type="button" onClick={() => void submit(null)}>恢复默认</button></div>
  </fieldset><p role="status">{message}</p></form>
}

export default function Headings() {
  const [settings, setSettings] = useState<Settings>()
  const [id, choose] = useState<HeadingId>('schedule')
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/api/modules/headings', { signal: controller.signal })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      setSettings(body.records)
    }
    void load().catch(error => { if (!controller.signal.aborted) setError(String(error)) })
    return () => controller.abort()
  }, [])
  if (!settings) return <p role="status">{error || '正在读取标题设置…'}</p>
  return <section className="panel heading-editor"><label className="heading-target">选择板块
    <select value={id} onChange={event => { if (confirmDiscardChanges()) choose(event.target.value as HeadingId) }}>{headingIds.map(key =>
      <option value={key} key={key}>{sectionLabels[key]}</option>)}</select></label>
    <Form key={id} id={id} initial={settings[id]} saved={value => setSettings(current => current && ({ ...current, [id]: value }))}/>
  </section>
}
