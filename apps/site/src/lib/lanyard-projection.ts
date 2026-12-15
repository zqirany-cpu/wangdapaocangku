export interface LanyardViewportInput {
  stageWidth: number;
  stageHeight: number;
  stageRect: { left: number; top: number; width: number; height: number };
  viewportWidth: number;
  viewportHeight: number;
  position: { x: number; y: number };
  rotation: number;
  referenceWidth: number;
  referenceHeight: number;
  size: number;
  fov: number;
}

/** Expand the old stage's frustum without changing its focal length or screen origin. */
export function lanyardViewportFrame(input: LanyardViewportInput) {
  const { stageWidth, stageHeight, stageRect, position } = input;
  const aspect = stageWidth / stageHeight;
  const viewHeight = Math.max(
    input.referenceHeight / Math.min(0.9, Math.max(0.15, input.size)),
    input.referenceWidth / 0.72 / aspect
  );
  return {
    aspect,
    viewHeight,
    viewWidth: viewHeight * aspect,
    cameraDistance: viewHeight / 2 / Math.tan(input.fov * Math.PI / 360),
    // CSS and camera roll both rotate clockwise when projected into screen Y-down coordinates.
    cameraRoll: input.rotation,
    viewOffset: {
      fullWidth: stageWidth,
      fullHeight: stageHeight,
      offsetX: stageWidth / 2 - (stageRect.left + stageRect.width / 2 + position.x),
      offsetY: stageHeight / 2 - (stageRect.top + stageRect.height / 2 + position.y),
      width: input.viewportWidth,
      height: input.viewportHeight
    }
  };
}
