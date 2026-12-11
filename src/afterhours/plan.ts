import { analyzeInk } from "../flatting/ink.ts"
import { segmentFacets, assignAndGrow } from "../flatting/segment.ts"
import type { Img } from "../critic/image.ts"

export type Point = { x: number; y: number }
export type Paint = { name: string; surface: string; rgb: number[] }
export type Cut = { mark: string; on: string[]; points: Point[] }

export function plan(image: Img, text: string) {
  const { w, h, rgba } = image
  const field = analyzeInk(rgba, w, h)
  const fm = segmentFacets(field, undefined, { maxNeckRadius: 2.8 })
  const paints: Paint[] = [
    { name: "?", surface: "", rgb: [] },
    { name: "paper", surface: "", rgb: [255, 255, 255] },
  ]
  const lights: { x: number; y: number; radius: number; power: number; rgb: number[] }[] = []
  const cuts: Cut[] = [],
    seeds: (Point & { id: number })[] = []
  let trim = 0.5
  for (const line of text.split("\n")) {
    const [key, arg, ...rest] = line.trim().split(/\s+/)
    if (!key || key.startsWith("#")) continue
    if (!arg) throw Error("Missing arguments: " + line)
    if (key === "ink") {
      trim = Number(arg)
      if (rest.length || !(trim >= 0 && trim <= 1)) throw Error(line)
      continue
    }
    if (key === "glow") {
      const [x, y, radius, power] = rest.map(Number) as [number, number, number, number]
      if (
        rest.length !== 4 ||
        !arg.match(/^[a-f0-9]{6}$/i) ||
        !Number.isFinite(x + y + radius + power) ||
        radius <= 0 ||
        power <= 0 ||
        power > 1
      )
        throw Error(line)
      lights.push({ x, y, radius, power, rgb: arg.match(/../g)!.map((c) => parseInt(c, 16)) })
      continue
    }
    const points = rest.map((s) => {
      if (!/^-?\d+,-?\d+$/.test(s)) throw Error(line)
      const [x, y] = s.split(",").map(Number) as [number, number]
      if (!Number.isInteger(x) || !Number.isInteger(y)) throw Error(line)
      return { x, y }
    })
    if (key.startsWith("@") || key.startsWith("%")) {
      if (points.length < 3) throw Error(line)
      cuts.push({ mark: key.startsWith("%") ? key : key.slice(1), on: arg!.split("+"), points })
      continue
    }
    let id = paints.findIndex((p) => p.name === key)
    if (arg !== "-") {
      const [surface, hex, extra] = arg.split(":")
      if (
        !["hair", "skin", "gloss", "matte", "metal", "rubber", "glass"].includes(surface!) ||
        extra !== undefined ||
        id >= 0 ||
        !hex?.match(/^[a-f0-9]{6}$/i)
      )
        throw Error(line)
      id = paints.push({ name: key, surface: surface!, rgb: hex.match(/../g)!.map((c) => parseInt(c, 16)) }) - 1
    }
    if (id < 1) throw Error(line)
    for (const p of points) {
      if (p.x < 0 || p.x >= w || p.y < 0 || p.y >= h) throw Error(line)
      seeds.push({ ...p, id })
    }
  }
  // Resolve an explicit pick before inferring the unpicked islands. Never infer
  // negative space from the nearest swatch (the long outside contour would leak).
  const picks = new Uint16Array(fm.n + 1)
  for (const { x, y, id } of seeds) {
    const f = fm.seg[x + y * w]!
    if (!f || fm.facets[f]!.borderMask || picks[f])
      throw Error("Pick on a stroke, exterior or already painted facet at " + x + "," + y)
    picks[f] = id
  }
  if (!seeds.some((p) => p.id > 1)) throw Error("Need a paint seed inside a closed outline")
  const guessed: string[] = []
  for (const f of fm.facets.slice(1)) {
    if (f.borderMask) picks[f.id] = 1
    if (picks[f.id]) continue
    let d = Infinity
    for (const p of seeds) {
      if (p.id === 1) continue
      const dd = (p.x - f.deepX) ** 2 + (p.y - f.deepY) ** 2
      if (dd < d) {
        picks[f.id] = p.id
        d = dd
      }
    }
    guessed.push(paints[picks[f.id]!]!.name + " - " + f.deepX + "," + f.deepY)
  }
  const { labels } = assignAndGrow(fm, field, picks)
  return { w, h, field, labels, paints, cuts, trim, guessed, lights }
}
export type Plan = ReturnType<typeof plan>
