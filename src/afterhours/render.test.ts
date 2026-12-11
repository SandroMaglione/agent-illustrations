import test from "node:test"
import assert from "node:assert/strict"
import { blank } from "../critic/image.ts"
import { composite } from "../layers/stack.ts"
import { plan } from "./plan.ts"
import { pressure, render } from "./render.ts"

// Two separated boxes. The first has a heavy outline and the second a hairline.
const image = blank(128, 96, [255, 255, 255, 255])
for (const [x0, t] of [
  [8, 5],
  [72, 1],
] as const) {
  for (let y = 8; y < 88; y++)
    for (let x = 0; x < 48; x++) {
      if (Math.min(x, 47 - x, y - 8, 87 - y) < t) {
        const i = (x + x0 + y * image.w) * 4
        image.rgba.fill(0, i, i + 3)
      }
    }
}
const palette = "ink 0.9\nred matte:ff0000 24,24\nblue gloss:0000ff 90,24"

test("display pressure keeps the barrier, the labels and the thin vertical stroke", () => {
  const p = plan(image, palette)
  const before = p.labels.slice(),
    barrier = p.field.barrier.slice(),
    a = pressure(p)
  assert.deepEqual(p.guessed, [])
  assert.deepEqual(p.labels, before)
  assert.deepEqual(p.field.barrier, barrier)
  assert.equal(a[72 + 40 * 128], 1)
  assert.ok(a[8 + 40 * 128]! < 1)
  assert.deepEqual(pressure({ ...p, trim: 0 }), p.field.ink)
})

test("one polygon can cross two swatches and the gutter without painting the other material or paper", () => {
  const plain = render(plan(image, palette))
  const edited = render(plan(image, palette + "\n@blue red 0,0 128,0 128,96 0,96"))
  const a = composite(plain.stack),
    b = composite(edited.stack)
  const rgb = (data: Uint8ClampedArray, x: number) => Array.from(data.slice((x + 128 * 40) * 3, (x + 128 * 40) * 3 + 3))
  assert.deepEqual(rgb(b, 24), [0, 0, 255])
  assert.notDeepEqual(rgb(a, 24), rgb(b, 24))
  assert.deepEqual(rgb(a, 90), rgb(b, 90))
  assert.deepEqual(rgb(b, 62), [255, 255, 255])
})

test("unpicked pockets are reported and ambiguous picks fail", () => {
  assert.equal(plan(image, "red matte:ff0000 24,24").guessed.length, 1)
  for (const extra of ["red - 30,30", "red - 8,9", "red - 0,0", "red - 128,96", "ink 2", "glow 00ffff 80 20 0 1"]) {
    assert.throws(() => plan(image, palette + "\n" + extra))
  }
  assert.throws(() => render(plan(image, palette + "\n@shade missing 1,1 50,1 30,30")), /Unknown material/)
})
