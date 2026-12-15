import type { ContentStatus, ModuleResponse } from '@folio/local-server/contracts'

export type Entry = {
  id: string
  name: string
  subtitle: string
  fields: Record<string, unknown>
  status?: ContentStatus
}

const labels: Record<string, string> = {
  id: '标识', status: '发布状态', name: '昵称', englishName: '英文名', introduction: '个人简介', role: '身份',
  avatarShape: '头像形状', avatarRadius: '头像圆角', maxWidth: '最大内容宽度', navTitle: '导航名称',
  avatar: '头像', heroImage: '首页照片', heroTitle: '首页标题', heroCaption: '图片说明',
  platform: '平台', label: '名称', url: '链接', handle: '账号', icon: '自定义图标', qrCode: '二维码', city: '城市', cityEnglish: '城市英文名',
  condition: '天气', temperatureC: '气温（°C）', month: '月份', first: '上半月', second: '下半月',
  firstStatus: '上半月状态', secondStatus: '下半月状态', board: '画布', placement: '物品位置', style: '物品样式', albumId: '所属相册',
  kind: '类型', text: '文字', image: '图片', caption: '图注', motif: '图案', title: '标题',
  englishTitle: '英文标题', date: '日期', cover: '封面', summary: '摘要', body: '正文',
  tags: '标签', category: '分类', location: '地点', alt: '图片描述', artist: '音乐人',
  audio: '音频', lyrics: '歌词', sections: '栏目顺序', theme: '主题', siteTitle: '站点名称',
  type: '类型', color: '颜色', musicPlayer: '迷你播放器', articleLimit: '首页文章数量', photoLimit: '首页照片数量'
}
export const statusLabels = { published: '已发布', draft: '草稿', hidden: '隐藏' }
export const fieldLabel = (key: string) => labels[key] ?? key

const values: Record<string, string> = {
  free: '空闲', busy: '忙碌', unset: '未设置',
  light: '浅色', dark: '深色', system: '跟随系统', solid: '纯色', image: '图片', text: '文字',
  magnet: '冰箱贴', mountain: '山峰', compass: '指南针', pine: '松树',
  profile: '个人介绍', schedule: '半年排期', board: '自由展示', articles: '文章', photos: '照片'
}
export function displayValue(key: string, value: unknown): string {
  if (key === 'status' && typeof value === 'string' && value in statusLabels) return statusLabels[value as ContentStatus]
  if (typeof value === 'boolean') return value ? '显示' : '关闭'
  if (Array.isArray(value)) {
    if (!value.length) return '无'
    if (key === 'lyrics') return value.map(line => `[${line.time}s] ${line.text}`).join('\n')
    return value.map(item => displayValue(key, item)).join(' / ')
  }
  if (value !== null && typeof value === 'object') return JSON.stringify(value, null, 2)
  if (typeof value === 'string' && ['theme', 'type', 'sections', 'kind', 'motif', 'firstStatus', 'secondStatus'].includes(key)) {
    return values[value] ?? value
  }
  return String(value)
}

function entry(record: { id: string; status: ContentStatus }, name: string, subtitle: string): Entry {
  return { id: record.id, name, subtitle, status: record.status, fields: { ...record } }
}

export function entries(data: ModuleResponse): Entry[] {
  switch (data.id) {
    case 'profile': return data.records ? [entry(data.records, data.records.name, data.records.role)] : []
    case 'weather': return data.records ? [entry(data.records, data.records.city, [data.records.condition, data.records.temperatureC === undefined ? undefined : data.records.temperatureC + ' °C'].filter(value => value !== undefined && value !== '').join(' · '))] : []
    case 'socials': return data.records.map(r => entry(r, r.label, [r.url, r.handle].filter(value => value !== undefined).join(' · ')))
    case 'schedule': return data.records.map(r => entry(r, r.month, `${values[r.firstStatus ?? 'unset']} / ${values[r.secondStatus ?? 'unset']}`))
    case 'notes': return data.records.map(r => {
      if (r.kind === 'text') return entry(r, r.text, '文字便签')
      if (r.kind === 'image') return entry(r, r.caption, '图片便签')
      return entry(r, r.label, '冰箱贴')
    })
    case 'articles':
    case 'projects': return data.records.map(r => entry(r, r.title, r.date))
    case 'photos': return data.records.map(r => entry(r, r.title, [r.category, r.location, r.date].filter(Boolean).join(' · ')))
    case 'music': return data.records.map(r => entry(r, r.title, r.artist))
    case 'musicAlbums': return data.records.map(r => entry(r, r.name, r.artist))
    default: return Object.entries(data.records).map(([key, value]) => ({
      id: key, name: fieldLabel(key), subtitle: displayValue(key, value), fields: { [key]: value }
    }))
  }
}
