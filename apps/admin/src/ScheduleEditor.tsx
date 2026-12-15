import { useState } from 'react'
import type { Availability, ExperienceConfig, ScheduleMonth } from '@folio/shared'
import AvailabilityStrip from '../../site/src/components/AvailabilityStrip'
import { currentMonth } from '../../site/src/lib/planner'
import { write, useModule } from './editor-api'
import './editor.css'
import ScheduleDayEditor from './ScheduleDayEditor'

export default function ScheduleEditor() {
  const editor = useModule<ScheduleMonth[]>('schedule')
  const experience = useModule<ExperienceConfig>('experience')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  if (!editor.value || !experience.value) return <p role="status">{editor.message || experience.message}</p>
  const update = (month: string, half: 'first' | 'second', status: Availability) => {
    const rows = structuredClone(editor.value!)
    let record = rows.find(row => row.month === month)
    if (!record) { record = { id: 'schedule-' + month, status: 'published', month }; rows.push(record) }
    record[half === 'first' ? 'firstStatus' : 'secondStatus'] = status
    record.status = 'published'
    editor.setValue(rows)
  }
  const save = async () => {
    setSaving(true); setMessage('')
    try {
      const result = await write<{ schedule: ScheduleMonth[]; experience: ExperienceConfig }>('/api/editor/schedule-window', {
        schedule: editor.value, experience: experience.value, expectedSchedule: editor.original, expectedExperience: experience.original
      })
      editor.setValue(result.schedule); experience.setValue(result.experience)
      await Promise.all([editor.reload(), experience.reload()]); setMessage('已保存到本地。')
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)) }
    finally { setSaving(false) }
  }
  return <div className="editor-form"><fieldset disabled={saving} className="schedule-editing" aria-label="编辑排期">
    <AvailabilityStrip initialMonth={currentMonth()} records={editor.value.map(row => ({ month: row.month, firstStatus: row.firstStatus === undefined ? 'unset' : row.firstStatus, secondStatus: row.secondStatus === undefined ? 'unset' : row.secondStatus }))} styleConfig={experience.value.schedule}
      editing={{ onStartChange: startMonth => { const schedule = { ...experience.value!.schedule }; if (startMonth === undefined) delete schedule.startMonth; else schedule.startMonth = startMonth; experience.setValue({ ...experience.value!, schedule }) }, onStatusChange: update }}/>
    <div className="edit-toolbar">
      {experience.value.schedule.startMonth !== undefined && <button type="button" onClick={() => { const schedule = { ...experience.value!.schedule }; delete schedule.startMonth; experience.setValue({ ...experience.value!, schedule }) }}>恢复从本月开始</button>}
      <button type="button" className="primary" onClick={() => void save()} disabled={saving}>{saving ? '保存中' : '保存排期'}</button>
      <a href="#experience">排期外观</a><p role="status">{message}</p>
    </div>
    <ScheduleDayEditor records={editor.value} onChange={editor.setValue}/>
  </fieldset></div>
}
