import { access, readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import matter from 'gray-matter';
import { z } from 'zod';
import { defaultHeadings, headingOverridesSchema } from './headings.ts';
import {
  articleSchema, noteSchema, legacyPhotoSchema, photoLibrarySchema, projectSchema, scheduleMonthSchema,
  siteSchema, trackSchema, experienceSchema, defaultExperience, musicAlbumsSchema, musicAlbumSchema,
  deskConfigSchema, defaultDeskConfig, lanyardSchema, createLanyardConfig,
  noticesSchema, migrateLegacyNotice, sortNotices, mediaSchema,
  type MusicAlbum, type Track, type Content, type ContentStatus, type PublicContent, type DeskConfig
} from './schema.ts';

const packageRoot = dirname(createRequire(import.meta.url).resolve('@folio/shared/package.json'));
export const contentDirectory = resolve(packageRoot, '../../content');
export const mediaDirectory = join(contentDirectory, 'media');
export function mediaCategory(filename: string) {
  const extension = extname(filename).toLowerCase();
  if (['.mp3', '.wav', '.ogg', '.m4a'].includes(extension)) return 'audio';
  if (extension === '.lrc') return 'lyrics';
  return 'images';
}
export async function resolveMediaFile(filename: string, directory: string = contentDirectory) {
  const legacy = join(directory, 'media', filename);
  try { await access(legacy); return legacy; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const categorized = join(directory, 'media', mediaCategory(filename), filename);
  await access(categorized);
  return categorized;
}

export async function readHeadingOverrides(directory = contentDirectory) {
  const file = join(directory, 'headings.json');
  try {
    return headingOverridesSchema.parse(JSON.parse(await readFile(file, 'utf8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
}

function validate<T>(schema: z.ZodType<T>, input: unknown, source: string): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new Error(source + '\n' + z.prettifyError(result.error));
  return result.data;
}

async function readJson<T>(directory: string, name: string, schema: z.ZodType<T>) {
  const file = join(directory, name + '.json');
  return validate(schema, JSON.parse(await readFile(file, 'utf8')), file);
}

async function readMarkdown<T>(directory: string, schema: z.ZodType<T>) {
  const files = (await readdir(directory)).filter(name => name.endsWith('.md')).sort();
  return Promise.all(files.map(async name => {
    const file = join(directory, name);
    const source = (await readFile(file, 'utf8')).replace(/^\uFEFF/, '');
    if (!/^---\r?\n/.test(source)) throw new Error(file + ': expected a plain YAML front matter delimiter');
    const { data, content } = matter(source, { language: 'yaml' });
    // The YAML parser returns unquoted calendar dates as Date objects.
    const date = data.date instanceof Date ? data.date.toISOString().slice(0, 10) : data.date;
    return validate(schema, { ...data, date, body: content.trim() }, file);
  }));
}

function assertDistinct(values: string[], field: string) {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) throw new Error('Duplicate ' + field + ': ' + value);
    seen.add(value);
  }
}

const newestFirst = (a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date);
const contentOrder = (a: { date: string; order?: number }, b: { date: string; order?: number }) => {
  if (a.order !== undefined && b.order !== undefined) return a.order - b.order || newestFirst(a, b);
  if (a.order !== undefined) return -1;
  if (b.order !== undefined) return 1;
  return newestFirst(a, b);
};

export async function readExperience(directory: string = contentDirectory) {
  try { return await readJson(directory, 'experience', experienceSchema); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return experienceSchema.parse({}); throw error; }
}
export async function readDeskConfig(directory: string = contentDirectory) {
  try { return await readJson(directory, 'desk', deskConfigSchema); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return defaultDeskConfig; throw error; }
}
export async function readNotices(directory: string = contentDirectory, desk?: DeskConfig) {
  try {
    const list = await readJson(directory, 'notices', noticesSchema);
    assertDistinct(list.map(item => item.id), 'notices.id');
    return sortNotices(list);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return migrateLegacyNotice(desk?.notice);
    throw error;
  }
}
export async function readLanyard(directory: string, profile: Content['profile'], socials: Content['socials'], bio: string) {
  try { return await readJson(directory, 'lanyard', lanyardSchema); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return createLanyardConfig(profile, socials.filter(link => link.status === 'published'), bio); throw error; }
}
export function migrateMusicAlbums(tracks: Track[]): MusicAlbum[] {
  const groups = new Map<string, MusicAlbum>();
  for (const track of tracks) {
    const name = track.album === undefined ? track.title : track.album;
    const key = name + '\0' + track.artist;
    let album = groups.get(key);
    if (!album) {
      album = musicAlbumSchema.parse({ id: 'music-album-' + createHash('sha256').update(key).digest('hex').slice(0, 16), status: track.status,
        name, artist: track.artist, cover: track.cover, spineColor: '#64778b', spineText: name, trackIds: [], defaultTrackId: null, showInShelf: true });
      album.defaultTrackId = track.id;
      groups.set(key, album);
    }
    album.trackIds.push(track.id);
    if (track.status === 'published' && album.status !== 'published') {
      album.status = 'published'; album.cover = track.cover; album.defaultTrackId = track.id;
    }
  }
  return musicAlbumsSchema.parse([...groups.values()]);
}
export async function readMusicAlbums(directory: string, tracks: Track[]) {
  try { return await readJson(directory, 'music-albums', musicAlbumsSchema); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return migrateMusicAlbums(tracks); throw error; }
}

export async function readPhotoLibrary(directory: string = contentDirectory) {
  const file = join(directory, 'photos.json');
  const source: unknown = JSON.parse(await readFile(file, 'utf8'));
  if (!Array.isArray(source)) return validate(photoLibrarySchema, source, file);
  const legacy = validate(z.array(legacyPhotoSchema), source, file).sort(newestFirst);
  const publicCategories = new Set(legacy.filter(photo => photo.status === 'published').map(photo => photo.category));
  const albums = [...new Set(legacy.map(photo => photo.category))].map(name => ({
    id: 'album-' + createHash('sha256').update(name).digest('hex').slice(0, 20),
    name, status: publicCategories.has(name) ? 'published' : 'hidden', coverPhotoId: null
  }));
  const ids = new Map(albums.map(album => [album.name, album.id]));
  return validate(photoLibrarySchema, { albums, photos: legacy.map(photo => ({ ...photo, albumId: ids.get(photo.category) })) }, file);
}

export async function loadContent(directory: string = contentDirectory): Promise<Content> {
  const [site, schedule, notes, articles, projects, library, music] = await Promise.all([
    readJson(directory, 'site', siteSchema),
    readJson(directory, 'schedule', z.array(scheduleMonthSchema)),
    readJson(directory, 'notes', z.array(noteSchema)),
    readMarkdown(join(directory, 'articles'), articleSchema),
    readMarkdown(join(directory, 'projects'), projectSchema),
    readPhotoLibrary(directory),
    readJson(directory, 'music', z.array(trackSchema))
  ]);
  for (const [name, records] of Object.entries({ socials: site.socials, schedule, notes, articles, projects, music })) {
    assertDistinct(records.map(item => item.id), name + '.id');
  }
  assertDistinct(schedule.map(month => month.month), 'schedule.month');
  const [experience, musicAlbums, desk] = await Promise.all([readExperience(directory), readMusicAlbums(directory, music), readDeskConfig(directory)]);
  const [lanyard, notices] = await Promise.all([
    readLanyard(directory, site.profile, site.socials, desk.bioOverride.trim() || (site.profile ? site.profile.introduction : '')),
    readNotices(directory, desk)
  ]);
  if (site.layout.version === undefined) {
    const legacy = ['profile', 'schedule', 'board', 'articles', 'photos'];
    if (JSON.stringify(site.layout.sections) === JSON.stringify(legacy)) site.layout.sections = ['profile', 'schedule', 'board', 'photos', 'articles'];
    site.layout.version = 21;
  }
  const trackIds = new Set(music.map(track => track.id));
  if (musicAlbums.some(album => album.trackIds.some(id => !trackIds.has(id)))) throw new Error('音乐专辑引用了不存在的歌曲。');
  if (site.layout.version !== 22) {
    if (site.components.photoLimit === 3) site.components.photoLimit = 4;
    site.layout.version = 22;
  }
  return {
    ...site, headings: { ...defaultHeadings, ...await readHeadingOverrides(directory) },
    schedule: schedule.sort((a, b) => a.month.localeCompare(b.month)), notes, music, experience, musicAlbums, desk, lanyard, notices,
    articles: articles.sort(contentOrder), projects: projects.sort(contentOrder), ...library
  };
}

const published = (item: { status: ContentStatus }) => item.status === 'published';

// These public presets apply only to explicitly unpublished settings. Missing or
// malformed configuration still fails schema validation in loadContent.
const publicPresets = {
  layout: { id: 'default-layout', status: 'published', version: 22, sections: ['profile', 'schedule', 'board', 'photos', 'articles'] },
  appearance: { id: 'default-appearance', status: 'published', theme: 'system', siteTitle: '个人网站', maxWidth: 1100, navTitle: 'Day Miyoshi.' },
  background: { id: 'default-background', status: 'published', type: 'solid', color: '#F5F6F7' },
  components: { id: 'default-components', status: 'published', musicPlayer: false, articleLimit: 3, photoLimit: 4 }
} satisfies Pick<Content, 'layout' | 'appearance' | 'background' | 'components'>;

export function filterPublicContent(data: Content): PublicContent {
  const albums = data.albums.filter(published);
  const visibleAlbums = new Set(albums.map(album => album.id));
  const photos = data.photos.filter(photo => published(photo) && visibleAlbums.has(photo.albumId));
  const visiblePhotos = new Set(photos.map(photo => photo.id));
  return {
    ...data,
    lanyard: data.profile && published(data.profile) ? (published(data.lanyard) ? data.lanyard : createLanyardConfig(data.profile, data.socials.filter(published), data.desk.bioOverride.trim() || data.profile.introduction)) : createLanyardConfig(null),
    experience: published(data.experience) ? data.experience : defaultExperience,
    layout: published(data.layout) ? data.layout : publicPresets.layout,
    appearance: published(data.appearance) ? data.appearance : publicPresets.appearance,
    background: published(data.background) ? data.background : publicPresets.background,
    components: published(data.components) ? data.components : publicPresets.components,
    profile: data.profile && published(data.profile) ? data.profile : null,
    weather: data.weather && published(data.weather) ? data.weather : null,
    socials: data.socials.filter(published),
    schedule: data.schedule.filter(published).map(({ id, month, status, firstStatus, secondStatus, days }) => ({
      id, month, status, firstStatus: firstStatus ?? 'unset', secondStatus: secondStatus ?? 'unset', ...(days === undefined ? {} : { days })
    })),
    notes: data.notes.filter(published), notices: sortNotices(data.notices.filter(published)), articles: data.articles.filter(published),
    projects: data.projects.filter(published), photos, music: data.music.filter(published),
    musicAlbums: data.musicAlbums.filter(published).map(album => {
      const ids = album.trackIds.filter(id => data.music.some(track => track.id === id && published(track)));
      return { ...album, trackIds: ids, defaultTrackId: ids.includes(String(album.defaultTrackId)) ? album.defaultTrackId : ids[0] ?? null,
        preview: { ...album.preview, trackId: album.preview.trackId !== null && ids.includes(album.preview.trackId) ? album.preview.trackId : null } };
    }),
    albums: albums.map(album => ({
      ...album, coverPhotoId: album.coverPhotoId && visiblePhotos.has(album.coverPhotoId) ? album.coverPhotoId : null
    }))
  };
}

export async function loadPublicContent(directory: string = contentDirectory): Promise<PublicContent> {
  return filterPublicContent(await loadContent(directory));
}

export function collectPublicMedia(data: Content): string[] {
  const { profile, background, notes, notices, articles, projects, photos, music, musicAlbums, desk, lanyard } = filterPublicContent(data);
  const files = new Set<string>([
    'notice-envelope-base.png',
    'notice-envelope-unsealed.png',
    'notice-wax-seal.png',
    'notice-stationery-card.png'
  ]);
  for (const notice of notices) {
    for (const img of notice.images) files.add(img);
    for (const match of notice.body.matchAll(/\/media\/([a-zA-Z0-9][a-zA-Z0-9_-]*\.[a-zA-Z0-9]+)/g)) {
      if (match[1] && mediaSchema.safeParse(match[1]).success) files.add(match[1]);
    }
  }
  if (profile) {
    if (lanyard.strap.image) files.add(lanyard.strap.image);
    for (const face of [lanyard.front, lanyard.back]) {
      if (face.backgroundImage) files.add(face.backgroundImage);
      if (face.avatar.visible && face.avatar.image) files.add(face.avatar.image);
    }
  }
  if (desk) {
    if (desk.items.some(item => item.id === 'pocket-camera' && item.enabled)) {
      files.add('pocket3-gimbal-arm.png');
      files.add('pocket3-gimbal-lens.png');
      files.add('pocket3-body.png');
      files.add('pocket3-screen.png');
      files.add('pocket3-controls.png');
    }
    for (const sticker of desk.stickers) {
      if (sticker.enabled && sticker.image) files.add(sticker.image);
    }
  }
  if (profile) {
    files.add(profile.avatar);
  }
  if (background.type === 'image' && background.image) files.add(background.image);
  const boardBackground = (published(data.components) ? data.components.board : undefined)?.background;
  if (boardBackground?.type === 'image') files.add(boardBackground.image);
  for (const note of notes) if (note.kind === 'image') {
    files.add(note.image);
    for (const image of note.images ?? []) files.add(image);
  }
  for (const entry of [...articles, ...projects]) if (entry.cover) files.add(entry.cover);
  for (const photo of photos) files.add(photo.image);
  for (const track of music) {
    if (track.audio) files.add(track.audio);
    if (track.cover) files.add(track.cover);
  }
  for (const album of musicAlbums) if (album.cover) files.add(album.cover);
  for (const link of data.socials.filter(published)) { if (link.icon) files.add(link.icon); if (link.qrCode) files.add(link.qrCode); }
  return [...files].sort();
}
