# V2.2 架构与本地运行

更新于 2026-12-07。继续使用 npm Workspaces、Astro、React、Node 与文件内容库。实现说明不代替运行验收；结果见 [测试计划](TEST_PLAN.md) 和 [任务状态](TASK_STATUS.md)。

## 工作区与数据流

```text
apps/site/          Astro 静态前台、React 组件与样式
apps/admin/         React + Vite 本地工作台
apps/local-server/  Node 管理 API、上传与地区数据
packages/shared/    Zod Schema、读取、迁移及公开过滤
content/            JSON、Markdown、媒体和忽略的 .local 状态
scripts/            联合启动、产物校验、地区数据构建
```

`@folio/shared/server` 读取并校验内容。公开页面使用 `loadPublicContent()`，后台使用完整 `loadContent()`；前后台预览共用组件和 Schema。歌曲/专辑、相册/照片在界面归并后仍使用合理模型，不建立重复内容来源。Astro 只构建公开页面与实际引用媒体，管理应用、Node 写入服务、地区库和 `.local` 备份/草稿不进入公开产物。

## 本地服务

| 服务 | 地址 | 命令 |
| --- | --- | --- |
| Astro 前台 | `http://127.0.0.1:4321/` | `npm run dev` |
| Vite 工作台 | `http://127.0.0.1:4311/` | `npm run dev:admin` |
| Node API | `http://127.0.0.1:4310/` | 随管理命令启动 |

管理脚本在同一 Node 进程启动 API 和工作台，不启动前台；两个命令分别保留终端。Windows 可用 `启动管理后台.bat`。`npm ci` 复现依赖，`check`、`test`、`build`、`verify:dist`、`build:admin` 分别验证类型、测试、前台构建、公开产物及后台构建。Node 接口修改须重启管理服务，前端支持热更新。

## 后台与接口

导航分内容管理、个人信息、网站设置。多对象内容采用列表及统一 `EditorDialog`，大表单内部滚动，保存失败保留草稿；复杂画布和单份设置保留合理专用界面。旧 `photos/musicAlbums/headings/components` 内部 ID 保留兼容，菜单与旧 hash 分别归入 `albums/music/layout/appearance`，后两者包含标题和组件显示子区。

入口检查本机 Host/Origin，写入要求 JSON 与 `X-Folio-Admin: 1`。此标识不是秘密认证令牌。通用保存比较原值，过期返回409；媒体与引用仍经校验。

| 接口 | 契约或用途 |
| --- | --- |
| `GET /api/health`、`summary` | 健康及管理摘要 |
| `GET /api/modules/<id>` | `{ id, records }`，保留内部模块兼容 |
| `PUT /api/editor/<id>` | `{ records, expected }` 单模块版本检查 |
| `GET/PUT /api/editor/music-library` | 读取 music/musicAlbums；PUT 另带同结构 expected，统一提交两表及关联 |
| `POST /api/editor/music-metadata` | `{ filename }`，读可用标签、真实时长和内嵌封面，缺失项不伪造 |
| `GET/PUT /api/editor/playlists` | 已停用并返回410；历史文件保留 |
| `GET/POST /api/albums` | 相册库及 action 写入，含自动关联当前册的 uploadMany |
| `GET /api/albums/media/<photoId>` | 本地照片预览 |
| `PUT /api/editor/schedule-window` | `{ schedule, experience, expectedSchedule, expectedExperience }`，状态与窗口一起保存 |
| `GET/PUT /api/editor/board-draft` | 独立 `{ notes, board }` 草稿 |
| `PUT /api/editor/board-layout` | 完整便签/画布、旧版本及整理后的层序 |
| `PUT /api/headings/<id>` | 标题设置，管理入口归入布局 |
| `POST /api/editor/upload` | `{ kind, filename, base64 }`，真实格式校验 |
| `GET /api/editor/media/<filename>` | 本地媒体预览，与公开枚举分开 |
| `GET /api/editor/preview-content` | 经发布过滤的共用预览数据 |
| `GET /api/editor/china-regions` | 本地三级地区快照 |
| `GET /api/editor/cities?name=...` | 原 Open-Meteo 海外搜索 |

JSON 通过串行队列和临时文件替换。音乐整库先校验两表及引用、媒体、已知试听边界，再比较完整旧库；专辑写失败时恢复原歌曲库。排期比较旧排期/体验，第二文件失败恢复旧排期。画布同样有第二步失败回滚。这些不是数据库事务，进程中断或回滚失败仍须检查文件。

相册与照片在同一 JSON 提交，批量图片先全部验证，失败清理本次新资源。文章/项目保留原 Markdown 文件名，`order` 优先于日期排序；集合写入不承诺跨文件事务。上传与对象保存分开，取消编辑不发布未引用资源，也不自动删除原文件。

## 首页、简介与导航

`Profile.astro`、`IntroLivePreview` 共用 profile、头像形状与完整简介。`HomeIntro` 管理 intro/selecting/transitioning/entered；同一头像/姓名经 Flip 归位，封面副本飞向 `[data-mini-cover]`，完成/中断/卸载清理。静音入口 portal 到页面底部，后台预览留在容器内；会话标志仍为 `folio.intro.entered.v21`。

`Telegram` 替换 Collaborators，按词和组合字素分段、测量实际行，在完整布局中用词层水平位移和字层 yPercent/opacity 表现关键词压紧、小词展开、标点落入。字体就绪、窗口变化、系统减少动态效果和卸载处理待播与全文恢复。旧 `motion.collaborators` 兼容到 telegram 后移除。

`HeaderMotion` 监听滚动方向、顶边指针、悬停、焦点和展开控件，以 transform 收起并保留占位；播放器 `aria-expanded` 提供保护。配置来自 `experience.navigation`，不新增 Headroom 依赖。`appearance.maxWidth` 经 body 的统一 `--measure` 作用于导航和内容。

## 试听、唯一队列与元数据

`getMusicStore()` 创建一个前台 Audio，`useMusic(tracks, { config, preview, mediaBase })` 订阅。Header、唱片架、浮窗、组件页共享实例。收起或解除界面订阅不暂停正式播放；Astro ClientRouter 保留运行上下文支持栏目间连续播放，刷新或关闭标签页不保证续播。

首次选择调用 `auditionAlbum()`，对已有本地音频定位片段，同一个 Audio 保证互斥；时间到或 ended 只停止试听，不进入或轮换。换片、静音/滚动进入、卸载终止试听。二次选择调用 `album()` 停止片段，从专辑默认/有效歌曲从头正式播放，后续仍使用全部公开歌曲队列，专辑不是分类。

`MusicPlayer` 不再接收 playlists，Elastic Slider 控制真实 seek/volume，Animated List 对应统一队列；有效歌词自动显示并局部滚动，无歌词不生成区域。官方 iframe 受限来源并使用平台控件，不伪造外部片段或进度能力。

`PlayerSettings` 使用相同组件和独立可释放 preview Audio，避免影响访客状态；欢迎预览只演示进入，歌曲编辑可试听片段。新增 `music-metadata@13.0.5` 仅用于管理服务，读取标签、真实时长和内嵌图，不进入前台。

## 相册、画布及排期

`AlbumPhotos → PhotoStack → ReactBitsCardSwap` 前后台共用，完整队列不受可见层数截断，边界按偏移和透视计算。单卡保留悬停不轮换，多卡独立拖甩/展开/轮换，点击查看与拖动分离。

`BoardCanvas` 及共享 board.ts 处理实际旋转边界、坐标及层序，新建/拖动置顶，保存通过 normalizeBoardLayers 整理连续 z；访客仅改本页内存。

`AvailabilityStrip`、planner.ts、ScheduleEditor 共用六个月模型。startMonth 省略时按上海本月滚动，设置后按真实年月连续六个月；后台点色条编辑，公开端只展示状态，旧任务文字留本地。

## 地区、媒体与安全边界

AreaCity `2025.251231.260403` 公开三级快照说明采集于2026-04-03，整理为3635条/34省级，其中378条无坐标保留null。源 GCJ-02 中心点按 MIT coordtransform 转近似WGS84，仅供城市天气，不作测绘。海外保留在线搜索；来源、缺失与复现见[数据说明](../apps/local-server/src/data/README.md)。

天气按管理员坐标请求 Open-Meteo，15分钟缓存/更新、可见时刷新、8秒超时；失败使用有效缓存或不可用状态，不读取访客IP/定位。保留署名，免费托管API限非商业和额度，与数据CC BY 4.0不同，见[条款](https://open-meteo.com/en/terms)。

媒体只存安全文件名，兼容根目录与分类目录。同内容音频按SHA-256复用，元数据封面按处理后图像hash复用，其他上传保留UUID。公开枚举包括公开社交图标/二维码，不含旧横幅字段、隐藏联系方式和未引用上传。开发媒体有Content-Length及单段Range供音频定位。

旧资料、体验、专辑及精确默认参数兼容读取不自动落盘，损坏文件报错；布局读取标记22，旧默认photoLimit3→4，自定义栏目顺序保留。Card Swap version22精确迁移旧默认，保留新版手工值。详细规则见[数据模型](DATA_SCHEMA.md)。

沿用GSAP 3.15.1（Standard）、React Bits（MIT+Commons Clause）、Codrops Telegram/Uiverse（MIT）、Lucide（ISC/Feather MIT）、Simple Icons子集（CC0）。新增music-metadata13.0.5（MIT）只在local-server；AreaCity/转换声明留数据目录，没有新增数据库、存储或播放框架。

管理服务仅回环且信任本机操作者，不是公网认证后台。`.env`、`.local`忽略提交；公开仓库源码/历史不受发布状态保护。本轮只处理V2.2，不自动推送或部署。

## GitHub Pages

以下为第一阶段保留的部署配置说明。本轮没有执行远端推送、同步或生产部署，第二阶段编辑器只保存本地内容；GitHub 同步和发布处理器留给第三阶段接入。

将本地仓库关联到自己的 GitHub 仓库，推送 `main`，在仓库的 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。可以再次推送提交或在 Actions 中手动运行 **Deploy public site**。工作流依次安装锁定依赖、类型检查、测试、构建、校验并上传 `apps/site/dist/`，随后部署到 `github-pages` 环境。

工作流从 `actions/configure-pages` 读取实际域名和路径，作为 `SITE_URL`、`BASE_PATH` 传入 Astro。以 `owner.github.io` 作为仓库名时通常使用根路径，普通项目仓库通常使用 `/仓库名`。Pages 自动使用 Actions 的短期凭据；项目源文件无需填写 Token。实际公网地址以 Actions 部署结果为准。[Astro 部署指南](https://docs.astro.build/en/guides/deploy/github/) · [GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

在 PowerShell 中可模拟项目子路径。请在同一个终端完成构建及校验，完成后清除临时环境变量并再次构建，即恢复本地根路径产物。

```powershell
$env:SITE_URL = 'https://example.github.io'
$env:BASE_PATH = '/field-notes'
npm run build
npm run verify:dist
Remove-Item Env:SITE_URL, Env:BASE_PATH
npm run build
```
