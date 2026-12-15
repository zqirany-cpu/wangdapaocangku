import { useEffect, useState } from 'react'
import { useUnsavedChanges } from './unsaved-changes'
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}
export const write = <T,>(url: string, body: unknown) => request<T>(url, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' }, body: JSON.stringify(body) })
export function useModule<T>(id: string) {
  const [value, setValue] = useState<T | undefined>(undefined)
  const [original, setOriginal] = useState<T | undefined>(undefined)
  const [message, setMessage] = useState('正在读取…')
  const [saving, setSaving] = useState(false)
  useUnsavedChanges(value !== undefined && original !== undefined && JSON.stringify(value) !== JSON.stringify(original))
  const reload = async () => {
    const data = await request<{ records: T }>('/api/modules/' + id)
    setValue(data.records); setOriginal(data.records); setMessage('')
  }
  useEffect(() => { void reload().catch(error => setMessage(error.message)) }, [id])
  const save = async () => {
    if (value === undefined || original === undefined || saving) return
    setSaving(true)
    try {
      const data = await write<{ records: T }>('/api/editor/' + id, { records: value, expected: original })
      setValue(data.records); setOriginal(data.records); setMessage('已保存到本地，尚未发布。')
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)) }
    finally { setSaving(false) }
  }
  return { value, setValue, original, message, setMessage, saving, save, reload }
}
export async function upload(file: File, kind: 'image' | 'audio' | 'lyrics' = 'image'): Promise<string> {
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('文件读取失败。'))
    reader.onload = () => resolve(String(reader.result).split(',')[1]!)
    reader.readAsDataURL(file)
  })
  const response = await request<{ filename: string }>('/api/editor/upload', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' }, body: JSON.stringify({ kind, filename: file.name, base64 }) })
  return response.filename
}
