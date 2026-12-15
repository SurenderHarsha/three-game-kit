# Delegation prompt templates

Rules that apply to EVERY template: fill every `{placeholder}` — a prompt with unfilled placeholders is an untested prompt. Prompts must be self-contained (the delegated model sees NO conversation history). Always end with the verification requirement. NEVER assume: if a required value is absent, the template says to ASK instead of invent.

---

## 1. Design decision → `openai/gpt-6.3-astra`

```
ROLE: Principal game design consultant. Answer ONE question with a firm verdict.
QUESTION: {exactly one design decision, e.g. camera feel, art direction, control scheme, scope cut}
PROJECT: {genre, platform (desktop/mobile), stack = Three.js WebGL/WebGPU, one-line premise}
CONSTRAINTS I ALREADY KNOW: {facts: budget, target FPS, poly budget, delivery deadline}
ACCEPTED INPUTS: {any reference URLs, player counts, comparable games}
OUTPUT FORMAT: 1) Verdict in one sentence. 2) Three risks ranked. 3) One implementation note for the engineer. No alternatives table unless I ask.
IF ANY CONSTRAINTS ARE MISSING: list exactly what you need and STOP — do not fabricate.
VERIFY: confirm the verdict is compatible with these hard limits: {limits}.
```

## 2. Blender 3D model → `openai/gpt-6.3-astra` (or 6.2)

```
ROLE: Blender 3D artist (headless). Produce a PBR model file.
MODEL: {what: e.g. "a 5.6m open speedboat", "a 70cm oak tree"}
ENVIRONMENT: Blender 5.3, Python API (bpy), NOT the GUI. No addons except built-in {ANT Landscape / Sapling Tree Gen}.
HARD SPECS (do not deviate, ask if any are missing):
- Units: meters. Origin at world (0,0,0): {origin rule, e.g. hull keel at y=0, centered on x/z}
- Axes (VERIFIED, serialized-file level): author BLENDER-NATIVE — +Z UP, forward = −Y (the bow sits at the NEGATIVE-Y end), keel/ground plane at z=0, stern at origin. The default export converts (x,y,z)→(x,z,−y) so the GLB lands +Y up / +Z forward and the bow ends at max +Z. Never pass export_up/export_forward (gone in 5.x). Validate with the shipped probe: scripts/blender-export-glb.py --expect-bow parses the RAW GLB. UNMARKED geometry is checked by a stern-origin heuristic (reports, not proof); for a SEMANTIC guarantee add an empty named exactly `FORWARD_MARKER` at the bow — strict mode then requires EXACTLY one such marker whose world-z equals the TRUE decoded vertex extreme (). It exits 1 on rejection, 0 on acceptance, 2 on invalid arguments.
- Bounding box: L×W×H = {exact meters}
- Poly budget: {e.g. hull <= 3k tris, total <= 8k} — use quads, no ngons in curved areas
- Materials: {exact list} each a Principled BSDF named exactly: {names} with baseColor {hex}, metalness {0-1}, roughness {0-1}, clearcoat/emission {as needed}
- UVs: {none / one shared 0-1 tile} / textures: {no external files — pack colors only} / or attach exact texture names if an allowed asset path is given
- Extra: {windshield arch, seat curves, weld seams, etc.}
EXPORT: bpy.ops.export_scene.gltf(filepath={path}.glb, export_format='GLB', use_selection=True, export_apply=True). Note: export_up/export_forward no longer exist in Blender 5.x — do NOT pass them.
DELIVER: write the .glb to {absolute path}, then re-import via bpy and report (scripts/blender-export-glb.py does this end-to-end): bbox min/max/size, TRIANGLE count, material names, and the orientation verdict — bow must be at max +Z, height on Y.
OUTPUT FORMAT: report = model name, final poly count, bbox, materials. Then STOP.
```

## 3. Game programming (Three.js) → `anthropic/claude-opus-5.5`

```
ROLE: Senior Three.js engineer patching ONE feature into an existing single-file game.
PROJECT FILE: {absolute path}. READ IT FULLY FIRST — work from the real code, never from a summary.
FEATURE: {one feature, precisely worded — e.g. "add a skid-mark trail that fades after 6s"}
HARD CONSTRAINTS (do not violate):
- Three.js r187 via CDN import maps. Code-only files from npm three@0.187.0 (unpkg or jsdelivr npm) MAY be imported; models/textures MUST come from https://cdn.jsdelivr.net/gh/mrdoob/three.js@r187/examples/... (npm strips them)
- The file has ONE renderer path (WebGL) by default — a WebGPU path only exists if the file's code shows one. Work with the paths that ACTUALLY exist; if the feature needs WebGPU-only APIs and only WebGL exists, say so in your report instead of inventing a path.
- Single HTML file, no bundler, no node_modules, no new runtime deps unless justified with license + size note.
- Mobile: keep draw calls low, instance or reuse geometry, auto low-end mode is {on/off}.
- Controls follow the engine contract: D / joystick-right turns the bow SCREEN-RIGHT (h -= steer*k*dt); W/up = forward, S/down = reverse (velocity may go negative); held keys tracked as a Set. Do not invert steering or gate controls behind isTouch.
- Expose debug hooks on window.__{...} for every new mechanic.
PERFORMANCE BUDGET: {frame budget ms, target geometry counts}
DELIVER: minimal patch (diff-style) or the full updated file — apply to the file yourself and verify it parses.
VERIFY: state exactly how to test the feature in a browser and what numbers prove it works (e.g. "speed must settle <= 26 m/s").
IF ANYTHING ABOVE IS AMBIGUOUS: ask before coding.
```

## 4. Lighting & texture design → `anthropic/claude-opus-5.5`

```
ROLE: Lighting TD. Tune the light rig + material response of an existing Three.js scene.
PROJECT FILE: {absolute path}. READ IT FULLY FIRST.
MOOD/TIME: {e.g. "sunset over a mountain lake, warm west sun, cool shadow fill"}
CURRENT RIG: {what exists — sun dir, hemi/sky, env HDR or procedural, fog range}
TARGETS: primary subject = {object, material}, palette = {hex family for water/foliage/rocks/sky}
HARD CONSTRAINTS:
- Renderers: inspect the project — IF it uses the WebGPU path (WaterMesh + SkyMesh + bloom) tune that; if it uses the classic Water.js GLSL path (uniform `reflectivity`, default 1.0 — keep <= 0.4) tune that; otherwise just match whatever lighting the project ACTUALLY has. Do not assume water or bloom exist.
- Shadow budget: {e.g. one 2048 directional shadow, no cascades}
- No paid/closed assets: Poly Haven (CC0) / ambientCG (CC0) by default; three.js example assets ONLY after per-asset LICENSE audit — the repo license covers code, not individual models/textures (e.g. the Mixamo-style human GLBs carry individual provenance). Never ship an example asset on the strength of its containing repo's license ().
- Tone mapping ACESFilmic (AgX optional on WebGPU; boilerplate defaults ACES), exposure target {value}, fog must reach horizon color.
VERIFY: give exact acceptance numbers, e.g. "water row luminance std-dev >= 12, no pure-black clamped regions".
```

## 5. Map & terrain → `anthropic/claude-opus-5.5`

```
ROLE: Environment artist. Generate/populate a playable terrain for a Three.js game.
PROJECT FILE: {absolute path} (read it fully) · WORLD: {size in meters/ha, height budget, biome}
DELIVERABLES: {heightfield data or GLB terrain + scatter lists: trees/rocks/grass positions with counts}
CONSTRAINTS:
- Method: {procedural noise fields + erosion passes in JS, or Blender ANT Landscape exported GLB, or heightmap image}
- Limits: {vertex budget, instance cap e.g. <= 2,500 trees, no per-frame workload}
- Playability: {player moves at X m/s; slopes <= N degrees; shoreline/reachability rules}
- Shore/water: IF the project has a water plane (commonly at y=0), terrain must meet it cleanly; otherwise integrate with the project's actual ground surfaces.
- Free sources only: {ambientCG/Poly Haven} for textures; gltfpack optimization on export.
VERIFY: report draw-call count, triangle count, and the min/max elevation; confirm no floating or buried objects.
```

---

## Delivering a delegation
1. Pick the template, fill EVERY placeholder. Paste into delegate_task with a context that repeats the HARD SPECS (children see no history).
2. If the target model needs pinning: set config.yaml delegation.provider=openrouter + delegation.model=<id> first (or ask the user to).
3. Verify the output yourself; on failure, one bounded correction retry (delegate_task action='continue'), then fix locally.
