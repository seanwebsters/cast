/**
 * Assumptions behind "time saved" and "cost savings" estimates. Shown to users
 * next to every estimate. Organisations should calibrate these against their
 * own production data (roadmap: per-org calibration in Organisation settings).
 */
export const CHARACTER_HOURS: Record<string, number> = {
  image: 0.75, // concept / key frame iteration
  text: 0.5, // drafting scripts, copy, documents
  'audio.tts': 0.6, // scratch voice / temp narration
  vision: 0.25, // manual consistency check
  video: 2,
  embedding: 0,
};
export const HOURLY_RATE_CENTS = 6500;
