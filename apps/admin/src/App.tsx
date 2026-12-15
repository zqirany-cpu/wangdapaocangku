import { useEffect, useRef, useState } from 'react'
import {
  Aperture, BookOpen, CalendarDays, Camera, CircleUserRound,
  CloudSun, FolderOpen, Grid2X2, Image, Layers3, LayoutDashboard, Link2, Mail,
  Music2, Palette, PanelLeftClose, Settings2, SlidersHorizontal, StickyNote, Sparkles, Disc3, type LucideIcon
} from 'lucide-react'
import { adminRoute, legacyAdminRoutes, modules, navigationModules, type ModuleId, type Summary } from '@folio/local-server/contracts'
import { statusLabels } from './records'
import Albums from './Albums'
import Headings from './Headings'
import BoardEditor from './BoardEditor'
import MusicEditor from './MusicEditor'
import ScheduleEditor from './ScheduleEditor'
import ContentEditor from './ContentEditor'
import { BackgroundEditor } from './SettingsEditors'
import WeatherEditor from './WeatherEditor'
import ExperienceEditor from './ExperienceEditor'
import LanyardEditor from './LanyardEditor'
import NoticesEditor from './NoticesEditor'
import { confirmDiscardChanges, hasUnsavedChanges } from './unsaved-changes'

const icons: Record<ModuleId, LucideIcon> = {
  notices: Mail, albums: Image, headings: SlidersHorizontal,
  articles: BookOpen, projects: FolderOpen, photos: Camera, music: Music2, profile: CircleUserRound,
  socials: Link2, weather: CloudSun, schedule: CalendarDays, notes: StickyNote, layout: Grid2X2,
  appearance: Palette, background: Image, components: SlidersHorizontal, experience: Sparkles, musicAlbums: Disc3, lanyard: CircleUserRound
}
const groups = ['内容管理', '个人信息', '网站设置']
const archive = ['notices', 'articles', 'projects', 'albums', 'music'] as const

const route = () => adminRoute(location.hash.slice(1))

type Resource<T> =
  | { url: string; value: T; state: 'ready' }
  | { url: string; message: string; state: 'failed' }
  | { state: 'loading' }

function useResource<T>(url: string, revision = 0): Resource<T> {
  const [result, setResult] = useState<Resource<T>>({ state: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    async function read() {
      try {
        const response = await fetch(url, { signal: controller.signal })
        const body = await response.json()
        if (!response.ok) throw new Error(body.error)
        setResult({ state: 'ready', url, value: body })
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ state: 'failed', url, message: error instanceof Error ? error.message : String(error) })
        }
      }
    }
    void read()
    return () => controller.abort()
  }, [url, revision])
  return result.state !== 'loading' && result.url === url ? result : { state: 'loading' }
}

function Notice({ resource }: { resource: { state: 'loading' } | { state: 'failed'; message: string } }) {
  return <p className="notice" role="status">{resource.state === 'loading' ? '正在读取本地内容…' : resource.message}</p>
}

function Dashboard({ summary }: { summary: Summary }) {
  const { publication } = summary
  const total = publication.published + publication.draft + publication.hidden
  return <>
    <div className="section-heading"><h2>内容管理</h2></div>
    <div className="metric-grid">{archive.map(id => {
      const Icon = icons[id]
      const module = modules.find(item => item.id === id)!
      return <a key={id} href={`#${id}`} className="metric panel">
        <Icon aria-hidden="true" size={20} /><strong>{summary.counts[id]}</strong><span>{module.label}</span>
      </a>
    })}</div>
    <div className="dashboard-columns">
      <section className="panel">
        <div className="panel-heading"><h2>最近内容</h2><CalendarDays size={18} aria-hidden="true" /></div>
        {summary.recent.length ? <ul className="recent">{summary.recent.map(item => {
          const Icon = icons[item.module]
          return <li key={`${item.module}/${item.id}`}><a href={`#${adminRoute(item.module)}`}>
            <Icon size={17} aria-hidden="true" /><span>{item.title}</span><time>{item.date}</time>
          </a></li>
        })}</ul> : <p className="empty">资料库中还没有文章、项目或照片。</p>}
      </section>
      <section className="panel">
        <div className="panel-heading"><h2>发布状态</h2><Layers3 size={18} aria-hidden="true" /></div>
        <div className="state-total"><strong>{total}</strong><span>条内容</span></div>
        <dl className="status-list">{(Object.keys(publication) as (keyof typeof publication)[]).map(status =>
          <div key={status}><dt><i className={`swatch ${status}`} />{statusLabels[status]}</dt><dd>{publication[status]}</dd></div>
        )}</dl>
      </section>
    </div>
  </>
}

export function App() {
  const [page, setPage] = useState(route)
  const [mobileNav, setMobileNav] = useState(false)
  const [revision, refresh] = useState(0)
  const [settingsTab, setSettingsTab] = useState(location.hash === '#components' ? 'components' : location.hash === '#headings' ? 'headings' : 'main')
  const currentHash = useRef(location.hash)
  const currentView = useRef({ page, settingsTab })
  const summary = useResource<Summary>('/api/summary', revision)
  const current = modules.find(module => module.id === page)
  useEffect(() => {
    const change = () => {
      const previous = location.hash.slice(1)
      const nextPage = adminRoute(previous)
      const nextTab = previous === 'components' ? 'components' : previous === 'headings' ? 'headings' : 'main'
      if ((nextPage !== currentView.current.page || nextTab !== currentView.current.settingsTab) && !confirmDiscardChanges()) {
        history.replaceState(history.state, '', currentHash.current || location.pathname + location.search)
        return
      }
      setSettingsTab(nextTab)
      if (Object.hasOwn(legacyAdminRoutes, previous)) history.replaceState(history.state, '', '#' + adminRoute(previous))
      currentHash.current = location.hash
      currentView.current = { page: nextPage, settingsTab: nextTab }
      setPage(nextPage); setMobileNav(false); window.scrollTo(0, 0)
    }
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges()) return
      event.preventDefault(); event.returnValue = ''
    }
    change()
    window.addEventListener('hashchange', change)
    window.addEventListener('beforeunload', beforeUnload)
    return () => { window.removeEventListener('hashchange', change); window.removeEventListener('beforeunload', beforeUnload) }
  }, [])
  function selectSettingsTab(tab: string) {
    if (tab === settingsTab || !confirmDiscardChanges()) return
    currentView.current = { page, settingsTab: tab }
    setSettingsTab(tab)
  }
  return <div className="workbench">
    <aside className="sidebar">
      <div className="brand-line"><a href="#dashboard" className="brand"><Aperture size={24} aria-hidden="true" /><span>Field Notes</span></a>
        <button className="nav-toggle" aria-label="管理导航" aria-controls="admin-nav" aria-expanded={mobileNav} onClick={() => setMobileNav(!mobileNav)}>
          <PanelLeftClose size={20} aria-hidden="true" />
        </button>
      </div>
      <nav id="admin-nav" data-open={mobileNav} aria-label="管理导航" onClick={event => {
        if (event.target instanceof Element && event.target.closest('a')) setMobileNav(false)
      }}>
        <a href="#dashboard" aria-current={page === 'dashboard' ? 'page' : undefined}><LayoutDashboard size={17} />仪表盘</a>
        {groups.map(group => <div className="nav-group" key={group}>
          <p>{group}</p>
          {navigationModules.filter(module => module.group === group).map(module => {
            const Icon = icons[module.id]
            return <a key={module.id} href={`#${module.id}`} aria-current={page === module.id ? 'page' : undefined}>
              <Icon size={17} />{module.label}
            </a>
          })}
        </div>)}
      </nav>
    </aside>
    <main>
      <header><span className="workspace-label"><Settings2 size={15} aria-hidden="true" /> 本地管理</span>
        <span className="local-label">{summary.state === 'ready' && <i />}127.0.0.1</span></header>
      <div className="workspace-body" key={page}>
        <div className="title-block"><span>{current?.group ?? (summary.state === 'ready' ? summary.value.siteTitle : '工作区')}</span>
          <h1>{current?.label ?? '仪表盘'}</h1>
          <a className="component-preview-link" href="http://127.0.0.1:4321/components/" target="_blank" rel="noreferrer">打开独立组件预览</a>
        </div>
        {page === 'dashboard' ? summary.state === 'ready' ? <Dashboard summary={summary.value} /> : <Notice resource={summary} /> :
          page === 'notices' ? <NoticesEditor/> : page === 'albums' ? <Albums onChange={() => refresh(value => value + 1)}/> : page === 'notes' ? <BoardEditor/> :
          page === 'lanyard' ? <LanyardEditor/> : page === 'music' ? <MusicEditor/> : page === 'experience' ? <ExperienceEditor/> : page === 'schedule' ? <ScheduleEditor/> :
          page === 'weather' ? <WeatherEditor/> : page === 'background' ? <BackgroundEditor/> :
          page === 'appearance' || page === 'layout' ? <><div className="experience-tabs" role="tablist" aria-label={page === 'appearance' ? '外观设置分组' : '布局设置分组'}><button role="tab" aria-selected={settingsTab === 'main'} onClick={() => selectSettingsTab('main')}>{page === 'appearance' ? '全局外观' : '栏目布局'}</button><button role="tab" aria-selected={settingsTab !== 'main'} onClick={() => selectSettingsTab(page === 'appearance' ? 'components' : 'headings')}>{page === 'appearance' ? '组件显示' : '板块标题'}</button></div>{settingsTab === 'main' ? <ContentEditor key={page} id={page}/> : page === 'appearance' ? <ContentEditor key="components" id="components"/> : <Headings/>}</> : <ContentEditor id={page}/>}
      </div>
    </main>
  </div>
}

