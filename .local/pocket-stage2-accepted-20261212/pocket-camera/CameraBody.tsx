import { mediaPath } from "../../lib/paths";

export default function CameraBody() {
  return (
    <div className="pc-body" aria-hidden="true">
      <img
        className="pc-layer-img"
        src={mediaPath("pocket3-body.png")}
        alt=""
        loading="eager"
        draggable={false}
      />
    </div>
  );
}
