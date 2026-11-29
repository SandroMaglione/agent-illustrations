# agent-illustrations

Current AI models cannot draw or render at the level of a strong illustrator, and they do not replace the artist's hand. The experiments in this repository show that boundary clearly: code and agents can colour finished line art by rule, but eleven attempts at open drawing (pose, hands, hair and costume) produced nothing the owner approved ([`docs/drawing/`](docs/drawing/README.md)). What AI can do well is look, measure and explain, and that is enough to guide you as you learn to draw and help you refine your own drawings. This repository centres on tools and guides built around that idea: a critic that checks your drawings and builds a redline overlay, step-by-step [rendering guides](docs/guides/README.md) ([1. Maren](docs/guides/maren.md), [2. Visor](docs/guides/visor.md)), and the earlier rendering-by-code experiments that showed what can be measured.

## Critic: review and redline for CLIP STUDIO PAINT

Point the critic at a `.png`, `.jpg` or `.clip` file (or watch a work folder) at any stage from sketch to render. It writes `_review/<filename>/review.html`, an offline review page with numbered pins linked to measured verdicts, and `ai_redline.png`, a transparent overlay you place once in CLIP STUDIO PAINT as a file object and refresh with a shortcut key. The core checks are deterministic and run locally without a network: perceptual greyscale, a 3-value map, muddy mid-tones, saturation heatmap and palette, silhouette, lean and balance, flip and squint, eye flow against the focus, full-resolution focal crops, and optional pose metrics. An optional stage-aware AI critique can sit on top, using Claude or any local or cloud vision model.

```sh
node scripts/critic.ts art.clip --stage flats --no-ai
API_BASE_URL=http://localhost:11434/v1 MODEL=qwen2.5vl:7b node scripts/critic.ts --watch ~/Pictures/wip --stage sketch
```

![Critic on Visor: the redline, 3-value map, silhouette, saturation, squint and flip](gallery/critic.jpg)

Install, options, the CLIP STUDIO PAINT setup, every check and what it gets wrong: [`src/critic/README.md`](src/critic/README.md).

## Using the critic with other agents

The critic is a Node CLI with no GUI, so Codex, Gemini CLI, Cursor, Claude Code, or any agent that can run shell commands can run it directly. It requires Node 22.18 or later and `pnpm install`; with `--no-ai` it runs offline and deterministically in a few seconds per picture, never writes to the input file (`.clip` is read only), and on error prints `critic: <message>` and exits with code 2.

```sh
node scripts/critic.ts <file.png|.jpg|.clip> --no-ai
```

- **Outputs** (written to `_review/<filename>/` next to the input):
  - `findings.json`: a list of findings, each with `label` (such as `M1`), `severity` (`major`, `minor` or `note`), `title`, `detail`, `fix`, `evidence`, and a `region` in canvas pixels when located.
  - `metrics.json`: every measured number.
  - `review.html` and `ai_redline.png`: the review page and transparent overlay.
  - `views/*.png`: greyscale, 3-value, saturation, palette, silhouette, flip, squint, mud and attention views.
  - `crops/*.png`: full-resolution close-ups of the focus and the strongest competing spots.
- **Vision and AI critique:** an agent with vision can read `views/*.png` and `crops/*.png` and write its own critique. The tool can also ask a model itself: Claude by default (`ANTHROPIC_API_KEY`), or any OpenAI-compatible endpoint with `API_BASE_URL`, `API_KEY` and `MODEL` (also `--provider`, `--model`, `--api-base`).
- **Useful flags:** `--focus x,y,w,h` in canvas pixels (recommended, since the automatic face finder can miss very pale skin or pick a small sticker), `--stage sketch|lineart|flats|render`, `--watch <dir>`, and `--mask <png>`. A PNG exported with a transparent background gives the most accurate silhouette.

---

## Rendering by code

The critic grew out of an earlier experiment in colouring finished line art by code (TypeScript and Canvas 2D, no image generation after the line art), which showed that value checks and rendering rules carry across drawings even though open drawing did not.

![Visor](gallery/visor.jpg)

## How it works

3D blockout, form guide, shadow design, greyscale, result:

![Steps](gallery/visor-steps.jpg)

1. **Regions & value plan:** the agent names numbered line-art patches to fill, then sets one light, one focus, and dark/mid/light groups checked in greyscale every stage.
2. **Blockout & form guide:** a low-poly mesh is pulled onto the drawn outlines (97% figure fit) to mark surface turns, casts and bounce light under the line art, not to render directly.

   ![The blockout turned](gallery/visor-turn.jpg)
3. **Shadows, second light & rules:** the agent draws shadow shapes over the guide (form says where, line says how), adds bold reflected-light planes darker than the light, paints face and eyes between untouched artist lines, and applies measured reference rules for scattering, deep shade, materials, line colour, air and grain.
4. **Checks & export:** piece-by-piece review, a greyscale and 3-value check (a script fails when big neighbours sit too close, followed by a human look), and export to `.clip` and `.psd`.

![Detail](gallery/visor-detail.jpg)

Style overrides form where needed: the face is never modelled, hair is one shape per lock, distance shadows stay, and shaded skin stays warm. Docs: [`docs/process.md`](docs/process.md), [`docs/form-guide.md`](docs/form-guide.md), [`docs/tools.md`](docs/tools.md).

## The layered file

Every render exports an organised `.clip` and `.psd` (`scripts/layers.ts`, `scripts/layerview.ts`): one folder per part with clipped layers in fixed order (Base, Gradient, Half tone, Shadow 1, Shadow edge, Shadow 2, Light, Highlight, Reflected light), where each layer groups related marks with one job. Above sit whole-figure effects, prints, the face (eyes in eleven layers), and line art with clipped colours; every export verifies cleanliness and that layers match the render.

![Maren's file: the picture growing, the folder of each part, what some folders hold](gallery/layers-maren.jpg)

Example: [`maren.clip`](examples/layers/maren/maren.clip). Structure and undocumented `.clip` format: [`docs/layers.md`](docs/layers.md), [`docs/layers-internals.md`](docs/layers-internals.md). Edits in CLIP STUDIO PAINT are not read back into code except via `scripts/flats.ts diff`.

## Flat colours (standalone, 1:1 native resolution)

Pure Node.js pipeline (`scripts/flats.ts`, no browser or scaling) turning finished black-and-white line art into `Base 50% Grey` (`#808080` silhouette), a clipped `↳ [Flats]` folder (one layer per colour, zero overlap, halos or bleed), and `Line art` (`multiply`, or `--no-lineart` with `--template`). Includes an 8-metric Quality Gate, 5 automatic 3× review sheets, and CSP-edit diffing.

| Reel | Wheel Mechanic | Cloak & Gauge | Puppeteer & Fox |
|---|---|---|---|
| ![Reel flats](gallery/flats/reel.jpg) | ![Wheel flats](gallery/flats/wheel.jpg) | ![Cloak flats](gallery/flats/cloak.jpg) | ![Puppet flats](gallery/flats/puppet.jpg) |

Examples: [`examples/flats/`](examples/flats/README.md). Process and Quality Gate: [`docs/flats.md`](docs/flats.md).

## A second drawing

Same process from zero on the headphones line art ([`docs/lessons.md`](docs/lessons.md)):

<img src="gallery/maren.jpg" width="420" alt="Maren">

## A third drawing

Seated, old, mostly cloth: the hardest line art so far (about two hours, four rounds, blind critic between them). Eyes, braid, hair strands and accessory casts came from client notes; large cloth remains open.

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

Numbers and failures: [`docs/findings.md`](docs/findings.md). **Open:** two full drawings so far; hands, shoes and crate fittings are not shape-designed; typed shadow points; stronger plane steps than references; some parts lack second light. Visor (`public/visor.png`, `src/splash/visor*`): build its form field once with `node scripts/form.ts visor output/form/v 4 --field`, then `?v=visor&k=3` (scale 2 leaks a few fine-line regions).

## Earlier drawings

![Goggles](gallery/rig.jpg)
![Cast](gallery/cast.jpg)

Coloured with the earlier line-relative renderer (`band s544[0..1] r 0 26 46`). Goggles showed light and value come before detail:

![Before and after](gallery/rig-before-after.jpg)

Maren's two announcement cards (two hair colours from one drawing):

![Cards](gallery/cards.jpg)

## What does not work: open drawing

Eleven attempts by two agents (code figures, 3D mannequin under ink, staged sketching, references, directed image generation, three sketch-to-line-art methods) produced nothing approved. Typing loses known shapes, invented shapes turn into symbols, and checks passed rejected work (a blind critic agreed with the client on coloured work, not the maker). See [`docs/drawing/log.md`](docs/drawing/log.md) and [`docs/drawing/next.md`](docs/drawing/next.md).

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

Style reference screenshots, comparisons containing them, full-size renders (regenerated by code) and `public/wip` stay local; reference-based numbers cannot be re-run without them. Line art in `public/` was supplied by the owner (`visor.png`, `tape.png` (Maren), `rig.png` and `bell.png` are image-generated). Step 6's twin-tails drawing by another artist and its renders were removed on 26 November 2026; numbers and reviews mentioning it stay.
