// @ts-expect-error three has no declaration package in this project.
import * as THREE from "three";
import { type PocketCameraRig, type PocketPose } from "./PocketCameraRig.ts";

export interface Compensation { panDeg: number; tiltDeg: number; rollDeg: number }
export interface StabilizerReadout {
  aim: { panDeg: number; tiltDeg: number }; bodyRoll: number; bodyPitch: number; compensation: Compensation; errorDeg: number; directionErrorDeg: number;
  actual: number[]; target: number[]; limited: boolean; dragging: boolean;
}
import { applyPocketGimbal } from "./PocketGimbalPose.ts";

const zero = (): Compensation => ({ panDeg: 0, tiltDeg: 0, rollDeg: 0 });
const keys = ["panDeg", "rollDeg", "tiltDeg"] as const;
const clamp = THREE.MathUtils.clamp;
export const POCKET_CONTROL_RANGE = { pan: [-235, 58], tilt: [-120, 70] } as const;
export function advanceJoint(angle: number, rate: number, dt: number, min: number, max: number): number {
  const remaining = rate > 0 ? max - angle : angle - min;
  const next = clamp(angle + rate * dt * clamp(remaining / 8, .15, 1), min, max);
  return rate > 0 && max - next < .02 ? max : rate < 0 && next - min < .02 ? min : next;
}
export function interpolateGimbal(start: PocketPose, end: PocketPose, t: number, screenDeg: number): PocketPose {
  const x = clamp(t, 0, 1), u = x * x * x * (10 + x * (-15 + x * 6));
  return { panDeg: start.panDeg + (end.panDeg - start.panDeg) * u, tiltDeg: start.tiltDeg + (end.tiltDeg - start.tiltDeg) * u, rollDeg: start.rollDeg + (end.rollDeg - start.rollDeg) * u, screenDeg };
}

const opticalWitnesses = new WeakMap<PocketCameraRig, { mesh: any; offset: any }>();
function orientation(rig: PocketCameraRig): any {
  rig.model.updateWorldMatrix(true, true);
  let witness = opticalWitnesses.get(rig);
  if (!witness) {
    let mesh: any;
    rig.movingRoot.traverse((node: any) => { if (node.isMesh && (node.userData.name || node.name) === "Object_17") mesh = node; });
    if (!mesh) throw new Error("实际镜头光学 Mesh Object_17 缺失");
    const offset = rig.movingRoot.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(mesh.getWorldQuaternion(new THREE.Quaternion()));
    witness = { mesh, offset }; opticalWitnesses.set(rig, witness);
  }
  return witness.mesh.getWorldQuaternion(new THREE.Quaternion()).multiply(witness.offset.clone().invert()).normalize();
}
function rotationError(target: any, current: any): any {
  const q = target.clone().multiply(current.clone().invert()).normalize();
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const v = new THREE.Vector3(q.x, q.y, q.z), length = v.length();
  return length < 1e-10 ? v.set(0, 0, 0) : v.multiplyScalar(2 * Math.atan2(length, q.w) / length);
}

/** Raycaster also intersects invisible helper children; only visible model surfaces are input targets. */
export function classifyHandheldHit(hits: any[], rig: PocketCameraRig, ignoredBranches: any[]): "body" | "screen" | null {
  const inBranch = (node: any, root: any) => {
    for (let parent = node; parent; parent = parent.parent) if (parent === root) return true;
    return false;
  };
  for (const hit of hits) {
    const node = hit.object;
    if (!node.isMesh) continue;
    let visible = true;
    for (let parent = node; parent; parent = parent.parent) {
      if (!parent.visible || ignoredBranches.includes(parent)) { visible = false; break; }
    }
    if (!visible) continue;
    if (inBranch(node, rig.pan.node)) return null;
    return inBranch(node, rig.screen.node) ? "screen" : "body";
  }
  return null;
}

/** Orientation-only damped least squares; all motion goes through the accepted pivots. */
export function solveStabilization(rig: PocketCameraRig, base: PocketPose, working: PocketPose, target: any, seed: Compensation): Compensation {
  const result = { ...seed };
  const bounds = {
    panDeg: [Math.max(POCKET_CONTROL_RANGE.pan[0], base.panDeg - 25), Math.min(POCKET_CONTROL_RANGE.pan[1], base.panDeg + 25)],
    rollDeg: [Math.max(working.rollDeg - 45, base.rollDeg - 25), Math.min(working.rollDeg + 45, base.rollDeg + 25)],
    tiltDeg: [Math.max(working.tiltDeg - 120, base.tiltDeg - 20), Math.min(working.tiltDeg + 70, base.tiltDeg + 20)]
  };
  for (let iteration = 0; iteration < 6; iteration++) {
    applyPocketGimbal(rig, { ...base, panDeg: base.panDeg + result.panDeg, rollDeg: base.rollDeg + result.rollDeg, tiltDeg: base.tiltDeg + result.tiltDeg });
    const error = rotationError(target, orientation(rig));
    if (error.length() < 1e-7) break;
    const axes = [rig.pan, rig.roll, rig.tilt].map(axis => axis.axisLocal.clone().transformDirection(axis.node.matrixWorld));
    const [a, b, c] = axes;
    const jacobian = new THREE.Matrix3().set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z);
    const transpose = jacobian.clone().transpose();
    const normal = transpose.clone().multiply(jacobian);
    for (const index of [0, 4, 8]) normal.elements[index] += .0004;
    const step = error.applyMatrix3(transpose).applyMatrix3(normal.invert());
    keys.forEach((key, i) => {
      const next = base[key] + result[key] + THREE.MathUtils.radToDeg(clamp(step.getComponent(i), -.14, .14));
      result[key] = clamp(next, bounds[key][0], bounds[key][1]) - base[key];
    });
  }
  return result;
}

export class PocketStabilizer {
  bodyRoll = 0;
  bodyPitch = 0;
  targetRoll = 0;
  targetPitch = 0;
  dragging = false;
  demo = false;
  private rollVelocity = 0;
  private pitchVelocity = 0;
  private time = 0;
  private target: any = null;
  private compensation = zero();
  private baseKey = "";
  private anchor = new THREE.Vector3(0, -.55, 0);
  private anchorOffset = new THREE.Vector3();
  aim = { panDeg: 0, tiltDeg: 0 };
  joystick = { x: 0, y: 0 };
  paused = false;
  private transition: { start: PocketPose; end: PocketPose; canonical: PocketPose; target: any; elapsed: number; duration: number } | null = null;
  get transitioning(): boolean { return this.transition !== null; }
  get actualPose(): PocketPose {
    const result = { panDeg: 0, tiltDeg: 0, rollDeg: 0, screenDeg: 0 };
    for (const key of keys) {
      const binding = key === "panDeg" ? this.rig.pan : key === "tiltDeg" ? this.rig.tilt : this.rig.roll;
      const q = binding.baseQuaternion.clone().invert().multiply(binding.node.quaternion);
      const raw = THREE.MathUtils.radToDeg(2 * Math.atan2(new THREE.Vector3(q.x, q.y, q.z).dot(binding.axisLocal), q.w));
      const near = this.lastPose[key]; result[key] = raw + 360 * Math.round((near - raw) / 360);
    }
    return { ...result, screenDeg: this.lastPose.screenDeg };
  }
  private lastPose: PocketPose = { panDeg: 0, tiltDeg: 0, rollDeg: 0, screenDeg: 0 };
  startFacingTransition(canonical: PocketPose, duration: number): void {
    const start = this.actualPose;
    this.setJoystick(0, 0); this.demo = false; this.paused = true;
    applyPocketGimbal(this.rig, canonical);
    const target = this.body.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(orientation(this.rig));
    const comp = solveStabilization(this.rig, canonical, this.working, target, zero());
    const end = { ...canonical, panDeg: canonical.panDeg + comp.panDeg, tiltDeg: canonical.tiltDeg + comp.tiltDeg, rollDeg: canonical.rollDeg + comp.rollDeg };
    applyPocketGimbal(this.rig, start);
    this.transition = { start, end, canonical, target, elapsed: 0, duration };
  }
  setJoystick(x: number, y: number): void {
    const deadzone = (value: number) => Math.abs(value) <= .12 ? 0 : Math.sign(value) * (Math.min(1, Math.abs(value)) - .12) / .88;
    this.joystick = { x: deadzone(x), y: deadzone(y) };
  }
  setAnchor(point: any): void {
    this.anchor.copy(point);
    this.anchorOffset.copy(this.body.position).sub(this.anchor.clone().sub(this.anchor.clone().applyQuaternion(this.body.quaternion)));
  }
  pauseBody(value: boolean): void { this.paused = value; this.demo = false; if (!value) this.home(); }

  private rig: PocketCameraRig;
  private body: any;
  private working: PocketPose;
  constructor(rig: PocketCameraRig, body: any, working: PocketPose) {
    this.rig = rig; this.body = body; this.working = working;
  }

  beginDrag(): void { this.dragging = true; this.demo = false; if (!this.target) this.target = orientation(this.rig); }
  drag(roll: number, pitch: number): void { this.targetRoll = clamp(roll, -15, 15); this.targetPitch = clamp(pitch, -8, 8); }
  release(flick = true): void {
    if (this.dragging && flick) {
      this.rollVelocity += (this.targetRoll - this.bodyRoll) * 4;
      this.pitchVelocity += (this.targetPitch - this.bodyPitch) * 4;
    }
    this.dragging = false; this.targetRoll = 0; this.targetPitch = 0;
  }
  test(roll: number, pitch: number): void { this.demo = false; this.dragging = false; this.drag(roll, pitch); }
  startDemo(): void { this.demo = true; this.dragging = false; this.time = 0; }
  home(): void { this.demo = false; this.release(false); }
  reset(): void {
    this.home(); this.bodyRoll = 0; this.bodyPitch = 0;
    this.rollVelocity = 0; this.pitchVelocity = 0; this.compensation = zero();
    this.anchorOffset.set(0, 0, 0); this.body.quaternion.identity(); this.body.position.set(0, 0, 0); this.target = null; this.aim = { panDeg: 0, tiltDeg: 0 }; this.setJoystick(0, 0); this.paused = false; this.transition = null;
  }

  step(seconds: number, base: PocketPose, active: boolean, enabled: boolean): StabilizerReadout {
    if (this.transition) {
      const motion = this.transition;
      motion.elapsed += Math.max(0, seconds);
      const progress = motion.duration === 0 ? 1 : motion.elapsed / motion.duration;
      const pose = interpolateGimbal(motion.start, motion.end, progress, base.screenDeg);
      applyPocketGimbal(this.rig, pose); this.lastPose = pose;
      const actual = orientation(this.rig);
      if (progress >= 1) {
        this.aim = { panDeg: 0, tiltDeg: 0 };
        this.compensation = { panDeg: pose.panDeg - motion.canonical.panDeg, tiltDeg: pose.tiltDeg - motion.canonical.tiltDeg, rollDeg: pose.rollDeg - motion.canonical.rollDeg };
        this.baseKey = [motion.canonical.panDeg, motion.canonical.tiltDeg, motion.canonical.rollDeg].join("/");
        this.target = motion.target; this.transition = null; this.paused = false; this.home();
      }
      return this.readout(actual, progress >= 1 ? motion.target : actual, false);
    }
    const baseKey = [base.panDeg, base.tiltDeg, base.rollDeg].join("/");
    if (this.baseKey && this.baseKey !== baseKey) this.reset();
    this.baseKey = baseKey;
    if (!active) {
      this.reset(); applyPocketGimbal(this.rig, base); this.lastPose = { ...base };
      const q = orientation(this.rig);
      return this.readout(q, q, false);
    }
    if (!this.target) {
      applyPocketGimbal(this.rig, base);
      this.target = orientation(this.rig);
    }
    const dt = clamp(seconds, 0, .05);
    if (this.joystick.x || this.joystick.y) {
      this.aim.panDeg = advanceJoint(base.panDeg + this.aim.panDeg, this.joystick.x * (base.panDeg < -90 ? 1 : -1) * 45, dt, ...POCKET_CONTROL_RANGE.pan) - base.panDeg;
      this.aim.tiltDeg = advanceJoint(base.tiltDeg + this.aim.tiltDeg, -this.joystick.y * 35, dt, this.working.tiltDeg + POCKET_CONTROL_RANGE.tilt[0], this.working.tiltDeg + POCKET_CONTROL_RANGE.tilt[1]) - base.tiltDeg;
      applyPocketGimbal(this.rig, { ...base, panDeg: base.panDeg + this.aim.panDeg, tiltDeg: base.tiltDeg + this.aim.tiltDeg });
      const bodyQ = this.body.getWorldQuaternion(new THREE.Quaternion());
      this.target = bodyQ.invert().multiply(orientation(this.rig));
    }
    base = { ...base, panDeg: base.panDeg + this.aim.panDeg, tiltDeg: base.tiltDeg + this.aim.tiltDeg };
    this.time += dt;
    if (this.demo) {
      this.targetRoll = Math.sin(this.time * 1.8) * 12;
      this.targetPitch = Math.sin(this.time * 1.1) * 4;
    }
    const count = Math.max(1, Math.ceil(dt / .008)), h = dt / count;
    for (let i = 0; i < count && !this.paused; i++) {
      this.rollVelocity += (80 * (this.targetRoll - this.bodyRoll) - 18 * this.rollVelocity) * h;
      this.pitchVelocity += (80 * (this.targetPitch - this.bodyPitch) - 18 * this.pitchVelocity) * h;
      this.bodyRoll = clamp(this.bodyRoll + this.rollVelocity * h, -15, 15);
      this.bodyPitch = clamp(this.bodyPitch + this.pitchVelocity * h, -8, 8);
    }
    this.body.quaternion.setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(-this.bodyPitch), 0, THREE.MathUtils.degToRad(-this.bodyRoll), "YXZ"));
    if (!this.dragging && !this.paused) this.anchorOffset.multiplyScalar(Math.exp(-dt / .16));
    this.body.position.copy(this.anchor).sub(this.anchor.clone().applyQuaternion(this.body.quaternion)).add(this.anchorOffset);

    this.body.updateWorldMatrix(true, true);
    const desired = enabled ? solveStabilization(this.rig, base, this.working, this.target, this.compensation) : zero();
    const alpha = enabled ? 1 - Math.exp(-dt / .025) : 1 - Math.exp(-dt / .04);
    for (const key of keys) this.compensation[key] += (desired[key] - this.compensation[key]) * alpha;
    this.compensation.panDeg = clamp(base.panDeg + this.compensation.panDeg, ...POCKET_CONTROL_RANGE.pan) - base.panDeg;
    this.compensation.tiltDeg = clamp(base.tiltDeg + this.compensation.tiltDeg, this.working.tiltDeg - 120, this.working.tiltDeg + 70) - base.tiltDeg;
    applyPocketGimbal(this.rig, {
      ...base, panDeg: base.panDeg + this.compensation.panDeg,
      rollDeg: base.rollDeg + this.compensation.rollDeg, tiltDeg: base.tiltDeg + this.compensation.tiltDeg
    });
    this.lastPose = { ...base, panDeg: base.panDeg + this.compensation.panDeg, tiltDeg: base.tiltDeg + this.compensation.tiltDeg, rollDeg: base.rollDeg + this.compensation.rollDeg };
    const actual = orientation(this.rig);
    for (const key of keys) {
      const binding = key === "panDeg" ? this.rig.pan : key === "tiltDeg" ? this.rig.tilt : this.rig.roll;
      const delta = binding.baseQuaternion.clone().invert().multiply(binding.node.quaternion).normalize();
      const raw = THREE.MathUtils.radToDeg(2 * Math.atan2(new THREE.Vector3(delta.x, delta.y, delta.z).dot(binding.axisLocal), delta.w));
      const expected = base[key] + this.compensation[key];
      this.compensation[key] = raw + 360 * Math.round((expected - raw) / 360) - base[key];
    }
    const pan = base.panDeg + desired.panDeg;
    const tilt = base.tiltDeg + desired.tiltDeg - this.working.tiltDeg;
    const roll = base.rollDeg + desired.rollDeg - this.working.rollDeg;
    const limited = enabled && (Math.abs(desired.panDeg) > 24.999 || Math.abs(desired.rollDeg) > 24.999 || Math.abs(desired.tiltDeg) > 19.999 || pan <= -234.999 || pan >= 57.999 || tilt <= -119.999 || tilt >= 69.999 || Math.abs(roll) >= 44.999);
    return this.readout(actual, this.target, limited);
  }

  private readout(actual: any, target: any, limited: boolean): StabilizerReadout {
    const opticalLocal = new THREE.Vector3(1, 0, 0);
    const actualDirection = opticalLocal.clone().applyQuaternion(actual);
    const targetDirection = opticalLocal.applyQuaternion(target);
    return {
      aim: { ...this.aim }, bodyRoll: this.bodyRoll, bodyPitch: this.bodyPitch, compensation: { ...this.compensation },
      errorDeg: THREE.MathUtils.radToDeg(actual.angleTo(target)),
      directionErrorDeg: THREE.MathUtils.radToDeg(Math.acos(clamp(actualDirection.dot(targetDirection), -1, 1))),
      actual: actualDirection.toArray(), target: targetDirection.toArray(),
      limited, dragging: this.dragging
    };
  }
}
