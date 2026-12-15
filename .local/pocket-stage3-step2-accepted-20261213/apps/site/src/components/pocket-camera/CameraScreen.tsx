import type { PointerEventHandler, ReactNode } from "react";
import { mediaPath } from "../../lib/paths";

export interface CameraScreenProps {
  /** 屏幕方向标记 */
  orientation?: "portrait" | "landscape";
  /** 实时旋转角度（0–90°），传入时覆盖静态 orientation 角度 */
  angleDeg?: number;
  /** 屏幕电源状态 */
  poweredOn?: boolean;
  /** 是否允许拖动旋转屏幕 */
  interactive?: boolean;
  onPointerDown?: PointerEventHandler<HTMLDivElement>;
  onPointerMove?: PointerEventHandler<HTMLDivElement>;
  onPointerUp?: PointerEventHandler<HTMLDivElement>;
  onPointerCancel?: PointerEventHandler<HTMLDivElement>;
  children?: ReactNode;
}

export default function CameraScreen({
  orientation = "portrait",
  angleDeg,
  poweredOn = false,
  interactive = false,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  children
}: CameraScreenProps) {
  const inlineTransform =
    angleDeg !== undefined ? { transform: `rotate(${angleDeg}deg)` } : undefined;

  return (
    <div
      className="pc-screen"
      data-orientation={orientation}
      data-powered={poweredOn}
      data-interactive={interactive}
      style={inlineTransform}
      role={interactive ? "slider" : undefined}
      aria-label={interactive ? "拖动旋转相机屏幕至横屏开机" : undefined}
      aria-valuemin={interactive ? 0 : undefined}
      aria-valuemax={interactive ? 90 : undefined}
      aria-valuenow={interactive ? Math.round(angleDeg ?? 0) : undefined}
      tabIndex={interactive ? 0 : undefined}
      onPointerDown={interactive ? onPointerDown : undefined}
      onPointerMove={interactive ? onPointerMove : undefined}
      onPointerUp={interactive ? onPointerUp : undefined}
      onPointerCancel={interactive ? onPointerCancel : undefined}
    >
      <img
        className="pc-layer-img"
        src={mediaPath("pocket3-screen.png")}
        alt=""
        loading="eager"
        draggable={false}
      />
      <div className="pc-screen-viewport">{children}</div>
    </div>
  );
}
