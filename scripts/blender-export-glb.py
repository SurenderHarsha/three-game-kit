#!/usr/bin/env python3
# SPDX-License-Identifier: CC0-1.0
"""Three Game Kit — headless Blender GLB export + probe.

Requires a Python environment with the Blender `bpy` module available
(a headless Blender install). Run from the repository root:

  python3 scripts/blender-export-glb.py [--blend in.blend] [--out out.glb] [--build '<python snippet>'] [--expect-bow]

Modes:
  1. --blend <file.blend> : open the existing scene, export its ACTIVE scene meshes.
  2. --build '<snippet>'  : run snippet as bpy code on a CLEAN scene, then export.
  3. neither               : demo mode (tapered hull, capped ends, outward normals).

AXIS RULE (verified on Blender 5.3 at the SERIALIZED-FILE level — the probe parses
the raw GLB): the default export converts authored (x, y, z) to glTF (x, z, -y).
So author in Blender's NATIVE convention: +Z UP, and FORWARD = -Y (bow at the
negative-Y end). Result in glTF: +Y up, +Z forward, ground/waterline at y=0 (keel
may sit below for watercraft). Never trust a bpy re-import probe alone: it
reverses the conversion and hides axis mistakes — this script reports BOTH the
raw glTF-space view (authoritative, WORLD-space after full hierarchy
composition) and the round-trip (diagnostics).
Blender 5.x: do NOT pass export_up/export_forward (kwargs gone).
`export_apply=True` applies modifiers at export; it does NOT normalize origins.

SEMANTIC ORIENTATION is provenance-driven, not inferred from bbox asymmetry:
- If a node is named exactly FORWARD_MARKER, --expect-bow requires that node's world
  z to be the forward extreme (> 0 and equal to the aggregate max z, within tol).
- Without the marker, the bow check is reported and enforced as a HEURISTIC on
  the AGGREGATE world bounds (stern-origin +Z convention), never as proof of
  semantic facing.

EXIT CODES: 0 = accepted, 1 = rejected. The JSON report is the ONLY thing on
stdout (progress, help and errors go to stderr) and is strict (allow_nan=False)
on EVERY path including argument errors.
"""
import argparse, contextlib, json, math, os, re, struct, sys, tempfile

# ---------------------------------------------------------------- demo hull
def build_demo():
    """Tapered 6m v-hull in BLENDER-NATIVE axes (+Z up, forward = -Y, bow at
    the negative-Y end). The exporter converts to glTF +Y-up/+Z-forward."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stations = [
        (0.0,  0.10, 0.22, 0.34, 0.62),
        (-0.7, 0.35, 0.42, 0.50, 0.80),
        (-1.8, 0.62, 0.66, 0.72, 0.92),
        (-3.0, 0.70, 0.72, 0.76, 0.95),
        (-4.4, 0.45, 0.48, 0.52, 0.72),
        (-5.4, 0.18, 0.30, 0.42, 0.38),
        (-6.0, 0.02, 0.25, 0.40, 0.14),
    ]
    n = len(stations)
    verts, faces = [], []
    # 5 points per station: keel(0), chine+(1), gunwale+(2), gunwale-(3), chine-(4)
    # Blender-NATIVE point = (x, y, z): x = half-beam, y = station (0 stern,
    # negative toward bow), z = HEIGHT (keel below ground z=0, deck above).
    for y, k, c, g, b in stations:
        verts += [(0.0, y, -k), (b - 0.10, y, c), (b, y, g), (-b, y, g), (-(b - 0.10), y, c)]
    def v(i, p):
        return i * 5 + p
    for i in range(n - 1):
        faces += [
            (v(i,0), v(i,1), v(i+1,1), v(i+1,0)),    # bottom right
            (v(i,0), v(i+1,0), v(i+1,4), v(i,4)),    # bottom left
            (v(i,1), v(i,2), v(i+1,2), v(i+1,1)),    # side right
            (v(i,4), v(i+1,4), v(i+1,3), v(i,3)),    # side left
            (v(i,3), v(i+1,3), v(i+1,2), v(i,2)),    # deck strip (CCW from above -> +Z)
        ]
    # end caps (full 5-vertex ngons INCLUDING the keel; winding repaired below)
    faces += [
        (v(0,0), v(0,1), v(0,2), v(0,3), v(0,4)),           # stern transom
        (v(n-1,0), v(n-1,1), v(n-1,2), v(n-1,3), v(n-1,4)), # bow cap
    ]
    mesh = bpy.data.meshes.new("Hull")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    _repair_outward(mesh)
    obj = bpy.data.objects.new("Hull", mesh)
    bpy.context.collection.objects.link(obj)
    mat = bpy.data.materials.new("paint_red")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.62, 0.035, 0.045, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.38
        bsdf.inputs["Metallic"].default_value = 0.0
    obj.data.materials.append(mat)
    return [obj]

def _repair_outward(mesh):
    """Flip faces whose normal opposes centroid-to-center direction. Convex-ish
    closed hull heuristic — safe for the demo, advisory for general models."""
    cx = sum(v.co.x for v in mesh.vertices) / max(1, len(mesh.vertices))
    cy = sum(v.co.y for v in mesh.vertices) / max(1, len(mesh.vertices))
    cz = sum(v.co.z for v in mesh.vertices) / max(1, len(mesh.vertices))
    flipped = 0
    for p in mesh.polygons:
        n = p.normal
        c = (p.center.x - cx, p.center.y - cy, p.center.z - cz)
        if n.x * c[0] + n.y * c[1] + n.z * c[2] < 0:
            try:
                p.flip()
                flipped += 1
            except AttributeError:
                pass
    if flipped:
        mesh.update()

@contextlib.contextmanager
def stdout_to_stderr():
    """bpy/glTF internals print ERROR/Draco chatter to STDOUT; borrow the
    stdout fd as stderr during export/probe so the report is the ONLY stdout."""
    sys.stdout.flush()
    real = os.dup(1)
    os.dup2(2, 1)
    try:
        yield
    finally:
        sys.stdout.flush()
        os.dup2(real, 1)
        os.close(real)

# ---------------------------------------------------------------- export
def export_glb(path):
    """Export the ACTIVE scene to a NEW file at `path`. Raises on operator
    cancellation or missing output — the report must never describe a stale
    file ()."""
    import bpy
    bpy.ops.object.select_all(action="DESELECT")
    result = bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=False, export_apply=True)
    if "FINISHED" not in str(result):
        raise RuntimeError("GLB export failed: " + str(result))
    if not os.path.isfile(path) or os.path.getsize(path) == 0:
        raise RuntimeError("GLB export produced no output at " + path)

# ------------------------------------------------------------- raw GLB probe
def parse_glb(path):
    """Node transforms + POSITION accessor bounds parsed from the RAW GLB.
    All matrix math is glTF column-major (); roots come from the ACTIVE
    scene (, M04C); world bounds are composed over the full hierarchy with
    a progress guard against cyclic hierarchies (M04D)."""
    with open(path, "rb") as f:
        hdr = f.read(12)
        if hdr[:4] != b"glTF" or len(hdr) != 12:
            raise ValueError("not a GLB")
        length = struct.unpack("<I", hdr[8:12])[0]
        data = f.read(length - 12)
    jlen = struct.unpack("<I", data[0:4])[0]   # chunkLength (bytes 4:8 are chunkType)
    j = json.loads(data[8:8 + jlen].decode("utf-8"))
    nodes = j.get("nodes", [])
    meshes = j.get("meshes", [])
    accessors = j.get("accessors", [])
    scenes = j.get("scenes", [])
    active_scene = j.get("scene", 0)
    scene_roots = set(scenes[active_scene].get("nodes", [])) if scenes else set()
    out = {"node_rotations": [], "prim_bounds": [], "scene_roots": sorted(scene_roots)}

    for i, nd in enumerate(nodes):
        is_root = i in scene_roots          # roots of the ACTIVE scene, not "not a child"
        if "matrix" in nd:
            m = nd["matrix"]
            sub = [m[i] for i in (0,1,2,4,5,6,8,9,10)]   # 3x3 sub-block; translation stays at 12,13,14
            off_diag = max((abs(sub[i]) for i in range(9) if i not in (0,4,8)), default=0.0)
            # : rotation-only policy, uniform for TRS and matrix roots —
            # uniform scale + translation are ALLOWED; only a genuine rotation
            # (off-diagonal, non-uniform scale, or a mirror) is a failure.
            d0, d1, d2 = sub[0], sub[4], sub[8]
            det = (d0*(d1*d2 - sub[5]*sub[7])
                   - sub[1]*(sub[3]*d2 - sub[5]*sub[6])
                   + sub[2]*(sub[3]*sub[7] - d1*sub[6]))
            uniform = max((abs(d0-d1), abs(d1-d2), abs(d0-d2))) < 1e-3
            out["node_rotations"].append({"index": i, "name": nd.get("name", ""), "root": is_root,
                "type": "matrix", "identity": uniform and off_diag < 1e-3 and det > 0})
        elif "rotation" in nd:
            q = nd["rotation"]
            out["node_rotations"].append({"index": i, "name": nd.get("name", ""), "root": is_root,
                "type": "quat",
                "identity": all(abs(x) < 1e-4 for x in q[:3]) and abs(abs(q[3]) - 1.0) < 1e-4})
        else:
            out["node_rotations"].append({"index": i, "name": nd.get("name", ""), "root": is_root,
                "type": "none"})

    for m in meshes:
        for prim in m.get("primitives", []):
            pos = prim.get("attributes", {}).get("POSITION")
            if pos is None or pos >= len(accessors):
                continue
            acc = accessors[pos]
            if "min" in acc and "max" in acc:
                out["prim_bounds"].append({"min": [round(x, 4) for x in acc["min"]],
                                           "max": [round(x, 4) for x in acc["max"]]})

    def trs_matrix(nd):
        """Column-major TRS (glTF convention). Scale multiplies ONLY the basis
        columns (0..11); translation (12,13,14) is never scaled ()."""
        if "matrix" in nd:
            return list(nd["matrix"])
        tx, ty, tz = nd.get("translation", [0, 0, 0])
        sx, sy, sz = nd.get("scale", [1, 1, 1])
        x, y, z, w = nd.get("rotation", [0, 0, 0, 1])
        return [
            (1 - 2*(y*y + z*z)) * sx, (2*(x*y + z*w)) * sx,      (2*(x*z - y*w)) * sx,     0,
            (2*(x*y - z*w)) * sy,     (1 - 2*(x*x + z*z)) * sy,  (2*(y*z + x*w)) * sy,    0,
            (2*(x*z + y*w)) * sz,     (2*(y*z - x*w)) * sz,      (1 - 2*(x*x + y*y)) * sz, 0,
            tx, ty, tz, 1,
        ]
    def mul4(a, b):
        """Column-major 4x4 multiply: result[c][r] = sum_k a[k][r] * b[c][k]."""
        return [sum(a[k*4 + r] * b[c*4 + k] for k in range(4))
                for c in range(4) for r in range(4)]
    def xform(m, p):
        x, y, z = p
        w = m[3]*x + m[7]*y + m[11]*z + m[15] or 1.0
        return ((m[0]*x + m[4]*y + m[8]*z + m[12]) / w,
                (m[1]*x + m[5]*y + m[9]*z + m[13]) / w,
                (m[2]*x + m[6]*y + m[10]*z + m[14]) / w)

    # : iterative children-first traversal from the ACTIVE scene roots —
    # no repeated parent scans; explicit cycle/multiply-parent/parented-to-
    # non-root invariants. : nodes reachable from OTHER scenes are legal
    # and reported separately; only true orphans are unreachable.
    world = {}
    order = []
    for i in scene_roots:
        if i < len(nodes):
            world[i] = trs_matrix(nodes[i])
            order.append(i)
    stack = list(order)
    while stack:
        i = stack.pop()
        for c in nodes[i].get("children", []):
            if not (0 <= c < len(nodes)):
                raise ValueError("child index out of range: %d" % c)
            if c in world:
                raise ValueError("node %d has multiple parents or a cyclic hierarchy" % c)
            world[c] = mul4(world[i], trs_matrix(nodes[c]))
            order.append(c)
            stack.append(c)
    other_scene_roots = set()
    for si, sc in enumerate(scenes):
        if si == active_scene:
            continue
        other_scene_roots.update(sc.get("nodes", []))
    other_world = {}
    for i in other_scene_roots:
        if 0 <= i < len(nodes) and i not in world:
            other_world[i] = trs_matrix(nodes[i])
    ostack = list(other_world)
    while ostack:
        i = ostack.pop()
        for c in nodes[i].get("children", []):
            if 0 <= c < len(nodes) and c not in world and c not in other_world:
                other_world[c] = mul4(other_world[i], trs_matrix(nodes[c]))
                ostack.append(c)
    out["nodes_other_scenes"] = sorted(other_world)
    out["unreachable_nodes"] = sorted(i for i in range(len(nodes)) if i not in world and i not in other_world)

    wb = []
    for i, nd in enumerate(nodes):
        if "mesh" not in nd or i not in world:
            continue
        m = meshes[nd["mesh"]]
        for prim in m.get("primitives", []):
            pos = prim.get("attributes", {}).get("POSITION")
            if pos is None or pos >= len(accessors):
                continue
            acc = accessors[pos]
            if "min" not in acc or "max" not in acc:
                continue
            corners = [xform(world[i], (a, b, c))
                       for a in (acc["min"][0], acc["max"][0])
                       for b in (acc["min"][1], acc["max"][1])
                       for c in (acc["min"][2], acc["max"][2])]
            wb.append({"min": [round(min(p[a] for p in corners), 4) for a in range(3)],
                       "max": [round(max(p[a] for p in corners), 4) for a in range(3)]})
    out["world_bounds"] = wb
    if wb:
        out["world_aggregate"] = {
            "min": [round(min(b["min"][a] for b in wb), 4) for a in range(3)],
            "max": [round(max(b["max"][a] for b in wb), 4) for a in range(3)],
        }
    # Semantic markers: ONLY a node named exactly FORWARD_MARKER is authoritative.
    # Any other bow-ish names are hints (reported, never enforced).
    out["markers_explicit"] = [
        {"index": i, "world_z": round(world[i][14], 4)}
        for i, nd in enumerate(nodes)
        if nd.get("name", "") == "FORWARD_MARKER" and i in world
    ]
    out["markers_hint"] = [
        {"name": nd.get("name", ""), "world_z": round(world[i][14], 4)}
        for i, nd in enumerate(nodes)
        if re.search(r"(bow|fwd|forward|front|nose|prow)$", nd.get("name", ""), re.I)
        and nd.get("name", "") != "FORWARD_MARKER" and i in world
    ]
    # : STRICT orientation evidence — decode uncompressed FLOAT POSITION
    # vertices from the BIN chunk and compose each node's world transform onto
    # the ACTUAL vertices (NOT accessor AABB corners): the true forward
    # extreme. Falls back to decoded=False with a reason when the export is
    # compressed/non-float (the validation then degrades to the labeled AABB
    # fallback — never presented as a semantic proof).
    buffer_views = j.get("bufferViews", [])
    bin_data = None
    bl = data[8 + jlen: 12 + jlen]
    if len(bl) == 4:
        bin_data = data[12 + jlen: 12 + jlen + struct.unpack("<I", bl)[0]]
    strict = {"decoded": False, "reason": "no BIN chunk"}
    if bin_data is not None:
        mn = [float("inf")] * 3
        mx = [float("-inf")] * 3
        counted = 0
        failed = None
        for i, nd in enumerate(nodes):
            if "mesh" not in nd or i not in world:
                continue
            m = world[i]
            for prim in meshes[nd["mesh"]].get("primitives", []):
                pos = prim.get("attributes", {}).get("POSITION")
                if pos is None or pos >= len(accessors):
                    continue
                acc = accessors[pos]
                if acc.get("componentType") != 5126 or acc.get("type") != "VEC3":
                    failed = "non-float POSITION accessor %d" % pos
                    break
                bv = acc.get("bufferView")
                if bv is None or bv >= len(buffer_views):
                    failed = "POSITION accessor %d has no bufferView" % pos
                    break
                view = buffer_views[bv]
                start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
                stride = acc.get("byteStride", view.get("byteStride", 12))
                count = acc.get("count", 0)
                if start + count * stride > len(bin_data):
                    failed = "POSITION accessor %d out of BIN bounds" % pos
                    break
                for k in range(count):
                    off = start + k * stride
                    x, y, z = struct.unpack_from("<fff", bin_data, off)
                    w = m[3]*x + m[7]*y + m[11]*z + m[15] or 1.0
                    tx = (m[0]*x + m[4]*y + m[8]*z + m[12]) / w
                    ty = (m[1]*x + m[5]*y + m[9]*z + m[13]) / w
                    tz = (m[2]*x + m[6]*y + m[10]*z + m[14]) / w
                    if tz < mn[2]: mn[2] = tz
                    if tz > mx[2]: mx[2] = tz
                    if tx < mn[0]: mn[0] = tx
                    if tx > mx[0]: mx[0] = tx
                    if ty < mn[1]: mn[1] = ty
                    if ty > mx[1]: mx[1] = ty
                    counted += 1
            if failed:
                break
        if failed:
            strict = {"decoded": False, "reason": failed}
        elif counted > 0:
            strict = {"decoded": True, "vertices": counted,
                      "min": [round(v, 4) for v in mn], "max": [round(v, 4) for v in mx],
                      "true_max_z": round(mx[2], 4), "true_min_z": round(mn[2], 4)}
        else:
            strict = {"decoded": False, "reason": "no decodable POSITION data"}
    out["world_strict"] = strict
    return out

# ------------------------------------------------- bpy round-trip probe (secondary)
def probe_blender(path):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    mats = sorted({m.name for o in objects for m in o.data.materials if m})
    tris = 0
    verts = 0
    for o in objects:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
        verts += len(o.data.vertices)
    # NOTE: never min()/max() mathutils Vectors — their ordering is a partial
    # component-wise compare; min() returns the first-iterated vertex instead
    # of the true bound. Track each axis explicitly:
    mn = [float("inf")] * 3
    mx = [float("-inf")] * 3
    for o in objects:
        for vv in o.data.vertices:
            w = o.matrix_world @ vv.co
            for a in range(3):
                if w[a] < mn[a]: mn[a] = w[a]
                if w[a] > mx[a]: mx[a] = w[a]
    if not objects:                       # empty scene: finite placeholder, the gate rejects it
        mn = [0.0, 0.0, 0.0]; mx = [0.0, 0.0, 0.0]
    return {"roundtrip_meshes": len(objects), "roundtrip_tris": tris, "roundtrip_verts": verts,
            "roundtrip_materials": mats,
            "roundtrip_bbox": {"min": [round(x, 3) for x in mn], "max": [round(x, 3) for x in mx],
                               "size": [round(mx[a] - mn[a], 3) for a in range(3)]}}

# ---------------------------------------------------------------- assertions
def assert_ok(glb, circ, expect_bow):
    problems = []
    if circ["roundtrip_meshes"] == 0:
        problems.append("no meshes exported")
    if circ.get("roundtrip_verts", 0) == 0:
        problems.append("exported geometry has no vertices")
    if not glb["prim_bounds"]:
        problems.append("no POSITION accessors with min/max")
    for b in glb["prim_bounds"]:
        if not all(abs(x) < 1e7 for x in b["min"] + b["max"]):
            problems.append("non-finite bounds")
    if glb.get("unreachable_nodes"):
        problems.append("orphaned nodes (not reachable from any scene): " + str(glb["unreachable_nodes"][:5]))
    for r in glb["node_rotations"]:
        if not r.get("root"):
            continue                       # child rotations are legitimate (articulation)
        if r["type"] == "quat" and not r["identity"]:
            problems.append(f"scene-root node #{r['index']} '{r['name']}' has non-identity rotation — check axis handling")
        if r["type"] == "matrix" and not r["identity"]:
            problems.append(f"scene-root node #{r['index']} '{r['name']}' matrix carries a rotation or mirror — check axis handling")
    if expect_bow:
        agg = glb.get("world_aggregate")
        explicit = glb.get("markers_explicit") or []
        strict = glb.get("world_strict") or {}
        if agg:
            wmin, wmax = agg["min"], agg["max"]
            if explicit:
                # : strict orientation requires EXACTLY ONE authoritative
                # marker; when POSITION is decodable the marker must equal the
                # TRUE transformed vertex extreme (AABB fallback is labeled).
                if len(explicit) != 1:
                    problems.append("strict orientation requires exactly one FORWARD_MARKER marker (found %d)" % len(explicit))
                else:
                    mz = explicit[0]["world_z"]
                    if strict.get("decoded"):
                        if not (mz > 1e-3 and abs(strict["true_max_z"] - mz) < 1e-3):
                            problems.append("FORWARD_MARKER marker is not the true forward (+Z max) vertex extreme")
                    elif not (mz > 1e-3 and abs(wmax[2] - mz) < 1e-3):
                        problems.append("FORWARD_MARKER marker is not the forward (+Z max) AABB extreme (strict decode unavailable: %s)"
                                        % strict.get("reason", "?"))
            else:
                # heuristic on AGGREGATE AABB bounds — convention, not semantics
                if wmax[2] <= 0 or wmax[2] <= abs(wmin[2]) + 1e-4:
                    problems.append("aggregate bounds violate stern-origin +Z convention (max z must be > 0 and beyond |min z|)")
        else:
            problems.append("no world-space mesh bounds for bow check")
    return problems

def emit_report(report):
    print(json.dumps(report, indent=2, allow_nan=False), flush=True)   # strict JSON

def main():
    # -h/--help is an intentional human-readable path on stderr; every other
    # path MUST emit strict JSON on stdout ().
    if any(a in ("-h", "--help") for a in sys.argv[1:]):
        print(__doc__, file=sys.stderr)
        sys.exit(0)
        return
    ap = argparse.ArgumentParser(add_help=False)
    ap.add_argument("--blend", default=None)
    ap.add_argument("--out", default="model.glb")
    ap.add_argument("--build", default=None)
    ap.add_argument("--expect-bow", action="store_true",
                    help="fail unless the forward end sits at +Z")
    try:
        args = ap.parse_args()
    except SystemExit:
        emit_report({"error": True, "accepted": False, "problems": ["invalid arguments (see --help)"]})
        sys.exit(2)
        return

    destination = os.path.abspath(args.out)
    parent = os.path.dirname(destination)
    problems = None
    glb = circ = None
    size = 0
    try:
        # bpy import, export and probe ALL inside the redirect: no native
        # chatter can leak into the JSON stream; unique temp workspace on the
        # destination filesystem makes a stale publish impossible () and
        # the destination is untouched on rejection by construction.
        with stdout_to_stderr():
            import bpy  # noqa
            print(f"[blender {bpy.app.version_string}] export -> {args.out}", file=sys.stderr)
            if args.build:
                bpy.ops.wm.read_factory_settings(use_empty=True)   # clean scene: no default cube
                exec(args.build, {"bpy": bpy})                      # single namespace: snippet fns see bpy
            elif args.blend:
                bpy.ops.wm.open_mainfile(filepath=args.blend)
            else:
                print("[demo] building tapered demo hull", file=sys.stderr)
                build_demo()
            with tempfile.TemporaryDirectory(prefix=".three-kit-export-", dir=parent) as ws:
                tmp = os.path.join(ws, "model.glb")   # unique fresh file; exporter needs .glb
                export_glb(tmp)
                size = os.path.getsize(tmp)
                glb = parse_glb(tmp)
                circ = probe_blender(tmp)
                problems = assert_ok(glb, circ, args.expect_bow)
                if not problems:
                    os.replace(tmp, destination)
                    # : the SHIPPED artifact itself must exist and be
                    # nonempty — do not claim a publish that did not land.
                    if not os.path.isfile(destination) or os.path.getsize(destination) == 0:
                        problems = ["published destination missing/empty: " + destination]
    except Exception as e:   # every failure path still emits strict JSON ()
        emit_report({"error": True, "accepted": False, "problems": ["unhandled: " + str(e)]})
        print("ERROR: " + str(e), file=sys.stderr)
        sys.exit(1)
    report = {
        "file": os.path.basename(destination),
        "bytes": size,
        "accepted": not problems,
        "problems": problems or [],
        "bow_kind": (("marker-strict" if glb.get("world_strict", {}).get("decoded") else "marker-aabb")
                     if glb.get("markers_explicit") else ("heuristic" if glb.get("world_aggregate") else "none")),
        "gltf_space": glb,
        **circ,
    }
    emit_report(report)
    if problems:
        print("REJECTED: " + "; ".join(problems), file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
