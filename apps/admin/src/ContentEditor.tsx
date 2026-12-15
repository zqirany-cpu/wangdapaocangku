import { useEffect, useRef, useState, type ReactNode } from 'react'
import Markdown from 'react-markdown'
import type { Content, ContentStatus, ExperienceConfig, Profile, SocialLink, Article, Project } from '@folio/shared'
import { request, write, upload } from './editor-api'
import EditorDialog from './EditorDialog'
import { IntroLivePreview } from './IntroSettings'
import { useUnsavedChanges } from './unsaved-changes'
import './editor.css'

type BasicId = 'profile' | 'socials' | 'articles' | 'projects' | 'layout' | 'appearance' | 'components'
type Row = SocialLink | Article | Project
const newId = (prefix: string) => prefix + '-' + crypto.randomUUID().slice(0, 8)
const platforms: Array<[SocialLink['platform'], string]> = [['website','网站'],['github','GitHub'],['mail','邮件'],['instagram','Instagram'],['qq','QQ'],['wechat','微信'],['xiaohongshu','小红书'],['douyin','抖音'],['xianyu','闲鱼'],['bilibili','哔哩哔哩'],['weibo','微博'],['custom','自定义']]
function Status({ value, onChange }: { value: ContentStatus; onChange: (value: ContentStatus) => void }) {
  return <label>状态<select value={value} onChange={event => onChange(event.target.value as ContentStatus)}><option value="published">公开</option><option value="draft">草稿</option><option value="hidden">隐藏</option></select></label>
}
function Field({ label, value, change, multiline = false, required = false }: { label: string; value: string; change: (value: string) => void; multiline?: boolean; required?: boolean }) {
  return <label className={multiline ? 'wide' : undefined}>{label}{multiline ? <textarea value={value} required={required} onChange={event => change(event.target.value)}/> : <input value={value} required={required} onChange={event => change(event.target.value)}/>}</label>
}
function MediaField({ label, value, onChange, onError, onBusy, required = false }: { label: string; value?: string; onChange: (value: string | undefined) => void; onError: (value: string) => void; onBusy: (busy: boolean) => void; required?: boolean }) {
  return <div className="content-media-field"><label>{label}{value && <img className="media-thumb" src={'/api/editor/media/' + encodeURIComponent(value)} alt={label}/>}<input type="file" accept="image/jpeg,image/png,image/webp" required={required && !value} onChange={event => {
    const file = event.target.files?.[0]
    if (!file) return
    onBusy(true)
    void upload(file).then(onChange).catch(error => onError(error.message)).finally(() => onBusy(false))
  }}/></label>{value && !required && <button type="button" onClick={() => onChange(undefined)}>移除{label}</button>}</div>
}

export default function ContentEditor({ id }: { id: BasicId }) {
  const [value, setValue] = useState<Content[BasicId]>()
  const [original, setOriginal] = useState<Content[BasicId]>()
  const [message, setMessage] = useState('正在读取…')
  const [saving, setSaving] = useState(false)
  const [uploads, setUploads] = useState(0)
  const [draft, setDraft] = useState<Row>()
  const [initialDraft, setInitialDraft] = useState<Row>()
  const [dialogError, setDialogError] = useState('')
  const [tagsText, setTagsText] = useState('')
  const [experience, setExperience] = useState<ExperienceConfig>()
  const dragged = useRef<string | undefined>(undefined)
  useUnsavedChanges(value !== undefined && original !== undefined && JSON.stringify(value) !== JSON.stringify(original))
  useEffect(() => {
    const controller = new AbortController()
    setValue(undefined)
    request<{ records: Content[BasicId] }>('/api/modules/' + id, { signal: controller.signal }).then(data => { setValue(data.records); setOriginal(data.records); setMessage('') })
      .catch(error => { if (!controller.signal.aborted) setMessage(error.message) })
    if (id === 'profile') request<{ records: ExperienceConfig }>('/api/modules/experience', { signal: controller.signal }).then(data => setExperience(data.records)).catch(error => { if (!controller.signal.aborted) setMessage(error.message) })
    return () => controller.abort()
  }, [id])
  const busy = saving || uploads > 0
  const uploading = (active: boolean) => setUploads(count => count + (active ? 1 : -1))
  async function persist(records: Content[BasicId]) {
    if (original === undefined) throw new Error('原始版本尚未读取。')
    setSaving(true); setDialogError('')
    try {
      const result = await write<{ records: Content[BasicId] }>('/api/editor/' + id, { records, expected: original })
      setValue(result.records); setOriginal(result.records); setMessage('已保存')
    } finally { setSaving(false) }
  }
  async function run(action: () => Promise<void>) { try { await action() } catch (error) { setMessage(error instanceof Error ? error.message : String(error)) } }
  if (value === undefined) return <p role="status">{message}</p>
  const isCollection = id === 'socials' || id === 'articles' || id === 'projects'
  if (isCollection) {
    const rows = value as Row[]
    const nouns = { socials: '社交链接', articles: '文章', projects: '项目' }
    const noun = nouns[id as keyof typeof nouns]
    const name = (row: Row) => 'label' in row ? row.label : row.title
    function edit(row: Row) { const copy = structuredClone(row); setDraft(copy); setInitialDraft(copy); setTagsText('tags' in row ? row.tags.join(', ') : ''); setDialogError('') }
    function add() {
      const record = id === 'socials'
        ? { id: newId('link'), status: 'draft', platform: 'website', label: '网站' }
        : { id: newId(id === 'articles' ? 'article' : 'project'), status: 'draft', title: '', englishTitle: '', summary: '', date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date()), body: '', order: rows.length, ...(id === 'projects' ? { tags: [] } : {}) }
      edit(record as Row)
    }
    function patch(next: Partial<Row>) { setDraft(current => current ? { ...current, ...next } as Row : current) }
    async function order(from: number, to: number) {
      if (from === to || to < 0 || to >= rows.length) return
      const next = [...rows]
      next.splice(to, 0, next.splice(from, 1)[0])
      await persist((id === 'socials' ? next : next.map((row, index) => ({ ...row, order: index }))) as Content[BasicId])
    }
    let fields: ReactNode
    if (draft && id === 'socials') {
      const link = draft as SocialLink
      fields = <div className="edit-fields">
        <label>平台<select value={link.platform} onChange={event => {
          const platform = event.target.value as SocialLink['platform']
          const previousName = platforms.find(([key]) => key === link.platform)?.[1]
          patch({ platform, ...(link.label === previousName ? { label: platforms.find(([key]) => key === platform)![1] } : {}) })
        }}>{platforms.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <Field label="显示名称" value={link.label} required change={label => patch({ label })}/>
        <Field label="链接地址（选填）" value={link.url === undefined ? '' : link.url} change={url => patch({ url: url.trim() ? url : undefined })}/>
        <Field label="账号（选填）" value={link.handle === undefined ? '' : link.handle} change={handle => patch({ handle: handle.trim() ? handle : undefined })}/>
        <MediaField label="自定义图标" value={link.icon} onChange={icon => patch({ icon })} onError={setDialogError} onBusy={uploading}/>
        <MediaField label="二维码" value={link.qrCode} onChange={qrCode => patch({ qrCode })} onError={setDialogError} onBusy={uploading}/>
        <Status value={link.status} onChange={status => patch({ status })}/>
      </div>
    } else if (draft) {
      const entry = draft as Article | Project
      fields = <div className="edit-fields">
        <Field label="标题" value={entry.title} required change={title => patch({ title })}/>
        <label>日期<input type="date" required value={entry.date} onChange={event => patch({ date: event.target.value })}/></label>
        <Status value={entry.status} onChange={status => patch({ status })}/>
        <MediaField label="封面（选填）" value={entry.cover} onChange={cover => patch({ cover })} onError={setDialogError} onBusy={uploading}/>
        <Field label="英文标题（选填）" value={entry.englishTitle === undefined ? '' : entry.englishTitle} change={englishTitle => patch({ englishTitle })}/>
        <Field label="摘要（选填）" value={entry.summary === undefined ? '' : entry.summary} multiline change={summary => patch({ summary })}/>
        {'tags' in entry && <Field label="标签（逗号分隔，选填）" value={tagsText} change={text => { setTagsText(text); patch({ tags: text.split(/[,，]/).map(tag => tag.trim()).filter(Boolean) }) }}/ >}
        <Field label="Markdown 正文" value={entry.body} required multiline change={body => patch({ body })}/>
        <details className="wide content-markdown-preview"><summary>正文预览</summary><Markdown>{entry.body}</Markdown></details>
      </div>
    }
    return <section className="editor-form content-manager">
      <div className="edit-toolbar"><button type="button" disabled={busy} onClick={add}>添加{noun}</button><p role="status">{message}</p></div>
      <ul className="content-record-list">{rows.map((row, index) => <li key={row.id} draggable={!busy} onDragStart={() => { dragged.current = row.id }} onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault(); const from = rows.findIndex(item => item.id === dragged.current); dragged.current = undefined
        if (from >= 0) void run(() => order(from, index))
      }}>
        <div className="content-record-name"><strong>{name(row)}</strong><small>{row.status === 'published' ? '公开' : row.status === 'hidden' ? '隐藏' : '草稿'}{'date' in row && ' · ' + row.date}</small></div>
        <div className="content-row-actions"><button type="button" disabled={busy} onClick={() => edit(row)}>编辑</button><button type="button" disabled={busy} onClick={() => void run(() => persist(rows.map(item => item.id === row.id ? { ...item, status: item.status === 'published' ? 'hidden' : 'published' } : item) as Content[BasicId]))}>{row.status === 'published' ? '隐藏' : '显示'}</button>
          <button type="button" aria-label={'上移' + name(row)} disabled={busy || index === 0} onClick={() => void run(() => order(index, index - 1))}>上移</button><button type="button" aria-label={'下移' + name(row)} disabled={busy || index === rows.length - 1} onClick={() => void run(() => order(index, index + 1))}>下移</button>
          <button type="button" disabled={busy} onClick={() => { if (window.confirm('确定删除' + noun + '「' + name(row) + '」？原媒体文件将保留。')) void run(() => persist(rows.filter(item => item.id !== row.id) as Content[BasicId])) }}>删除</button>
        </div>
      </li>)}</ul>
      <EditorDialog open={Boolean(draft)} title={'编辑' + noun} dirty={JSON.stringify(draft) !== JSON.stringify(initialDraft)} saving={busy} error={dialogError} large={id !== 'socials'} onClose={() => { setDraft(undefined); setInitialDraft(undefined) }} onSave={async () => {
        if (!draft) return
        const found = rows.some(row => row.id === draft.id)
        const next = found ? rows.map(row => row.id === draft.id ? draft : row) : [...rows, draft]
        await persist(next as Content[BasicId]); setDraft(undefined); setInitialDraft(undefined)
      }}><div className="editor-form">{fields}</div></EditorDialog>
    </section>
  }
  let editor: ReactNode
  if (id === 'profile') {
    const profile = value as Profile | null
    const update = (change: Partial<Profile>) => { if (profile) setValue({ ...profile, ...change }) }
    editor = profile ? <><div className="edit-fields">
      <Field label="中文名" value={profile.name} required change={name => update({ name })}/><Field label="英文名" value={profile.englishName} required change={englishName => update({ englishName })}/>
      <Field label="身份" value={profile.role} change={role => update({ role })}/>
      <Status value={profile.status} onChange={status => update({ status })}/>
      <Field label="个人简介" value={profile.introduction} multiline change={introduction => update({ introduction })}/>
      <MediaField label="头像" value={profile.avatar} required onChange={avatar => { if (avatar) update({ avatar }) }} onError={setMessage} onBusy={uploading}/>
      <label>头像形状<select value={profile.avatarShape} onChange={event => update({ avatarShape: event.target.value as Profile['avatarShape'] })}><option value="circle">圆形</option><option value="square">方形</option><option value="rounded">圆角方形</option></select></label>
      {profile.avatarShape === 'rounded' && <label>圆角 %<input type="range" min="0" max="50" value={profile.avatarRadius} onChange={event => update({ avatarRadius: Number(event.target.value) })}/><span>{profile.avatarRadius}%</span></label>}
    </div>{experience && profile.avatar ? <IntroLivePreview value={experience} profileOverride={profile}/> : <div className="profile-edit-preview">{profile.avatar && <img src={'/api/editor/media/' + encodeURIComponent(profile.avatar)} alt={profile.name} style={{ borderRadius: profile.avatarShape === 'circle' ? '50%' : profile.avatarShape === 'square' ? 0 : profile.avatarRadius + '%' }}/>}<div><h2>{profile.name}</h2><p className="content-english-name">{profile.englishName}</p><p className="content-introduction">{profile.introduction}</p></div></div>}</>
      : <button type="button" onClick={() => setValue({ id: 'profile', status: 'draft', name: '', englishName: '', role: '', introduction: '', avatar: '', avatarShape: 'circle', avatarRadius: 20 })}>创建个人资料</button>
  } else if (id === 'appearance') {
    const config = value as Content['appearance']
    editor = <div className="edit-fields"><Field label="网站标题" value={config.siteTitle} change={siteTitle => setValue({ ...config, siteTitle })}/><Field label="导航名称" value={config.navTitle} change={navTitle => setValue({ ...config, navTitle })}/><label>最大内容宽度 px<input type="number" min="900" max="1600" value={config.maxWidth} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) setValue({ ...config, maxWidth: event.target.valueAsNumber }) }}/></label><Status value={config.status} onChange={status => setValue({ ...config, status })}/></div>
  } else if (id === 'layout') {
    const config = value as Content['layout']
    const labels = { profile: '个人资料', schedule: '内嵌排期', board: '灵感板', articles: '文章', photos: '多相册' }
    editor = <>{(Object.keys(labels) as (keyof typeof labels)[]).map(key => <label className="inline" key={key}><input type="checkbox" checked={config.sections.includes(key)} onChange={event => setValue({ ...config, sections: event.target.checked ? [...config.sections, key] : config.sections.filter(section => section !== key) })}/>{labels[key]}</label>)}{config.sections.map((key, index) => <div className="edit-toolbar" key={key}><span>{labels[key]}</span><button type="button" disabled={index === 0} onClick={() => { const sections = [...config.sections]; [sections[index - 1], sections[index]] = [sections[index]!, sections[index - 1]!]; setValue({ ...config, sections }) }}>上移</button><button type="button" disabled={index === config.sections.length - 1} onClick={() => { const sections = [...config.sections]; [sections[index], sections[index + 1]] = [sections[index + 1]!, sections[index]!]; setValue({ ...config, sections }) }}>下移</button></div>)}</>
  } else {
    const config = value as Content['components']
    editor = <div className="edit-fields"><label className="inline"><input type="checkbox" checked={config.musicPlayer} onChange={event => setValue({ ...config, musicPlayer: event.target.checked })}/>迷你播放器</label>{(['articleLimit', 'photoLimit'] as const).map(key => <label key={key}>{key === 'articleLimit' ? '首页文章数量' : '每册展示层数上限'}<input type="number" min="0" value={config[key]} onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) setValue({ ...config, [key]: event.target.valueAsNumber }) }}/></label>)}</div>
  }
  return <div className="editor-form"><fieldset className="content-settings" disabled={busy}>{editor}</fieldset><div className="edit-toolbar"><button type="button" className="primary" disabled={busy} onClick={() => void run(() => persist(value))}>{saving ? '保存中…' : '保存'}</button><p role="status">{message}</p></div></div>
}
