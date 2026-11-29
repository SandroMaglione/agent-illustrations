/**
 * Saturation: a heatmap of HSV saturation weighted by value (a dark pixel cannot shout however saturated it is), the
 * hotspots that may pull the eye from the focal point, and the dominant palette by k-means in OKLab.
 */
import { heat, hex, oklabToSrgb, type Lab } from "../color.ts"
import type { Img } from "../image.ts"
import { components, rng, type Planes } from "../planes.ts"
import type { Finding } from "../stages.ts"
import { LIMITS } from "../limits.ts"

export type Swatch = { hex: string; share: number; L: number; chroma: number; /** the cluster centre in OKLab */ ok: Lab }
export type Hotspot = { x: number; y: number; w: number; h: number; area: number; cx: number; cy: number; mean: number }
export type SatMetrics = { meanSat: number; p95Sat: number; hotShare: number; hotspots: Array<Hotspot>; palette: Array<Swatch>; over: "figure" | "image" }

/** Colourfulness of a pixel: HSV S times V, so a saturated dark counts for little. */
const loud = (P: Planes, i: number): number => P.S[i]! * Math.min(1, P.V[i]! * 1.25)

export const saturation = (P: Planes, fg: Uint8Array | null): { metrics: SatMetrics; heatmap: Img; map: Img; areas: Img; findings: Array<Finding> } => {
  const n = P.w * P.h, use = fg ?? new Uint8Array(n).fill(1), hot = new Uint8Array(n), out = new Uint8Array(n * 4)
  let sum = 0, cnt = 0, hotN = 0
  const vals: Array<number> = []
  for (let i = 0; i < n; i++) {
    const s = loud(P, i)
    // heat over a faded greyscale, so the picture stays readable under it
    const g = P.L[i]! * 2.55 * 0.4 + 120, [r, gg, b] = heat(s), k = Math.min(1, s * 1.4)
    out[i * 4] = Math.round(g * (1 - k) + r * k); out[i * 4 + 1] = Math.round(g * (1 - k) + gg * k); out[i * 4 + 2] = Math.round(g * (1 - k) + b * k); out[i * 4 + 3] = 255
    if (!use[i]) continue
    sum += s; cnt++
    if (i % 3 === 0) vals.push(s)
    if (s > 0.72 && P.C[i]! > 0.13) { hot[i] = 1; hotN++ }
  }
  vals.sort((a, b) => a - b)
  const { comps } = components(hot, P.w, P.h)
  const hotspots: Array<Hotspot> = comps.filter((c) => c.area > n * 0.002).sort((a, b) => b.area - a.area).slice(0, 6).map((c) => ({ x: c.x0, y: c.y0, w: c.x1 - c.x0 + 1, h: c.y1 - c.y0 + 1, area: c.area / n, cx: c.cx, cy: c.cy, mean: 0 }))
  const metrics: SatMetrics = { meanSat: sum / (cnt || 1), p95Sat: vals[Math.floor(vals.length * 0.95)] ?? 0, hotShare: hotN / (cnt || 1), hotspots, palette: palette(P, use), over: fg ? "figure" : "image" }
  const findings: Array<Finding> = []
  if (metrics.hotShare > LIMITS.hot.minor)
    findings.push({ source: "measure", check: "saturation", severity: metrics.hotShare > LIMITS.hot.major ? "major" : "minor", title: "Too much of the figure is at full saturation", detail: `${Math.round(metrics.hotShare * 100)}% of the ${metrics.over} is highly saturated. When everything is loud nothing is: the focal point loses its pull and the colours vibrate.`, fix: "Keep full saturation for the focal area and one accent; pull the rest down with a Hue/Saturation/Luminosity correction layer clipped to the costume folders (Saturation -15 to -30), or desaturate the big flats themselves.", evidence: `hot share ${Math.round(metrics.hotShare * 100)}%, mean S·V ${metrics.meanSat.toFixed(2)}` })
  const map = paletteMap(P, use, metrics.palette)
  return { metrics, heatmap: { w: P.w, h: P.h, rgba: out }, map, areas: paletteAreas(map, metrics.palette), findings }
}

/** k-means++ in OKLab on a fixed sample, k clusters, seeded: the same file always gives the same palette. */
export const palette = (P: Planes, use: Uint8Array, k = 7): Array<Swatch> => {
  const n = P.w * P.h, step = Math.max(1, Math.floor(n / 40000)), pts: Array<Lab> = []
  for (let i = 0; i < n; i += step) if (use[i] && P.alpha[i]! > 0.5) pts.push([P.okL[i]!, P.a[i]!, P.b[i]!])
  if (pts.length < k) return []
  const rand = rng(1234567), cent: Array<Lab> = [pts[Math.floor(rand() * pts.length)]!]
  const d2 = new Float64Array(pts.length)
  const dist = (p: Lab, q: Lab): number => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2
  while (cent.length < k) {
    let tot = 0
    for (let i = 0; i < pts.length; i++) { d2[i] = Math.min(...cent.map((c) => dist(pts[i]!, c))); tot += d2[i]! }
    let r = rand() * tot, j = 0
    while (j < pts.length - 1 && (r -= d2[j]!) > 0) j++
    cent.push(pts[j]!)
  }
  const lab = new Int32Array(pts.length)
  for (let it = 0; it < 20; it++) {
    for (let i = 0; i < pts.length; i++) { let b = 0, bd = Infinity; for (let c = 0; c < k; c++) { const d = dist(pts[i]!, cent[c]!); if (d < bd) { bd = d; b = c } } lab[i] = b }
    const acc = Array.from({ length: k }, () => [0, 0, 0, 0])
    for (let i = 0; i < pts.length; i++) { const a = acc[lab[i]!]!; a[0]! += pts[i]![0]; a[1]! += pts[i]![1]; a[2]! += pts[i]![2]; a[3]!++ }
    acc.forEach((a, c) => { if (a[3]) cent[c] = [a[0]! / a[3]!, a[1]! / a[3]!, a[2]! / a[3]!] })
  }
  const counts = new Array<number>(k).fill(0)
  for (let i = 0; i < pts.length; i++) counts[lab[i]!]!++
  // near-identical clusters are one colour to a viewer: merge below a just-noticeable OKLab distance
  const sw = cent.map((c, i) => ({ c, n: counts[i]! })).filter((s) => s.n > 0).sort((a, b) => b.n - a.n)
  const merged: Array<{ c: Lab; n: number }> = []
  for (const s of sw) { const m = merged.find((q) => Math.sqrt(dist(q.c, s.c)) < 0.035); if (m) { const t = m.n + s.n; m.c = [(m.c[0] * m.n + s.c[0] * s.n) / t, (m.c[1] * m.n + s.c[1] * s.n) / t, (m.c[2] * m.n + s.c[2] * s.n) / t]; m.n = t } else merged.push({ ...s }) }
  return merged.sort((a, b) => b.n - a.n).map((s) => { const [r, g, b] = oklabToSrgb(s.c); return { hex: hex(r, g, b), share: s.n / pts.length, L: s.c[0] * 100, chroma: Math.hypot(s.c[1], s.c[2]), ok: s.c } })
}

/**
 * Every pixel painted in its nearest dominant colour (OKLab distance), so the review can show where each colour lives.
 * Pixels outside the measured area are transparent. Colours are the swatches' exact hex values, so a viewer can pick
 * out one colour by matching pixels exactly.
 */
export const paletteMap = (P: Planes, use: Uint8Array, pal: Array<Swatch>): Img => {
  const n = P.w * P.h, rgba = new Uint8Array(n * 4)
  const rgb = pal.map((s) => [1, 3, 5].map((o) => parseInt(s.hex.slice(o, o + 2), 16)))
  for (let i = 0; i < n; i++) {
    if (!pal.length || !use[i] || P.alpha[i]! <= 0.5) continue
    let b = 0, bd = Infinity
    for (let c = 0; c < pal.length; c++) { const q = pal[c]!.ok, d = (P.okL[i]! - q[0]) ** 2 + (P.a[i]! - q[1]) ** 2 + (P.b[i]! - q[2]) ** 2; if (d < bd) { bd = d; b = c } }
    const c = rgb[b]!; rgba[i * 4] = c[0]!; rgba[i * 4 + 1] = c[1]!; rgba[i * 4 + 2] = c[2]!; rgba[i * 4 + 3] = 255
  }
  return { w: P.w, h: P.h, rgba }
}

/** Box blur by running sums (O(n) whatever the radius), horizontal then vertical, edges clamped. */
const boxBlur = (src: Float32Array, w: number, h: number, r: number): Float32Array => {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), d = 2 * r + 1
  for (let y = 0; y < h; y++) {
    const o = y * w
    let s = 0
    for (let j = -r; j <= r; j++) s += src[o + Math.max(0, Math.min(w - 1, j))]!
    for (let x = 0; x < w; x++) { tmp[o + x] = s / d; s += src[o + Math.min(w - 1, x + r + 1)]! - src[o + Math.max(0, x - r)]! }
  }
  for (let x = 0; x < w; x++) {
    let s = 0
    for (let j = -r; j <= r; j++) s += tmp[Math.max(0, Math.min(h - 1, j)) * w + x]!
    for (let y = 0; y < h; y++) { out[y * w + x] = s / d; s += tmp[Math.min(h - 1, y + r + 1) * w + x]! - tmp[Math.max(0, y - r) * w + x]! }
  }
  return out
}

/**
 * The palette map as broad areas, for "where does this colour sit": each pixel takes the colour that dominates its
 * neighbourhood (about 1.2% of the picture's long side), and islands under 0.15% of the measured area are dropped.
 * Colours are the swatches' exact hex values, like the palette map; dropped and unmeasured pixels are transparent.
 */
export const paletteAreas = (map: Img, pal: Array<Swatch>): Img => {
  const { w, h } = map, n = w * h, k = pal.length, rgba = new Uint8Array(n * 4)
  if (!k) return { w, h, rgba }
  const rgb = pal.map((s) => [1, 3, 5].map((o) => parseInt(s.hex.slice(o, o + 2), 16)))
  const index = new Map(rgb.map((c, i) => [(c[0]! << 16) | (c[1]! << 8) | c[2]!, i]))
  const cls = new Int8Array(n).fill(-1)
  let measured = 0
  for (let i = 0; i < n; i++) if (map.rgba[i * 4 + 3]) { cls[i] = index.get((map.rgba[i * 4]! << 16) | (map.rgba[i * 4 + 1]! << 8) | map.rgba[i * 4 + 2]!) ?? -1; if (cls[i]! >= 0) measured++ }
  const r = Math.max(2, Math.round(Math.max(w, h) * 0.012)), best = new Float32Array(n), area = new Int8Array(n).fill(-1)
  for (let c = 0; c < k; c++) {
    const m = new Float32Array(n)
    for (let i = 0; i < n; i++) if (cls[i] === c) m[i] = 1
    const b = boxBlur(m, w, h, r)
    for (let i = 0; i < n; i++) if (cls[i]! >= 0 && b[i]! > best[i]!) { best[i] = b[i]!; area[i] = c }
  }
  const minArea = Math.max(1, measured * 0.0015)
  for (let c = 0; c < k; c++) {
    const m = new Uint8Array(n)
    for (let i = 0; i < n; i++) if (area[i] === c) m[i] = 1
    const { labels, comps } = components(m, w, h), keep = new Set(comps.filter((q) => q.area >= minArea).map((q) => q.id))
    for (let i = 0; i < n; i++) if (m[i] && !keep.has(labels[i]!)) area[i] = -1
  }
  for (let i = 0; i < n; i++) { const c = area[i]!; if (c < 0) continue; const col = rgb[c]!; rgba[i * 4] = col[0]!; rgba[i * 4 + 1] = col[1]!; rgba[i * 4 + 2] = col[2]!; rgba[i * 4 + 3] = 255 }
  return { w, h, rgba }
}
