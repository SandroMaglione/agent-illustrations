/**
 * `review.html`: one self-contained file (every image embedded as a data URI, inline CSS and a little inline script, no
 * network). The picture fills a quiet stage; a slim side panel lists the suggestions. Selecting one zooms the stage to
 * its area and dims the rest; a split slider compares the original with any diagnostic view; the measurements sit
 * below the suggestions as small charts rather than tables.
 */
import type { Crop, FocalMetrics } from "./checks/focal.ts"
import type { PoseMetrics } from "./checks/pose.ts"
import type { SatMetrics } from "./checks/saturation.ts"
import type { SilMetrics } from "./checks/silhouette.ts"
import type { SquintMetrics } from "./checks/squint.ts"
import type { ValueMetrics } from "./checks/values.ts"
import { encodeJpeg, toPng, type Box, type Img } from "./image.ts"
import type { Finding, Profile, Stage } from "./stages.ts"
import type { CritiqueResult } from "./vlm.ts"
import { LIMITS as L } from "./limits.ts"
import { ROUGH_NOTE, roughSilhouette, TIPS, type Tip } from "./tips.ts"

export type Guides = { flow: Array<{ x: number; y: number }>; focus: Box | null; axis: { x: number; y: number; tilt: number; length: number } | null }
export type ReportInput = {
  title: string; path: string; stage: Stage; profile: Profile; canvas: { w: number; h: number }; notes: Array<string>
  original: Img; /** the picture at a higher resolution than the analysis, for zooming in the viewer */ full?: Img; views: Record<string, Img>; crops: Array<Crop>; findings: Array<Finding>; guides: Guides
  val: ValueMetrics; sat: SatMetrics; sil: SilMetrics; sq: SquintMetrics; foc: FocalMetrics; pose: PoseMetrics | null; poseSkipped?: string
  ai: CritiqueResult | null
}

const esc = (s: unknown): string => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
const jpg = (img: Img): string => `data:image/jpeg;base64,${encodeJpeg(img, 85).toString("base64")}`
const png = (img: Img): string => `data:image/png;base64,${toPng(img).toString("base64")}`
const pc = (v: number): string => `${Math.round(v * 100)}%`
const n1 = (v: number | null | undefined, d = 1): string => (v == null || !Number.isFinite(v) ? "–" : v.toFixed(d))
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/** The views in viewer order, with what to look for in each. */
export const VIEWS: Array<[string, string, string]> = [
  ["original", "Original", "The picture as exported."],
  ["grey", "Greyscale", "Perceived lightness (CIE L*). Do the big shapes still separate?"],
  ["notan", "3-Value", "Dark, mid and light groups. A strong design reads as a few large, simple shapes, one group dominant."],
  ["saturation", "Saturation", "Saturation × value. Hot areas pull the eye: they belong at or next to the focus."],
  ["palette", "Palette", "Every pixel snapped to its nearest dominant colour. Hover a colour in the panel to see where it sits."],
  ["silhouette", "Silhouette", "Pose and outfit as one shape. Can you tell what the figure is doing?"],
  ["flip", "Flip", "Mirrored: leaning figures, lopsided faces and drifting eyes jump out. Pins are mirrored too."],
  ["squint", "Squint", "Detail blurred away: what reads first from across the room."],
  ["mud", "Mud", "Magenta: mid values with almost no chroma, where colour has gone grey."],
  ["saliency", "Attention", "Value contrast, colour contrast and edge density: a rough map of where the eye goes."],
  ["pose", "Pose", "Keypoints from the pose estimator; blue is the figure's left, red its right."],
]

/** A thin area chart of the L* histogram with the two 3-value thresholds. */
const histogram = (v: ValueMetrics): string => {
  const W = 300, H = 44, max = Math.max(...v.histogram, 1e-9), step = W / (v.histogram.length - 1)
  const pts = v.histogram.map((h, i) => `${(i * step).toFixed(1)},${(H - (h / max) * (H - 2)).toFixed(1)}`).join(" ")
  const th = v.thresholds.map((t) => `<line x1="${t * (W / 100)}" x2="${t * (W / 100)}" y1="0" y2="${H}"/>`).join("")
  return `<svg class="hist" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Lightness histogram, L* 0 to 100, with the 3-value thresholds"><polygon points="0,${H} ${pts} ${W},${H}"/><polyline points="${pts}"/>${th}</svg><div class="axis"><span>0 black</span><span>lightness</span><span>100 white</span></div>`
}

/** A measured value: what it is and why it matters in a tooltip, and the same flag the check uses when it is past a limit. */
/**
 * A measured value as one row: name, value and a plain verdict. Clicking the row opens a short explanation inline
 * (never on top of other values); the fix is shown only when the value is flagged.
 */
type Status = "good" | "minor" | "major" | "rough" | "skip" | "info"
const VERDICT: Record<Status, string> = { good: "Good", minor: "Check", major: "Problem", rough: "Unreliable", skip: "Not checked", info: "" }
const judge = (bad: boolean, worse: boolean): Status => (bad ? (worse ? "major" : "minor") : "good")
type Row = { label: string; value: string; tip: Tip; status: Status; note?: string; viz?: string }
const rowHtml = (r: Row, id: string): string => {
  const flagged = r.status === "minor" || r.status === "major"
  const body = `<p>${esc(r.tip.about)}</p>${r.note ? `<p>${esc(r.note)}</p>` : ""}${r.tip.target ? `<p class="tgt"><b>Target</b> ${esc(r.tip.target)}</p>` : ""}${flagged && r.tip.fix ? `<p class="fx"><b>Fix</b> ${esc(r.tip.fix)}</p>` : ""}`
  return `<li class="row ${r.status}"><button type="button" class="rh" aria-expanded="false" aria-controls="${id}"><i class="dot" title="${VERDICT[r.status] || "Information"}" role="img" aria-label="${VERDICT[r.status] || "Information"}"></i><span class="rl">${esc(r.label)}</span><span class="rv">${r.value}</span><i class="chev" aria-hidden="true"></i></button>${r.viz ? `<div class="viz">${r.viz}</div>` : ""}<div class="rb" id="${id}" hidden>${body}</div></li>`
}

const item = (f: Finding): string => {
  const where = f.region || f.point ? "" : " · whole picture"
  const meta = f.source === "ai" ? `${esc(f.category ?? "Critique")}${where}` : `<i class="sev"></i>${esc(cap(f.check))} · ${esc(f.severity)}${where}`
  const head = f.source === "ai" ? "" : `<h3>${esc(f.title)}</h3>`
  return `<li class="f ${f.source === "ai" ? "ai" : "m"} ${f.severity}" id="c-${esc(f.label)}" data-k="${esc(f.label)}" tabindex="0"><span class="badge">${esc(f.label)}</span><div class="body"><p class="meta">${meta}</p>${head}<p class="diag">${esc(f.detail)}</p><div class="more">${f.fix ? `<p class="fix"><b>Fix</b> ${esc(f.fix)}</p>` : ""}${f.evidence ? `<p class="ev">${esc(f.evidence)}</p>` : ""}</div></div></li>`
}


export const report = (r: ReportInput): string => {
  const { w: W, h: H } = r.canvas
  const views = VIEWS.filter(([k]) => k === "original" || r.views[k])
  const data = {
    W, H,
    views: views.map(([k, label, desc]) => ({ k, label, desc, src: k === "original" ? null : k === "silhouette" || k === "notan" || k === "palette" ? png(r.views[k]!) : jpg(r.views[k]!) })),
    pins: r.findings.filter((f) => f.label && (f.region || f.point)).map((f) => ({ k: f.label, ai: f.source === "ai", sev: f.severity, ...(f.region ? { x: f.region.x, y: f.region.y, w: f.region.w, h: f.region.h } : { px: f.point!.x, py: f.point!.y }) })),
    order: r.findings.filter((f) => f.label).map((f) => f.label),
    crops: r.crops.map((c) => ({ name: c.name, ...c.box })),
    guides: r.guides,
    // broad colour areas for the swatch highlight (views/palette-areas.png); the Palette view itself stays exact
    areas: r.views["palette-areas"] ? png(r.views["palette-areas"]) : null,
  }
  const ai = r.ai, aiItems = r.findings.filter((f) => f.source === "ai"), mItems = r.findings.filter((f) => f.source !== "ai")
  const summary = !ai ? `<p class="quiet">AI critique off (<code>--no-ai</code>). The measured checks run locally.</p>`
    : !ai.ok ? `<p class="warn">AI critique unavailable: ${esc(ai.reason)}. The measured checks are unaffected.</p>`
    : `<p class="lead">${esc(ai.critique.summary)}</p><p class="quiet">${esc(ai.provider)}${ai.warnings.length ? ` · ${esc(ai.warnings.join("; "))}` : ""}</p>`

  const v = r.val, groups = v.groups.map((g, i) => `<span style="flex:${g.toFixed(4)};background:hsl(0 0% ${Math.round(v.means[i] ?? 50)}%);color:${(v.means[i] ?? 50) > 55 ? "#111" : "#eee"}">${g >= 0.08 ? pc(g) : ""}</span>`).join("")
  const palette = r.sat.palette.map((s) => `<button type="button" class="sw" style="flex:${s.share.toFixed(4)};background:${s.hex}" data-hex="${s.hex}" data-share="${pc(s.share)}" aria-label="Show where ${s.hex} sits, ${pc(s.share)} of the picture"></button>`).join("")
  const missing = v.groups.findIndex((g) => g < L.group)
  // verdicts use the same conditions the checks raise their findings on (src/critic/checks/*.ts, limits.ts)
  const compressed = v.range < L.range.minor || (v.midShare > L.range.flatMid && v.range < L.range.flatRange)
  const sil = r.sil, rough = !sil.reliable, full = !sil.cropped.top && !sil.cropped.bottom, whole = full && !sil.cropped.left && !sil.cropped.right
  const tilt = Math.abs(sil.axisTilt), rival = r.foc.focus && r.foc.peaks[0] && !r.foc.peaks[0].inFocus
  const shape = (ok: boolean, s: Status): Status => (rough ? "rough" : ok ? s : "skip")
  const side = (x: number): string => (x > 0 ? " right" : x < 0 ? " left" : "")
  const roughNote = rough ? ROUGH_NOTE : undefined
  const sections: Array<[string, Array<Row>]> = [
    ["Value", [
      { label: "Dark · mid · light", value: v.groups.map((g) => Math.round(g * 100)).join(" · ") + "%", tip: TIPS.groups, status: judge(missing >= 0, false), note: missing >= 0 ? `There is almost no ${["dark", "mid", "light"][missing]} group.` : undefined, viz: `<div class="strip">${groups}</div>${histogram(v)}` },
      { label: "Value range", value: `${n1(v.range, 0)} / 100`, tip: TIPS.range, status: judge(compressed, v.range < L.range.major) },
      { label: "Group spacing", value: n1(v.minStep, 0), tip: TIPS.step, status: Number.isFinite(v.minStep) ? judge(v.minStep < L.step.minor, v.minStep < L.step.major) : "skip" },
      { label: "Thumbnail contrast", value: n1(r.sq.contrast, 0), tip: TIPS.squint, status: judge(r.sq.contrast < L.squint.minor, r.sq.contrast < L.squint.major) },
      { label: "Grey mid-tones", value: pc(v.mudShare), tip: TIPS.mud, status: judge(v.mudShare > L.mud.minor, v.mudShare > L.mud.major) },
      { label: "Mid-tone share", value: pc(v.midShare), tip: TIPS.mid, status: judge(v.midShare > L.range.flatMid && v.range < L.range.flatRange, false) },
      { label: "Overall lightness", value: `${n1(v.p50, 0)} / 100`, tip: TIPS.median, status: "info" },
    ]],
    ["Colour", [
      { label: "Main colours", value: `${r.sat.palette.length}`, tip: TIPS.palette, status: "info", viz: `<div class="strip pal">${palette}</div>` },
      { label: "Fully saturated", value: pc(r.sat.hotShare), tip: TIPS.hot, status: judge(r.sat.hotShare > L.hot.minor, r.sat.hotShare > L.hot.major) },
      { label: "Colour strength", value: n1(r.sat.meanSat, 2), tip: TIPS.meanSat, status: "info" },
    ]],
    ["Focus", [
      { label: "Face pull", value: r.foc.focus ? `${n1(r.foc.focusShare, 2)}×` : "–", tip: TIPS.pull, status: r.foc.focus ? judge(!!rival && r.foc.focusShare < 1 / L.attractor.minor, r.foc.focusShare < 1 / L.attractor.major) : "skip" },
      { label: "Focal area", value: r.foc.face ? (r.foc.face.method === "focus-flag" ? "set by you" : `${esc(r.foc.face.method)} guess`) : "not found", tip: TIPS.focal, status: !r.foc.face ? "skip" : r.foc.face.method !== "focus-flag" && r.foc.face.confidence < 0.3 ? "rough" : "info", note: r.foc.face && r.foc.face.method !== "focus-flag" ? `Found automatically, ${pc(r.foc.face.confidence)} sure. Check the focus box with Guides.` : undefined },
      { label: "Eye spots on the face", value: `${r.foc.peaks.filter((p) => p.inFocus).length} of ${r.foc.peaks.length}`, tip: TIPS.peaks, status: "info" },
    ]],
    ["Shape", [
      { label: "Cut-out", value: esc(sil.source.replace("-", " ")), tip: TIPS.silhouette, status: rough ? "rough" : "info", note: rough ? roughSilhouette(sil.borderUniformity) : undefined },
      { label: "Lean", value: `${n1(tilt, 0)}°${side(sil.axisTilt)}`, tip: TIPS.axis, status: shape(full, judge(tilt > L.tilt.minor && tilt < L.tilt.max, tilt > L.tilt.major)), note: roughNote },
      { label: "Gaps in the shape", value: String(sil.negativeSpaces), tip: TIPS.negative, status: shape(whole, judge(sil.complexity < L.blob && sil.negativeSpaces === 0, false)), note: roughNote },
      ...(full ? [{ label: "Balance", value: `${pc(Math.abs(sil.balance))}${side(sil.balance)}`, tip: TIPS.balance, status: shape(true, judge(Math.abs(sil.balance) > L.balance.minor, Math.abs(sil.balance) > L.balance.major)), note: roughNote }] : []),
      { label: "Canvas filled", value: pc(sil.coverage), tip: TIPS.coverage, status: rough ? "rough" : "info", note: roughNote },
    ]],
    ...(r.pose ? [["Pose", [
      { label: "Shoulder / hip tilt", value: `${n1(r.pose.shoulderTilt, 0)}° / ${n1(r.pose.hipTilt, 0)}°`, tip: TIPS.tilt, status: "info" },
      { label: "Shoulders vs hips", value: esc(r.pose.counter ?? "–"), tip: TIPS.counter, status: "info" },
      { label: "Height", value: `${n1(r.pose.headsTall)} heads`, tip: TIPS.height, status: "info" },
      ...r.pose.limbs.map((l) => ({ label: cap(l.name), value: `×${l.ratio.toFixed(2)}`, tip: TIPS.limb, status: "info" as Status })),
    ]] as [string, Array<Row>]] : []),
  ]
  let rid = 0
  const rowsHtml = sections.map(([h, rows]) => `<h2>${h}</h2><ul class="rows">${rows.map((x) => rowHtml(x, `m${rid++}`)).join("")}</ul>`).join("\n  ")
  const all = sections.flatMap(([, rows]) => rows.map((x) => x.status))
  const count = (s: Status): number => all.filter((x) => x === s).length
  const tally = [[count("good"), "good", "good"], [count("minor"), "to check", "minor"], [count("major"), count("major") === 1 ? "problem" : "problems", "major"], [count("rough"), "unreliable", "rough"], [count("skip"), "not checked", "skip"]].filter(([n]) => n).map(([n, t, c]) => `<span class="${c}"><b>${n}</b> ${t}</span>`).join("")
  const crops = r.crops.map((c, i) => `<button type="button" class="crop" data-i="${i}" title="${esc(c.name)}: ${esc(c.why)}"><img src="${jpg(c.img)}" alt="${esc(c.name)}"><span>${esc(c.name)}</span></button>`).join("")
  const tabs = views.map(([k, label], i) => `<button type="button" role="tab" data-v="${k}" aria-selected="${i === 0}" title="${esc(VIEWS.find((x) => x[0] === k)![2])}${i < 9 ? ` (${i + 1})` : ""}">${esc(label)}</button>`).join("")
  const T = `:root{--bg:#fbfbfa;--stage:#ecebe8;--ink:#1a1a1c;--muted:#6f6f76;--faint:#9a9aa2;--line:#e6e5e1;--hover:#f2f1ee;--chip:#e9e8e4;--pop:#fff;--edge:rgba(0,0,0,.12);--ai:#ff1e5f;--m:#ff9600;--major:#e5484d;--good:#2f9e5b;--minor:#d98e00;--note:#8b8d98;--glass:rgba(251,251,250,.82)}`
  const D = `{--bg:#18181b;--stage:#111113;--ink:#ededef;--muted:#a6a6ae;--faint:#7c7c85;--line:#2c2c31;--hover:#212125;--chip:#2c2c31;--pop:#232327;--edge:rgba(255,255,255,.2);--minor:#f5b030;--major:#ff6369;--good:#4cc38a;--glass:rgba(32,32,36,.8)}`

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Review: ${esc(r.title)}</title>
<style>
${T}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"])${D}}
:root[data-theme="dark"]${D}
*{box-sizing:border-box}html,body{height:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;display:grid;grid-template-columns:minmax(0,1fr) 400px;overflow:hidden}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
code{font:12px ui-monospace,SFMono-Regular,Menlo,monospace}
/* stage */
.stage{position:relative;background:var(--stage);display:grid;place-items:center;padding:32px 32px 88px;min-width:0;min-height:0;user-select:none;container-type:size}
.frame{position:relative;overflow:hidden;border-radius:6px;box-shadow:0 1px 2px rgba(0,0,0,.08),0 12px 40px rgba(0,0,0,.12);line-height:0;touch-action:none}
.frame.zoomed{cursor:grab}.frame.panning{cursor:grabbing}.frame.cmp-on{cursor:ew-resize}
.art{position:relative;transform-origin:0 0;border-radius:6px;overflow:hidden}.art.anim{transition:transform .45s cubic-bezier(.2,.7,.2,1)}
.frame{transition:box-shadow .2s}.frame.small{box-shadow:none}.frame.small .art{box-shadow:0 1px 2px rgba(0,0,0,.08),0 12px 40px rgba(0,0,0,.18)}
/* the picture fills whichever side of the stage is tighter: --ar is the canvas width / height */
.art>img{display:block;width:min(100cqw,100cqh * var(--ar));height:auto}
.zoombar{position:absolute;top:16px;right:16px;display:flex;align-items:center;gap:2px;padding:3px;border-radius:999px;background:var(--glass);border:1px solid var(--line);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);font-size:12px;color:var(--muted)}
.zoombar button{min-width:28px;height:26px;padding:0 8px;border-radius:999px;font-variant-numeric:tabular-nums}.zoombar button:hover{color:var(--ink);background:var(--chip)}.zoombar #zpct{min-width:52px}
.cmp{position:absolute;inset:0}.cmp img{width:100%;height:100%;display:block}
.marks{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.divider{position:absolute;top:0;bottom:0;width:0;border-left:1.5px solid #fff;box-shadow:0 0 0 .5px rgba(0,0,0,.3);pointer-events:none}
.divider::after{content:"";position:absolute;top:50%;left:-14px;width:26px;height:26px;margin-top:-13px;border-radius:50%;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.35)}
.tag{position:absolute;top:10px;font:600 11px/1 system-ui;letter-spacing:.04em;text-transform:uppercase;color:#fff;background:rgba(0,0,0,.45);padding:5px 8px;border-radius:4px;pointer-events:none}
.tag.l{left:10px}.tag.r{right:10px}
.dock{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:10px;max-width:calc(100% - 32px)}
.bar{display:flex;align-items:center;gap:2px;padding:4px;border-radius:999px;background:var(--glass);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid var(--line);box-shadow:0 4px 20px rgba(0,0,0,.08);overflow-x:auto;max-width:100%;scrollbar-width:none}
.bar button{font-size:12.5px;padding:6px 12px;border-radius:999px;color:var(--muted);white-space:nowrap;transition:background .15s,color .15s}
.bar button:hover{color:var(--ink)}.bar button[aria-selected="true"],.bar button[aria-pressed="true"]{background:var(--chip);color:var(--ink)}
.bar .sep{width:1px;height:18px;background:var(--line);margin:0 4px;flex:none}
svg .pin{cursor:pointer}svg .pin circle{stroke:#fff;vector-effect:non-scaling-stroke;stroke-width:1.5;transition:opacity .2s}
svg .pin text{fill:#fff;font-weight:650;text-anchor:middle;dominant-baseline:central;font-family:system-ui,sans-serif;pointer-events:none}
svg .pin.dim{opacity:.3}
svg .box{fill:none;vector-effect:non-scaling-stroke;stroke-width:1.5}svg .box.hover{stroke-dasharray:5 4}
svg .veil{fill:#000;fill-opacity:.38;pointer-events:none}
svg .gh{fill:none;stroke:#000;stroke-opacity:.6;stroke-width:6;vector-effect:non-scaling-stroke;stroke-linecap:round;stroke-linejoin:round}
svg .gl{fill:none;stroke-width:2.75;vector-effect:non-scaling-stroke;stroke-linecap:round;stroke-linejoin:round}
svg .ga{stroke:#000;stroke-opacity:.6;stroke-linejoin:round;paint-order:stroke}
svg .gd{stroke:#fff;stroke-width:2;vector-effect:non-scaling-stroke}
svg .gn{fill:#1a1206;font-weight:800;text-anchor:middle;dominant-baseline:central;font-family:system-ui,sans-serif;pointer-events:none}
svg .gt{font-weight:700;font-family:system-ui,sans-serif;paint-order:stroke;stroke:#000;stroke-opacity:.7;stroke-linejoin:round}
.stage:has(#legend:not([hidden])) .chip{top:60px}
.legend{position:absolute;top:16px;left:16px;margin:0;display:flex;gap:16px;align-items:center;padding:7px 14px;border-radius:999px;background:var(--glass);border:1px solid var(--line);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);font-size:12px;color:var(--ink);white-space:nowrap}
.legend span{display:inline-flex;align-items:center;gap:7px}.legend i{width:18px;height:0;border-top:3px solid}.legend .lf{border-color:#ffa31a}.legend .lc{border-color:#3ee07a;border-top-style:dashed}.legend .la{border-color:#38d6f5}
svg .shade{fill:#000;fill-opacity:.55;fill-rule:evenodd}svg .guide{fill:none;stroke-width:1.5;vector-effect:non-scaling-stroke}
/* panel */
.panel{overflow-y:auto;border-left:1px solid var(--line);padding:36px 28px 40px;scrollbar-width:thin}
.eyebrow{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--faint);margin:0 0 6px}
h1{font-size:17px;font-weight:600;margin:0;word-break:break-word;letter-spacing:-.01em}
.sub{color:var(--muted);font-size:12.5px;margin:4px 0 0}
.summary{margin:22px 0 6px}.lead{font-size:15px;line-height:1.5;margin:0 0 6px}.quiet{color:var(--muted);font-size:12.5px;margin:0}.warn{color:var(--minor);font-size:13px;margin:0}
h2{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--faint);margin:30px 0 8px}
.list{list-style:none;margin:0 -16px;padding:0}
.f{display:flex;gap:12px;padding:18px 16px 16px;border-radius:10px;cursor:pointer;outline:none;transition:background .15s}
.f:hover,.f.hot{background:var(--hover)}.f:focus-visible{box-shadow:inset 0 0 0 1.5px var(--line)}
.f.on{background:var(--hover)}
.badge{flex:none;display:grid;place-items:center;min-width:22px;height:22px;padding:0 6px;border-radius:999px;font-size:11px;font-weight:650;color:#fff}
.f.ai .badge{background:var(--ai)}.f.m .badge{background:var(--m)}
.body{min-width:0;flex:1}
.meta{margin:0;font-size:11.5px;color:var(--muted);display:flex;align-items:center;gap:6px}
.sev{width:6px;height:6px;border-radius:50%;background:var(--note);display:inline-block}.major .sev{background:var(--major)}.minor .sev{background:var(--minor)}
h3{font-size:14px;font-weight:550;margin:2px 0 0;line-height:1.4}
.diag{margin:3px 0 0;color:var(--muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.f.ai .diag{color:var(--ink);-webkit-line-clamp:3}
.f.on .diag{-webkit-line-clamp:unset;display:block}
.more{display:none}.f.on .more{display:block}
.fix{margin:8px 0 0;font-size:13.5px;line-height:1.5;color:var(--ink)}
.fix b{font-weight:600;margin-right:4px;color:var(--faint)}.f.major .fix b{color:var(--major)}.f.minor .fix b{color:var(--minor)}
.ev{margin:8px 0 0;font:11.5px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--faint)}
.empty{color:var(--muted);font-size:13px;margin:0}
.strip{display:flex;height:22px;border-radius:5px;overflow:hidden;gap:1px;background:var(--edge);box-shadow:0 0 0 1px var(--edge);font-size:10.5px;font-weight:600}.strip span,.strip .sw{display:grid;place-items:center;min-width:3px}.strip .sw{cursor:pointer;transition:box-shadow .12s}.strip .sw:hover,.strip .sw.on{box-shadow:inset 0 0 0 2px var(--ink),inset 0 0 0 3px var(--bg)}
.hue{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
[hidden]{display:none!important}
.chip{position:absolute;top:16px;left:16px;margin:0;display:flex;align-items:center;gap:8px;font:12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;padding:7px 11px;border-radius:999px;background:var(--glass);border:1px solid var(--line);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:var(--ink)}.chip i{width:12px;height:12px;border-radius:50%;box-shadow:0 0 0 1px var(--edge)}
.strip.pal{height:16px}
.hist{display:block;width:100%;height:38px;margin-top:8px}.hist polygon{fill:var(--muted);fill-opacity:.32}.hist polyline{fill:none;stroke:var(--muted);stroke-width:1;vector-effect:non-scaling-stroke}.hist line{stroke:var(--ink);stroke-opacity:.55;stroke-dasharray:3 3;vector-effect:non-scaling-stroke}
.axis{display:flex;justify-content:space-between;font-size:10.5px;color:var(--faint);margin-top:3px}
.tally{display:flex;flex-wrap:wrap;gap:6px 14px;margin:0 0 4px;font-size:12.5px;color:var(--muted)}.tally span{display:inline-flex;align-items:center;gap:6px}.tally span::before{content:"";flex:none}.tally b{color:var(--ink);font-weight:600}
.tally .good{color:var(--good)}.tally .minor{color:var(--minor)}.tally .major{color:var(--major)}.tally .rough,.tally .skip{color:var(--faint)}
.rows{list-style:none;margin:0 -16px;padding:0;display:flex;flex-direction:column;gap:2px}
.row{border-radius:10px;transition:background .12s}.row.open{background:var(--hover);margin-bottom:6px}
.rh{display:grid;grid-template-columns:8px minmax(0,1fr) auto 10px;align-items:center;gap:12px;width:100%;padding:14px 16px;text-align:left;border-radius:10px;transition:background .12s}
.rh:hover{background:var(--hover)}.rh:focus-visible{outline:1.5px solid var(--line);outline-offset:-1.5px}
.dot,.tally span::before{width:8px;height:8px;border-radius:50%;background:currentColor;box-sizing:border-box;justify-self:center}
.skip .dot,.tally .skip::before{background:none;border:1.5px solid currentColor}
.info .dot{width:4px;height:4px;opacity:.7}
.rl{font-size:13px;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rv{font-size:13px;color:var(--ink);font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}
.good .rh{color:var(--good)}.minor .rh{color:var(--minor)}.major .rh{color:var(--major)}.rough .rh,.skip .rh,.info .rh{color:var(--faint)}
.rough .rv,.skip .rv{color:var(--faint)}
.chev{width:6px;height:6px;border-right:1.5px solid var(--faint);border-bottom:1.5px solid var(--faint);transform:rotate(45deg) translateY(-2px);transition:transform .15s}.rh[aria-expanded="true"] .chev{transform:rotate(225deg) translateY(-1px)}
.viz{padding:2px 16px 22px 36px}
.rb{padding:0 16px 14px 36px;font-size:12.5px;line-height:1.5;color:var(--muted)}.rb p{margin:0 0 6px}.rb p:last-child{margin:0}
.rb b{font-weight:600;color:var(--ink);margin-right:4px}.rb .fx{color:var(--ink)}.minor .rb .fx b{color:var(--minor)}.major .rb .fx b{color:var(--major)}
.crops{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.crop{display:flex;flex-direction:column;gap:4px;text-align:left}.crop img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px;border:1px solid var(--line);transition:transform .15s}.crop:hover img{transform:scale(1.03)}.crop span{font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.foot{margin-top:34px;padding-top:16px;border-top:1px solid var(--line);font-size:12px;color:var(--muted)}
.foot summary{cursor:pointer;color:var(--muted)}.foot pre{white-space:pre-wrap;word-break:break-word;font-size:11px;max-height:360px;overflow:auto;background:var(--hover);padding:10px;border-radius:8px}
.keys{margin:10px 0 0;color:var(--faint);font-size:11.5px}.keys kbd{font:10.5px ui-monospace,monospace;border:1px solid var(--line);border-radius:4px;padding:1px 4px;color:var(--muted)}
@media (max-width:900px){
  body{display:block;overflow:auto}.stage{height:78vh;padding:56px 16px 84px}
  .panel{border-left:0;border-top:1px solid var(--line);padding:24px 16px 40px;overflow:visible}
}
</style></head><body>
<main class="stage" id="stage" aria-label="Picture" style="--ar:${(W / H).toFixed(5)}">
  <div class="frame" id="frame">
    <div class="art" id="art">
      <img id="orig" src="${jpg(r.full ?? r.original)}" alt="${esc(r.title)}">
      <div class="cmp" id="cmp" hidden><img alt="Original"></div>
      <canvas class="hue" id="hue" hidden></canvas>
      <svg class="marks" id="marks" aria-hidden="true"></svg>
    </div>
    <div class="divider" id="divider" hidden></div>
    <span class="tag l" id="tagl" hidden>Original</span><span class="tag r" id="tagr" hidden></span>
  </div>
  <p class="chip" id="chip" hidden><i></i><span></span></p>
  <p class="legend" id="legend" hidden></p>
  <div class="zoombar" role="group" aria-label="Zoom"><button type="button" id="zout" aria-label="Zoom out" title="Zoom out (−)">−</button><button type="button" id="zpct" title="Fit to screen (0)">100%</button><button type="button" id="zin" aria-label="Zoom in" title="Zoom in (+)">+</button></div>
  <div class="dock">
    <div class="bar" role="tablist" aria-label="View">${tabs}<span class="sep"></span><button type="button" id="compare" aria-pressed="false" title="Split view against the original · C">Compare</button><button type="button" id="guides" aria-pressed="false" title="Eye flow, focus and axis · G">Guides</button></div>
  </div>
</main>
<aside class="panel" aria-label="Review">
  <p class="eyebrow">Review · ${esc(r.stage)}</p>
  <h1>${esc(r.title)}</h1>
  <p class="sub">${W} × ${H} px · ${esc(r.profile.summary)}</p>
  <div class="summary">${summary}</div>
  ${aiItems.length ? `<h2>Critique</h2><ol class="list">${aiItems.map(item).join("")}</ol>` : ""}
  <h2>Measured</h2>
  ${mItems.length ? `<ol class="list">${mItems.map(item).join("")}</ol>` : `<p class="empty">Nothing flagged at this stage.</p>`}
  <h2>Measurements</h2>
  <p class="tally">${tally}</p>
  ${rowsHtml}
  ${r.pose ? "" : `<p class="quiet" style="margin-top:12px">Pose: ${esc(r.poseSkipped ?? "skipped")}</p>`}
  ${crops ? `<h2>Close-ups</h2><div class="crops">${crops}</div>` : ""}
  <div class="foot">
    <details><summary>All findings as JSON</summary><pre>${esc(JSON.stringify(r.findings, null, 2))}</pre></details>
    <p><code>${esc(r.path)}</code>${r.notes.length ? `<br>${esc(r.notes.join("; "))}` : ""}</p>
    <p class="keys"><kbd>1</kbd>–<kbd>9</kbd> views · <kbd>↑</kbd><kbd>↓</kbd> suggestions · <kbd>C</kbd> compare · <kbd>G</kbd> guides · scroll or <kbd>+</kbd><kbd>−</kbd> zoom, drag to pan, <kbd>0</kbd> fit · <kbd>Esc</kbd> reset. Same pins as <code>ai_redline.png</code>.</p>
  </div>
</aside>
<script type="application/json" id="data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script>
(() => {
  const D = JSON.parse(document.getElementById("data").textContent), NS = "http://www.w3.org/2000/svg"
  const $ = (s) => document.querySelector(s), $$ = (s) => Array.from(document.querySelectorAll(s))
  const base = $("#orig"), art = $("#art"), frame = $("#frame"), svg = $("#marks"), cmp = $("#cmp"), divider = $("#divider")
  const orig = base.src, V = Object.fromEntries(D.views.map((v) => [v.k, Object.assign({}, v, { src: v.src || orig })]))
  const P = Object.fromEntries(D.pins.map((p) => [p.k, p]))
  cmp.querySelector("img").src = orig
  const st = { v: "original", sel: null, prev: null, hover: null, cmp: false, x: 0.5, guides: false, s: 1, tx: 0, ty: 0 }
  const el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e }
  const flip = () => st.v === "flip"
  const X = (x, w) => (flip() ? D.W - x - (w || 0) : x)
  const boxOf = (key) => {
    if (key == null) return null
    if (key.indexOf("crop:") === 0) { const c = D.crops[Number(key.slice(5))]; return c ? { x: X(c.x, c.w), y: c.y, w: c.w, h: c.h } : null }
    const p = P[key]; if (!p) return null
    if (p.w != null) return { x: X(p.x, p.w), y: p.y, w: p.w, h: p.h }
    const d = Math.max(D.W, D.H) * 0.06; return { x: X(p.px) - d, y: p.py - d, w: 2 * d, h: 2 * d }
  }
  // one transform for both the free zoom (wheel, pinch, drag, buttons) and the zoom to a selected suggestion:
  // scale st.s around the frame's top-left, then translate; the picture always covers the frame
  const MAXZ = 8, MINZ = 0.25
  let raf = 0
  const apply = (anim) => {
    const dw = art.offsetWidth, dh = art.offsetHeight
    if (st.s >= 1) { st.tx = Math.min(0, Math.max(dw - st.s * dw, st.tx)); st.ty = Math.min(0, Math.max(dh - st.s * dh, st.ty)) }
    else { st.tx = (dw - st.s * dw) / 2; st.ty = (dh - st.s * dh) / 2 }
    art.classList.toggle("anim", !!anim)
    art.style.transform = "translate(" + st.tx + "px," + st.ty + "px) scale(" + st.s + ")"
    frame.classList.toggle("zoomed", st.s > 1.001); frame.classList.toggle("small", st.s < 0.999); frame.classList.toggle("cmp-on", st.cmp && st.s <= 1.001)
    $("#zpct").textContent = Math.round(st.s * 100) + "%"
    if (st.cmp) split()
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw() })
  }
  const zoomAt = (f, cx, cy, anim) => { const s = Math.min(MAXZ, Math.max(MINZ, st.s * f)), k = s / st.s; st.tx = cx - (cx - st.tx) * k; st.ty = cy - (cy - st.ty) * k; st.s = s; apply(anim) }
  const zoomMid = (f) => zoomAt(f, art.offsetWidth / 2, art.offsetHeight / 2, true)
  // a finding marked by a point (about the whole figure, like a lean) keeps the current view: zooming to its centre would mislead
  const isPoint = (k) => !!(k && P[k] && P[k].w == null)
  const zoom = () => {
    if (isPoint(st.sel)) return apply(true)
    const b = boxOf(st.sel), dw = art.offsetWidth, dh = art.offsetHeight, k = dw / D.W
    if (!b || !dw) { st.s = 1; st.tx = 0; st.ty = 0 }
    else {
      const bw = Math.max(b.w * k, 1), bh = Math.max(b.h * k, 1)
      st.s = Math.min(2.4, Math.max(1, Math.min((dw * 0.45) / bw, (dh * 0.45) / bh)))
      st.tx = dw / 2 - st.s * (b.x * k + bw / 2); st.ty = dh / 2 - st.s * (b.y * k + bh / 2)
    }
    apply(true)
  }
  const split = () => {
    const dw = art.offsetWidth || 1, ax = Math.min(1, Math.max(0, (st.x * dw - st.tx) / (st.s * dw)))
    cmp.style.clipPath = "inset(0 " + ((1 - ax) * 100).toFixed(3) + "% 0 0)"
    divider.style.left = (st.x * 100).toFixed(3) + "%"
  }
  const draw = () => {
    const v = V[st.v]
    if (base.getAttribute("src") !== v.src) base.src = v.src
    $$(".bar [data-v]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.v === st.v)))
    $("#compare").setAttribute("aria-pressed", String(st.cmp)); $("#guides").setAttribute("aria-pressed", String(st.guides))
    cmp.hidden = divider.hidden = $("#tagl").hidden = $("#tagr").hidden = !st.cmp
    $("#tagr").textContent = v.label; if (st.cmp) split()
    $$(".f").forEach((f) => { f.classList.toggle("on", f.dataset.k === st.sel); f.classList.toggle("hot", f.dataset.k === st.hover && f.dataset.k !== st.sel) })
    svg.setAttribute("viewBox", "0 0 " + D.W + " " + D.H); svg.setAttribute("preserveAspectRatio", "none"); svg.replaceChildren()
    const u = D.W / (art.offsetWidth || D.W) / st.s
    if (st.guides) {
      // a veil dims the picture, and every guide is drawn twice: a dark halo, then the colour on top,
      // so it reads on light and dark areas alike
      const g = D.guides, GC = { flow: "#ffa31a", focus: "#3ee07a", axis: "#38d6f5" }
      el("rect", { class: "veil", x: 0, y: 0, width: D.W, height: D.H }, svg)
      const stroke = (tag, a, col, dash) => { el(tag, Object.assign({ class: "gh" }, a), svg); el(tag, Object.assign({ class: "gl", stroke: col }, dash ? { "stroke-dasharray": dash } : {}, a), svg) }
      const label = (x, y, text, col) => { const t = el("text", { class: "gt", x, y, fill: col, "font-size": 13 * u, "stroke-width": 3.5 * u }, svg); t.textContent = text }
      if (g.focus) { const fx = X(g.focus.x, g.focus.w); stroke("rect", { x: fx, y: g.focus.y, width: g.focus.w, height: g.focus.h, rx: 6 * u }, GC.focus, "10 7"); label(fx + 6 * u, g.focus.y - 8 * u, "Focus", GC.focus) }
      if (g.axis) {
        const a = g.axis.tilt * Math.PI / 180, dx = Math.sin(a) * g.axis.length / 2 * (flip() ? -1 : 1), dy = Math.cos(a) * g.axis.length / 2, cx = X(g.axis.x)
        stroke("line", { x1: cx, y1: g.axis.y - g.axis.length / 2, x2: cx, y2: g.axis.y + g.axis.length / 2 }, "rgba(255,255,255,.75)", "3 7")
        stroke("line", { x1: cx - dx, y1: g.axis.y + dy, x2: cx + dx, y2: g.axis.y - dy }, GC.axis)
        label(cx + dx + 8 * u, g.axis.y - dy, "Axis " + Math.abs(g.axis.tilt).toFixed(0) + "°", GC.axis)
      }
      const pts = g.flow.map((p) => ({ x: X(p.x), y: p.y }))
      pts.forEach((p, i) => {
        const q = pts[i + 1]; if (!q) return
        stroke("line", { x1: p.x, y1: p.y, x2: q.x, y2: q.y }, GC.flow)
        // an arrowhead at 60% of the segment shows the order the eye travels in
        const len = Math.hypot(q.x - p.x, q.y - p.y) || 1, ux = (q.x - p.x) / len, uy = (q.y - p.y) / len, mx = p.x + (q.x - p.x) * 0.6, my = p.y + (q.y - p.y) * 0.6, s = 11 * u
        el("path", { class: "ga", fill: GC.flow, "stroke-width": 2 * u, d: "M" + (mx + ux * s) + " " + (my + uy * s) + "L" + (mx - ux * s - uy * s * 0.8) + " " + (my - uy * s + ux * s * 0.8) + "L" + (mx - ux * s + uy * s * 0.8) + " " + (my - uy * s - ux * s * 0.8) + "Z" }, svg)
      })
      pts.forEach((p, i) => {
        el("circle", { class: "gd", cx: p.x, cy: p.y, r: 12 * u, fill: GC.flow }, svg)
        const t = el("text", { class: "gn", x: p.x, y: p.y, "font-size": 12 * u }, svg); t.textContent = String.fromCharCode(65 + i)
      })
    }
    const sb = isPoint(st.sel) ? null : boxOf(st.sel), selIsPin = st.sel != null && P[st.sel], color = (k) => (P[k] && P[k].ai ? "var(--ai)" : "var(--m)")
    if (sb) {
      el("path", { class: "shade", d: "M0 0H" + D.W + "V" + D.H + "H0Z M" + sb.x + " " + sb.y + "v" + sb.h + "h" + sb.w + "v" + -sb.h + "Z" }, svg)
      el("rect", { class: "box", x: sb.x, y: sb.y, width: sb.w, height: sb.h, rx: 4 * u, stroke: selIsPin ? color(st.sel) : "#fff" }, svg)
    }
    const hb = st.hover !== st.sel ? boxOf(st.hover) : null
    if (hb) el("rect", { class: "box hover", x: hb.x, y: hb.y, width: hb.w, height: hb.h, rx: 4 * u, stroke: color(st.hover) }, svg)
    const pins = D.pins.slice().sort((a, b) => (a.ai === b.ai ? 0 : a.ai ? 1 : -1))
    for (const p of pins) {
      const on = p.k === st.sel || p.k === st.hover, r = (on ? 12 : 10.5) * u * Math.max(1, (p.k.length * 6.5 + 8) / 21)
      const b = boxOf(p.k), raw = p.w != null ? { x: b.x, y: b.y } : { x: X(p.px), y: p.py }
      const cx = Math.min(D.W - r, Math.max(r, raw.x)), cy = Math.min(D.H - r, Math.max(r, raw.y))
      const g = el("g", { class: "pin" + (st.sel && !on ? " dim" : ""), "data-k": p.k, tabindex: "-1" }, svg)
      el("circle", { cx, cy, r, fill: p.ai ? "var(--ai)" : "var(--m)" }, g)
      const t = el("text", { x: cx, y: cy, "font-size": (on ? 11.5 : 10.5) * u }, g); t.textContent = p.k
      g.addEventListener("pointerdown", (e) => e.stopPropagation())
      g.addEventListener("click", () => select(p.k === st.sel ? null : p.k, true))
      g.addEventListener("mouseenter", () => { st.hover = p.k; draw() }); g.addEventListener("mouseleave", () => { st.hover = null; draw() })
    }
  }
  const select = (k, scroll) => {
    if (k != null && st.sel == null) st.prev = { s: st.s, tx: st.tx, ty: st.ty }
    st.sel = k; st.hover = null
    if (k == null && st.prev) { st.s = st.prev.s; st.tx = st.prev.tx; st.ty = st.prev.ty; st.prev = null; apply(true) } else zoom()
    draw()
    if (k && scroll) { const c = document.getElementById("c-" + k); if (c) c.scrollIntoView({ block: "nearest", behavior: "smooth" }) }
  }
  // switching views keeps the zoom; into or out of Flip, the zoomed area is mirrored so it stays on the same detail
  const view = (k) => {
    const was = flip(); st.v = k; if (st.v === "original" && st.cmp) st.cmp = false
    if (was !== flip()) st.tx = art.offsetWidth * (1 - st.s) - st.tx
    apply(false); draw(); if (hueLock) hue(hueLock)
  }
  const pick = (k) => view(k === st.v && k !== "original" ? "original" : k)
  $$(".bar [data-v]").forEach((b) => b.addEventListener("click", () => pick(b.dataset.v)))
  $("#compare").addEventListener("click", () => { st.cmp = !st.cmp; if (st.cmp && st.v === "original") st.v = V.notan ? "notan" : D.views[1].k; apply(false); draw() })
  const legend = () => {
    const g = D.guides, items = []
    if (g.flow.length > 1) items.push('<span><i class="lf"></i>Eye path ' + g.flow.map((_, i) => String.fromCharCode(65 + i)).join(" → ") + "</span>")
    if (g.focus) items.push('<span><i class="lc"></i>Focus</span>')
    if (g.axis) items.push('<span><i class="la"></i>Main axis</span>')
    const el2 = $("#legend"); el2.innerHTML = items.join(""); el2.hidden = !st.guides || !items.length
  }
  $("#guides").addEventListener("click", () => { st.guides = !st.guides; legend(); draw() })
  $("#zin").addEventListener("click", () => zoomMid(1.5)); $("#zout").addEventListener("click", () => zoomMid(1 / 1.5))
  $("#zpct").addEventListener("click", () => { st.s = 1; st.tx = 0; st.ty = 0; apply(true) })
  $$(".f").forEach((f) => {
    f.addEventListener("click", () => select(f.dataset.k === st.sel ? null : f.dataset.k))
    f.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(f.dataset.k === st.sel ? null : f.dataset.k) } })
    f.addEventListener("mouseenter", () => { st.hover = f.dataset.k; draw() }); f.addEventListener("mouseleave", () => { st.hover = null; draw() })
  })
  $$(".crop").forEach((c) => c.addEventListener("click", () => { const k = "crop:" + c.dataset.i; select(st.sel === k ? null : k) }))
  // pointer: drag pans when zoomed; in Compare, dragging near the divider (or anywhere when not zoomed) moves it;
  // two fingers pinch-zoom; a click without movement clears the selection
  const moveSplit = (e) => { const r = frame.getBoundingClientRect(); st.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); split() }
  const local = (e) => { const r = frame.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width } }
  const ptrs = new Map()
  let mode = null, last = null, moved = 0, pinchD = 0
  frame.addEventListener("pointerdown", (e) => {
    frame.setPointerCapture(e.pointerId); const p = local(e); ptrs.set(e.pointerId, p); moved = 0; last = p
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinchD = Math.hypot(a.x - b.x, a.y - b.y) || 1; mode = "pinch"; frame.classList.remove("panning"); return }
    mode = st.cmp && (st.s <= 1.001 || Math.abs(p.x - st.x * p.w) < 24) ? "split" : st.s > 1.001 ? "pan" : "click"
    if (mode === "split") moveSplit(e)
    if (mode === "pan") frame.classList.add("panning")
  })
  frame.addEventListener("pointermove", (e) => {
    if (!ptrs.has(e.pointerId)) return
    const p = local(e); ptrs.set(e.pointerId, p)
    if (mode === "pinch") { if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1; zoomAt(d / pinchD, (a.x + b.x) / 2, (a.y + b.y) / 2, false); pinchD = d } return }
    moved += Math.abs(p.x - last.x) + Math.abs(p.y - last.y)
    if (mode === "split") moveSplit(e)
    else if (mode === "pan") { st.tx += p.x - last.x; st.ty += p.y - last.y; apply(false) }
    last = p
  })
  const up = (e) => {
    ptrs.delete(e.pointerId); frame.classList.remove("panning")
    if (ptrs.size) return
    if (moved < 4 && (mode === "click" || mode === "pan") && st.sel) select(null)
    mode = null
  }
  frame.addEventListener("pointerup", up); frame.addEventListener("pointercancel", up)
  frame.addEventListener("wheel", (e) => { e.preventDefault(); const p = local(e); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), p.x, p.y, false) }, { passive: false })
  frame.addEventListener("dblclick", (e) => { const p = local(e); if (Math.abs(st.s - 1) > 0.001) { st.s = 1; st.tx = 0; st.ty = 0; apply(true) } else zoomAt(2.5, p.x, p.y, true) })
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input,select,textarea") || e.metaKey || e.ctrlKey || e.altKey) return
    const i = Number(e.key) - 1
    if (i >= 0 && i < D.views.length && i < 9) return pick(D.views[i].k)
    if (e.key === "Escape") { if (hueLock) { hueLock = null; return hue(null) } if (st.sel) return select(null); st.s = 1; st.tx = 0; st.ty = 0; return apply(true) }
    if (e.key === "c" || e.key === "C") return $("#compare").click()
    if (e.key === "g" || e.key === "G") return $("#guides").click()
    if (e.key === "+" || e.key === "=") return zoomMid(1.5)
    if (e.key === "-" || e.key === "_") return zoomMid(1 / 1.5)
    if (e.key === "0") { st.s = 1; st.tx = 0; st.ty = 0; return apply(true) }
    if (["ArrowDown", "ArrowUp", "j", "k"].includes(e.key) && D.order.length) {
      e.preventDefault()
      const at = D.order.indexOf(st.sel), d = e.key === "ArrowDown" || e.key === "j" ? 1 : -1
      const n = at < 0 ? (d > 0 ? 0 : D.order.length - 1) : (at + d + D.order.length) % D.order.length
      const k = D.order[n]; select(k, true); const c = document.getElementById("c-" + k); if (c) c.focus({ preventScroll: true })
    }
  })
  // where each dominant colour sits: the Palette view paints every pixel in its swatch's exact hex, so a swatch's
  // area is the set of pixels with that colour; everything else is dimmed on an overlay canvas
  const hueCv = $("#hue"), chip = $("#chip"), PV = V.palette
  let hueData = null, hueLock = null, hueSeq = 0
  const loadHue = () => new Promise((ok) => {
    if (hueData || !PV) return ok(hueData)
    const im = new Image(); im.onload = () => { const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext("2d"); x.drawImage(im, 0, 0); hueData = x.getImageData(0, 0, c.width, c.height); ok(hueData) }; im.src = D.areas || PV.src
  })
  const hue = async (sw) => {
    $$(".strip .sw").forEach((b) => b.classList.toggle("on", !!sw && b === sw))
    const seq = ++hueSeq
    if (!sw) { hueCv.hidden = true; chip.hidden = true; return }
    const d = await loadHue(); if (!d || seq !== hueSeq) return
    const hx = sw.dataset.hex, r = parseInt(hx.slice(1, 3), 16), g = parseInt(hx.slice(3, 5), 16), b = parseInt(hx.slice(5, 7), 16)
    hueCv.width = d.width; hueCv.height = d.height
    const ctx = hueCv.getContext("2d"), out = ctx.createImageData(d.width, d.height), s = d.data, o = out.data, flipX = flip()
    for (let y = 0; y < d.height; y++) for (let x = 0; x < d.width; x++) {
      const i = (y * d.width + x) * 4, j = (y * d.width + (flipX ? d.width - 1 - x : x)) * 4
      if (s[i + 3] && s[i] === r && s[i + 1] === g && s[i + 2] === b) continue
      o[j] = 8; o[j + 1] = 8; o[j + 2] = 10; o[j + 3] = 205
    }
    ctx.putImageData(out, 0, 0); hueCv.hidden = false
    chip.querySelector("i").style.background = hx; chip.querySelector("span").textContent = hx + " · " + sw.dataset.share; chip.hidden = false
  }
  $$(".strip .sw").forEach((sw) => {
    sw.addEventListener("mouseenter", () => hue(sw)); sw.addEventListener("focus", () => hue(sw))
    sw.addEventListener("mouseleave", () => hue(hueLock)); sw.addEventListener("blur", () => hue(hueLock))
    sw.addEventListener("click", () => { hueLock = hueLock === sw ? null : sw; hue(hueLock || sw) })
  })
  // measurement rows open and close on click; several can be open at once
  $$(".rh").forEach((b) => b.addEventListener("click", () => { const open = b.getAttribute("aria-expanded") !== "true"; b.setAttribute("aria-expanded", String(open)); b.parentElement.classList.toggle("open", open); document.getElementById(b.getAttribute("aria-controls")).hidden = !open }))
  // the image swaps on every view change: keep the zoom then; fit again only on resize
  base.addEventListener("load", () => { apply(false); draw() }); window.addEventListener("resize", () => { zoom(); draw() })
  zoom(); draw()
})()
</script>
</body></html>`
}
