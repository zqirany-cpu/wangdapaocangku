import { useEffect, useRef, useState } from "react";
// @ts-expect-error three 未安装 @types/three，沿用项目 Lanyard 组件的运行时引入方式
import * as THREE from "three";
// @ts-expect-error three/examples/jsm 未安装类型声明
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
// @ts-expect-error three/examples/jsm 未安装类型声明
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import gsap from "gsap";
import PocketCamera from "./PocketCamera";
import "../../styles/pocket-camera-3d-lab.css";
import { applyPocketPose, createCalibratedPoses, createPocketCameraRig, type PocketCameraRig, type PocketPose } from "./PocketCameraRig";

type ModelMode = "calibrated" | "original";
const REFERENCE_FPS = 29.995693185944585;
const VIDEO_CUES = { screenStart: 32, screenMiddle: 37, screenEnd: 42, panStart: 49, panEnd: 59, rollStart: 50, rollEnd: 59, screenLight: 63, ready: 64 };

type RigState = PocketPose;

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
  const [modelMode, setModelMode] = useState<ModelMode>("calibrated");
  const [phase, setPhase] = useState<"off" | "booting" | "paused" | "ready">("off");
  const calibratedRigRef = useRef<PocketCameraRig | null>(null);
  const posesRef = useRef<ReturnType<typeof createCalibratedPoses> | null>(null);
  const screenLightRef = useRef(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [debugMode, setDebugMode] = useState(false);
  const [debugInfo, setDebugInfo] = useState<PivotDebugInfo[]>([]);
  const [rig, setRig] = useState<RigState>({
    panDeg: 0,
    tiltDeg: 0,
    rollDeg: 0,
    screenDeg: 0
  });
  const [statusLabel, setStatusLabel] = useState("实拍校准 · 关机收纳态");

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
  const viewRef = useRef("front");

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    setLoading(true);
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
      modelMode === "calibrated" ? "/local-models/pocket3-tilt-calibrated.glb" : "/local-models/pocket3-rigged.glb",
      (gltf: any) => {
        const model = gltf.scene;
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
        screenLightRef.current = 0;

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
            const previousMaterial = obj.material;
            const glass = ["Object_21", "Object_27", "Object_23", "Object_29", "Object_31", "Object_33"].includes(obj.name);
            obj.material = glass
              ? new THREE.MeshPhysicalMaterial({ color: 0x14212a, transparent: true, opacity: .04, roughness: .12, depthWrite: false })
              : new THREE.MeshStandardMaterial({ color: obj.name === "Object_17" ? 0x122e38 : 0x26292f, roughness: .5, metalness: .35 });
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
          ctx.rotate(-Math.PI / 2);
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
        }

        // 按 canonical 模型包围盒归一化；独立姿态在此之后应用，机身保持静止。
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
          const tiltAxis = calibratedRigRef.current ? calibratedRigRef.current.tilt.axisLocal : AXIS_X;
          axisLineGeo.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(AXIS_Y, tiltAxis)));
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
            axis: modelMode === "calibrated" ? "接合圆拟合轴 · 工作态正角抬头" : "旧局部 X 轴（错误绑定对照）"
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
    const syncRigPose = () => {
      const r = rigRef.current;
      const p = pivotsRef.current;
      if (calibratedRigRef.current) {
        applyPocketPose(calibratedRigRef.current, r);
        if (screenDisplay) {
          screenDisplay.visible = screenLightRef.current > 0;
          screenDisplay.material.opacity = screenLightRef.current;
        }
        return;
      }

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
    };

    const tick = () => {
      syncRigPose();
      const p = pivotsRef.current;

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
      disposed = true;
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
      pivotsRef.current.tiltMeshes = [];
      ro.disconnect();
      controls.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [modelMode]);

  const showReferencePose = (name: "ShutdownPose" | "ReadyPose" | "SelfiePose") => {
    if (!posesRef.current) throw new Error("校准姿态尚未加载");
    tlRef.current?.kill();
    const pose = { ...posesRef.current[name] };
    rigRef.current = pose;
    setRig(pose);
    screenLightRef.current = name !== "ShutdownPose" ? 1 : 0;
    setPhase(name !== "ShutdownPose" ? "ready" : "off");
    setStatusLabel(name === "SelfiePose" ? "SelfiePose · 镜头朝向操作者" : name === "ReadyPose" ? "ReadyPose · 工作基准" : "ShutdownPose · 侧向收纳 / 竖屏黑屏");
  };

  const runReferenceStartup = (pauseAt?: number) => {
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
    setStatusLabel("实拍开机 · 屏幕旋转 → 云台展开 → 点亮");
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
    tl.to(proxy, { tiltDeg: ReadyPose.tiltDeg, duration: time(VIDEO_CUES.panEnd - VIDEO_CUES.panStart), ease: "power1.inOut", onUpdate: update }, time(VIDEO_CUES.panStart));
    tl.to(proxy, { rollDeg: ReadyPose.rollDeg, duration: time(VIDEO_CUES.rollEnd - VIDEO_CUES.rollStart), ease: "power1.inOut", onUpdate: update }, time(VIDEO_CUES.rollStart));
    tl.to(screenLightRef, { current: 1, duration: time(VIDEO_CUES.ready - VIDEO_CUES.screenLight), ease: "none" }, time(VIDEO_CUES.screenLight));
    if (pauseAt !== undefined) {
      tl.pause(pauseAt);
      update();
      setPhase("paused");
      setStatusLabel("实拍关键时刻 · " + pauseAt.toFixed(3) + " s");
    }
  };

  const runSelfieTransition = () => {
    if (!posesRef.current) throw new Error("校准姿态尚未加载");
    const { ReadyPose, SelfiePose } = posesRef.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { showReferencePose("SelfiePose"); return; }
    tlRef.current?.kill();
    const proxy = { ...ReadyPose };
    rigRef.current = { ...proxy }; setRig({ ...proxy });
    screenLightRef.current = 1; setPhase("booting"); setStatusLabel("工作 → 自拍");
    const update = () => { rigRef.current = { ...proxy }; setRig({ ...proxy }); };
    const tl = gsap.timeline({ onComplete: () => {
      rigRef.current = { ...SelfiePose }; setRig({ ...SelfiePose });
      setPhase("ready"); setStatusLabel("SelfiePose · 镜头朝向操作者");
    } });
    tlRef.current = tl;
    tl.to(proxy, { panDeg: ReadyPose.panDeg + (SelfiePose.panDeg - ReadyPose.panDeg) / 3, duration: .31, ease: "power1.in", onUpdate: update });
    tl.to(proxy, { panDeg: ReadyPose.panDeg + (SelfiePose.panDeg - ReadyPose.panDeg) * 2 / 3, duration: .31, ease: "none", onUpdate: update });
    tl.to(proxy, { panDeg: SelfiePose.panDeg, duration: .31, ease: "power1.out", onUpdate: update });
  };

  const animateRig = (target: Partial<RigState>, label: string, duration = 0.35) => {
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
    if (modelMode === "calibrated") showReferencePose("ReadyPose");
    else animateRig({ panDeg: 0, tiltDeg: 0, rollDeg: 0, screenDeg: 0 }, "原模型基准复位");
  };

  const setView = (mode: "front" | "back" | "side" | "iso" | "joint") => {
    if (!cameraRef.current || !controlsRef.current) return;
    viewRef.current = mode;
    if (mode === "joint") {
      if (!pivotsRef.current.tiltPivot) return;
      const target = pivotsRef.current.tiltPivot.getWorldPosition(new THREE.Vector3());
      controlsRef.current.target.copy(target);
      cameraRef.current.position.copy(target).add(new THREE.Vector3(1.4, 0.35, 1.4));
      controlsRef.current.update();
      return;
    }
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

  const readyRoll = modelMode === "calibrated" && posesRef.current ? posesRef.current.ReadyPose.rollDeg : 0;
  const readyTilt = modelMode === "calibrated" && posesRef.current ? posesRef.current.ReadyPose.tiltDeg : 0;
  const controlsDisabled = loading || phase !== "ready";

  return (
    <div className="pocket3-lab" style={{ display: "grid", gap: "18px", maxWidth: "1200px", margin: "0 auto", padding: "20px 20px 44px" }}>
      <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 600 }}>DJI Osmo Pocket 3 — 3D 机械轴心校准实验室</h1>
          <p style={{ margin: "4px 0 0", fontSize: "0.82rem", opacity: 0.72 }}>
            实拍开机参考 · 独立关机与工作姿态 · 接合圆轴线校准副本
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

      <div className="pocket3-lab-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.55fr) minmax(290px, 0.95fr)", gap: "18px", alignItems: "start" }}>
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
          <div style={{ position: "relative", padding: "10px", display: "flex", gap: "6px", flexWrap: "wrap" }}>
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
            <button type="button" onClick={() => setView("joint")} style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.25)", background: "rgba(0,0,0,0.45)", color: "#fff", fontSize: "0.75rem", cursor: "pointer" }}>
              连接处特写
            </button>

          </div>
          <div style={{ position: "relative", padding: "0 14px 12px", color: "rgba(255,255,255,0.72)", fontSize: "0.74rem", pointerEvents: "none" }}>
            鼠标左键旋转视角 · 滚轮缩放 · 右键平移
          </div>
        </section>

        {/* 右侧：DJI 官方范围滑块 + 动作按钮 + 调试信息 + 对比 */}
        <aside style={{ display: "grid", gap: "14px" }}>
          <div style={{ padding: "14px", borderRadius: "12px", border: "1px solid rgba(128,128,128,0.2)", display: "grid", gap: "8px" }}>
            <label style={{ display: "grid", gap: "5px" }}>模型对照
              <select value={modelMode} disabled={phase === "booting"} onChange={event => { tlRef.current?.kill(); setModelMode(event.target.value as ModelMode); }}>
                <option value="calibrated">机械校准副本</option><option value="original">原模型与旧 Tilt 绑定</option>
              </select>
            </label>
            <strong style={{ fontSize: "0.85rem" }}>实拍姿态与开机</strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              <button type="button" disabled={loading || modelMode !== "calibrated" || phase === "booting"} onClick={() => runReferenceStartup()}>播放开机动画（关机 → 工作）</button>
              <button type="button" disabled={loading || modelMode !== "calibrated" || phase === "booting"} onClick={() => showReferencePose("ShutdownPose")}>关机姿态</button>
              <button type="button" disabled={loading || modelMode !== "calibrated" || phase === "booting"} onClick={() => showReferencePose("ReadyPose")}>工作姿态</button>
              <button type="button" disabled={loading || modelMode !== "calibrated" || phase === "booting"} onClick={() => showReferencePose("SelfiePose")}>自拍姿态</button>
              <button type="button" disabled={loading || modelMode !== "calibrated" || phase !== "ready"} onClick={runSelfieTransition}>切换自拍动画（工作 → 自拍）</button>
              <button type="button" disabled={loading || modelMode !== "calibrated" || phase === "booting"} onClick={() => showReferencePose("ReadyPose")}>恢复工作姿态</button>
            </div>
            <div aria-label="实拍开机关键时刻" style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
              {[49, 53, 56, 59].map(frame => <button key={frame} type="button" disabled={loading || modelMode !== "calibrated" || phase === "booting"} onClick={() => runReferenceStartup(frame / REFERENCE_FPS)}>
                {"视频 " + (frame / REFERENCE_FPS).toFixed(3) + " s"}
              </button>)}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <button
                type="button"
                disabled={controlsDisabled} onClick={() => animateRig({ screenDeg: rig.screenDeg > 45 ? 0 : 90 }, rig.screenDeg > 45 ? "屏幕复位竖屏 0°" : "屏幕顺时针横屏 90°", 0.35)}
                style={{ padding: "7px 10px", borderRadius: "8px", border: "1px solid rgba(128,128,128,0.35)", cursor: "pointer", fontSize: "0.8rem" }}
              >
                屏幕竖屏 / 横屏
              </button>
              <button
                type="button"
                disabled={loading || phase === "booting"} onClick={resetAll}
                style={{ padding: "7px 10px", borderRadius: "8px", border: "1px solid rgba(128,128,128,0.35)", cursor: "pointer", fontSize: "0.8rem" }}
              >
                全部归零重置
              </button>
            </div>
          </div>

          <div style={{ padding: "14px", borderRadius: "12px", border: "1px solid rgba(128,128,128,0.2)", display: "grid", gap: "10px", fontSize: "0.8rem" }}>
            <strong style={{ fontSize: "0.85rem" }}>独立机械轴控制（相对工作基准）</strong>
            <label style={{ display: "grid", gap: "2px" }}>
              <span>Pan 航向轴（-235° ~ +58°）：{Math.round(rig.panDeg)}°</span>
              <input disabled={controlsDisabled} type="range" min={Math.min(-235, rig.panDeg)} max={Math.max(58, rig.panDeg)} value={rig.panDeg} onChange={e => { setStatusLabel("调整 Pan 航向轴"); setRig(s => ({ ...s, panDeg: Number(e.target.value) })); }} />
            </label>
            <label style={{ display: "grid", gap: "2px" }}>
              <span>Tilt 俯仰轴（-120° ~ +70°）：{Math.round(rig.tiltDeg - readyTilt)}°</span>
              <input disabled={controlsDisabled} type="range" min={Math.min(-120, rig.tiltDeg - readyTilt)} max={Math.max(70, rig.tiltDeg - readyTilt)} value={rig.tiltDeg - readyTilt} onChange={e => { setStatusLabel("调整 Tilt 俯仰轴"); setRig(s => ({ ...s, tiltDeg: Number(e.target.value) + readyTilt })); }} />
            </label>
            <div aria-label="Tilt 机械连接验收角度" style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
              {[-30, -20, 0, 20, 30].map(angle => <button key={angle} type="button" aria-pressed={rig.tiltDeg - readyTilt === angle}
                disabled={loading || phase === "booting"} onClick={() => {
                  tlRef.current?.kill();
                  if (modelMode === "calibrated" && phase === "off") showReferencePose("ReadyPose");
                  setStatusLabel("Tilt 机械连接验收"); setRig(s => ({ ...s, tiltDeg: angle + readyTilt }));
                }}
                style={{ minHeight: "28px", padding: "3px 7px", border: "1px solid currentColor", background: "transparent", cursor: "pointer" }}>
                {"Tilt " + (angle > 0 ? "+" : "") + angle + "°"}
              </button>)}
            </div>
            <label style={{ display: "grid", gap: "2px" }}>
              <span>Roll 横滚轴（-45° ~ +45°）：{Math.round(rig.rollDeg - readyRoll)}°</span>
              <input disabled={controlsDisabled} type="range" min={Math.min(-45, rig.rollDeg - readyRoll)} max={Math.max(45, rig.rollDeg - readyRoll)} value={rig.rollDeg - readyRoll} onChange={e => { setStatusLabel("调整 Roll 横滚轴"); setRig(s => ({ ...s, rollDeg: Number(e.target.value) + readyRoll })); }} />
            </label>
            <label style={{ display: "grid", gap: "2px" }}>
              <span>Screen 屏幕旋转（0° ~ 90°）：{Math.round(rig.screenDeg)}°</span>
              <input disabled={controlsDisabled} type="range" min={0} max={90} value={rig.screenDeg} onChange={e => { setStatusLabel("调整 Screen 旋转"); setRig(s => ({ ...s, screenDeg: Number(e.target.value) })); }} />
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
