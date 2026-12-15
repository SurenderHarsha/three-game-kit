#!/usr/bin/env python3
# SPDX-License-Identifier: CC0-1.0

"""Gameplay acceptance suite: run all ten recipes in a real headless browser.

Stages the shell + recipes + lib, serves them over loopback HTTP, launches
Chromium with SwiftShader software WebGL, connects over CDP, loads each recipe
page, runs its acceptance checks, and exits 0 only when all ten pass.

Dependencies: python3 + `pip install -r requirements-dev.txt` (Playwright).
Set CHROMIUM_BIN to use an existing Chromium/Chrome binary instead of
Playwright's download.

Usage:
    python3 scripts/run_recipes.py
    CHROMIUM_BIN=/usr/bin/chromium python3 scripts/run_recipes.py
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time

from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
RECIPE_IDS = [f"{n:02d}" for n in range(1, 11)]
PER_RECIPE_TIMEOUT_S = 90

# The driver stamped into the staged shell page. Loads a recipe module by
# ?recipe=NN, installs it into the window.__game slot, boots it, runs its
# checks, and publishes window.__recipeResults as JSON.
HARNESS_MODULE = r"""
const params = new URLSearchParams(location.search);
const num = params.get('recipe') || '01';
const outEl = document.getElementById('harness-out');
const results = { recipe: num, suite: [], pass: true, error: null };

const ctx = {
  THREE: window.__THREE, scene: window.__scene, camera: window.__camera,
  pawn: window.__pawn, state: window.__state,
  actions: window.__actions, time: window.__time, rng: window.__rng,
  hud: window.__hud, low: window.__low,
  step: window.__step, reset: window.__reset, setPad: window.__setGamepad,
  press: (code, ms = 0.1) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    if (ms > 0) window.__step(Math.max(1, Math.round(ms * 60)), 1 / 60);
    window.dispatchEvent(new KeyboardEvent('keyup', { code }));
  }
};

function check(name, ok, detail = '') {
  results.suite.push({ name, pass: !!ok, detail: String(detail) });
  if (!ok) results.pass = false;
}
function near(a, b, eps = 1e-3) { return Math.abs(a - b) <= eps; }

(async () => {
  try {
    const mod = await import(`./recipes/recipe-${num}.js`);
    const recipe = mod.default;
    window.__game = { update: () => {}, camera: () => {}, reset: () => {} };
    recipe.setup(ctx);
    window.__reset();
    await recipe.checks(ctx, { check, near });
    results.notes = recipe.notes || {};
  } catch (err) {
    results.pass = false;
    results.error = String(err && err.stack || err);
  }
  if (outEl) outEl.textContent = JSON.stringify(results, null, 2);
  window.__recipeResults = results;
})();
"""


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def find_chromium() -> str:
    configured = os.environ.get("CHROMIUM_BIN")
    if configured:
        if not Path(configured).is_file():
            raise RuntimeError(f"CHROMIUM_BIN does not exist: {configured}")
        return configured
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as playwright:
            executable = playwright.chromium.executable_path
        if Path(executable).is_file():
            return executable
    except ImportError:
        pass
    for name in ("chromium", "chromium-browser", "google-chrome", "google-chrome-stable"):
        executable = shutil.which(name)
        if executable:
            return executable
    raise RuntimeError(
        "Chromium not found. Run: python -m playwright install chromium"
    )


@contextmanager
def chromium_browser():
    """Launch headless Chromium with software WebGL; yield the browser CDP
    WebSocket URL (a real browser-level endpoint).

    Some environments (containers without a working Chrome sandbox) crash on
    launch; we retry once with --no-sandbox so CI stays clean while odd hosts
    work. Set CHROMIUM_BIN to pin the browser."""
    profile = tempfile.mkdtemp(prefix="three-game-kit-chromium-")
    base_args = [
        find_chromium(),
        "--headless=new",
        "--remote-debugging-address=127.0.0.1",
        "--remote-debugging-port=0",
        f"--user-data-dir={profile}",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-dev-shm-usage",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "about:blank",
    ]
    browser_ws = None
    process = None
    for args in (base_args, base_args[:1] + ["--no-sandbox"] + base_args[1:]):
        process = subprocess.Popen(args, stdout=subprocess.DEVNULL)
        active_port = Path(profile) / "DevToolsActivePort"
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            if process.poll() is not None:
                break  # exited early -> try next sandbox mode
            try:
                lines = active_port.read_text(encoding="utf-8").splitlines()
                port = int(lines[0])
                with urlopen(f"http://127.0.0.1:{port}/json/version", timeout=2) as response:
                    metadata = json.load(response)
                browser_ws = metadata["webSocketDebuggerUrl"]
                if "/devtools/browser/" not in browser_ws:
                    raise RuntimeError("Expected a browser-level CDP endpoint")
                break
            except (OSError, IndexError, ValueError, KeyError):
                time.sleep(0.1)
        if browser_ws:
            break
    if not browser_ws:
        if process is not None and process.poll() is None:
            process.terminate()
        raise RuntimeError("Chromium did not expose a browser CDP endpoint")
    try:
        yield browser_ws
    finally:
        if process is not None and process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


def stage():
    """Copy shell + lib + recipes into a temp dir and stamp recipe-harness.html."""
    stage_dir = Path(tempfile.mkdtemp(prefix="three-game-kit-recipes-"))
    shutil.copy(ROOT / "templates" / "game-boilerplate.html", stage_dir / "index.html")
    shutil.copytree(ROOT / "lib", stage_dir / "lib")
    shutil.copytree(ROOT / "recipes", stage_dir / "recipes")
    tpl = (stage_dir / "index.html").read_text(encoding="utf-8")
    if not tpl.rstrip().endswith("</html>"):
        raise RuntimeError("template is not a complete HTML document")
    body = tpl.rstrip()[: tpl.rfind("</body>")]
    body += (
        '<pre id="harness-out" style="display:none"></pre>\n'
        '<script type="module">\n' + HARNESS_MODULE + "\n</script>\n</body></html>\n"
    )
    (stage_dir / "recipe-harness.html").write_text(body, encoding="utf-8")
    return stage_dir


@contextmanager
def serve(stage_dir):
    handler = partial(QuietHandler, directory=str(stage_dir))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        port = server.server_address[1]
        yield f"http://127.0.0.1:{port}/recipe-harness.html"


def main() -> int:
    from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeout

    stage_dir = stage()
    print(f"staged: {stage_dir}", file=sys.stderr)
    results = []
    try:
        with serve(stage_dir) as base_url, chromium_browser() as browser_ws:
            with sync_playwright() as playwright:
                browser = playwright.chromium.connect_over_cdp(browser_ws)
                context = browser.contexts[0]
                page = context.pages[0] if context.pages else context.new_page()

                # Refuse to report ten gameplay failures for one missing WebGL2.
                has_webgl2 = page.evaluate(
                    "() => Boolean(document.createElement('canvas').getContext('webgl2'))"
                )
                if not has_webgl2:
                    raise RuntimeError("WebGL2 unavailable in the test browser")

                for rid in RECIPE_IDS:
                    page.goto(f"{base_url}?recipe={rid}&r={int(time.time() * 1000)}")
                    try:
                        page.wait_for_function(
                            "() => window.__recipeResults !== undefined",
                            timeout=PER_RECIPE_TIMEOUT_S * 1000,
                        )
                    except PlaywrightTimeout:
                        results.append((rid, "TIMEOUT", "-"))
                        print(f"RECIPE {rid} TIMEOUT | -", flush=True)
                        continue
                    r = page.evaluate("() => window.__recipeResults")
                    suite = r.get("suite") or []
                    fails = [
                        f"{x['name']}: {x.get('detail')}"
                        for x in suite if not x.get("pass")
                    ]
                    err = r.get("error") or ""
                    detail = "; ".join(fails[:2]) if fails else (
                        str(err)[:90] or f"{len(suite)} checks pass"
                    )
                    ok = bool(r.get("pass"))
                    results.append((rid, "PASS" if ok else "FAIL", detail))
                    print(f"RECIPE {rid} {'PASS' if ok else 'FAIL'} | {detail}", flush=True)
    finally:
        shutil.rmtree(stage_dir, ignore_errors=True)

    passed = sum(1 for _, status, _ in results if status == "PASS")
    failed = len(results) - passed
    print(f"TOTAL: {len(results)} recipes — {passed} pass, {failed} fail")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())