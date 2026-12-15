import { z } from 'zod';
import type { DeskNoticeConfig } from './desk.ts';

const noticeIdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a lowercase hyphenated ID');
const noticeMediaSchema = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*\.[a-zA-Z0-9]+$/);

export const noticeItemSchema = z.strictObject({
  id: noticeIdSchema,
  status: z.enum(['draft', 'published', 'hidden']).default('published'),
  title: z.string().trim().min(1).max(160),
  date: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, '请输入 YYYY-MM-DD 格式日期'),
  body: z.string().trim().min(1).max(24000),
  pinned: z.boolean().default(false),
  order: z.number().int().nonnegative().default(0),
  images: z.array(noticeMediaSchema).max(20).default([]),
  linkUrl: z
    .url()
    .refine(value => ['https:', 'http:', 'mailto:'].includes(new URL(value).protocol), '仅支持 http/https/mailto 链接')
    .optional(),
  linkLabel: z.string().trim().max(60).optional()
});

export const noticesSchema = z.array(noticeItemSchema);

export type NoticeItem = z.infer<typeof noticeItemSchema>;

export function sortNotices(items: readonly NoticeItem[]): NoticeItem[] {
  return [...items].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.order !== b.order) return a.order - b.order;
    return b.date.localeCompare(a.date);
  });
}

export function extractLegacyDate(raw?: string): string {
  if (raw) {
    const match = /(\d{4}-\d{2}-\d{2})/.exec(raw);
    if (match?.[1]) return match[1];
  }
  return new Date().toISOString().slice(0, 10);
}

export function migrateLegacyNotice(legacy?: DeskNoticeConfig): NoticeItem[] {
  if (!legacy || (!legacy.title.trim() && !legacy.body.trim())) {
    return [];
  }
  return [
    noticeItemSchema.parse({
      id: 'notice-legacy-primary',
      status: 'published',
      title: legacy.title.trim() || '网站公告',
      date: extractLegacyDate(legacy.updatedAt),
      body: legacy.body.trim() || '暂无详细内容。',
      pinned: true,
      order: 0,
      images: []
    })
  ];
}
