# Contributing

Contributions are welcome, including bug fixes, documentation,
helper improvements, and new gameplay examples.

## Project principles

- Keep the game runtime build-free.
- Preserve native ES module support.
- Avoid unnecessary runtime dependencies.
- Keep gameplay separate from the shared game shell.
- Prefer small, reusable modules with explicit interfaces.
- Preserve deterministic test behavior.
- Use repository-relative paths.
- Do not commit machine-specific configuration or generated artifacts.

## Development setup

Create a Python virtual environment and install the development tools.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
```

## Running the game

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/.

## Required checks

Before submitting a change, run:

```bash
python scripts/run_helpers.py
python scripts/run_recipes.py
```

Both commands must succeed.

Add or update tests when changing runtime behavior.

## Adding a helper module

- Keep the module self-contained where practical.
- Use native ES module exports.
- Document its public interface.
- Add tests to the helper test page.
- Update the expected suite count when appropriate.
- Update the README module table.

## Adding a gameplay recipe

- Follow the existing recipe structure.
- Export `setup(ctx)` and `checks(ctx)`.
- Include meaningful acceptance assertions.
- Update the recipe acceptance suite and expected recipe count.
- Add a corresponding entry to `docs/game-recipes.md`.

## Third-party material

Do not add third-party code or assets without identifying their
source, license, and redistribution requirements.

Update `THIRD_PARTY.md` when introducing a dependency.

## Pull requests

Explain:

- What changed.
- Why the change is useful.
- How it was tested.
- Whether existing APIs or gameplay behavior changed.

## Licensing of contributions

By submitting an original contribution, you agree to make it available
under CC0 1.0 Universal, as described in `LICENSE`, and confirm that you
have the necessary rights to do so.

Separately licensed third-party material must be explicitly identified.