/**
 * The thresholds at which the measured checks raise a finding, in one place so the review page marks exactly the values
 * the findings come from. `minor` / `major` are the two severities; a value past `minor` is flagged.
 */
export const LIMITS = {
  /** L* range p5..p95: below it the values are compressed; a range under `flatRange` with `flatMid` of the pixels in the mid band is also flat */
  range: { minor: 45, major: 35, flatRange: 60, flatMid: 0.62 },
  /** smallest L* step between the mean of neighbouring value groups */
  step: { minor: 18, major: 12 },
  /** a value group smaller than this share is "missing" */
  group: 0.04,
  /** share of mid-value, low-chroma pixels */
  mud: { minor: 0.22, major: 0.35 },
  /** share of highly saturated pixels */
  hot: { minor: 0.3, major: 0.45 },
  /** L* contrast left after the squint blur */
  squint: { minor: 10, major: 7 },
  /** border-flood silhouette: share of the border matching one colour for the mask to be trusted */
  uniform: 0.7,
  /** outline complexity (a disc = 1) under which a silhouette with no negative space is a blob */
  blob: 2,
  /** lean of the main axis in degrees, full figure only; above `max` it is a deliberate pose, not a lean */
  tilt: { minor: 7, major: 12, max: 45 },
  /** centre of mass off the base, in figure widths, full figure only */
  balance: { minor: 0.22, major: 0.35 },
  /** an attractor out-pulls the focus when its attention is this many times the focus's */
  attractor: { minor: 1.15, major: 1.5 },
} as const
