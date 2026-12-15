import { randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import matter from 'gray-matter'
import { z } from 'zod'
import { articleSchema, appearanceSchema, backgroundSchema, boardSchema, componentConfigSchema, homeLayoutSchema,
  mediaSchema, normalizeBoardLayers, noteSchema, noticesSchema, profileSchema, projectSchema, scheduleMonthSchema, socialLinkSchema, trackSchema, weatherSchema, experienceSchema, musicAlbumsSchema, lanyardSchema } from '@folio/shared'
import { loadContent, resolveMediaFile } from '@folio/shared/server'

const schemas = {
  profile: profileSchema.nullable(), socials: z.array(socialLinkSchema), weather: weatherSchema.nullable(),
  schedule: z.array(scheduleMonthSchema), notes: z.array(noteSchema), music: z.array(trackSchema),
  articles: z.array(articleSchema), projects: z.array(projectSchema), layout: homeLayoutSchema,
  appearance: appearanceSchema, background: backgroundSchema, components: componentConfigSchema,
  experience: experienceSchema, musicAlbums: musicAlbumsSchema, lanyard: lanyardSchema, notices: noticesSchema
}
export type EditableModule = keyof typeof schemas
export class EditorError extends Error {
  code: number
  constructor(code: number, message: string) { super(message); this.code = code }
}
let pending = Promise.resolve()
export function serialize<T>(operation: () => Promise<T>) {
  const change = pending.then(operation)
  pending = change.then(() => {}, () => {})
  return change
}
export async function atomicJson(target: string, value: unknown) {
  const temporary = target + '.' + randomUUID() + '.tmp'
  try {
    await writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' })
    await rename(temporary, target)
  } finally { await rm(temporary, { force: true }) }
}
function distinct(records: { id: string }[]) {
  if (new Set(records.map(record => record.id)).size !== records.length) throw new EditorError(400, '记录标识不能重复。')
}
async function checkMedia(directory: string, records: unknown) {
  const visit = async (value: unknown, key = ''): Promise<void> => {
    if (typeof value === 'string' && ['avatar', 'heroImage', 'image', 'cover', 'audio', 'images', 'icon', 'qrCode', 'backgroundImage'].includes(key)) {
      mediaSchema.parse(value)
      try { await resolveMediaFile(value, directory) }
      catch { throw new EditorError(400, `媒体文件不存在：${value}`) }
    } else if (Array.isArray(value)) await Promise.all(value.map(item => visit(item, key)))
    else if (value && typeof value === 'object') await Promise.all(Object.entries(value).map(([field, item]) => visit(item, field)))
  }
  await visit(records)
}
export function saveModule(directory: string, id: string, records: unknown, expected: unknown) {
  if (!Object.hasOwn(schemas, id)) throw new EditorError(404, '编辑模块不存在。')
  const module = id as EditableModule
  const value = schemas[module].parse(records)
  return serialize(async () => {
    const current = await loadContent(directory)
    if (!isDeepStrictEqual(current[module], expected)) throw new EditorError(409, '内容已被其他窗口修改，请重新读取后保存。')
    if (Array.isArray(value)) distinct(value)
    if (module === 'schedule') {
      const months = z.array(scheduleMonthSchema).parse(value)
      if (new Set(months.map(item => item.month)).size !== months.length) throw new EditorError(400, '月份不能重复。')
    }
    if (module === 'music') {
      const ids = new Set(z.array(trackSchema).parse(value).map(track => track.id))
      if (current.musicAlbums.some(album => album.trackIds.some(id => !ids.has(id)))) throw new EditorError(400, '请先从音乐专辑中移除待删除的歌曲。')
    }
    if (module === 'musicAlbums') {
      const ids = new Set(current.music.map(track => track.id))
      if (musicAlbumsSchema.parse(value).some(album => album.trackIds.some(id => !ids.has(id)))) throw new EditorError(400, '音乐专辑引用的歌曲不存在。')
    }
    await checkMedia(directory, value)
    if (module === 'articles' || module === 'projects') {
      const rows = z.array(module === 'articles' ? articleSchema : projectSchema).parse(value)
      const target = join(directory, module)
      const nextIds = new Set(rows.map(row => row.id))
      // Keep existing filenames so a source file is updated rather than duplicated.
      const sourceNames = new Map<string, string>()
      for (const name of await readdir(target)) if (name.endsWith('.md')) {
        const parsed = matter((await readFile(join(target, name), 'utf8')).replace(/^\uFEFF/, ''))
        sourceNames.set(String(parsed.data.id), name)
      }
      for (const row of rows) {
        const { body, ...metadata } = row
        const name = sourceNames.get(row.id) ?? row.id + '.md'
        const temporary = join(target, name + '.' + randomUUID() + '.tmp')
        await writeFile(temporary, matter.stringify(body + '\n', metadata))
        await rename(temporary, join(target, name))
      }
      for (const [oldId, name] of sourceNames) if (!nextIds.has(oldId)) await rm(join(target, name))
    } else if (['schedule', 'notes', 'notices', 'music', 'experience', 'musicAlbums', 'lanyard'].includes(module)) await atomicJson(join(directory, module === 'musicAlbums' ? 'music-albums.json' : module + '.json'), value)
    else {
      const site = JSON.parse(await readFile(join(directory, 'site.json'), 'utf8'))
      site[module] = value
      await atomicJson(join(directory, 'site.json'), site)
    }
    return (await loadContent(directory))[module]
  })
}
export const boardDraftSchema = z.strictObject({ notes: z.array(noteSchema), board: boardSchema })
export async function readBoardDraft(directory: string) {
  try { return boardDraftSchema.parse(JSON.parse(await readFile(join(directory, '.local', 'board-draft.json'), 'utf8'))) }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error }
}
export async function saveBoardDraft(directory: string, input: unknown) {
  const value = boardDraftSchema.parse(input)
  distinct(value.notes)
  await checkMedia(directory, value)
  await mkdir(join(directory, '.local'), { recursive: true })
  await serialize(() => atomicJson(join(directory, '.local', 'board-draft.json'), value))
  return value
}
export function saveBoardLayout(directory: string, input: unknown) {
  const value = z.strictObject({ notes: z.array(noteSchema), board: boardSchema, expectedNotes: z.array(noteSchema), expectedComponents: componentConfigSchema }).parse(input)
  const notes = normalizeBoardLayers(value.notes)
  return serialize(async () => {
    const current = await loadContent(directory)
    if (!isDeepStrictEqual(current.notes, value.expectedNotes) || !isDeepStrictEqual(current.components, value.expectedComponents)) throw new EditorError(409, '灵感板或画布设置已在其他窗口修改，请重新读取。')
    distinct(value.notes)
    await checkMedia(directory, { notes, board: value.board })
    const site = JSON.parse(await readFile(join(directory, 'site.json'), 'utf8'))
    const components = componentConfigSchema.parse({ ...current.components, board: value.board })
    site.components = components
    await atomicJson(join(directory, 'notes.json'), notes)
    try { await atomicJson(join(directory, 'site.json'), site) }
    catch (error) { await atomicJson(join(directory, 'notes.json'), current.notes); throw error }
    return { notes, components }
  })
}
