# Third-party software and materials

The original code and documentation in this repository are released
under CC0 1.0 Universal.

That dedication does not apply to third-party software, assets,
trademarks, or separately licensed materials.

## Runtime dependencies

| Project | Version | License | Distribution |
|---|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) | 0.187.0 | MIT | CDN |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | 0.10.1 | MIT | CDN |

The three.js addons are distributed as part of three.js.

## Optional authoring tools

| Project | Reference version | License |
|---|---|---|
| [Blender](https://www.blender.org/) | 5.3.1 | GNU GPL |
| [gltfpack](https://github.com/zeux/meshoptimizer) | 1.3 | MIT |

## Development and testing

| Project | Purpose | License |
|---|---|---|
| [Playwright](https://github.com/microsoft/playwright) | Browser automation | Apache-2.0 |
| [Chromium](https://www.chromium.org/) | Browser testing | BSD-style and third-party licenses |

## Redistribution

The default game shell references runtime dependencies through a CDN.
The optional authoring tools are not bundled with the kit.

If you vendor or redistribute third-party dependencies, preserve the
copyright notices and license terms required by their respective
licenses.

Games created using this kit may contain separately licensed software
and assets. Review those licenses before distributing a game.

## Additional libraries

The libraries listed in `docs/engine-libraries.md` are recommendations
unless explicitly included in the repository. Each retains its own
license.
