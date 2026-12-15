from pathlib import Path
p=Path('apps/site/src/components/pocket-camera/PocketCamera3DLab.tsx');s=p.read_text(encoding='utf-8')
s=s.replace('type ModelMode =', 'import { PocketStabilizer, type StabilizerReadout } from "./PocketStabilizer";\n\ntype ModelMode =')
s=s.replace('  const [phase, setPhase]', '''  const [handheldMode, setHandheldMode] = useState(false);
  const [stabilizationEnabled, setStabilizationEnabled] = useState(true);
  const [readout, setReadout] = useState<StabilizerReadout | null>(null);
  const stabilizerRef = useRef<PocketStabilizer | null>(null);
  const handheldRef = useRef({ mode: false, enabled: true, phase: "off" });
  const screenGestureRef = useRef<((angle: number) => void) | null>(null);
  const [phase, setPhase]''')
s=s.replace('  const screenLightRef = useRef(0);','''  handheldRef.current = { mode: handheldMode, enabled: stabilizationEnabled, phase };
  const screenLightRef = useRef(0);''')
s=s.replace('        rootRig.updateMatrixWorld(true);','''        rootRig.updateMatrixWorld(true);
        if (calibratedRigRef.current && posesRef.current) {
          stabilizerRef.current = new PocketStabilizer(calibratedRigRef.current, rootRig, posesRef.current.ReadyPose);
        }''')
needle='''    const qDelta = new THREE.Quaternion();'''
s=s.replace(needle,'''    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let gesture: { id: number; kind: "body" | "screen"; x: number; y: number; lastX: number; lastY: number; time: number; roll: number; pitch: number; screen: number } | null = null;
    let suppressClick = false;
    const inBranch = (node: any, root: any) => {
      for (let parent = node; parent; parent = parent.parent) if (parent === root) return true;
      return false;
    };
    const onPointerDown = (event: PointerEvent) => {
      const ui = handheldRef.current, stabilizer = stabilizerRef.current, binding = calibratedRigRef.current;
      if (!ui.mode || ui.phase !== "ready" || event.button !== 0 || !stabilizer || !binding || gesture) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
      binding.model.updateWorldMatrix(true, true);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(binding.model, true).find((item: any) => item.object.visible);
      if (!hit || inBranch(hit.object, binding.pan.node)) return;
      const kind = inBranch(hit.object, binding.screen.node) ? "screen" : "body";
      gesture = { id: event.pointerId, kind, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, time: event.timeStamp, roll: stabilizer.bodyRoll, pitch: stabilizer.bodyPitch, screen: rigRef.current.screenDeg };
      tlRef.current?.kill();
      if (kind === "body") stabilizer.beginDrag(); else stabilizer.home();
      renderer.domElement.setPointerCapture(event.pointerId);
      event.preventDefault(); event.stopPropagation();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!gesture || gesture.id !== event.pointerId || handheldRef.current.phase !== "ready") return;
      const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
      const elapsed = Math.max(.001, (event.timeStamp - gesture.time) / 1000);
      if (gesture.kind === "body") {
        const vx = THREE.MathUtils.clamp((event.clientX - gesture.lastX) / elapsed, -1000, 1000);
        const vy = THREE.MathUtils.clamp((event.clientY - gesture.lastY) / elapsed, -1000, 1000);
        stabilizerRef.current?.drag(gesture.roll + dx * .08 + vx * .002, gesture.pitch + dy * .05 + vy * .001);
      } else {
        const screenDeg = THREE.MathUtils.clamp(gesture.screen + dx * .35 - dy * .1, 0, 90);
        setRig(current => ({ ...current, screenDeg }));
      }
      gesture.lastX = event.clientX; gesture.lastY = event.clientY; gesture.time = event.timeStamp;
      event.preventDefault(); event.stopPropagation();
    };
    const endPointer = (event: PointerEvent) => {
      if (!gesture || gesture.id !== event.pointerId) return;
      const finished = gesture; gesture = null;
      stabilizerRef.current?.release();
      if (finished.kind === "screen" && event.type === "pointerup" && handheldRef.current.phase === "ready") {
        const moved = Math.hypot(event.clientX - finished.x, event.clientY - finished.y) > 5;
        const angle = moved ? (rigRef.current.screenDeg > 45 ? 90 : 0) : (finished.screen > 45 ? 0 : 90);
        screenGestureRef.current?.(angle);
      }
      suppressClick = true;
      if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId);
      event.preventDefault(); event.stopPropagation();
    };
    const consumeGestureClick = (event: MouseEvent) => {
      if (suppressClick) { suppressClick = false; event.preventDefault(); event.stopPropagation(); }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown, true);
    renderer.domElement.addEventListener("pointermove", onPointerMove, true);
    renderer.domElement.addEventListener("pointerup", endPointer, true);
    renderer.domElement.addEventListener("pointercancel", endPointer, true);
    renderer.domElement.addEventListener("lostpointercapture", endPointer, true);
    renderer.domElement.addEventListener("click", consumeGestureClick, true);

    const qDelta = new THREE.Quaternion();''')
s=s.replace('''    const tick = () => {
      syncRigPose();''','''    let previousFrame = performance.now(), lastReadout = 0;
    const tick = (now: number) => {
      syncRigPose();
      const ui = handheldRef.current, stabilizer = stabilizerRef.current;
      controls.enabled = !ui.mode;
      renderer.domElement.style.touchAction = ui.mode ? "none" : "auto";
      renderer.domElement.style.cursor = ui.mode ? (gesture ? "grabbing" : "grab") : "auto";
      if (stabilizer) {
        const sample = stabilizer.step((now - previousFrame) / 1000, rigRef.current, ui.mode && ui.phase === "ready", ui.enabled);
        if (ui.mode && now - lastReadout > 100) { setReadout(sample); lastReadout = now; }
      }
      previousFrame = now;''')
s=s.replace('''      calibratedRigRef.current = null;
      posesRef.current = null;''','''      stabilizerRef.current?.reset();
      stabilizerRef.current = null;
      renderer.domElement.removeEventListener("pointerdown", onPointerDown, true);
      renderer.domElement.removeEventListener("pointermove", onPointerMove, true);
      renderer.domElement.removeEventListener("pointerup", endPointer, true);
      renderer.domElement.removeEventListener("pointercancel", endPointer, true);
      renderer.domElement.removeEventListener("lostpointercapture", endPointer, true);
      renderer.domElement.removeEventListener("click", consumeGestureClick, true);
      calibratedRigRef.current = null;
      posesRef.current = null;''')
# Existing screen animation is reused unchanged for pointer gestures.
s=s.replace('''  const resetAll = () => {''','''  screenGestureRef.current = angle => animateRig({ screenDeg: angle }, angle === 90 ? "屏幕顺时针横屏 90°" : "屏幕复位竖屏 0°", .35);

  const handheldAction = (kind: "left" | "right" | "front" | "back" | "demo" | "home") => {
    const stabilizer = stabilizerRef.current;
    if (!stabilizer) throw new Error("手持测试尚未加载");
    if (kind === "demo") stabilizer.startDemo();
    else if (kind === "home") stabilizer.home();
    else stabilizer.test(kind === "left" ? -12 : kind === "right" ? 12 : 0, kind === "front" ? 6 : kind === "back" ? -6 : 0);
  };

  const resetAll = () => {''')
s=s.replace('''            鼠标左键旋转视角 · 滚轮缩放 · 右键平移''','''            {handheldMode ? "手柄：拖动晃动 · 屏幕：点击或拖动旋转 · 镜头不直接拖动" : "观察模式：左键旋转视角 · 滚轮缩放 · 右键平移"}''')
s=s.replace('''        <aside style={{ display: "grid", gap: "14px" }}>''','''        <aside style={{ display: "grid", gap: "14px" }}>
          <section className="pocket3-handheld" aria-label="手持增稳测试">
            <strong>手持增稳测试</strong>
            <label><input type="checkbox" checked={handheldMode} disabled={loading || phase === "booting" || modelMode !== "calibrated"} onChange={event => setHandheldMode(event.target.checked)} />启用手持测试（关闭后旋转观察视角）</label>
            <label><input type="checkbox" checked={stabilizationEnabled} disabled={!handheldMode || phase === "booting"} onChange={event => setStabilizationEnabled(event.target.checked)} />云台增稳</label>
            <p role="status">{!handheldMode ? "观察模型模式" : phase !== "ready" ? "关机或姿态切换中，手持交互暂停" : stabilizationEnabled ? "主动增稳：保持当前拍摄方向" : "增稳关闭：镜头随机身晃动"}</p>
            <div className="pocket3-handheld-actions">
              <button type="button" disabled={loading || phase === "booting" || modelMode !== "calibrated"} onClick={() => { showReferencePose("ReadyPose"); setHandheldMode(true); }}>正常拍摄增稳测试</button>
              <button type="button" disabled={loading || phase === "booting" || modelMode !== "calibrated"} onClick={() => { showReferencePose("SelfiePose"); setHandheldMode(true); }}>自拍增稳测试</button>
              {([['left', '向左倾斜'], ['right', '向右倾斜'], ['front', '向前倾斜'], ['back', '向后倾斜'], ['demo', '自动轻晃演示'], ['home', '机身归位']] as const).map(([action, label]) => <button key={action} type="button" disabled={!handheldMode || phase !== "ready" || (action === "demo" && typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)} onClick={() => handheldAction(action)}>{label}</button>)}
            </div>
            {handheldMode && readout && <dl className="pocket3-stabilizer-readout">
              <div><dt>机身左右 / 前后</dt><dd>{readout.bodyRoll.toFixed(2)}° / {readout.bodyPitch.toFixed(2)}°</dd></div>
              <div><dt>Pan / Tilt / Roll 补偿</dt><dd>{readout.compensation.panDeg.toFixed(2)}° / {readout.compensation.tiltDeg.toFixed(2)}° / {readout.compensation.rollDeg.toFixed(2)}°</dd></div>
              <div><dt>镜头姿态误差</dt><dd>{readout.errorDeg.toFixed(3)}°</dd></div>
              <div><dt>实际光轴</dt><dd>{readout.actual.map(value => value.toFixed(3)).join(", ")}</dd></div>
              <div><dt>目标光轴</dt><dd>{readout.target.map(value => value.toFixed(3)).join(", ")}</dd></div>
            </dl>}
          </section>''')
p.write_text(s,encoding='utf-8')
p=Path('apps/site/src/styles/pocket-camera-3d-lab.css');s=p.read_text();s+='''
.pocket3-handheld { display: grid; gap: 10px; padding: 14px; border: 1px solid rgba(128,128,128,.25); border-radius: 12px; font-size: .8rem; }
.pocket3-handheld label { display: flex; align-items: center; gap: 8px; min-height: 32px; }
.pocket3-handheld p { margin: 0; opacity: .75; }
.pocket3-handheld-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.pocket3-stabilizer-readout { margin: 0; font-variant-numeric: tabular-nums; }
.pocket3-stabilizer-readout > div { display: grid; gap: 2px; padding-block: 5px; }
.pocket3-stabilizer-readout dt { opacity: .7; }
.pocket3-stabilizer-readout dd { margin: 0; overflow-wrap: anywhere; }
''';p.write_text(s)
