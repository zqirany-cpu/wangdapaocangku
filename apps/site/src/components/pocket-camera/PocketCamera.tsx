import { useEffect, useRef, useState } from "react";
import CameraBody from "./CameraBody";
import CameraControls from "./CameraControls";
import CameraFocusOverlay from "./CameraFocusOverlay";
import CameraGimbal from "./CameraGimbal";
import CameraScreen from "./CameraScreen";
import type { CameraAnchorBox } from "./CameraInteractionController";
import "../../styles/pocket-camera.css";

export interface PocketCameraProps {
  editMode: boolean;
  /** 桌面槽位当前旋转角度，用于居中放大与收回时的无缝衔接 */
  slotRotate?: number;
  /** 仅在独立结构预览页中用于静态验证横屏无重影 */
  orientation?: "portrait" | "landscape";
  /** 是否禁用点击交互（如在独立静态预览页中） */
  staticPreview?: boolean;
}

export default function PocketCamera({
  editMode,
  slotRotate = 0,
  orientation = "portrait",
  staticPreview = false
}: PocketCameraProps) {
  const [mounted, setMounted] = useState(false);
  const [focused, setFocused] = useState(false);
  const [anchorBox, setAnchorBox] = useState<CameraAnchorBox | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // 切入桌面编辑模式时立即退出居中交互，确保与编辑模式完全隔离
  useEffect(() => {
    if (editMode && focused) {
      setFocused(false);
      setAnchorBox(null);
    }
  }, [editMode, focused]);

  const handleOpenFocus = () => {
    if (editMode || staticPreview || focused) return;
    const el = rootRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    // 使用未受 slotRotate 旋转包围盒膨胀影响的真实元素宽高，确保居中缩放比例精确
    const realWidth = el.offsetWidth || rect.width;
    const realHeight = el.offsetHeight || (realWidth * 930) / 238;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    setAnchorBox({
      left: cx - realWidth / 2,
      top: cy - realHeight / 2,
      width: realWidth,
      height: realHeight
    });
    setFocused(true);
  };

  const interactiveTrigger = !editMode && !staticPreview;

  return (
    <>
      <div
        ref={rootRef}
        className="pc-root"
        data-edit-mode={editMode}
        data-hidden-by-focus={focused}
        role={interactiveTrigger ? "button" : "img"}
        tabIndex={interactiveTrigger ? 0 : undefined}
        aria-haspopup={interactiveTrigger ? "dialog" : undefined}
        aria-expanded={interactiveTrigger ? focused : undefined}
        aria-label="DJI Osmo Pocket 3 口袋云台相机"
        onClick={handleOpenFocus}
        onKeyDown={e => {
          if (interactiveTrigger && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            handleOpenFocus();
          }
        }}
      >
        <span className="pc-ambient-shadow" aria-hidden="true" />
        <CameraGimbal state="idle" />
        <CameraBody />
        <CameraControls />
        <CameraScreen orientation={orientation} poweredOn={false} />
      </div>

      {mounted && focused && anchorBox && (
        <CameraFocusOverlay
          anchorBox={anchorBox}
          slotRotate={slotRotate}
          reducedMotion={reducedMotion}
          onClosed={() => {
            setFocused(false);
            setAnchorBox(null);
          }}
        />
      )}
    </>
  );
}
