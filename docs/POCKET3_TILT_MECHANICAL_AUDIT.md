> 本文为早期诊断记录。最终三态定义、工作零位、清隙范围及验收限制以 [三态验收记录](POCKET3_THREE_POSES_ACCEPTANCE.md) 为准。

# Pocket 3 Tilt 机械连接审查与校准副本

日期：2026-12-11。项目：G:\112211\Gemini\网站\miyoshi-redesign。测试入口：[3D 机械轴实验室](http://127.0.0.1:4321/previews/pocket-camera-3d/)。

## 结论与本轮范围

旧代码绕偏置的 X 轴转动镜头，而模型实际的两端轴承接合沿源坐标 Y 轴排列，因此镜头端面随角度离开 C 形支架。问题同时包含错误轴线、错误轴心，以及把原模型停放姿态直接用作工作姿态；不是只换一个 Pivot 名称可以解决。

经授权，保留原 GLB，生成独立的 `pocket3-tilt-calibrated.glb`。副本保留原始停放姿态与 Pan、Roll、Screen 的 TRS／控制轴；Tilt 在真实轴承位置旋转。工作与关机使用独立姿态，开机只改变 Pan、Roll、Screen，Tilt 保持 0°。固定侧 Object_37 两端内唇另外做了批准的局部避让，解决正确轴线下仍存在的浅穿透。

运行时及真实 GLB 的 9 项自动测试已通过。最终正面、侧面、接合放大图与实际操控验收由预览页完成；本记录不把圆心测试等同于全部视觉验收。

## 原文件与证据

- 原 `pocket3-rigged.glb`：231 个节点、110 个 Mesh；原模型、rigged 模型与源 glTF 均无 animation 或 skin。
- 原始下载包只有 glTF、BIN 与纹理，没有 .blend 或生成当前 rig 的脚本。
- [逐节点 TRS、世界矩阵与哈希基线](../.local/tilt-audit-20261210/code-rig-baseline.json)。
- [修改前哈希与备份](../.local/tilt-before-20261210/before-hashes.json)。
- 原 rigged SHA256：`89bca327d9d2bebd91f679969c624001ec0df8b77e72ebc7593ce9628dc81602`。
- 原未绑定模型 SHA256：`6c68194d7847db2586803abe7bd179bba12668525e693c92d0280e577cea184d`。
- 模型元数据为 Sketchfab Standard 来源，不能称为开源模型；本轮不上传或重新分发模型。

## 几何划分与第六节问题报告

名称不作为机械功能判断。审查使用实际三角形、端面、圆形接合环及相交测试。GLTFLoader 会清理名字空格，运行时以 `userData.name` 保留的原名定位。

~~~text
PanPivot
└─ 上部外侧支撑总成
   └─ RollPivot
      ├─ Cam tilt_18      固定侧：5 Mesh
      └─ TiltPivot        改为实际轴承中心，沿真实轴线旋转
         └─ Cam Rotate_12 转动侧：12 Mesh
~~~

| 分支 | Mesh | 实际作用及处理 |
| --- | --- | --- |
| 固定侧 | Object_8 | C 形支架与两端圆形接合环，保持原几何 |
| 固定侧 | Object_35、37、39、41 | 固定支架附属结构；37 为内唇避让对象，其余不变 |
| 转动侧 | Object_11 | 镜头主体／转子外壳，包含两端轴承端面 |
| 转动侧 | Object_25 | 镜头分支的独立薄盖，保持原刚性关系 |
| 转动侧 | Object_27、29、31、33、13、15、17、19、21、23 | 与镜头刚性连接的附属部件，随 Tilt 转动 |

1. **没有发现固定支架和镜头被不可拆地合并成同一个 Mesh。** 当前 12 个运动 Mesh 与 5 个固定 Mesh 可以明确分别绑定，不需要为分组进行 Blender 拆分。
2. 原模型已有真实 Y 轴方向的端面与接合座圈，没有对应旧 X 轴的同轴连接面。不能继续使用横向 X Pivot，并加遮缝块掩盖不接合。
3. 不需要凭空重做电机或支架连接件。需要的是使用已有轴承结构、正确工作姿态，以及修正局部内唇干涉。
4. 仅在新副本中收紧 Object_37 的两端内唇；未新增 Mesh、遮缝件或修改外侧 C 架。该局部修正通过受控顶点导出完成，不要求再用 Blender 拆分或重建整个模型。

[正向彩色诊断](../.local/tilt-audit-20261210/front.png)与[侧向彩色诊断](../.local/tilt-audit-20261210/side.png)只用于辨认部件，不是最终完成截图。

## 真实轴心与旧问题量化

以下均为模型源坐标单位，未换算成毫米。圆心来自实际端面顶点拟合，不使用包围盒中心。

| 接合圆 | 平面 Y | 圆心 X | 圆心 Z | 半径 |
| --- | ---: | ---: | ---: | ---: |
| 转子端 A／Object_11 | 1.131166 | -0.0028906762 | -0.1194524782 | 0.09949227 |
| 转子端 B／Object_11 | 1.402882 | -0.0028904027 | -0.1194524719 | 0.09949234 |
| C 架外环 A／Object_8 | 1.135161 | -0.0030492970 | -0.1196504735 | 0.10765373 |
| C 架外环 B／Object_8 | 1.398576 | -0.0030493671 | -0.1196498808 | 0.10765374 |

~~~text
轴线上点 p = (-0.002890539444, 1.267023986470, -0.119452475031)
测量单位方向 a = (0, 1, 0)
L(t) = p + t·a
~~~

转子拟合最大残差约 0.00001998，支架约 0.00000131。C 架内环半径约 0.10251，支架与转子拟合圆心存在约 0.000254 的原始微小偏心。

旧 Pivot 原点为 `(0.071942878069, 1.262490823307, -0.120496615792)`，旧世界旋转方向约 X。旧原点到拟合 Y 轴的垂距约 0.07484；这是点到轴的距离，不能误称两条无限轴线的最短距离。

| Tilt | 旧绑定端 A 中心位移 | 旧绑定端 B 中心位移 |
| --- | ---: | ---: |
| -30° | 0.06798088 | 0.07267383 |
| -20° | 0.04561007 | 0.04875869 |
| 0° | 0 | 0 |
| +20° | 0.04561007 | 0.04875869 |
| +30° | 0.06798088 | 0.07267383 |

[拟合数据](../.local/tilt-audit-20261210/bearing-fit.json)记录原始点数及残差。旧候选相交记录保留用于对照，不作为副本通过证据。

## 实际副本变更

[导出脚本](../.local/tilt-audit-20261210/export-calibrated.mjs)与[副本逐项报告](../.local/tilt-audit-20261210/calibrated-copy-report.json)可复现本轮改动。

- 新文件分别位于 `content/media/models/pocket3-tilt-calibrated.glb` 与 `apps/site/public/local-models/pocket3-tilt-calibrated.glb`，二者字节相同。
- SHA256：`8e2c5e03819f7523990c653ac87fdcdbff1ae62af297f2e5f7d47068e02dcbd2`。
- JSON 只增加 `asset.extras.pocketTiltBinding`，改动 TiltPivot／唯一子 Cam Rotate_12 的 translation，以及 Object_37 POSITION accessor 的必要最小值。
- TiltPivot 移至真实轴线；反向补偿子节点 translation 保持原零位世界姿态。这是一次性模型标定，运行时不平移镜头。
- PanPivot、RollPivot、ScreenPivot 的原 TRS、节点层级与名称不变；没有新增 RestCalibration 组。
- 唯一几何例外为 Object_37 POSITION accessor 935／bufferView 935 的 20 个 accessor 顶点，即 8 个唯一位置。实际改动 102 字节，最大源单位位移约 0.00077767；其自身最小 Z 略变化，不声称所有局部包围盒完全不变。
- 索引、法线、UV、材质、纹理和其余 Mesh 的二进制保持原样。

绑定元数据明确记录轴心、轴向、固定／运动分支、顶点避让和端面观察点。实际运行 `axisLocal` 为 `[-1.5075935879321616e-7, -0.9999999999999886, -4.557651124097258e-9]`；符号用于约定正 Tilt 方向，几何测量 `shaftDirectionWorld` 仍为正 Y，二者不能混用。

## 关机、工作姿态和归零

[运行时绑定](../apps/site/src/components/pocket-camera/PocketCameraRig.ts)保存实际导入的 `baseQuaternion`，每次按 `q(θ) = q_base · q_axis(θ)` 计算，不累积误差，也不将基准设成单位 Quaternion。传入 0° 会恢复原始基准。

姿态在刚完成绑定、尚未施加控制角度时，通过方向向量和 signedAngle 计算：

| 状态 | Pan | Roll | Tilt | Screen |
| --- | ---: | ---: | ---: | ---: |
| ShutdownPose／关机 | +90° | 0° | 0° | 0° |
| ReadyPose／工作 | 0° | +90° | 0° | +90° |

工作姿态将测量轴正 Y 转到负 X，构成横向俯仰轴；Tilt 不参与开机动作。Pan 原 Y 轴、Roll 原 Z 轴、Screen 原负 Z 控制保持不变。工作态滑块使用相对 Ready 偏移，不把相对 0° 当作原始导入的局部 Quaternion。

## 已完成的自动验证及限制

命令：`node --test apps/site/tests/pocket-camera-rig.test.ts`，**9／9 通过**。

1. signedAngle 算出正负 90°，拒绝缺失轴或无效方向。
2. 缺失／不合法 GLB 绑定立即报错，不猜测替代轴线。
3. Ready／Shutdown 分离，开机 Tilt 始终 0°。
4. 四轴基准 Quaternion 逐分量叠加，回零精确恢复；position／scale 不被角度更新改变。
5. -30°、-20°、0°、+20°、+30° 的两端轴心在停放、工作与组合 Pan／Roll 下保持固定，偏差小于 1e-6。
6. 两端轴向细缝约 0.000579／0.000268 保持原值，未伪称绝对零缝隙。元数据观察点是端面轴投影，不是采样的表皮接触点。
7. Pan／Roll／Screen 原始 TRS 完全相同；除批准的 Object_37 外，全体 Mesh 原零位世界顶点保持一致。
8. 原 rigged 文件哈希不变；材质、纹理、Mesh 定义及节点层级相同。
9. 二进制差异只出现在批准的 Object_37 20 个 POSITION 顶点，两份副本完全相同。

实际写出副本重新导出世界三角形后，[独立相交复核](../.local/tilt-audit-20261210/calibrated-serialized-intersections.json)在 -30° 到 +30°、每 1° 的 61 角，对运动侧与固定侧／外侧结构进行双向表面交叉检测，均为 0。Object_37／Object_11 的表皮非封闭，因此不把该结果表述为实体体积或穿透深度测量。轴线不漂移、端面间距不变与表面交叉检测不能替代正面、侧面、接合放大图和用户实际操控验收。

`npm run check --workspace @folio/site`：88 文件，0 errors、0 warnings；7 hints 均为无关 DesignerDesk 既有未使用变量，本轮未修改。

完成本轮后等待用户验收，不进入下一阶段。

## 变换依据

[Three.js 官方 Object3D](https://github.com/mrdoob/three.js/blob/dev/docs/pages/Object3D.html.md)说明 `attach` 保持世界变换，并提示非均匀缩放的限制。当前模型存在局部负尺度和嵌套旋转，应使用完整世界矩阵检查，不能只读一层欧拉角。

绕点 p 旋转为 `v' = p + R·(v-p)`；轴上点必须不变。世界轴心转父空间使用父世界矩阵逆，测量前更新矩阵。绑定轴必须表达在基准局部坐标中，不能把世界坐标方向直接当作局部轴。
