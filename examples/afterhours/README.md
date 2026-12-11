# After Hours

Ten original night-shift characters inspired by the urban action styling of *Zenless Zone Zero*. This is an independent rendering study. It has no official review or endorsement.

![Pip, Brine, Veil, Dial and Sento above Relay, Cachi, Rime, Flint and Buzz](../../gallery/afterhours/roster.jpg)

**What to try first.** Compare Pip's face in the automatic and final passes. Then compare Cachi's glasses in the original and adjusted inks. The first needs a deliberate decision about light. The second needs the same fill boundaries with less visible ink.

## Rebuild

Use Node 24 from the repository root after `pnpm install --frozen-lockfile`. Rendering runs locally without a browser, API key, model, reference render or server.

```sh
node scripts/afterhours.ts pip --passes --psd --clip
node scripts/afterhours.ts --passes
node examples/afterhours/study.ts
node --test src/afterhours/*.test.ts
```

Omit the names to render every plan. The first command writes Pip's full-resolution PNG and layered files. The second builds the comparison set for all ten. Open [index.html](index.html) in a browser from the checkout or visit `/examples/afterhours/` on the Vite dev server. Choose either pass on either side and drag. Keep the directory structure intact. The viewer reads the source inks here and the other plates from `output/afterhours/`.

The original illustrations were generated as line art. Pip, Brine, Veil and Dial came from sheets that also contained color concepts. Those served as visual references. Only the ink halves were extracted, converted to grayscale and normalized near paper white. The other six came from ink-only sheets. All color, light, detail and pressure changes in the deliverables come from the TypeScript renderer and the ten text plans. There are no generated color plates in the input set.

## Three approaches on the same ink

![Pip in adjusted ink, flats, automatic light, directed shade and final paint](../../gallery/afterhours/passes.jpg)

From left to right the strip shows adjusted ink, flat color, automatic lighting, directed shade and final paint. The middle two are alternatives for review. The automatic plate includes computed reflections, while the shade plate isolates the key and directed cel shapes.

1. **Start with the color masses.** The existing ink analyzer and trapped-ball segmentation separate enclosed regions. A swatch pick assigns one material to one region. Geodesic growth carries the color beneath the ink. Check the spaces between legs and under straps before adding light. A filled hole poisons the lighting calculation.
2. **Try automatic light.** Two smoothed masks per material estimate which way a boundary faces. The broad mask groups large planes. The narrow mask supplies contact and reflections. This gives quick volume on boots and sleeves, but touching shapes of the same color fuse. A zipper alone cannot tell the algorithm which panel overlaps.
3. **Direct the picture.** Cut the shadow of the nearer form into the receiver. Reserve hand-placed highlights for material cues. Pip's paper needs one quiet plane, Brine's glass needs a reflected diagonal, and Relay's screen needs spill onto the housing. Use the automatic pass as a control. The final pass can lose a useful contrast that was already there.

### Treat the ink as a separate pass

![Cachi's source ink, adjusted ink and final face at native scale](../../gallery/afterhours/pressure.jpg)

Segment once using the full ink. Only then attenuate the displayed edges of locally heavy marks. The pressure pass estimates local ink density, pulls back coverage at stroke edges and retains more weight at the silhouette. Flat IDs never depend on this adjustment. The renderer also tints internal lines from the underlying material. Review eyelids and thin seams at 100% before checking the whole silhouette at thumbnail scale.

The source width below is the existing analyzer's median short horizontal barrier run, in pixels. An oblique contour can inflate it. Retained ink is the sum of adjusted opacity divided by the original normalized ink sum. Neither number measures line quality. Flint needed more thinning than Pip despite an identical median. His broad outer contours carry more visual weight than the short runs across the crate.

## What changed across the ten

The last three numeric columns are the offline critic's `focusShare` from [study.ts](study.ts). The script holds a hand-selected face box fixed for each drawing and compares its average saliency with a window at the strongest competing peak. A ratio above one favors the face on average. The absolute highest pixel can still sit elsewhere. These ratios are diagnostic and do not predict audience preference or studio approval.

| Design and study | Source px | Ink kept | Flat | Auto | Final | Observation |
|---|---:|---:|---:|---:|---:|---|
| [Pip](pip.cel) · roller courier | 3 | 94% | 1.01 | 0.94 | 1.47 | Restoring the grin and separating the fringe gave the largest gain. |
| [Brine](brine.cel) · salvage diver | 2 | 95% | 0.96 | 1.06 | 1.07 | A sharp reflection distinguishes glass from brass even when the ratio barely moves. |
| [Veil](veil.cel) · opera lighting director | 2 | 95% | 1.10 | 1.15 | 1.08 | The red lining and tassel compete with the face. Keep the silk highlights broad. |
| [Dial](dial.cel) · pirate broadcaster | 3 | 94% | 0.85 | 0.90 | 0.91 | The mesh generates many tiny pockets. Group them before painting the fold. The acid sleeve still attracts attention. |
| [Sento](sento.cel) · bathhouse attendant | 5 | 78% | 0.91 | 0.97 | 0.95 | A darker fringe separates the horns and eyes. The sleeve patch still competes. |
| [Relay](relay.cel) · night conductor | 5 | 75% | 1.07 | 1.06 | 1.20 | The cyan head and amber lantern need separate light sources. A fixed box works for a CRT face. |
| [Cachi](cachi.cel) · snack vendor | 5 | 76% | 0.76 | 1.07 | 1.00 | Preserve the full glasses barrier before reducing its visible weight. The tail also skews the critic's lean estimate. |
| [Rime](rime.cel) · ice technician | 4 | 73% | 0.93 | 0.70 | 0.88 | Cheek light recovers contrast lost beneath the fringe. The raised skate remains a strong competing shape. |
| [Flint](flint.cel) · night cook | 3 | 76% | 0.68 | 0.80 | 0.91 | Crossed arms need a cast shadow. Inspect the crate's tiny negative spaces independently. |
| [Buzz](buzz.cel) · switchboard operator | 4 | 79% | 1.04 | 1.07 | 1.02 | Repeating coils and the bright phone pull the eye outward. Check the cord between the legs at native size. |

The directed result exceeded automatic light in six of ten cases. On an intermediate review, Dial, Sento, Rime and Flint scored 0.85, 0.92, 0.80 and 0.83 respectively. Focused changes to their facial light and fringe improved those four measurements. Several still fall below one. Keep the comparison visible while deciding whether a prop is allowed to compete. The critic also reported a 12° left lean on Cachi. A crouch with a large tail calls for a manual balance check against the feet.

## Author another plan

Put an opaque 8-bit RGB or RGBA black-on-white PNG and a matching `.cel` file in this directory. Use a full figure with a margin. Coordinates are native pixels measured from the upper left. The two mask radii (23 and 6 px) and neck radius (2.8 px) were chosen for these 1024-pixel-high sheets. Revisit those constants for another scale.

For a first draft, choose points inside large regions. Use `node scripts/flats.ts analyze examples/afterhours/name.png output/map` for orientation. Use coordinates rather than facet numbers because segmentation settings can differ. Here is a syntax example with illustrative coordinates.

```text
ink 0.60
coat matte:253456 105,147
pin metal:f2ae38 121,130
coat - 115,182
paper - 169,225
@shade coat 80,152 111,131 168,152 118,143
@flash pin 114,122 130,120 121,125
%pin coat 98,139 100,150 105,150
glow ffd580 121 130 80 0.22
```

- `ink` sets edge reduction strength from 0 to 1. Zero retains the original normalized opacity.
- Define a swatch once with a surface and six hex digits. Use `skin`, `hair`, `gloss`, `matte`, `rubber`, `glass` or `metal`. Use `-` to add picks to an existing swatch. The reserved `paper` swatch opens enclosed background holes. Border-connected regions are always paper.
- Run `node scripts/afterhours.ts name --draft --passes`. Nearest non-paper picks suggest colors for unassigned pockets. Review the generated `name-guesses.txt` against the flat proof and copy corrected picks into the plan. The suggestions use points deep inside each region. The checked-in examples freeze these assignments, including small islands. Rerun without `--draft` to reject omissions. Picks on barriers, outside the canvas or on already assigned regions fail. If one region spans two different materials, repair the contour first or use a clipped paint polygon for the second area.
- Polygons take a target swatch, a `+` list or `*` for the entire figure. Use `@shade`, `@deep`, `@light`, `@shine` and `@flash` for light control. Use `%swatch` for local paint under the lines and `@swatch` for an accent above them. Order matters within each pass. Reserve the five lighting names. The renderer clips paint to foreground labels.
- `glow` takes a hex color, center x, center y, radius and strength. Light falls off inside the silhouette. It never paints the page.
- Use `--psd --clip` for nine editable passes. The CLIP exporter reads the layers back and rejects structural problems or a channel difference over two steps against the PNG. The file formats use the repository's existing writers. Actual brushwork, perspective, anatomy, silhouette and design still require visual review.

**Limits.** The shading uses 2D material boundaries. It cannot infer full 3D geometry or a consistent turntable. Open contours, large black fills, highly textured screens and very tight gaps deserve manual inspection. The picks and polygons belong to this line art at this size. Redrawing or scaling it can invalidate them. For rotating lights or mesh-dependent shadows, use the [form workflow](../../docs/guides/README.md).
