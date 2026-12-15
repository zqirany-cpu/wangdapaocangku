from pathlib import Path
p=Path('apps/site/src/components/pocket-camera/PocketCamera3DLab.tsx')
s=p.read_text(encoding='utf-8')
s=s.replace('import PocketCamera from "./PocketCamera";', '''import PocketCamera from "./PocketCamera";
import { applyPocketPose, createCalibratedPoses, createPocketCameraRig, type PocketCameraRig, type PocketPose } from "./PocketCameraRig";

type ModelMode = "calibrated" | "original";
const REFERENCE_FPS = 30.231176397288944;
const VIDEO_CUES = { screenStart: 15, screenMiddle: 22.5, screenEnd: 30, panStart: 43, panEnd: 55, rollStart: 45, rollEnd: 54, screenLight: 60, ready: 61 };''')
a=s.index('interface RigState {');b=s.index('\ninterface PivotDebugInfo',a)
s=s[:a]+'type RigState = PocketPose;\n'+s[b:]
s=s.replace('  const [loading, setLoading] = useState(true);','''  const [loading, setLoading] = useState(true);
  const [modelMode, setModelMode] = useState<ModelMode>("calibrated");
  const [phase, setPhase] = useState<"off" | "booting" | "ready">("off");
  const calibratedRigRef = useRef<PocketCameraRig | null>(null);
  const posesRef = useRef<ReturnType<typeof createCalibratedPoses> | null>(null);
  const screenLightRef = useRef(0);''')
s=s.replace('useState("全部归零（原始校准态）")','useState("实拍校准 · 关机收纳态")')
s=s.replace('    const renderer = new THREE.WebGLRenderer', '''    setLoading(true);
    setErrorMsg(null);
    calibratedRigRef.current = null;
    posesRef.current = null;
    let disposed = false;
    let loadedModel: any = null;
    let screenDisplay: any = null;
    const disposeModel = (model: any) => {
      const resources = new Set<any>();
      model.traverse((obj: any) => {
        if (obj.geometry) resources.add(obj.geometry);
        const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
        for (const material of materials) {
          resources.add(material);
          for (const value of Object.values(material)) if ((value as any)?.isTexture) resources.add(value);
        }
      });
      resources.forEach(resource => resource.dispose());
    };
    const renderer = new THREE.WebGLRenderer''')
s=s.replace('      "/local-models/pocket3-rigged.glb",','      modelMode === "calibrated" ? "/local-models/pocket3-tilt-calibrated.glb" : "/local-models/pocket3-rigged.glb",')
s=s.replace('''        const model = gltf.scene;
        model.updateMatrixWorld(true);''','''        const model = gltf.scene;
        if (disposed) { disposeModel(model); return; }
        loadedModel = model;
        model.updateMatrixWorld(true);
        if (modelMode === "calibrated") {
          const binding = createPocketCameraRig(model, gltf.asset.extras.pocketTiltBinding);
          calibratedRigRef.current = binding;
          posesRef.current = createCalibratedPoses(binding);
          const pose = posesRef.current.ShutdownPose;
          rigRef.current = { ...pose };
          setRig({ ...pose });
          setPhase("off");
          setStatusLabel("ShutdownPose · 侧向收纳 / 竖屏黑屏");
        } else {
          const pose = { panDeg: 0, tiltDeg: 0, rollDeg: 0, screenDeg: 0 };
          rigRef.current = pose;
          setRig(pose);
          setPhase("ready");
          setStatusLabel("原模型对照 · 旧 X 轴绑定");
        }
        screenLightRef.current = 0;''')
s=s.replace('''            const matName = obj.material.name || "";''','''            const previousMaterial = obj.material;
            const matName = previousMaterial.name || "";''')
s=s.replace('''              obj.material = new THREE.MeshStandardMaterial({ color: 0x26292f, roughness: 0.5, metalness: 0.35 });
            }
          }
        });''','''              obj.material = new THREE.MeshStandardMaterial({ color: 0x26292f, roughness: 0.5, metalness: 0.35 });
            }
            previousMaterial.dispose();
          }
        });

        // A screen-only light surface follows the existing ScreenPivot; its mechanics stay unchanged.
        if (screenPivot && modelMode === "calibrated") {
          const displayCanvas = document.createElement("canvas");
          displayCanvas.width = 512;
          displayCanvas.height = 1024;
          const ctx = displayCanvas.getContext("2d");
          if (!ctx) throw new Error("无法创建屏幕预览纹理");
          ctx.fillStyle = "#090d11";
          ctx.fillRect(0, 0, 512, 1024);
          ctx.translate(256, 512);
          ctx.rotate(Math.PI / 2);
          ctx.textAlign = "center";
          ctx.fillStyle = "#f5f4ed";
          ctx.font = "500 42px sans-serif";
          ctx.fillText("READY", 0, 10);
          const texture = new THREE.CanvasTexture(displayCanvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          const shape = new THREE.Shape();
          const w = 0.259, h = 0.454, radius = 0.015;
          shape.moveTo(-w / 2 + radius, -h / 2);
          shape.lineTo(w / 2 - radius, -h / 2);
          shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + radius);
          shape.lineTo(w / 2, h / 2 - radius);
          shape.quadraticCurveTo(w / 2, h / 2, w / 2 - radius, h / 2);
          shape.lineTo(-w / 2 + radius, h / 2);
          shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - radius);
          shape.lineTo(-w / 2, -h / 2 + radius);
          shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + radius, -h / 2);
          const geometry = new THREE.ShapeGeometry(shape);
          const uv = geometry.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + w / 2) / w, (uv.getY(i) + h / 2) / h);
          screenDisplay = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, toneMapped: false }));
          screenDisplay.name = "ReferenceScreenReadout";
          const local = new THREE.Matrix4().copy(screenPivot.matrixWorld).invert().multiply(new THREE.Matrix4().makeTranslation(0, 0.64888, 0.1409));
          local.decompose(screenDisplay.position, screenDisplay.quaternion, screenDisplay.scale);
          screenPivot.add(screenDisplay);
        }''')
s=s.replace('// 归一化缩放并居中到世界原点（Blender 导出已对齐 0° 镜头朝前 +Z，无需二次旋转）','// 按 canonical 模型包围盒归一化；独立姿态在此之后应用，机身保持静止。')
s=s.replace('''          axisLineGeo.rotateZ(Math.PI / 2);''','''          const tiltAxis = calibratedRigRef.current ? calibratedRigRef.current.tilt.axisLocal : AXIS_X;
          axisLineGeo.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(AXIS_Y, tiltAxis)));''')
s=s.replace('''            axis: "局部 X 轴（左右耳轴纯点头俯仰）"''','''            axis: modelMode === "calibrated" ? "接合圆拟合轴 · 工作态正角抬头" : "旧局部 X 轴（错误绑定对照）"''')
s=s.replace('''      const p = pivotsRef.current;

      // 全部采用 Quaternion''','''      const p = pivotsRef.current;
      if (calibratedRigRef.current) {
        applyPocketPose(calibratedRigRef.current, r);
        if (screenDisplay) screenDisplay.material.opacity = screenLightRef.current;
        return;
      }

      // 全部采用 Quaternion''')
s=s.replace('''      cancelAnimationFrame(rafId);
      tlRef.current?.kill();''','''      disposed = true;
      cancelAnimationFrame(rafId);
      tlRef.current?.kill();
      if (loadedModel) disposeModel(loadedModel);
      calibratedRigRef.current = null;
      posesRef.current = null;
      pivotsRef.current.panPivot = null;
      pivotsRef.current.rollPivot = null;
      pivotsRef.current.tiltPivot = null;
      pivotsRef.current.screenPivot = null;
      pivotsRef.current.markers = [];
      pivotsRef.current.tiltMeshes = [];''')
s=s.replace('''  }, []);

  const animateRig''','''  }, [modelMode]);

  const showReferencePose = (name: "ShutdownPose" | "ReadyPose") => {
    if (!posesRef.current) throw new Error("校准姿态尚未加载");
    tlRef.current?.kill();
    const pose = { ...posesRef.current[name] };
    rigRef.current = pose;
    setRig(pose);
    screenLightRef.current = name === "ReadyPose" ? 1 : 0;
    setPhase(name === "ReadyPose" ? "ready" : "off");
    setStatusLabel(name === "ReadyPose" ? "ReadyPose · 工作基准" : "ShutdownPose · 侧向收纳 / 竖屏黑屏");
  };

  const runReferenceStartup = () => {
    if (!posesRef.current) throw new Error("校准姿态尚未加载");
    if (phase === "booting") return;
    const { ShutdownPose, ReadyPose } = posesRef.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { showReferencePose("ReadyPose"); return; }
    tlRef.current?.kill();
    const proxy = { ...ShutdownPose };
    rigRef.current = { ...proxy };
    setRig({ ...proxy });
    screenLightRef.current = 0;
    setPhase("booting");
    setStatusLabel("实拍开机 · 屏幕旋转 → Pan / Roll 展开 → 点亮");
    const update = () => { rigRef.current = { ...proxy }; setRig({ ...proxy }); };
    const time = (frame: number) => frame / REFERENCE_FPS;
    const tl = gsap.timeline({ onComplete: () => {
      rigRef.current = { ...ReadyPose }; setRig({ ...ReadyPose });
      screenLightRef.current = 1; setPhase("ready"); setStatusLabel("ReadyPose · 工作基准");
    } });
    tlRef.current = tl;
    tl.to(proxy, { screenDeg: ReadyPose.screenDeg / 2, duration: time(VIDEO_CUES.screenMiddle - VIDEO_CUES.screenStart), ease: "none", onUpdate: update }, time(VIDEO_CUES.screenStart));
    tl.to(proxy, { screenDeg: ReadyPose.screenDeg, duration: time(VIDEO_CUES.screenEnd - VIDEO_CUES.screenMiddle), ease: "none", onUpdate: update }, time(VIDEO_CUES.screenMiddle));
    tl.to(proxy, { panDeg: ReadyPose.panDeg, duration: time(VIDEO_CUES.panEnd - VIDEO_CUES.panStart), ease: "power1.inOut", onUpdate: update }, time(VIDEO_CUES.panStart));
    tl.to(proxy, { rollDeg: ReadyPose.rollDeg, duration: time(VIDEO_CUES.rollEnd - VIDEO_CUES.rollStart), ease: "power1.inOut", onUpdate: update }, time(VIDEO_CUES.rollStart));
    tl.to(screenLightRef, { current: 1, duration: time(VIDEO_CUES.ready - VIDEO_CUES.screenLight), ease: "none" }, time(VIDEO_CUES.screenLight));
  };

  const animateRig''')
s=s.replace('''  const animateRig = (target: Partial<RigState>, label: string, duration = 0.65)''','''  const animateRig = (target: Partial<RigState>, label: string, duration = 0.35)''')
s=s.replace('''    animateRig({ panDeg: 0, tiltDeg: 0, rollDeg: 0, screenDeg: 0 }, "全部归零（原始校准态）", 0.5);''','''    if (modelMode === "calibrated") showReferencePose("ReadyPose");
    else animateRig({ panDeg: 0, tiltDeg: 0, rollDeg: 0, screenDeg: 0 }, "原模型基准复位");''')
s=s.replace('''  return (
    <div style={{ display: "grid",''','''  const readyRoll = modelMode === "calibrated" && posesRef.current ? posesRef.current.ReadyPose.rollDeg : 0;
  const controlsDisabled = loading || phase !== "ready";

  return (
    <div className="pocket3-lab" style={{ display: "grid",''')
s=s.replace('''基于独立 Pivot Group + Object3D.attach() + Quaternion 局部旋转，按 DJI 官方三轴参数校准。''','''实拍开机参考 · 独立关机与工作姿态 · 接合圆轴线校准副本''')
s=s.replace('''      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.55fr) minmax(290px, 0.95fr)",''','''      <div className="pocket3-lab-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.55fr) minmax(290px, 0.95fr)",''')
s=s.replace('''            <strong style={{ fontSize: "0.85rem" }}>快捷动作</strong>''','''            <label style={{ display: "grid", gap: "5px" }}>模型对照
              <select value={modelMode} disabled={phase === "booting"} onChange={event => { tlRef.current?.kill(); setModelMode(event.target.value as ModelMode); }}>
                <option value="calibrated">机械校准副本</option><option value="original">原模型与旧 Tilt 绑定</option>
              </select>
            </label>
            <strong style={{ fontSize: "0.85rem" }}>实拍姿态与开机</strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              <button type="button" disabled={loading || modelMode !== "calibrated" || phase === "booting"} onClick={runReferenceStartup}>重放实拍开机</button>
              <button type="button" disabled={loading || modelMode !== "calibrated" || phase === "booting"} onClick={() => showReferencePose("ShutdownPose")}>关机姿态</button>
              <button type="button" disabled={loading || modelMode !== "calibrated" || phase === "booting"} onClick={() => showReferencePose("ReadyPose")}>工作姿态</button>
            </div>''')
s=s.replace('''onClick={() => animateRig({ screenDeg:''','''disabled={controlsDisabled} onClick={() => animateRig({ screenDeg:''')
s=s.replace('''"屏幕顺时针横屏 90°", 0.42)''','''"屏幕顺时针横屏 90°", 0.35)''')
s=s.replace('''                onClick={resetAll}''','''                disabled={loading || phase === "booting"} onClick={resetAll}''')
s=s.replace('''全部归零重置''','''工作基准归零''')
s=s.replace('''独立机械轴控制（DJI 官方规格范围）''','''独立机械轴控制（相对工作基准）''')
s=s.replace('<input type="range"','<input disabled={controlsDisabled} type="range"')
s=s.replace('''{Math.round(rig.rollDeg)}°''','''{Math.round(rig.rollDeg - readyRoll)}°''')
s=s.replace('''value={rig.rollDeg}''','''value={rig.rollDeg - readyRoll}''')
s=s.replace('''rollDeg: Number(e.target.value)''','''rollDeg: Number(e.target.value) + readyRoll''')
s=s.replace('''onClick={() => { tlRef.current?.kill(); setStatusLabel("Tilt 机械连接验收"); setRig(s => ({ ...s, tiltDeg: angle })); }}''','''disabled={loading || phase === "booting"} onClick={() => {
                  tlRef.current?.kill();
                  if (modelMode === "calibrated" && phase === "off") showReferencePose("ReadyPose");
                  setStatusLabel("Tilt 机械连接验收"); setRig(s => ({ ...s, tiltDeg: angle }));
                }}''')
p.write_text(s,encoding='utf-8')
