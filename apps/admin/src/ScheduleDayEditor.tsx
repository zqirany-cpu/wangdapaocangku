import { useEffect, useState } from 'react'
import { scheduleDaySchema, type ScheduleDay, type ScheduleMonth } from '@folio/shared'
import { todayKey } from '../../site/src/lib/planner'

export default function ScheduleDayEditor({ records, onChange }: { records: ScheduleMonth[]; onChange: (records: ScheduleMonth[]) => void }) {
  const [date, setDate] = useState(todayKey)
  const [availability, setAvailability] = useState('inherit')
  const [tags, setTags] = useState('')
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => {
    const entry = records.find(row => row.month === date.slice(0, 7))?.days?.find(day => day.date === date)
    setAvailability(entry?.availability ?? 'inherit'); setTags(entry?.tags.join('，') ?? ''); setNote(entry?.note ?? ''); setMessage('')
  }, [date, records])
  const apply = (remove: boolean) => {
    const next = structuredClone(records), month = date.slice(0, 7)
    let row = next.find(item => item.month === month)
    if (remove) {
      if (row?.days) { row.days = row.days.filter(day => day.date !== date); if (!row.days.length) delete row.days }
    } else {
      const parsed = scheduleDaySchema.safeParse({ date, ...(availability === 'inherit' ? {} : { availability }), tags: [...new Set(tags.split(/[,，\n]/).map(tag => tag.trim()).filter(Boolean))], note })
      if (!parsed.success) { setMessage(parsed.error.issues.map(issue => issue.message).join('；')); return }
      if (!row) { row = { id: 'schedule-' + month, month, status: 'published' }; next.push(row) }
      row.status = 'published'
      row.days = [...(row.days ?? []).filter(day => day.date !== date), parsed.data].sort((a, b) => a.date.localeCompare(b.date))
    }
    onChange(next)
  }
  const entries = records.flatMap(row => row.days ?? []).sort((a, b) => a.date.localeCompare(b.date))
  return <section className="edit-card schedule-day-editor"><h2>日历日期标记与备注管理</h2><p>以下标签与备注会公开显示。单日状态覆盖半月状态；删除后恢复继承。修改后请点击上方「保存排期」。</p>
    <div className="edit-fields"><label>选择日期<input type="date" min="1901-01-01" max="2100-12-31" value={date} onInput={event => { if (event.currentTarget.validity.valid && event.currentTarget.value) setDate(event.currentTarget.value) }} onChange={event => { if (event.target.validity.valid && event.target.value) setDate(event.target.value) }}/></label>
      <label>当日排单状态<select value={availability} onChange={event => setAvailability(event.target.value)}><option value="inherit">继承半月状态</option><option value="free">可约</option><option value="busy">已满</option><option value="queued">排单中</option><option value="unset">未排</option></select></label></div>
    <label>标记标签（逗号分隔，最多6项，每项24字）<input value={tags} onChange={event => setTags(event.target.value)} maxLength={180}/></label>
    <label>日期备注与排单说明<textarea value={note} maxLength={2000} rows={4} onChange={event => setNote(event.target.value)}/></label>
    <div className="edit-toolbar"><button type="button" onClick={() => apply(false)}>应用当日设置</button><button type="button" onClick={() => apply(true)}>删除当日设置</button><span role="status">{message}</span></div>
    {entries.length > 0 && <details><summary>已设置日期（{entries.length}）</summary><div className="edit-toolbar">{entries.map((day: ScheduleDay) => <button type="button" key={day.date} onClick={() => setDate(day.date)}>{day.date}{day.tags.length > 0 ? ' · ' + day.tags.join(' / ') : ''}</button>)}</div></details>}
  </section>
}
