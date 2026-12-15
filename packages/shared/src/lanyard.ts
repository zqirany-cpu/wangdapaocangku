import { z } from 'zod';
import type { Profile, SocialLink } from './schema.ts';

const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const media = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*\.[a-zA-Z0-9]+$/);
const fraction = z.number().min(0).max(1);
export const lanyardTextSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  label: z.string().min(1).max(80), content: z.string().max(16000),
  fontFamily: z.string().trim().min(1).max(160), fontSize: z.number().min(8).max(240),
  fontWeight: z.number().int().min(100).max(900), color,
  lineHeight: z.number().min(0.8).max(3), letterSpacing: z.number().min(-10).max(40),
  x: fraction, y: fraction, width: z.number().positive().max(1),
  align: z.enum(['left', 'center', 'right']), visible: z.boolean(),
  maxLines: z.number().int().min(1).max(100).optional()
});
export const lanyardAvatarSchema = z.strictObject({
  image: media.optional(), x: fraction, y: fraction,
  width: z.number().positive().max(1), height: z.number().positive().max(1),
  radius: z.number().min(0).max(0.5), fit: z.enum(['cover', 'contain']), visible: z.boolean()
});
export const lanyardFaceSchema = z.strictObject({
  backgroundColor: color, backgroundImage: media.optional(), avatar: lanyardAvatarSchema,
  texts: z.array(lanyardTextSchema).max(40)
}).refine(face => new Set(face.texts.map(text => text.id)).size === face.texts.length, '文字元素的标识不能重复。');
export const lanyardSchema = z.strictObject({
  id: z.literal('lanyard'), status: z.enum(['draft', 'published', 'hidden']),
  scale: z.number().min(0.25).max(3), width: z.number().min(0.5).max(6), height: z.number().min(0.5).max(6),
  cornerRadius: z.number().min(0).max(1), borderColor: color, borderWidth: z.number().min(0).max(32),
  position: z.strictObject({ x: z.number().min(-5000).max(5000), y: z.number().min(-5000).max(5000) }),
  strap: z.strictObject({ length: z.number().min(0).max(1), width: z.number().min(0.4).max(2), color, image: media.optional(), solid: z.boolean().default(false) }),
  finish: z.enum(['glossy', 'matte', 'holographic', 'metallic']).default('matte'),
  metalColor: color.default('#d9dce2'),
  anchor: z.enum(['left', 'center', 'right']).default('center'),
  physics: z.strictObject({
    gravity: z.number().min(0).max(3).default(1), damping: fraction.default(0.5),
    elasticity: fraction.default(0.5), breeze: fraction.default(0.45), interactive: z.boolean().default(true)
  }).prefault({}),
  front: lanyardFaceSchema, back: lanyardFaceSchema
});
export type LanyardText = z.infer<typeof lanyardTextSchema>;
export type LanyardAvatar = z.infer<typeof lanyardAvatarSchema>;
export type LanyardFace = z.infer<typeof lanyardFaceSchema>;
export type LanyardConfig = z.infer<typeof lanyardSchema>;

const sans = '"PingFang SC", "Microsoft YaHei", sans-serif';
const mono = '"SFMono-Regular", Consolas, monospace';
const text = (id: string, label: string, content: string, x: number, y: number, width: number, fontSize: number,
  fontWeight: number, ink: string, fontFamily = sans): LanyardText => ({
    id, label, content, x: x / 1024, y: y / 728, width: width / 1024,
    fontSize, fontWeight, color: ink, fontFamily, lineHeight: 1.5, letterSpacing: 0, align: 'left', visible: true
  });

export function createLanyardConfig(profile?: Profile | null, socials: SocialLink[] = [], bio?: string): LanyardConfig {
  const publicSocials = socials.filter(link => link.status === 'published');
  const mail = publicSocials.find(link => link.platform === 'mail' || link.url?.startsWith('mailto:'));
  const other = publicSocials.find(link => link !== mail);
  const avatar: LanyardAvatar = { x: 744 / 1024, y: 106 / 728, width: 212 / 1024, height: 212 / 728,
    radius: 36 / 212, fit: 'cover', visible: profile !== undefined && profile !== null };
  if (profile) avatar.image = profile.avatar;
  const introduction = bio === undefined ? (profile ? profile.introduction : '') : bio;
  const texts = [
    text('identifier', '编号', 'ID. 001 / CREATOR', 68, 106, 640, 22, 500, '#8B867D', mono),
    text('name', '名字', profile ? profile.name : '', 64, 140, 660, 84, 700, '#1C1917'),
    text('role', '职业或身份', profile ? profile.role : '', 68, 250, 640, 32, 500, '#5F5A53'),
    { ...text('bio', '个人简介', introduction, 68, 355, 620, 31, 400, '#4A463F'), lineHeight: 48 / 31, maxLines: 3 },
    { ...text('english-subtitle', '英文副标题', profile ? profile.englishName : '', 68, 300, 640, 24, 500, '#5F5A53'), visible: false },
    text('email', '邮箱', mail?.url?.replace(/^mailto:/i, '') ?? '', 68, 610, 550, 26, 500, '#5F5A53', mono),
    { ...text('social', '社交文字', other?.label ?? '', 630, 610, 326, 26, 500, '#5F5A53'), align: 'right' as const },
    { ...text('website', '网站地址', publicSocials.find(link => link.platform === 'website')?.url ?? '', 68, 660, 888, 24, 400, '#5F5A53', mono), visible: false },
    { ...text('custom', '自定义文字', '', 68, 660, 888, 24, 400, '#5F5A53'), visible: false }
  ];
  const { image: _image, ...backAvatar } = avatar;
  return lanyardSchema.parse({
    id: 'lanyard', status: 'published', scale: 1, width: 2.25, height: 1.6, cornerRadius: 0.4,
    borderColor: '#1C1917', borderWidth: 0, position: { x: 0, y: 0 },
    strap: { length: 0.38, width: 0.65, color: '#000000' },
    front: { backgroundColor: '#FAF8F3', avatar, texts },
    back: { backgroundColor: '#1E1D1B', avatar: { ...backAvatar, visible: false },
      texts: [{ ...text('brand', '背面品牌', 'Day Miyoshi', 68, 336, 888, 44, 600, '#EAE6DD', '"Inter", sans-serif'), align: 'center' }] }
  });
}
export const defaultLanyard: LanyardConfig = createLanyardConfig();
