import { useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import { sortNotices, type ContentStatus, type NoticeItem } from '@folio/shared'
import { request, upload, write } from './editor-api'
import EditorDialog from './EditorDialog'
import { useUnsavedChanges } from './unsaved-changes'
import './editor.css'

const newNoticeId = () => 'notice-' + crypto.randomUUID().slice(0, 8)

function todayIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date())
}

function previewMediaSrc(raw: string) {
  const match = /^\/media\/([a-zA-Z0-9][a-zA-Z0-9_-]*\.[a-zA-Z0-9]+)$/.exec(raw.trim())
  if (match?.[1]) return '/api/editor/media/' + encodeURIComponent(match[1])
  return raw
}

export default function NoticesEditor() {
  const [rows, setRows] = useState<NoticeItem[]>()
  const [original, setOriginal] = useState<NoticeItem[]>()
  const [message, setMessage] = useState('正在读取公告…')
  const [saving, setSaving] = useState(false)
  const [uploads, setUploads] = useState(0)
  const [draft, setDraft] = useState<NoticeItem>()
  const [initialDraft, setInitialDraft] = useState<NoticeItem>()
  const [dialogError, setDialogError] = useState('')
  const draggedId = useRef<string | undefined>(undefined)

  useUnsavedChanges(rows !== undefined && original !== undefined && JSON.stringify(rows) !== JSON.stringify(original))

  useEffect(() => {
    const controller = new AbortController()
    request<{ records: NoticeItem[] }>('/api/modules/notices', { signal: controller.signal })
      .then(data => {
        const ordered = sortNotices(data.records)
        setRows(ordered)
        setOriginal(data.records)
        setMessage('')
      })
      .catch(error => {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : String(error))
      })
    return () => controller.abort()
  }, [])

  const busy = saving || uploads > 0

  async function persist(nextRecords: NoticeItem[]) {
    if (original === undefined) throw new Error('原始公告列表尚未读取完成。')
    setSaving(true)
    setDialogError('')
    try {
      const normalized = sortNotices(nextRecords).map((item, idx) => ({ ...item, order: idx }))
      const result = await write<{ records: NoticeItem[] }>('/api/editor/notices', {
        records: normalized,
        expected: original
      })
      const sorted = sortNotices(result.records)
      setRows(sorted)
      setOriginal(result.records)
      setMessage('公告已保存')
    } finally {
      setSaving(false)
    }
  }

  async function run(action: () => Promise<void>) {
    try {
      await action()
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error)
      setMessage(text)
      setDialogError(text)
    }
  }

  if (rows === undefined) return <p role="status">{message}</p>

  function openEdit(item: NoticeItem) {
    const copy = structuredClone(item)
    setDraft(copy)
    setInitialDraft(copy)
    setDialogError('')
  }

  function openCreate() {
    openEdit({
      id: newNoticeId(),
      status: 'published',
      title: '',
      date: todayIso(),
      body: '',
      pinned: false,
      order: rows!.length,
      images: []
    })
  }

  function patchDraft(patch: Partial<NoticeItem>) {
    setDraft(prev => (prev ? { ...prev, ...patch } : prev))
  }

  async function reorder(fromIndex: number, toIndex: number) {
    if (!rows || fromIndex === toIndex || toIndex < 0 || toIndex >= rows.length) return
    const list = [...rows]
    const [moved] = list.splice(fromIndex, 1)
    if (!moved) return
    list.splice(toIndex, 0, moved)
    // 若拖动跨越置顶组与普通组，保留用户新的显式顺序并同步 order
    const reindexed = list.map((item, idx) => ({ ...item, order: idx }))
    await persist(reindexed)
  }

  return (
    <section className="editor-form content-manager">
      <div className="edit-toolbar">
        <button type="button" className="primary" disabled={busy} onClick={openCreate}>
          新增公告
        </button>
        <p role="status">{message || `共 ${rows.length} 条公告（已发布 ${rows.filter(r => r.status === 'published').length} 条，支持拖拽调整顺序）`}</p>
      </div>

      {rows.length === 0 ? (
        <p className="empty">暂无公告，点击上方「新增公告」发布第一封信笺公告。</p>
      ) : (
        <ul className="content-record-list" aria-label="公告列表">
          {rows.map((row, index) => (
            <li
              key={row.id}
              draggable={!busy}
              onDragStart={() => {
                draggedId.current = row.id
              }}
              onDragOver={event => event.preventDefault()}
              onDrop={event => {
                event.preventDefault()
                const from = rows.findIndex(item => item.id === draggedId.current)
                draggedId.current = undefined
                if (from >= 0 && from !== index) void run(() => reorder(from, index))
              }}
            >
              <div className="content-record-name">
                <strong>
                  {String(index + 1).padStart(2, '0')} · {row.title}
                </strong>
                <small>
                  {row.pinned ? '置顶 · ' : ''}
                  {row.status === 'published' ? '公开' : row.status === 'hidden' ? '隐藏' : '草稿'}
                  {' · '}
                  {row.date}
                  {row.images.length > 0 ? ` · ${row.images.length} 张配图` : ''}
                  {row.linkUrl ? ' · 含外链' : ''}
                </small>
              </div>

              <div className="content-row-actions">
                <button type="button" disabled={busy} onClick={() => openEdit(row)}>
                  编辑
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      persist(rows.map(item => (item.id === row.id ? { ...item, pinned: !item.pinned } : item)))
                    )
                  }
                >
                  {row.pinned ? '取消置顶' : '置顶'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      persist(
                        rows.map(item =>
                          item.id === row.id
                            ? { ...item, status: item.status === 'published' ? 'hidden' : 'published' }
                            : item
                        )
                      )
                    )
                  }
                >
                  {row.status === 'published' ? '隐藏' : '显示'}
                </button>
                <button
                  type="button"
                  aria-label={'上移' + row.title}
                  disabled={busy || index === 0}
                  onClick={() => void run(() => reorder(index, index - 1))}
                >
                  上移
                </button>
                <button
                  type="button"
                  aria-label={'下移' + row.title}
                  disabled={busy || index === rows.length - 1}
                  onClick={() => void run(() => reorder(index, index + 1))}
                >
                  下移
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`确定删除公告「${row.title}」？已上传的图片文件将保留在媒体库中。`)) {
                      void run(() => persist(rows.filter(item => item.id !== row.id)))
                    }
                  }}
                >
                  删除
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <EditorDialog
        open={Boolean(draft)}
        title={draft && rows.some(r => r.id === draft.id) ? '编辑公告' : '新增公告'}
        dirty={JSON.stringify(draft) !== JSON.stringify(initialDraft)}
        saving={busy}
        error={dialogError}
        large
        onClose={() => {
          setDraft(undefined)
          setInitialDraft(undefined)
        }}
        onSave={async () => {
          if (!draft) return
          const cleanDraft: NoticeItem = {
            ...draft,
            title: draft.title.trim(),
            body: draft.body.trim(),
            linkUrl: draft.linkUrl?.trim() ? draft.linkUrl.trim() : undefined,
            linkLabel: draft.linkLabel?.trim() ? draft.linkLabel.trim() : undefined
          }
          const exists = rows.some(item => item.id === cleanDraft.id)
          const next = exists
            ? rows.map(item => (item.id === cleanDraft.id ? cleanDraft : item))
            : [...rows, cleanDraft]
          await persist(next)
          setDraft(undefined)
          setInitialDraft(undefined)
        }}
      >
        {draft && (
          <div className="editor-form">
            <div className="edit-fields">
              <label>
                公告标题
                <input
                  value={draft.title}
                  required
                  placeholder="例如：妆前须知 / 近期接单安排"
                  onChange={e => patchDraft({ title: e.target.value })}
                />
              </label>

              <label>
                发布日期
                <input
                  type="date"
                  required
                  value={draft.date}
                  onChange={e => patchDraft({ date: e.target.value })}
                />
              </label>

              <label>
                显示状态
                <select
                  value={draft.status}
                  onChange={e => patchDraft({ status: e.target.value as ContentStatus })}
                >
                  <option value="published">公开（展示在首页信封中）</option>
                  <option value="draft">草稿</option>
                  <option value="hidden">隐藏</option>
                </select>
              </label>

              <label className="inline">
                <input
                  type="checkbox"
                  checked={draft.pinned}
                  onChange={e => patchDraft({ pinned: e.target.checked })}
                />
                设为置顶公告（在信纸目录中优先排在首位）
              </label>

              <label>
                公告链接地址（选填）
                <input
                  type="url"
                  value={draft.linkUrl ?? ''}
                  placeholder="https://... 或 mailto:..."
                  onChange={e => patchDraft({ linkUrl: e.target.value.trim() ? e.target.value : undefined })}
                />
              </label>

              <label>
                链接按钮文字（选填）
                <input
                  value={draft.linkLabel ?? ''}
                  placeholder="例如：查看排单表 / 前往小红书"
                  onChange={e => patchDraft({ linkLabel: e.target.value.trim() ? e.target.value : undefined })}
                />
              </label>

              <div className="wide content-media-field">
                <label>
                  上传正文图片（支持多张，上传后自动附于信纸并可插入正文指定段落）
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={event => {
                      const file = event.target.files?.[0]
                      event.target.value = ''
                      if (!file) return
                      setUploads(c => c + 1)
                      void upload(file)
                        .then(filename => {
                          setDraft(current => {
                            if (!current) return current
                            const images = current.images.includes(filename)
                              ? current.images
                              : [...current.images, filename]
                            const mdSnippet = `\n\n![公告配图](/media/${filename})\n`
                            return {
                              ...current,
                              images,
                              body: current.body.trim() ? current.body + mdSnippet : `![公告配图](/media/${filename})\n`
                            }
                          })
                        })
                        .catch(error => setDialogError(error instanceof Error ? error.message : String(error)))
                        .finally(() => setUploads(c => c - 1))
                    }}
                  />
                </label>

                {draft.images.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '8px' }}>
                    {draft.images.map(img => (
                      <div
                        key={img}
                        style={{
                          border: '1px solid var(--line, #ddd)',
                          borderRadius: '6px',
                          padding: '6px',
                          display: 'grid',
                          gap: '6px',
                          width: '132px'
                        }}
                      >
                        <img
                          className="media-thumb"
                          src={'/api/editor/media/' + encodeURIComponent(img)}
                          alt="公告配图"
                          style={{ width: '100%', height: '76px', objectFit: 'cover', borderRadius: '4px' }}
                        />
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <button
                            type="button"
                            style={{ flex: 1, fontSize: '12px', padding: '2px 6px' }}
                            onClick={() =>
                              patchDraft({
                                body: `${draft.body}\n\n![公告配图](/media/${img})\n`
                              })
                            }
                          >
                            插入
                          </button>
                          <button
                            type="button"
                            style={{ fontSize: '12px', padding: '2px 6px' }}
                            onClick={() =>
                              patchDraft({
                                images: draft.images.filter(item => item !== img),
                                body: draft.body.replaceAll(`![公告配图](/media/${img})`, '').trim()
                              })
                            }
                          >
                            移除
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <label className="wide">
                公告完整正文（支持 Markdown 标题、段落、列表、图片与链接）
                <textarea
                  rows={12}
                  required
                  value={draft.body}
                  placeholder="输入完整信纸公告正文…"
                  onChange={e => patchDraft({ body: e.target.value })}
                />
              </label>

              <details className="wide content-markdown-preview">
                <summary>信纸正文排版预览</summary>
                <Markdown
                  components={{
                    img: ({ src, alt }) => (
                      <img
                        src={src ? previewMediaSrc(src) : ''}
                        alt={alt ?? '公告图片'}
                        style={{ maxWidth: '100%', borderRadius: '4px' }}
                      />
                    )
                  }}
                >
                  {draft.body}
                </Markdown>
              </details>
            </div>
          </div>
        )}
      </EditorDialog>
    </section>
  )
}
