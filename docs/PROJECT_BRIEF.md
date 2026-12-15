# 第二阶段补充 V2.2 · 项目说明

更新于 2026-12-07。网站继续使用现有 Astro 前台、React 本地工作台、Node 管理 API 与文件内容库。本轮修正前台交互、归并后台操作和简化视觉，不重新初始化项目、不替换技术栈，也不以历史示例覆盖站主当前资料及媒体。

本文件中的 V2.2 规则覆盖旧版首次唱片不试听、多播放列表、Flat 零间距、Collaborators 简介和 1200 px 版心等冲突要求。这里记录实现结构；实际运行结果与未验证边界以 [测试计划](TEST_PLAN.md) 和 [任务状态](TASK_STATUS.md) 为准，等待站主检查整体效果。

## 公开体验

| 模块 | V2.2 行为 |
| --- | --- |
| 同页欢迎与个人介绍 | 欢迎和正常资料共用头像、姓名及配置。头像支持圆形、方形和圆角方形，原始图片保留；进入时通过同一 DOM 的 Flip 归位，不再出现重复资料首屏 |
| 唱片试听 | 第一次选择展示封面及抽出唱片，并试听所选专辑设置的本地音频片段；停留欢迎。切换专辑停止前一片段，片段结束不自动进入。试听禁用、无可用本地歌曲或外部来源不支持时，不伪造试听 |
| 正式进入 | 第二次点击已选唱片或播放按钮停止试听，从专辑默认歌曲开始正式播放并进入；选中封面衔接顶部迷你播放器。静音、下滚进入也停止试听，且不授权正式自动播放 |
| 个人简介 | 统一为可自由换行的完整简介，整体使用 Codrops 第 03 种 Telegram：关键词压紧出现，再展开补入小词，最后标点落入。支持中文、标点和组合字符，移除多人彩色光标 |
| 顶部导航 | 仅保留 Day Miyoshi. 文字标识、四项主导航、音乐和主题入口。向下滚动收起，靠近顶部或向上滚动展开；导航悬停、键盘焦点及打开的播放器保护展开状态，不通过收起改变页面占位 |
| 悬浮音乐 | 保留 Elastic Slider、Animated List 与紧凑浮窗。全部公开歌曲按统一歌曲顺序组成唯一队列，不显示歌单/专辑分类下拉；有有效歌词自动显示并同步滚动，无歌词不显示区域、按钮或占位 |
| 灵感板 | 保留自由坐标、点阵底色和各物品质感。三类物品均可临时拖动，开始拖动自动置顶，松手后保持本页层序；刷新恢复管理员保存的布局 |
| 照片 | 多相册并排及拍立得外观保留，后卡向右上形成可见阶梯。单卡保留悬停反馈，多卡支持展开、视差、拖甩和独立轮换。无标题不补文字；移除右下角放大图标，直接点击查看 |
| 排期 | 简介下单行六个月。默认从上海时区本月开始，管理员可调整起始年月，六张卡片始终连续。红、绿提示忙碌/空闲，灰色不提示，不公开历史任务文字 |
| 社交与天气 | 扩展国内平台、账号复制、二维码及自定义图标；只输出公开联系方式。天气由管理员指定城市，支持国内三级选择和海外搜索，不读取访客定位 |

首页默认顺序继续为个人介绍（内嵌排期）、灵感板、照片、文章，保留原生自然滚动。导航与各公开内容区共用 `appearance.maxWidth`，初始为 1100 px；背景可以铺满视口，画布自身设计坐标尺寸不因版心收窄而重置。文章保持左图右标题及日期的单列阅读入口，项目保持开放式布局。主题继续使用真实状态驱动的 Uiverse 太阳/月亮按钮，首次跟随系统，可保存手动偏好并恢复自动模式。

## 后台工作流程

后台按内容管理、个人信息、网站设置归组。多对象模块先显示列表，添加或编辑打开统一 `EditorDialog`；保存成功关闭并更新列表，取消不提交对象修改，删除需确认。大表单可在大弹窗内滚动，保留键盘、焦点、错误和保存状态。灵感板继续使用可视化画布，外观等单份设置保留合理设置页面。

| 管理区域 | 操作范围 |
| --- | --- |
| 音乐管理 | 同一模块管理歌曲、歌词、音频、专辑、封面、侧脊和试听。添加歌曲在一个弹窗内选择或创建专辑，保存自动关联；可读取的音频标签填入后允许修改，不要求再次上传试听文件。删除自由歌单管理，统一歌曲排序 |
| 相册管理 | 相册列表内进入册内照片列表，完成建册、封面、照片编辑、单张或批量上传、排序、移册和 Card Swap 参数预览。当前相册自动关联，无标题、日期或地点也可上传 |
| 文章、项目、社交 | 列表加编辑弹窗，提供必要的顺序、显隐、删除及预览。文章英文题名、摘要、封面和社交普通 URL 不强制填写；社交至少设置链接、账号或二维码之一 |
| 灵感板管理 | 添加/编辑文字、图片、冰箱贴使用统一弹窗；画布保留拖动、缩放、旋转、样式、撤销重做及草稿。新物品和拖动对象自动置顶，删除手工图层数字，保存整理连续层序 |
| 个人资料 | 同一个完整简介编辑区与头像形状设置，欢迎及正常资料使用同一数据；实际组件预览草稿内容，不破坏原图 |
| 半年排期 | 排期卡片本身是编辑器，直接点半月色条按忙碌→空闲→未设置循环，调整起始年月后仍连续六个月；保存状态和窗口设置，保留所有原排期记录 |
| 城市与天气 | 国内省/市/区县联动及中文、简称、拼音、首字母搜索，自动填写坐标，显示名可改；海外检索保留，手动坐标放在高级设置 |
| 首页布局、全局外观 | 布局内管理板块标题，外观内管理组件显示；不再独立重复显示这两个导航入口。全局宽度及网站文字标识可保存 |
| 开场与交互动效 | 开场、播放器、Telegram 等分组、访客互动、排期外观和导航行为；后台预览使用相关共用组件与配置 |

原 `photos`、`musicAlbums`、`headings`、`components` 内部模块标识保留必要兼容；旧后台地址分别归到相册、音乐、布局和外观。移除独立音乐页、多播放列表、独立照片菜单、手工图层数字、旧 Collaborators 控件和正常资料下方的“继续往下看”。不为已删的照片放大角标增加替代开关。

## 数据与运行边界

音乐仍在歌曲/专辑两份合理模型中保存，工作台通过整库版本检查一次提交关联变更；专辑不再是播放器分类。旧 `playlists.json` 保留历史内容，运行队列不再读它，旧编辑端点返回 410，不因迁移删歌或删媒体。元数据识别及同内容音频复用由本地服务处理。

旧 `signature` 与 `bio` 在缺少 `introduction` 时按双换行合并；已有统一字段优先。旧动效键只兼容迁移到 `telegram`，不恢复彩色光标；Card Swap 只精确迁移旧默认，保留手工配置。读取兼容不主动改写用户文件，具体字段和保存规则见 [内容模型](DATA_SCHEMA.md)。

本机后台保存 JSON、Markdown 和媒体，前台开发服务刷新后读取，公开部署仍需另行授权构建发布。管理服务仅接受本机来源，不是公网认证后台。访客移动只在当前页面内存有效。多文件保存有版本检查和失败回滚，但不承诺进程中断后的数据库事务保证。

国内地区使用 AreaCity 公开三级快照与中心点，GCJ-02 转近似 WGS84；源数据缺少坐标时明确提示，不补造中心位置。天气继续使用有效缓存或不可用状态，保留署名。Open-Meteo 数据 CC BY 4.0 与免费托管 API 条款是两回事：免费接口限非商业及规定调用量，商业推广不能据此承诺免费。

本轮停在 V2.2，不自动进入原项目下一阶段，不推送或发布网站，不提前进行完整手机端适配。实际浏览器、重启和构建验证范围见当前测试记录。

## 来源与许可

| 来源 | 用途与许可 |
| --- | --- |
| [React Bits](https://github.com/DavidHDev/react-bits) | Card Swap、Elastic Slider、Animated List 实际组件适配；MIT + Commons Clause，不简写为普通 MIT，完整文本留在组件目录 |
| [Codrops TextCharacterAnimations](https://github.com/codrops/TextCharacterAnimations) | 第 03 种 Telegram 源码与三阶段动画结构，MIT；替换原第 11 种效果，声明保留于 `immersive-LICENSE.txt` |
| [Uiverse / aymenthedeveloper](https://uiverse.io/aymenthedeveloper/polite-elephant-80) | 太阳/月亮形变结构，MIT |
| [VenusUI](https://github.com/Armaan42/venusui)、[Interactive EP Visualizer](https://github.com/tiago4vita/interactive-ep-visualizer) | 唱片侧脊、封套及抽出关系参考，MIT |
| [GSAP](https://gsap.com/standard-license/) | Flip、Timeline、ScrollTrigger，Standard License |
| [music-metadata](https://github.com/Borewit/music-metadata) | 本地音频标签、真实时长及内嵌封面识别，MIT；仅用于管理服务 |
| [Simple Icons](https://github.com/simple-icons/simple-icons)、[Lucide](https://github.com/lucide-icons/lucide) | 部分品牌 SVG 的 CC0 子集与语义图标；Lucide ISC / Feather 来源 MIT，缺少品牌时支持管理员图标，不冒用其他品牌 |
| [AreaCity](https://github.com/xiangyuecn/AreaCity-JsSpider-StatsGov)、[coordtransform](https://github.com/wandergis/coordtransform) | 公开三级行政区划/中心点与坐标转换，MIT；快照及缺失范围见数据目录说明 |
| [Open-Meteo](https://open-meteo.com/en/terms) | 天气/海外城市接口及数据署名；免费托管限非商业及额度，数据 CC BY 4.0 |

以下为项目随附的历史示例媒体来源，不代表当前站主身份或正在使用的自定义头像。`ambient.wav` 为项目合成的 12 秒无歌词器乐片段。[Pexels 授权](https://www.pexels.com/license/)

| 文件 | 图片原作 |
| --- | --- |
| portrait.jpg | [Suliman Sallehi · Person Holding Camera](https://www.pexels.com/photo/person-holding-camera-1704488/) |
| ridge.jpg | [Alex Radelich · Fog over Mountains](https://www.pexels.com/photo/fog-over-mountains-4147169/) |
| forest.jpg | [eberhard grossgasteiger · Foggy Forested Mountain Landscape](https://www.pexels.com/photo/foggy-forested-mountain-landscape-in-mist-28871318/) |
| lake.jpg | [Pexels · 山湖倒影](https://www.pexels.com/photo/417074/) |
| coast.jpg | [Stephen Leonardi · Rocky Shoreline](https://www.pexels.com/photo/aerial-view-of-waves-crashing-on-rocky-shoreline-35962898/) |
| studio.jpg | [Cup of Couple · Vintage Camera](https://www.pexels.com/photo/6177636/) |
| draft-sketch.jpg | [Abdul Kayum · Fog and Cloud over Mountain](https://www.pexels.com/photo/fog-and-cloud-over-mountain-27009803/) |
| hidden-proof.jpg | [Pexels · 建筑仰视](https://www.pexels.com/photo/2736834/) |
