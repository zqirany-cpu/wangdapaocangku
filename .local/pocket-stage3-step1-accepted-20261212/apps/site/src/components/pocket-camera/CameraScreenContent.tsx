import { BatteryFull, Image as ImageIcon } from "lucide-react";

export interface CameraScreenContentProps {
  phase: "off" | "booting" | "ready";
}

/**
 * 第三阶段接相册的直接入口：
 * 当前仅展示开机过渡与简洁横屏待机取景 UI，不接入真实摄像头或相册浏览。
 */
export default function CameraScreenContent({ phase }: CameraScreenContentProps) {
  if (phase === "off") return null;

  return (
    <div className="pc-osd-landscape" data-phase={phase}>
      {phase === "booting" ? (
        <div className="pc-osd-boot">
          <span className="pc-osd-boot-logo" lang="en">
            OSMO
          </span>
          <span className="pc-osd-boot-sub" lang="en">
            POCKET 3
          </span>
        </div>
      ) : (
        <div className="pc-osd-standby">
          {/* 顶部状态栏 */}
          <div className="pc-osd-top">
            <span className="pc-osd-pill" lang="en">
              4K 60
            </span>
            <span className="pc-osd-status-dot" />
            <span className="pc-osd-battery" aria-label="电量充足">
              <BatteryFull size={12} strokeWidth={1.8} />
            </span>
          </div>

          {/* 中央极简取景构图框占位 */}
          <div className="pc-osd-viewfinder" aria-hidden="true">
            <span className="pc-vf-corner pc-vf-tl" />
            <span className="pc-vf-corner pc-vf-tr" />
            <span className="pc-vf-corner pc-vf-bl" />
            <span className="pc-vf-corner pc-vf-br" />
            <span className="pc-vf-center-cross" />
          </div>

          {/* 底部待机信息与预留相册图标（本阶段仅展示，不可点击进入） */}
          <div className="pc-osd-bottom">
            <span className="pc-osd-gallery-icon" aria-hidden="true">
              <ImageIcon size={11} strokeWidth={1.7} />
            </span>
            <span className="pc-osd-mode" lang="en">
              STBY
            </span>
            <span className="pc-osd-af" lang="en">
              AF
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
