import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const text = z.string().trim().max(160);
export const musicPreviewSchema = z.strictObject({ enabled: z.boolean().default(true), start: z.number().min(0).max(86400).default(0),
  duration: z.number().min(1).max(120).default(15), trackId: id.nullable().default(null) });
export const musicAlbumSchema = z.strictObject({
  id, status: z.enum(['draft', 'published', 'hidden']), name: text, artist: text,
  cover: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*\.[a-zA-Z0-9]+$/).optional(),
  spineColor: z.string().regex(/^#[a-f0-9]{6}$/i), spineText: text,
  trackIds: z.array(id).refine(ids => new Set(ids).size === ids.length, '专辑内的歌曲不能重复。'),
  defaultTrackId: id.nullable(), showInShelf: z.boolean(), preview: musicPreviewSchema.prefault({})
}).superRefine((album, context) => {
  if (album.defaultTrackId !== null && !album.trackIds.includes(album.defaultTrackId))
    context.addIssue({ code: 'custom', message: '默认曲目必须属于本专辑。', path: ['defaultTrackId'] });
  if (album.preview.trackId !== null && !album.trackIds.includes(album.preview.trackId))
    context.addIssue({ code: 'custom', message: '试听歌曲必须属于本专辑。', path: ['preview', 'trackId'] });
});
export const musicAlbumsSchema = z.array(musicAlbumSchema)
  .refine(albums => new Set(albums.map(album => album.id)).size === albums.length, '专辑标识不能重复。');
export type MusicAlbum = z.infer<typeof musicAlbumSchema>;
