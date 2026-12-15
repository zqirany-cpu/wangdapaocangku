import type { RefObject } from "react";
import { mediaPath } from "../../lib/paths";

export interface CameraGimbalProps {
  /** 云台状态：idle 待机 / active 开机自检或就绪 */
  state?: "idle" | "active";
  /** 供交互控制器驱动云台镜头微幅自检动作 */
  lensRef?: RefObject<HTMLDivElement | null>;
}

export default function CameraGimbal({ state = "idle", lensRef }: CameraGimbalProps) {
  return (
    <div className="pc-gimbal" data-gimbal-state={state} aria-hidden="true">
      {/* 云台支架层 */}
      <div className="pc-gimbal-arm">
        <img
          className="pc-layer-img"
          src={mediaPath("pocket3-gimbal-arm.png")}
          alt=""
          loading="eager"
          draggable={false}
        />
      </div>
      {/* 云台镜头模组独立层 */}
      <div ref={lensRef} className="pc-gimbal-lens">
        <img
          className="pc-layer-img"
          src={mediaPath("pocket3-gimbal-lens.png")}
          alt=""
          loading="eager"
          draggable={false}
        />
      </div>
    </div>
  );
}
