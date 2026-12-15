#!/usr/bin/env python3
# SPDX-License-Identifier: CC0-1.0

"""Run the browser-based helper test suites (tests/helpers.html, no WebGL)."""

import json
import os
import sys
import threading

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
EXPECTED_SUITES = 19
TIMEOUT_MS = 60_000


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def main() -> int:
    handler = partial(QuietHandler, directory=str(ROOT))

    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = threading.Thread(
            target=server.serve_forever,
            daemon=True,
        )
        thread.start()

        port = server.server_address[1]
        url = f"http://127.0.0.1:{port}/tests/helpers.html"

        try:
            with sync_playwright() as playwright:
                options = {"headless": True}

                chromium_bin = os.environ.get("CHROMIUM_BIN")
                if chromium_bin:
                    options["executable_path"] = chromium_bin

                browser = playwright.chromium.launch(**options)

                try:
                    page = browser.new_page()
                    errors = []

                    page.on(
                        "pageerror",
                        lambda error: errors.append(str(error)),
                    )

                    page.on(
                        "console",
                        lambda message: print(
                            f"[browser:{message.type}] {message.text}"
                        ),
                    )

                    print(f"Running helper tests: {url}")

                    response = page.goto(
                        url,
                        wait_until="domcontentloaded",
                        timeout=TIMEOUT_MS,
                    )

                    if response is None or not response.ok:
                        raise RuntimeError(
                            "Could not load the helper test page"
                        )

                    page.wait_for_function(
                        "() => window.__HELPER_TEST_RESULT__?.done === true",
                        timeout=TIMEOUT_MS,
                    )

                    result = page.evaluate(
                        "() => window.__HELPER_TEST_RESULT__"
                    )

                    print(json.dumps(result, indent=2))

                    if errors:
                        print(
                            "Uncaught browser errors:",
                            file=sys.stderr,
                        )

                        for error in errors:
                            print(error, file=sys.stderr)

                        return 1

                    if result.get("suites") != EXPECTED_SUITES:
                        print(
                            f"Expected {EXPECTED_SUITES} suites, "
                            f"received {result.get('suites')}",
                            file=sys.stderr,
                        )
                        return 1

                    if result.get("failed") != 0:
                        print(
                            "Helper test failures detected.",
                            file=sys.stderr,
                        )
                        return 1

                    print(
                        f"PASS: {EXPECTED_SUITES} helper suites"
                    )
                    return 0

                finally:
                    browser.close()

        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    raise SystemExit(main())