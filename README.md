# agent-illustrations

**AI can't draw for you. It can help you see your own drawing.**

Tools for illustrators who paint anime-style characters, built with AI coding agents.

The main one is a **critic**. Give it a picture at any stage, sketch to render, and it shows you what to look at:

- **where the eye goes**
- **whether your values hold up**
- **where your colours sit**

Each point gets a plain verdict, and a fix when something needs work.

![The review page: your picture, pins on what to check, and a verdict for every measurement](gallery/critic/page.jpg)

| Where the eye goes | Your values | Where each colour sits |
|:---:|:---:|:---:|
| ![Eye path and focus](gallery/critic/eye.jpg) | ![Original against the 3-value map](gallery/critic/values.jpg) | ![One main colour lit up](gallery/critic/colours.jpg) |
| The path the eye follows, A to D, and the focus box on the face. The face should come first. | Drag the slider: your picture against just dark, mid and light. If the big shapes vanish, the values need work. | Hover a colour: the picture lights up where it dominates. One main family with small accents reads cleanest. |

## How to use it

1. **Save your drawing** as a `.clip` in CLIP STUDIO PAINT, or export a `.png` or `.jpg`.
2. **Run the critic** on it:
   ```sh
   pnpm install
   node scripts/critic.ts my-drawing.clip --no-ai
   ```
3. **Open** `_review/my-drawing.clip/review.html` in your browser.
   - Click a pin or a suggestion to zoom to it.
   - Each measurement has a dot: green is good, amber is worth a check, red is a problem.

- **Private:** it runs on your computer. No account, no upload, and your file is never changed.
- **In CLIP STUDIO PAINT:** place `ai_redline.png` as a file object to see the pins while you paint.
- **Details:** setup, every option and what each check gets wrong, in [`src/critic/README.md`](src/critic/README.md).

## What's in here

- **[The critic](src/critic/README.md):** the review tool above.
- **[Rendering guides](docs/guides/README.md):** how a character is rendered, step by step with pictures. [1. Maren](docs/guides/maren.md) · [2. Visor](docs/guides/visor.md)
- **[Rendering by code](#rendering-by-code):** the experiment behind it all.
  - AI agents coloured finished line art by rule. That worked.
  - They also tried to draw from scratch, eleven times. That did not ([`docs/drawing/`](docs/drawing/README.md)).
  - What they do well is look, measure and explain. That is the critic.

<details>
<summary><b>Using it from another agent</b> (Codex, Gemini CLI, Cursor, Claude Code)</summary>

It is a Node CLI (Node 22.18+). Any agent that runs shell commands can use it.

```sh
node scripts/critic.ts <file.png|.jpg|.clip> --no-ai   # offline, a few seconds
```

- **Outputs** in `_review/<filename>/`:
  - `findings.json`: each finding has `label`, `severity` (major/minor/note), `title`, `detail`, `fix`, `evidence`, `region` (canvas px)
  - `metrics.json`, `review.html`, `ai_redline.png`, `views/*.png`, `crops/*.png`
- **Errors** print `critic: <message>` and exit with code 2. The input is never written.
- **AI critique:**
  - an agent with vision can read `views/` and `crops/` itself
  - or the tool asks a model: Claude by default (`ANTHROPIC_API_KEY`), or any OpenAI-compatible endpoint (`API_BASE_URL`, `API_KEY`, `MODEL`)
- **Flags:**
  - `--focus x,y,w,h`: recommended, the face finder can miss pale skin
  - `--stage sketch|lineart|flats|render`, `--watch <dir>`, `--mask <png>`
  - a transparent PNG gives the best silhouette

</details>

---

## Rendering by code

[**After Hours · Ten ink-to-cel studies**](examples/afterhours/README.md) compares flat color, automatic lighting and directed painting on the same contours. Rebuild all ten characters, compare passes with a slider, or export editable PSD and Clip Studio files.

![Ten original characters rendered in TypeScript](gallery/afterhours/roster.jpg)

### Earlier Canvas studies

An earlier experiment: colouring finished line art with code (TypeScript, Canvas 2D, no image generation).

**What it showed:** value checks and rendering rules carry across drawings. Open drawing does not.

![Visor](gallery/visor.jpg)

## How it works

3D blockout, form guide, shadow design, greyscale, result:

![Steps](gallery/visor-steps.jpg)

1. **Regions & value plan:** the agent names line-art patches to fill. One light, one focus, dark/mid/light groups, checked in grey.
2. **Blockout & form guide:** a low-poly mesh fitted to the outlines (97% fit) marks turns, casts and bounce light. It guides; it does not render.

   ![The blockout turned](gallery/visor-turn.jpg)
3. **Shadows & second light:** shadow shapes drawn over the guide (form says where, line says how), then reflected-light planes darker than the light.
4. **Face & rules:** face and eyes painted between the artist's untouched lines; measured rules for scattering, shade, materials, line colour, air, grain.
5. **Checks & export:** review piece by piece; a greyscale and 3-value check (a script, then a human look); export to `.clip` and `.psd`.

![Detail](gallery/visor-detail.jpg)

**Style over form:** the face is never modelled, hair is one shape per lock, distance shadows stay, shaded skin stays warm.

**Docs:** [`docs/process.md`](docs/process.md), [`docs/form-guide.md`](docs/form-guide.md), [`docs/tools.md`](docs/tools.md).

## The layered file

Every render exports an organised `.clip` and `.psd` (`scripts/layers.ts`, `scripts/layerview.ts`).

- **One folder per part**, clipped layers in fixed order: Base, Gradient, Half tone, Shadow 1, Shadow edge, Shadow 2, Light, Highlight, Reflected light.
- **Above them:** whole-figure effects, prints, the face (eyes in eleven layers), line art with clipped colours.
- **Checked on export:** the layers are clean and add up to the render.

![Maren's file: the picture growing, the folder of each part, what some folders hold](gallery/layers-maren.jpg)

- **Example:** [`maren.clip`](examples/layers/maren/maren.clip)
- **Structure and the undocumented `.clip` format:** [`docs/layers.md`](docs/layers.md), [`docs/layers-internals.md`](docs/layers-internals.md)
- **Edits in CLIP STUDIO PAINT** are not read back into code, except by `scripts/flats.ts diff`.

## Flat colours (standalone, 1:1 native resolution)

A pure Node.js pipeline (`scripts/flats.ts`, no browser, no scaling). It turns finished black-and-white line art into:

- `Base 50% Grey`: a `#808080` silhouette
- a clipped `↳ [Flats]` folder: one layer per colour, no overlap, no halos, no bleed
- `Line art` on `multiply` (or `--no-lineart` with `--template`)

**Also:** an 8-metric Quality Gate, five automatic 3× review sheets, and diffing of CSP edits.

| Reel | Wheel Mechanic | Cloak & Gauge | Puppeteer & Fox |
|---|---|---|---|
| ![Reel flats](gallery/flats/reel.jpg) | ![Wheel flats](gallery/flats/wheel.jpg) | ![Cloak flats](gallery/flats/cloak.jpg) | ![Puppet flats](gallery/flats/puppet.jpg) |

Examples: [`examples/flats/`](examples/flats/README.md). Process and Quality Gate: [`docs/flats.md`](docs/flats.md).

## A second drawing

Same process from zero on the headphones line art ([`docs/lessons.md`](docs/lessons.md)):

<img src="gallery/maren.jpg" width="420" alt="Maren">

## A third drawing

Seated, old, mostly cloth: the hardest line art so far.

- About two hours, four rounds, a blind critic between them.
- Eyes, braid, hair strands and accessory casts came from client notes.
- Large cloth is still open.

<img src="gallery/meridian.jpg" width="420" alt="Meridian">

## What was learned

1. **Form before shading:** spot fixes moved problems; the blockout ended that.
2. **3D guides, does not render:** direct mesh shading was accurate and blobby.
3. **Value first, code plus eyes:** numbers caught washed-out darks; looking caught hair vanishing into the page.
4. **Simple beats correct:** one clean shape per plane or lock.
5. **Gate approved wins:** new systems quietly dropped cast shadows and reflected light.
6. **Someone else draws, code colours:** keep drawn lines, especially on the face; rendering rules transfer, code drawing did not.
7. **Sort notes by cause:** could not see, did not ask, had no tool, forgot, or our own rule ([`docs/lessons.md`](docs/lessons.md)).

Rounds three, five and ten of Visor (blockout, guide, shadow design and a new value plan sit between five and ten):

![Rounds](gallery/visor-rounds.jpg)

**Numbers and failures:** [`docs/findings.md`](docs/findings.md).

**Still open:**

- two full drawings so far
- hands, shoes and crate fittings are not shape-designed
- typed shadow points; plane steps stronger than the references
- some parts lack second light

**Visor** (`public/visor.png`, `src/splash/visor*`):

- build its form field once: `node scripts/form.ts visor output/form/v 4 --field`
- then open `?v=visor&k=3` (scale 2 leaks a few fine-line regions)

## Earlier drawings

![Goggles](gallery/rig.jpg)
![Cast](gallery/cast.jpg)

Coloured with the earlier line-relative renderer (`band s544[0..1] r 0 26 46`). Goggles showed light and value come before detail:

![Before and after](gallery/rig-before-after.jpg)

Maren's two announcement cards (two hair colours from one drawing):

![Cards](gallery/cards.jpg)

## What does not work: open drawing

Eleven attempts by two agents produced nothing approved. They tried:

- code figures, a 3D mannequin under ink, staged sketching, references
- directed image generation, three sketch-to-line-art methods

**Why it failed:**

- typing loses known shapes; invented shapes turn into symbols
- checks passed work the client rejected (a blind critic agreed with the client on coloured work, not with the maker)

**More:** [`docs/drawing/log.md`](docs/drawing/log.md) and [`docs/drawing/next.md`](docs/drawing/next.md).

## Run

```sh
pnpm install && pnpm exec playwright install chromium
pnpm dev                                                             # port 5440, or PORT=5441 pnpm dev (and PORT for the scripts too)
# CHROMIUM=/path/to/chromium node scripts/…                         # the scripts on a Chromium that is already installed
node scripts/look.ts "v=rig" whole.png face.png:430,330,440,440:3    # render once, crop as often as you like
node scripts/side.ts out.png 800 a.png b.png                         # compare
node scripts/pixel.ts whole.png 2 662,515 740,520                    # colour and luma at points
pnpm check rig                                                       # alarms: numbers measured on the references
node scripts/form.ts <name> output/form/a 4 head:385,0,330,330       # blockout: fit table, turntable, rotatable view.html
node scripts/guide.ts <name> output/form/g 5 20 arm:375,295,180,150  # form guide under the line art (after form.ts --field)
node scripts/gate.ts <name>                                          # value plan and second light, per stage
node scripts/finish.ts <name> render.png 2 410 1070,410              # the last check, always: scale, head height and head centre in render px
node scripts/layers.ts <name> output/layers/<name> --clip           # the render as layers: PSD and .clip, with a check that they give it back
node scripts/layerview.ts output/layers/<name>                      # look through the layers: view.html and sheet.png
node scripts/clipcheck.ts file.clip --tree                          # read a .clip: rules, layer tree, composite against its preview
node scripts/flats.ts analyze lineart.png output/flats/a            # standalone 1:1 flat colours: numbered facets & gap proposals
node scripts/flats.ts build lineart.png spec.flats.txt output/flats # build Base 50% Grey + clipped [Flats] .clip/.psd + 5 review sheets
node scripts/flats.ts diff before.clip after.clip output/flats/diff # exact layer-by-layer pixel & facet diff from a CSP-edited .clip
node scripts/critic.ts art.clip --stage render [--no-ai]           # review any picture: _review/<file>/review.html + ai_redline.png
```

| Query | Shows |
|---|---|
| `v=<drawing>` | any drawing in `src/splash`: `visor`, `maren`, `meridian`, `rig`, `tape`, `bell`. `visor` and `maren` read a form field (11 MB, not in Git): make it once with `node scripts/form.ts maren output/form/m 4 --field` |
| `&upto=0..10` | stop after a pass |
| `&view=value`, `grey`, `masks`, `regions` | three values, greyscale, shadow design, regions |
| `&k=2` or `3` | scale, an integer. At 1 a few regions can leak |
| `&layers=1` | every paint step also kept as a layer (`window.__layers`), for `scripts/layers.ts` |
| `v=sheet&who=rig&box=x,y,w,h&z=4` | numbered lines; `&show=facets&part=…`; `&probe=x,y` names what is there; `&show=shapes`, `&show=pools` (patches), `&show=pools&named=1` |
| `v=thumbs&who=rig` | ideas for light, value and colour from `rig-plans.ts` |
| `v=faults&who=rig` | slivers red, edges beside lines blue |
| `v=poster&look=jacket` or `hair` | an announcement card |

Text uses Avenir Next, so it looks different off macOS. A full render takes about 15 seconds or more; give commands room.

## New drawing

```sh
node scripts/new.ts name line-art.png
node scripts/look.ts "v=sheet&who=name&show=pools&z=2" patches.png
node scripts/name.ts name
node scripts/look.ts "v=thumbs&who=name" thumbs.png
node scripts/freeze.ts name
```

Creates stubs in `src/splash/` and puts line art in `public/wip` (untracked); then follow [`docs/process.md`](docs/process.md) and [`docs/form-guide.md`](docs/form-guide.md).

## Documents

- [`docs/guides/`](docs/guides/README.md): visual rendering guides for illustrators
- [`src/critic/README.md`](src/critic/README.md): critic setup, checks and limits
- [`docs/process.md`](docs/process.md), [`docs/form-guide.md`](docs/form-guide.md), [`docs/tools.md`](docs/tools.md): rendering rules, 3D form guide and shape tools
- [`docs/drawing/`](docs/drawing/README.md): open drawing failures and tests
- [`docs/lessons.md`](docs/lessons.md), [`docs/findings.md`](docs/findings.md): notes by cause, numbers and open work
- [`docs/flats.md`](docs/flats.md): standalone 1:1 flat colours and `.clip` diffing
- [`docs/layers.md`](docs/layers.md), [`docs/layers-internals.md`](docs/layers-internals.md): layered export and `.clip` format
- [`docs/journey.md`](docs/journey.md), [`docs/history.md`](docs/history.md): full story, measurements and mistakes
- [`docs/reviews/`](docs/reviews/), [`docs/research-anime-rendering.md`](docs/research-anime-rendering.md), [`docs/research-precision-tools.md`](docs/research-precision-tools.md): model reviews and research
- [`docs/earlier/`](docs/earlier/), [`archive/`](archive/): superseded notes, measurements, Neon's bell drawing and drawing code

## Previous attempts

Twenty steps, oldest first; full story in [`docs/journey.md`](docs/journey.md).

| Steps | What | Key lessons | Code |
|---|---|---|---|
| 1-5 | Sketch engine (13 styles), code figure, pencil and clean line-art passes (15 passes) | drawing is the weak part; someone else draws, code colours; shadow shapes must be designed | `src/skins/`, `src/cel/`, `src/lineart/`, `src/clean/`, `src/passes/` |
| 6-11 | Blind tests (Neon critic, Opus vs Neon), frozen rules, named lines | measure every claim; shades must not gain saturation; named lines beat typed coordinates | `src/splash/`, `src/tools/`, `docs/process.md` |
| 12-17 | One light, form blockout, shadow guide, mandatory last look, Maren repeat | scattered light shows first; form says where, line says how; process carries over | `src/bold/`, `src/form/`, `scripts/finish.ts`, `src/splash/maren.ts` |
| 18-20 | `.clip` layer export, illustrator-ready layers, open drawing attempts | code-written `.clip` opens in CSP; 11 open-drawing attempts, none approved ([log](docs/drawing/log.md)) | `src/layers/`, `archive/drawing/` |

![Earlier characters, sketch engine](gallery/journey/1d-styles.jpg)
![Figure drawn in code](gallery/journey/2b-courier.jpg)
![Clean line art](gallery/journey/4d-final.jpg)
![Passes](gallery/journey/5c-final.jpg)
![Opus and Neon, same line art](gallery/journey/8b-side-by-side.jpg)
![Headphones, typed coordinates against named lines](gallery/journey/10a-before-after.jpg)

Also here: [a reel of the sketch engine](gallery/reel.mp4) and [its studio in one file](gallery/studio.html).

## Not in this repository

- **Kept local:** style reference screenshots, comparisons containing them, full-size renders (regenerated by code), `public/wip`.
- Reference-based numbers cannot be re-run without them.
- **Line art in `public/`** was supplied by the owner. `visor.png`, `tape.png` (Maren), `rig.png` and `bell.png` are image-generated.
- **Removed on 26 November 2026:** step 6's twin-tails drawing by another artist, and its renders. Numbers and reviews that mention it stay.
