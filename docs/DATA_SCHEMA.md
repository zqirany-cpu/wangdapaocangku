# V2.2 内容模型

更新于2026-12-07。项目仍使用UTF-8 JSON、Markdown和本地媒体。约束位于 `packages/shared/src/schema.ts` 及 experience、music-albums、card-swap 等模块，类型由Zod推导。对象严格校验；明确选填文案可空，标识、安全路径、实际文件、必需正文及引用有效性仍须检查。

## 文件与基本记录

内容记录带 id/status，歌词行等内嵌对象除外。ID使用小写字母、数字及连字符，同集合唯一；照片ID同时用于独立查看地址。status为published、draft、hidden。

| 来源 | 内容 |
| --- | --- |
| `site.json` | profile、socials、weather、layout、appearance、background、components |
| `schedule.json` | 真实YYYY-MM、半月状态及保留的历史任务文字 |
| `notes.json` | 文字、图片、冰箱贴、位置和样式 |
| `photos.json` | `{ albums, photos }`，相册与照片同库 |
| `music.json` | 歌曲统一顺序、音源、封面、歌词及真实时长 |
| `music-albums.json` | 专辑、歌曲引用、侧脊、默认曲与试听 |
| `playlists.json` | 只留旧历史，不再由运行队列读取；旧编辑接口410，不因迁移删歌 |
| `experience.json` | 开场、播放器、12组动效、访客互动、排期窗口/外观、导航行为 |
| `headings.json` | 标题覆盖，管理界面并入布局 |
| `articles/*.md`、`projects/*.md` | YAML元数据与Markdown正文 |
| `.local/board-draft.json` | `{ notes, board }`编辑草稿，忽略提交，不参与公开读取 |

读取兼容不自动重写文件，后台保存才落盘。hidden/draft控制站点输出，不能隐藏公开仓库的源码或历史。

## 个人资料、头像与社交

profile可为null。保留name、englishName、avatar；role明确选填、默认空。完整简介 `introduction` 允许空白、自由换行与多段，最大16000字符。

兼容读取取出旧signature/bio，当没有introduction且存在任一旧字段时，以双换行合并非空段落；已有introduction优先，解析结果去掉旧两字段。旧heroImage/heroTitle/heroCaption仅可选保留，不再是编辑要求；旧主图不再单独加入公开媒体。

`avatarShape` 为circle/square/rounded，默认circle；`avatarRadius` 为0–50、默认20，圆角方形渲染单位px。欢迎和正常资料共用配置，不破坏原图。

socials为有序数组，platform支持github、mail、instagram、website、qq、wechat、xiaohongshu、douyin、xianyu、bilibili、weibo、custom。label必需；url可选且只允许http/https/mailto，handle、qrCode、icon可选，链接/账号/二维码至少一项。图片字段为安全文件名，保存检查存在；仅公开社交及其媒体进入公开输出。

## 排期与天气

ScheduleMonth.month使用YYYY-MM，月份与记录ID各自唯一。firstStatus/secondStatus为free、busy、unset，缺少半月显示未设置；旧first/second文字留本地，公开只输出状态和年月。

`experience.schedule.startMonth` 省略时按上海本月自动滚动，设置后从该真实年月连续六个月并正确跨年。用户确认只调整起始月，不分别任意改六张卡片。后台点色条按busy→free→unset循环；改窗口不删历史记录。

`PUT /api/editor/schedule-window` 提交schedule、experience、expectedSchedule、expectedExperience，比较两份旧值、检查重复月份后串行写入，体验写失败回滚排期，返回保存后的两份数据。这不是进程中断安全的数据库事务。

weather可为null。city为公开地名；cityEnglish选填、默认空。regionId是可选数字字符串，latitude/longitude范围-90–90/-180–180。旧condition/temperatureC可选保留，不当作实时天气。国内选择自动填地区与坐标，显示名可改，无坐标需高级设置，不能填造。

国内只读快照不属于公开内容库：每项id、parentId、level 0/1/2、name、shortName、pinyin、initials及可为null的latitude/longitude。AreaCity说明采集于2026-04-03，整理为3635条/34省级、378条无坐标；GCJ-02中心点转近似WGS84。来源与许可见[数据说明](../apps/local-server/src/data/README.md)。

实时天气取temperature_2m与weather_code，按坐标在浏览器缓存15分钟，不写回内容，不读取访客定位。Open-Meteo数据CC BY 4.0需署名，免费托管API另限非商业和额度，不能混同。

## 灵感板与自动图层

board含设计width/height及dots、solid或image背景，默认1200×520。placement含x/y百分比0–100、width/可选height正数至5000、rotation -360–360及非负整数z。显示缩放与源坐标分开。

文字要求text，signature选填默认空；图片要求image，caption选填默认空，可选images最多30项及imageRatio 0.25–4；磁贴motif为mountain/compass/pine，label可空，motion可选。空署名/图注不占位。

style可含纸/墨颜色、横线、paper/rounded/circle/ticket形状、字体、字号10–96、字重100–900、行高1–3及对齐。新建/拖动自动置顶，保留其他相对层序；保存normalizeBoardLayers整理连续z，不再手工填层号。访客仅改本页内存，刷新恢复正式记录。

## 相册、照片与Card Swap

每张照片的albumId须存在，coverPhotoId可null或本册照片ID。相册与照片都published才公开；数组顺序决定册序/照片序。有效封面置前，否则取首张有效照片，完整队列不丢后续照片。

新照片必要输入为图片与当前相册。title、date、alt允许空；location、description、englishTitle、category可选。title上限160、alt1000、location400、description4000字符，非空date用YYYY-MM-DD。不生成文件名标题、“未命名”或假拍摄日期。

upload自动归当前albumId；uploadMany一次1–20张，单张12MiB、批总60MiB，仅真实解码的JPEG/PNG/WebP。先全批验证再写，失败清理本批新资源。移走/删除封面清其引用；删非空册前处理照片。删记录保留原媒体，避免误删公共资源。

旧顶层照片数组按category生成稳定相册ID，保留照片ID、原字段与浏览地址；首次保存转双数组库。cardSwap可省略，采用以下默认。

| 字段 | 范围 | V2.2默认 |
| --- | --- | --- |
| version | 字面量22 | 22 |
| width/height | 整数120–1200/100–1200px | 340/260 |
| cardDistance/verticalDistance | 0–100px | 50/50 |
| depth/skewAmount | 0–150/-20–20 | 80/0 |
| visibleCards | 整数1–8 | 4 |
| delay/speed | 整数1000–60000/100–400ms | 4000/320 |
| autoplay/draggable/pauseOnHover | 布尔 | true/true/true |
| cardRadius | 0–12px | 0 |
| hoverSpread/parallax | 0–0.4/0–0.3 | 0.12/0.12 |

仅无version的精确旧默认迁移：早期9/5、depth12、skew3、delay5000且无新增开关/圆角，或Flat 0/0、depth75、skew0、delay4000、visibleCards3、圆角缺失或1且无hoverSpread/parallax。命中映射为新默认并标记22；其余参数和新版手工值保留。visibleCards/photoLimit仅限制同时可见层数，不截断完整队列。

## 文章与项目

Article要求title、date和Markdown body；englishTitle/summary选填、默认空，cover可省略。Project另有tags数组。可选非负order保存手工顺序，有order者优先按order再日期，无order者按日期降序。保存保留已有ID对应的Markdown文件名，不补假封面或副标题。

## 歌曲、专辑与试听

Track有title/artist（允许空，最多160字符）、可选cover、album、正数durationSeconds和lyrics。歌词行是非负time与非空text，按时间非降序，无歌词用空数组。本地source省略或file时要求audio且禁止embedUrl；embed时要求受限来源的embedUrl且禁止audio。

全部published歌曲按music数组顺序组成唯一队列。没有自由播放列表CRUD或分类；旧playlists.json只留历史，不参与读取或删歌约束。专辑用于唱片架及信息关联，不作为播放器分类。

MusicAlbum含id/status、name/artist、可选cover、spineColor六位颜色、spineText、无重复trackIds、defaultTrackId（null或本专辑歌曲）、showInShelf及preview。名称/创作者/侧脊文字最多160字符且可空，专辑ID唯一。

| preview字段 | 范围/默认 |
| --- | --- |
| enabled | 布尔/true |
| start | 0–86400秒/0 |
| duration | 1–120秒/15 |
| trackId | 本专辑歌曲ID或null/null |

preview.trackId优先；null时按专辑默认曲或首个引用解析。只对可用本地音频进行片段定位，外部来源不伪造。已知时长时保存拒绝越界起点，读取元数据后也检查；片段到时或音频结束仅停止，不自动进入或轮换。正式播放结束试听，从该专辑默认/有效歌曲从头起播，之后仍为统一公开队列。

`GET/PUT /api/editor/music-library` 读取/提交music与musicAlbums，PUT另带同结构expected。保存前检查歌曲ID、专辑引用/默认/试听归属及媒体，再检查完整旧库；先写歌曲，专辑写失败恢复歌曲。界面自动建立关联、复用已有专辑；删除歌同步调整引用，删除专辑保留歌及资源。

`POST /api/editor/music-metadata { filename }` 读取可用title、artist、album、真实durationSeconds及内嵌封面，缺失项不伪造，允许手动修改。内嵌图解码转JPEG并按hash复用。旧曲目缺真实时长时显示 `--:--`。

缺少music-albums文件时按歌曲album（未提供时曲名）+歌手确定性分组，生成稳定hash ID，继承原序且不复制音频。有公开歌时优先用公开封面/默认曲，已有文件不重建，缺preview由Schema补默认。

## 网站与体验配置

layout.sections仍使用profile、schedule、board、photos、articles的无重复数组；schedule控制资料内排期。version接受21/22或省略。无版本且完全匹配旧profile/schedule/board/articles/photos才迁移为照片先于文章，自定义顺序保留。V2.2读取标记22，旧版本默认photoLimit3调整为4；读取不自动落盘，后续管理员顺序不反复覆盖。

appearance保留siteTitle/theme兼容，新增maxWidth整数900–1600、默认1100，navTitle默认Day Miyoshi.。theme兼容值不覆盖访客系统/手动偏好。components控制音乐入口、文章和照片可见层数及board，界面并入外观。background保留纯色/图片和独立drift/dots/lines装饰，不混同画布背景。

experience是严格对象，id固定site-experience、status默认published。缺文件使用明确默认，损坏文件报错；未公开设置不直接作为生效配置输出。

| 分组 | 范围/默认 |
| --- | --- |
| intro | enabled/showShelf true；avatarSize 160–360/240；layout split/centered、默认split；silentLabel 1–40字符、默认静音进入；duration 1.5–2.5秒/2；replay session/always/never、默认session |
| player | width 320–380/350；coverSize 32–72/48；listMaxHeight 120–400/260；radius 6–24/18；animation elastic/fade、默认elastic；defaultVolume 0–1/0.7；repeat none/one/all、默认all；shuffle false |
| player.slider | maxStretch 0–20/12；thickness 2–8/4；activeThickness 4–12/6 |
| player.list | radius 0–24/18；gap 0–12/6；stagger 0–0.1秒/0.04 |
| motion | intro、avatar、name、album、telegram、social、weather、schedule、board、photos、articles、player共12组；每组enabled true、speed 0.25–3/1、intensity 0–2/1、delay 0–2秒/0、repeat false |
| pinboard | enabled/text/image/magnet均true，仅控制访客临时互动 |
| schedule | monthBackground #eef0f2；barThickness整数4–8/6；gap整数3–14/6；可选startMonth YYYY-MM |
| navigation | autoHide true；hideDuration/showDuration整数80–400ms、默认180/300；delay整数100–2000ms、默认500 |

旧motion.collaborators只在缺少telegram时迁移其值，解析结果去旧键，不保留多人光标专属设置。系统减少动态效果优先，关闭效果仍显示完整内容。播放器默认音量/模式仅初始化一次，重订阅不重置访客调整；后台preview有独立可释放Audio，前台共享实例。

## 发布与媒体

loadContent返回完整本地记录，loadPublicContent按发布状态过滤。照片还要求所属册公开；音乐专辑仅保留公开歌曲引用并修正公开默认/试听引用。排期不导出任务文字；社交图标/二维码只随公开记录输出，隐藏联系方式不泄露。

媒体字段只用安全文件名，禁止路径穿越；resolveMediaFile兼容旧根目录与images/audio/lyrics。图片JPEG/PNG/WebP最多12MiB，音频MP3/WAV/OGG/M4A最多60MiB，并检查实际字节/解码；LRC保留时间序。音频按完整SHA-256查找并复用已有内容，否则用audio-<hash>；通用图片/歌词和相册图片保留对应UUID命名。取消编辑可留下未引用上传，但不因此公开，也不自动删原资源。

静态媒体只来自公开引用的头像、社交图标/二维码、封面、照片、背景、图片便签和音频。旧heroImage不再单独导出，官方嵌入不生成本地音频；同文件有任一公开引用仍会公开。仅在Markdown正文写文件名不自动加入清单。公开仓库源码/历史及文件来源授权仍须管理员确认。
