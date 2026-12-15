# Pocket 3 第三阶段第一步验收记录

日期：2026-12-12。范围仅为独立测试页内回放与相册数据接入，等待用户验收。

测试地址：http://127.0.0.1:4321/previews/pocket-camera-3d/

## 实际交互

正常开机后，在屏幕内部左侧向右滑动，或点击右下方回放缩略图进入回放。滑动跟随指针，未达到阈值会回弹。可先点击测试面板的「正常拍摄增稳测试」，再点击「屏幕回放特写」方便查看。

回放支持左右滑动、方向键切换、照片序号、相册列表、相册内照片列表及屏幕内详情。Esc逐层返回；进入回放未改变屏幕方向、拍摄方向或云台姿态。边框保留原有实体旋屏，内部显示区域处理回放，两者在按下时锁定操作类型并捕获指针。

实体拍照按钮保留按压及快门反馈。照片只捕获模拟场景，不包含电量、模式、对焦框等UI；横屏2048×1168，竖屏1168×2048。最新缩略图可立即打开临时照片，按最新在前浏览。临时照片只在当前页面内存中，刷新即清空，不上传、不写正式相册。

## 数据与资源

复用loadPublicContent公开筛选和原数组排序，保留相册封面、照片排序及无标题照片。当前实际公开数据为山野、海岸、日常三本相册，各一张照片。隐藏相册、隐藏照片不进入回放，缩略图请求返回404。

进入回放、窗口重新聚焦以及可见回放期间每15秒刷新公开数据。新增、修改、删除和排序按原管理机制同步。当前开发服务支持即时读取；生产静态站点仍须按现有部署机制重新构建后更新。

新增公开数据与512像素WebP缩略图路由。缩略图由已有图片按需派生，不改写原图、不新增数据库。小屏优先加载缩略图，原图URL保留供后续大图浏览使用。

## 修改文件

- apps/site/src/components/pocket-camera/PocketPlayback.ts：新增回放状态、手势、相册及会话照片管理。
- apps/site/src/components/pocket-camera/PocketViewfinder.ts：屏幕内取景、回放绘制及不含UI的模拟照片生成。
- apps/site/src/components/pocket-camera/PocketMechanicalInteraction.ts：显示区/边框命中仲裁、Pointer Capture、屏幕坐标映射与键盘操作。
- apps/site/src/components/pocket-camera/PocketCamera3DLab.tsx：回放接入、公开数据刷新、拍照联动及屏幕观察特写。
- apps/site/src/pages/previews/pocket-camera-3d.astro：注入已有公开相册数据。
- apps/site/src/pages/camera-library.json.ts：公开相册数据端点。
- apps/site/src/pages/camera-thumbnails/[id].webp.ts：公开照片缩略图端点。
- apps/site/astro.config.mjs：本地开发动态路由配置。
- apps/site/src/styles/pocket-camera-3d-lab.css：新增观察按钮反馈，移除被屏幕回放替代的外部模拟照片对话框样式。
- apps/site/package.json、package-lock.json：显式声明已有Sharp图像处理依赖。
- apps/site/tests/pocket-mechanical-interaction.test.ts：新增真实GLB屏幕命中仲裁测试。
- apps/site/tests/pocket-playback.test.ts：新增回放、数据刷新、手势与分层返回测试。
- apps/site/tests/pocket-viewfinder.test.ts：新增拍照内容隔离及横竖屏输出测试。
- apps/site/tests/pocket-library-http.test.ts：新增隔离临时数据的公开接口、隐藏资源和后台变更集成测试。
- docs/POCKET3_STAGE3_BASELINE.md、本文件：范围与验收记录。

## 验证结果

- 47项相关自动测试全部通过，包含原机械、增稳和输入回归测试。
- Astro检查0错误、0警告，另有7条原DesignerDesk提示；构建通过，保留现有大体积代码块提示。
- 浏览器实际验证横屏回放进入、照片切换、三本相册、相册内浏览、Esc分层返回、回放期间边框恢复竖屏、竖屏拍照及两张临时照片切换。照片保持比例，截图中无拍摄UI覆盖。最终刷新复核公开相册数量为3，控制台无错误或警告。
- 隔离接口测试验证新增、改名、排序、删除、空相册、无标题、隐藏相册和隐藏照片。测试未改动正式相册数据。
- 第二阶段检查点位于.local/pocket-stage2-accepted-20261212/。校准GLB、PocketCameraRig.ts、PocketGimbalPose.ts、PocketStabilizer.ts以及正式首页相关入口经哈希比对未改变。

## 后续接口与边界

点击屏幕照片详情会派发pocket3:album-expand-request事件，detail包含source、albumId、photoId和屏幕四角客户端坐标screen，可供第二步共享元素过渡使用。当前仅提供屏幕内详情，不展开全窗口相册。

完整相册展开、正式首页替换及模型公开使用授权核对留待对应步骤。本次未发布、未推送模型，正式首页未修改。未实现可选的模拟照片下载按钮。当前第一步没有已知阻断问题，待用户实际验收；本轮未做长时间内存压力测试。
