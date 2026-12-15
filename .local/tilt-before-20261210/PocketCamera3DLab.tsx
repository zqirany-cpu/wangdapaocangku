import { useEffect, useRef, useState } from "react";
// @ts-expect-error three 未安装 @types/three，沿用项目 Lanyard 组件的运行时引入方式
import * as THREE from "three";
// @ts-expect-error three/examples/jsm 未安装类型声明
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
// @ts-expect-error three/examples/jsm 未安装类型声明
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import gsap from "gsap";
import PocketCamera from "./PocketCamera";

interface RigState {
  panDeg: number;
  tiltDeg: number;
  rollDeg: number;
  screenDeg: number;
}

interface PivotDebugInfo {
  name: string;
  color: string;
  parent: string;
  child: string;
  worldPos: string;
  axis: string;
}

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

function buildLabEnvironment(renderer: any): any {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x181a1f);
  const geo = new THREE.PlaneGeometry(1, 1);
  const mats: any[] = [];
  const panel = (intensity: number, pos: [number, number, number], scale: [number, number]) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(intensity, intensity, intensity),
      side: THREE.DoubleSide
    });
    mats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.scale.set(scale[0], scale[1], 1);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  };
  panel(2.4, [0, 5.5, 6.5], [8, 3.6]);
  panel(1.8, [-5.5, 1.5, 5.5], [2.4, 8]);
  panel(1.4, [5.5, 1.0, 4.5], [2.0, 7]);
  panel(0.7, [0, -5, 2], [9, 4]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  geo.dispose();
  mats.forEach(m => m.dispose());
  return target;
}

function createPivotMarker(hexColor: number, axisSize = 0.28): any {
  const group = new THREE.Group();
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.038, 16, 16),
    new THREE.MeshBasicMaterial({ color: hexColor, depthTest: false })
  );
  sphere.renderOrder = 999;
  const axes = new THREE.AxesHelper(axisSize);
  axes.renderOrder = 998;
  group.add(sphere);
  group.add(axes);
  group.visible = false;
  return group;
}

export default function PocketCamera3DLab() {
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [debugMode, setDebugMode] = useState(false);
  const [debugInfo, setDebugInfo] = useState<PivotDebugInfo[]>([]);
  const [rig, setRig] = useState<RigState>({
    panDeg: 0,
    tiltDeg: 0,
    rollDeg: 0,
    screenDeg: 0
  });
  const [statusLabel, setStatusLabel] = useState("全部归零（原始校准态）");

  const rigRef = useRef<RigState>(rig);
  rigRef.current = rig;
  const debugModeRef = useRef(debugMode);
  debugModeRef.current = debugMode;

  const pivotsRef = useRef<{
    panPivot: any | null;
    rollPivot: any | null;
    tiltPivot: any | null;
    screenPivot: any | null;
    panBaseQ: any;
    rollBaseQ: any;
    tiltBaseQ: any;
    screenBaseQ: any;
    markers: any[];
    tiltMeshes: any[];
  }>({
    panPivot: null,
    rollPivot: null,
    tiltPivot: null,
    screenPivot: null,
    panBaseQ: new THREE.Quaternion(),
    rollBaseQ: new THREE.Quaternion(),
    tiltBaseQ: new THREE.Quaternion(),
    screenBaseQ: new THREE.Quaternion(),
    markers: [],
    tiltMeshes: []
  });

  const controlsRef = useRef<any>(null);
  const cameraRef = useRef<any>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envTarget = buildLabEnvironment(renderer);
    scene.environment = envTarget.texture;

    const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
    camera.position.set(0, 0.12, 5.6);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.8;
    controls.maxDistance = 12;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(-2.5, 4.2, 4.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdce6f5, 0.8);
    rimLight.position.set(3.5, 1.5, -3.5);
    scene.add(rimLight);

    const loader = new GLTFLoader();
    loader.load(
      "/local-models/pocket3-rigged.glb",
      (gltf: any) => {
        const model = gltf.scene;
        model.updateMatrixWorld(true);

        let panPivot: any = null;
        let rollPivot: any = null;
        let tiltPivot: any = null;
        let screenPivot: any = null;

        model.traverse((obj: any) => {
          if (obj.name === "PanPivot") panPivot = obj;
          if (obj.name === "RollPivot") rollPivot = obj;
          if (obj.name === "TiltPivot") tiltPivot = obj;
          if (obj.name === "ScreenPivot") screenPivot = obj;

          if (obj.isMesh && obj.material) {
            const matName = obj.material.name || "";
            if (matName === "Material.001") {
              obj.material = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.58, metalness: 0.25 });
            } else if (matName === "mat_2.002") {
              obj.material = new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.42, metalness: 0.45 });
            } else {
              obj.material = new THREE.MeshStandardMaterial({ color: 0x26292f, roughness: 0.5, metalness: 0.35 });
            }
          }
        });

        // 归一化缩放并居中到世界原点（Blender 导出已对齐 0° 镜头朝前 +Z，无需二次旋转）
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const normScale = 2.6 / maxDim;

        const rootRig = new THREE.Group();
        rootRig.name = "Pocket3NormalizedRig";
        rootRig.add(model);
        model.scale.setScalar(normScale);
        model.position.set(-center.x * normScale, -center.y * normScale, -center.z * normScale);
        scene.add(rootRig);
        rootRig.updateMatrixWorld(true);

        const markers: any[] = [];
        const infos: PivotDebugInfo[] = [];
        const fmtPos = (v: any) => `(${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)})`;

        // 直接使用 Blender 导出的 4 个正交 Empty 机械轴心
        if (panPivot) {
          const wp = new THREE.Vector3();
          panPivot.getWorldPosition(wp);
          const m = createPivotMarker(0xef4444, 0.22);
          panPivot.add(m);
          markers.push(m);
          pivotsRef.current.panPivot = panPivot;
          pivotsRef.current.panBaseQ.copy(panPivot.quaternion);
          infos.push({
            name: "PanPivot（航向·Blender）",
            color: "#ef4444",
            parent: panPivot.parent?.name || "Pocket3_RigRoot",
            child: "Cam Z Rotate_22",
            worldPos: fmtPos(wp),
            axis: "局部 Y 轴（水平转向）"
          });
        }

        if (rollPivot) {
          const wp = new THREE.Vector3();
          rollPivot.getWorldPosition(wp);
          const m = createPivotMarker(0x3b82f6, 0.18);
          rollPivot.add(m);
          markers.push(m);
          pivotsRef.current.rollPivot = rollPivot;
          pivotsRef.current.rollBaseQ.copy(rollPivot.quaternion);
          infos.push({
            name: "RollPivot（横滚·Blender）",
            color: "#3b82f6",
            parent: rollPivot.parent?.name || "PanBranch",
            child: "Cam tilt_18",
            worldPos: fmtPos(wp),
            axis: "局部 Z 轴（光轴横滚）"
          });
        }

        if (tiltPivot) {
          const wp = new THREE.Vector3();
          tiltPivot.getWorldPosition(wp);
          const m = createPivotMarker(0x22c55e, 0.18);
          // 额外绘制贯穿镜头左右耳轴的绿色俯仰轴方向线
          const axisLineGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.72, 12);
          axisLineGeo.rotateZ(Math.PI / 2);
          const axisLine = new THREE.Mesh(
            axisLineGeo,
            new THREE.MeshBasicMaterial({ color: 0x22c55e, depthTest: false })
          );
          axisLine.renderOrder = 997;
          m.add(axisLine);
          tiltPivot.add(m);
          markers.push(m);

          const tiltMeshes: any[] = [];
          tiltPivot.traverse((child: any) => {
            if (child.isMesh && child.material && "emissive" in child.material) {
              tiltMeshes.push(child);
            }
          });
          pivotsRef.current.tiltMeshes = tiltMeshes;
          pivotsRef.current.tiltPivot = tiltPivot;
          pivotsRef.current.tiltBaseQ.copy(tiltPivot.quaternion);
          infos.push({
            name: "TiltPivot（俯仰·耳轴）",
            color: "#22c55e",
            parent: tiltPivot.parent?.name || "RollPivot",
            child: `Cam Rotate_12 (${tiltMeshes.length} Meshes)`,
            worldPos: fmtPos(wp),
            axis: "局部 X 轴（左右耳轴纯点头俯仰）"
          });
        }

        if (screenPivot) {
          const wp = new THREE.Vector3();
          screenPivot.getWorldPosition(wp);
          const m = createPivotMarker(0xeab308, 0.22);
          screenPivot.add(m);
          markers.push(m);
          pivotsRef.current.screenPivot = screenPivot;
          pivotsRef.current.screenBaseQ.copy(screenPivot.quaternion);
          infos.push({
            name: "ScreenPivot（屏幕·Blender）",
            color: "#eab308",
            parent: screenPivot.parent?.name || "Pocket3_RigRoot",
            child: "mesh_18_216.nr_112",
            worldPos: fmtPos(wp),
            axis: "局部 Z 轴（正面平面顺时针 90°）"
          });
        }

        pivotsRef.current.markers = markers;
        setDebugInfo(infos);
        setLoading(false);
      },
      undefined,
      (err: unknown) => {
        setErrorMsg(err instanceof Error ? err.message : "模型加载失败");
        setLoading(false);
      }
    );

    const syncSize = () => {
      const w = Math.max(200, host.clientWidth);
      const h = Math.max(200, host.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(host);

    const qDelta = new THREE.Quaternion();
    let rafId = 0;
    const tick = () => {
      const r = rigRef.current;
      const p = pivotsRef.current;

      // 全部采用 Quaternion 局部旋转，避免欧拉角叠加与万向节锁
      if (p.panPivot) {
        qDelta.setFromAxisAngle(AXIS_Y, THREE.MathUtils.degToRad(r.panDeg));
        p.panPivot.quaternion.copy(p.panBaseQ).multiply(qDelta);
      }
      if (p.rollPivot) {
        qDelta.setFromAxisAngle(AXIS_Z, THREE.MathUtils.degToRad(r.rollDeg));
        p.rollPivot.quaternion.copy(p.rollBaseQ).multiply(qDelta);
      }
      if (p.tiltPivot) {
        qDelta.setFromAxisAngle(AXIS_X, THREE.MathUtils.degToRad(r.tiltDeg));
        p.tiltPivot.quaternion.copy(p.tiltBaseQ).multiply(qDelta);
      }
      if (p.screenPivot) {
        // 顺时针旋转 0° -> 90°（右手坐标系绕 +Z 轴负方向为正面顺时针）
        qDelta.setFromAxisAngle(AXIS_Z, THREE.MathUtils.degToRad(-r.screenDeg));
        p.screenPivot.quaternion.copy(p.screenBaseQ).multiply(qDelta);
      }

      const showMarkers = debugModeRef.current;
      for (const m of p.markers) {
        if (m.visible !== showMarkers) m.visible = showMarkers;
      }
      for (const mesh of p.tiltMeshes) {
        const targetHex = showMarkers ? 0x14532d : 0x000000;
        if (mesh.material.emissive.getHex() !== targetHex) {
          mesh.material.emissive.setHex(targetHex);
        }
      }

      controls.update();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      tlRef.current?.kill();
      ro.disconnect();
      controls.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  const animateRig = (target: Partial<RigState>, label: string, duration = 0.65) => {
    tlRef.current?.kill();
    const proxy = { ...rigRef.current };
    setStatusLabel(label);
    const tl = gsap.timeline();
    tlRef.current = tl;
    tl.to(proxy, {
      ...target,
      duration,
      ease: "power2.inOut",
      onUpdate: () => setRig({ ...proxy })
    });
  };

  const resetAll = () => {
    animateRig({ panDeg: 0, tiltDeg: 0, rollDeg: 0, screenDeg: 0 }, "全部归零（原始校准态）", 0.5);
  };

  const setView = (mode: "front" | "back" | "side" | "iso") => {
    if (!cameraRef.current || !controlsRef.current) return;
    if (mode === "front") {
      cameraRef.current.position.set(0, 0.12, 5.6);
    } else if (mode === "back") {
      cameraRef.current.position.set(0, 0.12, -5.6);
    } else if (mode === "side") {
      cameraRef.current.position.set(5.6, 0.12, 0);
    } else {
      cameraRef.current.position.set(3.8, 0.9, 3.8);
    }
    controlsRef.current.target.set(0, 0, 0);
    controlsRef.current.update();
  };

  return (
    <div style={{ display: "grid", gap: "18px", maxWidth: "1200px", margin: "0 auto", padding: "20px 20px 44px" }}>
      <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 600 }}>DJI Osmo Pocket 3 — 3D 机械轴心校准实验室</h1>
          <p style={{ margin: "4px 0 0", fontSize: "0.82rem", opacity: 0.72 }}>
            基于独立 Pivot Group + Object3D.attach() + Quaternion 局部旋转，按 DJI 官方三轴参数校准。
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setDebugMode(v => !v)}
            style={{
              padding: "6px 12px",
              borderRadius: "999px",
              border: "1px solid currentColor",
              background: debugMode ? "rgba(59,130,246,0.18)" : "transparent",
              cursor: "pointer",
              fontSize: "0.8rem"
            }}
          >
            {debugMode ? "关闭机械轴心调试" : "开启机械轴心调试"}
          </button>
          <span style={{ fontSize: "0.8rem", padding: "5px 10px", borderRadius: "999px", border: "1px solid rgba(128,128,128,0.35)" }}>
            {statusLabel}
          </span>
        </div>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.55fr) minmax(290px, 0.95fr)", gap: "18px", alignItems: "start" }}>
        {/* 左侧：3D 实时画布 */}
        <section style={{ position: "relative", minHeight: "540px", borderRadius: "14px", border: "1px solid rgba(128,128,128,0.22)", background: "radial-gradient(circle at 50% 35%, #24272e 0%, #121418 100%)", overflow: "hidden" }}>
          <div ref={canvasHostRef} style={{ width: "100%", height: "540px" }} />
          {loading && (
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "#fff", fontSize: "0.9rem" }}>
              正在加载并构建独立 Pivot 层级…
            </div>
          )}
          {errorMsg && (
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "#f87171", padding: "20px" }}>
              加载失败：{errorMsg}
            </div>
          )}
          <div style={{ position: "absolute", top: "12px", left: "12px", display: "flex", gap: "6px", flexWrap: "wrap" }}>
            <button type="button" onClick={() => setView("front")} style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.25)", background: "rgba(0,0,0,0.45)", color: "#fff", fontSize: "0.75rem", cursor: "pointer" }}>
              正面视角
            </button>
            <button type="button" onClick={() => setView("back")} style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.25)", background: "rgba(0,0,0,0.45)", color: "#fff", fontSize: "0.75rem", cursor: "pointer" }}>
              背面视角
            </button>
            <button type="button" onClick={() => setView("side")} style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.25)", background: "rgba(0,0,0,0.45)", color: "#fff", fontSize: "0.75rem", cursor: "pointer" }}>
              侧面视角
            </button>
            <button type="button" onClick={() => setView("iso")} style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.25)", background: "rgba(0,0,0,0.45)", color: "#fff", fontSize: "0.75rem", cursor: "pointer" }}>
              斜侧视角
            </button>
          </div>
          <div style={{ position: "absolute", left: "14px", bottom: "12px", color: "rgba(255,255,255,0.72)", fontSize: "0.74rem", pointerEvents: "none" }}>
            鼠标左键旋转视角 · 滚轮缩放 · 右键平移
          </div>
        </section>

        {/* 右侧：DJI 官方范围滑块 + 动作按钮 + 调试信息 + 对比 */}
        <aside style={{ display: "grid", gap: "14px" }}>
          <div style={{ padding: "14px", borderRadius: "12px", border: "1px solid rgba(128,128,128,0.2)", display: "grid", gap: "8px" }}>
            <strong style={{ fontSize: "0.85rem" }}>快捷动作</strong>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <button
                type="button"
                onClick={() => animateRig({ screenDeg: rig.screenDeg > 45 ? 0 : 90 }, rig.screenDeg > 45 ? "屏幕复位竖屏 0°" : "屏幕顺时针横屏 90°", 0.42)}
                style={{ padding: "7px 10px", borderRadius: "8px", border: "1px solid rgba(128,128,128,0.35)", cursor: "pointer", fontSize: "0.8rem" }}
              >
                屏幕竖屏 / 横屏
              </button>
              <button
                type="button"
                onClick={resetAll}
                style={{ padding: "7px 10px", borderRadius: "8px", border: "1px solid rgba(128,128,128,0.35)", cursor: "pointer", fontSize: "0.8rem" }}
              >
                全部归零重置
              </button>
            </div>
          </div>

          <div style={{ padding: "14px", borderRadius: "12px", border: "1px solid rgba(128,128,128,0.2)", display: "grid", gap: "10px", fontSize: "0.8rem" }}>
            <strong style={{ fontSize: "0.85rem" }}>独立机械轴控制（DJI 官方规格范围）</strong>
            <label style={{ display: "grid", gap: "2px" }}>
              <span>Pan 航向轴（-235° ~ +58°）：{Math.round(rig.panDeg)}°</span>
              <input type="range" min={-235} max={58} value={rig.panDeg} onChange={e => { setStatusLabel("调整 Pan 航向轴"); setRig(s => ({ ...s, panDeg: Number(e.target.value) })); }} />
            </label>
            <label style={{ display: "grid", gap: "2px" }}>
              <span>Tilt 俯仰轴（-120° ~ +70°）：{Math.round(rig.tiltDeg)}°</span>
              <input type="range" min={-120} max={70} value={rig.tiltDeg} onChange={e => { setStatusLabel("调整 Tilt 俯仰轴"); setRig(s => ({ ...s, tiltDeg: Number(e.target.value) })); }} />
            </label>
            <label style={{ display: "grid", gap: "2px" }}>
              <span>Roll 横滚轴（-45° ~ +45°）：{Math.round(rig.rollDeg)}°</span>
              <input type="range" min={-45} max={45} value={rig.rollDeg} onChange={e => { setStatusLabel("调整 Roll 横滚轴"); setRig(s => ({ ...s, rollDeg: Number(e.target.value) })); }} />
            </label>
            <label style={{ display: "grid", gap: "2px" }}>
              <span>Screen 屏幕旋转（0° ~ 90°）：{Math.round(rig.screenDeg)}°</span>
              <input type="range" min={0} max={90} value={rig.screenDeg} onChange={e => { setStatusLabel("调整 Screen 旋转"); setRig(s => ({ ...s, screenDeg: Number(e.target.value) })); }} />
            </label>
          </div>

          {debugMode && (
            <div style={{ padding: "12px", borderRadius: "12px", border: "1px solid rgba(59,130,246,0.35)", background: "rgba(59,130,246,0.06)", display: "grid", gap: "6px", fontSize: "0.74rem" }}>
              <strong>机械轴心调试信息（红 Pan · 绿 Tilt · 蓝 Roll · 黄 Screen）</strong>
              {debugInfo.map(item => (
                <div key={item.name} style={{ display: "grid", gap: "1px", paddingLeft: "8px", borderLeft: `3px solid ${item.color}` }}>
                  <span><strong>{item.name}</strong> · {item.axis}</span>
                  <span style={{ opacity: 0.78 }}>层级：{item.parent} → {item.child} · 世界坐标 {item.worldPos}</span>
                </div>
              ))}
            </div>
          )}

          <div style={{ padding: "12px", borderRadius: "12px", border: "1px solid rgba(128,128,128,0.2)", display: "flex", alignItems: "center", justifyContent: "space-around" }}>
            <div style={{ width: "68px" }}>
              <PocketCamera editMode={false} staticPreview orientation="portrait" />
            </div>
            <div style={{ width: "68px" }}>
              <PocketCamera editMode={false} staticPreview orientation="landscape" />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
