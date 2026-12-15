export type CameraStage =
  | "IDLE"
  | "FOCUSING"
  | "FOCUSED"
  | "ROTATING"
  | "SNAPPING"
  | "BOOTING"
  | "READY"
  | "CLOSING";

export interface CameraAnchorBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const SNAP_THRESHOLD_DEG = 45;
export const MAX_ROTATE_DEG = 90;
/** 拖动 120px 对应完整 90° 旋转行程 */
export const DRAG_SPAN_PX = 120;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * 机械阻尼曲线：中段（35%–65%）略带机械卡扣阻力，过阈值后更顺滑，模拟 Pocket 3 真实铰链手感
 */
export function applyMechanicalDamping(rawProgress: number): number {
  const t = clamp(rawProgress, 0, 1);
  // 轻微 S 型阻尼：中段斜率略缓，首尾顺滑
  const damped = t - 0.055 * Math.sin(t * Math.PI * 2);
  return clamp(damped, 0, 1);
}

/**
 * 计算相机从桌面原位平滑移动到浏览器可视区域中央并放大的目标变换参数：
 * - 目标总高度默认取视口高度的 78%（75%–82% 自适应），包含顶部三轴云台与机身底部
 * - 同时约束横屏旋转后最大宽度不超过视口安全宽度（含顶部云台运动余量）
 * - 以浏览器真实可视中心为基准，上下保留对称安全边距，为底部外部轻量提示预留空间
 */
export function computeFocusPose(box: CameraAnchorBox, vw: number, vh: number) {
  const safeBaseWidth = Math.max(48, box.width);
  const safeBaseHeight = Math.max(120, box.height);

  // 顶部留白 + 底部留白（含外部轻量操作提示区）
  const verticalRatio = vh < 720 ? 0.76 : 0.8;
  const targetHeight = clamp(vh * verticalRatio, 260, vh - 88);

  // 横屏旋转 90° 后屏幕最宽约为机身的 1.65 倍，同时预留云台左右转动余量
  const maxWidthScale = (vw * 0.76) / (safeBaseWidth * 1.75);
  const maxHeightScale = targetHeight / safeBaseHeight;
  const scale = clamp(Math.min(maxHeightScale, maxWidthScale), 1.05, 4.2);

  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  // 视觉中心略微上移 8px，为底部外部轻量提示保留独立安全区
  const targetCy = vh / 2 - 8;

  return {
    dx: Math.round(vw / 2 - cx),
    dy: Math.round(targetCy - cy),
    scale: Number(scale.toFixed(3))
  };
}
