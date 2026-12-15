import type { Content, ContentStatus } from '@folio/shared'
export type { ContentStatus } from '@folio/shared'

export const modules = [
  { id: 'notices', label: '公告管理', group: '内容管理' },
  { id: 'albums', label: '相册管理', group: '内容管理' },
  { id: 'headings', label: '板块标题', group: '网站设置' },
  { id: 'articles', label: '文章管理', group: '内容管理' },
  { id: 'projects', label: '项目管理', group: '内容管理' },
  { id: 'photos', label: '照片', group: '内容管理' },
  { id: 'music', label: '音乐管理', group: '内容管理' },
  { id: 'musicAlbums', label: '音乐专辑', group: '内容管理' },
  { id: 'lanyard', label: '挂绳名片', group: '网站设置' },
  { id: 'experience', label: '开场与交互动效', group: '网站设置' },
  { id: 'profile', label: '个人资料', group: '个人信息' },
  { id: 'socials', label: '社交链接', group: '个人信息' },
  { id: 'weather', label: '城市与天气', group: '个人信息' },
  { id: 'schedule', label: '半年排期', group: '个人信息' },
  { id: 'notes', label: '灵感板管理', group: '内容管理' },
  { id: 'layout', label: '首页布局', group: '网站设置' },
  { id: 'appearance', label: '全局外观', group: '网站设置' },
  { id: 'background', label: '背景设置', group: '网站设置' },
  { id: 'components', label: '组件配置', group: '网站设置' }
] as const satisfies ReadonlyArray<{ id: keyof Content; label: string; group: string }>

export type ModuleId = (typeof modules)[number]['id']
export const legacyAdminRoutes = { photos: 'albums', musicAlbums: 'music', headings: 'layout', components: 'appearance' } as const
export type ManagedModuleId = Exclude<ModuleId, keyof typeof legacyAdminRoutes>
export const navigationModules = modules.filter(module => !Object.hasOwn(legacyAdminRoutes, module.id))
export function adminRoute(id: string): ManagedModuleId | 'dashboard' {
  if (Object.hasOwn(legacyAdminRoutes, id)) return legacyAdminRoutes[id as keyof typeof legacyAdminRoutes]
  return navigationModules.find(module => module.id === id)?.id as ManagedModuleId | undefined ?? 'dashboard'
}
export type ModuleResponse = {
  [K in ModuleId]: { id: K; records: Content[K] }
}[ModuleId]

export type Summary = {
  siteTitle: string
  counts: Record<ModuleId, number>
  publication: Record<ContentStatus, number>
  recent: Array<{
    id: string
    module: 'articles' | 'projects' | 'photos'
    title: string
    status: ContentStatus
    date: string
  }>
}
