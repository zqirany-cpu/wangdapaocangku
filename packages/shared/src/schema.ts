import { z } from 'zod';
import type { HeadingId, SectionHeading } from './headings.ts';
import { cardSwapSchema } from './card-swap.ts';
import type { ExperienceConfig } from './experience.ts';
import type { MusicAlbum } from './music-albums.ts';
import type { DeskConfig } from './desk.ts';
import type { LanyardConfig } from './lanyard.ts';
import type { NoticeItem } from './notices.ts';
export * from './lanyard.ts';
export * from './experience.ts';
export * from './desk.ts';
export * from './notices.ts';
export * from './music-albums.ts';
export * from './headings.ts';
export * from './weather.ts';
export * from './music.ts';
import { officialEmbedSchema, type Playlist } from './music.ts';
export * from './card-swap.ts';

const text = z.string().trim().min(1);
const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a lowercase hyphenated ID');
export const statusSchema = z.enum(['draft', 'published', 'hidden']);
const record = z.strictObject({ id, status: statusSchema });
// Media references are single filenames under content/media.
export const mediaSchema = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*\.[a-zA-Z0-9]+$/);

export const profileSchema = z.preprocess(input => {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return input;
  const { signature, bio, ...profile } = input as Record<string, unknown>;
  if (!Object.hasOwn(profile, 'introduction') && (signature !== undefined || bio !== undefined))
    profile.introduction = [signature, bio].filter(value => typeof value === 'string' && value.trim()).join('\n\n');
  return profile;
}, record.extend({
  name: text, englishName: text, role: z.string().trim().default(''), introduction: z.string().max(16000),
  avatar: mediaSchema, avatarShape: z.enum(['circle', 'square', 'rounded']).default('circle'),
  avatarRadius: z.number().min(0).max(50).default(20),
  heroImage: mediaSchema.optional(), heroTitle: text.optional(), heroCaption: text.optional()
}));
export const socialLinkSchema = record.extend({
  platform: z.enum(['github', 'mail', 'instagram', 'website', 'qq', 'wechat', 'xiaohongshu', 'douyin', 'xianyu', 'bilibili', 'weibo', 'custom']),
  label: text,
  url: z.url().refine(value => ['https:', 'http:', 'mailto:'].includes(new URL(value).protocol)).optional(),
  icon: mediaSchema.optional(), qrCode: mediaSchema.optional(), handle: text.optional()
}).refine(link => link.url !== undefined || link.qrCode !== undefined || link.handle !== undefined, '请设置链接、账号或二维码。');
export const weatherSchema = record.extend({
  city: text, cityEnglish: z.string().trim().default(''), condition: text.optional(), temperatureC: z.number().finite().optional(),
  regionId: z.string().regex(/^\d+$/).optional(),
  latitude: z.number().min(-90).max(90).optional(), longitude: z.number().min(-180).max(180).optional()
});
export const availabilitySchema = z.enum(['free', 'busy', 'unset']);
export type Availability = z.infer<typeof availabilitySchema>;
export const scheduleDaySchema = z.strictObject({
  date: z.iso.date(), availability: z.enum(['free', 'busy', 'queued', 'unset']).optional(),
  tags: z.array(z.string().trim().min(1).max(24)).max(6), note: z.string().trim().max(2000)
});
export type ScheduleDay = z.infer<typeof scheduleDaySchema>;
export const scheduleMonthSchema = record.extend({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  firstStatus: availabilitySchema.optional(), secondStatus: availabilitySchema.optional(),
  days: z.array(scheduleDaySchema).max(31).optional(),
  // Legacy task descriptions remain available to the local manager.
  first: text.optional(), second: text.optional()
}).refine(row => !row.days || (row.days.every(day => day.date.startsWith(row.month + '-')) && new Set(row.days.map(day => day.date)).size === row.days.length), '日期须属于对应月份且不能重复');
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const span = z.number().positive().max(5000);
const percentage = z.number().min(0).max(100);
const boardItem = record.extend({
  placement: z.strictObject({
    x: percentage, y: percentage, width: span, height: span.optional(),
    rotation: z.number().min(-360).max(360), z: z.number().int().nonnegative()
  }).optional(),
  style: z.strictObject({
    paperColor: color.optional(), inkColor: color.optional(), lined: z.boolean().optional(),
    shape: z.enum(['paper', 'rounded', 'circle', 'ticket']).optional(),
    fontFamily: z.string().trim().min(1).max(160).optional(),
    fontSize: z.number().min(10).max(96).optional(), fontWeight: z.number().int().min(100).max(900).optional(),
    lineHeight: z.number().min(1).max(3).optional(), textAlign: z.enum(['left', 'center', 'right']).optional()
  }).optional()
});
export const boardSchema = z.strictObject({
  width: span, height: span,
  background: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('dots'), color: color.optional() }),
    z.strictObject({ type: z.literal('solid'), color }),
    z.strictObject({ type: z.literal('image'), image: mediaSchema })
  ])
});
export type Board = z.infer<typeof boardSchema>;
export const defaultBoard: Board = { width: 1200, height: 520, background: { type: 'dots' } };
export const textNoteSchema = boardItem.extend({
  kind: z.literal('text'), text, signature: z.string().trim().default('')
});
export const imageNoteSchema = boardItem.extend({
  kind: z.literal('image'), image: mediaSchema, caption: z.string().trim().default(''),
  images: z.array(mediaSchema).max(30).optional(), imageRatio: z.number().min(.25).max(4).optional()
});
export const magnetSchema = boardItem.extend({
  kind: z.literal('magnet'), label: z.string().trim().default(''), motif: z.enum(['mountain', 'compass', 'pine']), motion: z.boolean().optional()
});
export const noteSchema = z.discriminatedUnion('kind', [textNoteSchema, imageNoteSchema, magnetSchema]);
export * from './board.ts';

export const articleSchema = record.extend({
  title: text, englishTitle: z.string().trim().default(''), cover: mediaSchema.optional(),
  summary: z.string().trim().default(''), date: z.iso.date(), body: text,
  order: z.number().int().nonnegative().optional()
});
export const projectSchema = articleSchema.extend({ tags: z.array(text) });
export const legacyPhotoSchema = record.extend({
  title: z.string().trim().max(160).default(''), englishTitle: text, image: mediaSchema, category: text,
  location: z.string().trim().max(400).optional(), date: z.union([z.iso.date(), z.literal('')]).default(''), alt: z.string().trim().max(1000).default('')
});
export const photoSchema = legacyPhotoSchema.partial({ englishTitle: true, category: true, location: true }).extend({
  albumId: id, description: z.string().trim().max(4000).optional()
});
export const albumSchema = record.extend({ name: text, coverPhotoId: id.nullable(), cardSwap: cardSwapSchema.optional() });
export const photoLibrarySchema = z.strictObject({
  albums: z.array(albumSchema), photos: z.array(photoSchema)
}).superRefine(({ albums, photos }, ctx) => {
  const albumIds = new Set(albums.map(album => album.id));
  const byPhotoId = new Map(photos.map(photo => [photo.id, photo]));
  if (albumIds.size !== albums.length || byPhotoId.size !== photos.length)
    ctx.addIssue({ code: 'custom', message: '相册和照片的标识须各自唯一。' });
  for (const photo of photos) if (!albumIds.has(photo.albumId))
    ctx.addIssue({ code: 'custom', message: `照片 ${photo.id} 的相册不存在。` });
  for (const album of albums) if (album.coverPhotoId !== null && byPhotoId.get(album.coverPhotoId)?.albumId !== album.id)
    ctx.addIssue({ code: 'custom', message: `相册 ${album.name} 的封面必须来自本相册。` });
});
export const albumActionSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), name: text, status: statusSchema, cardSwap: cardSwapSchema.optional() }),
  z.strictObject({ action: z.literal('update'), albumId: id, name: text.optional(), status: statusSchema.optional(), coverPhotoId: id.nullable().optional(), cardSwap: cardSwapSchema.optional() }),
  z.strictObject({ action: z.literal('updatePhoto'), photoId: id, title: z.string().trim().max(160).optional(), alt: z.string().trim().max(1000).optional(), description: z.string().trim().max(4000).optional(),
    date: z.union([z.iso.date(), z.literal('')]).optional(), location: z.string().trim().max(400).optional(), status: statusSchema }),
  z.strictObject({ action: z.literal('deletePhoto'), photoId: id }),
  z.strictObject({ action: z.literal('delete'), albumId: id }),
  z.strictObject({ action: z.literal('orderAlbums'), ids: z.array(id) }),
  z.strictObject({ action: z.literal('orderPhotos'), albumId: id, ids: z.array(id) }),
  z.strictObject({ action: z.literal('move'), photoId: id, albumId: id }),
  z.strictObject({ action: z.literal('upload'), albumId: id, title: z.string().trim().max(160).default(''), alt: z.string().trim().max(1000).default(''), filename: text, base64: z.string().min(1),
    date: z.union([z.iso.date(), z.literal('')]).default(''), englishTitle: text.optional(), location: z.string().trim().max(400).optional(), description: z.string().trim().max(4000).optional() }),
  z.strictObject({ action: z.literal('uploadMany'), albumId: id, files: z.array(z.strictObject({ filename: text, base64: z.string().min(1),
    title: z.string().trim().max(160).default(''), alt: z.string().trim().max(1000).default(''), date: z.union([z.iso.date(), z.literal('')]).default(''),
    description: z.string().trim().max(4000).optional(), location: z.string().trim().max(400).optional() })).min(1).max(20) })
]);
export const lyricSchema = z.strictObject({ time: z.number().nonnegative(), text });
export const trackSchema = record.extend({
  durationSeconds: z.number().positive().optional(),
  title: z.string().trim().max(160).default(''), artist: z.string().trim().max(160).default(''), album: text.optional(), audio: mediaSchema.optional(), cover: mediaSchema.optional(),
  source: z.enum(['file', 'embed']).optional(), embedUrl: officialEmbedSchema.optional(),
  lyrics: z.array(lyricSchema).refine(lines => lines.every((line, index) => index === 0 || line.time >= lines[index - 1]!.time), 'Lyrics must be in time order')
}).superRefine((track, ctx) => {
  if (track.source === 'embed') {
    if (!track.embedUrl || track.audio) ctx.addIssue({ code: 'custom', message: '官方嵌入需要嵌入地址，并移除本地音频引用。' });
  } else if (!track.audio || track.embedUrl) {
    ctx.addIssue({ code: 'custom', message: '本地歌曲需要音频文件，并移除嵌入地址。' });
  }
});

export const sectionSchema = z.enum(['profile', 'schedule', 'board', 'articles', 'photos']);
export const homeLayoutSchema = record.extend({
  version: z.union([z.literal(21), z.literal(22)]).optional(),
  sections: z.array(sectionSchema).refine(sections => new Set(sections).size === sections.length, 'Duplicate home section')
});
export const appearanceSchema = record.extend({
  theme: z.enum(['system', 'light', 'dark']), siteTitle: text,
  maxWidth: z.number().int().min(900).max(1600).default(1100), navTitle: text.default('Day Miyoshi.')
});
export const backgroundSchema = record.extend({
  type: z.enum(['solid', 'image']), color: z.string().regex(/^#[a-fA-F0-9]{6}$/), image: mediaSchema.optional(),
  effects: z.strictObject({ enabled: z.boolean(), type: z.enum(['drift', 'dots', 'lines']), intensity: z.number().int().min(1).max(12), speed: z.number().min(0.25).max(3) }).optional()
}).refine(value => value.type === 'image' ? value.image !== undefined : value.image === undefined, 'Only image backgrounds require an image');
export const componentConfigSchema = record.extend({
  musicPlayer: z.boolean(), articleLimit: z.number().int().nonnegative(), photoLimit: z.number().int().nonnegative(),
  board: boardSchema.optional()
});
export const siteSchema = z.strictObject({
  profile: profileSchema.nullable(), socials: z.array(socialLinkSchema), weather: weatherSchema.nullable(),
  layout: homeLayoutSchema, appearance: appearanceSchema, background: backgroundSchema, components: componentConfigSchema
});

export type ContentStatus = z.infer<typeof statusSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type SocialLink = z.infer<typeof socialLinkSchema>;
export type Weather = z.infer<typeof weatherSchema>;
export type ScheduleMonth = z.infer<typeof scheduleMonthSchema>;
export type TextNote = z.infer<typeof textNoteSchema>;
export type ImageNote = z.infer<typeof imageNoteSchema>;
export type Magnet = z.infer<typeof magnetSchema>;
export type Note = z.infer<typeof noteSchema>;
export type Article = z.infer<typeof articleSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Photo = z.infer<typeof photoSchema>;
export type Album = z.infer<typeof albumSchema>;
export type PhotoLibrary = z.infer<typeof photoLibrarySchema>;
export type AlbumAction = z.infer<typeof albumActionSchema>;
export type Lyric = z.infer<typeof lyricSchema>;
export type Track = z.infer<typeof trackSchema>;
export type HomeLayout = z.infer<typeof homeLayoutSchema>;
export type Appearance = z.infer<typeof appearanceSchema>;
export type Background = z.infer<typeof backgroundSchema>;
export type ComponentConfig = z.infer<typeof componentConfigSchema>;
export type Content = z.infer<typeof siteSchema> & {
  headings: Record<HeadingId, SectionHeading>;
  schedule: ScheduleMonth[]; notes: Note[]; articles: Article[];
  projects: Project[]; music: Track[]; playlists?: Playlist[]; musicAlbums: MusicAlbum[]; experience: ExperienceConfig;
  desk: DeskConfig; lanyard: LanyardConfig; notices: NoticeItem[];
} & PhotoLibrary;
export type PublicContent = Content;
