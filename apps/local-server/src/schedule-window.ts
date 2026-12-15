import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { experienceSchema, scheduleMonthSchema } from '@folio/shared'
import { loadContent } from '@folio/shared/server'
import { atomicJson, EditorError, serialize } from './editor-store.ts'

const inputSchema = z.strictObject({ schedule: z.array(scheduleMonthSchema), experience: experienceSchema, expectedSchedule: z.unknown(), expectedExperience: z.unknown() })
export function saveScheduleWindow(directory: string, input: unknown) {
  const value = inputSchema.parse(input)
  if (new Set(value.schedule.map(row => row.id)).size !== value.schedule.length || new Set(value.schedule.map(row => row.month)).size !== value.schedule.length) throw new EditorError(400, '排期标识和月份不能重复。')
  return serialize(async () => {
    const current = await loadContent(directory)
    if (!isDeepStrictEqual(current.schedule, value.expectedSchedule) || !isDeepStrictEqual(current.experience, value.expectedExperience)) throw new EditorError(409, '排期或外观配置已修改，请重新读取。')
    const previousSchedule = JSON.parse(await readFile(join(directory, 'schedule.json'), 'utf8'))
    await atomicJson(join(directory, 'schedule.json'), value.schedule)
    try { await atomicJson(join(directory, 'experience.json'), value.experience) }
    catch (error) { await atomicJson(join(directory, 'schedule.json'), previousSchedule); throw error }
    const saved = await loadContent(directory)
    return { schedule: saved.schedule, experience: saved.experience }
  })
}
