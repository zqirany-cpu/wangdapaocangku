import { z } from 'zod';

export const motionKeys = ['intro', 'avatar', 'name', 'album', 'telegram', 'social', 'weather', 'schedule', 'board', 'photos', 'articles', 'player'] as const;
export const motionLabels: Record<typeof motionKeys[number], string> = { intro: '首页开场', avatar: '头像过渡', name: '姓名过渡', album: '专辑过渡', telegram: 'Telegram 简介', social: '社交链接', weather: '城市天气', schedule: '半年排期', board: '灵感板', photos: '照片相册', articles: '文章列表', player: '悬浮播放器' };
export const motionSettingSchema = z.strictObject({ enabled: z.boolean().default(true), speed: z.number().min(.25).max(3).default(1), intensity: z.number().min(0).max(2).default(1), delay: z.number().min(0).max(2).default(0), repeat: z.boolean().default(false) });
export type MotionSetting = z.infer<typeof motionSettingSchema>;
export const introSchema = z.strictObject({ enabled: z.boolean().default(true), avatarSize: z.number().int().min(160).max(360).default(240), layout: z.enum(['split', 'centered']).default('split'), showShelf: z.boolean().default(true), silentLabel: z.string().trim().min(1).max(40).default('静音进入'), duration: z.number().min(1.5).max(2.5).default(2), replay: z.enum(['session', 'always', 'never']).default('session') });
export const playerConfigSchema = z.strictObject({ width: z.number().int().min(320).max(380).default(350), coverSize: z.number().int().min(32).max(72).default(48), listMaxHeight: z.number().int().min(120).max(400).default(260), radius: z.number().int().min(6).max(24).default(18), animation: z.enum(['elastic', 'fade']).default('elastic'), defaultVolume: z.number().min(0).max(1).default(.7), repeat: z.enum(['none', 'one', 'all']).default('all'), shuffle: z.boolean().default(false), slider: z.strictObject({ maxStretch: z.number().min(0).max(20).default(12), thickness: z.number().min(2).max(8).default(4), activeThickness: z.number().min(4).max(12).default(6) }).prefault({}), list: z.strictObject({ radius: z.number().min(0).max(24).default(18), gap: z.number().min(0).max(12).default(6), stagger: z.number().min(0).max(.1).default(.04) }).prefault({}) });
export type PlayerConfig = z.infer<typeof playerConfigSchema>;
export const guestInteractionSchema = z.strictObject({ enabled: z.boolean().default(true), text: z.boolean().default(true), image: z.boolean().default(true), magnet: z.boolean().default(true) });
export type GuestInteraction = z.infer<typeof guestInteractionSchema>;
export const scheduleStyleSchema = z.strictObject({ monthBackground: z.string().regex(/^#[a-f0-9]{6}$/i).default('#eef0f2'), barThickness: z.number().int().min(4).max(8).default(6), gap: z.number().int().min(3).max(14).default(6), startMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() });
export type ScheduleStyle = z.infer<typeof scheduleStyleSchema>;
const motions = Object.fromEntries(motionKeys.map(key => [key, motionSettingSchema.prefault({})])) as Record<typeof motionKeys[number], z.ZodPrefault<typeof motionSettingSchema>>;
export const navigationSchema = z.strictObject({ autoHide: z.boolean().default(true), hideDuration: z.number().int().min(80).max(400).default(180), showDuration: z.number().int().min(80).max(400).default(300), delay: z.number().int().min(100).max(2000).default(500) });
export type NavigationConfig = z.infer<typeof navigationSchema>;
export const experienceSchema = z.preprocess(input => {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return input;
  const config = input as Record<string, unknown>;
  if (typeof config.motion !== 'object' || config.motion === null) return config;
  const { collaborators, ...motion } = config.motion as Record<string, unknown>;
  if (!Object.hasOwn(motion, 'telegram') && collaborators !== undefined) motion.telegram = collaborators;
  return { ...config, motion };
}, z.strictObject({ id: z.literal('site-experience').default('site-experience'), status: z.enum(['draft', 'published', 'hidden']).default('published'), intro: introSchema.prefault({}), player: playerConfigSchema.prefault({}), motion: z.strictObject(motions).prefault({}), pinboard: guestInteractionSchema.prefault({}), schedule: scheduleStyleSchema.prefault({}), navigation: navigationSchema.prefault({}) }));
export type ExperienceConfig = z.infer<typeof experienceSchema>;
export const defaultExperience: ExperienceConfig = experienceSchema.parse({});
