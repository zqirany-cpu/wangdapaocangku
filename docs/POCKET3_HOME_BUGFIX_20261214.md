# Pocket 3 首页三项修复验收记录

日期：2026-12-14。范围仅为正式首页的居中过渡、首次旋屏开机及回放滑动方向。未修改模型、材质、机械轴心、三种姿态、增稳算法、摇杆范围或桌面数据。

## 原因及修复

1. 原展开函数必须等 `ready` 才开始，且模型就绪回调会把新版静态图替换成运行时生成的截图；预览生成还包含全分辨率像素扫描和PNG编码，重复尺寸通知也会重新分配渲染缓冲。现在点击后由固定新版PNG立即执行540ms transform过渡；起终点在开始时冻结。动画完成与3D就绪两个条件都满足后才交接。模型渲染层等比对齐冻结的视觉边界，关闭使用对应反向路径。保留闲时预加载，增加异步着色器预编译；边界测量最长边1024像素、按渲染尺寸缓存，移除动态PNG生成与同尺寸重设。
2. 手动吸附完成后，`runReferenceStartup`仍复制`ShutdownPose`，把屏幕改回0°，且创建了两个屏幕旋转Tween。现在手动路径沿用当前实际姿态，完全不创建屏幕Tween；完成回调也保留当前屏幕角度。测试页的完整参考开机动画仍保留原来的屏幕阶段。
3. 原回放起点是`+(1-progress)*width`，放在取景界面右侧，取景界面本身不移动。现在进入时取景偏移`progress*width`，回放偏移`(progress-1)*width`；退出时回放偏移`-progress*width`、取景偏移`(1-progress)*width`。增加右侧显示区左滑退出，手势识别后锁定类型，反向拖回零进度时不会误切为翻照片。原屏幕局部坐标换算、机械边框命中、Pointer Capture保持不变。

## 实际测试

地址：http://127.0.0.1:4321/

- Chrome可见前台窗口，连续10次展开、手动旋屏开机、Esc关机收回全部完成；每次横屏终态90°。10次均使用同一WebGL实例：`8c0f1fcf-8df9-4c39-a34a-8447e29e87ff`，无重复模型挂载。记录见`pocket-bugs-20261214-evidence/cycles.json`。
- 刷新页面后立即打开，以及已准备完成后再次打开均验证；动画图源一直是`/media/images/pocket3-shutdown-v3.png`。准备期间继续保留新版静态相机，无灰色模型或空白替代。
- 首次旋屏60次DOM采样：角度没有下降超过0.1°的记录，启动期间保持90°，工作终态90°。采样见`first-screen-rotation.json`。这是离散采样，不能替代逐帧GPU性能测量。
- 横屏及竖屏：左侧显示区右滑进入，右侧显示区左滑返回；两种方向的短滑均回弹，机械屏幕角度分别保持90°和0°。原右侧边框向上推动仍能恢复竖屏。
- 竖屏双击自拍后保持0°；实体拍照生成一张临时照片；机身拖动可用；临时照片可展开完整相册，Esc逐级返回后仍保持自拍、竖屏与照片记录。
- 控制台错误列表为空。循环中GPU资源记录111 geometries / 3 textures；模型没有被重复创建。
- 53项相关测试通过，包括机械接点、三态、增稳、双击、摇杆极限、拍照、相册数据、横竖屏相邻面板绘制及反向回弹。
- Astro类型检查0错误、0警告，保留DesignerDesk原有7个未使用项提示；生产构建通过，保留原有大于500KB分块提示。

测试环境最初的Chrome窗口最小化，后台限帧导致等待超时；上述10次循环已在恢复的可见窗口重新完整执行。未把后台动画耗时当作前台流畅度结论，也不宣称已完成60FPS硬件性能基准或跨浏览器全矩阵验收。

## 修改文件

- `apps/site/src/components/pocket-camera/PocketHomeCamera.tsx`
- `apps/site/src/components/pocket-camera/PocketCamera3DLab.tsx`
- `apps/site/src/components/pocket-camera/PocketPlayback.ts`
- `apps/site/src/components/pocket-camera/PocketViewfinder.ts`
- `apps/site/src/styles/pocket-home.css`
- `apps/site/tests/pocket-playback.test.ts`
- `apps/site/tests/pocket-viewfinder.test.ts`
- `apps/site/tests/pocket-mechanical-interaction.test.ts`：将旧空白关闭测试改为完整按下/释放流程，与既有实现一致，未修改该机械交互实现。
- 本记录及`docs/TASK_STATUS.md`。

开工源文件备份：`.local/pocket-bugs-20261214/`。保护文件与上一验收检查点的哈希仍通过现有测试。未推送、未公开发布，等待用户验收。
