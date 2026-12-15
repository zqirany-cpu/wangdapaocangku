import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent
} from "react";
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
  Disc3,
  ExternalLink,
  EyeOff,
  Globe2,
  ImagePlus,
  Link2,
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
  ZoomIn,
  ZoomOut,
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
  type MusicAlbum,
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
import { renderBadgeFaces } from "../lib/lanyard-card";
import { mediaPath, sitePath } from "../lib/paths";
import { currentMonth, sixMonths, type MonthAvailability } from "../lib/planner";
import Lanyard from "./Lanyard.jsx";
import "../styles/desk.css";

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
  free: "可约",
  busy: "已满",
  unset: "未排"
} as const;

const itemLabels: Record<DeskItemConfig["id"], string> = {
  "business-card": "个人名片",
  "album-primary": "相册 1",
  "album-secondary": "相册 2",
  "album-tertiary": "相册 3",
  weather: "城市天气",
  vinyl: "黑胶唱片",
  "latest-article": "日记本",
  "projects-index": "通知栏",
  schedule: "半年档期"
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

export default function DesignerDesk({
  desk: initialDesk,
  profile,
  socials,
  weather,
  albums,
  photos,
  articles,
  projects,
  schedule,
  tracks,
  musicAlbums,
  experience
}: Props) {
  const [desk, setDesk] = useState<DeskConfig>(initialDesk);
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
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const [diaryOpen, setDiaryOpen] = useState(false);
  const [diaryEditing, setDiaryEditing] = useState(false);
  const [diaryTitleDraft, setDiaryTitleDraft] = useState("");
  const [diaryBodyDraft, setDiaryBodyDraft] = useState("");
  const [noticeMode, setNoticeMode] = useState(false);
  const [badgeFaces, setBadgeFaces] = useState<{ front?: string; back?: string }>({});

  const canvasRef = useRef<HTMLDivElement>(null);
  const lightboxRef = useRef<HTMLDialogElement>(null);
  const diaryDialogRef = useRef<HTMLDialogElement>(null);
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

  const scheduleRecords: MonthAvailability[] = useMemo(
    () =>
      schedule.map(({ month, firstStatus, secondStatus }) => ({
        month,
        firstStatus: firstStatus ?? "unset",
        secondStatus: secondStatus ?? "unset"
      })),
    [schedule]
  );

  const months = useMemo(() => sixMonths(startMonth, scheduleRecords), [startMonth, scheduleRecords]);
  const latestArticle = articles[0];
  const primaryTrack = activeTrack ?? tracks[0];
  const primaryMusicAlbum = musicAlbums[0];
  const vinylCover = primaryTrack?.cover ?? primaryMusicAlbum?.cover;
  const vinylTitle = primaryTrack?.title ?? primaryMusicAlbum?.name ?? "Mountain Air";
  const vinylArtist = primaryTrack?.artist ?? primaryMusicAlbum?.artist ?? "Day Miyoshi";

  const bioText = (desk.bioOverride.trim() || profile?.introduction || "").trim();
  const mailLink = socials.find(item => item.platform === "mail" || item.url?.startsWith("mailto:"));
  const mailAddress = mailLink?.url?.replace(/^mailto:/i, "") ?? "";
  const otherSocials = socials.filter(item => item !== mailLink);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    void renderBadgeFaces({
      name: profile.name,
      role: profile.role,
      bio: bioText,
      email: mailAddress,
      socialLabel: otherSocials[0]?.label ?? "",
      avatarUrl: mediaPath(profile.avatar)
    }).then(faces => {
      if (active) setBadgeFaces(faces);
    });
    return () => {
      active = false;
    };
  }, [profile?.name, profile?.role, profile?.avatar, bioText, mailAddress, otherSocials[0]?.label]);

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

  const diaryData = desk.diary ?? {
    title: latestArticle?.title ?? "工作台日记",
    body: latestArticle?.summary ?? "在这里写下日常随记。",
    updatedAt: latestArticle?.date ?? new Date().toISOString().slice(0, 10)
  };
  const diaryExcerpt = diaryData.body.split(/\n+/).find(Boolean) ?? "";

  const noticeData = desk.notice ?? {
    title: "通知",
    body: "近期工作台持续整理中，约稿与合作可通过邮箱或小红书联系。",
    updatedAt: new Date().toISOString().slice(0, 10)
  };

  function openLightbox(albumPhotos: Photo[]) {
    if (!albumPhotos.length) return;
    setLightboxPhotos(albumPhotos);
    setLightboxIndex(0);
    setLightboxZoomed(false);
    lightboxRef.current?.showModal();
  }

  function openDiary(edit = false) {
    setNoticeMode(false);
    setDiaryTitleDraft(diaryData.title);
    setDiaryBodyDraft(diaryData.body);
    setDiaryEditing(edit);
    setDiaryOpen(true);
    diaryDialogRef.current?.showModal();
  }

  function openNotice(edit = false) {
    setNoticeMode(true);
    setDiaryTitleDraft(noticeData.title);
    setDiaryBodyDraft(noticeData.body);
    setDiaryEditing(edit);
    setDiaryOpen(true);
    diaryDialogRef.current?.showModal();
  }

  function saveDiaryDraft() {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    if (noticeMode) {
      commitChange({
        ...desk,
        notice: {
          title: diaryTitleDraft.trim() || "通知",
          body: diaryBodyDraft.trim(),
          updatedAt: stamp
        }
      });
      setStatusMsg("通知已更新，记得点保存桌面");
    } else {
      commitChange({
        ...desk,
        diary: {
          title: diaryTitleDraft.trim() || "工作台日记",
          body: diaryBodyDraft.trim(),
          updatedAt: stamp
        }
      });
      setStatusMsg("日记已更新，记得点保存桌面");
    }
    setDiaryOpen(false);
    diaryDialogRef.current?.close();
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
    const el = event.currentTarget.closest<HTMLElement>(".desk-slot");
    const box = el?.getBoundingClientRect();
    const centerX = box ? box.left + box.width / 2 : event.clientX;
    const centerY = box ? box.top + box.height / 2 : event.clientY;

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
      canvasWidth: rect.width || 1120,
      canvasHeight: rect.height || deskRef.current.canvasHeight,
      moved: false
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
      const nextX = Math.max(-10, Math.min(95, Number((drag.origX + (dx / drag.canvasWidth) * 100).toFixed(2))));
      const nextY = Math.max(-10, Math.min(95, Number((drag.origY + (dy / drag.canvasHeight) * 100).toFixed(2))));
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
              title="写日记"
              onClick={() => openDiary(true)}
            >
              <PencilLine size={12} strokeWidth={1.6} />
              <span>写日记</span>
            </button>
          )}
          {id === "projects-index" && (
            <button
              type="button"
              className="desk-action-pill"
              title="编辑通知"
              onClick={() => openNotice(true)}
            >
              <PencilLine size={12} strokeWidth={1.6} />
              <span>编辑通知</span>
            </button>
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
          <a
            className="desk-card desk-photo-card"
            href={editMode ? undefined : sitePath("photos/") + "?album=" + encodeURIComponent(album.id)}
            onClick={e => { if (editMode) e.preventDefault(); }}
            aria-label={`进入相册 ${album.name}（共 ${albumPhotos.length} 张）`}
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
          </a>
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
      const avatarRadius =
        profile.avatarShape === "circle"
          ? "50%"
          : profile.avatarShape === "square"
            ? "2px"
            : `${profile.avatarRadius}px`;

      return (
        <div
          key={slot.id}
          className={`desk-slot ${!editMode ? "desk-lanyard-slot" : ""}`}
          data-desk-id={slot.id}
          data-selected={editMode && selectedId === slot.id}
          style={slotStyle(slot)}
          onPointerDown={e => beginDrag(e, slot.id, "move", slot)}
          onPointerMove={onDragMove}
          onPointerUp={endDrag}
        >
          {!editMode ? (
            <div className="desk-lanyard-stage" aria-label={`${profile.name} 3D 挂绳名片`}>
              <Lanyard
                frontImage={badgeFaces.front}
                backImage={badgeFaces.back}
                strapImage={undefined}
                orientation="landscape"
                cornerRadius={0.4}
                strapColor="#000000"
                cardColor="#FAF8F3"
                finish="matte"
                metal="silver"
                size={0.58}
                strapLength={0.38}
                breeze={0.45}
                intro
              />
            </div>
          ) : (
            <article className="desk-card desk-business-card" aria-labelledby="desk-owner-name">
              <div className="desk-card-head">
                <div className="desk-owner-title">
                  <h1 id="desk-owner-name">{profile.name}</h1>
                  {profile.role && <span className="desk-owner-role">{profile.role}</span>}
                </div>
                <img
                  className="desk-avatar"
                  src={mediaPath(profile.avatar)}
                  alt={`${profile.name}的头像`}
                  width={68}
                  height={68}
                  style={{ borderRadius: avatarRadius }}
                  fetchPriority="high"
                  draggable={false}
                />
              </div>

              {bioText && <p className="desk-owner-bio">{bioText}</p>}

              <div className="desk-card-contacts">
                {mailLink?.url && (
                  <a
                    className="desk-mail-link"
                    href={undefined}
                    onClick={e => e.preventDefault()}
                    aria-label={`发送邮件至 ${mailAddress}`}
                  >
                    <Mail size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span lang="en">{mailAddress || mailLink.label}</span>
                  </a>
                )}
                <div className="desk-social-icons">
                  {otherSocials.map(link => {
                    const Icon =
                      link.label.includes("小红书")
                        ? BookOpen
                        : socialIcons[link.platform] ?? Link2;
                    if (!link.url) return null;
                    return (
                      <a
                        key={link.id}
                        className="desk-social-btn"
                        href={undefined}
                        onClick={e => e.preventDefault()}
                        aria-label={link.label}
                        title={link.label}
                      >
                        <Icon size={15} strokeWidth={1.5} aria-hidden="true" />
                        <span>{link.label}</span>
                      </a>
                    );
                  })}
                </div>
              </div>
            </article>
          )}
          {renderControls(slot.id, slot, false)}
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
        document.dispatchEvent(new CustomEvent("folio:open-player"));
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
              role={editMode ? undefined : "button"}
              tabIndex={editMode ? undefined : 0}
              aria-label={editMode ? undefined : "展开音乐列表选择歌曲"}
              onClick={openPlayerList}
              onKeyDown={e => {
                if (!editMode && (e.key === "Enter" || e.key === " ")) {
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
          <button
            type="button"
            className="desk-card desk-bookmark-card"
            onClick={() => { if (!editMode) openDiary(false); }}
            aria-haspopup="dialog"
            aria-label={`打开日记本：${diaryData.title}`}
          >
            <div className="desk-bookmark-head">
              <span className="desk-kicker">日记本</span>
              <time dateTime={diaryData.updatedAt}>{diaryData.updatedAt}</time>
            </div>
            <h2 className="desk-bookmark-title">{diaryData.title}</h2>
            {diaryExcerpt && (
              <p className="desk-bookmark-excerpt">{diaryExcerpt}</p>
            )}
          </button>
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
          <button
            type="button"
            className="desk-card desk-projects-card desk-notice-card"
            onClick={() => { if (!editMode) openNotice(false); }}
            aria-haspopup="dialog"
            aria-label={`查看${noticeData.title}`}
          >
            <div className="desk-projects-head">
              <span className="desk-projects-label">{noticeData.title}</span>
              <time className="desk-project-date" dateTime={noticeData.updatedAt}>
                {noticeData.updatedAt}
              </time>
            </div>
            <p className="desk-notice-body">{noticeData.body}</p>
          </button>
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
          <div className="desk-card desk-schedule-card" role="region" aria-label="半年档期">
            <div className="desk-schedule-head">
              <span className="desk-schedule-title">档期</span>
              <div className="desk-schedule-legend" aria-hidden="true">
                <span className="desk-legend-item">
                  <i className="desk-status-dot" data-status="free" />
                  可约
                </span>
                <span className="desk-legend-item">
                  <i className="desk-status-dot" data-status="busy" />
                  已满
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
      </div>

      {/* 相册单图放大灯箱 */}
      <dialog
        ref={lightboxRef}
        className="album-viewer"
        aria-label="照片查看"
        onClick={e => { if (e.target === e.currentTarget) lightboxRef.current?.close(); }}
        onKeyDown={e => {
          if (e.key === "ArrowLeft" && lightboxPhotos.length > 1) {
            setLightboxIndex(i => (i - 1 + lightboxPhotos.length) % lightboxPhotos.length);
            setLightboxZoomed(false);
          }
          if (e.key === "ArrowRight" && lightboxPhotos.length > 1) {
            setLightboxIndex(i => (i + 1) % lightboxPhotos.length);
            setLightboxZoomed(false);
          }
        }}
      >
        {lightboxPhotos[lightboxIndex] && (
          <div className="album-viewer-body">
            <div className="album-viewer-tools">
              <button
                className="icon-button"
                type="button"
                aria-label={lightboxZoomed ? "缩小照片" : "放大照片"}
                onClick={() => setLightboxZoomed(z => !z)}
              >
                {lightboxZoomed ? <ZoomOut size={18} strokeWidth={1.5} /> : <ZoomIn size={18} strokeWidth={1.5} />}
              </button>
              <button
                className="icon-button"
                type="button"
                aria-label="关闭照片查看"
                autoFocus
                onClick={() => lightboxRef.current?.close()}
              >
                <X size={18} strokeWidth={1.5} />
              </button>
            </div>
            <div className={"album-viewer-image" + (lightboxZoomed ? " zoomed" : "")}>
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
                  setLightboxZoomed(false);
                }}
              >
                <ChevronLeft size={18} strokeWidth={1.5} />
              </button>
              <div>
                {lightboxPhotos[lightboxIndex]!.title && <h2>{lightboxPhotos[lightboxIndex]!.title}</h2>}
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
                  setLightboxZoomed(false);
                }}
              >
                <ChevronRight size={18} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* 日记本 / 通知栏阅读与编辑弹窗 */}
      <dialog
        ref={diaryDialogRef}
        className="reading-dialog"
        aria-label={noticeMode ? "通知栏" : "日记本"}
        onClick={e => { if (e.target === e.currentTarget) { setDiaryOpen(false); diaryDialogRef.current?.close(); } }}
        onClose={() => setDiaryOpen(false)}
      >
        {diaryOpen && (
          <article className="reading-body">
            <button
              className="icon-button close-dialog"
              type="button"
              aria-label="关闭弹窗"
              onClick={() => { setDiaryOpen(false); diaryDialogRef.current?.close(); }}
            >
              <X size={18} strokeWidth={1.5} />
            </button>
            <div className="reading-content">
              {diaryEditing ? (
                <div className="desk-diary-editor">
                  <div className="entry-date">
                    最后更新：{noticeMode ? noticeData.updatedAt : diaryData.updatedAt}
                  </div>
                  <input
                    className="desk-diary-title-input"
                    type="text"
                    value={diaryTitleDraft}
                    placeholder={noticeMode ? "通知标题" : "日记标题"}
                    onChange={e => setDiaryTitleDraft(e.target.value)}
                  />
                  <textarea
                    className="desk-diary-body-input"
                    rows={noticeMode ? 5 : 8}
                    value={diaryBodyDraft}
                    placeholder={noticeMode ? "输入公告或通知内容..." : "写点什么..."}
                    onChange={e => setDiaryBodyDraft(e.target.value)}
                  />
                  <div className="desk-diary-actions">
                    <button type="button" className="ui-button" onClick={saveDiaryDraft}>
                      {noticeMode ? "更新通知" : "更新日记"}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="entry-date">
                    最后更新：{noticeMode ? noticeData.updatedAt : diaryData.updatedAt}
                  </div>
                  <h2>{noticeMode ? noticeData.title : diaryData.title}</h2>
                  <div className="prose desk-diary-prose">
                    {(noticeMode ? noticeData.body : diaryData.body).split(/\n{2,}/).map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                  </div>
                </>
              )}
            </div>
          </article>
        )}
      </dialog>
    </section>
  );
}
