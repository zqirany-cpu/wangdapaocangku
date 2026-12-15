# Pocket 3 三态校准与验收记录

2026-12-11。只修改独立测试页 http://127.0.0.1:4321/previews/pocket-camera-3d/ 。正式首页未改，原 pocket3.glb / pocket3-rigged.glb 保留。

## 最终姿态

以下是相对工作基准的页面控制值，不是 DJI 出厂电机遥测角。

| 姿态 | Pan | Tilt | Roll | Screen |
|---|---:|---:|---:|---:|
| ShutdownPose | 90 | -181.182545 | -90 | 0 |
| ReadyPose | 0 | 0 | 0 | 90 |
| SelfiePose | -180 | 0 | 0 | 90 |

对应导入模型的原始偏移分别为 (90,0,0,0)、(0,181.182545,90,90)、(-180,181.182545,90,90)，顺序为 Pan/Tilt/Roll/Screen。由镜头节点真实光轴计算，额外补偿约1.182545度的导入姿态偏角。工作零位减去导入模型的 Tilt 181.182545、Roll 90；归零恢复保存的工作姿态，不设置单位四元数。完整数值见 pocket3-poses/pose-parameters.json。

原模型的光学正面朝向连接支架；必须区别光学方向与电机端盖方向。工作态镜头朝机身屏幕的反方向，自拍态朝屏幕操作者；三态光轴分别为模型 +X、-Z、+Z。光轴反向角由方向向量计算，用于修正导入模型基准，不是附加自检翻转。原始关机停放不再用作工作 0 度。

## 参考与动作

以用户新视频 039e291191ee84762754ad089e1a3749.mp4 为主要依据：约 0.47–0.93 秒停放、1.63–1.97 秒云台展开、2.10 秒可识别亮屏、5.47–6.40 秒切换自拍。原生 29.9957 fps。连续关键帧在 .local/pocket3-video-calibration-20261211/video2。

启动先转屏，再同步展开云台至工作态，最后亮屏；自拍是单独 Pan 转向，保持工作 Tilt/Roll 基准。移除没有画面依据的摇摆、自检序列。连续点击在动画执行期间锁定；减少动态效果时直接到目标姿态。关键帧按钮可以暂停检查展开途中。

## 实际问题及处理

1. 旧 Tilt 使用 X 轴及偏离真实接合环的轴心，导致镜头离座。新轴由两端接合圆拟合，定位到 (-0.002890539444,1.26702398647,-0.119452475031)，轴线源方向为 Y，运行时正方向取 -Y。转子及刚性附件保持同一分支，只改变 Quaternion，不平移镜头。
2. 原始导入零位、工作零位、自拍方向混用；现已独立保存三套姿态，页面读数以工作态为基准。
3. Object_8 后侧连接壳旋转时撞 Object_5/45。副本将后侧 mating surface 限制在源 Z=0.107，调整130个POSITION顶点，最大退让约0.013693模型单位；没有改外侧支臂或添加遮缝件。
4. Object_37 固定内盖上下内唇与转子 Object_11 相交，按拟合轴径向清隙到0.101。只改端部内缘；拓扑、UV、法线和其余几何保持。原文件不覆盖。
5. 实验室原先将前端光学盖片全部处理为不透明材质，遮住镜头。现在仅对已有光学盖片恢复透明显示，并区分实际圆形光学结构与后侧散热鳍片。保持原实验室灰色材质风格。

## 已完成检查

- 真实 GLB 11项测试通过：原 Quaternion叠加、工作归零、三态光轴、接合轴端、工作±30度、组合Pan/Roll、修改字节白名单、原模型哈希与两份副本一致。
- 几何 BVH 扫描122个姿态样本，覆盖展开轨迹与工作Tilt -30至+30每1度，rotor/fixed/outer表面相交均0。数据见 .local/tilt-audit-20261210/three-pose-path-intersections.json。
- 表皮 Mesh 非封闭实体；该结果是离散采样的表面交叉检查，不等价于连续实体碰撞证明。原始两端极细接缝保留，未随角度放大。
- 页面实际执行开机动画到 ReadyPose，自拍动画到 SelfiePose；归零读数0/0/0/90，自拍读数-180/0/0/90，关机读数90/-181.182545/-90/0。
- 已实际查看三态页面截图；窄窗口下把视角按钮移至Canvas下方，避免挡住镜头。
- Astro检查0 errors、0 warnings，7个既有DesignerDesk hints；构建通过。

## 验收素材与限制

pocket3-poses 下提供三态PNG、合并对照图及 startup.mp4 / selfie.mp4。它们是依据实际校准副本和相同姿态变换离线生成的验证渲染，不是网页截图或网页录屏。动画视频省略透明光学盖片的反光，以便看清内部镜头，不改变机械轮廓或运动层级。实际页面截图已通过浏览器显示检查，但当前浏览器工具没有录屏导出能力，因此用户要求的两段网页录屏尚未完成，不能将离线动画冒充录屏。

## 修改文件

- apps/site/src/components/pocket-camera/PocketCameraRig.ts
- apps/site/src/components/pocket-camera/PocketCamera3DLab.tsx
- apps/site/src/styles/pocket-camera-3d-lab.css
- apps/site/tests/pocket-camera-rig.test.ts
- content/media/models/pocket3-tilt-calibrated.glb
- apps/site/public/local-models/pocket3-tilt-calibrated.glb
- 本文、参考诊断及 docs/pocket3-poses 验收素材

保留 .local/tilt-before-20261210 与本轮几何修改清单，可恢复原版。等待用户验收，不进入正式首页整合。
