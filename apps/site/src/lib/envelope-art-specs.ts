import { ENVELOPE_GEOMETRY } from './envelope-flow.ts';

export const envelopeAssetSpecs = {
  back: { file: 'envelope-back', width: 1600, height: 1600, transparent: true, registration: 'E' },
  lining: { file: 'envelope-lining', width: 1600, height: 1600, transparent: true, registration: 'E' },
  pocket: { file: 'envelope-pocket', width: 1600, height: 1600, transparent: true, registration: 'E' },
  flapFront: { file: 'envelope-flap-front', width: 1600, height: 1600, transparent: true, registration: 'E' },
  flapBack: { file: 'envelope-flap-back', width: 1600, height: 1600, transparent: true, registration: 'E' },
  seal: { file: 'wax-seal-blank', width: 600, height: 550, transparent: true, registration: 'seal' },
  crest: { file: 'original-gold-crest', width: 600, height: 400, transparent: true, registration: 'crest' },
  paperTile: { file: 'ivory-paper-tile', width: 512, height: 512, transparent: false, registration: 'tile' },
  listFrame: { file: 'notice-list-frame', width: 1200, height: 1800, transparent: true, registration: 'P' },
  readingFrame: { file: 'notice-reading-frame', width: 1800, height: 1200, transparent: true, registration: 'R' },
  botanicalCorner: { file: 'botanical-corner', width: 240, height: 240, transparent: true, registration: 'corner' },
  bottomOrnament: { file: 'bottom-gold-ornament', width: 300, height: 100, transparent: true, registration: 'bottom' }
} as const;

export type EnvelopeAssetKey = keyof typeof envelopeAssetSpecs;
/** All percentages are measured against the full canvas, never against opaque-pixel bounds. */
export const envelopeRegistration = {
  envelope: ENVELOPE_GEOMETRY,
  frameSlice: 80,
  list: { width: 1200, height: 1800, frameInset: 36, cornerSize: 180, cornerInset: 54,
    crest: { centerX: 600, centerY: 150, width: 120, height: 80 },
    notice: { y: 210, fontSize: 36 },
    textSafe: { x: 144, y: 300, width: 912, height: 1230 } },
  reading: { width: 1800, height: 1200, frameInset: 36, cornerSize: 108, cornerInset: 54,
    crest: { centerX: 900, centerY: 96, width: 108, height: 72 },
    notice: { y: 138, fontSize: 28 },
    textSafe: { x: 162, y: 190, width: 1476, height: 830 } }
} as const;
