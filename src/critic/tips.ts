/**
 * Copy for the measurement rows in review.html: what the number means and why it matters (one or two short
 * sentences), the target to aim for, and how to fix it in CLIP STUDIO PAINT. The fix is shown only when the value is
 * flagged. Targets are read from limits.ts so the copy cannot drift from the checks.
 */
import { LIMITS as L } from "./limits.ts"

export type Tip = { about: string; target?: string; fix?: string }
const pc = (v: number): string => `${Math.round(v * 100)}%`

export const ROUGH_NOTE = "The figure could not be cut out cleanly, so this number is a guess."
export const roughSilhouette = (border: number): string => `Only ${pc(border)} of the border is one colour; it needs over ${pc(L.uniform)}. Hide the background layer and save, or pass --mask.`

export const TIPS = {
  groups: { about: "How much of the picture is dark, mid and light. Clear pictures have all three, with one leading.", target: `Each group over ${pc(L.group)}.`, fix: "Add the missing value near the face: a Multiply dark or an Add (Glow) light." },
  range: { about: "The gap between your darkest and lightest areas. A small gap looks flat as a thumbnail.", target: `${L.range.minor} or more out of 100 (${L.range.flatRange} or more if most of the picture is mid-tone).`, fix: "Clip a Tone Curve layer over the figure: darken the shadows, lift the highlights." },
  step: { about: "How far apart the dark, mid and light groups are. Close groups merge when you squint.", target: `${L.step.minor} or more.`, fix: "Move whole flat layers lighter or darker with Hue/Saturation/Luminosity or a Tone Curve." },
  mud: { about: "Greyish mid-tones with almost no colour. Grey shading makes anime colours look dull.", target: `Under ${pc(L.mud.minor)}. Steel or white cloth count too.`, fix: "Shade on a Multiply layer with a hue-shifted colour instead of grey." },
  squint: { about: "Contrast left when the picture is shrunk to a thumbnail. Low means the figure melts into the background in a feed.", target: `${L.squint.minor} or more.`, fix: "Group values into bigger masses and darken the background; check in the Navigator." },
  mid: { about: "How much of the picture sits in the middle greys.", target: `Only a problem above ${pc(L.range.flatMid)} together with a narrow value range.`, fix: "Push some areas to true darks or lights with a clipped Tone Curve." },
  median: { about: "The overall lightness, 0 black to 100 white. Low reads moody, high reads airy. Information only." },
  palette: { about: "Your main colours by area. Hover a colour to see where it sits on the picture. Small accents may not appear." },
  hot: { about: "How much of the picture is at full saturation. When everything is loud, the face stops standing out.", target: `Under ${pc(L.hot.minor)}.`, fix: "Clip a Hue/Saturation/Luminosity layer to the costume and lower saturation by 15 to 30." },
  meanSat: { about: "Average colour strength, 0 grey to 1 vivid. Describes your style. Information only." },
  silhouette: { about: "How the figure was cut out from the background. The shape numbers below depend on it." },
  coverage: { about: "How much of the canvas the figure fills. Information only." },
  axis: { about: "How much the figure leans from vertical. An unintended lean makes a standing pose look like it is falling.", target: `Under ${L.tilt.minor}°. Only checked when the figure is in frame from head to feet.`, fix: "Check with Flip Horizontal, then Rotate the figure folder or use Mesh Transformation." },
  negative: { about: "Gaps inside the shape, like between arm and body. They make the pose readable as a silhouette.", target: "At least one, or a lively outline. Only checked when the whole figure is in frame.", fix: "Pull an arm or a lock of hair away from the body." },
  balance: { about: "How far the body's weight sits from the feet. Too far looks like falling.", target: `Under ${pc(L.balance.minor)} of the figure's width.`, fix: "Move the feet under the neck, or tilt the torso back with Free Transform." },
  focal: { about: "Where the review thinks the eye should land, usually the face. Every focus check uses it.", target: "If it is wrong, re-run with --focus x,y,w,h." },
  pull: { about: "How strongly the face draws the eye compared with the strongest spot elsewhere.", target: `${(1 / L.attractor.minor).toFixed(2)}× or more: the face should win.`, fix: "Lower contrast or saturation at the competing spot, and sharpen contrast on the face." },
  peaks: { about: "How many of the strongest eye-catching spots are on the face. Information only." },
  tilt: { about: "Angle of the shoulders and of the hips. Opposite tilts make a standing pose feel natural. Information only." },
  counter: { about: "Whether shoulders and hips tilt against each other (relaxed) or together (stiff). Information only." },
  height: { about: "Figure height in heads: chibi 2–3, anime 6–7.5, fashion 8–9. Information only." },
  limb: { about: "Left against right limb length. A big gap is foreshortening or a slip worth checking. Information only." },
} satisfies Record<string, Tip>
