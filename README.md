# Three Game Kit

![browser tests](https://github.com/SurenderHarsha/three-game-kit/actions/workflows/test.yml/badge.svg)

A zero-build game development kit for creating browser games with three.js.

Start with a single HTML entry point, add reusable ES modules, and
customize one of ten executable gameplay recipes. No bundler, framework,
or npm installation is required to run a game.

Designed for indie developers, rapid prototyping, and AI-assisted game
development.

- WebGL-first game shell
- 17 reusable JavaScript helper modules
- 10 executable gameplay recipes
- Keyboard, touch, and gamepad input
- Deterministic test hooks
- Headless browser acceptance tests
- Optional Blender-to-GLB asset pipeline

## Quick start

Clone the repository:

```bash
git clone https://github.com/SurenderHarsha/three-game-kit.git
cd three-game-kit
```

Start a local HTTP server:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

On Windows, you can also use:

```powershell
py -m http.server 8000 --bind 127.0.0.1
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in a modern browser.

The default demonstration runs directly from `index.html`.

No build step is required. The default configuration loads external
JavaScript dependencies from a CDN, so an internet connection is
required.

Do not open the HTML file directly using `file://`. Use an HTTP server
so browser module imports and asset requests work correctly.

## What's included

| Component | Purpose |
|---|---|
| [Game shell](templates/game-boilerplate.html) | Renderer, camera, input, loading, and game lifecycle |
| [Helper modules](lib/) | Reusable game-development utilities |
| [Game recipes](recipes/) | Executable gameplay examples |
| [Documentation](docs/) | Integration guides and technical references |
| [Asset tools](scripts/blender-export-glb.py) | Optional headless GLB export and validation |
| [Browser tests](tests/) | Helper-module test page |
| [Acceptance suite](scripts/run_recipes.py) | Automated browser tests for gameplay recipes |

## Build your first game

### 1. Start with the working demonstration

Keep a copy of the original `index.html` and inspect the gameplay
recipe it loads.

The default example uses
[recipe-02.js](recipes/recipe-02.js), a lane runner.

### 2. Create your own gameplay module

Copy a recipe into a new file in the same directory:

```bash
cp recipes/recipe-02.js recipes/my-game.js
```

Change the demo's gameplay module reference from
`./recipes/recipe-02.js` to `./recipes/my-game.js`.

Keeping the file in `recipes/` preserves its relative module imports.

### 3. Customize the gameplay

Change the scene, movement, scoring, controls, and game rules inside
your gameplay module.

Keep the shared renderer and loading lifecycle in the game shell.

### 4. Run and verify

Refresh the local browser page and check the developer console for
errors.

See the [integration guide](docs/integration.md) for the gameplay
interface, asset loading, and lifecycle details.

To start without an existing game, copy
[the clean boilerplate](templates/game-boilerplate.html) to a new HTML
file at the repository root.

## How it works

The HTML shell initializes three.js, creates the renderer and camera,
sets up input, and manages loading and readiness.

Gameplay is installed through a shared `window.__game` interface with
update, camera, and reset hooks.

Recipes export two entry points:

- `setup(ctx)` — installs gameplay using the supplied runtime context.
- `checks(ctx)` — runs acceptance checks against the recipe.

The kit uses native ES modules and an import map. Local helpers are
loaded with relative imports, while external dependencies are resolved
through the import map.

See [docs/integration.md](docs/integration.md) for the complete contract.

## Helper modules

| Module | Purpose |
|---|---|
| [math](lib/math.js) | Mathematical utilities |
| [random](lib/random.js) | Random-number utilities |
| [time](lib/time.js) | Timing and simulation utilities |
| [pool](lib/pool.js) | Object reuse and pooling |
| [events](lib/events.js) | Event-based communication |
| [machine](lib/machine.js) | State machines |
| [save](lib/save.js) | Game-state persistence |
| [stats](lib/stats.js) | Statistics and counters |
| [input](lib/input.js) | Player input |
| [camera](lib/camera.js) | Camera behavior |
| [world](lib/world.js) | World and scene utilities |
| [water](lib/water.js) | Water-related behavior |
| [collision](lib/collision.js) | Collision utilities |
| [fx](lib/fx.js) | Visual effects |
| [hud](lib/hud.js) | Heads-up displays |
| [audio](lib/audio.js) | Audio utilities |
| [ai](lib/ai.js) | Gameplay AI behavior |

## Game recipes

| Recipe | Composition |
|---|---|
| [01](recipes/recipe-01.js) | Tank game |
| [02](recipes/recipe-02.js) | Lane runner |
| [03](recipes/recipe-03.js) | Chase-camera vehicle |
| [04](recipes/recipe-04.js) | Platformer |
| [05](recipes/recipe-05.js) | Clicker |
| [06](recipes/recipe-06.js) | Rhythm boss |
| [07](recipes/recipe-07.js) | Boat |
| [08](recipes/recipe-08.js) | Companion |
| [09](recipes/recipe-09.js) | Flock |
| [10](recipes/recipe-10.js) | Cinematic tour |

Read [Game Recipes](docs/game-recipes.md) for the design and
implementation notes behind each composition.

## Project structure

```text
index.html    Runnable demonstration
templates/    Clean game starting points
lib/          Reusable runtime modules
recipes/      Executable gameplay examples
docs/         Integration and reference documentation
scripts/      Development, export, and testing tools
tests/        Browser test fixtures
```

## Dependencies

### Runtime

| Dependency | Pinned version | Purpose |
|---|---|---|
| three | 0.187.0 | Rendering and three.js addons |
| three-mesh-bvh | 0.10.1 | Spatial acceleration |

Runtime dependencies are loaded through the HTML import map.

### Optional asset authoring

| Tool | Reference version |
|---|---|
| Blender | 5.3.1 |
| gltfpack | 1.3 |

These tools are not required to run the game shell or games that use
procedurally generated geometry.

See [Engine Libraries](docs/engine-libraries.md) for dependency,
licensing, and integration notes.

## Testing

Development tests require Python and a Chromium browser.

Create a virtual environment:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
```

On Windows, activate the environment using:

```powershell
.venv\Scripts\Activate.ps1
```

Run the helper-module tests:

```bash
python scripts/run_helpers.py
```

Run all ten gameplay acceptance tests:

```bash
python scripts/run_recipes.py
```

Both commands must exit successfully.

To inspect the helper tests manually, start the local HTTP server and
open:

[http://127.0.0.1:8000/tests/helpers.html](http://127.0.0.1:8000/tests/helpers.html)

The helper tests do not require WebGL. Gameplay acceptance tests require
a browser with WebGL support.

See [Testing](docs/testing.md) for browser setup and troubleshooting.

## Working with AI coding assistants

The repository is organized around a small, explicit integration
contract.

When using a coding assistant, provide:

1. [Integration guide](docs/integration.md)
2. [Game boilerplate](templates/game-boilerplate.html)
3. The closest matching [game recipe](recipes/)
4. Any relevant modules from [lib/](lib/)

Keep gameplay changes separate from the shared runtime where possible.
Run the browser tests after modifying shared behavior.

Optional task-specific prompts are available in
[Delegation Prompts](docs/delegation-prompts.md).

## Documentation

- [Integration and runtime architecture](docs/integration.md)
- [Game recipes](docs/game-recipes.md)
- [Engine libraries and dependency versions](docs/engine-libraries.md)
- [Testing](docs/testing.md)
- [Delegation prompts](docs/delegation-prompts.md)

## Browser support

Use a modern browser with ES modules, import maps, and the WebGL
capabilities required by the pinned three.js release.

Automated browser tests run in headless Chromium. Other browsers should
be tested separately before shipping a game.

Some browser features, including audio playback, may require a user
gesture.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

To the extent possible under law, the contributors have waived all
copyright and related or neighboring rights to their original
contributions to this project under CC0 1.0 Universal.

You may copy, modify, redistribute, and use the original kit, including
in commercial games, without an attribution requirement under CC0.

See [LICENSE](LICENSE) for the complete legal text.

Third-party dependencies, tools, and separately licensed materials
retain their respective licenses. See [THIRD_PARTY.md](THIRD_PARTY.md).
