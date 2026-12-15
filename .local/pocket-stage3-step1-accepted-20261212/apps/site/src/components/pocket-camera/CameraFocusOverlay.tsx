import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import gsap from "gsap";
import CameraBody from "./CameraBody";
import CameraControls from "./CameraControls";
import CameraGimbal from "./CameraGimbal";
import CameraScreen from "./CameraScreen";
import CameraScreenContent from "./CameraScreenContent";
import {
  applyMechanicalDamping,
  clamp,
  computeFocusPose,
  DRAG_SPAN_PX,
  MAX_ROTATE_DEG,
  SNAP_THRESHOLD_DEG,
  type CameraAnchorBox,
  type CameraStage
} from "./CameraInteractionController";

export interface CameraFocusOverlayProps {
  anchorBox: CameraAnchorBox;
  slotRotate: number;
  reducedMotion: boolean;
  onClosed: () => void;
}

export default function CameraFocusOverlay({
  anchorBox,
  slotRotate,
  reducedMotion,
  onClosed
}: CameraFocusOverlayProps) {
  const [stage, setStage] = useState<CameraStage>("FOCUSING");
  const [angleDeg, setAngleDeg] = useState(0);
  const [bootPhase, setBootPhase] = useState<"off" | "booting" | "ready">("off");
  const [hintDismissed, setHintDismissed] = useState(false);

  const stageRef = useRef<CameraStage>("FOCUSING");
  stageRef.current = stage;
  const angleRef = useRef(0);
  angleRef.current = angleDeg;

  const backdropRef = useRef<HTMLDivElement>(null);
  const cameraWrapRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const activeTlRef = useRef<gsap.core.Timeline | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startAngle: number;
    moved: boolean;
  } | null>(null);

  const k = reducedMotion ? 0.08 : 1;

  // 1. 挂载即执行：从桌面原位平滑居中放大（FOCUSING -> FOCUSED）
  useEffect(() => {
    const backdrop = backdropRef.current;
    const wrap = cameraWrapRef.current;
    if (!backdrop || !wrap) return;

    const pose = computeFocusPose(anchorBox, window.innerWidth, window.innerHeight);
    gsap.set(backdrop, { opacity: 0 });
    gsap.set(wrap, { x: 0, y: 0, scale: 1, rotation: slotRotate });

    const tl = gsap.timeline({
      onComplete: () => {
        setStage("FOCUSED");
      }
    });
    activeTlRef.current = tl;

    tl.to(backdrop, { opacity: 0.48, duration: 0.28 * k, ease: "power2.out" }, 0);
    tl.to(
      wrap,
      {
        x: pose.dx,
        y: pose.dy,
        scale: pose.scale,
        rotation: 0,
        duration: 0.36 * k,
        ease: "power3.out"
      },
      0
    );

    return () => {
      tl.kill();
    };
  }, [anchorBox, slotRotate, k]);

  // 窗口尺寸变化时实时保持居中
  useEffect(() => {
    const onResize = () => {
      const wrap = cameraWrapRef.current;
      if (!wrap || stageRef.current === "FOCUSING" || stageRef.current === "CLOSING") return;
      const pose = computeFocusPose(anchorBox, window.innerWidth, window.innerHeight);
      gsap.set(wrap, { x: pose.dx, y: pose.dy, scale: pose.scale });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [anchorBox]);

  // 3. 写实云台开机解锁回正 + 屏幕柔和点亮（BOOTING -> READY）
  // 保留已确认的写实云台外观，不做夸张摇晃，模拟真实 Pocket 3 解锁微抬定格与电机阻尼到位
  const runBootSequence = useCallback(() => {
    setStage("BOOTING");
    setHintDismissed(true);
    const lens = lensRef.current;

    const tl = gsap.timeline({
      onComplete: () => {
        setBootPhase("ready");
        setStage("READY");
      }
    });
    activeTlRef.current = tl;

    if (lens) {
      tl.to(lens, { y: -2.4, rotation: -1.4, duration: 0.22 * k, ease: "power2.out" }, 0);
      tl.to(lens, { y: 0.8, rotation: 0.9, duration: 0.24 * k, ease: "power2.inOut" });
      tl.to(lens, { y: 0, rotation: 0, duration: 0.22 * k, ease: "power3.out" });
    }

    // 同步柔和点亮屏幕，进入开机 LOGO 过渡，再进入待机取景界面
    tl.call(() => setBootPhase("booting"), undefined, 0.24 * k);
    tl.to({}, { duration: 0.42 * k });
  }, [k]);

  // 吸附至横屏（90°）或回弹至竖屏（0°）
  const snapScreenTo = useCallback(
    (targetDeg: 0 | 90) => {
      setStage("SNAPPING");
      const proxy = { deg: angleRef.current };
      const tl = gsap.timeline({
        onComplete: () => {
          setAngleDeg(targetDeg);
          if (targetDeg === 90) {
            runBootSequence();
          } else {
            setStage("FOCUSED");
          }
        }
      });
      activeTlRef.current = tl;
      tl.to(proxy, {
        deg: targetDeg,
        duration: 0.28 * k,
        ease: targetDeg === 90 ? "power3.out" : "power2.out",
        onUpdate: () => setAngleDeg(proxy.deg)
      });
    },
    [k, runBootSequence]
  );

  // 2. 屏幕 Pointer Events 拖动旋转（支持 Pointer Capture 与点击兜底演示）
  const onScreenPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (stageRef.current !== "FOCUSED" && stageRef.current !== "ROTATING") return;
    event.preventDefault();
    event.stopPropagation();

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startAngle: angleRef.current,
      moved: false
    };
    setStage("ROTATING");
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onScreenPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;

    // 水平向右拖动（也兼容轻微右下弧线）映射为 0°..90° 机械阻尼旋转
    const effectiveDelta = dx + dy * 0.25;
    const rawProgress = clamp((drag.startAngle / MAX_ROTATE_DEG) + effectiveDelta / DRAG_SPAN_PX, 0, 1);
    const damped = applyMechanicalDamping(rawProgress);
    setAngleDeg(Number((damped * MAX_ROTATE_DEG).toFixed(2)));
  };

  const finishScreenDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    // 备用兜底：若用户直接轻点屏幕未拖动，自动流畅演示旋转至横屏
    if (!drag.moved && angleRef.current < 5) {
      snapScreenTo(90);
      return;
    }

    if (angleRef.current >= SNAP_THRESHOLD_DEG) {
      snapScreenTo(90);
    } else {
      snapScreenTo(0);
    }
  };

  // 4. 完整反向收回动画（熄屏 -> 屏幕转回竖屏 -> 缩小归位至桌面原坐标 -> 恢复背景）
  const handleClose = useCallback(() => {
    if (stageRef.current === "FOCUSING" || stageRef.current === "CLOSING") return;
    activeTlRef.current?.kill();
    dragRef.current = null;
    setStage("CLOSING");

    const backdrop = backdropRef.current;
    const wrap = cameraWrapRef.current;
    if (!backdrop || !wrap) {
      onClosed();
      return;
    }

    const tl = gsap.timeline({
      onComplete: () => {
        onClosed();
      }
    });
    activeTlRef.current = tl;

    // 1. 若已点亮，先熄屏并让云台镜头归位
    const lens = lensRef.current;
    if (lens) {
      tl.to(lens, { x: 0, y: 0, rotation: 0, duration: 0.18 * k, ease: "power2.out" }, 0);
    }
    if (bootPhase !== "off") {
      tl.call(() => setBootPhase("off"), undefined, 0);
      tl.to({}, { duration: 0.14 * k });
    }

    // 2. 若屏幕已旋转，先从横向转回竖向 0°
    if (angleRef.current > 0.5) {
      const proxy = { deg: angleRef.current };
      tl.to(proxy, {
        deg: 0,
        duration: 0.26 * k,
        ease: "power2.inOut",
        onUpdate: () => setAngleDeg(proxy.deg)
      });
    }

    // 3. 相机缩小并平滑回到首页原始摆放位置，背景同步恢复
    tl.to(
      wrap,
      {
        x: 0,
        y: 0,
        scale: 1,
        rotation: slotRotate,
        duration: 0.34 * k,
        ease: "power3.inOut"
      },
      ">-0.04"
    );
    tl.to(backdrop, { opacity: 0, duration: 0.28 * k, ease: "power1.in" }, "<");
  }, [bootPhase, k, onClosed, slotRotate]);

  // Esc 键关闭支持
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleClose]);

  const canDragScreen = stage === "FOCUSED" || stage === "ROTATING";

  return createPortal(
    <div
      className="pc-overlay-root"
      role="dialog"
      aria-modal="true"
      aria-label="DJI Osmo Pocket 3 交互视图"
      data-stage={stage}
    >
      <div
        ref={backdropRef}
        className="pc-overlay-backdrop"
        onClick={handleClose}
      />

      <div
        ref={cameraWrapRef}
        className="pc-overlay-camera-anchor"
        style={{
          left: `${anchorBox.left}px`,
          top: `${anchorBox.top}px`,
          width: `${anchorBox.width}px`,
          height: `${anchorBox.height}px`
        }}
      >
        <div className="pc-root pc-root-focused" data-edit-mode="false">
          <span className="pc-ambient-shadow" aria-hidden="true" />
          <CameraGimbal
            state={stage === "BOOTING" || stage === "READY" ? "active" : "idle"}
            lensRef={lensRef}
          />
          <CameraBody />
          <CameraControls />
          <CameraScreen
            orientation={angleDeg >= 45 ? "landscape" : "portrait"}
            angleDeg={angleDeg}
            poweredOn={bootPhase !== "off"}
            interactive={canDragScreen}
            onPointerDown={onScreenPointerDown}
            onPointerMove={onScreenPointerMove}
            onPointerUp={finishScreenDrag}
            onPointerCancel={finishScreenDrag}
          >
            <CameraScreenContent phase={bootPhase} />
          </CameraScreen>
        </div>
      </div>

      <div
        className="pc-overlay-hint"
        data-visible={!hintDismissed && (stage === "FOCUSED" || stage === "ROTATING")}
        aria-live="polite"
      >
        按住屏幕向右拖动 90° 开机 · 点击空白或按 Esc 收回
      </div>
    </div>,
    document.body
  );
}
