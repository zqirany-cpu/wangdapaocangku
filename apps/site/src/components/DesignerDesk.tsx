import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Crosshair,
  Disc3,
  ExternalLink,
  EyeOff,
  Globe2,
  ImagePlus,
  Link2,
  Magnet,
  Mail,
  MapPin,
  Maximize2,
  Pause,
  PencilLine,
  Play,
  Plus,
  Redo2,
  RotateCw,
  Scaling,
  StickyNote,
  Sun,
  Trash2,
  Undo2,
  X,
  type LucideIcon
} from "lucide-react";
import {
  coverFirst,
  describeWeather,
  fetchWeather,
  type Album,
  type Article,
  type DeskConfig,
  type DeskItemConfig,
  type DeskStickerConfig,
  type ExperienceConfig,
  type LanyardConfig,
  type MusicAlbum,
  type NoticeItem,
  type Photo,
  type Profile,
  type Project,
  type ScheduleMonth,
  type SocialLink,
  type Track,
  type Weather,
  type WeatherReading
} from "@folio/shared";
import { useMusic } from "../lib/music-store";
import { mediaPath, sitePath } from "../lib/paths";
import { currentMonth, sixMonths, type MonthAvailability } from "../lib/planner";
import Lanyard from "./Lanyard.jsx";
import ScheduleCalendar from "./ScheduleCalendar";
import { summarySchedule } from "../lib/schedule-calendar";
import { scheduleMonthSchema } from "@folio/shared";
import { z } from "zod";
import SpiralJournalEntry from "./SpiralJournalEntry";
import NoticeEnvelope from "./NoticeEnvelope";
import PocketHomeCamera from "./pocket-camera/PocketHomeCamera";
import "../styles/desk.css";
import "../styles/albums.css";

interface Props {
  desk: DeskConfig;
  profile: Profile | null;
  socials: SocialLink[];
  weather: Weather | null;
  albums: Album[];
  photos: Photo[];
  articles: Article[];
  projects: Project[];
  schedule: ScheduleMonth[];
  tracks: Track[];
  musicAlbums: MusicAlbum[];
  experience: ExperienceConfig;
  lanyard: LanyardConfig;
  notices: NoticeItem[];
}

const weatherIcons = {
  sun: Sun,
  "cloud-sun": CloudSun,
  cloud: Cloud,
  rain: CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
  fog: CloudFog
};

const socialIcons: Partial<Record<SocialLink["platform"], LucideIcon>> = {
  mail: Mail,
  xiaohongshu: BookOpen,
  website: Globe2
};

const statusLabel = {
  free: "空闲",
  busy: "忙碌",
  unset: "未排",
  queued: "排单中"
} as const;

const itemLabels: Record<DeskItemConfig["id"], string> = {
  "business-card": "个人名片",
  "album-primary": "相册 1",
  "album-secondary": "相册 2",
  "album-tertiary": "相册 3",
  weather: "城市天气",
  vinyl: "黑胶唱片",
  "latest-article": "日记本",
  "projects-index": "公告信封",
  schedule: "半年档期",
  "pocket-camera": "Pocket 3 相机"
};

const weatherCacheLifetime = 15 * 60 * 1000;

type DragSession = {
  targetId: string;
  mode: "move" | "resize" | "rotate";
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  origWidth: number;
  origRotate: number;
  centerX: number;
  centerY: number;
  startAngle: number;
  canvasWidth: number;
  canvasHeight: number;
  moved: boolean;
  draggedWidth: number;
  draggedHeight: number;
  xTargets: number[];
  yTargets: number[];
};

type SnapLine = {
  orientation: "vertical" | "horizontal";
  pos: number;
};

function DeskWeatherCard({ config }: { config: Weather }) {
  const [reading, setReading] = useState<WeatherReading | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setReading(null);
    setFailed(false);
    if (config.latitude === undefined || config.longitude === undefined) return;
    const key = `folio.weather.${config.latitude}.${config.longitude}`;
    let active = true;
    let controller: AbortController | undefined;
    let cached: WeatherReading | null = null;
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          Number.isFinite(parsed.temperature) &&
          Number.isFinite(parsed.code) &&
          Number.isFinite(parsed.fetchedAt)
        ) {
          cached = parsed;
        }
      }
    } catch {
      /* Storage is optional. */
    }
    if (cached) setReading(cached);

    async function refresh() {
      controller?.abort();
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 8000);
      try {
        const live = await fetchWeather(config.latitude!, config.longitude!, controller.signal);
        if (!active) return;
        setReading(live);
        setFailed(false);
        try {
          localStorage.setItem(key, JSON.stringify(live));
        } catch {
          /* Cache unavailable. */
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        clearTimeout(timeout);
      }
    }

    if (!cached || Date.now() - cached.fetchedAt >= weatherCacheLifetime) void refresh();
    return () => {
      active = false;
      controller?.abort();
    };
  }, [config.latitude, config.longitude]);

  const description = reading ? describeWeather(reading.code) : null;
  const WeatherIcon = description ? weatherIcons[description.kind] : Cloud;
  const fallbackText =
    config.condition && config.temperatureC !== undefined
      ? `${config.condition} · ${Math.round(config.temperatureC)}°C`
      : failed
        ? "天气暂不可用"
        : "更新中";

  return (
    <div
      className="desk-card desk-weather-card"
      aria-label="城市与实时天气"
      title="天气数据来源：Open-Meteo"
    >
      <div className="desk-weather-city">
        <MapPin size={14} strokeWidth={1.5} aria-hidden="true" />
        <span>{config.city}</span>
      </div>
      <div className="desk-weather-reading">
        <WeatherIcon size={15} strokeWidth={1.5} aria-hidden="true" />
        <span>
          {reading && description
            ? `${description.label} · ${Math.round(reading.temperature)}°C`
            : fallbackText}
        </span>
      </div>
    </div>
  );
}

// 旧桌面只为封面留了位置。按展开尺寸初始化一次，之后沿用编辑器的自由坐标。
function layoutOpenJournal(desk: DeskConfig): DeskConfig {
  const journal = desk.items.find(item => item.id === "latest-article");
  if (!journal?.enabled || journal.width !== 129 || desk.canvasHeight !== 540) return desk;
  const canvasHeight = 860;
  const keepTop = (item: { y: number }) => item.y * desk.canvasHeight / canvasHeight;
  return {
    ...desk,
    canvasHeight,
    items: desk.items.map(item => {
      switch (item.id) {
        case "latest-article": return { ...item, x: 69, y: 16, width: 205, rotate: 0 };
        case "weather": return { ...item, x: 17, y: 74 };
        case "album-secondary": return { ...item, x: 40, y: 70 };
        case "pocket-camera": return { ...item, x: 63, y: 79 };
        case "vinyl": return { ...item, x: 75, y: 75 };
        default: return { ...item, y: keepTop(item) };
      }
    }),
    stickers: desk.stickers.map(item => ({ ...item, y: keepTop(item) }))
  };
}

export default function DesignerDesk({
  desk: initialDesk,
  profile,
  socials,
  weather,
  albums,
  photos,
  projects,
  schedule,
  tracks,
  musicAlbums,
  experience,
  lanyard,
  notices
}: Props) {
  const [desk, setDesk] = useState<DeskConfig>(() => layoutOpenJournal(initialDesk));
  const [editMode, setEditMode] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<DeskConfig[]>([]);
  const [future, setFuture] = useState<DeskConfig[]>([]);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [noteInputOpen, setNoteInputOpen] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [lightboxPhotos, setLightboxPhotos] = useState<Photo[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [explodedPhotos, setExplodedPhotos] = useState<Photo[] | null>(null);
  const [explodedOffsets, setExplodedOffsets] = useState<Record<string, { x: number; y: number }>>({});
  const [explodedDragged, setExplodedDragged] = useState<string | null>(null);
  const explodedDrag = useRef<{ id: string; x: number; y: number; ox: number; oy: number } | null>(null);
  const explodedMoved = useRef(false);
  const [journalOpenTick, setJournalOpenTick] = useState(0);
  const [lanyardBounds, setLanyardBounds] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const handleLanyardBounds = useCallback((next: { left: number; top: number; width: number; height: number }) => {
    setLanyardBounds(prev => {
      if (
        prev &&
        Math.abs(prev.left - next.left) < 2 &&
        Math.abs(prev.top - next.top) < 2 &&
        Math.abs(prev.width - next.width) < 2 &&
        Math.abs(prev.height - next.height) < 2
      ) {
        return prev;
      }
      return next;
    });
  }, []);
  const [showGuides, setShowGuides] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [snapLines, setSnapLines] = useState<SnapLine[]>([]);
  const [selectedMetrics, setSelectedMetrics] = useState<{ xPct: number; yPct: number; xPx: number; yPx: number; w: number; h: number; r: number } | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);
  const lightboxRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<DragSession | null>(null);
  const deskRef = useRef(desk);
  deskRef.current = desk;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("edit") === "1") {
      setEditMode(true);
    }
  }, []);

  const { state: musicState, track: activeTrack, player } = useMusic(tracks, {
    config: experience.player
  });
  const [startMonth, setStartMonth] = useState(() =>
    experience.schedule.startMonth === undefined ? currentMonth() : experience.schedule.startMonth
  );

  useEffect(() => {
    setStartMonth(
      experience.schedule.startMonth === undefined ? currentMonth() : experience.schedule.startMonth
    );
  }, [experience.schedule.startMonth]);

  const [liveSchedule, setLiveSchedule] = useState(schedule);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  useEffect(() => {
    setLiveSchedule(schedule);
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const response = await fetch(sitePath("schedule-calendar.json"), { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("档期同步失败，暂时显示上次数据。");
        const data = z.object({ schedule: z.array(scheduleMonthSchema), startMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() }).parse(await response.json());
        if (!controller.signal.aborted) { setLiveSchedule(data.schedule); setStartMonth(data.startMonth === undefined ? currentMonth() : data.startMonth); setScheduleError(""); }
      } catch (error) { if (!controller.signal.aborted) setScheduleError(error instanceof Error ? error.message : String(error)); }
      finally { pending = false; }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2000);
    const focus = () => void refresh();
    window.addEventListener("focus", focus); document.addEventListener("visibilitychange", focus);
    return () => { controller.abort(); clearInterval(timer); window.removeEventListener("focus", focus); document.removeEventListener("visibilitychange", focus); };
  }, [schedule]);
  useEffect(() => { if (editMode) setCalendarOpen(false); }, [editMode]);
  const scheduleRecords: MonthAvailability[] = useMemo(() => summarySchedule(liveSchedule), [liveSchedule]);

  const months = useMemo(() => sixMonths(startMonth, scheduleRecords), [startMonth, scheduleRecords]);
  const primaryTrack = activeTrack ?? tracks[0];
  const primaryMusicAlbum = musicAlbums[0];
  const vinylCover = primaryTrack?.cover ?? primaryMusicAlbum?.cover;
  const vinylTitle = primaryTrack?.title ?? primaryMusicAlbum?.name ?? "Mountain Air";
  const vinylArtist = primaryTrack?.artist ?? primaryMusicAlbum?.artist ?? "Day Miyoshi";

  const bioText = (desk.bioOverride.trim() || profile?.introduction || "").trim();
  const mailLink = socials.find(item => item.platform === "mail" || item.url?.startsWith("mailto:"));
  const mailAddress = mailLink?.url?.replace(/^mailto:/i, "") ?? "";
  const otherSocials = socials.filter(item => item !== mailLink);

  function commitChange(next: DeskConfig) {
    setHistory(prev => [...prev.slice(-24), deskRef.current]);
    setFuture([]);
    setDesk(next);
  }

  function undo() {
    if (!history.length) return;
    const prev = history[history.length - 1]!;
    setHistory(h => h.slice(0, -1));
    setFuture(f => [desk, ...f]);
    setDesk(prev);
  }

  function redo() {
    if (!future.length) return;
    const next = future[0]!;
    setFuture(f => f.slice(1));
    setHistory(h => [...h, desk]);
    setDesk(next);
  }

  function closeLightbox() {
    const dialog = lightboxRef.current;
    if (!dialog?.open || dialog.classList.contains("closing")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) dialog.close();
    else dialog.classList.add("closing");
  }

  function openLightbox(albumPhotos: Photo[]) {
    if (!albumPhotos.length) return;
    setLightboxPhotos(albumPhotos);
    setLightboxIndex(0);
    lightboxRef.current?.classList.remove("closing");
    lightboxRef.current?.showModal();
  }

  function openExploded(albumPhotos: Photo[]) {
    if (albumPhotos.length) setExplodedPhotos(albumPhotos);
  }
  function startExplodedDrag(event: ReactPointerEvent<HTMLButtonElement>, photo: Photo) {
    const offset = explodedOffsets[photo.id] ?? { x: 0, y: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
    explodedDrag.current = { id: photo.id, x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
    explodedMoved.current = false;
    setExplodedDragged(photo.id);
  }
  function moveExplodedDrag(event: ReactPointerEvent<HTMLButtonElement>, photo: Photo) {
    const drag = explodedDrag.current;
    if (!drag || drag.id !== photo.id) return;
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4) explodedMoved.current = true;
    setExplodedOffsets(prev => ({ ...prev, [photo.id]: { x: drag.ox + event.clientX - drag.x, y: drag.oy + event.clientY - drag.y } }));
  }
  function endExplodedDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    explodedDrag.current = null;
    setExplodedDragged(null);
  }

  function updateEntry(
    id: string,
    patch: Partial<{ x: number; y: number; width: number; rotate: number; zIndex: number; enabled: boolean; clickAction: "lightbox" | "album" }>
  ) {
    setDesk(prev => ({
      ...prev,
      items: prev.items.map(item => (item.id === id ? { ...item, ...patch } : item)),
      stickers: prev.stickers.map(sticker => (sticker.id === id ? { ...sticker, ...patch } : sticker))
    }));
  }

  function beginDrag(
    event: ReactPointerEvent<HTMLElement>,
    id: string,
    mode: DragSession["mode"],
    current: { x: number; y: number; width: number; rotate: number }
  ) {
    if (!editMode || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedId(id);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const el = event.currentTarget.closest<HTMLElement>(".desk-lanyard-edit-box") ?? event.currentTarget.closest<HTMLElement>(".desk-slot");
    const box = el?.getBoundingClientRect();
    const centerX = box ? box.left + box.width / 2 : event.clientX;
    const centerY = box ? box.top + box.height / 2 : event.clientY;
    const canvasWidth = rect.width || 1120;
    const canvasHeight = rect.height || deskRef.current.canvasHeight;

    const xTargets: number[] = [canvasWidth / 2];
    const yTargets: number[] = [canvasHeight / 2];
    if (mode === "move") {
      const slotNodes = canvas.querySelectorAll<HTMLElement>("[data-desk-id]");
      slotNodes.forEach(node => {
        const nodeId = node.dataset.deskId;
        if (!nodeId || nodeId === id) return;
        const targetEl = nodeId === "business-card"
          ? node.querySelector<HTMLElement>(".desk-lanyard-edit-box") ?? node
          : node;
        const nBox = targetEl.getBoundingClientRect();
        const left = nBox.left - rect.left;
        const top = nBox.top - rect.top;
        xTargets.push(left, left + nBox.width / 2, left + nBox.width);
        yTargets.push(top, top + nBox.height / 2, top + nBox.height);
      });
    }

    setHistory(prev => [...prev.slice(-24), deskRef.current]);
    setFuture([]);

    dragRef.current = {
      targetId: id,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      origX: current.x,
      origY: current.y,
      origWidth: current.width,
      origRotate: current.rotate,
      centerX,
      centerY,
      startAngle: Math.atan2(event.clientY - centerY, event.clientX - centerX),
      canvasWidth,
      canvasHeight,
      moved: false,
      draggedWidth: box?.width ?? current.width,
      draggedHeight: box?.height ?? 120,
      xTargets,
      yTargets
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onDragMove(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 2) drag.moved = true;

    if (drag.mode === "move") {
      let nextX = Math.max(-10, Math.min(95, Number((drag.origX + (dx / drag.canvasWidth) * 100).toFixed(2))));
      let nextY = Math.max(-10, Math.min(95, Number((drag.origY + (dy / drag.canvasHeight) * 100).toFixed(2))));

      const threshold = 6;
      const curLeft = (nextX / 100) * drag.canvasWidth;
      const curTop = (nextY / 100) * drag.canvasHeight;
      const activeSnaps: SnapLine[] = [];

      let bestDx = threshold + 1;
      let snapXPos: number | null = null;
      for (const anchorX of [curLeft, curLeft + drag.draggedWidth / 2, curLeft + drag.draggedWidth]) {
        for (const targetX of drag.xTargets) {
          const diff = targetX - anchorX;
          if (Math.abs(diff) <= threshold && Math.abs(diff) < Math.abs(bestDx)) {
            bestDx = diff;
            snapXPos = targetX;
          }
        }
      }
      if (snapXPos !== null) {
        activeSnaps.push({ orientation: "vertical", pos: Math.round(snapXPos) });
        if (snapEnabled) {
          nextX = Number((((curLeft + bestDx) / drag.canvasWidth) * 100).toFixed(2));
        }
      }

      let bestDy = threshold + 1;
      let snapYPos: number | null = null;
      for (const anchorY of [curTop, curTop + drag.draggedHeight / 2, curTop + drag.draggedHeight]) {
        for (const targetY of drag.yTargets) {
          const diff = targetY - anchorY;
          if (Math.abs(diff) <= threshold && Math.abs(diff) < Math.abs(bestDy)) {
            bestDy = diff;
            snapYPos = targetY;
          }
        }
      }
      if (snapYPos !== null) {
        activeSnaps.push({ orientation: "horizontal", pos: Math.round(snapYPos) });
        if (snapEnabled) {
          nextY = Number((((curTop + bestDy) / drag.canvasHeight) * 100).toFixed(2));
        }
      }

      setSnapLines(activeSnaps);
      updateEntry(drag.targetId, { x: nextX, y: nextY });
    } else if (drag.mode === "resize") {
      const nextWidth = Math.max(48, Math.min(720, Math.round(drag.origWidth + dx)));
      updateEntry(drag.targetId, { width: nextWidth });
    } else if (drag.mode === "rotate") {
      const angle = Math.atan2(event.clientY - drag.centerY, event.clientX - drag.centerX);
      const deg = Math.round(drag.origRotate + ((angle - drag.startAngle) * 180) / Math.PI);
      updateEntry(drag.targetId, { rotate: Math.max(-45, Math.min(45, deg)) });
    }
  }

  function endDrag(event: ReactPointerEvent<HTMLElement>) {
    if (!dragRef.current) return;
    dragRef.current = null;
    setSnapLines([]);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  async function saveDeskToLocal() {
    setSaving(true);
    setStatusMsg("正在保存...");
    try {
      const res = await fetch("/api/editor/desk", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Folio-Admin": "1" },
        body: JSON.stringify(desk)
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "保存失败");
      setShowGuides(false);
      setSnapLines([]);
      setStatusMsg("已保存到 content/desk.json");
      setTimeout(() => setStatusMsg(""), 3000);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "无法连接本地服务（请确认 4310 端口已启动）");
    } finally {
      setSaving(false);
    }
  }

  async function handleStickerUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setStatusMsg("正在上传贴纸...");
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
      const base64 = btoa(binary);
      const res = await fetch("/api/editor/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Folio-Admin": "1" },
        body: JSON.stringify({ kind: "image", filename: file.name, base64 })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "上传失败");
      const newSticker: DeskStickerConfig = {
        id: "sticker-" + Date.now(),
        enabled: true,
        kind: "sticker",
        image: data.filename,
        alt: file.name.replace(/\.[^.]+$/, ""),
        x: 45,
        y: 45,
        width: 120,
        rotate: 0,
        zIndex: 10
      };
      commitChange({ ...desk, stickers: [...desk.stickers, newSticker] });
      setSelectedId(newSticker.id);
      setStatusMsg("贴纸已上桌，记得点保存");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "上传失败");
    }
  }

  function addTextNote() {
    const content = noteText.trim();
    if (!content) return;
    const newNote: DeskStickerConfig = {
      id: "note-" + Date.now(),
      enabled: true,
      kind: "note",
      text: content,
      alt: content.slice(0, 30),
      x: 42,
      y: 48,
      width: 200,
      rotate: -1,
      zIndex: 8
    };
    commitChange({ ...desk, stickers: [...desk.stickers, newNote] });
    setSelectedId(newNote.id);
    setNoteText("");
    setNoteInputOpen(false);
    setStatusMsg("文字卡已添加，记得点保存");
  }

  function deleteSticker(id: string) {
    commitChange({
      ...desk,
      stickers: desk.stickers.filter(s => s.id !== id)
    });
    if (selectedId === id) setSelectedId(null);
  }

  function slotStyle(item: { x: number; y: number; width: number; rotate: number; zIndex: number }): CSSProperties {
    return {
      "--pos-x": `${item.x}%`,
      "--pos-y": `${item.y}%`,
      "--item-w": `${item.width}px`,
      "--tilt": `${item.rotate}deg`,
      "--layer": item.zIndex
    } as CSSProperties;
  }

  function renderControls(
    id: string,
    current: { x: number; y: number; width: number; rotate: number; zIndex: number; clickAction?: "lightbox" | "album" },
    isCustom: boolean
  ) {
    if (!editMode || selectedId !== id) return null;
    const isAlbum = id === "album-primary" || id === "album-secondary" || id === "album-tertiary";
    const clickAction = current.clickAction ?? "lightbox";
    return (
      <>
        <div className="desk-edit-actions" onPointerDown={e => e.stopPropagation()}>
          {isAlbum && (
            <button
              type="button"
              className="desk-action-pill"
              title={clickAction === "lightbox" ? "当前：点开大图预览（点击切换为进入相册）" : "当前：点开进入相册（点击切换为大图预览）"}
              onClick={() => updateEntry(id, { clickAction: clickAction === "lightbox" ? "album" : "lightbox" })}
            >
              {clickAction === "lightbox" ? <Maximize2 size={12} strokeWidth={1.6} /> : <ExternalLink size={12} strokeWidth={1.6} />}
              <span>{clickAction === "lightbox" ? "大图" : "相册"}</span>
            </button>
          )}
          {id === "latest-article" && (
            <button
              type="button"
              className="desk-action-pill"
              title="打开手账本"
              onClick={() => setJournalOpenTick(t => t + 1)}
            >
              <PencilLine size={12} strokeWidth={1.6} />
              <span>打开手账</span>
            </button>
          )}
          {id === "projects-index" && (
            <a
              className="desk-action-pill"
              href="http://127.0.0.1:4311/#notices"
              target="_blank"
              rel="noreferrer"
              title="前往管理后台编辑多条信封公告"
            >
              <PencilLine size={12} strokeWidth={1.6} />
              <span>管理公告</span>
            </a>
          )}
          <button
            type="button"
            title="上移一层"
            onClick={() => updateEntry(id, { zIndex: Math.min(99, current.zIndex + 1) })}
          >
            <ArrowUp size={13} strokeWidth={1.6} />
          </button>
          <button
            type="button"
            title="下移一层"
            onClick={() => updateEntry(id, { zIndex: Math.max(1, current.zIndex - 1) })}
          >
            <ArrowDown size={13} strokeWidth={1.6} />
          </button>
          {isCustom ? (
            <button type="button" title="删除" onClick={() => deleteSticker(id)}>
              <Trash2 size={13} strokeWidth={1.6} />
            </button>
          ) : (
            <button type="button" title="隐藏此物件" onClick={() => updateEntry(id, { enabled: false })}>
              <EyeOff size={13} strokeWidth={1.6} />
            </button>
          )}
        </div>
        <button
          type="button"
          className="desk-handle desk-handle-rotate"
          aria-label="拖动旋转"
          onPointerDown={e => beginDrag(e, id, "rotate", current)}
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
        >
          <RotateCw size={13} strokeWidth={1.6} />
        </button>
        <button
          type="button"
          className="desk-handle desk-handle-resize"
          aria-label="拖动缩放"
          onPointerDown={e => beginDrag(e, id, "resize", current)}
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
        >
          <Scaling size={13} strokeWidth={1.6} />
        </button>
      </>
    );
  }

  function renderAlbumPrint(slot: DeskItemConfig) {
    const album = albums[slot.albumIndex ?? 0];
    if (!album) return null;
    const albumPhotos = coverFirst(
      photos.filter(photo => photo.albumId === album.id),
      album.coverPhotoId
    );
    const cover = albumPhotos[0];
    if (!cover) return null;

    const clickMode = slot.clickAction ?? "lightbox";

    return (
      <div
        key={slot.id}
        className="desk-slot"
        data-desk-id={slot.id}
        data-selected={editMode && selectedId === slot.id}
        style={slotStyle(slot)}
        onPointerDown={e => beginDrag(e, slot.id, "move", slot)}
        onPointerMove={onDragMove}
        onPointerUp={endDrag}
      >
        {clickMode === "album" ? (
          <button
            className="desk-card desk-photo-card desk-photo-stack-preview"
            type="button"
            onClick={() => { if (!editMode) openExploded(albumPhotos); }}
            style={{ '--stack-image': `url(${mediaPath(cover.image)})` } as CSSProperties}
            aria-label={`展开相册 ${album.name}（共 ${albumPhotos.length} 张）`}
          >
            <div className="desk-photo-frame">
              <img
                src={mediaPath(cover.image)}
                alt={cover.alt || `${album.name}相册样张`}
                loading="eager"
                draggable={false}
              />
            </div>
            <div className="desk-photo-caption">
              <span className="desk-photo-name">{album.name}</span>
              <span className="desk-photo-count">{albumPhotos.length} 张</span>
            </div>
          </button>
        ) : (
          <button
            type="button"
            className="desk-card desk-photo-card desk-photo-trigger"
            onClick={() => { if (!editMode) openLightbox(albumPhotos); }}
            aria-haspopup="dialog"
            aria-label={`放大查看 ${album.name} 照片（共 ${albumPhotos.length} 张）`}
          >
            <div className="desk-photo-frame">
              <img
                src={mediaPath(cover.image)}
                alt={cover.alt || `${album.name}相册样张`}
                loading="eager"
                draggable={false}
              />
            </div>
            <div className="desk-photo-caption">
              <span className="desk-photo-name">{album.name}</span>
              <span className="desk-photo-count">{albumPhotos.length} 张</span>
            </div>
          </button>
        )}
        {renderControls(slot.id, slot, false)}
      </div>
    );
  }

  function renderSlot(slot: DeskItemConfig) {
    if (!slot.enabled) return null;

    if (
      slot.id === "album-primary" ||
      slot.id === "album-secondary" ||
      slot.id === "album-tertiary"
    ) {
      return renderAlbumPrint(slot);
    }

    if (slot.id === "business-card" && profile) {
      return (
        <div
          key={slot.id}
          className="desk-slot desk-lanyard-slot"
          data-desk-id={slot.id}
          style={slotStyle(slot)}
        >
          <div className="desk-lanyard-stage" aria-label={`${profile.name} 3D 挂绳名片`}>
            <Lanyard
              config={lanyard}
              orientation="landscape"
              cornerRadius={0.4}
              strapColor="#000000"
              cardColor="#FAF8F3"
              finish="matte"
              metal="silver"
              size={0.58}
              strapLength={0.38}
              breeze={editMode ? 0 : 0.45}
              interactive={!editMode}
              intro={!editMode}
              onCardBounds={editMode ? handleLanyardBounds : undefined}
            />
          </div>
          {editMode && (
            <div
              className="desk-lanyard-edit-box"
              data-selected={selectedId === slot.id}
              style={{
                left: `${(lanyardBounds?.left ?? 160) - 6}px`,
                top: `${(lanyardBounds?.top ?? 80) - 6}px`,
                width: `${(lanyardBounds?.width ?? 280) + 12}px`,
                height: `${(lanyardBounds?.height ?? 200) + 12}px`
              }}
              onPointerDown={e => beginDrag(e, slot.id, "move", slot)}
              onPointerMove={onDragMove}
              onPointerUp={endDrag}
            >
              {renderControls(slot.id, slot, false)}
            </div>
          )}
        </div>
      );
    }

    if (slot.id === "weather" && weather) {
      return (
        <div
          key={slot.id}
          className="desk-slot"
          data-desk-id={slot.id}
          data-selected={editMode && selectedId === slot.id}
          style={slotStyle(slot)}
          onPointerDown={e => beginDrag(e, slot.id, "move", slot)}
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
        >
          <DeskWeatherCard config={weather} />
          {renderControls(slot.id, slot, false)}
        </div>
      );
    }

    if (slot.id === "vinyl" && (primaryTrack || primaryMusicAlbum)) {
      const openPlayerList = () => {
        if (editMode) return;
        document.dispatchEvent(new CustomEvent("folio:toggle-player"));
      };

      return (
        <div
          key={slot.id}
          className="desk-slot"
          data-desk-id={slot.id}
          data-selected={editMode && selectedId === slot.id}
          style={slotStyle(slot)}
          onPointerDown={e => beginDrag(e, slot.id, "move", slot)}
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
        >
          <div className="desk-card desk-vinyl-card" data-playing={musicState.playing}>
            <div
              className="desk-vinyl-stage"
              data-player-toggle
              role={editMode ? undefined : "button"}
              tabIndex={editMode ? undefined : 0}
              aria-label={editMode ? undefined : "展开或收起音乐播放器"}
              onClick={openPlayerList}
              onKeyDown={e => {
                if (e.target === e.currentTarget && !editMode && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  openPlayerList();
                }
              }}
            >
              <div className="desk-vinyl-disc" aria-hidden="true">
                <div className="desk-vinyl-grooves" />
                <div className="desk-vinyl-label">
                  {vinylCover ? (
                    <img src={mediaPath(vinylCover)} alt="" draggable={false} />
                  ) : (
                    <Disc3 size={18} strokeWidth={1.5} />
                  )}
                </div>
              </div>
              <div className="desk-vinyl-sleeve">
                {vinylCover ? (
                  <img
                    src={mediaPath(vinylCover)}
                    alt={`${vinylTitle} 唱片封面`}
                    draggable={false}
                  />
                ) : (
                  <div className="desk-vinyl-fallback">
                    <Disc3 size={32} strokeWidth={1.5} aria-hidden="true" />
                  </div>
                )}
                <button
                  type="button"
                  className="desk-vinyl-play"
                  aria-label={musicState.playing ? `暂停 ${vinylTitle}` : `播放 ${vinylTitle}`}
                  disabled={!primaryTrack || editMode}
                  onClick={e => {
                    e.stopPropagation();
                    if (!editMode) player().toggle();
                  }}
                >
                  {musicState.playing ? (
                    <Pause size={14} strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <Play size={14} strokeWidth={1.5} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            <button
              type="button"
              className="desk-vinyl-meta"
              data-player-toggle
              onClick={openPlayerList}
              disabled={editMode}
              aria-label="选择音乐"
            >
              <strong lang="en">{vinylTitle}</strong>
              <span>{vinylArtist}</span>
            </button>
          </div>
          {renderControls(slot.id, slot, false)}
        </div>
      );
    }

    if (slot.id === "latest-article") {
      return (
        <div
          key={slot.id}
          className="desk-slot"
          data-desk-id={slot.id}
          data-selected={editMode && selectedId === slot.id}
          style={slotStyle(slot)}
          onPointerDown={e => beginDrag(e, slot.id, "move", slot)}
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
        >
          <SpiralJournalEntry
            editMode={editMode}
            externalOpenTick={journalOpenTick}
          />
          {renderControls(slot.id, slot, false)}
        </div>
      );
    }

    if (slot.id === "projects-index") {
      return (
        <div
          key={slot.id}
          className="desk-slot"
          data-desk-id={slot.id}
          data-selected={editMode && selectedId === slot.id}
          style={slotStyle(slot)}
          onPointerDown={e => beginDrag(e, slot.id, "move", slot)}
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
        >
          <NoticeEnvelope
            notices={notices}
            editMode={editMode}
            slotRotate={slot.rotate}
          />
          {renderControls(slot.id, slot, false)}
        </div>
      );
    }

    if (slot.id === "schedule" && months.length > 0) {
      return (
        <div
          key={slot.id}
          className="desk-slot"
          data-desk-id={slot.id}
          data-selected={editMode && selectedId === slot.id}
          style={slotStyle(slot)}
          onPointerDown={e => beginDrag(e, slot.id, "move", slot)}
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
        >
          <div className="desk-card desk-schedule-card" role={editMode ? "region" : "button"} tabIndex={editMode ? undefined : 0} aria-label={editMode ? "半年档期" : "打开档期日历"} aria-haspopup={editMode ? undefined : "dialog"} aria-expanded={editMode ? undefined : calendarOpen}
            onClick={() => { if (!editMode) setCalendarOpen(true); }} onKeyDown={event => { if (!editMode && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setCalendarOpen(true); } }}>
            <div className="desk-schedule-head">
              <span className="desk-schedule-title">档期</span>
              <div className="desk-schedule-legend" aria-hidden="true">
                <span className="desk-legend-item">
                  <i className="desk-status-dot" data-status="free" />
                  空闲
                </span>
                <span className="desk-legend-item">
                  <i className="desk-status-dot" data-status="busy" />
                  忙碌
                </span>
              </div>
            </div>
            <ol className="desk-schedule-grid">
              {months.map(month => (
                <li key={month.month} className="desk-schedule-month">
                  <time dateTime={month.month}>{month.label}</time>
                  <div className="desk-schedule-bars">
                    {([month.first, month.second] as const).map((status, half) => (
                      <span
                        key={half}
                        className="desk-schedule-bar"
                        data-status={status}
                        title={`${month.month} ${half === 0 ? "上半月" : "下半月"}：${statusLabel[status]}`}
                        aria-label={`${month.month} ${half === 0 ? "上半月" : "下半月"} ${statusLabel[status]}`}
                      />
                    ))}
                  </div>
                </li>
              ))}
            </ol>
          </div>
          {renderControls(slot.id, slot, false)}
        </div>
      );
    }

    if (slot.id === "pocket-camera") {
      return (
        <div
          key={slot.id}
          className="desk-slot"
          data-desk-id={slot.id}
          data-selected={editMode && selectedId === slot.id}
          style={slotStyle(slot)}
          onPointerDown={e => beginDrag(e, slot.id, "move", slot)}
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
        >
          <PocketHomeCamera editMode={editMode} slotRotate={slot.rotate} library={{ albums, photos }} />
          {renderControls(slot.id, slot, false)}
        </div>
      );
    }

    return null;
  }

  function renderSticker(sticker: DeskStickerConfig) {
    if (!sticker.enabled) return null;
    return (
      <div
        key={sticker.id}
        className="desk-slot desk-sticker-slot"
        data-desk-id={sticker.id}
        data-selected={editMode && selectedId === sticker.id}
        style={slotStyle(sticker)}
        onPointerDown={e => beginDrag(e, sticker.id, "move", sticker)}
        onPointerMove={onDragMove}
        onPointerUp={endDrag}
      >
        {sticker.kind === "note" ? (
          <div className="desk-card desk-custom-note">
            <p>{sticker.text}</p>
          </div>
        ) : (
          sticker.image && (
            <div className="desk-sticker">
              <img src={mediaPath(sticker.image)} alt={sticker.alt} loading="eager" draggable={false} />
            </div>
          )
        )}
        {renderControls(sticker.id, sticker, true)}
      </div>
    );
  }

  const hiddenItems = desk.items.filter(item => !item.enabled);

  useEffect(() => {
    if (!editMode || !selectedId) {
      setSelectedMetrics(null);
      return;
    }
    const updateMetrics = () => {
      const entry =
        desk.items.find(i => i.id === selectedId) ??
        desk.stickers.find(s => s.id === selectedId);
      const canvas = canvasRef.current;
      if (!entry || !canvas) {
        setSelectedMetrics(null);
        return;
      }
      const cRect = canvas.getBoundingClientRect();
      const slotEl = canvas.querySelector<HTMLElement>(`[data-desk-id="${selectedId}"]`);
      const targetEl = selectedId === "business-card"
        ? slotEl?.querySelector<HTMLElement>(".desk-lanyard-edit-box") ?? slotEl
        : slotEl;
      const box = targetEl?.getBoundingClientRect();
      setSelectedMetrics({
        xPct: Number(entry.x.toFixed(1)),
        yPct: Number(entry.y.toFixed(1)),
        xPx: Math.round((entry.x / 100) * (cRect.width || 1120)),
        yPx: Math.round((entry.y / 100) * (cRect.height || desk.canvasHeight)),
        w: Math.round(box?.width ?? entry.width),
        h: Math.round(box?.height ?? 0),
        r: Number(entry.rotate.toFixed(1))
      });
    };
    updateMetrics();
    window.addEventListener("resize", updateMetrics);
    return () => window.removeEventListener("resize", updateMetrics);
  }, [editMode, selectedId, desk, lanyardBounds]);

  return (
    <section
      className="designer-desk"
      data-editing={editMode}
      aria-label="工作台"
    >
      {editMode && (
        <div className="desk-editor-bar" role="toolbar" aria-label="桌面排版工具栏">
          <div className="desk-editor-group">
            <button type="button" onClick={() => fileInputRef.current?.click()}>
              <ImagePlus size={14} strokeWidth={1.6} />
              <span>添加贴纸</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={handleStickerUpload}
            />
            <button type="button" onClick={() => setNoteInputOpen(v => !v)}>
              <StickyNote size={14} strokeWidth={1.6} />
              <span>添加文字卡</span>
            </button>
            <button
              type="button"
              data-active={showGuides}
              onClick={() => setShowGuides(v => !v)}
              aria-pressed={showGuides}
              title="显示/隐藏中心十字辅助线"
            >
              <Crosshair size={14} strokeWidth={1.6} />
              <span>辅助线</span>
            </button>
            <button
              type="button"
              data-active={snapEnabled}
              onClick={() => setSnapEnabled(v => !v)}
              aria-pressed={snapEnabled}
              title="开启/关闭智能对齐吸附"
            >
              <Magnet size={14} strokeWidth={1.6} />
              <span>对齐吸附</span>
            </button>
            {hiddenItems.length > 0 && (
              <div className="desk-restore-wrap">
                {hiddenItems.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className="desk-restore-chip"
                    onClick={() => updateEntry(item.id, { enabled: true })}
                  >
                    <Plus size={12} strokeWidth={1.6} />
                    <span>{itemLabels[item.id]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="desk-editor-group">
            {selectedMetrics && (
              <span className="desk-coords-readout" aria-label="选中物件位置与尺寸">
                X {selectedMetrics.xPct}% ({selectedMetrics.xPx}px) · Y {selectedMetrics.yPct}% ({selectedMetrics.yPx}px) · W {selectedMetrics.w} · H {selectedMetrics.h} · R {selectedMetrics.r}°
              </span>
            )}
            {statusMsg && <span className="desk-editor-status" role="status">{statusMsg}</span>}
            <button type="button" disabled={!history.length} onClick={undo} aria-label="撤销">
              <Undo2 size={14} strokeWidth={1.6} />
            </button>
            <button type="button" disabled={!future.length} onClick={redo} aria-label="重做">
              <Redo2 size={14} strokeWidth={1.6} />
            </button>
            <button
              type="button"
              className="desk-save-btn"
              disabled={saving}
              onClick={() => void saveDeskToLocal()}
            >
              <Check size={14} strokeWidth={1.8} />
              <span>{saving ? "保存中" : "保存桌面"}</span>
            </button>
            <a className="desk-exit-btn" href={sitePath("")} aria-label="退出编辑">
              <X size={14} strokeWidth={1.6} />
              <span>退出</span>
            </a>
          </div>
        </div>
      )}

      {editMode && noteInputOpen && (
        <div className="desk-note-composer">
          <input
            type="text"
            value={noteText}
            placeholder="输入一句桌面文字..."
            onChange={e => setNoteText(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") addTextNote(); }}
          />
          <button type="button" onClick={addTextNote}>上桌</button>
        </div>
      )}

      <div
        ref={canvasRef}
        className="desk-canvas"
        style={{ "--desk-height": `${desk.canvasHeight}px` } as CSSProperties}
        onPointerDown={e => {
          if (editMode && e.target === e.currentTarget) setSelectedId(null);
        }}
      >
        {desk.items.map(slot => renderSlot(slot))}
        {desk.stickers.map(sticker => renderSticker(sticker))}
        {editMode && (showGuides || snapLines.length > 0) && (
          <div className="desk-guides-overlay" aria-hidden="true">
            {showGuides && (
              <>
                <span className="desk-guide-center-h" />
                <span className="desk-guide-center-v" />
              </>
            )}
            {snapLines.map((line, idx) => (
              <span
                key={`${line.orientation}-${line.pos}-${idx}`}
                className={`desk-snap-line desk-snap-${line.orientation}`}
                style={line.orientation === "vertical" ? { left: `${line.pos}px` } : { top: `${line.pos}px` }}
              />
            ))}
          </div>
        )}
      </div>

      <ScheduleCalendar open={calendarOpen} records={liveSchedule} error={scheduleError} onClose={() => setCalendarOpen(false)}/>

      {explodedPhotos && createPortal(<div className="album-exploded" role="dialog" aria-label="山野照片">
        <button className="album-exploded-close" type="button" aria-label="关闭照片" onClick={() => setExplodedPhotos(null)}><X size={22}/></button>
        <div className="album-exploded-stage">
          {explodedPhotos.map((photo, index) => <button key={photo.id} type="button" className={'album-exploded-photo' + (explodedDragged === photo.id || explodedOffsets[photo.id] ? ' is-dragged' : '')} style={{ '--i': String(index), '--x': `${((index * 83) % 61) - 30}vw`, '--y': `${((index * 47) % 43) - 21}vh`, '--r': `${((index * 37) % 17) - 8}deg`, '--drag-x': `${explodedOffsets[photo.id]?.x ?? 0}px`, '--drag-y': `${explodedOffsets[photo.id]?.y ?? 0}px` } as CSSProperties} onPointerDown={event => startExplodedDrag(event, photo)} onPointerMove={event => moveExplodedDrag(event, photo)} onPointerUp={endExplodedDrag} onClick={() => { if (!explodedMoved.current) openLightbox([photo]); }}>
            <img src={mediaPath(photo.image)} alt={photo.alt} draggable={false}/>
          </button>)}
        </div>
      </div>, document.body)}

      {/* 相册单图放大灯箱 */}
      <dialog
        ref={lightboxRef}
        className="album-viewer desk-photo-viewer"
        aria-label="照片查看"
        onClick={e => { if (e.target === e.currentTarget) closeLightbox(); }}
        onCancel={e => { e.preventDefault(); closeLightbox(); }}
        onAnimationEnd={e => { if (e.target === e.currentTarget && e.animationName === "album-dismiss") { e.currentTarget.close(); e.currentTarget.classList.remove("closing"); } }}
        onKeyDown={e => {
          if (e.key === "ArrowLeft" && lightboxPhotos.length > 1) {
            setLightboxIndex(i => (i - 1 + lightboxPhotos.length) % lightboxPhotos.length);
          }
          if (e.key === "ArrowRight" && lightboxPhotos.length > 1) {
            setLightboxIndex(i => (i + 1) % lightboxPhotos.length);
          }
        }}
      >
        {lightboxPhotos[lightboxIndex] && (
          <div className="album-viewer-body">
            <div className="album-viewer-tools">
              <button
                className="icon-button"
                type="button"
                aria-label="关闭照片查看"
                autoFocus
                onClick={closeLightbox}
              >
                <X size={18} strokeWidth={1.5} />
              </button>
            </div>
            <div className="album-viewer-image">
              <img
                src={mediaPath(lightboxPhotos[lightboxIndex]!.image)}
                alt={lightboxPhotos[lightboxIndex]!.alt || lightboxPhotos[lightboxIndex]!.title}
              />
            </div>
            <div className="album-viewer-info">
              <button
                className="icon-button"
                type="button"
                aria-label="上一张"
                disabled={lightboxPhotos.length < 2}
                onClick={() => {
                  setLightboxIndex(i => (i - 1 + lightboxPhotos.length) % lightboxPhotos.length);
                }}
              >
                <ChevronLeft size={18} strokeWidth={1.5} />
              </button>
              <div>
                {lightboxPhotos[lightboxIndex]!.title && <h2>{lightboxPhotos[lightboxIndex]!.title}</h2>}
                {lightboxPhotos[lightboxIndex]!.description && <p className="desk-photo-description" title={lightboxPhotos[lightboxIndex]!.description}>{lightboxPhotos[lightboxIndex]!.description}</p>}
                {(lightboxPhotos[lightboxIndex]!.location || lightboxPhotos[lightboxIndex]!.date) && (
                  <p>{[lightboxPhotos[lightboxIndex]!.location, lightboxPhotos[lightboxIndex]!.date].filter(Boolean).join(" · ")}</p>
                )}
                <small>{lightboxIndex + 1} / {lightboxPhotos.length}</small>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="下一张"
                disabled={lightboxPhotos.length < 2}
                onClick={() => {
                  setLightboxIndex(i => (i + 1) % lightboxPhotos.length);
                }}
              >
                <ChevronRight size={18} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
