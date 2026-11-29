# Day Miyoshi 工作室

采用用户指定的“柔和界面风”：雾灰背景、白色大圆角卡片、靛蓝主色和低饱和彩色柔光。沿用 Curved VHS Archive 的立体唱片墙与所有现有功能。

## 当前界面风格

`dist/soft-theme.css` 为现有页面与组件提供统一主题：个人介绍、便签板、CardSwap 相册、留言、表单、上传窗口、阅读弹窗及空内容/错误/保存状态。CardSwap 使用原组件的 light 主题与 24px 圆角，保留原有轮换、拖拽和大图交互。播放器采用白色柔光侧边面板，支持手动收起和展开；手机保留 44px 操作区域。Inter 为主字体，中文和离线环境使用系统字体。页面使用 transform/opacity 动效并支持 reduced motion。离线导出同时内嵌主题样式。

展示 13 张示意专辑：中央封面展开，两侧逐渐缩小并侧转。鼠标停在专辑墙左右两侧时连续浏览，以 requestAnimationFrame 按时间推进小数位置；封套的位置、深度、朝向和展开程度连续计算。速度随鼠标偏移从零连续增加到每秒 7.5 张，二次曲线增强边缘加速，35ms 时间常数跟随速度变化。移回中央或离开后以 180ms 的速度连续曲线停靠，到首尾自动停下。滑动期间暂停悬停抬起与指针倾斜，停稳后恢复。

滑动中按下会锁定该张专辑并冻结当前位置，指针捕获保证松开时仍选中原目标。移动超过 10px 或触发 pointercancel 时取消选取，鼠标点击不再重复触发原生 click。键盘、前后按钮保留，触摸设备支持纵向滚动和缩放，减少动态效果模式关闭悬停自动浏览与动效。

## 试听与播放

点击任一封面会居中、抽出黑胶并试听，再次点击同一张专辑会从头正式播放并直接进入主页，显示自定义 ElasticSlider 播放器。移到两侧可继续浏览，包括试听期间；切换到其他专辑会停止原试听。鼠标越靠边浏览越快，点击按下时冻结并锁定目标，拖动超过阈值则取消选择。键盘左右键切换，Enter/空格与点击使用相同的两次确认流程。始终只使用一个 HTMLAudioElement，换曲使旧播放请求失效；播放失败通过可读状态和错误提示反馈，点击专辑重试。

13 张封面与专辑名称为视觉示意，目前共用一首示例音频《Gymnopédie No. 1》，不代表用户真实收藏，尚未接入音乐平台或歌词。每张专辑的 `audio` 字段可在收到真实曲目后替换。

## 工作室主页

便签板使用自由布局：站主可拖动便签顶部居中的胶带区域，或聚焦把手后按方向键微调，Shift 加大步长。位置按可用区域的比例保存到 D1，随屏幕宽度适配。编辑窗口支持背景颜色、纯色/波点/方格/横线图案、圆角/方形/标签纸片及旋转角度，并提供预览和百分比坐标输入。旧便签的内容、颜色及创建时间保留，未设置位置时自动排放。访客只能阅读。

个人介绍旁的“管理链接”可添加、编辑、删除平台名称、网址和预设开源图标，配置持久保存到 D1。未设置真实链接时展示空状态，不虚构平台主页。仅允许 http、https 和 mailto 地址，外链使用 noopener/noreferrer。

播放器调整为可读的侧边面板：默认收起为 52px 专辑封面小方块，点击后用 Motion 平滑形变展开，点击外部或按 Esc 收起；收起时不暂停音乐，并将隐藏控件设为 inert。小方块可用鼠标或触屏拖动，随页面滚动保持悬浮，位置保存在当前浏览器；展开面板自动避开屏幕边缘。拖动超过 6px 不会触发点击。主页不显示顶部导航。窄屏将音量单独换行。

第二次点击专辑正式播放成功后，380ms 内通过 transform/opacity 从该专辑位置将同一个播放器移到右上角，淡出唱片墙并进入主页。音频元素始终留在同一 DOM 位置，切换、读便签、上传和留言不会重建音频。隐藏的唱片墙停止帧循环与倾斜。播放器和歌单作为整体展开，在主页内直接选曲。

个人资料、便签、图片元数据和留言使用 D1；图片使用 R2。空站展示明确标注的示例便签与相册占位，不预置虚构作品或留言。站主可改头像/介绍、编辑便签、批量上传照片与删除内容。访客可阅读和留言。管理 API 通过 Sites 注入的身份邮箱与运行时秘密 `STUDIO_OWNER_EMAIL` 比较授权；不在前端保存身份凭据。发布保留原站的仅站主访问权限。

JPG、PNG、WebP 上传上限每张 8 MB，并检查文件头。提交文本通过 textContent 渲染。动画尊重 reduced motion；手机输入 16px，操作目标至少 44px。

本地运行：安装依赖后，`node node_modules/drizzle-kit/bin.cjs generate`（仅修改 schema 后运行），`node build.mjs`，`node --test test/server.test.mjs`，`node preview.mjs`。本地 Miniflare 数据保存在忽略的 `.preview/`，不会上传到正式站。预览地址为 http://127.0.0.1:5173，本地专用代理模拟站主身份。

`node export-offline.mjs` 生成 `outputs/Day-Miyoshi-工作室样稿.html`。该文件内嵌音乐和图片，提供外观与选曲预览；编辑、上传和留言使用线上网站的共享存储。

## 原版 CardSwap 相册

支持创建多个命名相册，在每个相册内分别上传多张照片。桌面并排展示独立卡组，手机纵向排列；每组拥有自己的播放、拖拽和切换状态，编辑一组不会重建其他卡组。旧版本未分组照片保留在“我的相册”中，文件和原始记录不移动。新增 `albums` 表及 `images.album_id` 可空外键；schema-only 迁移不修改已有照片数据。新增相册与照片上传仅站主可用。空相册提供上传入口。

`components/CardSwap.jsx` 与 CSS 来自用户提供的 React Bits 完整组件。采用 React 局部挂载，保留原版弹簧积分、拖拽速度采样、抛掷、顺序换位、悬停展开和浅色主题；默认卡片 460×340，水平间隔 60、垂直间隔 70、深度 90、倾斜 6°，每 4 秒轮换。`components/photo-gallery.jsx` 连接照片数据与大图弹窗，移除左右切换、暂停按钮、计数及下方提示文字，保留悬停/聚焦暂停与键盘切换。示意照片改在相册标题下标注；真实照片不与示例混排。

相册共用一个连续展示区域，每组卡片最大宽度 640px、背景透明，高度跟随 CardSwap 原生 sizer。每组不再裁切卡片与阴影，拖拽时抬高当前相册层级，允许卡片跨越列间空隙；仅整个相册区域限制外缘溢出，手机端保留 20px 外缘空间避免横向滚动。只在相册进入视口后挂载入场动画；隐藏、悬停、键盘聚焦或打开弹窗时暂停自动轮换。减少动态效果模式关闭自动轮换，并即时切换卡片。视差使用等价的 transform 位移，避免逐帧修改 perspective-origin。构建使用 esbuild 打包 React 和原版 Hugeicons 图标到本地 `dist/photo-stack.js`、`dist/photo-stack.css`，不依赖浏览器 CDN。

## ElasticSlider 音乐播放器

`components/ElasticSlider.jsx`、CSS 使用用户提供的 React Bits 完整组件；进度填充与轨道增粗使用 transform 渲染，并尊重 reduced motion。播放器采用与全站配套的白色柔光横向卡片，左侧专辑封面，右侧标题、艺术家、靛蓝进度条、已播放与剩余时间，底部为上一首、播放暂停、下一首及双图标音量条。音量初始 50，两个滑条 `bounce=0.65`，支持拖动和键盘。点击悬浮封面一次展开播放器及浅紫灰 AnimatedList 歌单，点击网页其他位置整体收起；切歌同步所选专辑封面与标题，当前专辑仍共用原有示例音频。始终保留一个音频元素和右上角形变过渡，手机使用紧凑布局并保留至少 44px 的控制区。

## 开源来源与图片

- 立体指针交互：[vanilla-tilt.js](https://github.com/micku7zu/vanilla-tilt.js)，MIT，本地 vendored；许可见 `dist/assets/LICENSE-vanilla-tilt.txt`。
- 圆盘图标采用 [Lucide](https://github.com/lucide-icons/lucide) 的 disc-3 图形，ISC。
- 相册：[React Bits CardSwap](https://github.com/DavidHDev/react-bits)，David Haz，MIT + Commons Clause；许可见 `dist/assets/LICENSE-react-bits.txt`。图标使用原组件的 Hugeicons。
- 播放器：[React Bits ElasticSlider](https://github.com/DavidHDev/react-bits/tree/main/src/content/Components/ElasticSlider)，沿用 React Bits 许可和 Hugeicons 图标。
- 后端基于 Sites Worker ESM 模板扩展，使用 [Cloudflare workers-sdk / Miniflare](https://github.com/cloudflare/workers-sdk) 验证 D1、R2 和 Worker 行为；数据库迁移由 Drizzle Kit 生成。
- 示意海景：Unsplash，图片 URL 为 https://images.unsplash.com/photo-1475924156734-496f6cac6ec1 。
- 其他示意照片同样来自 Unsplash，原始图片 ID 为 photo-1470252649378-9c29740c9fa8、photo-1470770841072-f978cf4d019e、photo-1441974231531-c6227db76b6e、photo-1490750967868-88aa4486c946、photo-1500530855697-b586d89ba3ee、photo-1519608487953-e999c86e7455、photo-1518837695005-2083093ee35b。
- Inter 由 Google Fonts 加载，中文及离线环境使用系统无衬线字体。
- 示例音频：Erik Satie《Gymnopédie No. 1》，Teknopazzo 演奏，CC0 1.0。来源及许可：https://commons.wikimedia.org/wiki/File:Gymnopedie_No._1..ogg 。使用该页面提供的 MP3 转码文件，本地保存为 `dist/assets/gymnopedie-1.mp3`。

部署配置在 `.openai/hosting.json`，`build.mjs` 将现有静态资源嵌入 Worker 并输出 `dist/server/index.js`，同时复制托管配置与 schema-only 迁移。

平台链接支持上传 PNG、JPG、WebP 自定义图标（每张 8 MB 内），图标保存到 R2、引用保存到 D1。既有链接及旧图标保留，编辑时可上传替换。歌单使用 [React Bits AnimatedList](https://github.com/DavidHDev/react-bits/tree/main/src/content/Components/AnimatedList)，MIT + Commons Clause，沿用本地许可证。浅紫灰列表采用 slide、18px 圆角、6px 间距、0.04 秒交错入场且无渐变遮罩；支持滚动、方向键和回车选曲，Esc 收起整个播放器，当前曲目标记播放状态。歌单关闭原组件外框，去掉列表标题，保留曲目卡片。沿用原来的示例音源，未接入第三方音乐平台。

平台链接位于头像下方，参考 [Fuwari Profile](https://github.com/saicaca/fuwari/blob/main/src/components/widget/Profile.astro) 的居中换行图标格子，使用 44px 方形按钮、10px 圆角和 8px 间距，配合本站浅紫色主题。保留链接名称作为可访问标签及悬浮提示，原有上传图标和网址编辑入口保持可用。

播放器平滑形变使用 [Motion](https://github.com/motiondivision/motion) 12.23.24，MIT，固定版本本地保存为 `dist/assets/motion.min.js`，许可见 `dist/assets/LICENSE-motion.txt`。形变仅使用 transform/opacity，320ms 完成，支持中断、尺寸变化及 reduced motion；同一个音频元素始终保留。主页顶部留白桌面 80px、手机 48px。

## 头像与工作室公告

头像下方依次显示名字和平台链接，名字仍读取原有个人资料；点击名字通过现有原生 dialog 查看个人介绍，编辑入口保留。原个人介绍区域改为公告标题列表，点击大标题打开正文，正文保留换行并以纯文本渲染。站主通过“发布公告”添加标题与正文，在阅读弹窗里编辑或删除；不预置公告内容。

公告保存到 D1 的 `announcements` 表，`/api/studio` 向访客返回公告；新增、修改和删除沿用现有站主权限及同源校验。新表通过追加 Drizzle migration 创建，原有个人介绍、名字、头像和链接不迁移、不覆盖。布局检查覆盖头像、名字、链接的垂直顺序，320px 长标题换行和公告读写；接口测试覆盖访客只读、空内容与长度校验、修改删除和个人资料保留。

## 天气背景试用

主页接入 [Weather Animations](https://github.com/g3sthousen/weather-animations) 1.1.1（MIT），使用 npm 发布版原始核心模块 `vendor/weather-animations/core.esm.js`，许可保存在 `dist/assets/LICENSE-weather-animations.txt`。天空底色位于页面后方，Canvas 日月、云和雨雪位于内容上方的透明层，不接收指针事件，避免被白色内容卡片遮住。桌面紧凑天气区位于个人介绍右侧，窄屏排在介绍下方，只展示地点短名称、温度、体感与湿度；点击地点名称开关背景。天气代码与昼夜状态来自 Open-Meteo，覆盖晴、多云、雨雪、雾和雷雨，背景使用轻量视觉模式。UI 过渡仅使用 transform/opacity，最长 320ms。

站主通过头像下方的“天气设置”弹窗搜索城市或区县并选择完整地区，不使用 GPS；`PUT /api/weather-settings` 使用现有站主权限与同源校验，地点保存到 D1 的 `weather_settings` 表，访客读取相同地点。访客没有搜索与编辑入口，背景开关仍仅保存在当前浏览器。旧浏览器地点只供站主预览，需在设置中选择一次写入网站，防止自动改变公开地点。天气成功读取后每 15 分钟刷新，更新时间只出现在设置里；请求失败显示错误或标明上次数据，不虚构天气。主页隐藏、标签页不可见或用户关闭背景时停止绘制；手动模式限制 30fps，减少动态效果时绘制静态画面。该发布版早于上游 main 的 reduced-motion 支持，因此由本站控制静态模式。离线导出不提供后台设置与天气地点。

Open-Meteo 免费接口用于当前原型评估，数据采用 CC BY 4.0 并在页脚注明来源；正式用于商业工作室时需按 [Open-Meteo 定价与许可](https://open-meteo.com/en/pricing) 配置商业服务。浏览器验证覆盖真实中文城市查询、320px 与 794px 布局、点击城市开关、刷新恢复、设置弹窗与便签弹窗交替使用。数据映射、后台地点持久化与权限测试：`node --test test/weather.test.mjs test/server.test.mjs`。

## 开屏 DecryptedText

选曲开屏的欢迎语、工作室名称和说明文字使用 [React Bits DecryptedText](https://github.com/DavidHDev/react-bits/tree/main/src/content/TextAnimations/DecryptedText)，保留原有文案、字号与配色。组件在进入视口时解密，鼠标经过时以 100px 范围局部扰动；50ms 一步、6 步完成，不循环。中文按字符分组以保留自然换行，字符占位保持宽度稳定，屏幕阅读器始终读取完整文案。沿用原组件的 reduced motion 支持，离开视口时暂停计时。组件使用 motion/react，已锁定依赖并打包到本地资源。
