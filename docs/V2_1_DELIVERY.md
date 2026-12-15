# V2.1 交付与使用说明

2026-12-03。本轮在原项目中完成沉浸式首页、播放器和交互组件及后台同步改造，保留当前站主资料、上传媒体、五件灵感板物品和既有内容。已完成下述本地检查，等待站主检查实际效果；未推送 GitHub、未发布网站，开发在 V2.1 停止。

## 1. 完成清单

- 同一首页内的欢迎状态、实体唱片侧脊、两次选择播放、静音及自然滚动进入。
- 原头像及姓名 DOM 的 GSAP Flip 过渡，选中封面飞入顶部播放器；默认主过渡 2 秒。
- 支持中文和组合字符的 Collaborators 多人打字及按视野触发的板块入场。
- 约 350 px 音乐浮窗、实际 Elastic Slider 和 Animated List，共享本地音频状态。
- Flat Card Swap、全部便签类型的访客临时拖动、太阳/月亮主题按钮。
- 首页默认顺序调整、轻量月份卡片及默认 6 px 状态条。
- 对应后台配置、音乐专辑管理、实际组件预览、兼容读取及保存。
- 七份项目文档、README、验收记录和本说明同步更新。

## 2. 前台行为

欢迎和正常介绍复用吉三吉 / Day Miyoshi 当前头像与姓名。第一次选择专辑只展示封面，第二次点击同一专辑或播放按钮才启动音频并进入。静音或下滚不会自动播放。状态为 intro、selecting、transitioning、entered，默认每标签页会话一次；再次查看可新开标签页，或在后台改为每次进入显示。

头像和整组姓名通过同一 DOM 归位，封面使用一次性的视觉副本飞入迷你封面。动画完成、调整视口、减少动态效果或卸载时清除临时样式和封面，避免留下隐藏的社交、天气和排期。静音入口固定在页面底部，不需要滚动到唱片架底部才能触达。跳过开场时仍按独立设置显示资料入场；系统减少动态效果时直接显示完整内容。

简介使用三个不同颜色的协同光标，按实际排版测量行，使用字符分段保留中文、标点、英文与组合字符。首页保持自然滚动，依次为个人介绍（内嵌排期）、灵感板、照片、文章。没有整屏吸附或额外资料首屏，常规内容仍以 1200 px 为上限。

顶部入口下方展开紧凑音乐窗口，重复点击、外部点击、Esc 或关闭按钮均可收起，收起不暂停本地音频。进度和音量绑定真实 Audio，曲库、专辑、播放列表及迷你播放器共用状态。歌词按需展开，缺少旧曲目时长时显示 `--:--`，读取真实元数据后更新。官方 iframe 使用平台自己的控件。

照片保留拍立得白边与册名，使用 Flat 参数：cardDistance 0、verticalDistance 0、perspective 75、skewAmount 0、cardRadius 1、delay 4000。各册独立自动轮换、甩动与暂停，离开视野或切到后台时暂停；没有旧版下方控制条和计数，查看窗口内的册内上一张/下一张继续保留。

文字、图片、磁贴均可访客拖动，超过距离阈值才抑制点击，并按旋转后的实际尺寸限制边界；移动不写入正式布局，刷新恢复。指针捕获和 pointerId 隔离避免外部释放或第二指干扰。主题首次跟随系统，手动偏好持久化；右键、长按或键盘向下键打开外观设置，可恢复跟随系统。

## 3. 后台同步

| 入口 | 管理内容 |
| --- | --- |
| 开场与交互动效 → 首页开场 | 显隐、头像尺寸、布局、唱片架、静音文案、时长与重复规则，复用真实资料预览 |
| 开场与交互动效 → 悬浮播放器 | 宽度、封面、列表高度、圆角、弹性参数、队列样式、默认音量、随机与循环 |
| 开场与交互动效 → 分组动效 | intro、avatar、name、album、collaborators、social、weather、schedule、board、photos、articles、player 共 12 组，启用、速度、强度、延迟和适用组的重复参数 |
| 开场与交互动效 → 访客互动 / 排期外观 | 总开关及三种物品权限；月份背景、状态条厚度和间距，使用实际组件预览 |
| 音乐专辑 | 新建、编辑、排序、删除，封面上传、侧脊颜色/文字、已有歌曲顺序和默认曲目、发布状态及唱片架显隐 |
| 音乐和歌词 | 保留歌曲、合法音频、官方嵌入、歌词和原播放列表管理 |
| 相册管理 / 自由展示 / 半年排期 | 新 Card Swap 实际预览和参数；原画布编辑、草稿与撤销重做；原半月状态与批量设置 |

后台预览读取同一组件与草稿配置。后台播放器拥有单独的预览 Audio，关闭预览时释放，不改变访客播放器。保存使用原值比较拒绝过期写入，非法媒体、重复标识、损坏的专辑歌曲或默认曲目引用会报错。被专辑或播放列表引用的歌曲不能直接删除。

## 4. 新增、重做及删除组件

新增 `HomeIntro`、`RecordShelf`、`Collaborators`、`HomeScrollMotion`、`ThemeToggle`，以及共享动效、主题状态和体验配置模块。新增管理组件 `ExperienceEditor`、`IntroSettings`、`MotionSettings`、`PlayerSettings`、`MusicAlbumsEditor`。

重做 `MusicPlayer`，接入上游 `ElasticSlider` / `AnimatedList`；`PhotoStack` 接入上游 `ReactBitsCardSwap`，保留现有照片内容适配层。`AvailabilityStrip` 与后台共用排期样式。`BoardCanvas` 扩展当前访客拖动，不另建第二套画布数据。

删除 `apps/site/src/pages/music.astro` 及其入口、大型唱片机布局、旧相册下方控制条；移除已无作用的全局默认主题管理项，访客主题由实际系统/手动偏好决定。原主题字段仅为旧内容兼容保留，不恢复旧选择器。

## 5. 依赖与来源

唯一新增运行依赖为 **GSAP 3.15.1**，供前台与后台的 Flip、ScrollTrigger 和动效预览使用，遵循 GSAP Standard License。未新增平滑滚动框架或音频状态框架。

| 来源 | 用途及许可 |
| --- | --- |
| [React Bits](https://github.com/DavidHDev/react-bits) | 实际 CardSwap、ElasticSlider、AnimatedList 源码适配；当前上游为 MIT + Commons Clause，不能简写为无附加条款的 MIT。完整声明保留在组件目录及 `reactbits/REACT_BITS_LICENSE.md` |
| [Codrops TextCharacterAnimations](https://github.com/codrops/TextCharacterAnimations) | Collaborators variation 11 的协同光标参考，按当前中文内容和行测量适配；MIT 声明见 `immersive-LICENSE.txt` |
| [Venus UI](https://github.com/Armaan42/venusui)、[interactive-ep-visualizer](https://github.com/tiago4vita/interactive-ep-visualizer) | 侧脊实体唱片架与专辑选择交互参考，按本站音乐专辑数据改造；MIT 声明保留 |
| [Uiverse / aymenthedeveloper](https://uiverse.io/aymenthedeveloper/polite-elephant-80) | 太阳/月亮图形与形变按钮适配；绑定真实主题，保留作者及 MIT 声明 |

组件适配去掉演示数据，使用既有 Lucide 图标；动画插值限制为 transform / opacity，普通过渡与反馈遵守原时长预算，主首页过渡使用本轮明确要求的较长时间线。

## 6. 主要涉及文件

- `apps/site/src/components/`：上述首页、音乐、主题、照片组件及 `BoardCanvas.tsx`、`Profile.astro`、`Header.astro`、`Pinboard.astro`、`AvailabilityStrip.tsx`。
- `apps/site/src/lib/`：`home-intro-state.ts`、`entrance-motion.ts`、`music-store.ts`、`theme-preference.ts`。
- `apps/site/src/styles/`：`immersive-home.css`、`music.css`、`react-bits-card-swap.css`、`theme-toggle.css`、`planner.css`、相关画布及全局样式。
- `apps/site/src/pages/index.astro`、`components.astro`、`layouts/Shell.astro`；删除音乐路由。
- `apps/admin/src/`：新增体验/专辑/动效设置组件及其样式；对应 `App.tsx`、原音乐、相册、排期和画布管理预览。
- `packages/shared/src/experience.ts`、`music-albums.ts`、`schema.ts`、`server.ts`、`card-swap.ts`、`board.ts`。
- `apps/local-server/src/contracts.ts`、`server.ts`、`editor-store.ts`、`editor-api.ts`。
- 两个工作区 `package.json`、根 `package-lock.json`、`scripts/verify-dist.ts`；新增或补充对应测试。
- `content/experience.json`、`music-albums.json`、`site.json` 的默认布局版本；本次未用示例重置其他用户内容。
- `docs/` 七份项目文档、本文及 `README.md`。此前阶段尚未提交的其他工作区改动未被重置。

## 7. 数据变化与兼容

`music-albums.json` 独立保存专辑，引用 `music.json` 的 trackIds，不复制音频。保存 name、artist、cover、spineColor、spineText、defaultTrackId、showInShelf 及发布状态。缺失文件时按旧曲目的专辑名和歌手确定性分组，优先选择公开曲目的封面与默认歌曲；已有文件不覆盖。

`experience.json` 集中保存 intro、player、motion、pinboard、schedule。旧文件缺失字段时由 Schema 的明确默认设置兼容读取；已有配置保留，不允许任意 JavaScript。

布局 `version: 21` 仅将完全等于旧默认的 profile/schedule/board/articles/photos 迁移为 profile/schedule/board/photos/articles，其他自定义顺序保留；今后管理员修改不会反复被默认顺序覆盖。Card Swap 也只迁移整组旧默认，手动设置保留。媒体继续使用安全文件名，兼容旧根目录和分类上传目录，公开构建只导出实际公开引用的文件。

## 8. 实际检查结果

- `npm test`：**55/55 通过**，local-server 18、site 30、shared 7。
- `npm run check`：通过，Astro **49 文件，0 错误、0 警告、0 提示**。
- 前后台构建通过；根路径、`/field-notes` 项目子路径及恢复根路径后的产物校验均为 **10 HTML、8 个公开媒体文件**，站内引用有效。
- 后台构建有两条 Zod 注释位置提示及约 **600.53 kB** 主 JS 体积提示，均未阻断。没有把这些构建提示记为零警告。
- 浏览器验证选择/播放/静音、共享封面与 Audio、实际 12 秒音频的定位和音量、收起后继续播放、主题切换及恢复系统、后台参数预览保存、文字/图片拖动与点击阅读/刷新复位、Card Swap 甩动和册内查看。
- 1280×721 视口下，静音入口在首屏可触达，点击后 scrollY 仍为 0；最终为 entered、单头像、无封面副本，社交/天气/六个月份均完整显示，静音没有播放。播放过渡中调整视口后，同样恢复完整资料并清除副本。
- 实际新增验收专辑、上传封面、关联已有歌曲并保存后，唱片架出现第二张专辑；关闭唱片架显示并保存后只剩原专辑。验收记录和上传封面已精确移除，副本留在忽略的 `content/.local/backups/v21-20261203/`，不进入公开产物。
- 重启管理服务后，**9 份 JSON 的 SHA-256 与重启前完全一致**；API 正常，开场开启、浮窗 350 px、状态条 6 px，音乐专辑恢复为 1 张。首页 HTTP 200，删除的音乐路由及临时封面均为 404。最终检查的前后台页面没有 JavaScript 错误。

逐测试文件和操作证据见 [TEST_PLAN.md](TEST_PLAN.md)。以上不替代站主对最终效果的确认。

## 9. 本地启动与检查

在 `G:\GPT项目\最终项目` 打开两个终端，分别运行：

```powershell
npm run dev
```

```powershell
npm run dev:admin
```

- 前台 [http://127.0.0.1:4321/](http://127.0.0.1:4321/)
- 后台 [http://127.0.0.1:4311/](http://127.0.0.1:4311/)
- 后台体验设置 [#experience](http://127.0.0.1:4311/#experience)，专辑管理 [#musicAlbums](http://127.0.0.1:4311/#musicAlbums)
- 管理 API [健康检查](http://127.0.0.1:4310/api/health)，只供本机工作台使用。

当前前台与管理服务均已保持运行。后台保存写入本机文件；开发前台刷新后读取。更改 Node 接口需要重启管理服务，前端代码支持热更新。Windows 也可使用根目录 `启动管理后台.bat`；该脚本不代替单独启动前台。

## 10. 限制与尚未执行范围

- 未进行生产发布、GitHub 推送、第三阶段、完整手机端适配或完整设备/浏览器矩阵。
- 不能把本地 55 项检查等同于所有设备上的帧率保证；没有进行性能基准或每一种速度/延迟组合的视觉计时。
- 官方 iframe 受平台网络、地区、账户及自身控件限制，未用站主真实平台曲目和账户完成外部播放验收。
- 本地后台没有公网账号认证，不能直接公开部署。保存不会自动更新已部署网站；跨模块保存不等同于数据库事务。
- draft/hidden 控制公开站点输出，不能隐藏公开 Git 仓库中的源码和历史。旧曲目尚未读取到的真实时长保持未知，不补造数字。

等待站主检查实际效果后再按新指示继续。
