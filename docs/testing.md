# Testing

The kit has two browser test layers and one asset-pipeline tool.

| Layer | Coverage | Browser requirement | Command |
|---|---|---|---|
| Helper suites | 19 suites over the 17 `lib/` modules | Any modern browser; no WebGL | `python scripts/run_helpers.py` |
| Recipe acceptance | 10 executable gameplay recipes (boot, reset, acceptance checks) | Chromium with a working WebGL2 context | `python scripts/run_recipes.py` |
| GLB gate | Raw-glTF world-space/orientation validation | None (headless Blender + Python) | `scripts/blender-export-glb.py` |

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
```

On Linux, install Chromium's system dependencies with
`python -m playwright install --with-deps chromium`.

If you already have a Chromium/Chrome binary, point both runners at it
instead of the Playwright download:

```bash
export CHROMIUM_BIN=/path/to/chromium
```

## Required checks

A passing helper test run must:

- Execute all 19 expected helper suites.
- Report zero failed suites.
- Produce no uncaught JavaScript errors.
- Exit with status 0.

A passing gameplay acceptance run must:

- Start an isolated local HTTP server.
- Establish a real browser-level CDP connection.
- Create a working WebGL rendering context.
- Load all ten gameplay recipes.
- Reach the expected readiness state for each recipe.
- Execute each recipe's acceptance checks.
- Report failures and timeouts explicitly.
- Exit with status 0 only when all ten recipes pass.

Missing suites, skipped recipes, browser startup failures, and
timeouts are failures rather than successful test runs.

## Manual inspection

Start the local server and open:

- http://127.0.0.1:8000/ — the runnable demonstration.
- http://127.0.0.1:8000/tests/helpers.html — the helper test page
  (prints a JSON report; no WebGL required).

## Troubleshooting

- **"Chromium not found"** — run `python -m playwright install chromium`,
  or set `CHROMIUM_BIN` to an existing browser.
- **WebGL unavailable in headless Chromium** — the recipe runner starts
  the browser with SwiftShader software rendering; verify WebGL2 exists
  on your machine: open a page and run
  `Boolean(document.createElement('canvas').getContext('webgl2'))`.
- **CDN failures** — the import map requires network access. Verify the
  pins in `templates/game-boilerplate.html` are reachable (they are
  tested by the browser suites).
- **Timeouts** — both runners wait up to 60 s per page. Slow machines
  with software rendering may need the timeout raised in the script.
