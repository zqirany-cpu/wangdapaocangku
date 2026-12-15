import { applyAngle, type PocketCameraRig, type PocketPose } from "./PocketCameraRig.ts";
export type GimbalPose = Omit<PocketPose, "screenDeg">;
/** Facing and stabilization own only these three joints. The screen has a separate writer. */
export function applyPocketGimbal(rig: PocketCameraRig, pose: GimbalPose): void {
  applyAngle(rig.pan, pose.panDeg); applyAngle(rig.roll, pose.rollDeg); applyAngle(rig.tilt, pose.tiltDeg);
}
