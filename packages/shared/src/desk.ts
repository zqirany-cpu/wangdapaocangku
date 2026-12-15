import { z } from 'zod';

export const deskItemIdSchema = z.enum([
  'album-primary',
  'business-card',
  'weather',
  'album-secondary',
  'vinyl',
  'latest-article',
  'album-tertiary',
  'projects-index',
  'schedule',
  'pocket-camera'
]);

export type DeskItemId = z.infer<typeof deskItemIdSchema>;

export const deskItemSchema = z.strictObject({
  id: deskItemIdSchema,
  enabled: z.boolean(),
  /** 左上角定位百分比（0–100） */
  x: z.number().min(-20).max(110),
  y: z.number().min(-20).max(110),
  /** 桌面端宽度（px） */
  width: z.number().min(48).max(900),
  /** 旋转角度（deg） */
  rotate: z.number().min(-45).max(45),
  zIndex: z.number().int().min(1).max(100),
  albumIndex: z.number().int().min(0).max(20).optional(),
  /** 相册卡片点击行为：lightbox=直接弹窗放大看图，album=进入相册页 */
  clickAction: z.enum(['lightbox', 'album']).optional()
});

export type DeskItemConfig = z.infer<typeof deskItemSchema>;

export const deskStickerSchema = z.strictObject({
  id: z.string().min(1).max(80),
  enabled: z.boolean(),
  kind: z.enum(['sticker', 'note']).default('sticker'),
  /** 贴纸图片文件名（位于 content/media/images/） */
  image: z.string().min(1).max(260).optional(),
  alt: z.string().max(200).default('桌面贴纸'),
  /** 文字便签内容（当 kind === 'note' 时使用） */
  text: z.string().max(500).optional(),
  x: z.number().min(-20).max(110),
  y: z.number().min(-20).max(110),
  width: z.number().min(36).max(600),
  rotate: z.number().min(-180).max(180),
  zIndex: z.number().int().min(1).max(100)
});

export type DeskStickerConfig = z.infer<typeof deskStickerSchema>;

export const deskDiarySchema = z.strictObject({
  title: z.string().max(120).default('今日随记'),
  body: z.string().max(4000).default(''),
  updatedAt: z.string().max(40).default('')
});

export type DeskDiaryConfig = z.infer<typeof deskDiarySchema>;

export const deskNoticeSchema = z.strictObject({
  title: z.string().max(80).default('通知'),
  body: z.string().max(1000).default(''),
  updatedAt: z.string().max(40).default('')
});

export type DeskNoticeConfig = z.infer<typeof deskNoticeSchema>;

export const deskConfigSchema = z.strictObject({
  canvasHeight: z.number().min(420).max(1400).default(560),
  bioOverride: z.string().max(500).default(''),
  diary: deskDiarySchema.optional(),
  notice: deskNoticeSchema.optional(),
  items: z.array(deskItemSchema),
  stickers: z.array(deskStickerSchema).default([])
});

export type DeskConfig = z.infer<typeof deskConfigSchema>;

export const defaultDeskConfig: DeskConfig = {
  canvasHeight: 540,
  bioOverride: '视觉设计与日常影像记录。工作台收着近期的设计实践、山海胶片样张与散步随笔。',
  diary: {
    title: '工作台日记',
    body: '把日常里值得记下的小事、灵感碎片和拍摄后的感受写在这里。\n\n进入编辑模式即可随时修改内容，保存后会自动更新日期。',
    updatedAt: '2026-12-09'
  },
  notice: {
    title: '通知',
    body: '近期工作台持续整理中，约稿与合作可通过邮箱或小红书联系。',
    updatedAt: '2026-12-09'
  },
  items: [
    { id: 'album-primary', enabled: true, albumIndex: 0, clickAction: 'lightbox', x: 0.2, y: 3, width: 356, rotate: -1.3, zIndex: 2 },
    { id: 'weather', enabled: true, x: 42.3, y: 12.5, width: 170, rotate: 0.7, zIndex: 4 },
    { id: 'business-card', enabled: true, x: 34, y: 28, width: 354, rotate: -0.3, zIndex: 6 },
    { id: 'schedule', enabled: true, x: 26.2, y: 78, width: 446, rotate: -0.4, zIndex: 4 },
    { id: 'vinyl', enabled: true, x: 1.5, y: 58, width: 260, rotate: -1.0, zIndex: 3 },
    { id: 'latest-article', enabled: true, x: 67.8, y: 11, width: 354, rotate: 0.7, zIndex: 4 },
    { id: 'projects-index', enabled: true, x: 67.6, y: 45, width: 354, rotate: -0.5, zIndex: 3 },
    { id: 'album-secondary', enabled: false, albumIndex: 1, x: 67.8, y: 65, width: 320, rotate: 1.2, zIndex: 2 },
    { id: 'album-tertiary', enabled: false, albumIndex: 2, x: 67.8, y: 65, width: 320, rotate: -1.1, zIndex: 2 },
    { id: 'pocket-camera', enabled: false, x: 63.6, y: 26.2, width: 63, rotate: -3, zIndex: 5 }
  ],
  stickers: [
    {
      id: 'sticker-doll-peace',
      enabled: true,
      kind: 'sticker',
      image: 'sticker-doll-peace.png',
      alt: '小熊帽角色贴纸',
      x: 68.5,
      y: 63.5,
      width: 122,
      rotate: 3.5,
      zIndex: 5
    }
  ]
};
