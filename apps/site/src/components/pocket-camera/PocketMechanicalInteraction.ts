// @ts-expect-error three has no declaration package in this project.
import * as THREE from "three";
import type { PocketCameraRig } from "./PocketCameraRig.ts";
import type { PocketStabilizer } from "./PocketStabilizer.ts";

export type PocketGesture = "screen" | "screen-content" | "joystick" | "shutter" | "lower-body" | "upper-body";
export function screenContentPoint(x: number, y: number, angle: number): { x: number; y: number } {
  const radians = angle * Math.PI / 180, c = Math.cos(radians), s = Math.sin(radians);
  const px = x / .259 * 584, py = -y / .454 * 1024;
  const w = 584 * Math.abs(c) + 1024 * Math.abs(s), h = 1024 * Math.abs(c) + 584 * Math.abs(s);
  return { x: (c * px - s * py) / w + .5, y: (s * px + c * py) / h + .5 };
}
export function screenRegion(x: number, y: number, angle: number): "screen" | "screen-content" {
  const uv = screenContentPoint(x, y, angle);
  return Math.abs(x) < .1295 && Math.abs(y) < .227 && uv.x > .045 && uv.x < .92 && uv.y > .045 && uv.y < .92 ? "screen-content" : "screen";
}
export interface InteractionReadout { gesture: string; hit: string; joystick: { x: number; y: number } }
export function screenPush(start: number, dx: number, dy = 0, tangent = { x: start < 45 ? -1 : 0, y: start < 45 ? 0 : 1 }): number {
  const travel = dx * tangent.x + dy * tangent.y;
  const delta = Math.abs(travel) <= 4 ? 0 : (travel - Math.sign(travel) * 4) * 1.6;
  return THREE.MathUtils.clamp(start + delta, 0, 90);
}
export function screenSnap(start: number, current: number): number { return Math.abs(current - start) >= 35 ? (start < 45 ? 90 : 0) : (start < 45 ? 0 : 90); }
export class PocketMechanicalInteraction {
  private canvas: HTMLCanvasElement;
  private rig: PocketCameraRig;
  private camera: any;
  private stabilizer: PocketStabilizer;
  private options: any;
  private ray = new THREE.Raycaster();
  private gesture: { id: number; kind: PocketGesture; x: number; y: number; roll: number; pitch: number; screen: number; tangent: { x: number; y: number }; lever: number; moved: boolean } | null = null;
  private blankDown: { id: number; x: number; y: number } | null = null;
  private lastClick = -Infinity;
  private suppressClick = false;
  private stick = new THREE.Vector2();
  private stickTarget = new THREE.Vector2();
  private feedback: { node: any; matrix: any }[] = [];
  private shutter: any;
  private shutterPosition: any;
  private originalShutterMaterial: any;
  private hit = "空白";
  private disposed = false;
  constructor(canvas: HTMLCanvasElement, rig: PocketCameraRig, camera: any, stabilizer: PocketStabilizer, options: any) {
    this.canvas = canvas; this.rig = rig; this.camera = camera; this.stabilizer = stabilizer; this.options = options;
    rig.model.updateWorldMatrix(true, true);
    rig.model.traverse((node: any) => {
      const name = node.userData.name || node.name;
      const index = Number(/^Object_(\d+)$/.exec(name)?.[1]);
      if (node.isMesh && index >= 77 && index <= 215) { node.updateMatrix(); this.feedback.push({ node, matrix: node.matrix.clone() }); }
      if (name === "Object_71") this.shutter = node;
    });
    if (!this.shutter || !this.feedback.length) throw new Error("实体摇杆或快门几何缺失");
    this.shutterPosition = this.shutter.position.clone();
    // Paint the existing button surface: no separate geometry, offset or floating ring.
    this.originalShutterMaterial = this.shutter.material;
    this.shutter.material = this.originalShutterMaterial.clone();
    const surfaceFrame = rig.model.matrixWorld.clone().invert().multiply(this.shutter.matrixWorld);
    this.shutter.material.onBeforeCompile = (shader: any) => {
      shader.uniforms.buttonFrame = { value: surfaceFrame };
      shader.vertexShader = "uniform mat4 buttonFrame; varying vec3 buttonPoint;\n" + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nbuttonPoint = (buttonFrame * vec4(position, 1.0)).xyz;");
      shader.fragmentShader = "varying vec3 buttonPoint;\n" + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        float radius = length(buttonPoint.xy - vec2(0.06748091, 0.26453126));
        float ring = (1.0 - smoothstep(0.0013, 0.0023, abs(radius - 0.032))) * smoothstep(0.095, 0.105, buttonPoint.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.13, 0.025), ring);`);
    };
    this.shutter.material.customProgramCacheKey = () => "pocket-button-surface-ring-v2";
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "lostpointercapture", "click"]) canvas.addEventListener(type, this.handle as EventListener, true);
    canvas.addEventListener("keydown", this.key);
    window.addEventListener("blur", this.blur);
  }
  private visible(node: any): boolean {
    for (let p = node; p; p = p.parent) if (!p.visible || this.options.markers().includes(p)) return false;
    return true;
  }
  private inScreen(node: any): boolean { for (let p = node; p; p = p.parent) if (p === this.rig.screen.node) return true; return false; }
  private pick(event: PointerEvent): { kind: PocketGesture; point: any; name: string } | null {
    const rect = this.canvas.getBoundingClientRect();
    this.rig.model.updateWorldMatrix(true, true);
    this.ray.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1), this.camera);
    const hits = this.ray.intersectObject(this.rig.model, true).filter((h: any) => h.object.isMesh && this.visible(h.object));
    const hit = hits[0];
    // Screen tolerance is only a narrow border in the real display's moving local plane.
    const display = this.rig.model.getObjectByName("ReferenceScreenReadout");
    if (display) {
      const localRay = this.ray.ray.clone().applyMatrix4(display.matrixWorld.clone().invert());
      const point = localRay.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
      if (point && localRay.direction.z < 0 && Math.abs(point.x) <= .1455 && Math.abs(point.y) <= .243) {
        const world = display.localToWorld(point.clone());
        if (!hit || this.inScreen(hit.object) || this.ray.ray.origin.distanceTo(world) <= hit.distance + .025) return { kind: this.options.screenInput && this.options.state().phase === "ready" ? screenRegion(point.x, point.y, this.options.screen()) : "screen", point: world, name: "屏幕 / " + (this.options.screenInput && this.options.state().phase === "ready" && screenRegion(point.x, point.y, this.options.screen()) === "screen-content" ? "内部显示区" : "窄边缘") };
      }
    }
    if (!hit) return null;
    const name = hit.object.userData.name || hit.object.name;
    if (this.inScreen(hit.object)) return { kind: "screen", point: hit.point, name };
    const point = this.rig.model.worldToLocal(hit.point.clone());
    // Measured controls: left cap has 70 small patterned meshes, right cap Object_71.
    if (point.z > .095 && Math.hypot(point.x + .0873, point.y - .27804) < .060) return { kind: "joystick", point: hit.point, name: "左侧实体摇杆 · " + name };
    if (point.z > .095 && Math.hypot(point.x - .07168, point.y - .26453) < .052) return { kind: "shutter", point: hit.point, name: "右侧实体快门 · " + name };
    return { kind: point.y < .65 ? "lower-body" : "upper-body", point: hit.point, name: name + " [" + point.toArray().map((v: number) => v.toFixed(3)).join(",") + "]" };
  }
  private consume(event: Event): void { event.preventDefault(); event.stopImmediatePropagation(); }
  private handle = (event: PointerEvent | MouseEvent): void => {
    if (event.type === "click") { if (this.suppressClick) { this.suppressClick = false; this.consume(event); } return; }
    const e = event as PointerEvent;
    const ui = this.options.state();
    if (e.type === "pointerdown") {
      this.suppressClick = false;
      if (this.gesture) { this.consume(e); return; }
      if (e.button !== 0 || ui.phase === "booting" || ui.phase === "paused" || ui.phase === "switching") return;
      const hit = this.pick(e); this.hit = hit ? hit.name : "空白";
      if (!hit && this.options.blank) {
        this.blankDown = { id: e.pointerId, x: e.clientX, y: e.clientY };
        this.consume(e);
        return;
      }
      this.blankDown = null;
      if (!hit || (!hit.kind.startsWith("screen") && ui.phase !== "ready") || ((hit.kind === "lower-body" || hit.kind === "upper-body") && !ui.mode)) return;
      const sourceAnchor = hit.kind === "lower-body" ? new THREE.Vector3(-.00024, .97012, -.04192) : new THREE.Vector3(0, .12, 0);
      const anchor = this.rig.model.localToWorld(sourceAnchor);
      const body = this.rig.model.parent;
      if (hit.kind.includes("body")) this.stabilizer.setAnchor(body.worldToLocal(anchor.clone()));
      const projected = anchor.clone().project(this.camera);
      const rect = this.canvas.getBoundingClientRect();
      const anchorY = rect.top + (1 - projected.y) / 2 * rect.height;
      const lever = (e.clientY - anchorY >= 0 ? 1 : -1) * Math.max(80, Math.abs(e.clientY - anchorY));
      const center = this.rig.screen.node.getWorldPosition(new THREE.Vector3()).project(this.camera);
      const centerX = rect.left + (center.x + 1) / 2 * rect.width, centerY = rect.top + (1 - center.y) / 2 * rect.height;
      const radius = new THREE.Vector2(e.clientX - centerX, e.clientY - centerY);
      const tangent = radius.length() > 10 ? new THREE.Vector2(-radius.y, radius.x).normalize() : new THREE.Vector2(this.options.screen() < 45 ? -1 : 0, this.options.screen() < 45 ? 0 : 1);
      this.gesture = { tangent: { x: tangent.x, y: tangent.y }, id: e.pointerId, kind: hit.kind, x: e.clientX, y: e.clientY, roll: this.stabilizer.bodyRoll, pitch: this.stabilizer.bodyPitch, screen: this.options.screen(), lever, moved: false };
      if (hit.kind.includes("body")) this.stabilizer.beginDrag();
      else if (hit.kind !== "shutter") this.stabilizer.pauseBody(true);
      if (hit.kind === "screen") this.options.stopScreenAnimation();
      if (hit.kind === "screen-content") {
        this.canvas.focus({ preventScroll: true });
        this.options.screenInput.down(this.contentPoint(e));
      }
      this.canvas.setPointerCapture(e.pointerId); this.consume(e); return;
    }
    const g = this.gesture;
    if (!g || g.id !== e.pointerId) {
      if (e.type === "pointermove" && !g) {
        const hit = this.pick(e);
        this.hit = hit ? hit.name : "空白";
        return;
      }
      if (!g && this.blankDown && this.blankDown.id === e.pointerId) {
        if (e.type === "pointerup") {
          const down = this.blankDown;
          this.blankDown = null;
          if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && !this.pick(e) && this.options.blank) {
            this.consume(e);
            this.options.blank();
          }
          return;
        }
        if (e.type === "pointercancel" || e.type === "lostpointercapture") {
          this.blankDown = null;
        }
      }
      return;
    }
    if (e.type === "pointermove") {
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      g.moved ||= Math.hypot(dx, dy) > 5;
      if (g.kind.includes("body")) this.stabilizer.drag(g.roll - THREE.MathUtils.radToDeg(Math.atan(dx / g.lever)), g.pitch + dy * .09);
      if (g.kind === "screen-content") this.options.screenInput.move(this.contentPoint(e));
      if (g.kind === "screen") this.options.screenMove(screenPush(g.screen, dx, dy, g.tangent));
      if (g.kind === "joystick" && g.moved) {
        this.lastClick = -Infinity;
        this.stickTarget.set(THREE.MathUtils.clamp(dx / 36, -1, 1), THREE.MathUtils.clamp(dy / 36, -1, 1));
        if (this.stickTarget.length() > 1) this.stickTarget.normalize();
        this.stabilizer.setJoystick(this.stickTarget.x, this.stickTarget.y);
      }
      this.consume(e); return;
    }
    if (["pointerup", "pointercancel", "lostpointercapture"].includes(e.type)) {
      this.gesture = null;
      const complete = e.type === "pointerup";
      if (g.kind === "screen-content") this.options.screenInput.up(this.contentPoint(e), !complete);
      if (g.kind === "screen") this.options.screenEnd(complete ? screenSnap(g.screen, this.options.screen()) : g.screen);
      if (g.kind === "joystick" && complete && !g.moved) {
        if (e.timeStamp - this.lastClick < 350) { this.lastClick = -Infinity; this.options.toggleFacing(); } else this.lastClick = e.timeStamp;
      }
      if (g.kind === "shutter" && complete && !g.moved) this.options.capture();
      this.stickTarget.set(0, 0); this.stabilizer.setJoystick(0, 0);
      if (g.kind === "screen-content") this.stabilizer.paused = false;
      else if (g.kind.includes("body")) this.stabilizer.release(complete); else if (g.kind !== "shutter") this.stabilizer.pauseBody(false);
      this.suppressClick = true;
      if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
      this.consume(e);
    }
  };
  private contentPoint(event: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const display = this.rig.model.getObjectByName("ReferenceScreenReadout");
    if (!display) throw new Error("屏幕显示平面缺失");
    this.rig.model.updateWorldMatrix(true, true);
    this.ray.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1), this.camera);
    const ray = this.ray.ray.clone().applyMatrix4(display.matrixWorld.clone().invert());
    const point = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
    if (!point) throw new Error("指针与屏幕平面没有交点");
    return screenContentPoint(point.x, point.y, this.options.screen());
  }
  screenPolygon(): { x: number; y: number }[] {
    const display = this.rig.model.getObjectByName("ReferenceScreenReadout");
    if (!display) throw new Error("屏幕显示平面缺失");
    const rect = this.canvas.getBoundingClientRect();
    return [[-.1295,.227],[.1295,.227],[.1295,-.227],[-.1295,-.227]].map(([x,y]) => {
      const p = display.localToWorld(new THREE.Vector3(x,y,0)).project(this.camera);
      return { x: rect.left + (p.x + 1) / 2 * rect.width, y: rect.top + (1 - p.y) / 2 * rect.height };
    });
  }
  screenContentPolygon(rect: { x: number; y: number; width: number; height: number }): { x: number; y: number }[] {
    const display = this.rig.model.getObjectByName("ReferenceScreenReadout");
    if (!display) throw new Error("屏幕显示平面缺失");
    const bounds = this.canvas.getBoundingClientRect();
    const a = this.options.screen() * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const w = 584 * Math.abs(c) + 1024 * Math.abs(s), h = 1024 * Math.abs(c) + 584 * Math.abs(s);
    display.updateWorldMatrix(true, false);
    return [[rect.x, rect.y], [rect.x + rect.width, rect.y], [rect.x + rect.width, rect.y + rect.height], [rect.x, rect.y + rect.height]].map(([u, v]) => {
      const x = (u - .5) * w, y = (v - .5) * h;
      const p = display.localToWorld(new THREE.Vector3((c * x + s * y) * .259 / 584, -(-s * x + c * y) * .454 / 1024, 0)).project(this.camera);
      return { x: bounds.left + (p.x + 1) / 2 * bounds.width, y: bounds.top + (1 - p.y) / 2 * bounds.height };
    });
  }
  private key = (event: KeyboardEvent): void => {
    if (this.options.state().phase === "ready" && this.options.screenInput?.key(event.key)) this.consume(event);
  };
  private blur = (): void => {
    if (this.options.state().phase === "paused" && !this.gesture) return;
    const previous = this.gesture; const id = previous?.id; this.gesture = null;
    if (!this.disposed && previous?.kind === "screen" && this.options.state().phase !== "booting") this.options.screenEnd(previous.screen); this.lastClick = -Infinity;
    this.stickTarget.set(0, 0); this.stabilizer.setJoystick(0, 0);
    if (previous?.kind === "screen-content") { this.options.screenInput.cancel(); this.stabilizer.paused = false; } else this.stabilizer.pauseBody(false);
    if (id !== undefined && this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
  };
  step(dt: number): InteractionReadout {
    if (["booting", "switching"].includes(this.options.state().phase) && this.gesture) this.blur();
    this.stick.lerp(this.stickTarget, 1 - Math.exp(-dt / .045));
    // Rotate cap about measured rear attachment, keeping the original node parents.
    const anchor = new THREE.Vector3(-.0873, .27804, .092);
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.stick.y * .035, this.stick.x * .035, 0));
    const modelTurn = new THREE.Matrix4().makeTranslation(...anchor.toArray()).multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn)).multiply(new THREE.Matrix4().makeTranslation(...anchor.clone().negate().toArray()));
    for (const item of this.feedback) {
      const parentInModel = this.rig.model.matrixWorld.clone().invert().multiply(item.node.parent.matrixWorld);
      const local = parentInModel.clone().invert().multiply(modelTurn).multiply(parentInModel).multiply(item.matrix);
      local.decompose(item.node.position, item.node.quaternion, item.node.scale);
    }
    this.shutter.position.copy(this.shutterPosition);
    if (this.gesture?.kind === "shutter") {
      const axis = new THREE.Vector3(0, 0, -1).transformDirection(this.rig.model.matrixWorld).transformDirection(this.shutter.parent.matrixWorld.clone().invert()).multiplyScalar(.0015);
      this.shutter.position.add(axis);
    }
    return { gesture: this.gesture ? this.gesture.kind : "空闲", hit: this.hit, joystick: { x: this.stickTarget.x, y: this.stickTarget.y } };
  }
  get busy(): boolean { return this.gesture !== null; }
  dispose(): void {
    this.disposed = true;
    this.blur();
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "lostpointercapture", "click"]) this.canvas.removeEventListener(type, this.handle as EventListener, true);
    this.canvas.removeEventListener("keydown", this.key);
    window.removeEventListener("blur", this.blur);
    this.shutter.material.dispose(); this.shutter.material = this.originalShutterMaterial;
  }
}
