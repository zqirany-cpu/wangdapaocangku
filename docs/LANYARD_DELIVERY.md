# 挂绳名片专项交付记录

日期：2026-12-09。实际修改目录：`G:\112211\Gemini\网站\miyoshi-redesign`。本次保留现有首页、Three.js 模型与自定义物理模拟，只调整挂绳相关实现。前台地址为 <http://127.0.0.1:4321/>，后台入口为 <http://127.0.0.1:4311/#lanyard>。

## 原因与处理

### 原容器裁切与屏幕位置

原 `.lanyard` 为局部矩形容器，使用 `overflow: hidden`，WebGL renderer 的尺寸也直接取这个局部容器。仅删除 CSS 裁切不能扩大 WebGL 绘图缓冲及相机视锥。原名片槽位还会作为一个完整矩形接收指针事件。

现在保留原舞台作为位置及尺寸参照，通过 React Portal 将透明渲染层挂到 `document.body`，固定覆盖可视区域。Canvas 和渲染层均不接收普通指针事件。使用 `PerspectiveCamera.setViewOffset` 扩展原舞台的视锥，同时保留原焦距、屏幕锚点及槽位旋转，避免扩大 Canvas 后名片突然变大或移到屏幕中心。窗口 resize、舞台 ResizeObserver 和页面滚动会重新计算视口关系；该层不参与页面排版。

- [Portal、相机与交互实现](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/components/Lanyard.jsx:760>)
- [视口计算](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/lib/lanyard-projection.ts:18>)
- [全屏透明层样式](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/components/Lanyard.css:9>)

### 指针命中与拖动

单独的透明 SVG 只为当前投影后的圆角名片轮廓和挂绳带状区域建立命中形状；空白处继续由下面的照片、贴纸、日记、排期和播放器处理。命中区域随每次物理渲染更新。拖动通过指针捕获持续接收事件，并在结束、取消、丢失捕获或组件销毁时清理。

原拖动用固定射线距离求目标点，离开小舞台后不适合整个屏幕的极端位置。现在使用射线与固定深度平面相交，保持抓取点相对名片的偏移，屏幕四角仍能得到连续的世界坐标目标。普通首页内容可在名片后方正常交互，模态弹窗使用现有更高层级或浏览器顶层机制。

### 模型与物理范围

当前项目使用程序化 Three.js 几何和自定义刚体/挂绳约束，并无 `.glb` 名片模型，也没有独立 Rapier 碰撞体或与其他桌面元素相撞的系统。因此本次没有声称增加或同步一个原本不存在的碰撞引擎。

卡片宽高和整体大小同步用于程序化几何、圆角、挂孔与连接点、惯性张量、抓取命中及挂绳连接关系；保留原有重力、惯性、阻尼、旋转、弹性约束和松手后的摆动。只扩大渲染及拖动范围，没有把桌面物品改成全屏布局。

### 模糊与纹理

原卡面先在固定 `1024×728` Canvas 中绘制，再编码 PNG data URL，随后由组件加载并绘制到另一张固定 1024 宽的 Canvas；没有显式等待卡面字体加载，头像直接缩放到正方形。源纹理像素和额外绘制限制了放大后的细节，头像还可能发生比例变形。旧 renderer 已有抗锯齿和 DPR 上限 2，因此单纯提高 CSS 或 DPR 无法补回源细节；原 UV 已按模型宽高归一化，并非需要重新设计整套 UV。

现在前后台共用动态绘图函数，长边 2048 像素，短边按当前卡片宽高生成。默认 `2.25×1.6` 对应 `2048×1456`；编辑成 `2.8×1.9` 时对应 `2048×1390`。绘制前等待实际字体和图片加载，头像使用保持比例的 cover/contain。Canvas 直接交给 CanvasTexture，不再进行 PNG 编码和第二次固定低分辨率绘制。

纹理显式使用 sRGB、线性放大、三线性 Mipmap 缩小与设备允许范围内最多 8 倍各向异性过滤；渲染器保留抗锯齿及最多 2 倍 DPR。卡面使用克制的法线和反射参数，并设置少量纹理自发光维持文字对比。纹理仅在卡面内容或尺寸改变时更新；位置、物理帧和窗口重排不重复绘字。异步更新使用版本检查避免旧结果覆盖新结果，替换纹理时释放旧 GPU 资源，卸载时释放几何、材质、环境纹理及 renderer。

- [共用高清绘图函数](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/lib/lanyard-card.ts:63>)
- [纹理过滤设置](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/components/Lanyard.jsx:336>)
- [纹理替换及旧资源释放](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/components/Lanyard.jsx:894>)

## 后台使用及数据

后台新增「网站设置 → 挂绳名片」。支持正反面分别设置背景、上传图片、头像和独立文字；可拖动文字与头像，或使用数值/滑块编辑。文字支持字体、字号、字重、颜色、行高、字间距、位置、宽度、对齐、显示状态及行数限制。可添加自定义文字。头像支持独立宽高、圆角和 cover/contain，保持原图比例。

外观区支持卡片整体大小、模型宽高、圆角、边框、悬挂 X/Y 像素偏移，以及挂绳长度、宽度、颜色和纹理。X/Y 为相对原悬挂位置的偏移，默认 0。

「取消修改」恢复当前已保存内容；「恢复默认设置」恢复由当前个人资料及公开社交信息生成的默认草稿，仍须点击「保存挂绳名片」才落盘。保存使用原有本地管理标识、JSON 校验、原子写入和 expected/current 版本比较，防止旧窗口覆盖新内容。配置保存在独立 `content/lanyard.json`，刷新后重读。缺少该文件时从现有资料派生默认值，不在读取时修改其他内容文件。

公开构建只收集可见卡面的背景、头像和挂绳媒体。默认内容工厂会过滤未发布社交链接；个人资料隐藏时不公开卡片中的个人信息。无新增收费服务或运行依赖。

## 修改文件

| 文件 | 作用 |
| --- | --- |
| [Lanyard.jsx](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/components/Lanyard.jsx:1>) | 保留物理实现，加入全屏 Portal、相机偏移、SVG 命中、平面拖动、动态模型及高清纹理 |
| [Lanyard.css](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/components/Lanyard.css:1>) | 透明固定视口层与精确命中样式 |
| [lanyard-projection.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/lib/lanyard-projection.ts:1>) | 保留原舞台投影的视口计算 |
| [lanyard-card.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/lib/lanyard-card.ts:1>) | 可编辑正反面绘制、字体等待、图像裁切、2048 纹理 |
| [DesignerDesk.tsx](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/components/DesignerDesk.tsx:769>) | 名片接入配置，移除旧固定 PNG 生成流程 |
| [index.astro](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/pages/index.astro:23>) | 传入公开挂绳配置 |
| [desk.css](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/styles/desk.css:235>) | 取消原名片矩形槽位的事件拦截 |
| [LanyardEditor.tsx](<G:/112211/Gemini/网站/miyoshi-redesign/apps/admin/src/LanyardEditor.tsx:28>) | 正反面可视化编辑、上传、拖动、保存、取消和默认值 |
| [lanyard-editor.css](<G:/112211/Gemini/网站/miyoshi-redesign/apps/admin/src/lanyard-editor.css:1>) | 编辑器布局、移动输入尺寸与减少动态效果 |
| [App.tsx](<G:/112211/Gemini/网站/miyoshi-redesign/apps/admin/src/App.tsx:18>) | 后台导航图标与新设置页面 |
| [shared/lanyard.ts](<G:/112211/Gemini/网站/miyoshi-redesign/packages/shared/src/lanyard.ts:1>) | 配置类型、严格校验、当前资料默认值 |
| [shared/schema.ts](<G:/112211/Gemini/网站/miyoshi-redesign/packages/shared/src/schema.ts:198>) | Content 配置字段与类型导出 |
| [shared/server.ts](<G:/112211/Gemini/网站/miyoshi-redesign/packages/shared/src/server.ts:91>) | 读取、公开过滤与媒体收集 |
| [contracts.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/local-server/src/contracts.ts:12>) | 新增「挂绳名片」管理模块 |
| [editor-store.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/local-server/src/editor-store.ts:16>) | 配置校验、媒体检查、独立文件原子保存和 CAS |
| [local-server/server.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/local-server/src/server.ts:26>) | 管理汇总包含挂绳模块 |
| [lanyard.json](<G:/112211/Gemini/网站/miyoshi-redesign/content/lanyard.json:1>) | 通过后台正常保存的当前默认配置 |
| [lanyard-viewport.test.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/tests/lanyard-viewport.test.ts:1>) | 投影位置、窗口变化与四角射线验证 |
| [lanyard-card.test.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/tests/lanyard-card.test.ts:1>) | 纹理比例、头像比例、文字换行与选择范围验证 |
| [lanyard.test.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/local-server/tests/lanyard.test.ts:1>) | 迁移、保存/CAS、媒体、参数和管理边界验证 |

## 验收记录

### 挂绳与其他组件

| 项目 | 结果与范围 |
| --- | --- |
| 四角拖动 | 已在实际浏览器拖到左上、右上、左下、右下；未在原舞台边缘裁切，挂绳与卡片持续显示 |
| 快速拖动释放 | 已操作；释放后仍保留摆动、旋转、回落，没有丢失拖动或突然消失 |
| 照片、日记、音乐 | 已实际点击相应组件，能打开或响应 |
| 贴纸、排期、导航 | 已检查其位置的命中元素，空白层未截获指针；不是全量业务功能重测 |
| 模态弹窗 | 现有弹窗可正常打开和关闭，挂绳层未覆盖系统顶层弹窗 |
| 尺寸与纹理 | 后台改为 `2.8×1.9` 并保存，前台刷新显示 `2048×1390`；随后恢复 `2.25×1.6`，刷新恢复 `2048×1456` |
| 头像、文字与正反面 | 已操作正背面切换、文字调整、头像 contain、取消及恢复默认；实际拖动头像 X 从 72.66% 到 64.89%、Y 到 21.84%，取消后恢复；名字 X 从 6.25% 到 13.5%，取消后恢复。最终名字、品牌与头像裁切均已恢复默认并保存 |
| 刷新保存 | 已通过后台保存后刷新前台与重新读取数据确认 |
| 调整窗口尺寸 | 已实测 900×720 及 390×844。前者 Canvas 随可视区域变化且无横向溢出；后者 Canvas 为 375×829，与可视内容区域一致。滚到 scrollY≈597、原舞台 top≈-531 后，全屏挂绳层仍显示；验收后恢复原视口并关闭临时页 |
| 性能与释放 | 浏览器拖动中未观察到明显卡顿；代码检查确认按内容更新及旧资源释放。没有进行长时间 GPU/内存基准或真实触屏设备测试 |

### 自动检查

- 本专项新增 13 项测试全部通过：数据/API 6 项、视口/射线 3 项、纹理/文字/图片比例 4 项。
- `npm run check` 通过：67 个文件、0 error、0 warning；保留 2 个与本专项无关的未使用导入提示（`projects` 与 `ArrowUpRight`）。
- `npm run build` 通过，生成 8 页；`npm run build:admin` 通过。后台主 chunk 约 773.58 kB，构建仍提示超过 500 kB，并有 2 条既有 Zod PURE 注释提示。
- `npm run verify:dist` 通过：8 个 HTML、7 个公开媒体资源、本地资源链接通过校验。
- 全量测试当前有 6 项既有失败：site 2 项仍断言旧首页的 `profile-copy` / `profile-planner` / `album-deck` 结构；shared 4 项的旧 fixture 未隔离桌面默认贴纸，实际媒体列表多出 `sticker-doll-peace.png`。已与修改前的对应实现核对，未为这些无关断言更改首页或数据。全量共 93 项，87 项通过、6 项失败；这不等于全部测试通过。

### 视口验证发现的既有问题

390×844 视口下，原首页导航工具栏（`header-tools` 中的音乐及主题控件）存在横向溢出：页面 scrollWidth 为 467、clientWidth 为 375。挂绳层自身边界为 0..375，没有增加横向布局范围。本次没有修改这个无关的导航布局问题。

最终 API 重新读取确认：宽 2.25、高 1.6、整体大小 1、名字「吉三吉」、背面品牌「Day Miyoshi」、头像 cover；所有专项验收产生的临时内容已恢复。

## 参考依据

对照 [React Bits 的开源 Lanyard 组件](https://github.com/DavidHDev/react-bits/blob/main/src/content/Components/Lanyard/Lanyard.jsx) 检查成熟交互方式，同时保留本项目现有的 Three.js 程序化模型与物理求解，没有引入整套替代引擎。

视口扩展采用 [Three.js PerspectiveCamera.setViewOffset](https://threejs.org/docs/pages/PerspectiveCamera.html#setViewOffset) 的视锥偏移机制；平面拖动依据 [Ray.intersectPlane](https://threejs.org/docs/pages/Ray.html#intersectPlane)；纹理色彩空间、Mipmap、过滤、各向异性与替换释放遵循 [Three.js Texture 文档](https://threejs.org/docs/pages/Texture.html)。
