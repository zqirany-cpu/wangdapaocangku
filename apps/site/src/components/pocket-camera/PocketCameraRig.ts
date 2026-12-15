// @ts-expect-error three has no declaration package in this project.
import * as THREE from "three";

export type VectorTuple = readonly [number, number, number];
export interface PocketPose { panDeg: number; rollDeg: number; tiltDeg: number; screenDeg: number }
export interface PocketTiltMetadata {
  version: 1;
  pivotNode: string;
  axisLocal: VectorTuple;
  shaftCenterWorld: VectorTuple;
  shaftDirectionWorld: VectorTuple;
  rotorRootName: string;
  fixedRootName: string;
  movingMeshNames?: string[];
  fixedMeshNames?: string[];
  clearance?: unknown;
  contactWitnesses?: unknown;
}
export interface PocketAxisBinding {
  node: any;
  baseQuaternion: any;
  axisLocal: any;
}
export interface PocketCameraRig {
  model: any;
  pan: PocketAxisBinding;
  roll: PocketAxisBinding;
  tilt: PocketAxisBinding;
  screen: PocketAxisBinding;
  movingRoot: any;
  fixedRoot: any;
  tiltMovingMeshes: any[];
  metadata: PocketTiltMetadata;
}

function requireVector(value: unknown, label: string): asserts value is VectorTuple {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite)) {
    throw new Error(label + " must contain three finite coordinates.");
  }
}
function requireMetadata(value: unknown): asserts value is PocketTiltMetadata {
  if (!value || typeof value !== "object") throw new Error("The calibrated model is missing pocketTiltBinding metadata.");
  const data = value as Partial<PocketTiltMetadata>;
  if (data.version !== 1) throw new Error("Unsupported pocketTiltBinding version.");
  for (const name of ["pivotNode", "rotorRootName", "fixedRootName"] as const) {
    if (typeof data[name] !== "string" || !data[name].trim()) throw new Error("Missing pocketTiltBinding." + name);
  }
  requireVector(data.axisLocal, "axisLocal");
  requireVector(data.shaftCenterWorld, "shaftCenterWorld");
  requireVector(data.shaftDirectionWorld, "shaftDirectionWorld");
  const length = new THREE.Vector3(...data.axisLocal).length();
  if (Math.abs(length - 1) > 1e-5) throw new Error("The calibrated Tilt axis must be a unit vector.");
}

export function findPocketNode(model: any, originalName: string): any {
  const matches: any[] = [];
  model.traverse((node: any) => {
    if (node.userData?.name === originalName || node.name === originalName) matches.push(node);
  });
  if (matches.length !== 1) throw new Error("Expected one mechanical node: " + originalName + "; found " + matches.length);
  return matches[0];
}
function bindAxis(node: any, axisLocal: VectorTuple): PocketAxisBinding {
  return { node, baseQuaternion: node.quaternion.clone(), axisLocal: new THREE.Vector3(...axisLocal).normalize() };
}

export function createPocketCameraRig(model: any, metadata: unknown): PocketCameraRig {
  requireMetadata(metadata);
  const movingRoot = findPocketNode(model, metadata.rotorRootName);
  const fixedRoot = findPocketNode(model, metadata.fixedRootName);
  const tiltMovingMeshes: any[] = [];
  movingRoot.traverse((node: any) => { if (node.isMesh) tiltMovingMeshes.push(node); });
  return {
    model, metadata, movingRoot, fixedRoot, tiltMovingMeshes,
    pan: bindAxis(findPocketNode(model, "PanPivot"), [0, 1, 0]),
    roll: bindAxis(findPocketNode(model, "RollPivot"), [0, 0, 1]),
    tilt: bindAxis(findPocketNode(model, metadata.pivotNode), metadata.axisLocal),
    // Positive screen degrees retain the existing clockwise UI convention.
    screen: bindAxis(findPocketNode(model, "ScreenPivot"), [0, 0, -1])
  };
}

const delta = new THREE.Quaternion();
/** Apply an offset to the verified imported rest quaternion. Never translate a joint. */
export function applyAngle(binding: PocketAxisBinding, degrees: number): void {
  if (!Number.isFinite(degrees)) throw new RangeError("Mechanical angles must be finite.");
  delta.setFromAxisAngle(binding.axisLocal, THREE.MathUtils.degToRad(degrees));
  binding.node.quaternion.copy(binding.baseQuaternion).multiply(delta);
}
export function applyPocketPose(rig: PocketCameraRig, pose: PocketPose): void {
  applyAngle(rig.pan, pose.panDeg);
  applyAngle(rig.roll, pose.rollDeg);
  applyAngle(rig.tilt, pose.tiltDeg);
  applyAngle(rig.screen, pose.screenDeg);
}

/** Right-handed signed angle after projecting both directions onto the joint plane. */
export function signedAngleDegrees(from: VectorTuple, to: VectorTuple, axis: VectorTuple): number {
  requireVector(from, "from"); requireVector(to, "to"); requireVector(axis, "axis");
  const a = new THREE.Vector3(...axis);
  if (a.lengthSq() < 1e-12) throw new RangeError("A rotation axis cannot be zero.");
  a.normalize();
  const f = new THREE.Vector3(...from).projectOnPlane(a);
  const t = new THREE.Vector3(...to).projectOnPlane(a);
  if (f.lengthSq() < 1e-12 || t.lengthSq() < 1e-12) throw new RangeError("Pose directions must not be parallel to their rotation axis.");
  f.normalize(); t.normalize();
  return THREE.MathUtils.radToDeg(Math.atan2(a.dot(f.clone().cross(t)), f.dot(t)));
}
function angle(from: any, to: any, axis: any): number {
  return signedAngleDegrees(from.toArray(), to.toArray(), axis.toArray());
}

/**
 * Canonical source axes: cap forward +Z, cap side +X, measured shaft +Y.
 * The shaft measurement is separate from axisLocal, whose sign controls positive Tilt.
 * Imported rotor zero faces into the mount. Working rotor reverses its optical direction; UI angles subtract this baseline.
 */
export function createCalibratedPoses(rig: PocketCameraRig, readyShaftDirection: VectorTuple = [-1, 0, 0]): {
  ShutdownPose: PocketPose; ReadyPose: PocketPose; SelfiePose: PocketPose;
} {
  requireVector(readyShaftDirection, "readyShaftDirection");
  rig.model.updateWorldMatrix(true, true);
  const modelMatrix = rig.model.matrixWorld;
  const world = (v: VectorTuple) => new THREE.Vector3(...v).transformDirection(modelMatrix);
  const forward = world([0, 0, 1]), side = world([1, 0, 0]);
  const measuredShaft = world(rig.metadata.shaftDirectionWorld);
  const panAxis = rig.pan.axisLocal.clone().transformDirection(rig.pan.node.matrixWorld);
  const rollAxis = rig.roll.axisLocal.clone().transformDirection(rig.roll.node.matrixWorld);
  const pose = (capTarget: any, shaftTarget: any, screenDeg: number): PocketPose => {
    const panDeg = angle(forward, capTarget, panAxis);
    const panRotation = new THREE.Quaternion().setFromAxisAngle(panAxis, THREE.MathUtils.degToRad(panDeg));
    const shaftAfterPan = measuredShaft.clone().applyQuaternion(panRotation);
    const rollAfterPan = rollAxis.clone().applyQuaternion(panRotation);
    return { panDeg: panDeg > 179 ? panDeg - 360 : panDeg, rollDeg: angle(shaftAfterPan, shaftTarget, rollAfterPan), tiltDeg: 0, screenDeg };
  };
  const importedOptical = new THREE.Vector3(1, 0, 0).transformDirection(rig.movingRoot.matrixWorld);
  const tiltAxisWorld = rig.tilt.axisLocal.clone().transformDirection(rig.tilt.node.matrixWorld);
  const opticalAngle = angle(importedOptical, world([0, 0, -1]), tiltAxisWorld);
  const workingTilt = opticalAngle < 0 ? opticalAngle + 360 : opticalAngle;
  return {
    ShutdownPose: pose(side, world(rig.metadata.shaftDirectionWorld), 0),
    ReadyPose: { ...pose(forward, world(readyShaftDirection), 90), tiltDeg: workingTilt },
    SelfiePose: { ...pose(forward.clone().negate(), world(readyShaftDirection).negate(), 90), tiltDeg: workingTilt }
  };
}


