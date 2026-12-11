/** Native ink-to-cel workflow. See examples/afterhours/README.md. */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs"
import { decodePng } from "../src/layers/png.ts"
import { png } from "../src/form/png.ts"
import { psd } from "../src/layers/psd.ts"
import { composite, compare } from "../src/layers/stack.ts"
import type { Stack } from "../src/layers/stack.ts"
import { plan } from "../src/afterhours/plan.ts"
import { render } from "../src/afterhours/render.ts"

async function exportClip(dest: string, stack: Stack, rgb: Uint8ClampedArray) {
  const { clip } = await import("../src/layers/clip.ts")
  const { compositeClip, readClip } = await import("../src/layers/clipread.ts")
  const template = readFileSync(new URL("../src/layers/template/emptyimage.clip", import.meta.url))
  const rgba = new Uint8Array(stack.w * stack.h * 4).fill(255)
  for (let i = 0; i < stack.w * stack.h; i++) for (let k = 0; k < 3; k++) rgba[i * 4 + k] = rgb[i * 3 + k]!
  const bytes = clip(template, stack, rgba)
  const back = readClip(bytes)
  if (back.problems.length || back.w !== stack.w || back.h !== stack.h)
    throw Error("Invalid clip: " + back.problems.join(", "))
  const pixels = compositeClip(back)
  const check = new Uint8ClampedArray(rgb.length)
  for (let i = 0; i < stack.w * stack.h; i++) {
    const a = pixels[i * 4 + 3]! / 255
    for (let k = 0; k < 3; k++) check[i * 3 + k] = pixels[i * 4 + k]! * a + 255 * (1 - a)
  }
  const diff = compare(rgb, check)
  if (diff.over2) throw Error("Layer mismatch " + JSON.stringify(diff))
  console.log("  CLIP max channel error", diff.max)
  writeFileSync(dest + ".clip", bytes)
}

const src = "examples/afterhours",
  out = "output/afterhours"
mkdirSync(out, { recursive: true })
const args = process.argv.slice(2),
  names = args.filter((x) => !x.startsWith("--"))
for (const a of args)
  if (a.startsWith("--") && !["--draft", "--passes", "--psd", "--clip"].includes(a)) throw Error("Unknown option " + a)
if (!names.length)
  names.push(
    ...readdirSync(src)
      .filter((x) => x.endsWith(".cel"))
      .map((x) => x.slice(0, -4)),
  )
for (const name of names) {
  if (!/^[a-z0-9_-]+$/i.test(name)) throw Error("Bad drawing name " + name)
  const input = src + "/" + name,
    dest = out + "/" + name
  const p = plan(decodePng(readFileSync(input + ".png")), readFileSync(input + ".cel", "utf8"))
  if (p.guessed.length) {
    console.warn(name, p.guessed.length, "unpicked regions")
    writeFileSync(dest + "-guesses.txt", p.guessed.join("\n") + "\n")
    if (!args.includes("--draft")) throw Error("Review " + dest + "-guesses.txt or use --draft")
  }
  const { stack, alpha } = render(p),
    { w, h } = stack
  const rgb = composite(stack)
  const save = (suffix: string, data: Uint8ClampedArray) =>
    writeFileSync(dest + suffix + ".png", png(new Uint8Array(data.buffer), w, h))
  save("", rgb)
  const mass = (a: Float32Array) => a.reduce((s, t) => s + t, 0)
  console.log(
    name,
    "stroke",
    p.field.medianStrokeWidth,
    "ink retained",
    Math.round((100 * mass(alpha)) / mass(p.field.ink)) + "%",
  )
  if (args.includes("--psd")) writeFileSync(dest + ".psd", psd(stack, rgb))
  if (args.includes("--clip")) await exportClip(dest, stack, rgb)
  if (args.includes("--passes")) {
    writeFileSync(
      dest + "-ink.png",
      png(
        Uint8Array.from({ length: w * h * 3 }, (_, i) => Math.round(255 * (1 - alpha[Math.floor(i / 3)]!))),
        w,
        h,
      ),
    )
    for (const [stage, include] of Object.entries({
      flat: ["Local colour", "Pressure"],
      shade: ["Local colour", "Key light", "Cel shade", "Pressure"],
    })) {
      save("-" + stage, composite({ w, h, layers: stack.layers.filter((layer) => include.includes(layer.name)) }))
    }
    save("-auto", composite(render({ ...p, cuts: [], lights: [] }).stack))
  }
}
