# 第二阶段交付清单

交付日期：2026-12-02。范围为可复用功能组件、独立本地管理后台、数据接口及组件验证。第一阶段首页视觉与既有功能保留，未进入第三阶段，未推送GitHub或发布网站。

## 实际完成的功能

| 模块 | 实现与入口 |
| --- | --- |
| 半年排期 | 以上海时区自动滚动六个月，独立上下半月；前台只有月份和双色段，灰段无提示；后台`#schedule`支持批量选择、设置、保存和实时预览 |
| 灵感板 | 文字、图片/多图与独立磁贴，自由坐标、尺寸、旋转、图层、形状和文字样式；阅读/图片窗口；访客磁贴交互不持久化；后台`#notes`提供三栏画布、指针手柄、属性、草稿、预览、撤销重做 |
| 多相册Card Swap | 每册独立队列、自动/点击/手势轮换、参数、透视；同册沉浸查看、放大、前后；后台`#albums`管理相册、照片、封面、顺序、状态、说明和参数 |
| 音乐 | 顶部迷你与`/music/`唱片机页面，共享单Audio；播放暂停、前后曲、时间进度、音量、随机、循环、同步歌词；后台`#music`管理歌曲、封面、合法音频、LRC及播放列表，支持官方嵌入配置 |
| 天气 | 后台`#weather`搜索并选择城市或设置坐标；前台自动请求当前天气，15分钟缓存与定时更新、对应动画、失败降级，不使用访客IP或定位 |
| 网站背景 | 后台`#background`独立开关、圆环/微点/细线、强度、速度、预览、保存、恢复默认；减少动态效果时关闭，不改变灵感板背景 |
| 独立后台 | 左导航、右编辑区；个人资料、社交链接、文章、项目、栏目布局、主题与站名、组件配置及既有板块标题均独立管理。公开导航不提供后台入口 |

## 预览与启动

在项目根目录两个终端分别运行`npm run dev`与`npm run dev:admin`。已有依赖可直接启动，重新安装使用`npm ci`。Windows也可双击`启动管理后台.bat`启动后台。

| 地址 | 用途 |
| --- | --- |
| http://127.0.0.1:4321/ | 第一阶段布局上的已有组件交互 |
| http://127.0.0.1:4321/components/ | 排期、画布、相册、音乐、天气、背景的独立预览 |
| http://127.0.0.1:4321/music/ | 完整音乐页 |
| http://127.0.0.1:4311/ | 本地管理后台 |
| http://127.0.0.1:4310/api/health | 本机API健康检查 |

保存写入本地JSON、Markdown和媒体，刷新开发预览查看；线上静态内容需要后续重新构建与授权发布。不要单独用静态服务器托管后台来替代Node API。

## 组件与数据调用

- `Planner.astro`与排期后台共用`AvailabilityStrip`和上海时区月份计算；两端读取同一`schedule.json`，公开端过滤历史任务文字。
- `Pinboard.astro`、组件页、`BoardEditor`共用`BoardCanvas`与`board.ts`几何/历史函数。便签增加shape、fontFamily、fontSize、fontWeight、lineHeight、textAlign，图片增加images/imageRatio，磁贴增加motion；placement保持百分比中心及设计像素尺寸，保留0.75显示比例。
- 首页、照片页、组件页共用`AlbumPhotos`与`PhotoStack`；`Album.cardSwap`配置宽高、间距、垂直偏移、深度、倾斜、可见层数、间隔、速度和自动轮换；`Photo.description`与册内顺序共用原相册库。
- 迷你与完整`MusicPlayer`通过`music-store.ts`订阅单个`MusicStore`。`Track`新增album/source/embedUrl，旧文件音频兼容；文件来源要求audio，官方来源要求白名单embedUrl，两者互斥。`playlists.json`保存`{id,name,trackIds}`数组，缺失文件按旧版无列表迁移读取，公开列表移除未公开曲目的引用。
- `WeatherWidget`读取城市与latitude/longitude，真实天气不以旧静态condition/temperatureC冒充；`Background.effects`保存enabled/type/intensity/speed，两种背景独立。
- 新媒体写入`content/media/images/`、`audio/`、`lyrics/`；共享解析器兼容原根目录，JSON和公开URL继续使用单文件名。只构建公开引用的媒体，不复制整个content目录。

完整字段、范围及兼容规则见[数据结构](DATA_SCHEMA.md)，组件调用和保存方式见[架构](ARCHITECTURE.md)。

## 本地管理接口

| 接口 | 用途 |
| --- | --- |
| `GET /api/modules/<id>` | 读取原始模块 |
| `PUT /api/editor/<id>` | `{records,expected}`校验与版本比较后保存模块 |
| `PUT /api/editor/board-layout` | `{notes,board,expectedNotes,expectedComponents}`，同时检查两份版本；第二次写入失败时回滚便签 |
| `GET/PUT /api/editor/board-draft` | `null`或`{notes,board}`；保存到忽略提交的`content/.local/`，不影响正式布局 |
| `POST /api/editor/upload` | `{kind,filename,base64}`，校验类型、大小与图片/音频签名，返回生成文件名 |
| `GET /api/editor/media/<filename>` | 本地媒体预览 |
| `GET/PUT /api/editor/playlists` | 播放列表读取、版本与歌曲引用校验 |
| `GET /api/editor/cities?name=...` | 查询固定天气服务的城市候选 |
| `GET/POST /api/albums` | 继续复用既有相册命令，增加照片更新/删除与每册参数 |

所有管理服务只监听127.0.0.1。服务器检查Host/Origin，写操作要求JSON及`X-Folio-Admin: 1`，不在公开产物中部署API。没有硬编码Token、管理凭据或天气密钥。灵感板`onPublish`回调只是第三阶段扩展点，未连接时按钮禁用。

## 新增和修改的文件

本轮开始时工作区已有未提交的第一阶段改动，以下列出本阶段涉及文件，不将此前改动或删除算成本阶段成果。

| 范围 | 本阶段新增 |
| --- | --- |
| 共享模型与逻辑 | `packages/shared/src/board.ts`、`card-swap.ts`、`music.ts`、`weather.ts` |
| 前台组件 | `apps/site/src/components/BoardCanvas.tsx`、`MusicPlayer.tsx`、`WeatherWidget.tsx`、`BackgroundEffects.tsx`、Card Swap来源许可证 |
| 前台状态/页面/样式 | `src/lib/music-state.ts`、`music-store.ts`；`src/pages/music.astro`、`components.astro`；`src/styles/board.css`、`music.css`、`weather.css`、`background-effects.css` |
| 后台 | `apps/admin/src/BoardEditor.tsx`、`MusicEditor.tsx`、`ScheduleEditor.tsx`、`SettingsEditors.tsx`、`ContentEditor.tsx`、`editor-api.ts`及board-editor/music-editor/editor样式 |
| 本机服务 | `apps/local-server/src/editor-api.ts`、`editor-store.ts` |
| 测试 | `apps/local-server/tests/editor.test.ts`；`apps/site/tests/board.test.ts`、`card-swap.test.ts`、`music.test.ts`、`weather.test.ts` |
| 数据/交付 | `content/playlists.json`（初始空列表）、三个分类媒体目录占位、本文 |

本阶段修改：

- `packages/shared/src/schema.ts`、`server.ts`：类型、读取、过滤、媒体目录兼容。
- `apps/site/src/components/Header.astro`、`Profile.astro`、`Pinboard.astro`、`AlbumPhotos.tsx`、`PhotoStack.tsx`，`layouts/Shell.astro`和`styles/albums.css`：原位置复用新交互、客户端路由、相册查看。
- `apps/site/src/pages/media/[file].ts`与`tests/dev-media.test.ts`：公开状态检查继续保留，增加文件长度和Range支持、目录兼容及回归检查。
- `apps/admin/src/App.tsx`、`styles.css`、`Albums.tsx`、`albums.css`：独立管理页面与相册扩展。
- `apps/local-server/src/server.ts`、`album-api.ts`、`album-store.ts`、`tests/albums.test.ts`：挂载接口、图片目录和相册命令。
- `scripts/verify-dist.ts`、`.gitignore`、`README.md`、七份要求更新的项目文档；`content/site.json`加入城市坐标和默认关闭动效。浏览器保存检查重写了notes/music/schedule的JSON格式，原示例内容保留。
- `apps/local-server/package.json`、锁文件：为Markdown保存显式声明项目已安装的gray-matter。没有引入新库、动画依赖、付费数据库或存储服务。

## 检查结果

| 检查 | 结果 |
| --- | --- |
| TypeScript/Astro | `npm run check`通过，35文件0错误/警告/提示 |
| 独立组件和接口 | 37项通过，0失败 |
| 前台构建 | 通过，11个HTML页面 |
| 产物与引用校验 | 通过，7个公开媒体及全部HTML本地资源链接 |
| 后台构建 | 通过；两条Zod依赖注释处理提示 |
| 浏览器基本交互 | 排期批量、草稿与布局、真实拖放/缩放/旋转、册内查看/甩动、音频进度和跨页状态、天气城市查询、背景参数与保存已执行 |

测试方法、各文件覆盖与真实观察见[测试记录](TEST_PLAN.md)。

## 未执行事项与第三阶段清单

官方iframe使用平台自身控件，无法安全跨域接管其播放进度；仍需用站主实际曲目检查平台网络、地区和登录条件。上传音频不受此跨域限制。天气外部服务不可用时使用标记的缓存或不可用提示，不能保证第三方服务持续在线。

本地文件替换与版本检查不等同于数据库事务，音乐与播放列表仍是分步保存；多模块最终协调、GitHub同步和完整发布流程留第三阶段。公开静态站没有远程管理认证系统。

后续按顺序处理全页面最终数据联动、统一预览/发布前校验、GitHub同步发布处理器、真实内容整站验收。生产部署、完整端到端、完整手机端适配和全面视觉优化按原计划后续安排。本阶段结束，等待站主检查，不自动继续。
