import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent
} from "react";
import { createPortal } from "react-dom";
import { Rnd } from "react-rnd";
import {
  ChevronUp,
  ChevronDown,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Download,
  ImagePlus,
  LayoutTemplate,
  Plus,
  Sun,
  Trash2,
  Upload,
  Wind,
  X,
  type LucideIcon
} from "lucide-react";
import "../styles/leather-journal.css";

export type PaperStyle = "plain" | "lined" | "dots" | "grid" | "kraft";
export type WeatherKind = "rain" | "sun" | "cloud-sun" | "cloud" | "storm" | "snow" | "wind";
export type FontSizeKey = "sm" | "md" | "lg";

export interface JournalSticker {
  id: string;
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface JournalPageData {
  id: string;
  date: string;
  weather: WeatherKind;
  text: string;
  paperStyle: PaperStyle;
  heroWeather: boolean;
  stickers: JournalSticker[];
}

export interface JournalStoreData {
  version: 1;
  fontSize: FontSizeKey;
  pages: JournalPageData[];
}

export interface InitialDiarySeed {
  title: string;
  body: string;
  updatedAt: string;
}

interface LeatherJournalProps {
  initialDiary: InitialDiarySeed;
  editMode: boolean;
  externalOpenTick?: number;
}

const STORAGE_KEY = "miyoshi.leatherJournal.v1";

const PAPER_OPTIONS: Array<{ value: PaperStyle; label: string }> = [
  { value: "plain", label: "纯色暖米白" },
  { value: "lined", label: "浅灰横线" },
  { value: "dots", label: "点阵纸" },
  { value: "grid", label: "方格纸" },
  { value: "kraft", label: "复古牛皮纸" }
];

const WEATHER_OPTIONS: Array<{ value: WeatherKind; label: string; Icon: LucideIcon }> = [
  { value: "rain", label: "大雨", Icon: CloudRain },
  { value: "sun", label: "晴朗", Icon: Sun },
  { value: "cloud-sun", label: "多云", Icon: CloudSun },
  { value: "cloud", label: "阴天", Icon: Cloud },
  { value: "storm", label: "雷雨", Icon: CloudLightning },
  { value: "snow", label: "落雪", Icon: CloudSnow },
  { value: "wind", label: "微风", Icon: Wind }
];

const FONT_SIZE_MAP: Record<FontSizeKey, { label: string; px: number }> = {
  sm: { label: "小", px: 14 },
  md: { label: "中", px: 18 },
  lg: { label: "大", px: 22 }
};

function formatNowStamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function buildInitialStore(seed: InitialDiarySeed): JournalStoreData {
  const stamp = seed.updatedAt || formatNowStamp();
  return {
    version: 1,
    fontSize: "md",
    pages: [
      {
        id: "page-seed-1",
        date: stamp,
        weather: "rain",
        text: "日记本",
        paperStyle: "plain",
        heroWeather: true,
        stickers: []
      },
      {
        id: "page-seed-2",
        date: stamp,
        weather: "rain",
        text: seed.body || "今天下大雨，\n喷不了消光，\n睡一天觉",
        paperStyle: "lined",
        heroWeather: false,
        stickers: []
      }
    ]
  };
}

function isValidPaper(v: unknown): v is PaperStyle {
  return typeof v === "string" && PAPER_OPTIONS.some(opt => opt.value === v);
}

function isValidWeather(v: unknown): v is WeatherKind {
  return typeof v === "string" && WEATHER_OPTIONS.some(opt => opt.value === v);
}

function isValidFontSize(v: unknown): v is FontSizeKey {
  return v === "sm" || v === "md" || v === "lg";
}

function normalizeStore(raw: unknown, fallbackSeed: InitialDiarySeed): JournalStoreData {
  if (!raw || typeof raw !== "object") return buildInitialStore(fallbackSeed);
  const record = raw as Record<string, unknown>;
  const rawPages = Array.isArray(record.pages) ? record.pages : [];
  const pages: JournalPageData[] = rawPages
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item, index) => {
      const rawStickers = Array.isArray(item.stickers) ? item.stickers : [];
      const stickers: JournalSticker[] = rawStickers
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object" && typeof s.src === "string"))
        .map(s => ({
          id: typeof s.id === "string" ? s.id : makeId("stk"),
          src: String(s.src),
          x: Number.isFinite(Number(s.x)) ? Number(s.x) : 24,
          y: Number.isFinite(Number(s.y)) ? Number(s.y) : 24,
          width: Number.isFinite(Number(s.width)) ? Math.max(40, Number(s.width)) : 110,
          height: Number.isFinite(Number(s.height)) ? Math.max(40, Number(s.height)) : 110
        }));

      return {
        id: typeof item.id === "string" ? item.id : makeId(`page-${index}`),
        date: typeof item.date === "string" ? item.date : formatNowStamp(),
        weather: isValidWeather(item.weather) ? item.weather : "cloud-sun",
        text: typeof item.text === "string" ? item.text : "",
        paperStyle: isValidPaper(item.paperStyle) ? item.paperStyle : index % 2 === 0 ? "plain" : "lined",
        heroWeather: typeof item.heroWeather === "boolean" ? item.heroWeather : false,
        stickers
      };
    });

  if (pages.length === 0) return buildInitialStore(fallbackSeed);
  if (pages.length === 1) {
    pages.push({
      id: makeId("page"),
      date: pages[0]!.date,
      weather: pages[0]!.weather,
      text: "",
      paperStyle: "lined",
      heroWeather: false,
      stickers: []
    });
  }

  return {
    version: 1,
    fontSize: isValidFontSize(record.fontSize) ? record.fontSize : "md",
    pages
  };
}

/** 将粘贴或上传的图片压缩至合适尺寸，避免超出 localStorage 容量上限并保留透明通道 */
function compressImageFile(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("解析图片失败"));
      img.onload = () => {
        const maxSide = 380;
        const ratio = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round(img.width * ratio));
        const targetH = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("画布初始化失败"));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL("image/webp", 0.86);
        const displayScale = Math.min(1, 132 / Math.max(targetW, targetH));
        resolve({
          dataUrl,
          width: Math.max(56, Math.round(targetW * displayScale)),
          height: Math.max(56, Math.round(targetH * displayScale))
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/** 手绘铅笔排线风 SVG 天气插画（严格不使用 Emoji，纯开源矢量绘制还原参考图左页质感） */
function WeatherSketchSvg({ kind }: { kind: WeatherKind }) {
  const hatchId = useId();
  return (
    <svg width="118" height="96" viewBox="0 0 120 98" fill="none" aria-hidden="true">
      <defs>
        <pattern id={hatchId} width="5" height="5" patternTransform="rotate(28)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="5" stroke="#6E8294" strokeWidth="1.4" strokeOpacity="0.46" />
        </pattern>
      </defs>

      {kind === "sun" && (
        <g stroke="#C67D30" strokeLinecap="round">
          <circle cx="60" cy="46" r="19" fill="#F4D388" fillOpacity="0.55" strokeWidth="2.4" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1={60 + Math.cos(rad) * 26}
                y1={46 + Math.sin(rad) * 26}
                x2={60 + Math.cos(rad) * 34}
                y2={46 + Math.sin(rad) * 34}
                strokeWidth="2.3"
              />
            );
          })}
        </g>
      )}

      {kind === "cloud-sun" && (
        <g>
          <circle cx="43" cy="34" r="14" fill="#F4D388" fillOpacity="0.6" stroke="#C67D30" strokeWidth="2.1" />
          <path
            d="M35 62H85C93 62 98 56.5 98 49.5C98 43 93 38 86.2 37.6C84.2 28.2 75.8 22 66 22C56.6 22 48.8 27.8 46.2 36.2C38.6 36.6 33 42.3 33 49.5C33 56.8 35 62 35 62Z"
            fill={`url(#${hatchId})`}
            stroke="#4F6577"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </g>
      )}

      {(kind === "rain" || kind === "cloud" || kind === "storm" || kind === "snow") && (
        <g>
          <path
            d="M31 58H88C96.2 58 102 52.3 102 44.8C102 37.9 96.8 32.5 89.5 32C87.4 21.8 78.3 15 67.6 15C57.5 15 49.2 21.2 46.3 30.2C43.8 29.2 40.9 29 38.2 29.8C32.4 31.4 28.4 36.4 28.4 42.2C23.5 44.1 21 48.6 22.2 53.2C23.2 56.4 26.8 58 31 58Z"
            fill="#CBD5DF"
            fillOpacity="0.52"
          />
          <path
            d="M31 58H88C96.2 58 102 52.3 102 44.8C102 37.9 96.8 32.5 89.5 32C87.4 21.8 78.3 15 67.6 15C57.5 15 49.2 21.2 46.3 30.2C43.8 29.2 40.9 29 38.2 29.8C32.4 31.4 28.4 36.4 28.4 42.2C23.5 44.1 21 48.6 22.2 53.2C23.2 56.4 26.8 58 31 58Z"
            fill={`url(#${hatchId})`}
            stroke="#495F72"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </g>
      )}

      {kind === "rain" && (
        <g fill="#9CC0D9" fillOpacity="0.65" stroke="#4A6B82" strokeWidth="1.9" strokeLinejoin="round">
          {[
            [42, 66],
            [56, 65],
            [70, 66],
            [83, 65],
            [48, 79],
            [63, 78],
            [77, 79]
          ].map(([cx, cy], idx) => (
            <path
              key={idx}
              d={`M${cx} ${cy} C${cx! - 3.5} ${cy! + 4.5}, ${cx! - 4} ${cy! + 8.5}, ${cx! - 1.2} ${cy! + 9.8} C${cx! + 1.6} ${cy! + 11}, ${cx! + 3.8} ${cy! + 7.5}, ${cx} ${cy} Z`}
            />
          ))}
        </g>
      )}

      {kind === "storm" && (
        <path
          d="M62 61L53 75H62L57 89L72 72H62L67 61H62Z"
          fill="#E8BD6B"
          stroke="#8C6223"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
      )}

      {kind === "snow" && (
        <g fill="#8AA6BC">
          <circle cx="45" cy="70" r="2.6" />
          <circle cx="60" cy="73" r="2.6" />
          <circle cx="75" cy="69" r="2.6" />
          <circle cx="52" cy="83" r="2.4" />
          <circle cx="68" cy="84" r="2.4" />
        </g>
      )}

      {kind === "wind" && (
        <g stroke="#566B7A" strokeWidth="2.3" strokeLinecap="round">
          <path d="M24 38H78C84 38 87 34 87 30C87 26 83.5 23 79.5 23C76 23 73.5 25.2 73 28" />
          <path d="M20 50H92C98 50 101 54 101 58.5C101 63 97.5 66 93 66C89.5 66 87 63.5 86.5 60.5" />
          <path d="M28 62H68" />
        </g>
      )}
    </svg>
  );
}

interface JournalLiveContextValue {
  pages: JournalPageData[];
  activePageId: string;
  fontSizePx: number;
  selectedStickerId: string | null;
  onSelectPage: (pageId: string) => void;
  onSelectSticker: (stickerId: string | null) => void;
  onUpdatePage: (pageId: string, patch: Partial<JournalPageData>) => void;
  onUpdateSticker: (pageId: string, stickerId: string, patch: Partial<JournalSticker>) => void;
  onDeleteSticker: (pageId: string, stickerId: string) => void;
  editing: boolean;
}

const JournalLiveContext = createContext<JournalLiveContextValue | null>(null);

interface PageSheetProps {
  pageId: string;
  pageNumber: number;
}

const JournalPageSheet = forwardRef<HTMLDivElement, PageSheetProps>(function JournalPageSheet(
  { pageId, pageNumber },
  ref
) {
  const ctx = useContext(JournalLiveContext);
  const [weatherMenuOpen, setWeatherMenuOpen] = useState(false);
  if (!ctx) return <div ref={ref} className="lj-page" />;

  const page = ctx.pages.find(p => p.id === pageId) ?? ctx.pages[pageNumber - 1];
  if (!page) return <div ref={ref} className="lj-page" />;

  const {
    activePageId,
    fontSizePx,
    selectedStickerId,
    onSelectPage,
    onSelectSticker,
    onUpdatePage,
    onUpdateSticker,
    onDeleteSticker,
    editing
  } = ctx;
  const isActive = activePageId === page.id;
  const currentWeather = WEATHER_OPTIONS.find(w => w.value === page.weather) ?? WEATHER_OPTIONS[0]!;
  const WeatherIcon = currentWeather.Icon;

  return (
    <div
      ref={ref}
      className="lj-page"
      data-active-page={isActive}
      onMouseDown={() => {
        onSelectPage(page.id);
      }}
    >
      <div
        className="lj-page-inner"
        data-paper={page.paperStyle}
        onClick={e => {
          if (e.target === e.currentTarget) {
            onSelectSticker(null);
            setWeatherMenuOpen(false);
          }
        }}
      >
        {page.heroWeather ? (
          <div className="lj-hero-weather">
            <div style={{ position: "relative" }}>
              <button
                type="button"
                className="lj-hero-sketch-btn"
                disabled={!editing}
                title="切换天气"
                onClick={() => setWeatherMenuOpen(v => !v)}
              >
                <WeatherSketchSvg kind={page.weather} />
                <span className="lj-hero-label">
                  <WeatherIcon size={20} strokeWidth={1.8} />
                  <span>{currentWeather.label}</span>
                </span>
              </button>
              {editing && weatherMenuOpen && (
                <div className="lj-weather-menu" role="listbox" aria-label="选择天气">
                  {WEATHER_OPTIONS.map(opt => {
                    const Icon = opt.Icon;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        className="lj-weather-option"
                        data-selected={opt.value === page.weather}
                        onClick={() => {
                          onUpdatePage(page.id, { weather: opt.value });
                          setWeatherMenuOpen(false);
                        }}
                      >
                        <Icon size={14} strokeWidth={1.7} />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <input
              type="text"
              className="lj-hero-date-input"
              aria-label={`第 ${pageNumber} 页日期`}
              readOnly={!editing}
              value={page.date}
              onChange={e => onUpdatePage(page.id, { date: e.target.value })}
            />
          </div>
        ) : (
          <header className="lj-page-header">
            <input
              type="text"
              className="lj-date-input"
              aria-label={`第 ${pageNumber} 页日期`}
              readOnly={!editing}
              value={page.date}
              onChange={e => onUpdatePage(page.id, { date: e.target.value })}
            />
            <div style={{ position: "relative" }}>
              <button
                type="button"
                className="lj-weather-chip"
                disabled={!editing}
                title="切换天气"
                onClick={() => setWeatherMenuOpen(v => !v)}
              >
                <WeatherIcon size={13} strokeWidth={1.7} />
                <span>{currentWeather.label}</span>
              </button>
              {editing && weatherMenuOpen && (
                <div className="lj-weather-menu" role="listbox" aria-label="选择天气">
                  {WEATHER_OPTIONS.map(opt => {
                    const Icon = opt.Icon;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        className="lj-weather-option"
                        data-selected={opt.value === page.weather}
                        onClick={() => {
                          onUpdatePage(page.id, { weather: opt.value });
                          setWeatherMenuOpen(false);
                        }}
                      >
                        <Icon size={14} strokeWidth={1.7} />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </header>
        )}

        <div className="lj-editor-wrap">
          {!editing ? <div className="lj-read-text" data-hero={page.heroWeather} style={{ fontSize: `${fontSizePx}px` }}>{page.text}</div> : <textarea
            className="lj-textarea"
            data-hero={page.heroWeather}
            style={{ fontSize: `${fontSizePx}px` }}
            value={page.text}
            placeholder={page.heroWeather ? "写下封面寄语或今日心情..." : "在此写下今日手账（支持 Ctrl+V 直接粘贴图片贴纸）..."}
            onFocus={() => {
              onSelectPage(page.id);
              onSelectSticker(null);
              setWeatherMenuOpen(false);
            }}
            onChange={e => onUpdatePage(page.id, { text: e.target.value })}
          />}
        </div>

        {/* react-rnd 贴纸自由拖拽与边角缩放层 */}
        <div className="lj-sticker-stage">
          {page.stickers.map(sticker => {
            const selected = editing && selectedStickerId === sticker.id;
            return (
              <Rnd
                key={sticker.id}
                className="lj-rnd-sticker"
                data-selected={selected}
                bounds="parent"
                size={{ width: sticker.width, height: sticker.height }}
                position={{ x: sticker.x, y: sticker.y }}
                minWidth={44}
                minHeight={44}
                lockAspectRatio
                cancel=".lj-sticker-delete"
                disableDragging={!editing}
                enableResizing={editing ? {
                  top: false,
                  right: false,
                  bottom: false,
                  left: false,
                  topRight: false,
                  bottomRight: true,
                  bottomLeft: selected,
                  topLeft: selected
                } : false}
                onMouseDown={() => {
                  onSelectPage(page.id);
                  onSelectSticker(sticker.id);
                }}
                onDragStart={() => {
                  onSelectPage(page.id);
                  onSelectSticker(sticker.id);
                }}
                onDragStop={(_e, data) => {
                  onUpdateSticker(page.id, sticker.id, {
                    x: Math.round(data.x),
                    y: Math.round(data.y)
                  });
                }}
                onResizeStop={(_e, _dir, elementRef, _delta, position) => {
                  onUpdateSticker(page.id, sticker.id, {
                    width: Math.round(elementRef.offsetWidth),
                    height: Math.round(elementRef.offsetHeight),
                    x: Math.round(position.x),
                    y: Math.round(position.y)
                  });
                }}
              >
                <div
                  className="lj-sticker-inner"
                  onClick={e => {
                    e.stopPropagation();
                    onSelectPage(page.id);
                    onSelectSticker(sticker.id);
                  }}
                >
                  <img src={sticker.src} alt="手账贴纸" draggable={false} />
                  {selected && (
                    <>
                      <button
                        type="button"
                        className="lj-sticker-delete"
                        aria-label="删除此贴纸"
                        title="删除贴纸"
                        onMouseDown={e => {
                          e.stopPropagation();
                        }}
                        onClick={e => {
                          e.stopPropagation();
                          onDeleteSticker(page.id, sticker.id);
                        }}
                      >
                        <X size={13} strokeWidth={2} />
                      </button>
                      <span className="lj-rnd-corner-dot" aria-hidden="true" />
                    </>
                  )}
                </div>
              </Rnd>
            );
          })}
        </div>

        <footer className="lj-page-footer"><span>第 {pageNumber} 页</span></footer>
      </div>
    </div>
  );
});

function SpiralBinding() {
  return <div className="lj-spiral" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <span key={i} />)}</div>;
}

export default function LeatherJournal({
  initialDiary,
  editMode,
  externalOpenTick = 0
}: LeatherJournalProps) {
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [store, setStore] = useState<JournalStoreData>(() => buildInitialStore(initialDiary));
  const [hydrated, setHydrated] = useState(false);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [activePageId, setActivePageId] = useState<string>("page-seed-1");
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState("");
  const [editing, setEditing] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [turn, setTurn] = useState<{ from: number; to: number; direction: number; startAngle: number } | null>(null);
  const [dragY, setDragY] = useState(0);
  const turnLock = useRef(false);
  const turnTimer = useRef<number | undefined>(undefined);
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null);
  const wheelState = useRef({ delta: 0, time: 0 });
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const stickerInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const activePageIdRef = useRef(activePageId);
  activePageIdRef.current = activePageId;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg(prev => (prev === msg ? "" : prev));
    }, 2400);
  }, []);

  // 客户端挂载与 localStorage 读取
  useEffect(() => {
    setMounted(true);
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMedia = () => {
      setReducedMotion(mqMotion.matches);
    };
    syncMedia();
    mqMotion.addEventListener("change", syncMedia);

    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = normalizeStore(JSON.parse(saved), initialDiary);
        setStore(parsed);
        setActivePageId(parsed.pages[0]!.id);
      }
    } catch {
      /* 忽略损坏缓存，回退至初始种子数据 */
    }
    setHydrated(true);

    return () => {
      mqMotion.removeEventListener("change", syncMedia);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 编辑工具栏「写日记」快捷触发打开
  useEffect(() => {
    if (externalOpenTick > 0) {
      setIsOpen(true);
      setEditing(true);
    }
  }, [externalOpenTick]);

  // 自动持久化到 localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      showToast("存储空间不足，请导出 JSON 备份或清理大图贴纸");
    }
  }, [store, hydrated, showToast]);

  const activePage = useMemo(
    () => store.pages.find(p => p.id === activePageId) ?? store.pages[currentPageIndex] ?? store.pages[0]!,
    [store.pages, activePageId, currentPageIndex]
  );

  // 最新日期用于封面展示
  const latestCoverDate = useMemo(() => {
    const last = store.pages[store.pages.length - 1] ?? store.pages[0];
    const raw = last?.date.trim() || initialDiary.updatedAt;
    return raw.split(/\s+/)[0] || raw;
  }, [store.pages, initialDiary.updatedAt]);

  const addStickerToActivePage = useCallback(
    async (file: File) => {
      try {
        const { dataUrl, width, height } = await compressImageFile(file);
        const targetId = activePageIdRef.current;
        const newSticker: JournalSticker = {
          id: makeId("stk"),
          src: dataUrl,
          x: 48,
          y: 56,
          width,
          height
        };
        setStore(prev => ({
          ...prev,
          pages: prev.pages.map(p =>
            p.id === targetId ? { ...p, stickers: [...p.stickers, newSticker] } : p
          )
        }));
        setSelectedStickerId(newSticker.id);
        showToast("贴纸已贴入当前页，可自由拖拽与缩放");
      } catch {
        showToast("图片贴纸解析失败");
      }
    },
    [showToast]
  );

  const finishTurn = useCallback(() => {
    if (!turn) return;
    window.clearTimeout(turnTimer.current);
    setCurrentPageIndex(turn.to);
    setActivePageId(store.pages[turn.to]!.id);
    setSelectedStickerId(null);
    setTurn(null);
    setDragY(0);
    turnLock.current = false;
  }, [turn, store.pages]);

  const turnPage = useCallback((direction: number) => {
    if (turnLock.current) return;
    const to = currentPageIndex + direction;
    if (to < 0 || to >= store.pages.length) { setDragY(0); return; }
    setSelectedStickerId(null);
    if (reducedMotion) {
      setCurrentPageIndex(to);
      setActivePageId(store.pages[to]!.id);
      setDragY(0);
      return;
    }
    turnLock.current = true;
    setTurn({ from: currentPageIndex, to, direction, startAngle: Math.abs(dragY) / 7 });
  }, [currentPageIndex, store.pages, reducedMotion, dragY]);

  useEffect(() => {
    if (!turn) return;
    turnTimer.current = window.setTimeout(finishTurn, 600);
    return () => window.clearTimeout(turnTimer.current);
  }, [turn, finishTurn]);

  useEffect(() => {
    if (!isOpen) {
      window.clearTimeout(turnTimer.current);
      setTurn(null);
      setDragY(0);
      gesture.current = null;
      turnLock.current = false;
      return;
    }
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [isOpen]);

  // 打开弹窗期间监听键盘 ESC 与 Ctrl+V / Cmd+V 粘贴图片
  useEffect(() => {
    if (!isOpen) return undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        return;
      }
      if (event.key === "Tab") {
        const elements = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), select, input:not([hidden]), textarea, [tabindex="0"]') ?? []).filter(el => el.getClientRects().length && !el.closest('[inert], fieldset:disabled'));
        const first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
      const target = event.target as HTMLElement;
      if (!(editing && target.closest('input, textarea, select, [contenteditable="true"]')) && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        turnPage(event.key === "ArrowDown" ? 1 : -1);
      }
      if (editing && (event.key === "Delete" || event.key === "Backspace") && selectedStickerId) {
        const tag = (document.activeElement?.tagName || "").toLowerCase();
        if (tag !== "textarea" && tag !== "input" && tag !== "select") {
          event.preventDefault();
          setStore(prev => ({
            ...prev,
            pages: prev.pages.map(p => ({
              ...p,
              stickers: p.stickers.filter(s => s.id !== selectedStickerId)
            }))
          }));
          setSelectedStickerId(null);
          showToast("已删除选中贴纸");
        }
      }
    };

    const onPaste = (event: ClipboardEvent) => {
      if (!editing) return;
      const items = event.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            void addStickerToActivePage(file);
            return;
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("paste", onPaste);
    };
  }, [isOpen, editing, turnPage, addStickerToActivePage, selectedStickerId, showToast]);

  const updatePage = useCallback((pageId: string, patch: Partial<JournalPageData>) => {
    setStore(prev => ({
      ...prev,
      pages: prev.pages.map(p => (p.id === pageId ? { ...p, ...patch } : p))
    }));
  }, []);

  const updateSticker = useCallback(
    (pageId: string, stickerId: string, patch: Partial<JournalSticker>) => {
      setStore(prev => ({
        ...prev,
        pages: prev.pages.map(p =>
          p.id === pageId
            ? {
                ...p,
                stickers: p.stickers.map(s => (s.id === stickerId ? { ...s, ...patch } : s))
              }
            : p
        )
      }));
    },
    []
  );

  const deleteSticker = useCallback((pageId: string, stickerId: string) => {
    setStore(prev => ({
      ...prev,
      pages: prev.pages.map(p =>
        p.id === pageId ? { ...p, stickers: p.stickers.filter(s => s.id !== stickerId) } : p
      )
    }));
    setSelectedStickerId(prev => (prev === stickerId ? null : prev));
  }, []);

  function flipPrev() {
    turnPage(-1);
  }

  function flipNext() {
    turnPage(1);
  }

  function handleAddPage() {
    const newPage: JournalPageData = {
      id: makeId("page"),
      date: formatNowStamp(),
      weather: "cloud-sun",
      text: "",
      paperStyle: "lined",
      heroWeather: false,
      stickers: []
    };
    const nextPages = [...store.pages, newPage];
    if (turnLock.current) return;
    const targetIdx = nextPages.length - 1;
    setStore(prev => ({ ...prev, pages: nextPages }));
    setCurrentPageIndex(targetIdx);
    setActivePageId(newPage.id);
    setSelectedStickerId(null);
    showToast(`已新建第 ${nextPages.length} 页`);
  }

  function handleDeleteCurrentPage() {
    if (turnLock.current) return;
    if (store.pages.length <= 2) {
      updatePage(activePage.id, { text: "", stickers: [] });
      setSelectedStickerId(null);
      showToast("已清空当前页内容");
      return;
    }
    const removeIdx = store.pages.findIndex(p => p.id === activePage.id);
    const nextPages = store.pages.filter(p => p.id !== activePage.id);
    const clampedIdx = Math.min(Math.max(0, removeIdx), nextPages.length - 1);
    const spreadStart = clampedIdx;
    setStore(prev => ({ ...prev, pages: nextPages }));
    setCurrentPageIndex(spreadStart);
    setActivePageId(nextPages[clampedIdx]!.id);
    setSelectedStickerId(null);
    showToast("已删除当前页");
  }

  function handleStickerFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void addStickerToActivePage(file);
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `miyoshi-journal-${latestCoverDate}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast("已导出手账 JSON 备份");
  }

  async function handleImportJson(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const restored = normalizeStore(JSON.parse(text), initialDiary);
      window.clearTimeout(turnTimer.current);
      setTurn(null);
      turnLock.current = false;
      setStore(restored);
      setCurrentPageIndex(0);
      setActivePageId(restored.pages[0]!.id);
      setSelectedStickerId(null);
      showToast(`已导入 ${restored.pages.length} 页手账记录`);
    } catch {
      showToast("JSON 文件格式无效，导入失败");
    }
  }

  const totalPages = store.pages.length;
  const canFlipPrev = !turn && currentPageIndex > 0;
  const canFlipNext = !turn && currentPageIndex < totalPages - 1;
  const activePageNumber = currentPageIndex + 1;
  const spreadLabel = `第 ${activePageNumber} / ${totalPages} 页`;
  const liveContext: JournalLiveContextValue = {
    pages: store.pages, activePageId: activePage.id,
    fontSizePx: FONT_SIZE_MAP[store.fontSize].px, selectedStickerId,
    onSelectPage: setActivePageId, onSelectSticker: setSelectedStickerId,
    onUpdatePage: updatePage, onUpdateSticker: updateSticker, onDeleteSticker: deleteSticker,
    editing: editing && !turn
  };

  return (
    <>
      {/* 桌面上的螺旋笔记本 */}
      <button
        type="button"
        className="lj-closed-trigger"
        disabled={editMode}
        onClick={() => {
          if (!editMode) setIsOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`打开日记本（最新更新 ${latestCoverDate}）`}
      >
        <div className="lj-closed-book">
          <SpiralBinding />
          <div className="lj-closed-badge">
            <div className="lj-closed-plate">
              <span className="lj-closed-title">日记本</span>
              <span className="lj-closed-sub">共 {totalPages} 页</span>
            </div>
            <time className="lj-closed-date" dateTime={latestCoverDate}>
              {latestCoverDate}
            </time>
          </div>

        </div>
      </button>

      {/* 放大后的单页笔记本 */}
      {mounted &&
        isOpen &&
        createPortal(
          <div
            className="lj-modal-backdrop"
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="日记本"
            onMouseDown={e => {
              if (e.target === e.currentTarget) {
                setIsOpen(false);
              }
            }}
          >
            <div className="lj-reader-bar">
              <span className="lj-page-indicator" aria-live="polite">{spreadLabel}</span>
              <button type="button" className="lj-tool-btn" disabled={!!turn} aria-pressed={editing} onClick={() => { setEditing(v => !v); setSelectedStickerId(null); setDragY(0); gesture.current = null; }}>{editing ? "完成编辑" : "编辑"}</button>
              <button ref={closeRef} type="button" className="lj-tool-btn" onClick={() => setIsOpen(false)} aria-label="合上日记本" title="合上日记本 (Esc)"><X size={18} /></button>
            </div>
            {/* 编辑工具栏 */}
            {editing && <fieldset className="lj-editor-tools" disabled={!!turn}>
            <div className="lj-toolbar" role="toolbar" aria-label="日记本工具栏">
              <div className="lj-toolbar-group">
                <button
                  type="button"
                  className="lj-tool-btn"
                  onClick={handleAddPage}
                  title="新建一页"
                >
                  <Plus size={14} strokeWidth={1.7} />
                  <span>新建页</span>
                </button>
                <button
                  type="button"
                  className="lj-tool-btn"
                  onClick={handleDeleteCurrentPage}
                  title={totalPages <= 2 ? "清空当前选中页" : `删除当前选中页（P.${activePageNumber}）`}
                >
                  <Trash2 size={14} strokeWidth={1.7} />
                  <span>{totalPages <= 2 ? "清空页" : "删除页"}</span>
                </button>
              </div>

              <div className="lj-toolbar-group">
                {/* 单页独立纸张背景选择 */}
                <label className="lj-page-indicator" htmlFor="lj-paper-select">
                  纸张
                </label>
                <select
                  id="lj-paper-select"
                  className="lj-tool-select"
                  aria-label="当前页纸张背景样式"
                  value={activePage.paperStyle}
                  onChange={e => updatePage(activePage.id, { paperStyle: e.target.value as PaperStyle })}
                >
                  {PAPER_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {/* 切换大天气手绘插画页眉 / 紧凑书写页眉 */}
                <button
                  type="button"
                  className="lj-tool-btn"
                  data-active={activePage.heroWeather}
                  title="切换当前页的手绘大天气插画布局"
                  onClick={() => updatePage(activePage.id, { heroWeather: !activePage.heroWeather })}
                >
                  <LayoutTemplate size={14} strokeWidth={1.7} />
                  <span>插画头</span>
                </button>

                <span className="lj-toolbar-divider" aria-hidden="true" />

                {/* 字号切换 */}
                {(["sm", "md", "lg"] as const).map(key => (
                  <button
                    key={key}
                    type="button"
                    className="lj-tool-btn"
                    data-active={store.fontSize === key}
                    onClick={() => setStore(prev => ({ ...prev, fontSize: key }))}
                    aria-label={`字号${FONT_SIZE_MAP[key].label}`}
                    title={`字号：${FONT_SIZE_MAP[key].label}`}
                  >
                    {FONT_SIZE_MAP[key].label}
                  </button>
                ))}

                <span className="lj-toolbar-divider" aria-hidden="true" />

                {/* 上传贴纸（同时支持 Ctrl+V 直接粘贴剪贴板图片） */}
                <button
                  type="button"
                  className="lj-tool-btn"
                  onClick={() => stickerInputRef.current?.click()}
                  title="上传贴纸图片（也可直接按 Ctrl+V 粘贴剪贴板图片）"
                >
                  <ImagePlus size={14} strokeWidth={1.7} />
                  <span>贴纸</span>
                </button>
                <input
                  ref={stickerInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hidden
                  onChange={handleStickerFileChange}
                />

                {/* 导出 / 导入 JSON 备份 */}
                <button
                  type="button"
                  className="lj-tool-btn"
                  onClick={handleExportJson}
                  title="导出手账 JSON 备份"
                >
                  <Download size={14} strokeWidth={1.7} />
                  <span>导出</span>
                </button>
                <button
                  type="button"
                  className="lj-tool-btn"
                  onClick={() => importInputRef.current?.click()}
                  title="导入手账 JSON 备份"
                >
                  <Upload size={14} strokeWidth={1.7} />
                  <span>导入</span>
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  hidden
                  onChange={e => void handleImportJson(e)}
                />

                {toastMsg && (
                  <span className="lj-status-toast" role="status">
                    {toastMsg}
                  </span>
                )}

              </div>
            </div>
            </fieldset>}

            {!editing && toastMsg && <span className="lj-reader-status" role="status">{toastMsg}</span>}
            <div className="lj-open-stage">
              <div className="lj-open-cover">
                <SpiralBinding />
                <div className="lj-paper-block"
                  data-editing={editing}
                  data-turning={!!turn}
                  onWheel={e => {
                    if (editing || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
                    const now = Date.now();
                    const wheel = wheelState.current;
                    const gap = now - wheel.time;
                    wheel.time = now;
                    if (turnLock.current || (wheel.delta === Infinity && gap < 180)) { wheel.delta = Infinity; return; }
                    if (gap > 180 || !Number.isFinite(wheel.delta)) wheel.delta = 0;
                    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
                    if (Math.sign(wheel.delta) !== Math.sign(delta)) wheel.delta = 0;
                    wheel.delta += delta;
                    if (Math.abs(wheel.delta) >= 40) { turnPage(wheel.delta > 0 ? 1 : -1); wheel.delta = Infinity; }
                  }}
                  onPointerDown={e => {
                    if (editing || turnLock.current || gesture.current || !e.isPrimary || e.button !== 0) return;
                    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={e => {
                    const start = gesture.current;
                    if (!start || start.id !== e.pointerId) return;
                    const dy = e.clientY - start.y;
                    if ((dy > 0 && currentPageIndex < totalPages - 1) || (dy < 0 && currentPageIndex > 0)) setDragY(Math.max(-180, Math.min(180, dy)));
                  }}
                  onPointerUp={e => {
                    const start = gesture.current;
                    if (!start || start.id !== e.pointerId) return;
                    gesture.current = null;
                    const dy = e.clientY - start.y;
                    if (Math.abs(dy) >= 45 && Math.abs(dy) > Math.abs(e.clientX - start.x)) turnPage(dy > 0 ? 1 : -1);
                    else setDragY(0);
                  }}
                  onPointerCancel={e => { if (gesture.current?.id === e.pointerId) { gesture.current = null; setDragY(0); } }}
                  onLostPointerCapture={e => { if (gesture.current?.id === e.pointerId) { gesture.current = null; setDragY(0); } }}
                >
                  <JournalLiveContext.Provider value={liveContext}>
                    <div className="lj-static-sheet" style={!turn && dragY ? { transform: `rotateX(${Math.abs(dragY) / 7}deg)` } : undefined}>
                      <JournalPageSheet key={store.pages[turn ? (turn.direction > 0 ? turn.to : turn.from) : currentPageIndex]!.id}
                        pageId={store.pages[turn ? (turn.direction > 0 ? turn.to : turn.from) : currentPageIndex]!.id}
                        pageNumber={(turn ? (turn.direction > 0 ? turn.to : turn.from) : currentPageIndex) + 1} />
                    </div>
                    {turn && <div className="lj-turning-sheet" style={{ "--lj-fold-start": `${turn.startAngle}deg` } as CSSProperties} data-direction={turn.direction > 0 ? "next" : "prev"} aria-hidden="true" inert onAnimationEnd={e => { if (e.target === e.currentTarget) finishTurn(); }}>
                      <JournalPageSheet pageId={store.pages[turn.direction > 0 ? turn.from : turn.to]!.id} pageNumber={(turn.direction > 0 ? turn.from : turn.to) + 1} />
                    </div>}
                    {!turn && dragY !== 0 && <div className="lj-drag-shadow" aria-hidden="true" style={{ opacity: Math.abs(dragY) / 400 }} />}
                  </JournalLiveContext.Provider>
                </div>
              </div>
              <nav className="lj-page-nav" aria-label="翻页">
                <button type="button" className="lj-tool-btn" disabled={!canFlipPrev} onClick={flipPrev} aria-label="上一页"><ChevronUp size={20} /><span>上一页</span></button>
                <button type="button" className="lj-tool-btn" disabled={!canFlipNext} onClick={flipNext} aria-label="下一页"><ChevronDown size={20} /><span>下一页</span></button>
              </nav>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
