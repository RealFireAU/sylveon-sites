"""
Render Sylveon-style ribbons with Blender.

Each ribbon in ribbons.json is built as a real 3D strip that follows a path
through space: it tapers from a rounded root, twists where told to, and widens
into a swallowtail with rounded prongs. Colour bands are painted across it from
the tip, and it is drawn in a flat, cartoon style with outlines.

Run with Blender 5.0 (from the repository root):

    blender -b -P scripts/ribbons/render.py               # every ribbon
    blender -b -P scripts/ribbons/render.py -- sample     # just "sample"

or with the bpy Python module:  python scripts/ribbons/render.py [names]

Writes public/images/ribbons/<name>.png and scripts/ribbons/blend/<name>.blend,
which opens in Blender to look at the ribbon in 3D or adjust it by hand.
"""

import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CONFIG = os.path.join(HERE, "ribbons.json")
IMAGE_DIR = os.path.join(ROOT, "public", "images", "ribbons")
BLEND_DIR = os.path.join(HERE, "blend")

ROWS = 360  # cross-sections along the ribbon
COLUMNS = 40  # divisions across it (even, so the fork's notch falls on one)


# ---------------------------------------------------------------- helpers


def smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def hex_rgb(h):
    h = h.lstrip("#")
    # Linear colour, so "Standard" view output shows the hex value as given.
    return tuple(srgb_to_linear(int(h[i : i + 2], 16) / 255) for i in (0, 2, 4))


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def catmull_rom(points, samples_per_span=80):
    """A smooth curve through every point (centripetal Catmull-Rom)."""
    pts = [Vector(p) for p in points]
    pts = [pts[0] + (pts[0] - pts[1])] + pts + [pts[-1] + (pts[-1] - pts[-2])]
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]

        def tj(ti, a, b):
            return ti + max(1e-6, (b - a).length) ** 0.5

        t0 = 0.0
        t1 = tj(t0, p0, p1)
        t2 = tj(t1, p1, p2)
        t3 = tj(t2, p2, p3)
        for k in range(samples_per_span):
            t = t1 + (t2 - t1) * k / samples_per_span
            a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
            a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
            b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
            out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    out.append(pts[-2].copy())
    return out


class Path:
    """The centre line, measured by length, with a frame that turns with it
    as little as possible (parallel transport), starting flat to the viewer."""

    def __init__(self, points):
        dense = catmull_rom(points)
        self.pts = dense
        self.cum = [0.0]
        for a, b in zip(dense, dense[1:]):
            self.cum.append(self.cum[-1] + (b - a).length)
        self.length = self.cum[-1]
        n = len(dense)
        self.tan = []
        for i in range(n):
            a = dense[max(0, i - 1)]
            b = dense[min(n - 1, i + 1)]
            self.tan.append((b - a).normalized())
        # Across the ribbon: in the page plane at the start, then carried along.
        up = Vector((0, 0, 1))
        across = up.cross(self.tan[0])
        if across.length < 1e-6:
            across = Vector((0, 1, 0)).cross(self.tan[0])
        across.normalize()
        self.across = [across]
        for i in range(1, n):
            q = self.tan[i - 1].rotation_difference(self.tan[i])
            a = q @ self.across[-1]
            a = (a - a.dot(self.tan[i]) * self.tan[i]).normalized()
            self.across.append(a)

    def at(self, s):
        """Centre, tangent, across and normal at distance s along the path."""
        s = min(self.length, max(0.0, s))
        lo, hi = 0, len(self.cum) - 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if self.cum[mid] <= s:
                lo = mid
            else:
                hi = mid
        span = self.cum[hi] - self.cum[lo] or 1.0
        k = (s - self.cum[lo]) / span
        c = self.pts[lo].lerp(self.pts[hi], k)
        t = self.tan[lo].lerp(self.tan[hi], k).normalized()
        a = self.across[lo].lerp(self.across[hi], k)
        a = (a - a.dot(t) * t).normalized()
        return c, t, a, t.cross(a).normalized()


# ---------------------------------------------------------------- geometry


def build_mesh(name, r):
    path = Path(r["path"])
    L = path.length
    T = r["thickness"]

    def width(s):
        flare_start = L - 2.2 * T
        w = T * (1 - r["taper"] * (1 - smooth(s / (0.4 * L))))
        return w * (1 + r["flare"] * smooth((s - flare_start) / (2.2 * T)))

    # Twists: each turns the ribbon over (half a turn) across `length` widths,
    # about a line `pivot` of the way from its centre to one edge, so one edge
    # carries on smoothly while the other rolls over it.
    twists = sorted(r.get("twists", []), key=lambda t: t["at"])

    def twist_state(s):
        shift, face = 0.0, 1.0
        for tw in twists:
            half = tw.get("length", 5) * T / 2
            prog = smooth((s - tw["at"] * L + half) / (2 * half))
            pivot = tw.get("pivot", 0.7)
            if prog <= 0:
                break
            if prog >= 1:
                shift = 2 * pivot - shift
                face = -face
                continue
            return shift, face, pivot, math.pi * prog * tw.get("turns", 1)
        return shift, face, 0.0, 0.0

    # The outline in "cloth" coordinates: v runs across (-1 to 1). Each
    # column starts at the rounded root and ends at the forked tip.
    w_root = width(0)
    w_tip = width(L)
    fork = r["fork"] * w_tip

    def start(v):
        return (w_root / 2) * (1 - math.sqrt(max(0.0, 1 - v * v)))

    def end(v):
        a = abs(v)
        knee = 0.6
        if a <= knee:  # into the notch
            return L - fork * (1 - a / knee) ** 2
        corner = 0.42 * (w_tip / 2)  # rounded outer corner of each prong
        x = (a - knee) / (1 - knee)
        return L - corner * (1 - math.sqrt(max(0.0, 1 - x * x)))

    verts, band, faces = [], [], []
    for j in range(COLUMNS + 1):
        v = -1 + 2 * j / COLUMNS
        s0, s1 = start(v), end(v)
        for k in range(ROWS + 1):
            s = s0 + (s1 - s0) * k / ROWS
            c, t, a, n = path.at(s)
            hw = width(s) / 2
            shift, face, pivot, turn = twist_state(s)
            across = shift + face * v
            if turn:
                d = across - pivot
                p = c + a * (pivot * hw) + (a * math.cos(turn) + n * math.sin(turn)) * (d * hw)
            else:
                p = c + a * (across * hw)
            verts.append(p)
            # Distance from the tip in widths, bowed so bands curve toward it.
            band.append((L - s) / T + r["bandCurve"] * (1 - v * v))
    for j in range(COLUMNS):
        for k in range(ROWS):
            i0 = j * (ROWS + 1) + k
            i1 = (j + 1) * (ROWS + 1) + k
            faces.append((i0, i0 + 1, i1 + 1, i1))

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in verts], [], faces)
    attr = mesh.attributes.new("band", "FLOAT", "POINT")
    attr.data.foreach_set("value", band)
    mesh.shade_smooth()
    return mesh


# ---------------------------------------------------------------- material


LIGHT = Vector((-0.45, 0.55, 0.7)).normalized()  # upper left, toward the viewer


def build_material(r):
    m = bpy.data.materials.new("ribbon")
    if not m.node_tree:  # Blender 5 materials come with nodes
        m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    link = nt.links.new

    out = N("ShaderNodeOutputMaterial")
    emit = N("ShaderNodeEmission")
    link(emit.outputs["Emission"], out.inputs["Surface"])

    # Colour bands, read from the distance-to-tip painted on the mesh.
    attr = N("ShaderNodeAttribute")
    attr.attribute_name = "band"
    scale = N("ShaderNodeMath")
    scale.operation = "DIVIDE"
    scale.inputs[1].default_value = 8.0
    link(attr.outputs["Fac"], scale.inputs[0])
    ramp = N("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    bands = sorted(r["bands"], key=lambda b: b["fromTip"])
    els = ramp.color_ramp.elements
    while len(els) < len(bands):
        els.new(0.5)
    for el, b in zip(els, bands):
        el.position = b["fromTip"] / 8.0
        el.color = (*hex_rgb(b["color"]), 1)
    link(scale.outputs[0], ramp.inputs["Fac"])

    # Back of the cloth: the same colours, leaning mauve.
    geo = N("ShaderNodeNewGeometry")
    back = N("ShaderNodeMix")
    back.data_type = "RGBA"
    back.blend_type = "MIX"
    back.inputs["B"].default_value = (*hex_rgb(r["backTint"]), 1)
    tint = N("ShaderNodeMath")
    tint.operation = "MULTIPLY"
    tint.inputs[1].default_value = 0.22
    link(geo.outputs["Backfacing"], tint.inputs[0])
    link(tint.outputs[0], back.inputs["Factor"])
    link(ramp.outputs["Color"], back.inputs["A"])

    # Cartoon light: two flat shadow steps and a satin highlight.
    lit = N("ShaderNodeVectorMath")
    lit.operation = "DOT_PRODUCT"
    lit.inputs[1].default_value = tuple(LIGHT)
    link(geo.outputs["Normal"], lit.inputs[0])
    steps = N("ShaderNodeValToRGB")
    steps.color_ramp.interpolation = "CONSTANT"
    e = steps.color_ramp.elements
    e[0].position, e[0].color = 0.0, (0.42, 0.42, 0.42, 1)  # deep shadow
    e[1].position, e[1].color = 0.62, (0.0, 0.0, 0.0, 1)  # lit
    mid = e.new(0.3)
    mid.color = (0.2, 0.2, 0.2, 1)  # half shadow
    remap = N("ShaderNodeMapRange")
    remap.inputs["From Min"].default_value = -1
    link(lit.outputs["Value"], remap.inputs["Value"])
    link(remap.outputs["Result"], steps.inputs["Fac"])
    shade = N("ShaderNodeMix")
    shade.data_type = "RGBA"
    shade.inputs["B"].default_value = (*hex_rgb("#8c6a8c"), 1)
    link(steps.outputs["Color"], shade.inputs["Factor"])
    link(back.outputs["Result"], shade.inputs["A"])

    half = (LIGHT + Vector((0, 0, 1))).normalized()
    spec = N("ShaderNodeVectorMath")
    spec.operation = "DOT_PRODUCT"
    spec.inputs[1].default_value = tuple(half)
    link(geo.outputs["Normal"], spec.inputs[0])
    sheen_ramp = N("ShaderNodeValToRGB")
    sheen_ramp.color_ramp.interpolation = "CONSTANT"
    se = sheen_ramp.color_ramp.elements
    se[0].position, se[0].color = 0.0, (0, 0, 0, 1)
    se[1].position, se[1].color = 0.985, (0.45, 0.45, 0.45, 1)
    link(spec.outputs["Value"], sheen_ramp.inputs["Fac"])
    sheen = N("ShaderNodeMix")
    sheen.data_type = "RGBA"
    sheen.inputs["B"].default_value = (1, 1, 1, 1)
    link(sheen_ramp.outputs["Color"], sheen.inputs["Factor"])
    link(shade.outputs["Result"], sheen.inputs["A"])
    link(sheen.outputs["Result"], emit.inputs["Color"])

    # Tidy the node layout for anyone opening the .blend.
    for i, node in enumerate([attr, scale, ramp, geo, tint, back, lit, remap, steps, shade, spec, sheen_ramp, sheen, emit, out]):
        node.location = (i * 220 - 1600, (i % 3) * -220)
    return m


# ---------------------------------------------------------------- outlines


# A Freestyle style module, filled in per kind of line. Edges (BORDER) are the
# cloth's outer edges; folds (FOLD) are silhouettes inside it, where the
# surface turns away from view. Each visible stretch of line is chained up,
# then thinned to nothing over `taper` px at any end where it disappears
# behind cloth, after a gap of `trim` px. A line that closes on itself (an
# edge seen whole) keeps full width all round.
OUTLINE_MODULE = """
from freestyle.types import Operators, Nature, StrokeShader
from freestyle.predicates import (
    AndUP1D, NotUP1D, QuantitativeInvisibilityUP1D, TrueUP1D, pyNatureUP1D,
)
from freestyle.chainingiterators import ChainSilhouetteIterator
from freestyle.shaders import ConstantColorShader, SamplingShader

visible = QuantitativeInvisibilityUP1D(0)
border = pyNatureUP1D(Nature.BORDER)
fold = AndUP1D(pyNatureUP1D(Nature.SILHOUETTE), NotUP1D(border))
kind = border if "{kind}" == "BORDER" else fold
wanted = AndUP1D(visible, kind)


class EndEarly(StrokeShader):
    def shade(self, stroke):
        n = len(stroke)
        if n < 2:
            return
        length = stroke.length_2d
        closed = (stroke[0].point - stroke[n - 1].point).length < 1.0 and length > 4.0
        for v in stroke:
            d = min(v.curvilinear_abscissa, length - v.curvilinear_abscissa)
            f = 1.0
            if not closed:
                x = max(0.0, min(1.0, (d - {trim}) / max(0.01, {taper})))
                f = x * x * (3 - 2 * x)
            v.attribute.thickness = ({thickness} / 2 * f, {thickness} / 2 * f)


Operators.select(wanted)
Operators.bidirectional_chain(ChainSilhouetteIterator(), NotUP1D(wanted))
Operators.create(TrueUP1D(), [
    SamplingShader(1.0),
    EndEarly(),
    ConstantColorShader({colour[0]}, {colour[1]}, {colour[2]}),
])
"""


# ---------------------------------------------------------------- scene


def render(r):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    mesh = build_mesh(r["name"], r)
    obj = bpy.data.objects.new(r["name"], mesh)
    scene.collection.objects.link(obj)
    mesh.materials.append(build_material(r))

    # Orthographic camera looking down at the page, tilted so depth shows.
    cam_data = bpy.data.cameras.new("camera")
    cam_data.type = "ORTHO"
    cam = bpy.data.objects.new("camera", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    tilt = math.radians(r["cameraTilt"])
    rot = Matrix.Rotation(tilt, 4, "X")
    cam.matrix_world = rot
    view = rot.inverted()
    pts = [view @ v.co for v in mesh.vertices]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    pad = r["thickness"] * 0.15
    w = max(xs) - min(xs) + 2 * pad
    h = max(ys) - min(ys) + 2 * pad
    centre = Vector(((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, max(zs) + 10))
    cam.matrix_world = rot @ Matrix.Translation(centre)
    cam_data.ortho_scale = max(w, h)
    cam_data.clip_end = 100

    ppu = r["pixelsPerUnit"]
    scene.render.resolution_x = max(16, round(w * ppu))
    scene.render.resolution_y = max(16, round(h * ppu))
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    # Outlines, drawn the way the reference art does: the ribbon's edges are
    # outlined, but where an edge runs under a fold its line stops a little
    # short and tapers off, and the fold itself gets at most a short, thin,
    # tapered stroke, never a solid line across.
    scene.render.use_freestyle = True
    scene.render.line_thickness_mode = "ABSOLUTE"
    scene.render.line_thickness = 1.0
    fs = bpy.context.view_layer.freestyle_settings
    fs.mode = "SCRIPT"
    for old in list(fs.linesets):
        fs.linesets.remove(old)
    px = r["outline"] * ppu / 160
    colour = hex_rgb(r["outlineColor"])
    for name, kind, thickness, trim, taper in (
        ("edges", "BORDER", px, r["edgeGap"] * px, r["edgeTaper"] * px),
        ("folds", "FOLD", px * r["foldWidth"], r["foldGap"] * px, r["foldTaper"] * px),
    ):
        if thickness <= 0:
            continue
        text = bpy.data.texts.new(f"outline_{name}.py")
        text.write(OUTLINE_MODULE.format(kind=kind, thickness=thickness, trim=trim, taper=taper, colour=colour))
        module = fs.modules.new()
        module.script = text

    os.makedirs(IMAGE_DIR, exist_ok=True)
    os.makedirs(BLEND_DIR, exist_ok=True)
    scene.render.filepath = os.path.join(IMAGE_DIR, r["name"] + ".png")
    bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, r["name"] + ".blend"))
    print(f"ribbon {r['name']}: {scene.render.resolution_x}×{scene.render.resolution_y} → {scene.render.filepath}")


def main():
    with open(CONFIG) as f:
        cfg = json.load(f)
    names = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    names = [n for n in names if not n.endswith(".py")]
    for r in cfg["ribbons"]:
        if names and r["name"] not in names:
            continue
        render({**cfg["defaults"], **r})


main()
