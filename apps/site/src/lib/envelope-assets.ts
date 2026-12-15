import { sitePath } from './paths';
import { envelopeAssetSpecs, type EnvelopeAssetKey } from './envelope-art-specs';
export { envelopeAssetSpecs, envelopeRegistration, type EnvelopeAssetKey } from './envelope-art-specs';

/** The prototype deliberately contains no imitation heraldry or final embossed artwork. */
export const ENVELOPE_ART_MODE: 'prototype' | 'final' = 'prototype';

const directory = ENVELOPE_ART_MODE === 'prototype' ? 'notice-prototype' : 'notice-art';
const extension = ENVELOPE_ART_MODE === 'prototype' ? 'svg' : 'png';
export const envelopeAssets = Object.fromEntries(
  Object.entries(envelopeAssetSpecs).map(([key, spec]) => [key, sitePath(`${directory}/${spec.file}.${extension}`)])
) as Record<EnvelopeAssetKey, string>;

