# Pocket 3 第三阶段第二步验收记录

日期：2026-12-13。范围仅独立测试页，正式首页未接入。

## 预览与操作

http://127.0.0.1:4321/previews/pocket-camera-3d/

选择“正常拍摄增稳测试”和“屏幕回放特写”，点击屏幕内回放缩略图，再点击照片展开。完整界面提供相册目录、左右按钮、键盘方向键、滑动和底部缩略图。Esc 从完整照片返回目录，再从目录收回相机；后续 Esc 继续处理小屏回放层级。

## 实现

使用项目已有 GSAP；参考开源 yet-another-react-lightbox 的照片浏览交互，没有新增依赖。根据真实屏幕平面、屏幕旋转角度及照片 contain 区域计算四角投影，以单应矩阵连续映射照片。展开与收回总时长400ms以内，遵循最新动效规范；减少动态效果时直接完成。只有 transform、opacity 参与动画。

展开时暂时移除小屏内对应照片绘制，避免双影；收回结束恢复同一照片。完整相册接管输入并暂停3D帧循环，不卸载模型。返回时恢复原姿态、屏幕方向、拍摄模式、增稳和会话照片。仅预载当前高清照片及相邻照片，缩略图继续复用现有数据源；后台更新沿用第一步的定时与窗口聚焦同步。

## 实测结果

- 真实屏幕照片展开、目录与不同相册选择、反向收回通过。
- 横向及纵向照片完整 contain 展示，无拉伸裁切。
- 两张临时模拟照片：按钮、键盘、滑动及缩略图切换通过，返回小屏保留第二张。
- 竖屏自拍返回后仍为 screen=0、Pan=-180、Tilt=0、Roll=0，没有重新开机或归零。
- 完整相册打开时 renderFrames 计数停止增长，背景根节点 inert，机械输入暂停。
- Esc 每次仅退出当前层级，返回后焦点恢复相机。
- 浅色与深色已实际查看，测试后恢复跟随系统。
- Chrome实际测试1366×768、1920×1080、2560×1440、3840×2160、683×768、390×844。控件均在视口内，弹窗没有横向溢出，照片保持比例。具体测量见 pocket-stage3-step2-evidence/responsive-results.json。
- 50项测试通过，覆盖机械连接、姿态、增稳、摇杆、屏幕命中、拍照、相册数据和投影几何。
- Astro检查0错误、7条既有DesignerDesk未使用变量提示；构建成功，有超过500kB的分包体积提示。

## 修改文件

新增：
- apps/site/src/components/pocket-camera/PocketGallery.tsx
- apps/site/src/components/pocket-camera/PocketGalleryGeometry.ts
- apps/site/src/styles/pocket-gallery.css
- apps/site/tests/pocket-gallery.test.ts

修改：
- apps/site/src/components/pocket-camera/PocketCamera3DLab.tsx
- apps/site/src/components/pocket-camera/PocketMechanicalInteraction.ts（屏幕投影接口及弹窗期间失焦保护，未修改机械轴心）
- apps/site/src/components/pocket-camera/PocketPlayback.ts
- apps/site/src/components/pocket-camera/PocketViewfinder.ts
- apps/site/tests/pocket-mechanical-interaction.test.ts
- apps/site/tests/pocket-playback.test.ts

## 检查点与保护范围

.local/pocket-stage3-step1-accepted-20261212/ 保存原文件及sha256清单。比对确认三个GLB、PocketCameraRig、PocketGimbalPose、PocketStabilizer、首页index.astro和DesignerDesk均与检查点一致。

## 限制

未进行正式首页整合、公开发布或模型资源提交。未取得浏览器动画性能追踪，不能据此承诺所有设备均稳定60FPS。照片与目录截图见同级 pocket-stage3-step2-evidence 文件夹。当前浏览器流程未发现阻塞问题，等待视觉验收。
