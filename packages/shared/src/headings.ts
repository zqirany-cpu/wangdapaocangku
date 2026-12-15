import { z } from 'zod';

const color = z.string().regex(/^#[a-f\d]{6}$/i);
const lineSchema = z.strictObject({
  text: z.string().trim().min(1).max(120),
  visible: z.boolean(),
  font: z.string().trim().min(1).max(100).regex(/^[\p{L}\p{N} _-]+$/u).optional(),
  size: z.number().min(10).max(120).optional(),
  color: color.optional(),
  darkColor: color.optional()
});

export const headingSchema = z.strictObject({
  primary: lineSchema, secondary: lineSchema, align: z.enum(['left', 'center', 'right'])
});
export type SectionHeading = z.infer<typeof headingSchema>;
export const sectionLabels = {
  profile: '首页 · 个人介绍', schedule: '首页 · 排期', board: '首页 · 灵感板',
  articles: '首页 · 文章', photos: '首页 · 照片',
  'projects-page': '项目页', 'articles-page': '文章页', 'photos-page': '照片页'
};
export type HeadingId = keyof typeof sectionLabels;
export const headingIds = Object.keys(sectionLabels) as HeadingId[];
function heading(zh: string, en: string): SectionHeading {
  return { primary: { text: zh, visible: true }, secondary: { text: en, visible: true }, align: 'left' };
}
export const defaultHeadings: Record<HeadingId, SectionHeading> = {
  profile: heading('个人手记', 'PERSONAL JOURNAL'), schedule: heading('半年排期', 'Planner'),
  board: heading('灵感板', 'Pinboard'), articles: heading('文章', 'Journal'), photos: heading('照片', 'Photographs'),
  'projects-page': heading('项目', 'Selected Projects'), 'articles-page': heading('文章', 'Journal Entries'),
  'photos-page': heading('照片', 'Photographs')
};
export const headingIdSchema = z.enum(headingIds);
export const headingOverridesSchema = z.partialRecord(headingIdSchema, headingSchema);

