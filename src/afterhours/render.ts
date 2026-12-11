import type { Layer, Stack } from "../layers/stack.ts"
import type { Plan, Paint, Point } from "./plan.ts"

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const step = (a: number, b: number, v: number) => clamp((v - a) / (b - a))
const byte = (v: number) => Math.round(255 * clamp(v / 255))

// Two separable box passes approximate a tent. Zero outside the drawing.
function blur(src: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(w * h)
  for (let k = 0; k < 2; k++) {
    for (let y = 0; y < h; y++) {
      let sum = 0
      for (let x = -r; x < w; x++) {
        if (x + r < w) sum += src[y * w + x + r]!
        if (x > r) sum -= src[y * w + x - r - 1]!
        if (x >= 0) tmp[y * w + x] = sum / (2 * r + 1)
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0
      for (let y = -r; y < h; y++) {
        if (y + r < h) sum += tmp[(y + r) * w + x]!
        if (y > r) sum -= tmp[(y - r - 1) * w + x]!
        if (y >= 0) src[y * w + x] = sum / (2 * r + 1)
      }
    }
  }
  return src
}

// Only change displayed pressure. Keep the original barrier and geodesic
// underpaint, even where the displayed hairline is lighter than the ink cutoff.
export function pressure({ field: { ink }, w, h, trim, labels }: Plan) {
  const mass = blur(ink.slice(), w, h, 2)
  const out = ink.slice()
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x,
        a = ink[i]!
      if (!a) continue
      const edge = Math.min(ink[i - 1]!, ink[i + 1]!, ink[i - w]!, ink[i + w]!)
      const outer =
        labels[i] === 1 || labels[i - w] === 1 || labels[i + w] === 1 || labels[i + 1] === 1 || labels[i - 1] === 1
      const gain = step(0.21, 0.55, mass[i]!) * trim * (outer ? 0.72 : 0.87)
      const pressure = a - (a - edge) * gain
      out[i] = clamp(pressure + gain * 0.38 * pressure * (1 - pressure) * (2 * pressure - 1))
    }
  return out
}

// Four vertical samples per pixel with analytic horizontal coverage.
function polygon(points: Point[], w: number, h: number, put: (i: number, a: number) => void) {
  const ys = points.map((p) => p.y)
  for (let y = Math.max(0, Math.min(...ys)); y < Math.min(h, Math.max(...ys)); y++) {
    const row = new Float32Array(w)
    for (let s = 0; s < 4; s++) {
      const v = y + (s + 0.5) / 4,
        xs: number[] = []
      let a = points.at(-1)!
      for (const b of points) {
        if (a.y > v !== b.y > v) xs.push(a.x + ((v - a.y) * (b.x - a.x)) / (b.y - a.y))
        a = b
      }
      xs.sort((a, b) => a - b)
      for (let j = 0; j < xs.length; j += 2) {
        const l = xs[j]!,
          r = xs[j + 1]!
        for (let x = Math.max(0, Math.floor(l)); x < Math.min(w, r); x++)
          row[x] = row[x]! + (Math.min(r, x + 1) - Math.max(l, x)) / 4
      }
    }
    for (let x = 0; x < w; x++) if (row[x]) put(y * w + x, row[x]!)
  }
}

function layer(name: string, w: number, h: number): Layer {
  return { name, w, h, rgba: new Uint8Array(w * h * 4), x: 0, y: 0, mode: "normal", group: "", opacity: 1, visible: true }
}
function pixel(dst: Layer, i: number, rgb: number[], a: number) {
  const p = 4 * i
  for (let c = 0; c < 3; c++) dst.rgba[p + c] = byte(rgb[c]!)
  dst.rgba[p + 3] = byte(a * 255)
}

// Take the slope of a broad material mass, not of every little ink seam.
// Only the narrow field is allowed to produce a rim or a contact accent.
function slopes({ w, h, labels, paints }: Plan, r: number) {
  const slope = new Float32Array(w * h)
  for (let id = 2; id < paints.length; id++) {
    const mask = blur(
      Float32Array.from(labels, (l) => +(l === id)),
      w,
      h,
      r,
    )
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x
        if (labels[i] === id) slope[i] = r * (0.62 * (mask[i + 1]! - mask[i - 1]!) + 0.82 * (mask[i + w]! - mask[i - w]!))
      }
  }
  return slope
}

function ramp(p: Paint) {
  const [r, g, b] = p.rgb as [number, number, number]
  const skin = p.surface === "skin",
    bright = p.surface === "glass"
  const shadow = skin ? [r * 0.91, g * 0.67, b * 0.69 + 12] : [r * 0.48 + 9, g * 0.45 + 8, b * 0.62 + 14]
  const hi = [r * 0.75 + 81, g * 0.82 + 66, b * 0.86 + 59]
  const deep = shadow.map((v, c) => v * (skin ? 0.72 : 0.53) + [3, 0, 7][c]!)
  return {
    shadow,
    hi,
    deep,
    shine: { metal: 1, glass: 0.94, gloss: 0.72, hair: 0.56, rubber: 0.32, skin: 0.19, matte: 0.2 }[p.surface] ?? 0.25,
    bright,
    skin,
  }
}

export function render(p: Plan) {
  const { w, h, paints, labels, cuts } = p,
    n = w * h
  const base = layer("Local colour", w, h),
    form = layer("Key light", w, h)
  const cel = layer("Cel shade", w, h),
    contact = layer("Contact", w, h)
  const spec = layer("Reflected light", w, h),
    line = layer("Pressure", w, h)
  const detail = layer("Paint details", w, h),
    spark = layer("Catchlights", w, h)
  const alpha = pressure(p),
    broad = slopes(p, 23),
    fine = slopes(p, 6)
  const ramps = paints.map(ramp)
  const bounce = layer("Bounce and rim", w, h)
  bounce.mode = "screen"
  const edge = blur(
    Float32Array.from(labels, (id) => +(id > 1)),
    w,
    h,
    5,
  )
  const shade = new Float32Array(n),
    glint = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    if (labels[i]! < 2) continue
    const a = broad[i]!,
      b = fine[i]!
    shade[i] = step(0.185, 0.225, -a * 0.86 - b * 0.14)
    glint[i] = step(0.45, 0.53, b) * step(0.18, 0.37, a)
  }
  const idx = (name: string) => {
    const id = paints.findIndex((m) => m.name === name)
    if (id < 1) throw Error("Unknown material " + name)
    return id
  }
  for (const { mark, on, points } of cuts) {
    const ids = on.map((k) => (k === "*" ? 0 : idx(k)))
    const level: Record<string, number> = { shade: 1, deep: 2, light: 0, shine: 1, flash: 1.65 }
    const value = Object.hasOwn(level, mark) ? level[mark] : undefined,
      paint = value === undefined ? paints[idx(mark.replace(/^%/, ""))]! : null
    polygon(points, w, h, (i, t) => {
      const id = labels[i]!
      if (id < 2 || (!ids.includes(0) && !ids.includes(id))) return
      if (paint) {
        pixel(mark.startsWith("%") ? detail : spark, i, paint.rgb, t)
        return
      }
      const dst = mark === "shine" || mark === "flash" ? glint : shade
      dst[i] = dst[i]! * (1 - t) + value! * t
    })
  }
  for (let i = 0; i < n; i++) {
    const id = labels[i]!,
      ink = alpha[i]!
    const material = paints[id]!,
      { rgb, surface } = material
    const { shadow, deep, hi, shine, bright, skin } = ramps[id]!
    if (ink) {
      const tint = skin ? 0.18 : surface === "hair" ? 0.17 : 0.12
      const colour = id === 1 ? [22, 17, 32] : [10 + rgb[0]! * tint, 7 + rgb[1]! * tint * 0.59, 19 + rgb[2]! * tint * 0.77]
      pixel(line, i, colour, ink)
    }
    if (id < 2) continue
    const x = i % w,
      y = Math.floor(i / w),
      a = broad[i]!,
      b = fine[i]!
    const f = shade[i]!,
      g = glint[i]!
    pixel(base, i, rgb, 1)
    // A long cool falloff unifies the figure. Keep the face in the high key.
    const roll = (0.16 * y) / h - 0.21 * a - 0.025
    pixel(form, i, roll > 0 ? [31, 21, 65] : [255, 230, 190], Math.abs(roll))
    if (f > 0) pixel(cel, i, shadow, clamp(f) * (bright ? 0.74 : 0.96))
    if (f > 1 || b < -0.45) pixel(contact, i, deep, Math.max(f - 1, step(0.45, 0.69, -b) * 0.5))
    // Clip spill to the figure. Estimate a narrow backlight from the whole
    // silhouette so buckles and seams cannot acquire their own unrelated halos.
    const right = x > 1 && x < w - 2 ? edge[i - 2]! - edge[i + 2]! : 0
    const back = step(0.74, 0.54, edge[i]!) * step(0.08, 0.3, right)
    const light = [100 * back, 185 * back, 245 * back]
    for (const source of p.lights) {
      const fall = clamp(1 - ((x - source.x) ** 2 + (y - source.y) ** 2) / source.radius ** 2)
      for (let c = 0; c < 3; c++) light[c] = light[c]! + source.rgb[c]! * source.power * fall ** 3
    }
    if (light.some((v) => v > 0.5)) pixel(bounce, i, light, 1)
    const rim = step(0.57, 0.67, -b) * step(0.2, 0.45, -a)
    const stripe = (x + y * 0.43) % 83
    const reflected = surface === "metal" && stripe < 13 ? 0.3 : 0
    if (g || rim || reflected) {
      const luminance = g >= 1.01 ? 0.5 + shine * 0.5 : g * shine * 0.68
      pixel(spec, i, g > 1 ? [255, 248, 227] : rim ? [130, 199, 255] : hi, Math.max(luminance, rim * 0.31, reflected))
    }
  }
  const stack: Stack = { w, h, layers: [base, form, cel, contact, spec, detail, bounce, line, spark] }
  return { stack, alpha }
}
