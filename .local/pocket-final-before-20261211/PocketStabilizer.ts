// @ts-expect-error three has no declaration package in this project.
import * as THREE from "three";
import { applyPocketPose, type PocketCameraRig, type PocketPose } from "./PocketCameraRig.ts";

export interface Compensation { panDeg: number; tiltDeg: number; rollDeg: number }
export interface StabilizerReadout {
  bodyRoll: number; bodyPitch: number; compensation: Compensation; errorDeg: number; directionErrorDeg: number;
  actual: number[]; target: number[]; limited: boolean; dragging: boolean;
}
const zero = (): Compensation => ({ panDeg: 0, tiltDeg: 0, rollDeg: 0 });
const keys = ["panDeg", "rollDeg", "tiltDeg"] as const;
const clamp = THREE.MathUtils.clamp;

function orientation(rig: PocketCameraRig): any {
  rig.model.updateWorldMatrix(true, true);
  return rig.movingRoot.getWorldQuaternion(new THREE.Quaternion()).normalize();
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
    panDeg: [Math.max(-235, base.panDeg - 25), Math.min(58, base.panDeg + 25)],
    rollDeg: [Math.max(working.rollDeg - 45, base.rollDeg - 25), Math.min(working.rollDeg + 45, base.rollDeg + 25)],
    tiltDeg: [Math.max(working.tiltDeg - 120, base.tiltDeg - 20), Math.min(working.tiltDeg + 70, base.tiltDeg + 20)]
  };
  for (let iteration = 0; iteration < 6; iteration++) {
    applyPocketPose(rig, { ...base, panDeg: base.panDeg + result.panDeg, rollDeg: base.rollDeg + result.rollDeg, tiltDeg: base.tiltDeg + result.tiltDeg });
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
    this.body.quaternion.identity(); this.body.position.set(0, 0, 0); this.target = null;
  }

  step(seconds: number, base: PocketPose, active: boolean, enabled: boolean): StabilizerReadout {
    const baseKey = [base.panDeg, base.tiltDeg, base.rollDeg].join("/");
    if (this.baseKey && this.baseKey !== baseKey) this.reset();
    this.baseKey = baseKey;
    if (!active) {
      this.reset(); applyPocketPose(this.rig, base);
      const q = orientation(this.rig);
      return this.readout(q, q, false);
    }
    if (!this.target) {
      applyPocketPose(this.rig, base);
      this.target = orientation(this.rig);
    }
    const dt = clamp(seconds, 0, .05);
    this.time += dt;
    if (this.demo) {
      this.targetRoll = Math.sin(this.time * 1.8) * 12;
      this.targetPitch = Math.sin(this.time * 1.1) * 4;
    }
    const count = Math.max(1, Math.ceil(dt / .008)), h = dt / count;
    for (let i = 0; i < count; i++) {
      this.rollVelocity += (80 * (this.targetRoll - this.bodyRoll) - 18 * this.rollVelocity) * h;
      this.pitchVelocity += (80 * (this.targetPitch - this.bodyPitch) - 18 * this.pitchVelocity) * h;
      this.bodyRoll = clamp(this.bodyRoll + this.rollVelocity * h, -15, 15);
      this.bodyPitch = clamp(this.bodyPitch + this.pitchVelocity * h, -8, 8);
    }
    this.body.quaternion.setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(this.bodyPitch), 0, THREE.MathUtils.degToRad(-this.bodyRoll), "YXZ"));
    this.body.position.copy(this.anchor).sub(this.anchor.clone().applyQuaternion(this.body.quaternion));
    this.body.position.x += this.bodyRoll / 15 * .025;
    this.body.updateWorldMatrix(true, true);
    const desired = enabled ? solveStabilization(this.rig, base, this.working, this.target, this.compensation) : zero();
    const alpha = enabled ? 1 - Math.exp(-dt / .025) : 1 - Math.exp(-dt / .04);
    for (const key of keys) this.compensation[key] += (desired[key] - this.compensation[key]) * alpha;
    applyPocketPose(this.rig, {
      ...base, panDeg: base.panDeg + this.compensation.panDeg,
      rollDeg: base.rollDeg + this.compensation.rollDeg, tiltDeg: base.tiltDeg + this.compensation.tiltDeg
    });
    const actual = orientation(this.rig);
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
      bodyRoll: this.bodyRoll, bodyPitch: this.bodyPitch, compensation: { ...this.compensation },
      errorDeg: THREE.MathUtils.radToDeg(actual.angleTo(target)),
      directionErrorDeg: THREE.MathUtils.radToDeg(Math.acos(clamp(actualDirection.dot(targetDirection), -1, 1))),
      actual: actualDirection.toArray(), target: targetDirection.toArray(),
      limited, dragging: this.dragging
    };
  }
}
