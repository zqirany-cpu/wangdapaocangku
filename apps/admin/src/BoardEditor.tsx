import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Magnet, Plus, Redo2, Save, Trash2, Undo2 } from 'lucide-react'
import { boardPlacement, boardSchema, bringBoardItemToFront, commitBoard, componentConfigSchema, defaultBoard, defaultExperience, guestInteractionSchema, noteImages, normalizeBoardLayers, noteSchema, redoBoard, undoBoard, type BoardHistory, type BoardSnapshot, type ComponentConfig, type GuestInteraction, type Note } from '@folio/shared'
import BoardCanvas from '../../site/src/components/BoardCanvas'
import EditorDialog from './EditorDialog'
import { useUnsavedChanges } from './unsaved-changes'
import './board-editor.css'

async function request(path: string, options?: RequestInit) {
  const response = await fetch('/api/' + path, options)
  const value = await response.json()
  if (!response.ok) throw new Error(value.error)
  return value
}
const writeOptions = (value: unknown): RequestInit => ({ method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' }, body: JSON.stringify(value) })
async function uploadImage(file: File): Promise<string> {
  if (file.size > 12 * 1024 * 1024) throw new Error('图片须在 12 MiB 以内。')
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(new Error('无法读取图片。'))
    reader.readAsDataURL(file)
  })
  const data = await request('editor/upload', { ...writeOptions({ kind: 'image', filename: file.name, base64 }), method: 'POST' })
  if (typeof data.filename !== 'string') throw new Error('上传接口未返回媒体文件名。')
  return data.filename
}
function NumberField({ label, value, min, max, step = 1, change }: { label: string; value: number; min: number; max: number; step?: number; change: (value: number) => void }) {
  return <label>{label}<input type="number" min={min} max={max} step={step} value={value} onChange={event => { if (Number.isFinite(event.currentTarget.valueAsNumber)) change(event.currentTarget.valueAsNumber) }}/></label>
}

export default function BoardEditor({ onPublish }: { onPublish?: (snapshot: BoardSnapshot) => Promise<void> } = {}) {
  const [history, setHistory] = useState<BoardHistory>()
  const [selectedId, setSelectedId] = useState<string>()
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [editingNote, setEditingNote] = useState<Note>()
  const [initialNote, setInitialNote] = useState<Note>()
  const [itemError, setItemError] = useState('')
  const [interactions, setInteractions] = useState<GuestInteraction>(defaultExperience.pinboard)
  const [message, setMessage] = useState('正在读取灵感板…')
  const expected = useRef<Note[]>([])
  const components = useRef<ComponentConfig | null>(null)
  const replaceImages = useRef<HTMLInputElement>(null)
  useUnsavedChanges(history !== undefined && (JSON.stringify(history.present.notes) !== JSON.stringify(expected.current) || JSON.stringify(history.present.board) !== JSON.stringify(components.current?.board ?? defaultBoard)))
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([request('modules/notes', { signal: controller.signal }), request('modules/components', { signal: controller.signal }), request('modules/experience', { signal: controller.signal })]).then(([notes, settings, experience]) => {
      expected.current = notes.records
      components.current = settings.records
      setInteractions(guestInteractionSchema.parse(experience.records.pinboard))
      setHistory({ past: [], present: { notes: notes.records, board: settings.records.board ?? defaultBoard }, future: [] })
      setMessage('拖动对象调整位置，选中后使用旋转与缩放手柄。方向键也可移动对象。')
    }).catch((error: Error) => { if (!controller.signal.aborted) setMessage(error.message) })
    return () => controller.abort()
  }, [])
  function commit(snapshot: BoardSnapshot) { setHistory(previous => previous ? commitBoard(previous, snapshot) : previous) }
  async function boundary(action: () => Promise<void>) {
    setBusy(true)
    try { await action() } catch (error) { const message = error instanceof Error ? error.message : String(error); setMessage(message); setItemError(message) } finally { setBusy(false) }
  }
  if (!history) return <p className="notice" role="status">{message}</p>
  const { notes, board } = history.present
  const selected = editingNote
  const canvasSelection = notes.find(note => note.id === selectedId)
  function edit(note: Note) { const copy = structuredClone(note); setEditingNote(copy); setInitialNote(copy); setItemError('') }
  function updateNote(next: Note) { setEditingNote(next) }
  function style(next: NonNullable<Note['style']>) { if (selected) updateNote({ ...selected, style: { ...selected.style, ...next } }) }
  function placement(next: Partial<NonNullable<Note['placement']>>) {
    if (!selected) return
    updateNote({ ...selected, placement: { ...boardPlacement(selected, notes.indexOf(selected), notes.length), ...next } })
  }
  function create(kind: 'text' | 'magnet' | 'image') {
    const id = 'note-' + crypto.randomUUID()
    const position = { x: 20 + notes.length % 4 * 18, y: 35 + notes.length % 3 * 14, width: kind === 'magnet' ? 94 : 212, rotation: 0, z: notes.length }
    const note: Note = kind === 'image' ? { id, status: 'published', kind, image: '', caption: '', placement: { ...position, width: 174 } }
      : kind === 'text' ? { id, status: 'published', kind, text: '', signature: '', placement: position }
        : { id, status: 'published', kind, motif: 'mountain', label: '', motion: true, placement: position }
    edit(note)
  }
  async function files(list: FileList | null) {
    if (!list?.length) return
    const chosen = Array.from(list)
    await boundary(async () => {
      const images: string[] = []
      for (const file of chosen) images.push(await uploadImage(file))
      if (selected?.kind !== 'image') throw new Error('请先选择图片便签。')
      updateNote({ ...selected, image: images[0], images })
      setItemError('')
    })
  }
  async function saveSnapshot(snapshot: BoardSnapshot) {
    setBusy(true)
    try {
      const validNotes = normalizeBoardLayers(snapshot.notes.map(note => noteSchema.parse(note)))
      const validBoard = boardSchema.parse(snapshot.board)
      const current = components.current
      if (!current) throw new Error('组件配置尚未加载。')
      const result = await request('editor/board-layout', writeOptions({ notes: validNotes, board: validBoard, expectedNotes: expected.current, expectedComponents: current }))
      const savedNotes = result.notes.map((note: unknown) => noteSchema.parse(note))
      const savedComponents = componentConfigSchema.parse(result.components)
      expected.current = savedNotes
      components.current = savedComponents
      commit({ notes: savedNotes, board: validBoard })
      setMessage('布局已保存到本地内容文件。公开网站更新需后续构建与发布。')
    } finally { setBusy(false) }
  }
  const position = selected ? boardPlacement(selected, notes.indexOf(selected), notes.length) : undefined
  return <section className="board-editor" aria-label="灵感板可视化编辑器">
    <div className="board-toolbar">
      <button type="button" disabled={busy || !history.past.length} onClick={() => setHistory(undoBoard(history))}><Undo2 size={16}/>撤销</button>
      <button type="button" disabled={busy || !history.future.length} onClick={() => setHistory(redoBoard(history))}><Redo2 size={16}/>重做</button>
      <button type="button" disabled={busy} aria-pressed={preview} onClick={() => setPreview(!preview)}>{preview ? '返回编辑' : '访客预览'}</button>
      <button type="button" disabled={busy} onClick={() => void boundary(async () => { await request('editor/board-draft', writeOptions(history.present)); setMessage('草稿已保存。已发布布局保持原样。') })}>保存草稿</button>
      <button type="button" disabled={busy} onClick={() => void boundary(async () => { const draft = await request('editor/board-draft'); if (!draft) { setMessage('尚无已保存草稿。'); return } commit({ notes: draft.notes.map((note: unknown) => noteSchema.parse(note)), board: boardSchema.parse(draft.board) }); setMessage('已载入草稿，可继续编辑。') })}>载入草稿</button>
      <button type="button" disabled={busy} onClick={() => void boundary(() => saveSnapshot(history.present))}><Save size={16}/>保存布局</button>
      <button type="button" disabled={busy || !onPublish} title="第三阶段接入同步发布处理器" onClick={() => void boundary(async () => { if (onPublish) await onPublish(history.present) })}>保存并发布</button>
    </div>
    <p className="board-editor-message" role="status">{message}</p>
    <div className="board-editor-columns" inert={busy}>
      <aside className="board-materials" aria-label="素材和对象">
        <h2>素材</h2>
        <button type="button" disabled={busy} onClick={() => create('text')}><Plus size={16}/>文字便签</button>
        <button type="button" disabled={busy} onClick={() => create('image')}><ImagePlus size={16}/>图片便签</button>
        <button type="button" disabled={busy} onClick={() => create('magnet')}><Magnet size={16}/>冰箱贴</button>
        <h2>对象 · {notes.length}</h2>
        <ol className="board-object-list">{notes.map(note => <li key={note.id}><button type="button" aria-pressed={selectedId === note.id} onClick={() => { setSelectedId(note.id); setPreview(false) }}>{note.kind === 'text' ? note.text : note.kind === 'image' ? note.caption || '图片便签' : note.label || '冰箱贴'}</button><button type="button" onClick={() => edit(note)}>编辑</button><button type="button" onClick={() => void boundary(() => saveSnapshot({ board, notes: notes.map(item => item.id === note.id ? { ...item, status: item.status === 'published' ? 'hidden' : 'published' } : item) }))}>{note.status === 'published' ? '隐藏' : '显示'}</button></li>)}</ol>
        {canvasSelection && <button type="button" disabled={busy} onClick={() => { if (window.confirm('确定删除选中的灵感板物品？')) void boundary(async () => { await saveSnapshot({ board, notes: notes.filter(note => note.id !== canvasSelection.id) }); setSelectedId(undefined) }) }}><Trash2 size={16}/>删除选中对象</button>}
      </aside>
      <div className="board-editor-stage">
        <BoardCanvas notes={preview ? notes.filter(note => note.status === 'published') : notes} board={board} interactions={interactions} mediaBase="/api/editor/media/" editable={!preview} selectedId={selectedId} onSelect={setSelectedId} onCommit={next => commit({ notes: next, board })}/>
        <p>{preview ? '访客拖动不会写入布局。拖动开关在交互体验设置中管理。' : '画布实时显示当前编辑结果。'}</p>
        <details className="board-canvas-settings"><summary>画布设置</summary><div className="board-field-pair">
          <NumberField label="画布宽度" value={board.width} min={400} max={5000} change={width => commit({ notes, board: { ...board, width } })}/>
          <NumberField label="画布高度" value={board.height} min={200} max={5000} change={height => commit({ notes, board: { ...board, height } })}/>
        </div><label>画布背景<select value={board.background.type} onChange={event => commit({ notes, board: { ...board, background: event.currentTarget.value === 'solid' ? { type: 'solid', color: '#edf0f3' } : { type: 'dots' } } })}><option value="dots">浅色点阵</option><option value="solid">纯色</option>{board.background.type === 'image' && <option value="image">已配置图片</option>}</select></label>
          {board.background.type !== 'image' && <label>画布底色<input type="color" value={board.background.color ?? '#edf0f3'} onChange={event => commit({ notes, board: { ...board, background: { type: board.background.type === 'solid' ? 'solid' : 'dots', color: event.currentTarget.value } } })}/></label>}
        </details>
      </div>
      <aside className="board-properties" aria-label="对象属性"><h2>属性</h2>{canvasSelection && <><button type="button" onClick={() => edit(canvasSelection)}>编辑选中对象</button><p>位置、缩放和旋转也可直接在画布调整。</p></>}</aside>
    </div>
    <EditorDialog open={Boolean(editingNote)} title={selected?.kind === 'magnet' ? '编辑冰箱贴' : selected?.kind === 'image' ? '编辑图片便签' : '编辑文字便签'} large dirty={JSON.stringify(editingNote) !== JSON.stringify(initialNote)} saving={busy} error={itemError}
      onClose={() => { setEditingNote(undefined); setInitialNote(undefined) }} onSave={async () => {
        if (!editingNote) return
        if (editingNote.kind === 'image' && !editingNote.image) throw new Error('请先上传图片。')
        const note = noteSchema.parse(editingNote)
        const exists = notes.some(item => item.id === note.id)
        const next = exists ? notes.map(item => item.id === note.id ? note : item) : bringBoardItemToFront([...notes, note], note.id)
        await saveSnapshot({ board, notes: next })
        setSelectedId(note.id); setEditingNote(undefined); setInitialNote(undefined)
      }}><div className="board-properties">
        {!selected || !position ? <p>选择一个对象开始编辑。</p> : <>
          <label>显示状态<select value={selected.status} onChange={event => updateNote({ ...selected, status: event.currentTarget.value as Note['status'] })}><option value="published">公开</option><option value="draft">草稿</option><option value="hidden">隐藏</option></select></label>
          {selected.kind === 'text' && <><label>文字内容<textarea rows={5} required value={selected.text} onChange={event => updateNote({ ...selected, text: event.currentTarget.value })}/></label><label>署名（选填）<input value={selected.signature} onChange={event => updateNote({ ...selected, signature: event.currentTarget.value })}/></label></>}
          {selected.kind === 'image' && <><label>图片说明（选填）<input value={selected.caption} onChange={event => updateNote({ ...selected, caption: event.currentTarget.value })}/></label><button type="button" disabled={busy} onClick={() => replaceImages.current?.click()}>{selected.image ? '更换图片组' : '上传图片'}</button><input ref={replaceImages} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={event => { void files(event.currentTarget.files); event.currentTarget.value = '' }}/>{selected.image && <p>{noteImages(selected).length} 张图片</p>}<NumberField label="图片宽高比" value={selected.imageRatio ?? 1.75} min={.25} max={4} step={.05} change={imageRatio => updateNote({ ...selected, imageRatio })}/></>}
          {selected.kind === 'magnet' && <><label>冰箱贴文字<input value={selected.label} onChange={event => updateNote({ ...selected, label: event.currentTarget.value })}/></label><label>图案<select value={selected.motif} onChange={event => updateNote({ ...selected, motif: event.currentTarget.value as typeof selected.motif })}><option value="mountain">山野</option><option value="compass">指南针</option><option value="pine">松树</option></select></label><label className="board-check"><input type="checkbox" checked={selected.motion !== false} onChange={event => updateNote({ ...selected, motion: event.currentTarget.checked })}/>轻微摇摆</label></>}
          <div className="board-field-pair"><NumberField label="横坐标 %" value={position.x} min={0} max={100} step={.1} change={x => placement({ x })}/><NumberField label="纵坐标 %" value={position.y} min={0} max={100} step={.1} change={y => placement({ y })}/><NumberField label="宽度" value={position.width} min={40} max={1500} change={width => placement({ width })}/><NumberField label="高度" value={position.height === undefined ? selected.kind === 'text' ? 150 : selected.kind === 'image' ? 132 : 87 : position.height} min={40} max={1500} change={height => placement({ height })}/><NumberField label="旋转角度" value={position.rotation} min={-360} max={360} change={rotation => placement({ rotation })}/></div>
          <label>形状<select value={selected.style?.shape ?? 'paper'} onChange={event => style({ shape: event.currentTarget.value as NonNullable<Note['style']>['shape'] })}><option value="paper">原始样式</option><option value="rounded">圆角</option><option value="circle">圆形</option><option value="ticket">票据</option></select></label>
          <div className="board-field-pair"><label>背景颜色<input type="color" value={selected.style?.paperColor ?? (selected.kind === 'text' ? '#f4eac7' : selected.kind === 'image' ? '#fcfbf7' : '#dbe5d4')} onChange={event => style({ paperColor: event.currentTarget.value })}/></label><label>文字颜色<input type="color" value={selected.style?.inkColor ?? '#413e35'} onChange={event => style({ inkColor: event.currentTarget.value })}/></label></div>
          {selected.kind === 'text' && <><label>字体<select value={selected.style?.fontFamily ?? 'sans-serif'} onChange={event => style({ fontFamily: event.currentTarget.value })}><option value="sans-serif">无衬线</option><option value="serif">衬线</option><option value="monospace">等宽</option><option value="KaiTi, STKaiti, serif">楷体</option></select></label><div className="board-field-pair"><NumberField label="字号" value={selected.style?.fontSize ?? 14.56} min={10} max={96} step={.5} change={fontSize => style({ fontSize })}/><NumberField label="字重" value={selected.style?.fontWeight ?? 400} min={100} max={900} step={100} change={fontWeight => style({ fontWeight })}/><NumberField label="行距" value={selected.style?.lineHeight ?? 1.58} min={1} max={3} step={.05} change={lineHeight => style({ lineHeight })}/></div><label>对齐<select value={selected.style?.textAlign ?? 'left'} onChange={event => style({ textAlign: event.currentTarget.value as 'left' | 'center' | 'right' })}><option value="left">左对齐</option><option value="center">居中</option><option value="right">右对齐</option></select></label><label className="board-check"><input type="checkbox" checked={selected.style?.lined !== false} onChange={event => style({ lined: event.currentTarget.checked })}/>显示纸张横线</label></>}
          {(selected.kind !== 'image' || selected.image) && <div className="board-item-preview"><BoardCanvas notes={[{ ...selected, placement: { ...position, x: 50, y: 50, z: 0 } }]} board={{ width: 600, height: 360, background: { type: 'dots' } }} interactions={{ enabled: false, text: false, image: false, magnet: false }} mediaBase="/api/editor/media/"/></div>}
        </>}
      </div></EditorDialog>
  </section>
}
