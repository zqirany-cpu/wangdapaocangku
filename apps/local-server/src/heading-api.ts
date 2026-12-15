import { randomUUID } from 'node:crypto'
import { writeFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { defaultHeadings, headingIdSchema, headingSchema, type HeadingId, type SectionHeading } from '@folio/shared'
import { readHeadingOverrides } from '@folio/shared/server'

let pending = Promise.resolve()
export function saveHeading(directory: string, id: HeadingId, previous: SectionHeading, value: SectionHeading | null) {
  const change = pending.then(async () => {
    const settings = await readHeadingOverrides(directory)
    if (!isDeepStrictEqual(settings[id] ?? defaultHeadings[id], previous)) return false
    if (value === null) delete settings[id]
    else settings[id] = value
    const target = join(directory, 'headings.json')
    const temporary = target + '.' + randomUUID() + '.tmp'
    try {
      await writeFile(temporary, JSON.stringify(settings, null, 2) + '\n', { flag: 'wx' })
      await rename(temporary, target)
    } finally {
      await rm(temporary, { force: true })
    }
    return true
  })
  pending = change.then(() => {}, () => {})
  return change
}

export async function handleHeadingRequest(request: IncomingMessage, response: ServerResponse, path: string, directory: string) {
  function reply(status: number, value: object) {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    response.end(JSON.stringify(value))
  }
  const id = headingIdSchema.safeParse(path.slice('/api/headings/'.length))
  if (!id.success) return reply(404, { error: '板块不存在。' })
  if (request.method !== 'PUT') { response.setHeader('Allow', 'PUT'); return reply(405, { error: '请使用 PUT 保存设置。' }) }
  if (request.headers['x-folio-admin'] !== '1') return reply(403, { error: '缺少本地管理标识。' })
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') return reply(415, { error: '标题设置需要 JSON。' })
  try {
    const chunks: Buffer[] = []
    let length = 0
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      length += chunk.length
      if (length > 16384) { request.resume(); return reply(413, { error: '设置数据过长。' }) }
      chunks.push(chunk)
    }
    let body
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')) }
    catch { return reply(400, { error: '无效的 JSON。' }) }
    const previous = headingSchema.safeParse(body?.previous)
    const value = headingSchema.nullable().safeParse(body?.value)
    if (!previous.success || !value.success) return reply(400, { error: '请核对标题文字、字体、字号与颜色。' })
    const saved = await saveHeading(directory, id.data, previous.data, value.data)
    if (!saved) return reply(409, { error: '该标题已在别处修改，请刷新后再保存。' })
    reply(200, { heading: value.data ?? defaultHeadings[id.data] })
  } catch (error) {
    console.error(error)
    reply(500, { error: '标题文件读写失败，请查看本地服务日志。' })
  }
}

