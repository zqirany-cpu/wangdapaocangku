# Pocket 3 手持增稳测试验收记录

日期：2026-12-11。入口：http://127.0.0.1:4321/previews/pocket-camera-3d/ 。本轮只扩展独立测试页，不修改正式首页，不进入相册阶段。

## 使用方法

1. 点击「正常拍摄增稳测试」或「自拍增稳测试」。
2. 分别点击「演示：增稳关闭」「演示：增稳开启」，从相同机身基准播放相同轻晃输入，直观看镜头随机身晃动和反向补偿的区别。
3. 按住手柄拖动可左右及前后晃动；松开后带有克制惯性并平滑归位。「机身归位」停止自动演示并回正。
4. 屏幕独立接受点击/拖动旋转；镜头不直接拖动。关闭「启用手持测试」后恢复观察视角旋转。
5. 面板分别显示机身角、Pan/Tilt/Roll补偿、完整姿态误差（包括水平）、光轴方向误差及实际/目标方向。纯左右倾斜时，光轴可能不变但水平已改变，因此两种误差分开显示。

## 已验收内容保持

- 两份 calibrated GLB、原始 GLB、机械轴心、内部父子关系、材质生成代码、原有姿态角和启动时间点均未修改。
- PocketCameraRig.ts 整个文件哈希未变；三套姿态仍由原函数生成。
- 复用原 Pocket3NormalizedRig 作整体机身姿态变换，不给镜头新增Pivot，不改内部Mesh位置或缩放。
- 原有ScreenPivot及四轴Quaternion控制公式继续使用。
- 基线与恢复副本保存在 .local/stabilizer-before-20261211。验收基线哈希：

- G:\112211\Gemini\网站\miyoshi-redesign\content\media\models\pocket3-tilt-calibrated.glb：`1E393FBED09A4F8E69DB53A998B67F2AED83148F86B64A2890FB4CE77DBAA592`
- G:\112211\Gemini\网站\miyoshi-redesign\apps\site\src\components\pocket-camera\PocketCameraRig.ts：`03E6E323C2B41C7BBAADFC359111782B2D24BEB257EA505C15E8EE03D3A0D915`

## 实现

新增 PocketStabilizer.ts。开始手持动作前记录镜头世界Quaternion，并在连续拖动期间保留同一拍摄目标，防止响应滞后累积成朝向漂移；每帧计算目标与实际姿态的Quaternion差，将既有三个机械轴转换为世界轴，使用小规模阻尼最小二乘求补偿。所有补偿只通过现有Pan/Roll/Tilt节点执行，不固定镜头世界位置、不反向平移镜头。

机身左右限制±15度、前后±8度。距离与指针速度决定输入，机身采用接近临界阻尼的回正，电机响应约25ms。补偿有软件幅度和现有机械行程限制，保持当前正常/自拍方向；达到行程时保留实际误差，不假造完全锁定。

Shutdown和姿态切换期间暂停手持，清零外层机身运动；动画结束后建立新目标。屏幕角变化不重建镜头方向目标。手持模式关闭时，整体机身恢复原基准，原模型观察功能继续使用。

拾取只接受可见模型Mesh，并检查父节点可见性；隐藏坐标轴及调试球始终排除。手柄与屏幕分区使用Pointer Capture，镜头不响应直接拖动，空白点击不拦截。独立实验室没有新增正式首页的居中弹层/关闭流程，本轮仅保留空白事件向外传递的能力。

自动演示遵守prefers-reduced-motion并在减少动态效果时禁用；手动输入属于测试必需反馈，保持有限且有阻尼的运动。未新增运行时依赖或付费服务。

求解思路参考成熟的 [closed-chain-ik-js](https://github.com/gkjohnson/closed-chain-ik-js) 阻尼最小二乘实现及 [Three.js CCDIKSolver](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/animation/CCDIKSolver.js) 的关节约束方式，针对现有三轴姿态求解进行精简，复用当前Three.js Quaternion/Matrix3。

## 验证结果

- 25项测试通过，包含原有11项机械测试及新增14项增稳/拾取/回正/限位/基线保持测试。
- 同一机身15度/8度静止组合输入：关闭时姿态误差约16.99度，开启并稳定后约0.0000054度（程序数值测试，不是实际硬件精度）。
- 连续轻晃数值测试最大姿态误差约0.441度；快速交替输入测试最大约1.560度。
- 检查当前已验收GLB的72个补偿姿态采样，镜头/固定叉架/外侧支臂之间未发现表面相交。数据为 .local/stabilizer-before-20261211/surface-check.json；离散表面采样不等同于连续实体碰撞证明。
- 实际浏览器验证手柄拖动：机身约5.40度/0.71度，反向补偿后姿态误差约0.158度；松开后自然归位。
- 实际屏幕点击从横屏变为竖屏，机身及三轴补偿仍为零；没有触发手柄晃动。
- 实际验证正常拍摄、自拍自动轻晃；自拍光轴始终保持+Z，没有自动切回正常拍摄方向。
- 实际验证原有开机动画执行时手持按钮禁用，结束后机身及补偿归零，并恢复正常拍摄目标。
- 已检查窄窗口及1366×900双栏布局，并恢复浏览器临时尺寸设置。
- Astro检查0 errors、0 warnings，7个既有DesignerDesk hints；生产构建通过。

## 修改文件

- apps/site/src/components/pocket-camera/PocketStabilizer.ts：新增机身阻尼及机械姿态补偿。
- apps/site/src/components/pocket-camera/PocketCamera3DLab.tsx：接入交互、拾取分区、对比按钮及读数。
- apps/site/src/styles/pocket-camera-3d-lab.css：测试控制区样式与减少动态效果支持。
- apps/site/tests/pocket-stabilizer.test.ts：新增验证。
- 本验收文档及.local测试证据。

等待用户验收，不继续正式首页整合或相册开发。
