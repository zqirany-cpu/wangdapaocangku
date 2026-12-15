import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import gsap from "gsap";
import Markdown from "react-markdown";
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import { sortNotices, type NoticeItem } from "@folio/shared";
import { mediaPath } from "../lib/paths";
import "../styles/notice-envelope.css";

interface NoticeEnvelopeProps {
  notices: NoticeItem[];
  editMode: boolean;
  slotRotate: number;
}

interface AnchorBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

type EnvelopeStage = "closed" | "preview" | "reading";

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function resolveNoticeImgSrc(src?: string): string {
  if (!src) return "";
  const match = /^\/media\/([a-zA-Z0-9][a-zA-Z0-9_-]*\.[a-zA-Z0-9]+)$/.exec(src.trim());
  if (match?.[1]) return mediaPath(match[1]);
  return src;
}

/** 信封前袋：浅灰蓝纸纹 + 左右/底部真实折叠结构 + 左下角同色系立体花卉浮雕 */
function FrontPocketSvg({ uid }: { uid: string }) {
  return (
    <svg viewBox="0 0 320 216" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-left-fold`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C1CFDD" />
          <stop offset="100%" stopColor="#A9BCD0" />
        </linearGradient>
        <linearGradient id={`${uid}-right-fold`} x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#BCCBDA" />
          <stop offset="100%" stopColor="#A3B6CA" />
        </linearGradient>
        <linearGradient id={`${uid}-bottom-fold`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#C4D2E0" />
          <stop offset="55%" stopColor="#B3C4D5" />
          <stop offset="100%" stopColor="#A5B8CB" />
        </linearGradient>
        <filter id={`${uid}-emboss`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="-0.85" dy="-0.9" stdDeviation="0.55" floodColor="#F4F8FC" floodOpacity="0.88" />
          <feDropShadow dx="1.05" dy="1.15" stdDeviation="0.7" floodColor="#697F96" floodOpacity="0.52" />
        </filter>
        <filter id={`${uid}-fold-shadow`} x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="-1.4" stdDeviation="1.6" floodColor="#3A4F66" floodOpacity="0.18" />
        </filter>
      </defs>

      {/* 左侧三角折页 */}
      <path d="M 0,4 L 162,116 L 0,216 Z" fill={`url(#${uid}-left-fold)`} />
      <line x1="0" y1="4" x2="162" y2="116" stroke="#DCE6F0" strokeWidth="0.9" strokeOpacity="0.55" />

      {/* 右侧三角折页 */}
      <path d="M 320,4 L 158,116 L 320,216 Z" fill={`url(#${uid}-right-fold)`} />
      <line x1="320" y1="4" x2="158" y2="116" stroke="#DCE6F0" strokeWidth="0.9" strokeOpacity="0.45" />

      {/* 底部压合梯形前袋 */}
      <path
        d="M 0,216 L 136,112 Q 160,95 184,112 L 320,216 Z"
        fill={`url(#${uid}-bottom-fold)`}
        filter={`url(#${uid}-fold-shadow)`}
      />
      <path
        d="M 1,215 L 136,112 Q 160,95 184,112 L 319,215"
        fill="none"
        stroke="#E4ECF4"
        strokeWidth="1"
        strokeOpacity="0.62"
      />

      {/* 左下角同色系立体花卉枝叶浮雕（参照参考图二左下浮雕） */}
      <g filter={`url(#${uid}-emboss)`} fill="#B8C8D8" stroke="#C7D5E2" strokeWidth="0.45">
        {/* 主枝干 */}
        <path
          d="M 24,198 C 34,174 44,152 40,124 M 32,184 C 52,174 74,175 94,186 M 36,162 C 50,148 64,142 78,142"
          fill="none"
          stroke="#B9C9D9"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        {/* 叶片组 */}
        <path d="M 36,144 C 27,140 24,132 29,127 C 35,131 38,138 36,144 Z" />
        <path d="M 41,136 C 48,130 53,129 56,134 C 51,138 45,138 41,136 Z" />
        <path d="M 28,166 C 19,161 17,153 22,148 C 28,152 30,159 28,166 Z" />
        <path d="M 55,152 C 55,144 60,138 66,139 C 65,146 60,151 55,152 Z" />
        <path d="M 58,176 C 64,169 72,168 76,172 C 70,177 63,178 58,176 Z" />
        <path d="M 74,182 C 81,178 89,179 92,184 C 85,187 79,186 74,182 Z" />

        {/* 主盛开花朵 1 */}
        <g transform="translate(42, 152)">
          {[0, 72, 144, 216, 288].map(deg => (
            <ellipse
              key={deg}
              cx="0"
              cy="-6.2"
              rx="3.7"
              ry="5.6"
              transform={`rotate(${deg})`}
            />
          ))}
          <circle cx="0" cy="0" r="2.4" fill="#CBD8E5" />
        </g>

        {/* 花朵 2 */}
        <g transform="translate(38, 118) scale(0.76)">
          {[18, 90, 162, 234, 306].map(deg => (
            <ellipse
              key={deg}
              cx="0"
              cy="-5.8"
              rx="3.5"
              ry="5.2"
              transform={`rotate(${deg})`}
            />
          ))}
          <circle cx="0" cy="0" r="2.2" fill="#CBD8E5" />
        </g>

        {/* 花朵 3 */}
        <g transform="translate(72, 166) scale(0.72)">
          {[0, 72, 144, 216, 288].map(deg => (
            <ellipse
              key={deg}
              cx="0"
              cy="-5.8"
              rx="3.5"
              ry="5.2"
              transform={`rotate(${deg})`}
            />
          ))}
          <circle cx="0" cy="0" r="2.2" fill="#CBD8E5" />
        </g>
      </g>

      {/* 纸张微边框高光 */}
      <rect
        x="0.5"
        y="0.5"
        width="319"
        height="215"
        rx="4.5"
        fill="none"
        stroke="#DCE6F0"
        strokeWidth="0.8"
        strokeOpacity="0.45"
      />
    </svg>
  );
}

/** 信封顶部三角翻盖：正面带右上角同色系浮雕花枝，背面为打开后的哑光内衬 */
function TopFlapSvg({ uid, opened }: { uid: string; opened: boolean }) {
  return (
    <svg viewBox="0 0 320 216" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-flap-front`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#C8D6E3" />
          <stop offset="65%" stopColor="#B6C6D6" />
          <stop offset="100%" stopColor="#AABCCF" />
        </linearGradient>
        <linearGradient id={`${uid}-flap-back`} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#9EB1C4" />
          <stop offset="100%" stopColor="#899EB3" />
        </linearGradient>
        <filter id={`${uid}-flap-drop`} x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="2.5" stdDeviation="2.2" floodColor="#2B3E52" floodOpacity="0.24" />
        </filter>
        <filter id={`${uid}-flap-emboss`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="-0.8" dy="-0.8" stdDeviation="0.5" floodColor="#F4F8FC" floodOpacity="0.85" />
          <feDropShadow dx="1" dy="1.1" stdDeviation="0.65" floodColor="#697F96" floodOpacity="0.5" />
        </filter>
      </defs>

      {!opened ? (
        <g>
          <path
            d="M 0,0 L 320,0 L 178,120 Q 160,133 142,120 Z"
            fill={`url(#${uid}-flap-front)`}
            filter={`url(#${uid}-flap-drop)`}
          />
          <path
            d="M 1,0.8 L 142,119.5 Q 160,132 178,119.5 L 319,0.8"
            fill="none"
            stroke="#E7EFF6"
            strokeWidth="1"
            strokeOpacity="0.68"
          />
          {/* 翻盖右上角精致浮雕花枝（参照参考图二右上角） */}
          <g filter={`url(#${uid}-flap-emboss)`} fill="#BACAD9" stroke="#C9D7E4" strokeWidth="0.4">
            <path
              d="M 234,54 C 252,43 271,32 290,20"
              fill="none"
              stroke="#BCCBDA"
              strokeWidth="1.55"
              strokeLinecap="round"
            />
            <path d="M 246,47 C 242,41 243,35 248,33 C 250,38 249,43 246,47 Z" />
            <path d="M 254,43 C 259,45 264,44 266,40 C 261,38 257,40 254,43 Z" />
            <path d="M 275,29 C 272,23 274,18 279,16 C 280,21 278,26 275,29 Z" />
            <path d="M 280,26 C 285,28 290,27 293,23 C 288,21 283,23 280,26 Z" />
            <g transform="translate(263, 35) scale(0.74)">
              {[0, 72, 144, 216, 288].map(deg => (
                <ellipse
                  key={deg}
                  cx="0"
                  cy="-5.6"
                  rx="3.4"
                  ry="5"
                  transform={`rotate(${deg})`}
                />
              ))}
              <circle cx="0" cy="0" r="2.1" fill="#CEDBE7" />
            </g>
          </g>
        </g>
      ) : (
        <g>
          <path
            d="M 0,0 L 320,0 L 178,120 Q 160,133 142,120 Z"
            fill={`url(#${uid}-flap-back)`}
          />
          <path
            d="M 1,1 L 142,119.5 Q 160,132 178,119.5 L 319,1"
            fill="none"
            stroke="#C7D5E2"
            strokeWidth="0.9"
            strokeOpacity="0.45"
          />
        </g>
      )}
    </svg>
  );
}

/** 玫瑰粉立体火漆印章（自然流淌蜡边 + 凹陷压圈 + 玫瑰金浮雕徽章） */
function PinkWaxSealSvg({ uid }: { uid: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id={`${uid}-wax-outer`} cx="34%" cy="28%" r="68%">
          <stop offset="0%" stopColor="#F2C7CD" />
          <stop offset="42%" stopColor="#DC9CA4" />
          <stop offset="78%" stopColor="#BE7882" />
          <stop offset="100%" stopColor="#9D5A64" />
        </radialGradient>
        <radialGradient id={`${uid}-wax-well`} cx="62%" cy="66%" r="65%">
          <stop offset="0%" stopColor="#E6AEB5" />
          <stop offset="65%" stopColor="#CA8690" />
          <stop offset="100%" stopColor="#A8646E" />
        </radialGradient>
        <linearGradient id={`${uid}-wax-gold`} x1="18%" y1="12%" x2="82%" y2="88%">
          <stop offset="0%" stopColor="#F9E3C6" />
          <stop offset="48%" stopColor="#DFB384" />
          <stop offset="100%" stopColor="#A67449" />
        </linearGradient>
      </defs>

      {/* 不规则自然凝结蜡边 */}
      <path
        d="M 50,4 C 60,3 69,7 77,12 C 86,18 93,26 95,37 C 97,47 95,58 92,68 C 88,78 81,87 71,92 C 61,97 49,97 38,94 C 27,91 17,85 11,75 C 5,65 3,53 5,41 C 7,29 13,19 23,12 C 31,6 41,5 50,4 Z"
        fill={`url(#${uid}-wax-outer)`}
      />
      {/* 外缘柔和高光弧 */}
      <path
        d="M 22,19 C 32,10 48,8 63,12 C 74,15 83,23 87,34"
        fill="none"
        stroke="#FAE0E4"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeOpacity="0.62"
      />

      {/* 印章压陷内圈 */}
      <circle
        cx="50"
        cy="50"
        r="34.5"
        fill={`url(#${uid}-wax-well)`}
        stroke="#9B5862"
        strokeWidth="1.6"
      />
      <circle
        cx="50"
        cy="50"
        r="33.2"
        fill="none"
        stroke="#F6D5DA"
        strokeWidth="1"
        strokeOpacity="0.68"
      />

      {/* 中央玫瑰金立体浮雕纹章（六芒星几何框 + 莲花枝叶卷草） */}
      <g fill="none" stroke={`url(#${uid}-wax-gold)`} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        <polygon points="50,22 73,62 27,62" strokeOpacity="0.92" />
        <polygon points="50,78 73,38 27,38" strokeOpacity="0.92" />
        <path
          d="M 50,35 C 55,42 55,50 50,56 C 45,50 45,42 50,35 Z"
          fill={`url(#${uid}-wax-gold)`}
          fillOpacity="0.34"
        />
        <path
          d="M 50,56 C 58,53 65,46 66,39 C 59,40 53,46 50,56 Z"
          fill={`url(#${uid}-wax-gold)`}
          fillOpacity="0.28"
        />
        <path
          d="M 50,56 C 42,53 35,46 34,39 C 41,40 47,46 50,56 Z"
          fill={`url(#${uid}-wax-gold)`}
          fillOpacity="0.28"
        />
        <path d="M 38,63 C 45,68 55,68 62,63" strokeWidth="2.2" />
      </g>
    </svg>
  );
}

/** 信纸顶部金色桂冠纹章（参照参考图二右侧信纸顶部） */
function GoldCrestSvg() {
  return (
    <svg className="ne-gold-crest" viewBox="0 0 120 76" fill="none" aria-hidden="true">
      <g stroke="#B89047" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {/* 中央六芒星与花叶 */}
        <polygon points="60,10 80,46 40,46" />
        <polygon points="60,60 80,24 40,24" />
        <path d="M 60,22 C 65,30 65,39 60,46 C 55,39 55,30 60,22 Z" fill="#D5B372" fillOpacity="0.35" />
        <path d="M 60,46 C 68,43 74,37 75,30 C 68,31 63,37 60,46 Z" fill="#D5B372" fillOpacity="0.25" />
        <path d="M 60,46 C 52,43 46,37 45,30 C 52,31 57,37 60,46 Z" fill="#D5B372" fillOpacity="0.25" />
        {/* 左右橄榄桂冠枝 */}
        <path d="M 34,56 C 22,46 20,30 28,16" />
        <path d="M 86,56 C 98,46 100,30 92,16" />
        <ellipse cx="22" cy="40" rx="2.4" ry="5" transform="rotate(-28 22 40)" fill="#C6A15B" stroke="none" />
        <ellipse cx="21" cy="29" rx="2.4" ry="5" transform="rotate(-10 21 29)" fill="#C6A15B" stroke="none" />
        <ellipse cx="26" cy="20" rx="2.2" ry="4.6" transform="rotate(15 26 20)" fill="#C6A15B" stroke="none" />
        <ellipse cx="98" cy="40" rx="2.4" ry="5" transform="rotate(28 98 40)" fill="#C6A15B" stroke="none" />
        <ellipse cx="99" cy="29" rx="2.4" ry="5" transform="rotate(10 99 29)" fill="#C6A15B" stroke="none" />
        <ellipse cx="94" cy="20" rx="2.2" ry="4.6" transform="rotate(-15 94 20)" fill="#C6A15B" stroke="none" />
      </g>
    </svg>
  );
}

/** 信纸四角象牙白浅浮雕花卉暗纹 */
function IvoryCornerFlourishSvg({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <g stroke="#DDD0B8" strokeWidth="1.35" strokeLinecap="round" fill="#EFE6D5" fillOpacity="0.7">
        <path d="M 6,46 C 8,26 24,10 46,7" fill="none" />
        <circle cx="20" cy="20" r="5.5" />
        <circle cx="20" cy="20" r="2" fill="#DFD1B8" />
        <ellipse cx="11" cy="33" rx="2.6" ry="5.2" transform="rotate(-24 11 33)" />
        <ellipse cx="33" cy="11" rx="5.2" ry="2.6" transform="rotate(-24 33 11)" />
      </g>
    </svg>
  );
}

export default function NoticeEnvelope({ notices, editMode, slotRotate }: NoticeEnvelopeProps) {
  const baseUid = useId().replace(/:/g, "");
  const orderedNotices = useMemo(() => sortNotices(notices), [notices]);

  const [mounted, setMounted] = useState(false);
  const [portalVisible, setPortalVisible] = useState(false);
  const [stage, setStage] = useState<EnvelopeStage>("closed");
  const [flapOpened, setFlapOpened] = useState(false);
  const [anchorBox, setAnchorBox] = useState<AnchorBox | null>(null);
  const [activeNoticeId, setActiveNoticeId] = useState<string | null>(null);
  const [bodyPage, setBodyPage] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const deskTriggerRef = useRef<HTMLButtonElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const envAnchorRef = useRef<HTMLDivElement>(null);
  const sealRef = useRef<HTMLDivElement>(null);
  const flapRef = useRef<HTMLDivElement>(null);
  const letterRef = useRef<HTMLDivElement>(null);
  const readingSheetRef = useRef<HTMLElement>(null);

  const animLockRef = useRef(false);
  const previewPoseRef = useRef({ dx: 0, dy: 0, scale: 1 });
  const stageRef = useRef<EnvelopeStage>("closed");
  stageRef.current = stage;

  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // 若进入桌面编辑模式，立即收起交互态避免遮挡编辑
  useEffect(() => {
    if (editMode && portalVisible) {
      setPortalVisible(false);
      setStage("closed");
      setFlapOpened(false);
      animLockRef.current = false;
    }
  }, [editMode, portalVisible]);

  const computeSafePreviewPose = useCallback((box: AnchorBox) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const targetWidth = vw <= 768 ? Math.min(324, vw - 24) : Math.min(440, vw - 48);
    const scale = Math.max(1, Number((targetWidth / Math.max(110, box.width)).toFixed(3)));
    const scaledH = box.height * scale;

    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;

    // 展开后平滑移动到浏览器可视区域中央，给上方充分抽出的信纸留足空间
    const topNeeded = scaledH * 1.56 + 16;
    const bottomNeeded = scaledH * 0.56 + 16;
    const targetCx = vw / 2;
    const targetCy = clamp(vh * 0.62, topNeeded, Math.max(topNeeded, vh - bottomNeeded));

    return {
      dx: Math.round(targetCx - cx),
      dy: Math.round(targetCy - cy),
      scale
    };
  }, []);

  // 窗口大小变化时，同步锚点与安全偏移，确保信纸绝不被边缘裁切
  useEffect(() => {
    if (!portalVisible) return undefined;
    const onResize = () => {
      const el = deskTriggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const nextBox = { left: r.left, top: r.top, width: r.width, height: r.height };
      setAnchorBox(nextBox);
      const pose = computeSafePreviewPose(nextBox);
      previewPoseRef.current = pose;
      if (envAnchorRef.current && stageRef.current === "preview") {
        gsap.set(envAnchorRef.current, { x: pose.dx, y: pose.dy, scale: pose.scale, rotation: 0 });
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [portalVisible, computeSafePreviewPose]);

  // 状态一 → 状态二：拆开火漆、翻开顶盖、从信封前袋缓慢向上抽出公告目录信纸
  const handleOpenEnvelope = () => {
    if (editMode || animLockRef.current || portalVisible) return;
    const el = deskTriggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const box = { left: r.left, top: r.top, width: r.width, height: r.height };
    animLockRef.current = true;
    setAnchorBox(box);
    setFlapOpened(false);
    setStage("preview");
    setPortalVisible(true);
  };

  useEffect(() => {
    if (!portalVisible || !anchorBox || stage !== "preview") return;
    // 仅在刚从闭合态进入 portal（信纸尚在袋底或首次挂载）时执行开信时间线
    const backdrop = backdropRef.current;
    const envAnchor = envAnchorRef.current;
    const seal = sealRef.current;
    const flap = flapRef.current;
    const letter = letterRef.current;
    if (!backdrop || !envAnchor || !seal || !flap || !letter) return;

    // 如果已经处于打开后的状态（例如从状态三点「返回列表」退回），不由本 effect 重复播拆信动画
    if (flap.dataset.alreadyOpen === "true") return;
    flap.dataset.alreadyOpen = "true";

    const pose = computeSafePreviewPose(anchorBox);
    previewPoseRef.current = pose;
    const k = reducedMotion ? 0.05 : 1;

    gsap.set(backdrop, { opacity: 0 });
    gsap.set(envAnchor, { x: 0, y: 0, scale: 1, rotation: slotRotate, opacity: 1 });
    gsap.set(seal, { opacity: 1, scale: 1, y: 0 });
    gsap.set(flap, { rotateX: 0 });
    gsap.set(letter, { yPercent: 98, opacity: 1 });

    const flapProxy = { deg: 0 };
    const tl = gsap.timeline({
      onComplete: () => {
        animLockRef.current = false;
      }
    });

    // 1. 轻柔压暗背景并平移信封至防裁切安全区，同时火漆解除封口
    tl.to(backdrop, { opacity: 0.24, duration: 0.24 * k, ease: "power1.out" }, 0);
    tl.to(
      envAnchor,
      { x: pose.dx, y: pose.dy, scale: pose.scale, rotation: 0, duration: 0.34 * k, ease: "power2.out" },
      0
    );
    tl.to(seal, { scale: 0.88, y: 6, opacity: 0, duration: 0.17 * k, ease: "power2.in" }, 0.02 * k);

    // 2. 封盖沿顶部折痕自然向上翻开，过 90 度时无闪烁切换前后层级
    tl.to(
      flapProxy,
      {
        deg: 175,
        duration: 0.32 * k,
        ease: "power2.inOut",
        onUpdate: () => {
          gsap.set(flap, { rotateX: flapProxy.deg });
          setFlapOpened(flapProxy.deg >= 90);
        }
      },
      0.13 * k
    );

    // 3. 信纸从信封内部缓慢向上抽出，充分展开（不遮挡列表选项）
    tl.to(letter, { yPercent: -6, duration: 0.36 * k, ease: "power3.out" }, 0.29 * k);

    return () => {
      tl.kill();
    };
  }, [portalVisible, anchorBox, stage, computeSafePreviewPose, reducedMotion, slotRotate]);

  // 状态二 → 状态三：点击某条公告标题，信纸继续向上抽出并平滑移动放大至屏幕中央阅读
  const handleSelectNotice = (noticeId: string) => {
    if (animLockRef.current) return;
    const letter = letterRef.current;
    const envAnchor = envAnchorRef.current;
    const backdrop = backdropRef.current;
    if (!letter || !envAnchor || !backdrop) return;

    animLockRef.current = true;
    const fromRect = letter.getBoundingClientRect();
    const k = reducedMotion ? 0.05 : 1;

    const tl = gsap.timeline({
      onComplete: () => {
        setActiveNoticeId(noticeId);
        setBodyPage(0);
        setStage("reading");
        requestAnimationFrame(() => {
          const sheet = readingSheetRef.current;
          if (!sheet) {
            animLockRef.current = false;
            return;
          }
          const toRect = sheet.getBoundingClientRect();
          const fromCx = fromRect.left + fromRect.width / 2;
          const fromCy = fromRect.top + fromRect.height / 2 - 28;
          const toCx = toRect.left + toRect.width / 2;
          const toCy = toRect.top + toRect.height / 2;
          const startScale = clamp(fromRect.width / Math.max(240, toRect.width), 0.34, 0.82);

          gsap.fromTo(
            sheet,
            {
              x: fromCx - toCx,
              y: fromCy - toCy,
              scale: startScale,
              opacity: 0.18
            },
            {
              x: 0,
              y: 0,
              scale: 1,
              opacity: 1,
              duration: 0.36 * k,
              ease: "power3.out",
              onComplete: () => {
                animLockRef.current = false;
              }
            }
          );
        });
      }
    });

    tl.to(letter, { yPercent: -24, opacity: 0, duration: 0.2 * k, ease: "power2.in" }, 0);
    tl.to(
      envAnchor,
      {
        opacity: 0,
        scale: previewPoseRef.current.scale * 0.96,
        duration: 0.22 * k,
        ease: "power2.inOut"
      },
      0.02 * k
    );
    tl.to(backdrop, { opacity: 0.58, duration: 0.3 * k, ease: "power2.out" }, 0);
  };

  // 状态三 → 状态二：从完整阅读返回半抽出公告目录列表
  const handleBackToList = useCallback(() => {
    if (animLockRef.current || stageRef.current !== "reading") return;
    const sheet = readingSheetRef.current;
    const envAnchor = envAnchorRef.current;
    const letter = letterRef.current;
    const backdrop = backdropRef.current;
    if (!sheet || !envAnchor || !letter || !backdrop || !anchorBox) return;

    animLockRef.current = true;
    const k = reducedMotion ? 0.05 : 1;
    const pose = previewPoseRef.current;
    const sheetRect = sheet.getBoundingClientRect();
    const targetCx = anchorBox.left + anchorBox.width / 2 + pose.dx;
    const targetCy = anchorBox.top + anchorBox.height / 2 + pose.dy - anchorBox.height * pose.scale * 0.45;
    const sheetCx = sheetRect.left + sheetRect.width / 2;
    const sheetCy = sheetRect.top + sheetRect.height / 2;
    const targetScale = clamp((anchorBox.width * pose.scale * 0.86) / Math.max(240, sheetRect.width), 0.34, 0.78);

    const tl = gsap.timeline({
      onComplete: () => {
        setStage("preview");
        gsap.set(letter, { yPercent: -18, opacity: 0 });
        const tlIn = gsap.timeline({
          onComplete: () => {
            animLockRef.current = false;
          }
        });
        tlIn.to(envAnchor, { opacity: 1, scale: pose.scale, duration: 0.22 * k, ease: "power2.out" }, 0);
        tlIn.to(letter, { yPercent: -6, opacity: 1, duration: 0.28 * k, ease: "power3.out" }, 0.04 * k);
      }
    });

    tl.to(
      sheet,
      {
        x: targetCx - sheetCx,
        y: targetCy - sheetCy,
        scale: targetScale,
        opacity: 0,
        duration: 0.26 * k,
        ease: "power2.in"
      },
      0
    );
    tl.to(backdrop, { opacity: 0.24, duration: 0.24 * k }, 0);
  }, [anchorBox, reducedMotion]);

  // 反向收信动画（状态三或状态二 → 信纸缩回入袋 → 封盖闭合 → 火漆封口 → 恢复首页状态一）
  const handleCloseAll = useCallback(() => {
    if (animLockRef.current || !portalVisible) return;
    const backdrop = backdropRef.current;
    const envAnchor = envAnchorRef.current;
    const seal = sealRef.current;
    const flap = flapRef.current;
    const letter = letterRef.current;
    if (!backdrop || !envAnchor || !seal || !flap || !letter || !anchorBox) return;

    animLockRef.current = true;
    const k = reducedMotion ? 0.05 : 1;
    const pose = previewPoseRef.current;

    const runTuckAndSeal = () => {
      const flapProxy = { deg: 175 };
      const tl = gsap.timeline({
        onComplete: () => {
          flap.dataset.alreadyOpen = "";
          setPortalVisible(false);
          setStage("closed");
          setFlapOpened(false);
          setActiveNoticeId(null);
          animLockRef.current = false;
        }
      });

      // 1. 信纸平滑滑回信封前袋内部
      tl.to(letter, { yPercent: 98, opacity: 1, duration: 0.28 * k, ease: "power2.in" }, 0);

      // 2. 顶部封盖沿折痕向下闭合，过 90 度时切回前景层级
      tl.to(
        flapProxy,
        {
          deg: 0,
          duration: 0.3 * k,
          ease: "power2.inOut",
          onUpdate: () => {
            gsap.set(flap, { rotateX: flapProxy.deg });
            setFlapOpened(flapProxy.deg >= 90);
          }
        },
        0.18 * k
      );

      // 3. 火漆印章重新封口，同时信封平滑归位到桌面原坐标
      tl.to(seal, { opacity: 1, scale: 1, y: 0, duration: 0.18 * k, ease: "power2.out" }, 0.38 * k);
      tl.to(
        envAnchor,
        { x: 0, y: 0, scale: 1, rotation: slotRotate, duration: 0.32 * k, ease: "power2.inOut" },
        0.22 * k
      );
      tl.to(backdrop, { opacity: 0, duration: 0.28 * k, ease: "power1.in" }, 0.24 * k);
    };

    if (stageRef.current === "reading" && readingSheetRef.current) {
      const sheet = readingSheetRef.current;
      const sheetRect = sheet.getBoundingClientRect();
      const targetCx = anchorBox.left + anchorBox.width / 2 + pose.dx;
      const targetCy = anchorBox.top + anchorBox.height / 2 + pose.dy - anchorBox.height * pose.scale * 0.38;
      const sheetCx = sheetRect.left + sheetRect.width / 2;
      const sheetCy = sheetRect.top + sheetRect.height / 2;
      const targetScale = clamp((anchorBox.width * pose.scale * 0.86) / Math.max(240, sheetRect.width), 0.34, 0.78);

      gsap.set(letter, { yPercent: 8, opacity: 1 });
      const tlShrink = gsap.timeline({
        onComplete: () => {
          setStage("preview");
          runTuckAndSeal();
        }
      });
      tlShrink.to(
        sheet,
        {
          x: targetCx - sheetCx,
          y: targetCy - sheetCy,
          scale: targetScale,
          opacity: 0,
          duration: 0.25 * k,
          ease: "power2.in"
        },
        0
      );
      tlShrink.to(envAnchor, { opacity: 1, scale: pose.scale, duration: 0.18 * k }, 0.06 * k);
    } else {
      runTuckAndSeal();
    }
  }, [anchorBox, portalVisible, reducedMotion, slotRotate]);

  // ESC 键收信支持
  useEffect(() => {
    if (!portalVisible) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleCloseAll();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [portalVisible, handleCloseAll]);

  const activeIndex = useMemo(() => {
    if (!activeNoticeId) return 0;
    const idx = orderedNotices.findIndex(n => n.id === activeNoticeId);
    return idx >= 0 ? idx : 0;
  }, [orderedNotices, activeNoticeId]);

  const activeNotice = orderedNotices[activeIndex] ?? null;

  // 将长公告正文按自然段落/小节分页，彻底消除信纸内部竖向滚动条
  const bodyPages = useMemo(() => {
    if (!activeNotice) return [""];
    const blocks = activeNotice.body.split(/\n{2,}/);
    const pages: string[] = [];
    let current = "";
    for (const block of blocks) {
      const candidate = current ? `${current}\n\n${block}` : block;
      if (current && candidate.length > 220) {
        pages.push(current);
        current = block;
      } else {
        current = candidate;
      }
    }
    if (current) pages.push(current);
    return pages.length ? pages : [""];
  }, [activeNotice]);

  const currentBodyChunk = bodyPages[Math.min(bodyPage, bodyPages.length - 1)] ?? "";

  const extraImages = useMemo(() => {
    if (!activeNotice) return [];
    return activeNotice.images.filter(img => !activeNotice.body.includes(img));
  }, [activeNotice]);

  return (
    <>
      {/* 状态一：首页左上角闭合浅灰蓝浮雕火漆信封（1:1 高清实拍图，编辑态选框紧贴边缘） */}
      <button
        ref={deskTriggerRef}
        type="button"
        className="ne-desk-trigger"
        data-edit-mode={editMode}
        data-hidden-by-portal={portalVisible}
        tabIndex={editMode ? -1 : 0}
        onClick={handleOpenEnvelope}
        aria-haspopup="dialog"
        aria-expanded={portalVisible}
        aria-label={`拆开网站公告信封（共 ${orderedNotices.length} 条公告）`}
      >
        <div className="ne-envelope-body">
          <div className="ne-envelope-shadow" aria-hidden="true" />
          <div className="ne-envelope-hover-shadow" aria-hidden="true" />
          <img
            className="ne-photo-layer"
            src={mediaPath("notice-envelope-base.png")}
            alt="网站公告信封"
            draggable={false}
          />
        </div>
      </button>

      {/* 状态二（拆信半抽出公告列表）与 状态三（中央完整复古信纸阅读） */}
      {mounted &&
        portalVisible &&
        anchorBox &&
        createPortal(
          <div className="ne-portal-root" role="dialog" aria-modal="true" aria-label="网站信笺公告">
            <div
              ref={backdropRef}
              className="ne-portal-backdrop"
              onClick={handleCloseAll}
            />

            {/* 实体拆信舞台 */}
            <div
              ref={envAnchorRef}
              className="ne-portal-envelope-anchor"
              style={{
                left: `${anchorBox.left}px`,
                top: `${anchorBox.top}px`,
                width: `${anchorBox.width}px`,
                height: `${anchorBox.height}px`,
                pointerEvents: stage === "preview" ? "auto" : "none"
              }}
            >
              <div className="ne-envelope-body">
                <div className="ne-envelope-shadow" aria-hidden="true" />
                <div className="ne-back-liner" aria-hidden="true" />

                {/* 从信封内部向上抽出的实拍奶白金边信纸（底部位于前袋内部被遮挡） */}
                <div className="ne-pocket-slot" data-interactive={stage === "preview"}>
                  <div
                    ref={letterRef}
                    className="ne-preview-letter"
                    style={{ backgroundImage: `url(${mediaPath("notice-stationery-card.png")})` }}
                  >
                    <div className="ne-preview-gold-frame">
                      <header className="ne-preview-header">
                        <h2 className="ne-preview-main-title">网站公告</h2>
                      </header>

                      {orderedNotices.length === 0 ? (
                        <p className="ne-preview-empty">暂无已发布公告</p>
                      ) : (
                        <ol className="ne-preview-list" aria-label="公告目录">
                          {orderedNotices.map((item, idx) => (
                            <li key={item.id}>
                              <button
                                type="button"
                                className="ne-preview-item-btn"
                                onClick={() => handleSelectNotice(item.id)}
                              >
                                <span className="ne-preview-item-left">
                                  <span className="ne-preview-num">
                                    {String(idx + 1).padStart(2, "0")}
                                  </span>
                                  <span className="ne-preview-item-title">{item.title}</span>
                                </span>
                                {item.pinned && <span className="ne-preview-pin">置顶</span>}
                              </button>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  </div>
                </div>

                {/* 前袋遮挡信纸下半部（无火漆底图裁剪） */}
                <div className="ne-front-pocket">
                  <img
                    className="ne-photo-layer ne-front-pocket-photo"
                    src={mediaPath("notice-envelope-unsealed.png")}
                    alt=""
                    draggable={false}
                  />
                </div>

                {/* 顶部翻盖（无火漆底图裁剪，沿顶部折痕 3D 翻开） */}
                <div ref={flapRef} className="ne-top-flap" data-opened={flapOpened}>
                  <img
                    className="ne-photo-layer ne-top-flap-photo"
                    src={mediaPath("notice-envelope-unsealed.png")}
                    alt=""
                    draggable={false}
                  />
                </div>

                {/* 独立粉色火漆印章图层（拆信时先脱离淡出，打开后绝不残留） */}
                <div ref={sealRef} className="ne-wax-seal">
                  <img
                    className="ne-photo-layer"
                    src={mediaPath("notice-wax-seal.png")}
                    alt=""
                    draggable={false}
                  />
                </div>
              </div>
            </div>

            {/* 状态三：完整象牙白复古金边信纸阅读界面 */}
            {stage === "reading" && activeNotice && (
              <div
                className="ne-reading-stage"
                onMouseDown={e => {
                  if (e.target === e.currentTarget) handleCloseAll();
                }}
              >
                <article
                  ref={readingSheetRef}
                  className="ne-reading-sheet"
                  style={{ backgroundImage: `url(${mediaPath("notice-stationery-card.png")})` }}
                  aria-label={activeNotice.title}
                >
                  <div className="ne-stationery-frame">

                    <div className="ne-stationery-topbar">
                      <button
                        type="button"
                        className="ne-stationery-btn"
                        onClick={handleBackToList}
                      >
                        <ArrowLeft size={14} strokeWidth={1.7} />
                        <span>返回公告列表</span>
                      </button>

                      <button
                        type="button"
                        className="ne-stationery-btn"
                        onClick={handleCloseAll}
                        aria-label="收回信纸并合上信封"
                      >
                        <X size={14} strokeWidth={1.8} />
                        <span>收回信封</span>
                      </button>
                    </div>

                    <div className="ne-stationery-scroll">
                      <header className="ne-stationery-masthead" style={{ paddingTop: "172px" }}>
                        <h2 className="ne-masthead-title">{activeNotice.title}</h2>
                        <div className="ne-masthead-meta">
                          {activeNotice.pinned && <span className="ne-pinned-tag">置顶公告</span>}
                          <time className="ne-date-cartouche" dateTime={activeNotice.date}>
                            {activeNotice.date}
                          </time>
                        </div>
                      </header>

                      <div className="ne-stationery-prose">
                        <Markdown
                          components={{
                            img: ({ src, alt }) => (
                              <img
                                src={resolveNoticeImgSrc(src)}
                                alt={alt || "公告图片"}
                                loading="lazy"
                              />
                            ),
                            a: ({ href, children }) => (
                              <a href={href} target="_blank" rel="noreferrer">
                                {children}
                              </a>
                            )
                          }}
                        >
                          {currentBodyChunk}
                        </Markdown>

                        {extraImages.length > 0 && (
                          <div className="ne-extra-gallery">
                            {extraImages.map(img => (
                              <img
                                key={img}
                                src={mediaPath(img)}
                                alt={`${activeNotice.title} 配图`}
                                loading="lazy"
                              />
                            ))}
                          </div>
                        )}

                        {activeNotice.linkUrl && (
                          <div className="ne-link-cta-wrap">
                            <a
                              className="ne-link-cta"
                              href={activeNotice.linkUrl}
                              target={activeNotice.linkUrl.startsWith("mailto:") ? undefined : "_blank"}
                              rel={activeNotice.linkUrl.startsWith("mailto:") ? undefined : "noreferrer"}
                            >
                              <span>{activeNotice.linkLabel || "查看相关链接"}</span>
                              <ArrowUpRight size={14} strokeWidth={1.7} />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>

                    <footer className="ne-stationery-footer">
                      <button
                        type="button"
                        className="ne-stationery-btn"
                        disabled={bodyPage <= 0 && activeIndex <= 0}
                        onClick={() => {
                          if (bodyPage > 0) {
                            setBodyPage(p => p - 1);
                          } else {
                            const prev = orderedNotices[activeIndex - 1];
                            if (prev) {
                              setActiveNoticeId(prev.id);
                              setBodyPage(0);
                            }
                          }
                        }}
                      >
                        <ChevronLeft size={14} strokeWidth={1.7} />
                        <span>{bodyPage > 0 ? "上一页" : "上一封"}</span>
                      </button>

                      <span className="ne-footer-ornament">
                        {bodyPages.length > 1
                          ? `第 ${bodyPage + 1}/${bodyPages.length} 页 · ${String(activeIndex + 1).padStart(2, "0")}/${String(orderedNotices.length).padStart(2, "0")}`
                          : `${String(activeIndex + 1).padStart(2, "0")} / ${String(orderedNotices.length).padStart(2, "0")}`}
                      </span>

                      <button
                        type="button"
                        className="ne-stationery-btn"
                        disabled={bodyPage >= bodyPages.length - 1 && activeIndex >= orderedNotices.length - 1}
                        onClick={() => {
                          if (bodyPage < bodyPages.length - 1) {
                            setBodyPage(p => p + 1);
                          } else {
                            const next = orderedNotices[activeIndex + 1];
                            if (next) {
                              setActiveNoticeId(next.id);
                              setBodyPage(0);
                            }
                          }
                        }}
                      >
                        <span>{bodyPage < bodyPages.length - 1 ? "下一页" : "下一封"}</span>
                        <ChevronRight size={14} strokeWidth={1.7} />
                      </button>
                    </footer>
                  </div>
                </article>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
