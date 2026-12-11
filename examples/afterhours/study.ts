/** Run from the root after node scripts/afterhours.ts --passes. */
import { readFileSync } from "node:fs"
import { decodePng } from "../../src/layers/png.ts"
import { planes } from "../../src/critic/planes.ts"
import { focal } from "../../src/critic/checks/focal.ts"

// Preselected face windows, held fixed between passes (including nonhuman heads).
const windows: Record<string, [number, number, number, number]> = {
  pip: [304, 78, 150, 112],
  brine: [380, 83, 132, 129],
  veil: [295, 36, 110, 102],
  dial: [347, 47, 120, 114],
  sento: [385, 139, 136, 128],
  relay: [276, 64, 165, 122],
  cachi: [460, 213, 185, 155],
  rime: [364, 66, 114, 112],
  flint: [320, 83, 110, 112],
  buzz: [308, 96, 128, 122],
}
for (const [name, [x, y, w, h]] of Object.entries(windows)) {
  const ratios = ["-flat", "-auto", ""].map((suffix) => {
    const source = decodePng(readFileSync("output/afterhours/" + name + suffix + ".png"))
    const { metrics } = focal(planes(source), {
      fg: null,
      figure: null,
      source,
      toSource: 1,
      keypoints: null,
      focus: { x, y, w, h },
      hotspots: [],
    })
    return metrics.focusShare.toFixed(2)
  })
  console.log([name, ...ratios].join(" | "))
}
