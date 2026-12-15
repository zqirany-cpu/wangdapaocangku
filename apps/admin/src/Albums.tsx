import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Plus, Upload, Pencil, Trash2 } from 'lucide-react'
import { defaultCardSwap, type Album, type AlbumAction, type CardSwapConfig, type Photo, type PhotoLibrary } from '@folio/shared'
import PhotoStack from '../../site/src/components/PhotoStack'
import '../../site/src/styles/albums.css'
import EditorDialog from './EditorDialog'
import { statusLabels } from './records'
import './albums.css'

const endpoint = '/api/albums'
type NumberKey = Exclude<keyof CardSwapConfig, 'version' | 'autoplay' | 'draggable' | 'pauseOnHover'>
const swapFields: { key: NumberKey; label: string; min: number; max: number; step?: number }[] = [
  { key: 'width', label: '卡片宽度', min: 120, max: 1200 }, { key: 'height', label: '卡片高度', min: 100, max: 1200 },
  { key: 'cardDistance', label: '阶梯横向距离', min: 0, max: 100 }, { key: 'verticalDistance', label: '阶梯纵向距离', min: 0, max: 100 },
  { key: 'depth', label: '透视深度', min: 0, max: 150 }, { key: 'skewAmount', label: '倾斜角度', min: -20, max: 20 },
  { key: 'visibleCards', label: '可见层数', min: 1, max: 8 }, { key: 'delay', label: '轮换间隔 ms', min: 1000, max: 60000 },
  { key: 'speed', label: '动画时长 ms', min: 100, max: 400 }, { key: 'cardRadius', label: '卡片圆角', min: 0, max: 12 },
  { key: 'hoverSpread', label: '悬停展开', min: 0, max: .4, step: .01 }, { key: 'parallax', label: '轻微视差', min: 0, max: .3, step: .01 }
]
type UploadDraft = { files: File[]; title: string; alt: string; description: string; date: string; location: string }
type Edit =
  | { kind: 'album'; create: boolean; value: Album; initial: string }
  | { kind: 'photo'; value: Photo; initial: string }
  | { kind: 'upload'; albumId: string; value: UploadDraft }

async function requestLibrary(options?: RequestInit): Promise<PhotoLibrary> {
  const response = await fetch(endpoint, options)
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}
function shift(ids: string[], index: number, direction: -1 | 1) {
  const next = ids.slice()
  next.splice(index + direction, 0, next.splice(index, 1)[0])
  return next
}
function OrderButtons({ label, index, length, move }: { label: string; index: number; length: number; move: (direction: -1 | 1) => void }) {
  return <div className="album-order">
    <button type="button" aria-label={'上移' + label} disabled={index === 0} onClick={() => move(-1)}><ChevronUp size={16}/></button>
    <button type="button" aria-label={'下移' + label} disabled={index === length - 1} onClick={() => move(1)}><ChevronDown size={16}/></button>
  </div>
}
function imageData(file: File): Promise<string> {
  if (file.size > 12 * 1024 * 1024) throw new Error('单张图片大小须在 12 MiB 以内。')
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(new Error('无法读取所选图片。'))
    reader.readAsDataURL(file)
  })
}

export default function Albums({ onChange }: { onChange?: () => void }) {
  const [library, setLibrary] = useState<PhotoLibrary>()
  const [selected, setSelected] = useState<string>()
  const [edit, setEdit] = useState<Edit>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    requestLibrary({ signal: controller.signal }).then(setLibrary).catch((error: Error) => {
      if (!controller.signal.aborted) setMessage(error.message)
    })
    return () => controller.abort()
  }, [])

  async function commit(action: AlbumAction): Promise<PhotoLibrary> {
    setBusy(true); setMessage('')
    try {
      const updated = await requestLibrary({ method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Folio-Admin': '1' }, body: JSON.stringify(action) })
      setLibrary(updated); onChange?.(); setMessage('已保存')
      return updated
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); throw error }
    finally { setBusy(false) }
  }
  const run = (action: AlbumAction) => { void commit(action).catch(() => {}) }
  if (!library) return <p className="notice" role="status">{message || '正在读取相册…'}</p>
  const { albums, photos } = library
  const album = albums.find(item => item.id === selected)
  const items = album ? photos.filter(photo => photo.albumId === album.id) : []
  function openAlbum(value?: Album) {
    const draft: Album = value ? structuredClone(value) : { id: 'new-album', name: '', status: 'published', coverPhotoId: null, cardSwap: { ...defaultCardSwap } }
    setMessage(''); setEdit({ kind: 'album', create: !value, value: draft, initial: JSON.stringify(draft) })
  }
  function openPhoto(value: Photo) { setMessage(''); const draft = structuredClone(value); setEdit({ kind: 'photo', value: draft, initial: JSON.stringify(draft) }) }
  const patchAlbum = (change: Partial<Album>) => { if (edit?.kind === 'album') setEdit({ ...edit, value: { ...edit.value, ...change } }) }
  const patchPhoto = (change: Partial<Photo>) => { if (edit?.kind === 'photo') setEdit({ ...edit, value: { ...edit.value, ...change } }) }
  const patchUpload = (change: Partial<UploadDraft>) => { if (edit?.kind === 'upload') setEdit({ ...edit, value: { ...edit.value, ...change } }) }
  const swap = edit?.kind === 'album' ? edit.value.cardSwap ?? defaultCardSwap : defaultCardSwap
  const patchSwap = (change: Partial<CardSwapConfig>) => patchAlbum({ cardSwap: { ...swap, ...change, version: 22 } })
  const dirty = edit ? edit.kind === 'upload' ? edit.value.files.length > 0 || Object.entries(edit.value).some(([key, value]) => key !== 'files' && value !== '') : JSON.stringify(edit.value) !== edit.initial : false
  async function saveEdit() {
    if (!edit) return
    if (edit.kind === 'album') {
      const value = edit.value
      await commit(edit.create ? { action: 'create', name: value.name, status: value.status, cardSwap: value.cardSwap } :
        { action: 'update', albumId: value.id, name: value.name, status: value.status, coverPhotoId: value.coverPhotoId, cardSwap: value.cardSwap })
    } else if (edit.kind === 'photo') {
      const value = edit.value
      await commit({ action: 'updatePhoto', photoId: value.id, title: value.title, alt: value.alt, description: value.description, date: value.date, location: value.location, status: value.status })
    } else {
      if (!edit.value.files.length) throw new Error('请选择图片文件。')
      setBusy(true); setMessage('')
      try {
        const files = []
        for (const file of edit.value.files) files.push({
          filename: file.name, base64: await imageData(file), title: edit.value.title, alt: edit.value.alt,
          description: edit.value.description, date: edit.value.date, location: edit.value.location
        })
        await commit({ action: 'uploadMany', albumId: edit.albumId, files })
      } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); throw error }
      finally { setBusy(false) }
    }
    setEdit(undefined)
  }
  function removeAlbum(current: Album) {
    const count = photos.filter(photo => photo.albumId === current.id).length
    if (count) { setMessage('请先移出或删除相册中的照片，再删除相册。'); return }
    if (window.confirm('删除空相册「' + current.name + '」？')) run({ action: 'delete', albumId: current.id })
  }
  return <div className="album-manager">
    <div className="album-toolbar">
      {album ? <><button type="button" onClick={() => setSelected(undefined)}>返回相册列表</button><h2>{album.name}</h2>
        <button type="button" disabled={busy} onClick={() => openAlbum(album)}><Pencil size={16}/>编辑相册</button>
        <button type="button" disabled={busy} onClick={() => { setMessage(''); setEdit({ kind: 'upload', albumId: album.id, value: { files: [], title: '', alt: '', description: '', date: '', location: '' } }) }}><Upload size={16}/>上传照片</button></> :
        <><h2>相册列表</h2><button type="button" disabled={busy} onClick={() => openAlbum()}><Plus size={16}/>添加相册</button></>}
    </div>
    {!album ? <ul className="album-directory">{albums.map((item, index) => {
      const albumPhotos = photos.filter(photo => photo.albumId === item.id)
      const cover = albumPhotos.find(photo => photo.id === item.coverPhotoId) ?? albumPhotos[0]
      return <li className="panel" key={item.id}><button type="button" className="album-directory-open" onClick={() => setSelected(item.id)}>
        {cover ? <img src={endpoint + '/media/' + encodeURIComponent(cover.id)} alt=""/> : <span className="album-cover-empty"/>}
        <span><strong>{item.name}</strong><small>{albumPhotos.length} 张 · {statusLabels[item.status]}</small></span></button>
        <div className="album-row-actions"><OrderButtons label={'相册 ' + item.name} index={index} length={albums.length} move={direction => run({ action: 'orderAlbums', ids: shift(albums.map(album => album.id), index, direction) })}/>
          <button type="button" disabled={busy} onClick={() => openAlbum(item)}>编辑</button>
          <button type="button" disabled={busy} onClick={() => run({ action: 'update', albumId: item.id, status: item.status === 'published' ? 'hidden' : 'published' })}>{item.status === 'published' ? '隐藏' : '显示'}</button>
          <button type="button" aria-label={'删除相册 ' + item.name} disabled={busy} onClick={() => removeAlbum(item)}><Trash2 size={16}/></button></div>
      </li>
    })}</ul> : <>
      <ul className="album-photos panel">{items.map((photo, index) => <li key={photo.id}>
        <button type="button" className="album-photo-open" aria-label={'编辑照片 ' + (index + 1)} onClick={() => openPhoto(photo)}><img src={endpoint + '/media/' + encodeURIComponent(photo.id)} alt=""/>
          <span>{photo.title && <strong>{photo.title}</strong>}<small>{statusLabels[photo.status]}{photo.date && ' · ' + photo.date}</small></span></button>
        <div className="album-row-actions"><OrderButtons label={'照片 ' + (index + 1)} index={index} length={items.length} move={direction => run({ action: 'orderPhotos', albumId: album.id, ids: shift(items.map(item => item.id), index, direction) })}/>
          <button type="button" disabled={busy} onClick={() => openPhoto(photo)}>编辑</button>
          <button type="button" disabled={busy} onClick={() => run({ action: 'updatePhoto', photoId: photo.id, status: photo.status === 'published' ? 'hidden' : 'published' })}>{photo.status === 'published' ? '隐藏' : '显示'}</button>
          <button type="button" disabled={busy} onClick={() => run({ action: 'update', albumId: album.id, coverPhotoId: photo.id })}>{album.coverPhotoId === photo.id ? '当前封面' : '设为封面'}</button>
          {albums.length > 1 && <select aria-label={'移动照片 ' + (index + 1)} value="" disabled={busy} onChange={event => { if (event.target.value) run({ action: 'move', photoId: photo.id, albumId: event.target.value }) }}><option value="">移动到相册</option>{albums.filter(other => other.id !== album.id).map(other => <option value={other.id} key={other.id}>{other.name}</option>)}</select>}
          <button type="button" aria-label={'删除照片 ' + (index + 1)} disabled={busy} onClick={() => { if (window.confirm('删除这张照片记录？媒体文件将保留。')) run({ action: 'deletePhoto', photoId: photo.id }) }}><Trash2 size={16}/></button>
        </div>
      </li>)}</ul>
      {!items.length && <p className="notice">相册中还没有照片。</p>}
      <div className="album-live-preview"><h3>相册预览</h3><PhotoStack albumId={album.id} photos={items.filter(photo => photo.status === 'published')} coverPhotoId={album.coverPhotoId} config={album.cardSwap} mediaUrl={file => '/api/editor/media/' + encodeURIComponent(file)}/></div>
    </>}
    {!albums.length && <p className="notice">还没有相册，点击添加相册开始。</p>}
    <p role="status" aria-live="polite" className="album-feedback">{message}</p>
    <EditorDialog open={!!edit} title={edit?.kind === 'album' ? edit.create ? '添加相册' : '编辑相册' : edit?.kind === 'photo' ? '编辑照片' : '上传照片'}
      dirty={dirty} saving={busy} error={message === '已保存' ? '' : message} onSave={saveEdit} onClose={() => { setEdit(undefined); setMessage('') }} large={edit?.kind === 'album'}>
      {edit?.kind === 'album' && <div className="album-dialog-fields">
        <label>相册名称<input required value={edit.value.name} onChange={event => patchAlbum({ name: event.target.value })}/></label>
        <label>显示状态<select value={edit.value.status} onChange={event => patchAlbum({ status: event.target.value as Album['status'] })}>{Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        {!edit.create && <label>封面<select value={edit.value.coverPhotoId ?? ''} onChange={event => patchAlbum({ coverPhotoId: event.target.value || null })}><option value="">自动使用首张公开照片</option>{photos.filter(photo => photo.albumId === edit.value.id).map((photo, index) => <option key={photo.id} value={photo.id}>{photo.title || '照片 ' + (index + 1)}</option>)}</select></label>}
        <h3>Card Swap 参数</h3><div className="album-swap-grid">{swapFields.map(({ key, label, min, max, step }) => <label key={key}>{label}<input type="number" min={min} max={max} step={step === undefined ? 1 : step} value={swap[key]} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) patchSwap({ [key]: event.target.valueAsNumber }) }}/></label>)}
          {(['autoplay', 'draggable', 'pauseOnHover'] as const).map(key => <label className="album-checkbox" key={key}><input type="checkbox" checked={swap[key]} onChange={event => patchSwap({ [key]: event.target.checked })}/>{{ autoplay: '自动轮换', draggable: '允许拖动', pauseOnHover: '悬停暂停' }[key]}</label>)}</div>
        <div className="album-live-preview"><PhotoStack albumId={edit.value.id} photos={photos.filter(photo => photo.albumId === edit.value.id && photo.status === 'published')} coverPhotoId={edit.value.coverPhotoId} config={swap} mediaUrl={file => '/api/editor/media/' + encodeURIComponent(file)}/></div>
      </div>}
      {edit?.kind === 'photo' && <div className="album-dialog-fields"><img className="album-edit-image" src={endpoint + '/media/' + encodeURIComponent(edit.value.id)} alt=""/>
        <label>标题 选填<input maxLength={160} value={edit.value.title} onChange={event => patchPhoto({ title: event.target.value })}/></label>
        <label>说明 选填<textarea maxLength={4000} value={edit.value.description === undefined ? '' : edit.value.description} onChange={event => patchPhoto({ description: event.target.value })}/></label>
        <label>替代文字 选填<input maxLength={1000} value={edit.value.alt} onChange={event => patchPhoto({ alt: event.target.value })}/></label>
        <label>拍摄日期 选填<input type="date" value={edit.value.date} onChange={event => patchPhoto({ date: event.target.value })}/></label>
        <label>拍摄地点 选填<input maxLength={400} value={edit.value.location === undefined ? '' : edit.value.location} onChange={event => patchPhoto({ location: event.target.value })}/></label>
        <label>显示状态<select value={edit.value.status} onChange={event => patchPhoto({ status: event.target.value as Photo['status'] })}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div>}
      {edit?.kind === 'upload' && <div className="album-dialog-fields"><p>直接加入当前相册，可一次上传多张，标题与说明均可稍后补充。</p>
        <label>图片文件<input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={event => {
          const files = Array.from(event.target.files ?? [])
          if (files.length > 20 || files.some(file => file.size > 12 * 1024 * 1024) || files.reduce((sum, file) => sum + file.size, 0) > 60 * 1024 * 1024) { patchUpload({ files: [] }); setMessage('最多 20 张，单张 12 MiB，总大小不超过 60 MiB。'); return }
          setMessage(''); patchUpload({ files, ...(files.length === 1 ? {} : { title: '', alt: '', description: '', date: '', location: '' }) })
        }}/></label><ul className="album-upload-files">{edit.value.files.map((file, index) => <li key={index}>{file.name}</li>)}</ul>
        {edit.value.files.length === 1 && <><label>标题 选填<input value={edit.value.title} maxLength={160} onChange={event => patchUpload({ title: event.target.value })}/></label><label>说明 选填<textarea value={edit.value.description} maxLength={4000} onChange={event => patchUpload({ description: event.target.value })}/></label>
          <label>拍摄日期 选填<input type="date" value={edit.value.date} onChange={event => patchUpload({ date: event.target.value })}/></label><label>拍摄地点 选填<input value={edit.value.location} maxLength={400} onChange={event => patchUpload({ location: event.target.value })}/></label></>}
      </div>}
    </EditorDialog>
  </div>
}
