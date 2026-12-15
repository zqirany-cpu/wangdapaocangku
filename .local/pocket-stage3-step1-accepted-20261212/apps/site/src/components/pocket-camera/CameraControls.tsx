import { mediaPath } from "../../lib/paths";

export interface CameraControlsProps {
  /** 预留后续阶段五维摇杆与红圈录制键交互钩子 */
  onJoystickClick?: () => void;
  onRecordClick?: () => void;
}

export default function CameraControls({
  onJoystickClick,
  onRecordClick
}: CameraControlsProps) {
  return (
    <div className="pc-controls" aria-hidden={!onJoystickClick && !onRecordClick}>
      <img
        className="pc-layer-img"
        src={mediaPath("pocket3-controls.png")}
        alt=""
        loading="eager"
        draggable={false}
      />
      <span
        className="pc-control-hotspot"
        data-control="joystick"
        onClick={onJoystickClick}
      />
      <span
        className="pc-control-hotspot"
        data-control="record"
        onClick={onRecordClick}
      />
    </div>
  );
}
