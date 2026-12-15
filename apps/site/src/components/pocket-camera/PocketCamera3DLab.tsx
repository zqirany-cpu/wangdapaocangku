import { useEffect, useRef, useState } from "react";
// @ts-expect-error three 未安装 @types/three，沿用项目 Lanyard 组件的运行时引入方式
import * as THREE from "three";
// @ts-expect-error three/examples/jsm 未安装类型声明
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
// @ts-expect-error three/examples/jsm 未安装类型声明
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import gsap from "gsap";
import PocketCamera from "./PocketCamera";
import ThemeToggle from '../ThemeToggle';
import "../../styles/pocket-camera-3d-lab.css";
import { applyAngle, applyPocketPose, createCalibratedPoses, createPocketCameraRig, type PocketCameraRig, type PocketPose } from "./PocketCameraRig";

import { PocketStabilizer, type StabilizerReadout } from "./PocketStabilizer";

import { PocketMechanicalInteraction, type InteractionReadout } from "./PocketMechanicalInteraction";
import { PocketViewfinder, type PocketCapture } from "./PocketViewfinder";

import { photoLibrarySchema } from "@folio/shared";
import { PocketPlayback, type PocketLibrary } from "./PocketPlayback";
import PocketGallery, { type GalleryBridge, type GalleryOpening, type GalleryStage } from './PocketGallery';
import { galleryMatrix, type GalleryQuad } from './PocketGalleryGeometry';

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

export interface PocketCameraPresentation {
  production?: boolean;
  active?: boolean;
  onReady?: (bounds: { x: number; y: number; width: number; height: number }) => void;
  onExit?: () => void;
}
export default function PocketCamera3DLab({ library, production = false, active = true, onReady, onExit }: { library: PocketLibrary } & PocketCameraPresentation) {
  const activeRef = useRef(active);
  activeRef.current = active;
  const exitRef = useRef<(() => void) | null>(null);
  const shutdownDone = useRef<(() => void) | null>(null);
  const closingRef = useRef(false);
  const snapshotRef = useRef<(() => void) | null>(null);
  useEffect(() => { if (active) resumeRenderRef.current?.(); }, [active]);
  const [playback] = useState(() => new PocketPlayback(library));
  const [playbackState, setPlaybackState] = useState(() => playback.snapshot());
  const [galleryOpening, setGalleryOpening] = useState<GalleryOpening | null>(null);
  const galleryStageRef = useRef<GalleryStage>('closed');
  const galleryBridgeRef = useRef<GalleryBridge | null>(null);
  const resumeRenderRef = useRef<(() => void) | null>(null);
  const restoreGalleryFocus = useRef(false);
  useEffect(() => {
    if (!galleryOpening && restoreGalleryFocus.current) { restoreGalleryFocus.current = false; canvasHostRef.current?.querySelector('canvas')?.focus({ preventScroll: true }); }
  }, [galleryOpening]);
  const setGalleryStage = (stage: GalleryStage) => {
    galleryStageRef.current = stage;
    if (canvasHostRef.current) canvasHostRef.current.dataset.galleryStage = stage;
    if (stage !== 'open') resumeRenderRef.current?.();
  };
  useEffect(() => {
    playback.updateLibrary(library);
    let request: AbortController | null = null;
    const refresh = async () => {
      request?.abort(); const current = new AbortController(); request = current;
      try {
        const response = await fetch("/camera-library.json", { signal: current.signal, cache: "no-store" });
        if (!response.ok) throw new Error("公开相册读取失败");
        const next = photoLibrarySchema.parse(await response.json());
        if (!current.signal.aborted) { playback.error = ""; playback.updateLibrary(next); }
      } catch (error) {
        if (!current.signal.aborted) { playback.error = "相册更新失败，可重试回放"; playback.changed(); console.error(error); }
      }
    };
    const focus = () => { if (playback.mode !== "viewfinder") void refresh(); };
    playback.onEnter = () => { void refresh(); };
    window.addEventListener("focus", focus);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") focus(); }, 15000);
    return () => { request?.abort(); clearInterval(timer); window.removeEventListener("focus", focus); playback.onEnter = null; };
  }, [library, playback]);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const inspect = useRef<(mode:string,only:string)=>string>(()=>"Loading");
  const [report,setReport]=useState("");
  const [modelMode, setModelMode] = useState<ModelMode>("calibrated");
  const [handheldMode, setHandheldMode] = useState(production);
  const [stabilizationEnabled, setStabilizationEnabled] = useState(true);
  const [facingSwitch, setFacingSwitch] = useState(false);
  const facingDestinationRef = useRef<{ pose: PocketPose; mode: "ready" | "selfie" } | null>(null);
  const [frameStats, setFrameStats] = useState("");
  const [readout, setReadout] = useState<StabilizerReadout | null>(null);
  const stabilizerRef = useRef<PocketStabilizer | null>(null);
  const handheldRef = useRef({ mode: false, enabled: true, phase: "off" });
  const [interaction, setInteraction] = useState<InteractionReadout | null>(null);
  const [captures, setCaptures] = useState<PocketCapture[]>([]);
  const facingGestureRef = useRef<(() => void) | null>(null);
  const shotModeRef = useRef<"ready" | "selfie">("ready");
  const screenGestureRef = useRef<((angle: number) => void) | null>(null);
  const [phase, setPhase] = useState<"off" | "booting" | "paused" | "ready">("off");
  const calibratedRigRef = useRef<PocketCameraRig | null>(null);
  const posesRef = useRef<ReturnType<typeof createCalibratedPoses> | null>(null);
  handheldRef.current = { mode: handheldMode, enabled: stabilizationEnabled, phase: facingSwitch ? "switching" : phase };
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
    let viewfinder: PocketViewfinder | null = null;
    let mechanical: PocketMechanicalInteraction | null = null;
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
    let renderer: any;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch (error) { setErrorMsg(error instanceof Error ? error.message : 'WebGL 不可用'); setLoading(false); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.dataset.rendererInstance = crypto.randomUUID();
    host.appendChild(renderer.domElement);
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute("role", "application");
    renderer.domElement.setAttribute("aria-label", "Pocket 3 相机，显示区左侧向右滑进入回放，方向键翻照片，Esc逐级返回");

    const scene = new THREE.Scene();
    const envTarget = buildLabEnvironment(renderer);
    scene.environment = envTarget.texture;

    const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
    camera.position.set(0, 0.12, 5.6);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    const observationTouchAction = renderer.domElement.style.touchAction;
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
    let prepared = false;
    const parts:any[] = [];
    const opaque = production ? null : new THREE.MeshStandardMaterial();
    loader.loadAsync(
      modelMode === "calibrated" ? "/local-models/pocket3-tilt-calibrated.glb" : "/local-models/pocket3-rigged.glb",
    ).then(async (gltf: any) => {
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
            // Open motor caps and optical housing rely on the imported winding policy.
            if (/^Object_(5|8|11|13|15|17|19|25|37|39|41|43|45)$/.test(obj.name))
              obj.material.side = previousMaterial.side;
            parts.push({obj, source:previousMaterial, parent:obj.parent});
          }
        });

        if (parts.length !== 110 || !panPivot || !rollPivot || !tiltPivot || !screenPivot)
          throw new Error("Incomplete Pocket 3 rig");
        // A screen-only light surface follows the existing ScreenPivot; its mechanics stay unchanged.
        if (screenPivot && modelMode === "calibrated") {
          viewfinder = new PocketViewfinder(playback);
          const texture = viewfinder.texture;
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
        if (calibratedRigRef.current && posesRef.current) {
          const stabilizer = new PocketStabilizer(calibratedRigRef.current, rootRig, posesRef.current.ReadyPose);
          stabilizerRef.current = stabilizer;
          mechanical = new PocketMechanicalInteraction(renderer.domElement, calibratedRigRef.current, camera, stabilizer, {
            state: () => galleryStageRef.current === 'closed' && activeRef.current && !closingRef.current ? handheldRef.current : { ...handheldRef.current, phase: 'paused' },
            markers: () => pivotsRef.current.markers,
            blank: production ? () => exitRef.current?.() : undefined,
            screen: () => rigRef.current.screenDeg,
            screenInput: playback,
            stopScreenAnimation: () => tlRef.current?.kill(),
            screenMove: (screenDeg: number) => { rigRef.current = { ...rigRef.current, screenDeg }; setRig({ ...rigRef.current }); },
            screenEnd: (angle: number) => screenGestureRef.current?.(angle),
            toggleFacing: () => facingGestureRef.current?.(),
            capture: () => {
              const photo = viewfinder?.capture(shotModeRef.current, stabilizer.aim.panDeg, stabilizer.aim.tiltDeg, rigRef.current.screenDeg > 45);
              if (photo) { playback.sessions = [...playback.sessions, photo]; playback.viewfinder(); setCaptures([...playback.sessions]); setStatusLabel("模拟照片已生成 · 仅保存在本次会话"); }
              else setStatusLabel("模拟取景图片加载中，请稍后拍摄");
            }
          });
          const project = (id: string) => {
            const frame = viewfinder!.photoFrame(id);
            return frame ? mechanical!.screenContentPolygon(frame.rect) as GalleryQuad : null;
          };
          const renderScreen = () => {
            viewfinder!.update(rigRef.current.screenDeg, stabilizer.aim.panDeg, stabilizer.aim.tiltDeg, shotModeRef.current, performance.now()); renderer.render(scene, camera);
          };
          galleryBridgeRef.current = { project, finishReturn: () => { viewfinder!.detachPhoto(false); renderScreen(); }, prepareReturn: (photo, image, mode) => {
            if (photo && image) viewfinder!.primePhoto(photo, image);
            if (photo && mode === 'photo') { playback.albumId = photo.albumId; playback.selectPhoto(photo.id); }
            else playback.showAlbums();
            viewfinder!.settle(); renderScreen();
            return photo ? project(photo.id) : null;
          } };
          playback.onExpand = request => {
            if (galleryStageRef.current !== 'closed') return;
            const photo = [...playback.photos, ...playback.albums.flatMap(album => album.cover ? [album.cover] : [])].find(item => item.id === request.photoId) ?? null;
            const frame = photo ? viewfinder!.photoFrame(photo.id) : viewfinder!.emptyFrame(rigRef.current.screenDeg);
            if (!frame) { setStatusLabel('请等待屏幕照片加载完成后再展开'); return; }
            const quad = mechanical!.screenContentPolygon(frame.rect) as GalleryQuad;
            try { galleryMatrix(quad); } catch (error) { setStatusLabel((error as Error).message); return; }
            if (request.kind !== 'directory' && photo) { playback.albumId = photo.albumId; playback.selectPhoto(photo.id); }
            else if (request.kind !== 'directory' && request.albumId) playback.selectAlbum(request.albumId);
            viewfinder!.detachPhoto(true); renderScreen();
            setGalleryStage('opening');
            setGalleryOpening({ kind: request.kind ?? 'photo', photo, frame, quad });
            host.dispatchEvent(new CustomEvent("pocket3:album-expand-request", { bubbles: true, detail: { ...request, screen: mechanical!.screenPolygon(), photo: quad } }));
          };
        }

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
        if (!production) {
          for (const p of parts) { p.live=p.obj.material; p.side=p.live.side; }
          inspect.current = (mode,only) => {
            const rows=parts.map(({obj,source,live,side,parent})=>{
              obj.visible=!only || obj.name===only;
              obj.material=mode==="source"?source:mode==="opaque"?opaque:live;
              live.side=mode==="both"?THREE.DoubleSide:mode==="before"?THREE.FrontSide:side;
              live.needsUpdate=true;
              const m=obj.material;
              return {name:obj.name,parent:parent.name,attached:obj.parent===parent,visible:obj.visible,
                determinant:obj.matrixWorld.determinant(),renderOrder:obj.renderOrder,sourceSide:source.side,
                transparent:m.transparent,opacity:m.opacity,alphaTest:m.alphaTest,alphaMap:!!m.alphaMap,
                depthWrite:m.depthWrite,depthTest:m.depthTest,side:m.side,colorWrite:m.colorWrite,
                materialVisible:m.visible,blending:m.blending,clippingPlanes:m.clippingPlanes};
            });
            return JSON.stringify({meshes:rows.length,visible:rows.filter(x=>x.visible).length,
              materials:new Set(parts.map(p=>p.obj.material)).size,gl:renderer.getContext().getError(),
              rows:rows.filter(x=>x.visible)},null,2);
          };
        }
        if (production) {
          applyPocketPose(calibratedRigRef.current!,rigRef.current);
          await renderer.compileAsync(scene,camera);
          if (disposed) return;
          syncSize(); prepared=true; snapshotRef.current?.();
        }
        setLoading(false);
      }).catch((err:unknown)=>{
        if (disposed) return;
        console.error("Pocket 3 GLB",err);
        setErrorMsg(err instanceof Error ? err.message : "模型加载失败");
        setLoading(false);
      }
    );

    let cachedSnapshot: { bounds: { x: number; y: number; width: number; height: number }; width: number; height: number } | null = null;
    snapshotRef.current = () => {
      if (!loadedModel || !calibratedRigRef.current) return;
      applyPocketPose(calibratedRigRef.current, rigRef.current); loadedModel.updateWorldMatrix(true, true); controls.update(); renderer.render(scene, camera);
      const source = renderer.domElement;
      if (cachedSnapshot && cachedSnapshot.width === source.width && cachedSnapshot.height === source.height) { onReady?.(cachedSnapshot.bounds); return; }
      const full = document.createElement('canvas');
      const ratio = Math.min(1, 1024 / Math.max(source.width, source.height));
      full.width = Math.round(source.width * ratio); full.height = Math.round(source.height * ratio);
      const pixels = full.getContext('2d'); if (!pixels) throw new Error('静态相机预览无法生成');
      pixels.drawImage(source, 0, 0, full.width, full.height);
      const rgba = pixels.getImageData(0, 0, full.width, full.height).data;
      let left = full.width, right = 0, top = full.height, bottom = 0;
      for (let y = 0; y < full.height; y++) for (let x = 0; x < full.width; x++) if (rgba[(y * full.width + x) * 4 + 3] > 8) { left = Math.min(left,x);right = Math.max(right,x);top = Math.min(top,y);bottom = Math.max(bottom,y); }
      if (right<left || bottom<top || renderer.getContext().isContextLost() || renderer.getContext().getError()!==0)
        throw new Error("Pocket 3 WebGL frame failed");
      const bounds = { x: left / full.width, y: top / full.height, width: (right - left + 1) / full.width, height: (bottom - top + 1) / full.height };
      host.dataset.gpuResources = JSON.stringify(renderer.info.memory);
      cachedSnapshot = { bounds, width: source.width, height: source.height };
      onReady?.(bounds);
    };
    let lastWidth = 0, lastHeight = 0;
    const syncSize = () => {
      const w = Math.max(200, host.clientWidth);
      const h = Math.max(200, host.clientHeight);
      if (w === lastWidth && h === lastHeight) return;
      lastWidth = w; lastHeight = h;
      if (production) renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4000000 / (w * h))));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      if (production) { camera.position.set(0, .12, Math.max(2.6 / (2 * Math.tan(THREE.MathUtils.degToRad(14)) * .76), 1.6 / (camera.aspect * 2 * Math.tan(THREE.MathUtils.degToRad(14)) * .8))); controls.target.set(0, 0, 0); controls.update(); }
      camera.updateProjectionMatrix();
      if (production && prepared && !activeRef.current) snapshotRef.current?.();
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
        applyAngle(calibratedRigRef.current.screen, r.screenDeg);
        if (!stabilizerRef.current) applyPocketPose(calibratedRigRef.current, r);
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

    let previousFrame = performance.now(), lastReadout = 0;
    let frameIntervals: number[] = [], frameWork: number[] = [];
    const tick = (now: number) => {
      rafId = 0;
      if (!activeRef.current) { previousFrame = now; return; }
      if (galleryStageRef.current !== 'closed') {
        controls.enabled = false; previousFrame = now;
        if (galleryStageRef.current === 'open') return;
        renderer.render(scene, camera); rafId = requestAnimationFrame(tick); return;
      }
      const frameStart = performance.now();
      syncRigPose();
      const ui = handheldRef.current, stabilizer = stabilizerRef.current;
      controls.enabled = !production && !["booting", "switching"].includes(ui.phase) && (!ui.mode || !calibratedRigRef.current) && !mechanical?.busy;
      renderer.domElement.style.touchAction = ui.mode ? "none" : observationTouchAction;
      renderer.domElement.style.cursor = mechanical?.busy ? "grabbing" : ui.mode ? "grab" : "auto";
      const dt = (now - previousFrame) / 1000;
      if (stabilizer) {
        const sample = stabilizer.step(dt, rigRef.current, ui.phase === "ready", ui.enabled);
        const input = mechanical?.step(Math.min(dt, .05));
        playback.step(dt, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
        if (ui.phase === "off" && (playback.mode !== "viewfinder" || playback.transition !== null)) playback.viewfinder();
        viewfinder?.update(rigRef.current.screenDeg, sample.aim.panDeg, sample.aim.tiltDeg, shotModeRef.current, now);
        if (facingDestinationRef.current && !stabilizer.transitioning) {
          const destination = facingDestinationRef.current;
          rigRef.current = { ...destination.pose, screenDeg: rigRef.current.screenDeg };
          setRig({ ...rigRef.current }); shotModeRef.current = destination.mode;
          facingDestinationRef.current = null; setFacingSwitch(false);
          if (shutdownDone.current) { const done = shutdownDone.current; shutdownDone.current = null; done(); }
          setStatusLabel(destination.mode === "selfie" ? "SelfiePose · 镜头朝向操作者" : "ReadyPose · 工作基准");
          const sorted = [...frameIntervals].sort((a, b) => a - b), cpu = [...frameWork].sort((a, b) => a - b);
          if (sorted.length) setFrameStats(`${sorted.length} 帧 · ${(1000 / (sorted.reduce((a, b) => a + b, 0) / sorted.length)).toFixed(1)} FPS · 间隔 P95 ${sorted[Math.floor((sorted.length - 1) * .95)].toFixed(1)}ms · 最大 ${sorted[sorted.length - 1].toFixed(1)}ms · CPU P95 ${cpu[Math.floor((cpu.length - 1) * .95)].toFixed(1)}ms`);
          frameIntervals = []; frameWork = [];
        }
        if (!production && now - lastReadout > 100) { setReadout(sample); setPlaybackState(playback.snapshot()); if (input) setInteraction(input); lastReadout = now; }
      }
      previousFrame = now;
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
      host.dataset.renderFrames = String(renderer.info.render.frame);
      if (production) { host.dataset.playback = playback.mode; host.dataset.playbackTransition = playback.transition ?? ""; host.dataset.playbackSlide = String(playback.slide); }
      if (production && now - lastReadout > 1000) { host.dataset.gpuResources = JSON.stringify(renderer.info.memory); lastReadout = now; }
      if (stabilizer?.transitioning) { frameIntervals.push(dt * 1000); frameWork.push(performance.now() - frameStart); }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    resumeRenderRef.current = () => { if (!disposed && !rafId) { previousFrame = performance.now(); rafId = requestAnimationFrame(tick); } };

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      tlRef.current?.kill();
      playback.onExpand = null; playback.cancel();
      galleryBridgeRef.current = null; resumeRenderRef.current = null;
      inspect.current=()=>"Loading";
      for (const p of parts) if(p.live) p.obj.material=p.live;
      opaque?.dispose();
      new Set(parts.map(p=>p.source)).forEach(m=>m.dispose());
      mechanical?.dispose();
      if (screenDisplay) screenDisplay.material.map = null;
      viewfinder?.dispose();
      if (loadedModel) disposeModel(loadedModel);
      stabilizerRef.current?.reset();
      stabilizerRef.current = null;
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
    stabilizerRef.current?.reset();
    shotModeRef.current = name === "SelfiePose" ? "selfie" : "ready";
    const pose = { ...posesRef.current[name] };
    rigRef.current = pose;
    setRig(pose);
    screenLightRef.current = name !== "ShutdownPose" ? 1 : 0;
    setPhase(name !== "ShutdownPose" ? "ready" : "off");
    setStatusLabel(name === "SelfiePose" ? "SelfiePose · 镜头朝向操作者" : name === "ReadyPose" ? "ReadyPose · 工作基准" : "ShutdownPose · 侧向收纳 / 竖屏黑屏");
  };

  const runReferenceStartup = (pauseAt?: number, screenAlreadyTurned = false) => {
    if (!posesRef.current) throw new Error("校准姿态尚未加载");
    if ((phase === "booting" || facingSwitch)) return;
    const { ShutdownPose, ReadyPose } = posesRef.current;
    shotModeRef.current = "ready";
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { showReferencePose("ReadyPose"); return; }
    tlRef.current?.kill();
    const proxy = screenAlreadyTurned ? { ...rigRef.current } : { ...ShutdownPose };
    rigRef.current = { ...proxy };
    setRig({ ...proxy });
    screenLightRef.current = 0;
    setPhase("booting");
    setStatusLabel("实拍开机 · 屏幕旋转 → 云台展开 → 点亮");
    const update = () => { rigRef.current = { ...proxy }; setRig({ ...proxy }); };
    const time = (frame: number) => frame / REFERENCE_FPS;
    const tl = gsap.timeline({ onComplete: () => {
      const completed = { ...ReadyPose, screenDeg: proxy.screenDeg };
      rigRef.current = completed; setRig(completed);
      screenLightRef.current = 1; setPhase("ready"); setStatusLabel("ReadyPose · 工作基准");
    } });
    tlRef.current = tl;
    if (!screenAlreadyTurned) tl.to(proxy, { screenDeg: ReadyPose.screenDeg / 2, duration: time(VIDEO_CUES.screenMiddle - VIDEO_CUES.screenStart), ease: "none", onUpdate: update }, time(VIDEO_CUES.screenStart));
    if (!screenAlreadyTurned) tl.to(proxy, { screenDeg: ReadyPose.screenDeg, duration: time(VIDEO_CUES.screenEnd - VIDEO_CUES.screenMiddle), ease: "none", onUpdate: update }, time(VIDEO_CUES.screenMiddle));
    tl.to(proxy, { panDeg: ReadyPose.panDeg, duration: time(VIDEO_CUES.panEnd - VIDEO_CUES.panStart), ease: "power1.inOut", onUpdate: update }, time(VIDEO_CUES.panStart));
    tl.to(proxy, { tiltDeg: ReadyPose.tiltDeg, duration: time(VIDEO_CUES.panEnd - VIDEO_CUES.panStart), ease: "power1.inOut", onUpdate: update }, time(VIDEO_CUES.panStart));
    tl.to(proxy, { rollDeg: ReadyPose.rollDeg, duration: time(VIDEO_CUES.rollEnd - VIDEO_CUES.rollStart), ease: "power1.inOut", onUpdate: update }, time(VIDEO_CUES.rollStart));
    tl.to(screenLightRef, { current: 1, duration: time(VIDEO_CUES.ready - VIDEO_CUES.screenLight), ease: "none" }, time(VIDEO_CUES.screenLight));
    if (screenAlreadyTurned) tl.play(time(VIDEO_CUES.screenEnd));
    if (pauseAt !== undefined) {
      tl.pause(pauseAt);
      update();
      setPhase("paused");
      setStatusLabel("实拍关键时刻 · " + pauseAt.toFixed(3) + " s");
    }
  };

  const runSelfieTransition = () => {
    const controller = stabilizerRef.current, poses = posesRef.current;
    if (!controller || !poses) throw new Error("校准姿态尚未加载");
    if (controller.transitioning || phase !== "ready") return;
    const mode = shotModeRef.current === "ready" ? "selfie" : "ready";
    // Only the gimbal destination changes; power, live screen angle and capture canvas stay intact.
    const reference = poses[mode === "selfie" ? "SelfiePose" : "ReadyPose"];
    const destination = { ...reference, screenDeg: rigRef.current.screenDeg };
    tlRef.current?.kill();
    controller.startFacingTransition(destination, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : .93);
    facingDestinationRef.current = { pose: destination, mode };
    setFacingSwitch(true); setStatusLabel(mode === "selfie" ? "工作 → 自拍" : "自拍 → 工作");
  };

  const animateRig = (target: Partial<RigState>, label: string, duration = 0.35, done?: () => void) => {
    tlRef.current?.kill();
    const proxy = { ...rigRef.current };
    setStatusLabel(label);
    const tl = gsap.timeline({ onComplete: done });
    tlRef.current = tl;
    tl.to(proxy, {
      ...target,
      duration,
      ease: "power2.inOut",
      onUpdate: () => { rigRef.current = { ...proxy }; setRig({ ...proxy }); }
    });
  };

  facingGestureRef.current = runSelfieTransition;
  screenGestureRef.current = angle => animateRig({ screenDeg: angle }, angle === 90 ? "屏幕顺时针横屏 90°" : "屏幕复位竖屏 0°", .35, phase === "off" && angle === 90 ? () => runReferenceStartup(undefined, true) : undefined);

  const handheldAction = (kind: "left" | "right" | "front" | "back" | "demo" | "home") => {
    const stabilizer = stabilizerRef.current;
    if (!stabilizer) throw new Error("手持测试尚未加载");
    if (kind === "demo") stabilizer.startDemo();
    else if (kind === "home") stabilizer.home();
    else stabilizer.test(kind === "left" ? -12 : kind === "right" ? 12 : 0, kind === "front" ? 6 : kind === "back" ? -6 : 0);
  };

  const resetAll = () => {
    if (modelMode === "calibrated") showReferencePose("ReadyPose");
    else animateRig({ panDeg: 0, tiltDeg: 0, rollDeg: 0, screenDeg: 0 }, "原模型基准复位");
  };

  const setView = (mode: "front" | "back" | "side" | "iso" | "joint" | "button" | "screen") => {
    if (!cameraRef.current || !controlsRef.current) return;
    viewRef.current = mode;
    controlsRef.current.minDistance = (mode === "button" || mode === "screen") ? .5 : 1.8;
    if (mode === "screen") {
      const display = calibratedRigRef.current?.model.getObjectByName("ReferenceScreenReadout");
      if (!display) throw new Error("屏幕尚未加载");
      const target = display.getWorldPosition(new THREE.Vector3());
      controlsRef.current.target.copy(target); cameraRef.current.position.copy(target).add(new THREE.Vector3(0, 0, 2.2)); controlsRef.current.update(); return;
    }
    if (mode === "button") {
      const model = calibratedRigRef.current?.model;
      const button = model?.getObjectByName("Object_71");
      if (!button) throw new Error("实体快门尚未加载");
      const target = new THREE.Box3().setFromObject(button).getCenter(new THREE.Vector3());
      controlsRef.current.target.copy(target);
      cameraRef.current.position.copy(target).add(new THREE.Vector3(.55, .03, .85));
      controlsRef.current.update(); return;
    }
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

  exitRef.current = () => {
    if (!production || !activeRef.current || galleryStageRef.current !== 'closed' || closingRef.current) return;
    if (playback.back()) return;
    if (phase === 'booting' || facingSwitch) return;
    if (phase === 'off') { snapshotRef.current?.(); onExit?.(); return; }
    const controller = stabilizerRef.current, poses = posesRef.current;
    if (!controller || !poses) return;
    closingRef.current = true; controller.home(); controller.setJoystick(0, 0);
    screenLightRef.current = 0;
    const fold = () => {
      controller.reset();
      const proxy = { ...rigRef.current };
      setPhase('booting');
      const tl = gsap.timeline({ onComplete: () => {
        rigRef.current = { ...poses.ShutdownPose }; setRig({ ...rigRef.current });
        shotModeRef.current = 'ready'; setPhase('off'); closingRef.current = false; snapshotRef.current?.(); onExit?.();
      } });
      tlRef.current = tl;
      const update = () => { rigRef.current = { ...proxy }; setRig({ ...proxy }); };
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      tl.to(proxy, { panDeg: poses.ShutdownPose.panDeg, tiltDeg: poses.ShutdownPose.tiltDeg, rollDeg: poses.ShutdownPose.rollDeg, duration: reduced ? 0 : .36, ease: 'power1.inOut', onUpdate: update })
        .to(proxy, { screenDeg: poses.ShutdownPose.screenDeg, duration: reduced ? 0 : .3, ease: 'power2.inOut', onUpdate: update });
    };
    shutdownDone.current = fold;
    const destination = { ...poses.ReadyPose, screenDeg: rigRef.current.screenDeg };
    controller.startFacingTransition(destination, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : .35);
    facingDestinationRef.current = { pose: destination, mode: 'ready' }; setFacingSwitch(true);
  };
  useEffect(() => {
    if (!production || !active) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || galleryStageRef.current !== 'closed') return;
      event.preventDefault(); event.stopPropagation(); exitRef.current?.();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [production, active]);
  if (production) return <div className="pocket3-production" data-power={phase} data-facing={shotModeRef.current} data-screen={rig.screenDeg} inert={!active || galleryOpening !== null}>
    <div ref={canvasHostRef} className="pocket3-production-canvas" />
    {loading && <p className="pocket3-production-message" role="status">正在准备相机</p>}
    {!loading && !errorMsg && phase === 'off' && <p className="pocket3-production-message">推动屏幕开启相机</p>}
    {errorMsg && <p className="pocket3-production-message" role="alert">相机暂不可用 <a href="/photos/">浏览网站相册</a><button onClick={onExit}>返回桌面</button></p>}
    {galleryOpening && galleryBridgeRef.current && canvasHostRef.current && <PocketGallery playback={playback} opening={galleryOpening} bridge={galleryBridgeRef.current} cameraHost={canvasHostRef.current} onStage={setGalleryStage} onClosed={() => { restoreGalleryFocus.current = true; setGalleryOpening(null); }}/>} 
  </div>;

  const readyRoll = modelMode === "calibrated" && posesRef.current ? posesRef.current.ReadyPose.rollDeg : 0;
  const readyTilt = modelMode === "calibrated" && posesRef.current ? posesRef.current.ReadyPose.tiltDeg : 0;
  const controlsDisabled = loading || phase !== "ready" || facingSwitch;

  return (
    <div className="pocket3-lab" inert={galleryOpening !== null} data-gallery-stage={galleryOpening ? galleryStageRef.current : 'closed'} style={{ display: "grid", gap: "18px", maxWidth: "1200px", margin: "0 auto", padding: "20px 20px 44px" }}>
      <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 600 }}>DJI Osmo Pocket 3 — 3D 机械轴心校准实验室</h1>
          <p style={{ margin: "4px 0 0", fontSize: "0.82rem", opacity: 0.72 }}>
            实拍开机参考 · 独立关机与工作姿态 · 接合圆轴线校准副本
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <ThemeToggle/>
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
            <button type="button" onClick={() => setView("button")} style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.25)", background: "rgba(0,0,0,0.45)", color: "#fff", fontSize: "0.75rem", cursor: "pointer" }}>拍摄按钮特写</button>
            <button type="button" className="pocket3-screen-closeup" onClick={() => setView("screen")}>屏幕回放特写</button>

          </div>
          <div style={{ position: "relative", padding: "0 14px 12px", color: "rgba(255,255,255,0.72)", fontSize: "0.74rem", pointerEvents: "none" }}>
            {handheldMode ? "上下机身：不同支点晃动 · 屏幕：竖屏左推 / 横屏上推 · 左摇杆：推移 / 双击 · 右按钮：拍照" : "观察模式：左键旋转视角 · 滚轮缩放 · 右键平移"}
          </div>
        </section>

        {/* 右侧：DJI 官方范围滑块 + 动作按钮 + 调试信息 + 对比 */}
        <aside style={{ display: "grid", gap: "14px" }}>
          <details><summary>渲染诊断</summary>
            <form onSubmit={e=>{e.preventDefault();const v=new FormData(e.currentTarget);setReport(inspect.current(String(v.get("mode")),String(v.get("only")).trim()));}}>
              <select name="mode" aria-label="材质对照"><option value="live">首页材质</option><option value="source">GLB 原材质</option><option value="before">修复前单面</option><option value="opaque">不透明诊断</option><option value="both">双面诊断</option></select>
              <input name="only" placeholder="单独显示，如 Object_43"/>
              <button disabled={loading}>应用并检查</button>
            </form><pre style={{maxHeight:240,overflow:"auto"}}>{report}</pre>
          </details>
          <section className="pocket3-captures" aria-label="回放调试状态">
            <p>本次模拟照片 {captures.length} 张 · 仅当前会话</p>
            <p>屏幕：{playbackState.mode} · {playbackState.mode === "viewfinder" ? "模拟取景" : playbackState.source === "session" ? "临时模拟照片" : "网站相册"} · {playbackState.index} / {playbackState.count}</p>
            <p>公开相册 {playbackState.albums} 本{playbackState.error ? " · " + playbackState.error : ""}</p>
            <p>显示区左侧右滑或点缩略图进入回放；内部左右滑动翻页，Esc逐级返回。</p>
          </section>
          <section className="pocket3-handheld" aria-label="手持增稳测试">
            <strong>手持增稳测试</strong>
            <label><input type="checkbox" checked={handheldMode} disabled={loading || (phase === "booting" || facingSwitch) || modelMode !== "calibrated"} onChange={event => { setHandheldMode(event.target.checked); if (!event.target.checked) stabilizerRef.current?.home(); }} />启用手持测试（关闭后旋转观察视角）</label>
            <label><input type="checkbox" checked={stabilizationEnabled} disabled={!handheldMode || (phase === "booting" || facingSwitch)} onChange={event => setStabilizationEnabled(event.target.checked)} />云台增稳</label>
            <p role="status">{!handheldMode ? "观察模型模式" : phase !== "ready" ? "关机或姿态切换中，手持交互暂停" : stabilizationEnabled ? (readout?.limited ? "主动增稳：已到补偿范围" : "主动增稳：保持当前拍摄方向") : "增稳关闭：镜头随机身晃动"}</p>
            <div className="pocket3-handheld-actions">
              {([false, true] as const).map(enabled => <button key={String(enabled)} type="button" disabled={!handheldMode || facingSwitch || phase !== "ready" || (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)} onClick={() => {
                setStabilizationEnabled(enabled);
                const stabilizer = stabilizerRef.current;
                if (!stabilizer) throw new Error("手持测试尚未加载");
                stabilizer.reset(); stabilizer.startDemo();
              }}>{enabled ? "演示：增稳开启" : "演示：增稳关闭"}</button>)}
              <button type="button" disabled={loading || (phase === "booting" || facingSwitch) || modelMode !== "calibrated"} onClick={() => { showReferencePose("ReadyPose"); setHandheldMode(true); }}>正常拍摄增稳测试</button>
              <button type="button" disabled={loading || (phase === "booting" || facingSwitch) || modelMode !== "calibrated"} onClick={() => { showReferencePose("SelfiePose"); setHandheldMode(true); }}>自拍增稳测试</button>
              {([['left', '向左倾斜'], ['right', '向右倾斜'], ['front', '向前倾斜'], ['back', '向后倾斜'], ['demo', '自动轻晃演示'], ['home', '机身归位']] as const).map(([action, label]) => <button key={action} type="button" disabled={!handheldMode || facingSwitch || phase !== "ready" || (action === "demo" && typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)} onClick={() => handheldAction(action)}>{label}</button>)}
            </div>
            <div className="pocket3-handheld-actions">{[0, -8, -4, 4, 8].map(angle => <button key={angle} type="button" disabled={!handheldMode || facingSwitch || phase !== "ready"} onClick={() => stabilizerRef.current?.test(0, angle)}>前后 {angle > 0 ? "+" : ""}{angle}°</button>)}</div>
            {readout && <dl className="pocket3-stabilizer-readout">
              <dt>切换帧耗时</dt><dd>{frameStats || "切换结束后显示"}</dd>
              <dt>操作 / 命中</dt><dd>{interaction?.gesture} / {interaction?.hit}</dd>
              <dt>拍摄模式 / 屏幕</dt><dd>{phase === "off" ? "shutdown" : (phase === "booting" || facingSwitch) ? "切换中" : shotModeRef.current} / {rig.screenDeg.toFixed(1)}°</dd>
              <dt>摇杆输入</dt><dd>{interaction?.joystick.x.toFixed(2)}, {interaction?.joystick.y.toFixed(2)}</dd>
              <dt>实际关节 Pan / Tilt</dt><dd>{(rig.panDeg + readout.aim.panDeg + readout.compensation.panDeg).toFixed(2)}° / {(rig.tiltDeg - readyTilt + readout.aim.tiltDeg + readout.compensation.tiltDeg).toFixed(2)}°</dd>
              <dt>主动瞄准偏移</dt><dd>Pan {readout.aim.panDeg.toFixed(2)}° / Tilt {readout.aim.tiltDeg.toFixed(2)}°</dd>

              <div><dt>机身左右 / 前后</dt><dd>{readout.bodyRoll.toFixed(2)}° / {readout.bodyPitch.toFixed(2)}°</dd></div>
              <div><dt>Pan / Tilt / Roll 补偿</dt><dd>{readout.compensation.panDeg.toFixed(2)}° / {readout.compensation.tiltDeg.toFixed(2)}° / {readout.compensation.rollDeg.toFixed(2)}°</dd></div>
              <div><dt>镜头姿态误差（含水平）</dt><dd>{readout.errorDeg.toFixed(3)}°</dd></div>
              <div><dt>光轴方向误差</dt><dd>{readout.directionErrorDeg.toFixed(3)}°</dd></div>
              <div><dt>实际光轴</dt><dd>{readout.actual.map(value => value.toFixed(3)).join(", ")}</dd></div>
              <div><dt>目标光轴</dt><dd>{readout.target.map(value => value.toFixed(3)).join(", ")}</dd></div>
            </dl>}
          </section>
          <div style={{ padding: "14px", borderRadius: "12px", border: "1px solid rgba(128,128,128,0.2)", display: "grid", gap: "8px" }}>
            <label style={{ display: "grid", gap: "5px" }}>模型对照
              <select value={modelMode} disabled={(phase === "booting" || facingSwitch)} onChange={event => { tlRef.current?.kill(); setModelMode(event.target.value as ModelMode); setHandheldMode(false); setReadout(null); }}>
                <option value="calibrated">机械校准副本</option><option value="original">原模型与旧 Tilt 绑定</option>
              </select>
            </label>
            <strong style={{ fontSize: "0.85rem" }}>实拍姿态与开机</strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              <button type="button" disabled={loading || modelMode !== "calibrated" || (phase === "booting" || facingSwitch)} onClick={() => runReferenceStartup()}>播放开机动画（关机 → 工作）</button>
              <button type="button" disabled={loading || modelMode !== "calibrated" || (phase === "booting" || facingSwitch)} onClick={() => showReferencePose("ShutdownPose")}>关机姿态</button>
              <button type="button" disabled={loading || modelMode !== "calibrated" || (phase === "booting" || facingSwitch)} onClick={() => showReferencePose("ReadyPose")}>工作姿态</button>
              <button type="button" disabled={loading || modelMode !== "calibrated" || (phase === "booting" || facingSwitch)} onClick={() => showReferencePose("SelfiePose")}>自拍姿态</button>
              <button type="button" disabled={loading || facingSwitch || modelMode !== "calibrated" || phase !== "ready"} onClick={() => runSelfieTransition()}>切换方向动画（{shotModeRef.current === "selfie" ? "自拍 → 工作" : "工作 → 自拍"}）</button>
              <button type="button" disabled={loading || modelMode !== "calibrated" || (phase === "booting" || facingSwitch)} onClick={() => showReferencePose("ReadyPose")}>恢复工作姿态</button>
            </div>
            <div aria-label="实拍开机关键时刻" style={{ display: "flex", flexWrap: "wrap", gap: "5px" }}>
              {[49, 53, 56, 59].map(frame => <button key={frame} type="button" disabled={loading || modelMode !== "calibrated" || (phase === "booting" || facingSwitch)} onClick={() => runReferenceStartup(frame / REFERENCE_FPS)}>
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
                disabled={loading || (phase === "booting" || facingSwitch)} onClick={resetAll}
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
                disabled={loading || (phase === "booting" || facingSwitch)} onClick={() => {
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
      {galleryOpening && galleryBridgeRef.current && canvasHostRef.current && <PocketGallery playback={playback} opening={galleryOpening} bridge={galleryBridgeRef.current} cameraHost={canvasHostRef.current} onStage={setGalleryStage} onClosed={() => { restoreGalleryFocus.current = true; setGalleryOpening(null); }}/>}
    </div>
  );
}
