# Three Game Kit — Open-Source Library Index

All entries were checked free/open-source on the dates cited; re-audit per-asset LICENSES before shipping (see the human/NPC note in §10). three.js **r187 (2026-10-30)** is the target: the TSL WebGPURenderer is now mainline and PMREM was rebuilt — re-verify env-map code when upgrading. Renderer-agnostic rows work under BOTH the WebGL fallback and WebGPURenderer.

## 1. Physics & simulation (default: Rapier3D)
| Repo/Tool | URL | License | Use |
|---|---|---|---|
| Rapier.js (`@dimforge/rapier3d-compat`) | https://rapier.rs/docs/user_guides/javascript/ (repo: dimforge/rapier) | Apache-2.0 | **Default rigid-body core** — WASM sim, renderer-agnostic, ships r187 addon jsm/physics/RapierPhysics.js + vehicle/character/joints examples. Use the `-compat` build (base64-embedded wasm, ~2.9 MB) to dodge .wasm MIME/COOP headers. No GPU involvement: identical under both renderers. |
| Ammo.js | https://github.com/kripken/ammo.js | Zlib | Bullet port. Keep ONLY for **soft bodies** (btSoftBody rope/cloth/volume — r187 physics_ammo_* examples) that Rapier cannot do. Dormant but stable. |
| cannon-es | https://github.com/pmndrs/cannon-es | MIT | Pure-JS alternative (no shared adapter with Rapier — pick ONE engine per project); fine <= ~100 bodies; lightweight mobile tier. |
| Oimo.js | https://github.com/lo-th/Oimo.js | MIT | Tiny zero-dep demo tier; author's lo-th/phy supersedes it — skip unless size-critical. |
| PhysX (physx-js-webidl) | https://github.com/fabmax/physx-js-webidl | MIT bindings / BSD-3 SDK | NVIDIA PhysX 5.x on web: vehicles, articulations, D6 joints, character controller. Heavier integration (low-level API, separate .wasm) — only for articulation/vehicle fidelity. |
| three-mesh-bvh | https://github.com/gkjohnson/three-mesh-bvh | MIT | **Gameplay collision/queries layer** — BVH-accelerated raycast/shapecast; standard CPU build (optional GPU-accelerated construction), query via shapecast/raycast. |
| Cloth (r187 official) | https://threejs.org/examples/webgpu_compute_cloth.html | MIT | TSL compute cloth (WebGPU path); ammo.js for CPU soft bodies elsewhere. Mind per-vertex counts on mobile. |
| Particles/fluids (r187 official) | https://threejs.org/examples/webgpu_compute_particles_fluid.html | MIT | MLS-MPM fluid + 100k-particle snow/rain: the foam/splash/debris base. WebGL fallback = webgl_gpgpu_water ping-pong textures. |

## 2. Navigation & AI
| Repo/Tool | URL | License | Use |
|---|---|---|---|
| recast-navigation | https://github.com/isaac-mason/recast-navigation-js | MIT | **Navmesh build + Detour pathfinding + crowd** in WASM, from three.js BufferGeometry (solo/tiled). ~24k npm downloads/wk. |
| three-pathfinding | https://github.com/donmccurdy/three-pathfinding | MIT | Pure-JS A* + funnel over precomputed zones; pairs with recast for GLTF navmesh export. |
| Yuka | https://github.com/Mugen87/yuka | MIT | **NPC brain**: steering, FSM, perception, navmesh. By three.js core dev. Dormant since 2023 but complete/stable. |

## 3. Water / ocean
| Repo/Tool | URL | License | Use |
|---|---|---|---|
| WaterMesh (r187) | examples/jsm/objects/WaterMesh.js via jsdelivr gh mirror | MIT | **WebGPU water** (TSL NodeMaterial, size/distortionScale/sunDirection). NOT FFT — normal-mapped reflective. |
| Water2.js vs Water2Mesh.js | examples/jsm/objects/Water2.js + Water2Mesh.js | MIT | GOTCHA: in r187 Water2Mesh is TSL and **WebGPU-only**; Water2.js is GLSL for the WebGL path. The classic Water.js (single 'Water' class, flow-free) is the verified WebGL default. Pick per renderer so the fallback survives. |
| fft-ocean | https://github.com/jbouny/fft-ocean | MIT | Tessendorf FFT ('Simulating Ocean Water'; GPU Gems 1 Ch.1 popularized it): choppiness, foam, sun specular — WebGL-era GLSL (maintained fork of david.li/waves); port to TSL for WebGPU. Only when the look demands spectral seas. |

## 4. Lighting / rendering / post / IBL (default: three.js built-ins + Poly Haven)
| Repo/Tool | URL | License | Use |
|---|---|---|---|
| three.js r187 core | https://github.com/mrdoob/three.js | MIT | Built-in: AgX/ACES/Neutral tonemapping, PMREMGenerator, PCF/PCFSoft/VSM, physical light units. AO/bloom/SSR are TSL addon nodes (below). |
| GTAONode (AO) | https://threejs.org/docs/pages/GTAONode.html | MIT | Ground-truth AO, TSL, works on both backends; resolutionScale 0.5 is a tested starting point, not a guarantee. |
| SSRNode / SSRPass | https://threejs.org/docs/pages/SSRNode.html | MIT | Screen-space reflections: TSL node on RenderPipeline (WebGPU), SSRPass on WebGL EffectComposer. |
| BloomNode / UnrealBloomPass | https://threejs.org/docs/pages/BloomNode.html | MIT | WebGPU bloom(node,...) vs WebGL UnrealBloomPass; chain with GTAO + TAA. |
| pmndrs/postprocessing | https://github.com/pmndrs/postprocessing | Zlib | WebGL EffectComposer stack (bloom, SSAO, SMAA, god rays) — active; on WebGPU prefer the TSL nodes. (N8AO is a separate package.) |
| PCSS / CSM | https://threejs.org/examples/webgl_shadowmap_pcss.html · webgl_shadowmap_csm.html | MIT | Contact-hardening soft shadows (GLSL; needs TSL port for WebGPU) + directional cascades (CSMShadowNode for WebGPU). |
| Sky / SkyMesh | https://threejs.org/examples/webgl_shaders_sky.html | MIT | Analytic Preetham skydome; Sky = WebGL ShaderMaterial, SkyMesh = WebGPU TSL sampleable. Cheaper than HDR env. |
| three-gpu-pathtracer | https://github.com/gkjohnson/three-gpu-pathtracer | MIT | Offline path-traced camera/preview for benchmark-quality lighting/reflections (OIDN denoise; Standard/Physical materials only). |
| Volumetric light (r187) | https://threejs.org/examples/webgpu_volume_lighting.html | MIT | Raymarched volumetrics (WebGPU TSL); god-rays radial blur for WebGL fallback. |

## 5. Terrain / environment / foliage
| Repo/Tool | URL | License | Use |
|---|---|---|---|
| A.N.T. Landscape | Blender built-in (official free extension; enable once in Preferences) | GPL-2.0+ | **Default Blender terrain**: procedural landmasses + built-in eroder; bake GLB or export heightmap. Works headless in bpy. (mtourne/landscape-tool is 404.) |
| Sapling Tree Gen | Blender built-in (official free extension) | GPL-2.0+ | Default parametric trees — bake then InstancedMesh at runtime. |
| OpenScatter | https://github.com/joseph-wardle/openscatter | GPL-3.0 | **Foliage scatter** (GScatter/Graswald lineage; GScatter itself unmaintained, paid account). Geometry-node fork, Blender 4.2–5.2. |
| TerraForge3D | https://github.com/Jaysmito101/TerraForge3D | MIT | **Best free World Machine/Gaea alternative**: node terrain + erosion + texture bake, exports GLB direct. (World Machine free tier is non-commercial; Gaea/Terragen Pro are paid.) |
| simplex-noise + jwagner/terrain | https://github.com/jwagner/simplex-noise | MIT | De-facto JS noise; build own FBM terrain (the linked terrain demo repo is unlicensed — reference only). |
| ez-tree | https://github.com/dgreenheck/ez-tree | MIT | Active JS procedural tree generator (1.8k★). Alt: proctree.js (BSD-3). |
| THREE.Terrain | https://github.com/IceCreamYou/THREE.Terrain | MIT | 2014-era but the classic pattern source (diamond-square, scatterMeshes). Modern path: GPU noise + InstancedMesh. |
| hydraulic-erosion | https://github.com/tessapower/hydraulic-erosion | MIT (README; no LICENSE file — verify before shipping) | Live 3D erosion in three.js; SebLague's is unlicensed reference-only. |

## 6. Architecture / engines to borrow from
| Repo/Tool | URL | License | Use |
|---|---|---|---|
| Babylon.js | https://github.com/BabylonJS/Babylon.js | Apache-2.0 | Production WebGPU-first engine — borrow WebGPU renderer architecture, asset container, ubo material patterns. |
| PlayCanvas Engine | https://github.com/playcanvas/engine | MIT | Powers open AAA-grade web games ('After the Flood'); borrow component/asset-pipeline patterns. |
| bitecs | https://github.com/NateTheGreatt/bitECS | MPL-2.0 | **ECS core**: SOA, archetype queries. (ECSY archived — do NOT build on it.) Re-license to MIT pending (#212) — legal check before shipping. |

## 7. Animation & mocap
| Repo/Tool | URL | License | Use |
|---|---|---|---|
| AnimationMixer + BVHLoader | three.js docs / three/addons/loaders/BVHLoader.js | MIT | AnimationMixer is core; BVHLoader is an ADDON requiring an explicit import. Skinned + morph clips, crossfade, additive, NLA layering; BVHLoader ingests raw mocap. |
| CMU mocap database | http://mocap.cs.cmu.edu | free w/ attribution | Classic BVH locomotion clips for prototyping. |
| camera-controls | https://github.com/yomotsu/camera-controls | MIT | **Camera/cinematic base** (5.4M weekly dl): damping, boundaries, cinematic tweens — use instead of DIY. |
| Mixamo | https://www.mixamo.com | free service, NOT OSS | Handy rigged clips; treat as PAID-ALT for shipped games (accounts, TOS). |

## 8. 2D (AAA browser 2D)
| Repo/Tool | URL | License | Use |
|---|---|---|---|
| PixiJS v8 | https://github.com/pixijs/pixijs | MIT | **The 2D stack**: WebGL/WebGPU renderers, spritesheets, ParticleContainer — composited as a sibling canvas to three.js. |
| Rive (runtime) | https://github.com/rive-app/rive-wasm | MIT runtime | State-machine vector animation; free Spine replacement. Spine/Spyke are PAID — never use. |
| nipplejs | https://github.com/yoannmoinet/nipplejs | MIT | Virtual touch joystick (analog vector out) — the mobile-control default. |

## 9. Asset pipeline & shipping (CRITICAL — run on every export)
| Repo/Tool | URL | License | Use |
|---|---|---|---|
| gltfpack (meshoptimizer) | https://github.com/zeux/meshoptimizer | MIT | **Ship-size lever**: `-cc` meshopt compression, `-tc` KTX2 textures, quantization, LOD, instancing. Load side: import MeshoptDecoder and call GLTFLoader.setMeshoptDecoder (and setKTX2Loader). Size cuts are asset-dependent — measure. |
| glTF-Transform | https://github.com/donmccurdy/glTF-Transform | MIT | Node/CLI SDK: draco/meshopt/ktx2, dedup, flatten, join — CI-able build step after Blender/TerraForge export. |
| Draco / KTX2 / Basis | three.js add-ons | Apache-2.0 / BSD | Compressed geometry + UASTC textures; don't double-compress (meshopt OR draco per asset). |

## 9b. Verified dependency pins ( — empirical, 2026-12-14)

The following were LOADED in a real headless browser (Chromium) or executed locally; record the evidence date whenever you change a pin:

| Dependency | Pin | Evidence |
|---|---|---|
| three (module) | `https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js` | template + tests boot; GLTFLoader/RGBELoader/Water addons resolve |
| three addons | `https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/` | `three/addons/objects/Water.js` (classic GLSL Water) instantiated in tests; RGBELoader `loadAsync` + `EquirectangularReflectionMapping` in template |
| three-mesh-bvh | `https://cdn.jsdelivr.net/npm/three-mesh-bvh@0.10.1/build/index.module.js` | `MeshBVH` built over a plane; raycast/ground/overlaps/resolveSphere tests pass |
| Blender (headless) | bpy 5.3.1 @ `a local headless Blender install (bpy 5.3.x)` | `blender-export-glb.py` demo accepted (66 tris), strict marker path verified |
| gltfpack | **v1.3** — fetch on demand: `curl -sL -o https://github.com/zeux/meshoptimizer/releases/download/v1.3/gltfpack-ubuntu.zip` then unzip + `chmod +x` (binaries are NOT durable on disk — scratch is pruned; re-download per use) | `gltfpack -i src.glb -o opt.glb -cc -tc` on the demo produced `EXT_meshopt_compression`+`KHR_mesh_quantization`; the optimized artifact **loads through the real template loader** (MeshoptDecoder) with identical orientation/dimensions (z 0→6, bow forward) — verified in-browser 2026-12-14 |

Provider model IDs (OpenRouter) are **configurable prerequisites** — verify `openai/gpt-6.3-astra`, `anthropic/claude-opus-5.5`, `anthropic/claude-fable-5.2` exist on your provider before delegating; treat them as inputs to the delegation prompts, not guarantees.

## 10. Asset sources (free; licenses vary — audit per asset, CC0 where marked)
| Source | URL | Use |
|---|---|---|
| Poly Haven | https://polyhaven.com | HDRI env maps (16k+) + models + textures via open API → RGBELoader + PMREM. |
| ambientCG | https://ambientcg.com | 1500+ seamless PBR stacks (albedo/normal/rough/metal/AO/height). Watch OpenGL vs DirectX normal flip. |
| Kenney | https://kenney.nl | Game-ready kits, GLTFs, placeholders. |
| three.js examples mirror | https://cdn.jsdelivr.net/gh/mrdoob/three.js@r187/examples/ | MIT code; per-asset licenses | Example models/textures (water normals, HDRIs) — npm `three` strips these. HUMAN/NPC WARNING: Michelle/Soldier/Xbot GLBs use Mixamo-style rigs and carry individual provenance — audit the LICENSE in the three.js repo before shipping; for released games prefer CC0 humans (Quaternius, readyplayer.me CC0 avatars). |

## 11. Audio
| Repo/Tool | URL | License | Use |
|---|---|---|---|
| three.js PositionalAudio | built-in | MIT | 3D spatial audio in-scene. |
| Howler.js | https://github.com/goldfire/howler.js | MIT | Music/SFX buses, sprites, mobile unlock, fade loops (25.5k★). |

---

## Engine defaults (production flow, all free)
- **Rigid bodies/vehicles/ragdolls**: Rapier3D via r187 RapierPhysics addon. **Soft bodies**: ammo.js only. **Gameplay collision**: three-mesh-bvh. **AI/nav**: recast-navigation + three-pathfinding + Yuka. **NPCs**: three.js example humans — INDIVIDUAL provenance, audit per-asset LICENSE before shipping (); prefer CC0 humans (Quaternius, readyplayer.me) for released games; pose via mixamorig* bones.
- **Lighting**: IBL = Poly Haven HDRI → PMREM; sun = Sky/SkyMesh; shadows = PCFSoft + CSM; AO = GTAONode; bloom/SSR = TSL nodes on WebGPU, pmndrs/postprocessing on WebGL. Tone: ACESFilmic (AgX optional on WebGPU).
- **Water**: WaterMesh (WebGPU) / classic Water.js GLSL (WebGL — has a `reflectivity` uniform, default 1.0, keep ≤ 0.4; Water2.js = optional flow-map style). Tone: ACESFilmic (AgX optional on WebGPU).
- **Terrain**: A.N.T. Landscape (Blender) or TerraForge3D, foliage via OpenScatter/Sapling/ez-tree, runtime noise via simplex-noise + InstancedMesh. **Always** gltfpack/glTF-Transform the result.
- **2D**: PixiJS v8 sibling canvas; Rive for 2D skeletal; nipplejs joystick. **ECS**: bitecs. **Camera**: camera-controls or the engine's orbit pattern.
- Verify every integration per SKILL.md §2.4 before spending more tokens on it.
