import { z } from 'zod';

const currentCardSwapSchema = z.strictObject({
  version: z.literal(22).default(22),
  width: z.number().int().min(120).max(1200),
  height: z.number().int().min(100).max(1200),
  cardDistance: z.number().min(0).max(100),
  verticalDistance: z.number().min(0).max(100),
  depth: z.number().min(0).max(150),
  skewAmount: z.number().min(-20).max(20),
  visibleCards: z.number().int().min(1).max(8),
  delay: z.number().int().min(1000).max(60000),
  speed: z.number().int().min(100).max(400),
  autoplay: z.boolean(), draggable: z.boolean().default(true), pauseOnHover: z.boolean().default(true),
  cardRadius: z.number().min(0).max(12).default(0),
  hoverSpread: z.number().min(0).max(.4).default(.12), parallax: z.number().min(0).max(.3).default(.12)
});
export const cardSwapSchema = z.preprocess(value => {
  if (!value || typeof value !== 'object') return value;
  const previous = value as Record<string, unknown>;
  const oldPose = previous.cardDistance === 9 && previous.verticalDistance === 5 && previous.depth === 12 && previous.skewAmount === 3 && previous.delay === 5000 &&
    previous.draggable === undefined && previous.pauseOnHover === undefined && previous.cardRadius === undefined;
  const flatPose = previous.cardDistance === 0 && previous.verticalDistance === 0 && previous.depth === 75 && previous.skewAmount === 0 && previous.delay === 4000 &&
    (previous.cardRadius === undefined || previous.cardRadius === 1) && previous.visibleCards === 3 && previous.hoverSpread === undefined && previous.parallax === undefined;
  return previous.version === undefined && (oldPose || flatPose)
    ? { ...previous, version: 22, cardDistance: 50, verticalDistance: 50, depth: 80, skewAmount: 0, cardRadius: 0, visibleCards: 4, delay: 4000, hoverSpread: .12, parallax: .12 }
    : value;
}, currentCardSwapSchema);
export type CardSwapConfig = z.infer<typeof cardSwapSchema>;
export const defaultCardSwap: CardSwapConfig = {
  version: 22, width: 340, height: 260, cardDistance: 50, verticalDistance: 50,
  depth: 80, skewAmount: 0, visibleCards: 4, delay: 4000, speed: 320, autoplay: true,
  draggable: true, pauseOnHover: true, cardRadius: 0, hoverSpread: .12, parallax: .12
};

export function rotateCards<T>(cards: readonly T[], direction: 1 | -1 = 1): T[] {
  if (cards.length < 2) return [...cards];
  return direction === 1 ? [...cards.slice(1), cards[0]!] : [cards.at(-1)!, ...cards.slice(0, -1)];
}

export function coverFirst<T extends { id: string }>(photos: readonly T[], coverPhotoId: string | null): T[] {
  const cover = photos.find(photo => photo.id === coverPhotoId);
  return cover ? [cover, ...photos.filter(photo => photo.id !== cover.id)] : [...photos];
}

// React Bits' perspective bounds, with a small allowance for polaroid shadows and hover tilt.
export function cardSwapBounds({ width, height, cardDistance, verticalDistance, depth, skewAmount, visible, hoverSpread }: {
  width: number; height: number; cardDistance: number; verticalDistance: number; depth: number; skewAmount: number; visible: number; hoverSpread: number
}) {
  if (visible === 0) return { width: 0, height: 0, originX: 0, originY: 0 }
  const padding = 12, perspective = 900, spread = 1 + Math.max(0, hoverSpread), slope = Math.tan(skewAmount * Math.PI / 180)
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (let index = 0; index < visible; index++) {
    const scale = perspective / (perspective + index * depth)
    for (const x of [-width / 2, width / 2]) for (const y of [-height / 2, height / 2]) {
      const px = (index * cardDistance * spread + x) * scale
      const py = (-index * verticalDistance * spread + y + x * slope) * scale
      minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py)
    }
  }
  return { width: Math.ceil(maxX - minX + padding * 2), height: Math.ceil(maxY - minY + padding * 2), originX: padding - minX, originY: padding - minY }
}
