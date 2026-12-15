import dollPeaceSticker from "../assets/stickers/doll-peace.png";

export type DeskItemId =
  | "album-primary"
  | "business-card"
  | "weather"
  | "album-secondary"
  | "vinyl"
  | "latest-article"
  | "album-tertiary"
  | "projects-index"
  | "schedule";

export interface DeskItemPlacement {
  /** 物件唯一标识 */
  id: DeskItemId;
  /** 是否在桌面显示（改为 false 即可一键隐藏该物件） */
  enabled: boolean;
  /** 12 列隐形桌面网格：起始列（1–12） */
  colStart: number;
  /** 12 列隐形桌面网格：所占列宽（1–12） */
  colSpan: number;
  /** 12 行纵向基准轨（每格约 42px）：起始行（1–12） */
  rowStart: number;
  /** 所占行数（默认 1） */
  rowSpan?: number;
  /** 基于网格锚点的微调偏移（px） */
  offsetX: number;
  offsetY: number;
  /** 克制微倾角度（度，范围建议 -1.8 ~ +1.5；移动端自动归零） */
  rotate: number;
  /** 桌面叠放层级 */
  zIndex: number;
  /** 若为相册样张，对应公开相册列表的索引（0=山野, 1=海岸, 2=日常） */
  albumIndex?: number;
}

export interface DeskStickerPlacement {
  /** 贴纸唯一标识 */
  id: string;
  /** 是否显示该贴纸 */
  enabled: boolean;
  /** 贴纸图片资源（将图片放入 src/assets/stickers/ 并在顶部 import 即可） */
  image: string | { src: string; width?: number; height?: number };
  /** 无障碍描述 */
  alt: string;
  /** 桌面端显示宽度（px），高度按原图比例自动缩放 */
  width: number;
  /** 12 列网格起始列（1–12）与列宽 */
  colStart: number;
  colSpan?: number;
  /** 12 行纵向基准轨起始行（1–12）与行高 */
  rowStart: number;
  rowSpan?: number;
  /** 像素级微调偏移（px）与倾斜角度（度） */
  offsetX: number;
  offsetY: number;
  rotate: number;
  /** 叠放层级 */
  zIndex: number;
}

/**
 * 【个人名片简介修改位置】
 * - 直接修改下方文字列即可更新首页名片上的 1–2 句简介；
 * - 若设为空字符串 ""，则自动读取 content/site.json 中 profile 的简介内容。
 */
export const DESK_BIO_OVERRIDE =
  "视觉设计与日常影像记录。工作台收着近期的设计实践、山海胶片样张与散步随笔。";

/**
 * 首页“设计师工作台” 12×12 中心锚点排布配置
 * - 个人名片（business-card）置于正中心（第 5–8 列、第 4–9 行）；
 * - 其余物件环绕名片错落分布，并预留余量空间供后续继续添加贴纸或新模块。
 */
export const DESK_LAYOUT: DeskItemPlacement[] = [
  // 正中心视觉锚点：个人介绍名片（水平第 5–8 列，垂直第 4–9 行居中）
  {
    id: "business-card",
    enabled: true,
    colStart: 5,
    colSpan: 4,
    rowStart: 4,
    rowSpan: 6,
    offsetX: 0,
    offsetY: 0,
    rotate: -0.3,
    zIndex: 6
  },
  // 正中上方：城市与天气小纸卡
  {
    id: "weather",
    enabled: true,
    colStart: 5,
    colSpan: 4,
    rowStart: 2,
    rowSpan: 2,
    offsetX: 0,
    offsetY: -4,
    rotate: 0.7,
    zIndex: 4
  },
  // 正中下方：半年档期窄条卡
  {
    id: "schedule",
    enabled: true,
    colStart: 4,
    colSpan: 5,
    rowStart: 10,
    rowSpan: 3,
    offsetX: 8,
    offsetY: 8,
    rotate: -0.4,
    zIndex: 4
  },
  // 左上：相册样张（山野）
  {
    id: "album-primary",
    enabled: true,
    albumIndex: 0,
    colStart: 1,
    colSpan: 4,
    rowStart: 1,
    rowSpan: 6,
    offsetX: 0,
    offsetY: 10,
    rotate: -1.3,
    zIndex: 2
  },
  // 左下：黑胶唱片
  {
    id: "vinyl",
    enabled: true,
    colStart: 1,
    colSpan: 3,
    rowStart: 8,
    rowSpan: 5,
    offsetX: 14,
    offsetY: -6,
    rotate: -1.0,
    zIndex: 3
  },
  // 右上：最新随笔书签卡
  {
    id: "latest-article",
    enabled: true,
    colStart: 9,
    colSpan: 4,
    rowStart: 2,
    rowSpan: 4,
    offsetX: 2,
    offsetY: -6,
    rotate: 0.7,
    zIndex: 4
  },
  // 右中：精选项目深炭索引卡
  {
    id: "projects-index",
    enabled: true,
    colStart: 9,
    colSpan: 4,
    rowStart: 6,
    rowSpan: 3,
    offsetX: -2,
    offsetY: 10,
    rotate: -0.5,
    zIndex: 3
  },

  // 其余相册默认关闭
  {
    id: "album-secondary",
    enabled: false,
    albumIndex: 1,
    colStart: 9,
    colSpan: 4,
    rowStart: 9,
    rowSpan: 4,
    offsetX: 0,
    offsetY: 0,
    rotate: 1.2,
    zIndex: 2
  },
  {
    id: "album-tertiary",
    enabled: false,
    albumIndex: 2,
    colStart: 9,
    colSpan: 4,
    rowStart: 9,
    rowSpan: 4,
    offsetX: 0,
    offsetY: 0,
    rotate: -1.1,
    zIndex: 2
  }
];

/**
 * 【桌面贴纸 / 摆件列表】
 * 后续想继续加新贴纸或小摆件，只需把透明 PNG 放进 src/assets/stickers/，在此数组新增一项即可；
 * 改 width 调大小，改 colStart / rowStart / offsetX / offsetY / rotate 调位置与角度。
 */
export const DESK_STICKERS: DeskStickerPlacement[] = [
  {
    id: "sticker-doll-peace",
    enabled: true,
    image: dollPeaceSticker,
    alt: "小熊帽角色贴纸",
    width: 116,
    colStart: 9,
    colSpan: 2,
    rowStart: 9,
    rowSpan: 4,
    offsetX: 12,
    offsetY: -2,
    rotate: 3.5,
    zIndex: 5
  }
];
