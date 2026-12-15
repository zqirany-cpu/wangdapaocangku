# 公告信封结构原型交付记录

日期：2026-12-10。项目目录：`G:\112211\Gemini\网站\miyoshi-redesign`。

本次交付的是完整可交互结构原型、可替换素材配置和正式素材需求规范，尚未制作最终美术。当前使用明确标记的中性 SVG 占位图，不对旧照片涂抹修补，也不重新设计用户原徽章。正式图到齐并通过套准验收后，可切换素材路径继续使用这套组件结构。

- [独立交互验收页](http://127.0.0.1:4321/previews/notice-envelope/)
- [首页](http://127.0.0.1:4321/)
- [完整 12 项素材规格与中文绘图提示词](./NOTICE_ENVELOPE_ASSETS.md)
- [信封分层、折线、火漆及抽纸结构图](./notice-envelope-structure.svg)
- [结构图 PNG 预览](./notice-envelope-structure-preview.png)

## 检查结果与实际缺陷原因

| 原实现 | 造成的问题 | 本次处理 |
| --- | --- | --- |
| `notice-envelope-unsealed.png` 本身已有火漆去除后的修补痕迹 | 仅隐藏独立蜡层不能消除底图中的涂抹或残留 | 原图保留；新结构不使用修补照片，改为独立背板、内衬、前袋、封盖正反面 |
| 同一张 824×545 无火漆信封图被裁成前袋和封盖 | 不同部件并非真实独立的纸层，开盖后结构与纹理关系不自然 | 所有信封层共用 1600×1600 母版和同一折线，封盖正反面同轴旋转，前袋真实遮挡袋内纸 |
| 191×175 火漆图片被放入正方形区域，统一 `object-fit:fill` | 火漆轮廓和内徽章被非等比拉伸 | 独立蜡底座保持 300:275 比例，原徽章单独等比 contain；本阶段仅保留徽章位置占位 |
| 同一张 819×687 合成信纸被用于目录与正文，`background-size:100% 100%` | 徽章、浮雕、边框随不同容器宽高拉伸 | 目录和正文各有独立边框，纸底纹重复铺设，四角、徽章、底饰保持自身比例 |
| 目录使用大比例上下 padding，正文标题区硬编码 `paddingTop:172px` | 装饰与文字区域缺少统一注册，阅读空间被占用或与装饰重叠 | 素材配置定义徽章、NOTICE、角饰与文字安全区，布局由这些坐标计算 |
| 正文按约 220 字符和空行分割，并配合 `overflow:hidden` | 单个超长段落仍可能超出阅读区；分页与实际字号、图片高度无关 | 保留完整 Markdown，标题、日期和正文一起在独立内部阅读区滚动，不按字符切断 |
| 原纸张抽出口区域高达信封的 196%，交互态开启整个区域的指针事件 | 可见物件之外的大块透明区域也会参与命中 | 首页仅主体 1400:925 可见范围作为按钮；装饰层不接事件；模态背景与实际纸面、工具栏分别处理 |
| 动画锁、状态切换、resize 效果与多个时间线相互依赖 | 快速输入或窗口变化可能中断时间线而未及时解除锁 | 11 个明确阶段、同步 ref 锁、单一受控时间线、清理和完成守护；resize 只重测和重绘布局 |

旧 renderer 或图片像素不足不是本次所有问题的统一解释。主要缺陷来自素材本身已被修补、整图承担过多角色、非等比拉伸以及内容与装饰没有分层。

## 新的结构与交互

流程为：闭合 → 解封 → 开盖 → 抽纸 → 目录 → 正文 → 返回目录 → 收纸 → 闭盖 → 复封。实现使用现有 React、GSAP、Markdown 和 Lucide 图标，没有增加运行依赖。

共享几何位于 `ENVELOPE_GEOMETRY`：信封母版 1600×1600；主体左上 `(100,620)`、尺寸 1400×925；折线 Y=620；火漆中心 `(800,1140)`；袋内纸为 `(500,640)` 的 600×900 纵向纸。抽纸仅平移 Y=-960，纸的宽高不变；纸完全脱离口袋后，才等比移动至目录位置。袋内和浮出后的信纸共用同一个 `PaperArt` 结构，避免途中换成另一张风格或比例不同的纸。

目录以 2:3 为基准，桌面正文以 3:2 为基准。小屏正文使用可延展纸面：只重复底纹、延长九宫格边框没有装饰的直边，角饰和徽章不拉伸。边框源图四边各 80px 的切片与显示宽度分开定义，`borderImageWidth` 明确使用 px，避免被浏览器当作 border-width 倍数。目录文字安全区纵向为 Y=300..1530、高 1230px，避开底部角饰；正文基准安全区为 Y=190..1020。纸面的动态公告、序号、置顶标识、日期和按钮始终由 HTML 渲染。

模态使用原生 `dialog.showModal()`，由浏览器阻止背景交互；装饰图片本身 `pointer-events:none`。目录、正文和外部工具栏分别具有明确的实际交互范围。打开后焦点移入内容，关闭后回到原首页信封按钮。关闭期间或其他忙碌阶段的重复点击不会重启流程；忙碌阶段的 ESC 进入待关闭队列，当前阶段完成后收回。每个单独的移动或透明度补间不超过 400ms，反馈补间不超过 200ms；减少动态效果时使用零时长路径。

动画只有当前阶段的一条 GSAP 时间线，卸载或切换时清理。针对嵌入式或后台视图 RAF 节流，在时间线预计结束后额外 100ms 进行完成检查，避免动画已过计划时长却停留在忙碌状态。实际复验记录为打开约 1980ms、关闭约 2409ms，没有新控制台错误。干净验收页面的当前结果与旧开发 HMR 页面留下的历史日志分开判断，不据此宣称所有历史日志都已被本组件永久修复。

布局通过 ResizeObserver 测量 dialog 实际可用区域，避免滚动条出现后仍用过期窗口宽度。内部布局以可用高度减 112px 后计算，再向下偏移 56px，为纸外操作留出空间。字体不随纸面整体缩小：桌面正文 18px，小屏正文 16px。

## 素材和后续替换

当前 12 项占位文件位于 [notice-prototype 目录](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/public/notice-prototype>)：

| 占位文件 | 对应独立素材 |
| --- | --- |
| `envelope-back.svg` | 信封背板 |
| `envelope-lining.svg` | 信封内衬 |
| `envelope-pocket.svg` | 前侧口袋遮挡层 |
| `envelope-flap-front.svg` | 封盖正面 |
| `envelope-flap-back.svg` | 封盖背面 |
| `wax-seal-blank.svg` | 完整火漆底座 |
| `original-gold-crest.svg` | 锁定原徽章的占位，不包含重新设计的徽章 |
| `ivory-paper-tile.svg` | 可重复纸张底纹 |
| `notice-list-frame.svg` | 2:3 目录九宫格边框 |
| `notice-reading-frame.svg` | 3:2 正文九宫格边框 |
| `botanical-corner.svg` | 独立植物角饰 |
| `bottom-gold-ornament.svg` | 独立底部烫金小装饰 |

正式素材放入 `apps/site/public/notice-art/`，使用同名 PNG。尺寸、透明画布、视角、锚点、文字安全区与每项独立中文提示词，完整列于 [素材需求清单](./NOTICE_ENVELOPE_ASSETS.md)。纯数据规范与注册值放在 [envelope-art-specs.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/lib/envelope-art-specs.ts>)，由页面与产物核验脚本共用；URL 和切换开关留在 `envelope-assets.ts`。原徽章必须提供原图案的干净透明源；没有该源时不能由 AI 重新想象或重绘。五张信封母版图层应从同一确认母版按蒙版导出，不能分别随机生成后靠逐图偏移补齐。

正式替换需先完成完整套准：禁止裁掉透明母版边缘，检查折线、前袋开口、蜡中心、封盖正反面轮廓以及 100%/25% 缩放下的拼合。达到规范后，将 [envelope-assets.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/lib/envelope-assets.ts>) 的 `ENVELOPE_ART_MODE` 改为 `'final'`，统一切换到正式目录；无需重写组件状态机。素材生成不能承诺一次满足精确坐标，仍必须按模板验收。

## 实际验收记录

以下为浏览器实际操作结果；独立页还提供「当前公告」「空列表」「多公告」「长文单段」四个场景，均复用生产组件，没有直接跳过动画阶段的调试控制。

| 场景 | 结果与范围 |
| --- | --- |
| 正常开信与收回 | 解封、开盖、抽纸、目录、正文、返回和复封已操作；原首页位置恢复，关闭后焦点回到信封按钮 |
| 连续点击与 ESC | 双击开信后在动画中调整到 1366px 宽，最终正常进入目录；解封阶段连续两次 ESC，最终回到 closed，没有新错误 |
| 空列表 | 可正常打开，显示空状态，仍能收回 |
| 多公告 | 24 条临时公告；目录 scrollHeight≈1760px、clientHeight≈334px，最后第 24 条可见并可操作；不撑长整张纸 |
| 单段长文 | 9300 字、1 个段落；正文 scrollHeight≈8319px、clientHeight≈405px，完整内部滚动，没有按字符切成多个正文页面 |
| 内容兼容 | 原公告图片、Markdown 和外链仍保留；置顶、日期、排序仍使用现有 NoticeItem 与 sortNotices |
| 深色模式 | 深色遮罩 rgba(3,6,10,.64)，暖纸上的文字 rgb(69,58,46) 可读；验收后恢复用户原浅色设置 |
| 控制台 | 干净验收页面中本轮流程没有新控制台错误 |

### 尺寸与响应式

| 目标视口 | 实际稳定纸面 | 结果 |
| --- | --- | --- |
| 1920×1080 | 1020×680 | 纸面与操作安全，实际视口可能因缩放出现约 1px 浮点舍入 |
| 2560×1440 | 1020×680 | 不在大屏无意义放大纹理或阅读字号 |
| 1366×768 | 936×624 | 实际高度约 769px，纸面与操作安全 |
| 3440×1440 | 1020×680 | 超宽屏居中，保持横向正文比例 |
| 900×600 | 684×456 | 小窗口仍在视口范围内 |
| 390×844 | 343×700 | dialog 受滚动条影响实际宽约 375px；可延展纸面、16px 正文，操作按钮距真实边缘至少约 15px |

尺寸测试后已恢复原视口。没有切换真实操作系统的减少动态效果设置；零时长路径通过单元测试。未进行真实触屏设备、长时间 GPU/内存基准或所有浏览器版本的兼容性测试。

### 自动检查范围

- 本专项相关测试 **10/10 通过**：状态与布局 7 项，素材契约与安全区 3 项。除流程、重复输入、比例、可见边界、原点映射、小屏高度与减少动态效果时长外，还实际读取全部 12 张 SVG，检查尺寸、Alpha 契约和无脚本；计算文字安全区与角饰/徽章不相交，并将边框栅格化为 RGBA，逐像素检查 HTML 阅读安全区完全透明。
- 可在 `apps/site` 目录执行 `node --test tests/envelope-flow.test.ts tests/envelope-assets.test.ts` 重跑上述 10 项检查。
- 预览页加入后 `npm run check --workspace @folio/site` 通过：74 个文件，0 error、0 warning；保留 7 个与本次无关的 DesignerDesk 未使用变量或导入提示。
- 前台构建通过，生成 9 页；设置 `BASE_PATH=/field-notes/` 后构建及 `npm run verify:dist` 通过，再恢复根路径构建并核验通过。两种路径均核对 9 个 HTML、12 个公开媒体、12 个信封素材及全部本地资源链接。
- 产物核验仅精确允许新增预览路由、12 个指定占位 SVG 与存在时的同名正式 PNG，没有给任意文件或目录设置宽泛白名单。
- 根级最终 `npm run check` 通过：76 个文件，0 error、0 warning；保留上述 7 个既有 DesignerDesk 未使用提示。
- 本轮没有重新运行或宣称全量测试全部绿色，也没有修改既有无关失败断言。

## 本次文件范围

| 文件 | 作用 |
| --- | --- |
| [NoticeEnvelope.tsx](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/components/NoticeEnvelope.tsx>) | 重构分层、原生模态、受控动画、真实内容与内部滚动 |
| [notice-envelope.css](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/styles/notice-envelope.css>) | 点击范围、分层、纸面、响应式、浅深色和减少动态效果 |
| [envelope-assets.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/lib/envelope-assets.ts>) | 12 项素材 URL、规范重导出及统一替换开关 |
| [envelope-art-specs.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/lib/envelope-art-specs.ts>) | 页面、测试与产物核验共用的纯素材尺寸和注册数据 |
| [notice-prototype](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/public/notice-prototype>) | 上述 12 张中性 SVG 占位素材 |
| [envelope-flow.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/lib/envelope-flow.ts>) | 11 阶段、动画时长、唯一几何与视口计算 |
| [envelope-flow.test.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/tests/envelope-flow.test.ts>) | 7 项相关单元测试 |
| [envelope-assets.test.ts](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/tests/envelope-assets.test.ts>) | 3 项实际素材尺寸、Alpha、装饰避让和 RGBA 透明安全区验证 |
| [NoticeEnvelopePreview.tsx](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/components/NoticeEnvelopePreview.tsx>) | 四场景独立验收界面与临时数据 |
| [notice-envelope-preview.css](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/styles/notice-envelope-preview.css>) | 仅验收页使用的样式 |
| [notice-envelope.astro](<G:/112211/Gemini/网站/miyoshi-redesign/apps/site/src/pages/previews/notice-envelope.astro>) | 独立预览路由、公开数据与主题偏好 |
| [verify-dist.ts](<G:/112211/Gemini/网站/miyoshi-redesign/scripts/verify-dist.ts>) | 精确允许预览与指定素材，核验根路径和网站子路径的构建资源 |
| [NOTICE_ENVELOPE_ASSETS.md](./NOTICE_ENVELOPE_ASSETS.md) | 12 项完整规格、中文提示词与替换验收规范 |
| [notice-envelope-structure.svg](./notice-envelope-structure.svg) | 母版、折线、蜡、层级、抽纸与安全区结构图 |
| [notice-envelope-structure-preview.png](./notice-envelope-structure-preview.png) | 同一结构图的 PNG 预览；SVG 仍为规范原稿 |
| [NOTICE_ENVELOPE_DELIVERY.md](./NOTICE_ENVELOPE_DELIVERY.md) | 本专项原因、范围、验收和恢复说明 |

## 数据保留与恢复

`content/notices.json`、后台 `NoticesEditor.tsx`、共享 `notices.ts` 的 SHA-256 与开工快照一致。原有四张 notice PNG 与备份也逐一一致，没有被覆盖或删除。其他首页板块未因本次原型调整布局。

可恢复版本位于 [envelope-before-20261210](<G:/112211/Gemini/网站/miyoshi-redesign/.local/envelope-before-20261210>)：保留旧组件、旧样式、四张旧 PNG、当时公告数据快照和哈希记录。

若仅需退回旧交互，应只将备份的 `NoticeEnvelope.tsx` 与 `notice-envelope.css` 复制回各自原路径；旧图片仍在原位置。**不要用备份的 notices.json 覆盖后来用户新增或修改的公告。** 数据快照用于核对，并非自动回滚指令；本次没有执行回滚。
