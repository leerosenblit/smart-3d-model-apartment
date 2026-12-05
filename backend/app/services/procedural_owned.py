"""Hand-modelled meshes for the household's own purchases (sofa, rug, kitchen appliances, hook rack, ...).

They plug into ``procedural.build_model``: when a product's title and category match one of ``SPECIAL`` the
dedicated builder below is used instead of the generic per-category one. Same conventions as ``procedural``:
metres, X = width, Y = up, Z = depth, origin bottom-centre on the floor, FRONT = +Z, back (wall side) = -Z.
"""
from __future__ import annotations

import io
import re
from typing import Callable

import numpy as np
import trimesh

from .procedural import (
    Color,
    Ctx,
    box,
    cylinder,
    frustum,
    mix,
    rbox,
    shade,
    tilt,
)

STEEL: Color = (190, 194, 200)
DARK_STEEL: Color = (96, 100, 106)
BLACK_GLASS: Color = (20, 22, 26)
ACACIA: Color = (176, 128, 84)
RATTAN: Color = (214, 184, 134)


def _rot(m: trimesh.Trimesh, deg: float, axis: tuple[float, float, float], point: tuple[float, float, float]) -> trimesh.Trimesh:
    m.apply_transform(trimesh.transformations.rotation_matrix(np.radians(deg), list(axis), list(point)))
    return m


# ----------------------------------------------------------------------------- L-shaped sleeper sofa

def build_l_sectional(c: Ctx) -> list[trimesh.Trimesh]:
    """Charcoal fabric corner sofa: chaise on the left (seen from the front), two-seater on the right,
    three loose back cushions, square flat arms, a block base with pull-out tabs and low dark feet."""
    w, d, h = c.w, c.d, c.h
    main_d = min(d * 0.57, 0.9)  # depth of the two-seater side (chaise is the full depth)
    arm_w = 0.17 * w / 2.17
    feet = 0.045
    base_top = 0.40 * h / 0.78
    seat_top = 0.44 * h / 0.78
    fabric: Color = (64, 66, 71)
    base_col = shade(fabric, 0.9)
    cushion_col = shade(fabric, 1.1)
    out: list[trimesh.Trimesh] = []
    back_t = 0.1  # back frame thickness behind the cushions

    inner_w = w - 2 * arm_w
    chaise_w = inner_w * 0.43
    main_w = inner_w - chaise_w
    x_l = -w / 2 + arm_w  # inner edge of the left arm
    z_back = -d / 2

    # base blocks (upholstered boxes standing on the feet)
    out.append(rbox((chaise_w, base_top - feet, d), (x_l + chaise_w / 2, feet + (base_top - feet) / 2, 0), base_col, 0.05))
    out.append(rbox((main_w, base_top - feet, main_d), (x_l + chaise_w + main_w / 2, feet + (base_top - feet) / 2, z_back + main_d / 2), base_col, 0.05))
    # seam of the pull-out drawer along the front of both bases
    out.append(box((chaise_w - 0.02, 0.006, 0.006), (x_l + chaise_w / 2, base_top * 0.72, d / 2 + 0.001), shade(base_col, 0.55)))
    out.append(box((main_w - 0.02, 0.006, 0.006), (x_l + chaise_w + main_w / 2, base_top * 0.72, z_back + main_d + 0.001), shade(base_col, 0.55)))
    # fabric pull tabs: one on the chaise front, one under the main seat
    for tx, tz in ((x_l + chaise_w * 0.5, d / 2), (x_l + chaise_w + main_w * 0.55, z_back + main_d)):
        out.append(rbox((0.03, 0.11, 0.012), (tx, base_top * 0.6, tz + 0.006), shade(fabric, 0.7), 0.4, 12, 8))
    # arms: wide, flat-topped, square
    arm_h = 0.64 * h / 0.78
    for sx in (-1, 1):
        out.append(rbox((arm_w, arm_h - feet, main_d), (sx * (w / 2 - arm_w / 2), feet + (arm_h - feet) / 2, z_back + main_d / 2), base_col, 0.06))
    # back frame behind the cushions
    out.append(rbox((inner_w, 0.62 * h / 0.78 - base_top, back_t), (x_l + inner_w / 2, base_top + (0.62 * h / 0.78 - base_top) / 2, z_back + back_t / 2), base_col, 0.08))
    # seat cushions: thick, rectangular, slightly puffy
    s_h = seat_top - base_top
    out.append(rbox((chaise_w - 0.012, s_h, d - back_t - 0.01), (x_l + chaise_w / 2, base_top + s_h / 2, z_back + back_t + (d - back_t) / 2), cushion_col, 0.1, 24, 12))
    out.append(rbox((main_w - 0.012, s_h, main_d - back_t - 0.01), (x_l + chaise_w + main_w / 2, base_top + s_h / 2, z_back + back_t + (main_d - back_t) / 2), shade(cushion_col, 1.03), 0.1, 24, 12))
    # three loose back cushions with a pillow-top split, leaning back a little
    n = 3
    cw = inner_w / n
    back_h = h - seat_top - 0.015
    for i in range(n):
        cx = x_l + cw * (i + 0.5)
        tone = shade(cushion_col, (1.0, 0.96, 1.04)[i])
        cush = rbox((cw - 0.02, back_h, 0.2), (cx, seat_top + back_h / 2 - 0.01, z_back + back_t + 0.1), tone, 0.2, 24, 14)
        out.append(tilt(cush, deg_x=-7 - 2 * (i % 2), deg_z=(i - 1) * 1.5, about=(cx, seat_top, z_back + back_t + 0.1)))
        # horizontal pillow-top stitching line
        out.append(box((cw - 0.07, 0.004, 0.006), (cx, seat_top + back_h * 0.62, z_back + back_t + 0.2 - 0.005 - 0.012), shade(tone, 0.6)))
    # low dark block feet
    for fx in (-w / 2 + 0.07, x_l + chaise_w - 0.05, w / 2 - 0.07):
        for fz in (z_back + 0.07, z_back + main_d - 0.07):
            out.append(box((0.05, feet, 0.05), (fx, feet / 2, fz), (24, 24, 26)))
    out.append(box((0.05, feet, 0.05), (x_l + chaise_w / 2, feet / 2, d / 2 - 0.07), (24, 24, 26)))
    out.append(box((0.05, feet, 0.05), (-w / 2 + 0.07, feet / 2, z_back + main_d + 0.1 + 0.0), (24, 24, 26)))
    return out


# ----------------------------------------------------------------------------- Persian rug

RUG_TEXTURE_SIZE = (480, 720)  # 2:3 like the 156 x 233 cm rug


def persian_rug_texture(width: int = RUG_TEXTURE_SIZE[0], height: int = RUG_TEXTURE_SIZE[1], seed: int = 11):
    """Procedural faded Oriental rug: ornate medallion, spandrels and banded borders in burgundy, orange, ochre,
    navy, purple and cream, then worn down (faded, grainy, softly blurred). Returns a PIL image."""
    from PIL import Image, ImageFilter

    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
    x = xx / (width - 1) * 2 - 1
    y = (yy / (height - 1) * 2 - 1) * 1.5
    X, Y = np.abs(x), np.abs(y)

    def smooth_noise(scale: int) -> np.ndarray:
        small = rng.random((height // scale + 2, width // scale + 2)).astype(np.float32)
        img = Image.fromarray((small * 255).astype(np.uint8)).resize((width, height), Image.BICUBIC)
        return np.asarray(img, dtype=np.float32) / 255.0

    warp = (smooth_noise(24) - 0.5) * 0.05
    Xw, Yw = X + warp, Y + np.roll(warp, 37, axis=0)
    edge = np.minimum(1 - X, 1.5 - Y) + (smooth_noise(18) - 0.5) * 0.006  # distance from the outer edge (straight, binding stays straight)

    cream: Color = (226, 208, 176)
    burgundy: Color = (112, 24, 44)
    cranberry: Color = (158, 34, 58)
    orange: Color = (196, 98, 36)
    ochre: Color = (214, 154, 52)
    navy: Color = (30, 34, 74)
    blue: Color = (78, 112, 150)
    purple: Color = (104, 52, 112)
    magenta: Color = (170, 56, 110)
    teal: Color = (96, 150, 160)

    pal = np.array([cream, burgundy, cranberry, orange, ochre, navy, blue, purple, magenta, teal], dtype=np.float32)
    CR, BU, CB, OR, OC, NV, BL, PU, MG, TL = range(10)

    # decorative interference pattern (4-fold symmetric because it only uses |x|, |y|)
    p1 = np.sin(38 * Xw + 3.2 * np.sin(23 * Yw)) * np.sin(38 * Yw + 3.2 * np.sin(21 * Xw))
    p2 = np.sin(17 * (Xw + Yw)) * np.sin(17 * (Xw - Yw))
    leaf = (p1 > 0.35)
    dark = (p1 < -0.55)
    dots = (p2 > 0.62)

    idx = np.full((height, width), CB, dtype=np.int32)  # cranberry field

    # --- field ornaments
    idx[(p1 > 0.5) & (edge > 0.23)] = OR
    idx[dark & (edge > 0.23)] = BU
    idx[dots & (edge > 0.23)] = PU

    # --- corner spandrels: navy with ochre / cream botanicals
    corner = np.sqrt((1 - Xw) ** 2 + (1.5 - Yw) ** 2)
    sp = corner < 0.62 - 0.07 * np.cos(10 * np.arctan2(1.5 - Yw, 1 - Xw))
    idx[sp & (edge > 0.23)] = NV
    idx[sp & leaf & (edge > 0.23)] = OC
    idx[sp & dots & (edge > 0.23)] = CR
    idx[sp & dark & (edge > 0.23)] = TL

    # --- centre medallion, lobed outline
    ang = np.arctan2(Yw / 1.5, Xw)
    r = np.sqrt(Xw**2 + (Yw / 1.18) ** 2) * (1 + 0.1 * np.cos(8 * ang) + 0.04 * np.cos(16 * ang))
    bands = [(0.10, NV), (0.22, OC), (0.34, MG), (0.43, CR), (0.52, OC), (0.60, PU), (0.70, NV)]
    prev = 0.0
    for limit, col in bands:
        m = (r >= prev) & (r < limit) & (edge > 0.23)
        idx[m] = col
        prev = limit
    inner = (r < 0.52) & (edge > 0.23)
    idx[inner & leaf & (r > 0.10)] = np.where(idx[inner & leaf & (r > 0.10)] == OC, OR, CR)
    idx[inner & dark & (r > 0.10)] = BU
    idx[inner & dots & (r > 0.10)] = BL
    star = (r < 0.10) & (np.abs(np.cos(4 * ang)) > 0.5)
    idx[star & (edge > 0.23)] = CR
    halo = (r >= 0.60) & (r < 0.70) & (edge > 0.23)
    idx[halo & leaf] = OC
    idx[halo & dots] = CR

    # --- border bands (from the outside in)
    idx[(edge >= 0.205) & (edge < 0.23)] = BU
    idx[(edge >= 0.19) & (edge < 0.205)] = CR
    border = (edge >= 0.075) & (edge < 0.19)
    idx[border] = NV
    flourish = np.sin(46 * np.where(X > Y / 1.5, Yw, Xw)) * np.sin(23 * edge * 6)
    idx[border & (flourish > 0.35)] = OC
    idx[border & (flourish < -0.7)] = MG
    idx[border & dots] = TL
    idx[(edge >= 0.06) & (edge < 0.075)] = CR
    idx[(edge >= 0.018) & (edge < 0.06)] = BU
    idx[(edge >= 0.0) & (edge < 0.018)] = CR

    rgb = pal[idx]
    # --- age: fade, wear patches, grain and the weave
    tone = 0.80 + 0.2 * smooth_noise(60)
    wear = smooth_noise(14) * 0.6 + smooth_noise(5) * 0.4
    faded = rgb * tone[..., None]
    grey = faded.mean(axis=2, keepdims=True)
    faded = faded * 0.72 + grey * 0.28  # desaturate a little
    faded = faded + (wear[..., None] - 0.45) * 38.0 * (wear[..., None] > 0.55)  # lighter worn patches
    weave = 1.0 + 0.045 * np.sin(yy * 2.4) * np.sin(xx * 2.4)
    faded = faded * weave[..., None] + rng.normal(0, 5.0, (height, width, 1))
    img = Image.fromarray(np.clip(faded, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.9))
    return img


def build_persian_rug(c: Ctx) -> list[trimesh.Trimesh]:
    """Flat rug with the generated Oriental pattern on top and bound (whip-stitched) edges, no fringe."""
    w, d, h = c.w, max(c.d, 0.05), max(c.h, 0.008)
    body = box((w, h - 0.001, d), (0, (h - 0.001) / 2, 0), (170, 150, 120))
    top = trimesh.Trimesh(
        vertices=[[-w / 2, h, -d / 2], [w / 2, h, -d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2]],
        faces=[[0, 2, 1], [0, 3, 2]],
        process=False,
    )
    uv = np.array([[0, 1], [1, 1], [1, 0], [0, 0]], dtype=np.float32)  # image top = back (-z) edge
    try:
        img = persian_rug_texture()
        material = trimesh.visual.material.PBRMaterial(baseColorTexture=img, roughnessFactor=1.0, metallicFactor=0.0)
        top.visual = trimesh.visual.TextureVisuals(uv=uv, material=material)
    except Exception:  # noqa: BLE001  (no PIL / texture support: fall back to a flat burgundy top)
        rgba = np.tile(np.array([140, 40, 56, 255], dtype=np.uint8), (4, 1))
        top.visual = trimesh.visual.ColorVisuals(mesh=top, vertex_colors=rgba)
    return [body, top]


# ----------------------------------------------------------------------------- kitchen + bathroom + balcony pieces

def build_hook_rack(c: Ctx) -> list[trimesh.Trimesh]:
    """Wall-mounted acacia bar with a woven rattan inlay and four black hooks."""
    w, d, h = c.w, c.d, c.h
    plate_t = 0.02
    z0 = -d / 2 + plate_t / 2
    out = [box((w, h * 0.5, plate_t), (0, h - h * 0.25, z0), ACACIA)]
    out.append(box((w * 0.5, h * 0.42, 0.005), (0, h - h * 0.25, z0 + plate_t / 2 + 0.0025), RATTAN))
    for i in range(7):  # weave lines
        out.append(box((w * 0.5, 0.002, 0.0015), (0, h - h * 0.43 + i * h * 0.06, z0 + plate_t / 2 + 0.0055), shade(RATTAN, 0.78)))
    arm = d - plate_t - 0.012
    for hx in (-w * 0.4, -w * 0.15, w * 0.15, w * 0.4):
        out.append(box((0.011, 0.011, arm), (hx, h * 0.38, -d / 2 + plate_t + arm / 2), (52, 54, 58)))
        out.append(box((0.011, h * 0.34, 0.011), (hx, h * 0.38 + h * 0.17, d / 2 - 0.006), (52, 54, 58)))
    return out


def build_hob(c: Ctx) -> list[trimesh.Trimesh]:
    """Four-burner gas hob: black glass, individual cast-iron pan supports, front knobs."""
    w, d, h = c.w, c.d, c.h
    glass_t = 0.006
    out = [box((w, glass_t, d), (0, glass_t / 2, 0), BLACK_GLASS)]
    out.append(box((w - 0.012, 0.001, d - 0.012), (0, glass_t + 0.0005, 0), (34, 36, 42)))
    burners = [(-w * 0.24, -d * 0.2, 0.034, 0.05), (w * 0.24, -d * 0.2, 0.026, 0.04), (-w * 0.24, d * 0.2, 0.026, 0.04), (w * 0.24, d * 0.2, 0.034, 0.05)]
    for bx, bz, cap_r, ring_r in burners:
        out.append(cylinder(ring_r, 0.012, (bx, glass_t + 0.006, bz), (30, 30, 33), 24))
        out.append(cylinder(cap_r, 0.014, (bx, glass_t + 0.012, bz), (66, 62, 56), 20))
        sup = ring_r * 3.1
        top = h - 0.004
        for ang in (0, 90):
            arm = box((sup, 0.01, 0.012), (0, 0, 0), (28, 28, 30))
            _rot(arm, ang, (0, 1, 0), (0, 0, 0))
            arm.apply_translation((bx, top, bz))
            out.append(arm)
            for s in (-1, 1):  # short feet down to the glass
                foot = box((0.012, top - glass_t, 0.012), (0, (top - glass_t) / 2 + glass_t, 0), (28, 28, 30))
                if ang == 0:
                    foot.apply_translation((bx + s * sup / 2.2, 0, bz))
                else:
                    foot.apply_translation((bx, 0, bz + s * sup / 2.2))
                out.append(foot)
    for i in range(5):  # front knobs
        kx = -w * 0.4 + i * w * 0.2
        out.append(cylinder(0.014, 0.022, (kx, glass_t + 0.011, d / 2 - 0.028), (36, 38, 42), 16))
        out.append(box((0.003, 0.004, 0.012), (kx, glass_t + 0.023, d / 2 - 0.034), STEEL))
    return out


def build_built_in_oven(c: Ctx) -> list[trimesh.Trimesh]:
    """Built-in oven: glass front (black, or the white / stainless the title names) with a steel trim, bar handle,
    knobs, display and a dark window."""
    w, d, h = c.w, c.d, c.h
    out = [box((w - 0.006, h - 0.006, d - 0.02), (0, h / 2, -0.01), (52, 54, 58))]  # body
    zf = d / 2
    front = BLACK_GLASS
    if c.has(r"זכוכית לבנה|לבן|לבנה|\bwhite\b"):
        front = (236, 237, 238)
    elif c.has(r"נירוסטה|stainless|\binox\b|כסוף|silver"):
        front = (186, 190, 194)
    out.append(box((w, h, 0.012), (0, h / 2, zf - 0.006), front))  # glass front
    out.append(box((w, 0.012, 0.016), (0, h - 0.006, zf - 0.007), STEEL))  # steel frame, top / bottom / sides
    out.append(box((w, 0.012, 0.016), (0, 0.006, zf - 0.007), STEEL))
    for sx in (-1, 1):
        out.append(box((0.012, h, 0.016), (sx * (w / 2 - 0.006), h / 2, zf - 0.007), STEEL))
    out.append(box((w * 0.74, h * 0.5, 0.002), (0, h * 0.4, zf + 0.0005), (10, 12, 15)))  # window
    out.append(box((w * 0.78, 0.016, 0.022), (0, h * 0.74, zf + 0.04), STEEL))  # handle bar + posts
    for sx in (-1, 1):
        out.append(box((0.014, 0.014, 0.04), (sx * w * 0.37, h * 0.74, zf + 0.02), STEEL))
    out.append(box((w * 0.9, 0.001, 0.001), (0, h * 0.86, zf + 0.001), (60, 64, 70)))
    for i in range(4):  # round control knobs sticking out of the front (axis along Z)
        k = cylinder(0.016, 0.022, (0, 0, 0), (38, 40, 44), 16)
        _rot(k, 90, (1, 0, 0), (0, 0, 0))
        k.apply_translation((-w * 0.34 + i * w * 0.115, h * 0.92, zf + 0.011))
        out.append(k)
    out.append(box((0.09, 0.022, 0.002), (w * 0.22, h * 0.92, zf + 0.0015), (24, 30, 38)))  # display
    return out


def build_tv(c: Ctx) -> list[trimesh.Trimesh]:
    """Flat-panel TV for the wall: thin black body, slim bezel, dark screen, tiny chin logo and a wall bracket."""
    w, d, h = c.w, max(c.d, 0.04), c.h
    t = min(d, 0.06)
    zb = -d / 2
    out = [box((w, h, t * 0.55), (0, h / 2, zb + t * 0.275), (22, 23, 26))]  # slim back housing
    out.append(box((w * 0.55, h * 0.5, t * 0.45), (0, h * 0.5, zb + t * 0.55 + t * 0.225), (28, 29, 32)))  # electronics bulge
    out.append(box((w, h, 0.008), (0, h / 2, zb + t - 0.004), (16, 17, 20)))  # bezel frame
    out.append(box((w - 0.016, h - 0.016, 0.002), (0, h / 2, zb + t + 0.0005), (8, 9, 12)))  # screen
    out.append(box((0.07, 0.004, 0.002), (0, 0.011, zb + t + 0.0016), (120, 124, 130)))  # logo
    return out


def build_trash_can(c: Ctx) -> list[trimesh.Trimesh]:
    """Rectangular white touch-open bin standing on short legs."""
    w, d, h = c.w, c.d, c.h
    leg_h = 0.05
    white: Color = (240, 241, 243)
    lid_h = 0.045
    body_h = h - leg_h - lid_h
    out = [rbox((w, body_h, d), (0, leg_h + body_h / 2, 0), white, 0.05)]
    out.append(rbox((w + 0.004, lid_h, d + 0.004), (0, h - lid_h / 2, 0), shade(white, 0.97), 0.08))
    out.append(box((w * 0.9, 0.003, 0.003), (0, leg_h + body_h * 0.985, d / 2 + 0.001), shade(white, 0.7)))
    out.append(rbox((0.1, 0.014, 0.05), (0, h + 0.003, d / 2 - 0.06), (180, 184, 190), 0.4, 14, 8))  # touch pad
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(box((0.03, leg_h, 0.03), (sx * (w / 2 - 0.04), leg_h / 2, sz * (d / 2 - 0.04)), (200, 202, 206)))
    return out


def build_patio_heater(c: Ctx) -> list[trimesh.Trimesh]:
    """Free-standing quartz heater: square base, telescopic pole, long horizontal head with glowing tubes."""
    w, d, h = c.w, c.d, c.h
    base = min(w, d)
    out = [box((base, 0.03, base), (0, 0.015, 0), (44, 46, 50))]
    out.append(cylinder(0.05, 0.03, (0, 0.045, 0), (60, 62, 66), 20))
    pole_top = h - 0.1
    out.append(cylinder(0.022, pole_top - 0.06, (0, 0.06 + (pole_top - 0.06) / 2, 0), (32, 34, 38), 16))
    out.append(cylinder(0.017, (pole_top - 0.06) * 0.45, (0, pole_top - (pole_top - 0.06) * 0.225, 0), STEEL, 16))  # telescopic upper tube
    out.append(cylinder(0.028, 0.045, (0, 0.06 + (pole_top - 0.06) * 0.55, 0), (24, 24, 26), 16))  # clamp
    head_w = w
    out.append(box((head_w, 0.07, 0.13), (0, h - 0.05, 0.0), (210, 212, 216)))  # housing
    out.append(box((head_w * 0.96, 0.012, 0.15), (0, h - 0.088, 0.01), (150, 154, 160)))  # reflector lip
    for tz in (-0.02, 0.03):
        tube = cylinder(0.008, head_w * 0.86, (0, 0, 0), (255, 120, 48), 12)
        _rot(tube, 90, (0, 0, 1), (0, 0, 0))
        tube.apply_translation((0, h - 0.085, tz))
        out.append(tube)
    out.append(box((0.06, 0.03, 0.02), (head_w * 0.36, h - 0.04, 0.072), (40, 44, 50)))  # control
    return out


def build_mattress(c: Ctx) -> list[trimesh.Trimesh]:
    """Pocket-spring mattress: white quilted top, side panel and piping."""
    w, d, h = c.w, c.d, c.h
    out = [rbox((w, h, d), (0, h / 2, 0), (238, 238, 234), 0.06, 24, 12)]
    out.append(rbox((w - 0.04, 0.012, d - 0.04), (0, h - 0.004, 0), (246, 246, 243), 0.15, 24, 8))
    out.append(box((w * 0.98, 0.004, d * 0.98 * 0 + 0.004), (0, h * 0.5, d / 2 + 0.001), (214, 214, 208)))
    out.append(box((w * 0.98, 0.004, 0.004), (0, h * 0.5, -d / 2 - 0.001), (214, 214, 208)))
    return out


def build_rustic_coffee_table(c: Ctx) -> list[trimesh.Trimesh]:
    """Chunky square sheesham table: planked top with a routed groove and dome studs, thick legs, a wide apron with
    a trim moulding and dark iron corner straps riveted on."""
    w, d, h = c.w, c.d, c.h
    rng = c.rng
    honey: Color = (190, 138, 82)
    iron: Color = (44, 38, 34)
    top_t = 0.045 * h / 0.40
    leg_w = min(w, d) * 0.145
    leg_h = h - top_t - 0.005
    out: list[trimesh.Trimesh] = []
    # planked top: boards with their own tone, a darker seam between them
    planks = 4
    pw = w / planks
    for i in range(planks):
        tone = shade(honey, rng.uniform(0.9, 1.1))
        out.append(box((pw - 0.002, top_t, d), (-w / 2 + pw * (i + 0.5), h - top_t / 2, 0), tone))
    out.append(box((w - 0.03, 0.002, d - 0.03), (0, h + 0.0003, 0), shade(honey, 1.04)))  # slightly lighter top face
    # routed groove along the perimeter (four thin dark strips) + bevelled edge lip
    g = 0.032
    for sz in (-1, 1):
        out.append(box((w - 2 * g, 0.003, 0.004), (0, h + 0.0012, sz * (d / 2 - g)), shade(honey, 0.5)))
    for sx in (-1, 1):
        out.append(box((0.004, 0.003, d - 2 * g), (sx * (w / 2 - g), h + 0.0012, 0), shade(honey, 0.5)))
    # dome studs near the corners
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(rbox((0.016, 0.01, 0.016), (sx * (w / 2 - 0.04), h + 0.004, sz * (d / 2 - 0.04)), iron, 0.9, 12, 8))
    # legs
    lx, lz = w / 2 - 0.0275 - leg_w / 2, d / 2 - 0.0275 - leg_w / 2
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(box((leg_w, leg_h, leg_w), (sx * lx, leg_h / 2, sz * lz), shade(honey, rng.uniform(0.85, 1.0))))
    # apron boards between the legs (flush with the outer leg faces) + a trim moulding below
    ap_h = leg_w * 0.95
    ap_y = leg_h - ap_h / 2
    for sz in (-1, 1):
        out.append(box((2 * lx, ap_h, 0.026), (0, ap_y, sz * (lz + leg_w / 2 - 0.013)), shade(honey, 0.97)))
        out.append(box((2 * lx + leg_w, 0.02, 0.034), (0, ap_y - ap_h / 2 - 0.004, sz * (lz + leg_w / 2 - 0.008)), shade(honey, 0.9)))
    for sx in (-1, 1):
        out.append(box((0.026, ap_h, 2 * lz), (sx * (lx + leg_w / 2 - 0.013), ap_y, 0), shade(honey, 0.97)))
        out.append(box((0.034, 0.02, 2 * lz + leg_w), (sx * (lx + leg_w / 2 - 0.008), ap_y - ap_h / 2 - 0.004, 0), shade(honey, 0.9)))
    # iron corner straps with rivets, on both faces of every corner
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(box((0.075, 0.048, 0.005), (sx * (lx - 0.012), ap_y, sz * (lz + leg_w / 2 + 0.0005)), iron))
            out.append(box((0.005, 0.048, 0.075), (sx * (lx + leg_w / 2 + 0.0005), ap_y, sz * (lz - 0.012)), iron))
            out.append(rbox((0.014, 0.014, 0.008), (sx * (lx - 0.03), ap_y, sz * (lz + leg_w / 2 + 0.004)), shade(iron, 1.3), 0.9, 10, 6))
            out.append(rbox((0.008, 0.014, 0.014), (sx * (lx + leg_w / 2 + 0.004), ap_y, sz * (lz - 0.03)), shade(iron, 1.3), 0.9, 10, 6))
    return out


def build_top_freezer_fridge(c: Ctx) -> list[trimesh.Trimesh]:
    """Slim two-door fridge: small freezer door on top, tall fridge door below, glossy white with rounded corners,
    recessed pocket handles (bottom edge of the top door, top edge of the lower door), hinge caps and tiny feet."""
    w, d, h = c.w, c.d, c.h
    white: Color = (244, 245, 247)
    foot = 0.018
    body_h = h - foot
    zf = d / 2
    out = [rbox((w, body_h, d - 0.02), (0, foot + body_h / 2, -0.01), white, 0.07, 28, 14)]
    split = foot + body_h * 0.70  # y of the seam between the doors (freezer is the upper ~30 %)
    gap = 0.006
    # doors stand slightly proud of the body
    out.append(rbox((w - 0.012, split - foot - gap, 0.022), (0, foot + (split - foot - gap) / 2 + 0.002, zf - 0.008), shade(white, 1.01), 0.1, 24, 8))
    top_h = h - split - gap
    out.append(rbox((w - 0.012, top_h, 0.022), (0, split + gap / 2 + top_h / 2 - 0.002, zf - 0.008), white, 0.1, 24, 8))
    out.append(box((w - 0.01, 0.004, 0.012), (0, split, zf - 0.012), (200, 203, 208)))  # door seal in the seam
    # recessed pocket handles: a dark slot with a lighter lip, on each side of the seam
    out.append(box((w * 0.42, 0.012, 0.01), (0.0, split - gap - 0.012, zf + 0.0005), (170, 174, 180)))
    out.append(box((w * 0.34, 0.016, 0.012), (-w * 0.12, split + gap + 0.012, zf + 0.0005), (170, 174, 180)))
    # hinge caps on the upper right corner, tiny levelling feet
    out.append(box((0.03, 0.012, 0.014), (w / 2 - 0.05, h - 0.002, zf - 0.03), (210, 214, 218)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(cylinder(0.012, foot, (sx * (w / 2 - 0.05), foot / 2, sz * (d / 2 - 0.05)), (90, 92, 96), 12))
    return out


HONEY: Color = (205, 150, 78)


def build_gateleg_table(c: Ctx) -> list[trimesh.Trimesh]:
    """Honey-wood drop-leaf table, fully open: two raised leaves hinged to a narrow centre console (drawers on one
    end, a cupboard with a round knob on the other) and swing-out gate legs on the casters / feet below."""
    w, d, h = c.w, c.d, c.h
    top_t = 0.026
    wood = HONEY
    out: list[trimesh.Trimesh] = []
    cw = 0.28  # centre console width
    leaf_w = (w - cw) / 2
    out.append(rbox((w, top_t, d), (0, h - top_t / 2, 0), wood, 0.07, 36, 10))  # one open rectangular top, rounded corners
    for sx in (-1, 1):  # seams + hinges between the leaves and the console top
        sx_pos = sx * cw / 2
        out.append(box((0.003, 0.002, d - 0.02), (sx_pos, h + 0.0002, 0), shade(wood, 0.62)))
        for sz in (-0.3, 0.3):
            out.append(box((0.04, 0.003, 0.022), (sx_pos, h + 0.001, d * sz), STEEL))
    # centre console under the top: drawers face +z, a cupboard door faces -z
    con_d = d - 0.1
    con_h = h - top_t - 0.07
    out.append(box((cw, con_h, con_d), (0, 0.07 + con_h / 2, 0), shade(wood, 0.93)))
    n_dr = 4
    dh = (con_h - 0.06) / n_dr
    for i in range(n_dr):
        y = 0.07 + 0.03 + dh * (i + 0.5)
        out.append(box((cw - 0.03, dh - 0.01, 0.012), (0, y, con_d / 2 + 0.004), shade(wood, 1.04)))
        out.append(box((0.07, 0.012, 0.012), (0, y + dh * 0.25, con_d / 2 + 0.014), shade(wood, 0.55)))  # pull
    out.append(box((cw - 0.03, con_h - 0.06, 0.012), (0, 0.07 + con_h / 2, -con_d / 2 - 0.004), shade(wood, 1.04)))
    out.append(cylinder(0.014, 0.02, (0, 0, 0), (96, 62, 36), 14))
    knob = out[-1]
    _rot(knob, 90, (1, 0, 0), (0, 0, 0))
    knob.apply_translation((0.06, 0.07 + con_h * 0.55, -con_d / 2 - 0.018))
    # casters under the console
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(cylinder(0.014, 0.05, (sx * (cw / 2 - 0.04), 0.03, sz * (con_d / 2 - 0.05)), (50, 50, 54), 12))
    # gate legs: an outer pair of posts per side joined by rails, drawn at the leaf edge like the swing-out frames
    post = 0.045
    for sx in (-1, 1):
        x = sx * (w / 2 - 0.1)
        for sz in (-1, 1):
            out.append(box((post, h - top_t, post), (x, (h - top_t) / 2, sz * (d / 2 - 0.1)), shade(wood, 0.96)))
        out.append(box((post * 0.8, 0.045, d - 0.2), (x, h - top_t - 0.03, 0), shade(wood, 0.92)))  # top rail
        out.append(box((post * 0.8, 0.04, d - 0.2), (x, 0.12, 0), shade(wood, 0.92)))  # bottom stretcher
        # the swinging arm that carries the leaf: runs from the console out to the gate frame
        arm = box((abs(x) - cw / 2 - 0.06, 0.04, 0.04), (sx * ((abs(x) + cw / 2 + 0.06) / 2), 0.12, d / 2 - 0.1), shade(wood, 0.9))
        out.append(arm)
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(cylinder(0.011, 0.012, (sx * (w / 2 - 0.1), 0.006, sz * (d / 2 - 0.1)), (60, 60, 64), 10))
    return out


def build_folding_chair(c: Ctx) -> list[trimesh.Trimesh]:
    """Slatted folding chair in honey wood: X-frame legs, slatted seat, slightly curved solid top backrest."""
    w, d, h = c.w, c.d, c.h
    wood = HONEY
    t = 0.026
    seat_y = min(0.42, h * 0.58)
    out: list[trimesh.Trimesh] = []
    # slatted seat
    slats = 7
    seat_d = d * 0.88
    sw = seat_d / slats
    for i in range(slats):
        out.append(box((w - 2 * t - 0.01, 0.018, sw - 0.008), (0, seat_y, -d / 2 + 0.06 + sw * (i + 0.5)), shade(wood, 1.0 + 0.03 * (i % 2))))
    # front legs (straight) + a rail between them
    for sx in (-1, 1):
        out.append(box((t, seat_y, t), (sx * (w / 2 - t / 2), seat_y / 2, d / 2 - 0.05), wood))
        out.append(box((t * 0.9, 0.03, seat_d), (sx * (w / 2 - t / 2), seat_y - 0.02, -d / 2 + 0.06 + seat_d / 2), shade(wood, 0.95)))  # seat side rail
    out.append(box((w - t, 0.03, 0.02), (0, 0.12, d / 2 - 0.05), shade(wood, 0.92)))  # low front stretcher
    # rear legs lean back and continue up as the backrest uprights
    lean = 7
    rear_len = h
    for sx in (-1, 1):
        post = box((t, rear_len, t), (0, 0, 0), wood)
        _rot(post, lean, (1, 0, 0), (0, 0, 0))
        post.apply_translation((sx * (w / 2 - t / 2), h / 2 - 0.0, -d / 2 + 0.07 + np.sin(np.radians(lean)) * 0.0))
        out.append(post)
    # folding X: a diagonal brace from the front leg up to the back of the seat
    for sx in (-1, 1):
        brace_len = np.hypot(seat_y * 0.9, seat_d * 0.9)
        brace = box((t * 0.8, brace_len, 0.018), (0, 0, 0), shade(wood, 0.9))
        _rot(brace, 90 - np.degrees(np.arctan2(seat_y * 0.9, seat_d * 0.9)) + 90, (1, 0, 0), (0, 0, 0))
        brace.apply_translation((sx * (w / 2 - t * 1.4), seat_y * 0.45, -d * 0.02))
        out.append(brace)
    # backrest: solid curved top rail + two slats
    out.append(rbox((w, 0.085, 0.022), (0, h - 0.045, -d / 2 + 0.05), shade(wood, 1.02), 0.3, 24, 8))
    for k in (0.0, 1.0):
        out.append(box((w - 2 * t - 0.01, 0.034, 0.016), (0, h - 0.13 - 0.07 * k, -d / 2 + 0.058 + 0.0), shade(wood, 0.98)))
    return out


def build_water_bar(c: Ctx) -> list[trimesh.Trimesh]:
    """Tami4 Family water bar: glossy cream side panels wrapping a silver-grey fascia with LCD, buttons and a chrome
    spout hood, a dark recessed alcove, a slotted pull-out drip tray, a recessed grey lid and a grey base."""
    w, d, h = c.w, c.d, c.h
    cream: Color = (236, 230, 214)
    grey: Color = (92, 96, 102)
    silver: Color = (168, 172, 178)
    chrome: Color = (210, 214, 220)
    zf = d / 2
    base_h = 0.03
    out = [rbox((w * 0.96, base_h, d * 0.96), (0, base_h / 2, 0), (128, 132, 138), 0.2, 24, 8)]
    body_h = h - base_h - 0.012
    side_w = w * 0.3
    for sx in (-1, 1):  # glossy wrap-around side panels, slightly narrower at the top
        out.append(rbox((side_w, body_h, d * 0.97), (sx * (w / 2 - side_w / 2), base_h + body_h / 2, 0), cream, 0.16, 28, 16))
    fw = w - 2 * side_w + 0.01
    top_part = body_h * 0.5  # upper fascia block with the controls
    out.append(box((fw, top_part, d * 0.9), (0, base_h + body_h - top_part / 2, -0.01), silver))
    out.append(box((fw * 0.96, body_h - top_part, d * 0.6), (0, base_h + (body_h - top_part) / 2, -d * 0.18), (70, 74, 80)))  # dark alcove back
    out.append(box((fw, 0.012, d * 0.96), (0, h - 0.006, 0), grey))  # recessed matte lid
    out.append(box((w * 0.96, 0.006, d * 0.04), (0, h - 0.002, zf - d * 0.02), (118, 122, 128)))
    zfa = zf - 0.01
    yc = base_h + body_h - top_part
    out.append(box((fw * 0.46, 0.035, 0.004), (0, yc + top_part * 0.82, zfa), (36, 40, 44)))  # LCD
    out.append(box((fw * 0.5, 0.045, 0.002), (0, yc + top_part * 0.82, zfa - 0.001), (120, 124, 130)))  # LCD frame
    for sx in (-1, 1):  # big chrome pill buttons, two a side
        for k in (0, 1):
            out.append(rbox((0.03, 0.045, 0.012), (sx * fw * 0.4, yc + top_part * (0.8 - 0.42 * k), zfa + 0.004), chrome, 0.7, 14, 8))
    for k in range(2):  # small nav buttons right of the screen
        out.append(box((0.012, 0.018, 0.004), (fw * 0.3, yc + top_part * (0.88 - 0.2 * k), zfa + 0.002), chrome))
    out.append(box((0.012, 0.018, 0.004), (-fw * 0.3, yc + top_part * 0.86, zfa + 0.002), chrome))
    out.append(rbox((fw * 0.46, 0.05, 0.085), (0, yc + top_part * 0.34, zfa + 0.008), chrome, 0.3, 20, 10))  # spout hood
    out.append(cylinder(0.014, 0.03, (0, yc + top_part * 0.12, zfa + 0.014), (200, 204, 210), 16))
    # pull-out drip tray with a slotted round grate
    tray_z = zf + 0.02
    out.append(box((fw * 0.9, 0.012, 0.15), (0, base_h + 0.006, tray_z - 0.07), silver))
    out.append(box((fw * 0.9, 0.02, 0.012), (0, base_h + 0.012, tray_z + 0.005), (150, 154, 160)))
    for i in range(7):
        out.append(box((fw * 0.62, 0.002, 0.008), (0, base_h + 0.013, tray_z - 0.13 + i * 0.019), (46, 50, 54)))
    for sx in (-1, 1):
        out.append(cylinder(0.008, 0.008, (sx * w * 0.38, 0.004, d * 0.36), (30, 30, 32), 10))
    return out


# ----------------------------------------------------------------------------- PlayStation 5

def build_ps5(c: Ctx) -> list[trimesh.Trimesh]:
    """PS5 standing upright: two curved white shell wings around a black core, a thin blue light seam along the edge,
    a black top vent strip and a round white stand. The broad face looks at +Z; the console is thin along Z."""
    w, d, h = c.w, c.d, c.h
    white: Color = (240, 242, 246)
    black: Color = (20, 22, 28)
    stand_h = 0.018
    body_h = h - stand_h
    core_d = d * 0.5
    wing_d = d * 0.25
    out = [rbox((w * 0.2 + 0.02, stand_h, d * 0.92), (0, stand_h / 2, 0), (226, 228, 232), 0.5, 20, 8)]  # stand foot
    out.append(rbox((w * 0.96, body_h * 0.985, core_d), (0, stand_h + body_h / 2, 0), black, 0.12))  # black core
    for sz in (-1, 1):  # curved white wings (slightly narrower and bowed toward the middle)
        out.append(rbox((w * 0.96, body_h, wing_d), (0, stand_h + body_h / 2, sz * (core_d / 2 + wing_d * 0.42)), white, 0.18, 30, 20))
        out.append(rbox((w * 0.74, body_h * 0.86, wing_d * 0.55), (0, stand_h + body_h / 2, sz * (core_d / 2 + wing_d * 0.82)), shade(white, 1.01), 0.35, 24, 14))
    out.append(box((w * 0.5, 0.002, d * 0.1), (0, h - 0.0005, 0), (50, 54, 62)))  # top vent slit
    for sz in (-1, 1):  # blue standby light seam between core and wings
        out.append(box((w * 0.9, 0.003, 0.002), (0, stand_h + body_h * 0.5, sz * (core_d / 2 + 0.0015)), (50, 120, 255)))
    out.append(box((0.05, 0.02, 0.002), (-w * 0.2, stand_h + body_h * 0.14, d / 2 - 0.0003 + 0.0), (30, 34, 42)))  # tiny logo plate
    return out


# ----------------------------------------------------------------------------- Samsung soundbar

def build_soundbar(c: Ctx) -> list[trimesh.Trimesh]:
    """Matte-black soundbar: rounded body, fine mesh grille across the front and ends, a white brand mark on the top-left
    and a row of tiny touch dots in the middle of the top."""
    w, d, h = c.w, c.d, c.h
    body: Color = (24, 25, 28)
    out = [rbox((w, h, d), (0, h / 2, 0), body, 0.14, 28, 14)]
    out.append(rbox((w * 0.985, h * 0.8, d * 0.06), (0, h * 0.5, d / 2 - 0.001), (14, 15, 17), 0.12, 24, 10))  # mesh grille band
    for i in range(int(w // 0.012)):  # grille texture: thin vertical slits
        x = -w * 0.48 + i * 0.012
        out.append(box((0.003, h * 0.6, 0.0012), (x, h * 0.5, d / 2 + 0.0012), (36, 38, 42)))
    out.append(box((0.05, 0.0012, 0.008), (-w * 0.42, h + 0.0004, d * 0.18), (230, 232, 236)))  # SAMSUNG mark
    for k in range(5):
        out.append(cylinder(0.0028, 0.0012, (-0.04 + k * 0.02, h + 0.0004, d * 0.05), (88, 92, 98), 10))
    return out


# ----------------------------------------------------------------------------- dried-flower decor (seven independent pieces)

def _stem(x0: float, z0: float, y0: float, x1: float, z1: float, y1: float, color: Color, r: float = 0.0016) -> trimesh.Trimesh:
    """Thin straight stem between two points."""
    a = np.array([x0, y0, z0])
    b = np.array([x1, y1, z1])
    v = b - a
    length = float(np.linalg.norm(v))
    m = trimesh.creation.cylinder(radius=r, height=length, sections=6)
    m.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], v / length))
    m.apply_translation((a + b) / 2)
    m.visual.vertex_colors = np.tile(np.array([*color, 255], dtype=np.uint8), (len(m.vertices), 1))
    return m


def _blob(x: float, y: float, z: float, rx: float, ry: float, rz: float, color: Color) -> trimesh.Trimesh:
    return rbox((rx * 2, ry * 2, rz * 2), (x, y, z), color, 0.95, 12, 8)


def _fan_bouquet(rng: np.random.Generator, base: tuple[float, float, float], reach: float, top: float, spread: float,
                 count: int, stem: Color, blooms: list[Color], bloom_r: float, stem_r: float = 0.0016) -> list[trimesh.Trimesh]:
    """Stems leaving a point and fanning out to blooms near the top, like a hand-tied dried bouquet."""
    out: list[trimesh.Trimesh] = []
    bx, by, bz = base
    for _ in range(count):
        ang = rng.uniform(0, 2 * np.pi)
        r = spread * np.sqrt(rng.uniform(0.05, 1.0))
        y1 = by + top * rng.uniform(0.78, 1.0)
        tx, tz = bx + r * np.cos(ang) * reach, bz + r * np.sin(ang) * reach
        out.append(_stem(bx, bz, by, tx, tz, y1, stem, stem_r))
        col = blooms[int(rng.integers(0, len(blooms)))]
        out.append(_blob(tx, y1, tz, bloom_r * rng.uniform(0.8, 1.3), bloom_r * rng.uniform(1.0, 1.9), bloom_r * rng.uniform(0.8, 1.3), shade(col, rng.uniform(0.9, 1.08))))
    return out



def _plume(center: tuple[float, float, float], direction: np.ndarray, length: float, width: float, color: Color) -> trimesh.Trimesh:
    """Feathery elongated ellipsoid (pampas plume) pointing along `direction`."""
    m = rbox((width, length, width), (0, 0, 0), color, 0.9, 14, 10)
    d = direction / max(float(np.linalg.norm(direction)), 1e-9)
    m.apply_transform(trimesh.geometry.align_vectors([0, 1, 0], d))
    m.apply_translation(center)
    return m


def _dahlia_bloom(x: float, y: float, z: float, r: float, color: Color) -> list[trimesh.Trimesh]:
    """Full dahlia head: a dome of overlapping petal rings around a small golden centre."""
    out = [rbox((r * 1.7, r * 1.5, r * 1.7), (x, y + r * 0.2, z), shade(color, 0.97), 0.85, 20, 12)]  # round fluffy head
    for k in range(10):  # outer ring of petals, drooping a little
        a = 2 * np.pi * k / 10
        out.append(rbox((r * 0.7, r * 0.22, r * 0.95), (x + r * 0.7 * np.cos(a), y + r * 0.05, z + r * 0.7 * np.sin(a)), shade(color, 0.95), 0.7, 10, 6))
        out[-1].apply_transform(trimesh.transformations.rotation_matrix(-a + np.pi / 2, [0, 1, 0], [x + r * 0.78 * np.cos(a), y, z + r * 0.78 * np.sin(a)]))
    for k in range(7):  # inner ring, standing higher
        a = 2 * np.pi * k / 7 + 0.3
        out.append(rbox((r * 0.5, r * 0.3, r * 0.6), (x + r * 0.4 * np.cos(a), y + r * 0.55, z + r * 0.4 * np.sin(a)), color, 0.7, 10, 6))
    out.append(rbox((r * 0.5, r * 0.3, r * 0.5), (x, y + r * 0.8, z), shade(color, 1.03), 0.8, 12, 8))
    out.append(rbox((r * 0.22, r * 0.14, r * 0.22), (x, y + r * 0.98, z), (232, 206, 112), 0.9, 8, 6))
    return out


def build_pampas_pot(c: Ctx) -> list[trimesh.Trimesh]:
    """Rustic matte cream square-rounded pot (13x13x14 cm) with a tall fluffy bouquet of pampas plumes and bunny tails."""
    w, d, h = c.w, c.d, c.h
    rng = np.random.default_rng(5)
    pot_w, pot_d, pot_h = min(w, 0.13), min(d, 0.13), 0.14 * min(1.0, h / 0.45)
    cream: Color = (226, 218, 200)
    out = [rbox((pot_w, pot_h, pot_d), (0, pot_h / 2, 0), cream, 0.28, 24, 12)]
    out.append(rbox((pot_w * 0.86, 0.01, pot_d * 0.86), (0, pot_h - 0.004, 0), (92, 78, 60), 0.4, 16, 6))  # soil/dry fill
    tones = [(214, 190, 150), (232, 214, 182), (196, 164, 120), (226, 208, 174), (240, 228, 204)]
    top = h - pot_h
    for _ in range(46):  # tall feathery plumes fanning out of the pot, each along its own stem
        ang = rng.uniform(0, 2 * np.pi)
        lean = rng.uniform(0.02, 0.26) * (w / 0.42)  # how far the tip leans from the pot's axis
        tip = np.array([lean * np.cos(ang), pot_h + top * rng.uniform(0.62, 1.0), lean * np.sin(ang) * (d / 0.3)])
        base = np.array([rng.uniform(-0.02, 0.02), pot_h - 0.01, rng.uniform(-0.02, 0.02)])
        axis = tip - base
        plume_len = rng.uniform(0.17, 0.27) * (top / 0.31)
        out.append(_stem(base[0], base[2], base[1], *(base + axis * 0.55)[[0, 2, 1]], (176, 146, 104), 0.0018))
        centre = tip - axis / np.linalg.norm(axis) * plume_len * 0.5
        out.append(_plume(tuple(centre), axis, plume_len, rng.uniform(0.04, 0.062), tones[int(rng.integers(0, len(tones)))]))
    for _ in range(12):  # soft bunny tails low in the bouquet
        ang = rng.uniform(0, 2 * np.pi)
        r = rng.uniform(0.04, 0.13) * (w / 0.42)
        out.append(_blob(r * np.cos(ang), pot_h + top * rng.uniform(0.3, 0.55), r * np.sin(ang), 0.017, 0.024, 0.017, (242, 234, 218)))
    return out


def build_statice_basket(c: Ctx) -> list[trimesh.Trimesh]:
    """Cylindrical woven seagrass basket-vase (11 cm dia x 15 cm) with a dense cluster of dried purple/lilac statice."""
    w, d, h = c.w, c.d, c.h
    rng = np.random.default_rng(8)
    vase_h = 0.15
    vase_r = 0.055
    seagrass: Color = (170, 146, 96)
    out = [frustum(vase_r * 0.92, vase_r, vase_h, (0, vase_h / 2, 0), seagrass, 28)]
    for k in range(5):  # woven bands
        out.append(cylinder(vase_r * 1.012, 0.006, (0, 0.02 + k * 0.028, 0), shade(seagrass, 0.82 if k % 2 else 1.08), 28))
    out.append(cylinder(vase_r * 1.03, 0.01, (0, vase_h - 0.004, 0), shade(seagrass, 0.9), 28))  # rim
    purples = [(122, 96, 150), (148, 120, 176), (176, 156, 200), (104, 82, 130)]
    out += _fan_bouquet(rng, (0, vase_h - 0.01, 0), w / 0.28, h - vase_h, 0.1, 46, (120, 130, 90), purples, 0.014, 0.0014)
    return out


def build_baby_breath_bottle(c: Ctx) -> list[trimesh.Trimesh]:
    """Brown glass 330 ml beer bottle (6 cm x 22 cm) with a dark-red neck collar, white star and white label, holding an
    airy fan of dried golden baby's breath."""
    w, d, h = c.w, c.d, c.h
    rng = np.random.default_rng(3)
    glass: Color = (96, 54, 24)
    r = 0.03
    out = [cylinder(r, 0.12, (0, 0.06, 0), glass, 24)]
    out.append(frustum(r, r * 0.4, 0.05, (0, 0.145, 0), glass, 24))  # shoulder
    out.append(cylinder(r * 0.4, 0.04, (0, 0.19, 0), glass, 20))  # neck
    out.append(cylinder(r * 0.46, 0.012, (0, 0.214, 0), shade(glass, 0.8), 20))  # lip
    out.append(cylinder(r * 1.012, 0.052, (0, 0.074, 0), (240, 240, 236), 24))  # white front label (wraps)
    out.append(cylinder(r * 0.43, 0.026, (0, 0.188, 0), (120, 28, 28), 20))  # red neck collar
    out.append(box((0.011, 0.011, 0.002), (0, 0.188, r * 0.43 + 0.0008), (246, 246, 246)))  # small star mark
    gold = [(214, 186, 128), (232, 208, 156), (200, 168, 108)]
    top = h - 0.215
    out += _fan_bouquet(rng, (0, 0.2, 0), w / 0.25, top, 0.115, 70, (172, 146, 96), gold, 0.0085, 0.0012)
    return out


def build_dahlia_vase(c: Ctx) -> list[trimesh.Trimesh]:
    """Tan matte ceramic vase (14 cm dia x 20 cm) with vertical fluting, white dahlias, Queen Anne's lace and green stems."""
    w, d, h = c.w, c.d, c.h
    rng = np.random.default_rng(13)
    tan: Color = (196, 150, 108)
    vase_h = 0.2
    out = [frustum(0.062, 0.07, vase_h * 0.82, (0, vase_h * 0.41, 0), tan, 28)]
    out.append(frustum(0.07, 0.04, vase_h * 0.18, (0, vase_h * 0.82 + vase_h * 0.09, 0), tan, 28))  # shoulder to mouth
    for k in range(18):  # vertical flutes
        a = 2 * np.pi * k / 18
        out.append(box((0.008, vase_h * 0.76, 0.01), (0.066 * np.cos(a), vase_h * 0.4, 0.066 * np.sin(a)), shade(tan, 0.9)))
        out[-1].apply_transform(trimesh.transformations.rotation_matrix(-a, [0, 1, 0], [0.066 * np.cos(a), 0, 0.066 * np.sin(a)]))
    top = h - vase_h
    greens: Color = (88, 126, 70)
    out += _fan_bouquet(rng, (0, vase_h - 0.01, 0), w / 0.4, top, 0.14, 12, greens, [(238, 242, 232)], 0.007, 0.0014)  # lace florets
    for k in range(6):  # dahlias: full white heads of different sizes at different heights
        ang = 2 * np.pi * k / 6 + rng.uniform(-0.3, 0.3)
        rr = rng.uniform(0.04, 0.12) * (w / 0.4) if k else 0.0
        tx, tz = rr * np.cos(ang), rr * np.sin(ang)
        y1 = vase_h + top * (0.78 if k == 0 else rng.uniform(0.42, 0.72))
        out.append(_stem(0, 0, vase_h - 0.01, tx, tz, y1, greens, 0.0026))
        out += _dahlia_bloom(tx, y1, tz, rng.uniform(0.036, 0.05), (248, 246, 238))
    for _ in range(6):  # leaves
        ang = rng.uniform(0, 2 * np.pi)
        rr = rng.uniform(0.03, 0.1)
        out.append(rbox((0.05, 0.006, 0.02), (rr * np.cos(ang), vase_h + top * rng.uniform(0.15, 0.4), rr * np.sin(ang)), (86, 128, 72), 0.8, 10, 6))
    return out


def build_macrame_planter(c: Ctx) -> list[trimesh.Trimesh]:
    """Wall-mounted boho macrame hanger (25 cm dowel, 12 cm out, ~65 cm of cord and fringe) holding a small matt grey pot
    with a trailing pothos. Origin = bottom of the item (the lowest vine tip); the back of the dowel sits at -Z (wall)."""
    w, d, h = c.w, c.d, c.h
    rng = np.random.default_rng(21)
    cream: Color = (236, 226, 204)
    wood: Color = (176, 132, 86)
    zw = -d / 2 + 0.012  # wall-side plane of the dowel
    top = h
    dowel_len = w
    dw = cylinder(0.009, dowel_len, (0, 0, 0), wood, 12)
    _rot(dw, 90, (0, 0, 1), (0, 0, 0))
    dw.apply_translation((0, top - 0.01, zw))
    out = [dw]
    for sx in (-1, 1):
        out.append(rbox((0.02, 0.02, 0.02), (sx * dowel_len / 2, top - 0.01, zw), shade(wood, 0.9), 0.9, 10, 8))  # dowel end caps
    pot_y = top - 0.25  # pot centre
    pot_r = 0.055
    cz = zw + (d - 0.024) * 0.55  # plant hangs forward of the wall, centred in the protrusion
    out.append(frustum(pot_r * 0.8, pot_r, 0.09, (0, pot_y, cz), (120, 122, 126), 24))  # matt grey pot
    out.append(cylinder(pot_r * 0.9, 0.006, (0, pot_y + 0.045, cz), (60, 48, 36), 20))  # soil
    for sx in (-1, 1):  # triangular hanging cord: dowel ends -> knot above the pot
        out.append(_stem(sx * dowel_len * 0.45, zw, top - 0.015, 0, cz, pot_y + 0.14, cream, 0.0028))
    out.append(rbox((0.03, 0.034, 0.03), (0, pot_y + 0.14, cz), cream, 0.8, 12, 8))  # top knot
    for k in range(6):  # four cords down around the pot with diamond knots
        a = 2 * np.pi * k / 6
        px, pz = pot_r * 0.95 * np.cos(a), cz + pot_r * 0.95 * np.sin(a)
        out.append(_stem(0, cz, pot_y + 0.14, px, pz, pot_y - 0.035, cream, 0.0022))
        for ky in (0.12, 0.05):
            out.append(rbox((0.014, 0.014, 0.014), (px * (0.55 + ky * 2), pot_y + ky, cz + (pz - cz) * (0.55 + ky * 2)), cream, 0.7, 8, 6))
    out.append(rbox((pot_r * 2.1, 0.07, pot_r * 1.4), (0, pot_y - 0.01, cz + pot_r * 0.55), shade(cream, 1.02), 0.45, 18, 10))  # woven front pocket
    for i in range(16):  # fringe below the pot
        fx = -0.075 + i * 0.01
        fl = rng.uniform(0.28, 0.36)
        out.append(box((0.004, fl, 0.004), (fx, pot_y - 0.05 - fl / 2, cz + pot_r * 0.8), cream))
    pothos: Color = (66, 120, 60)
    for k in range(9):  # trailing vines with leaves
        x = rng.uniform(-pot_r, pot_r)
        length = rng.uniform(0.38, 0.56) if k < 6 else rng.uniform(0.1, 0.2)
        y_end = pot_y + 0.04 - length - 0.04
        out.append(_stem(x, cz + pot_r * 0.7, pot_y + 0.04, x * 1.1, cz + pot_r * 0.9, max(y_end, 0.0), (74, 96, 52), 0.0016))
        for j in range(5):
            ly = pot_y + 0.04 - length * (j + 1) / 5
            if ly < 0:
                continue
            out.append(rbox((0.036, 0.004, 0.026), (x * 1.1 + rng.uniform(-0.012, 0.012), ly, cz + pot_r * 0.9 + rng.uniform(0, 0.012)), shade(pothos, rng.uniform(0.85, 1.15)), 0.8, 10, 6))
    return out


def build_pomi_bouquet(c: Ctx) -> list[trimesh.Trimesh]:
    """Clear glass Pomi passata bottle (7.5 cm x 21 cm) with its white/red tomato label, filled with a rustic dried bouquet
    of baby's breath, statice and eucalyptus."""
    w, d, h = c.w, c.d, c.h
    rng = np.random.default_rng(31)
    clear: Color = (206, 224, 228)
    r = 0.0375
    out = [cylinder(r, 0.13, (0, 0.065, 0), clear, 26)]
    out.append(frustum(r, r * 0.45, 0.05, (0, 0.155, 0), clear, 26))
    out.append(cylinder(r * 0.45, 0.025, (0, 0.1925, 0), clear, 20))
    out.append(cylinder(r * 0.5, 0.01, (0, 0.2075, 0), shade(clear, 0.9), 20))
    out.append(cylinder(r * 1.012, 0.07, (0, 0.075, 0), (242, 240, 232), 26))  # white label
    out.append(cylinder(r * 1.016, 0.016, (0, 0.045, 0), (186, 36, 32), 26))  # red lower band
    out.append(cylinder(r * 1.016, 0.012, (0, 0.108, 0), (186, 36, 32), 26))  # red upper band
    out.append(rbox((0.022, 0.022, 0.003), (0, 0.078, r * 1.0), (200, 40, 34), 0.9, 12, 8))  # tomato mark
    out.append(box((0.016, 0.003, 0.003), (0, 0.092, r * 1.0 + 0.0005), (70, 130, 60)))
    top = h - 0.2
    out += _fan_bouquet(rng, (0, 0.19, 0), w / 0.3, top, 0.12, 40, (150, 140, 96), [(236, 220, 176), (232, 226, 206)], 0.008, 0.0013)  # baby's breath
    out += _fan_bouquet(rng, (0, 0.19, 0), w / 0.3, top * 0.9, 0.09, 14, (130, 130, 90), [(128, 100, 156), (152, 128, 178)], 0.012, 0.0014)  # statice
    for _ in range(8):  # eucalyptus leaves
        ang = rng.uniform(0, 2 * np.pi)
        rr = rng.uniform(0.03, 0.11)
        out.append(rbox((0.03, 0.005, 0.016), (rr * np.cos(ang), 0.19 + top * rng.uniform(0.35, 0.8), rr * np.sin(ang)), (110, 84, 60), 0.8, 10, 6))
    return out



def _fitted(builder: Callable[[Ctx], list[trimesh.Trimesh]], wall_back: bool = False) -> Callable[[Ctx], list[trimesh.Trimesh]]:
    """Scale a freeform builder's result (stems and blooms never come out exactly sized) so the whole piece measures the
    requested overall width x depth x height, centred on X/Z (or flat against -Z for wall pieces) and resting on y = 0."""

    def build(c: Ctx) -> list[trimesh.Trimesh]:
        parts = builder(c)
        lo = np.min([p.bounds[0] for p in parts], axis=0)
        hi = np.max([p.bounds[1] for p in parts], axis=0)
        size = np.maximum(hi - lo, 1e-6)
        k = np.array([c.w, c.h, c.d]) / size
        for p in parts:
            p.apply_translation(-lo)
            p.vertices *= k
            p.apply_translation((-c.w / 2, 0.0, -c.d / 2))
        return parts

    build.__name__ = getattr(builder, "__name__", "fitted")
    return build



# ----------------------------------------------------------------------------- entrance: shoe cabinet, sunburst mirror, palm

def build_shoe_cabinet(c: Ctx) -> list[trimesh.Trimesh]:
    """Slim white 3-tier shoe cabinet (60 x 28 x 130 cm): overhanging top, one open cubby, three shaker-style tilt-out
    doors with small round black knobs, on a low plinth with corner cut-outs."""
    w, d, h = c.w, c.d, c.h
    white: Color = (244, 244, 242)
    shade_w: Color = shade(white, 0.93)
    black: Color = (28, 28, 30)
    plinth_h = 0.07
    top_t = 0.022
    side_t = 0.018
    out: list[trimesh.Trimesh] = []
    # plinth: a base slab on two corner feet with a cut-out between them
    out.append(box((w * 0.96, 0.035, d * 0.9), (0, plinth_h - 0.0175, 0), shade_w))
    for sx in (-1, 1):
        out.append(box((0.085, plinth_h - 0.035, d * 0.9), (sx * (w * 0.48 - 0.0425), (plinth_h - 0.035) / 2, 0), white))
    # carcass
    body_h = h - plinth_h - top_t
    for sx in (-1, 1):
        out.append(box((side_t, body_h, d * 0.97), (sx * (w / 2 - 0.0095 - 0.01), plinth_h + body_h / 2, -0.005), white))
    out.append(box((w - 0.04, body_h, 0.012), (0, plinth_h + body_h / 2, -d / 2 + 0.01), shade_w))  # back panel
    out.append(box((w - 0.04, 0.018, d * 0.95), (0, plinth_h + 0.009, -0.005), white))  # bottom
    out.append(rbox((w, top_t, d), (0, h - top_t / 2, 0.003), white, 0.12, 24, 8))  # overhanging top, soft front edge
    # open cubby under the top
    cubby_h = 0.13
    cubby_bottom = h - top_t - cubby_h
    out.append(box((w - 0.04, 0.02, d * 0.95), (0, cubby_bottom + 0.01, -0.005), white))  # shelf the cubby sits on
    out.append(box((w - 0.04, cubby_h - 0.02, 0.004), (0, cubby_bottom + 0.02 + (cubby_h - 0.02) / 2, -d / 2 + 0.017), shade(white, 0.88)))  # shadowed back
    # three tilt-out doors
    zone_bottom = plinth_h + 0.018
    zone_h = cubby_bottom - zone_bottom
    gap = 0.004
    dh = (zone_h - gap * 4) / 3
    dw = w - 0.04 - 2 * 0.003
    zf = d / 2 - 0.009
    for k in range(3):
        y0 = zone_bottom + gap + k * (dh + gap)
        yc = y0 + dh / 2
        out.append(box((dw, dh, 0.018), (0, yc, zf), white))  # door slab
        # shaker frame: slightly proud border around a recessed centre panel
        b = 0.034
        for sy in (-1, 1):
            out.append(box((dw - 0.01, 0.006, 0.006), (0, yc + sy * (dh / 2 - b), zf + 0.011), shade(white, 0.96)))
        for sx in (-1, 1):
            out.append(box((0.006, dh - 2 * b, 0.006), (sx * (dw / 2 - b - 0.002), yc, zf + 0.011), shade(white, 0.96)))
        out.append(box((dw - 2 * b - 0.01, dh - 2 * b, 0.003), (0, yc, zf + 0.0095), shade(white, 0.985)))  # recessed panel
        knob = cylinder(0.0095, 0.012, (0, 0, 0), black, 18)
        _rot(knob, 90, (1, 0, 0), (0, 0, 0))
        knob.apply_translation((0, y0 + dh - 0.04, zf + 0.0145))
        out.append(knob)
    return out


def build_sunburst_mirror(c: Ctx) -> list[trimesh.Trimesh]:
    """Boho rattan sunburst wall mirror (~60 cm across, 3 cm deep): a round glass mirror in two woven rattan rings with
    straight bamboo rays fanning out. Hangs flat on the wall: the back is at -Z, bottom of the item at y = 0."""
    w, d, h = c.w, c.d, c.h
    rattan: Color = (205, 160, 98)
    light: Color = (222, 184, 124)
    R = min(w, h) / 2
    cy = h / 2
    glass = cylinder(R * 0.42, 0.006, (0, 0, 0), (206, 218, 226), 48)  # mirror glass (axis Y -> rotate to face +Z)
    _rot(glass, 90, (1, 0, 0), (0, 0, 0))
    glass.apply_translation((0, cy, -d / 2 + 0.01))
    out = [glass]
    for rr, tube, z in ((R * 0.46, 0.0075, -d / 2 + 0.012), (R * 0.54, 0.0075, -d / 2 + 0.014)):  # two woven rings
        ring = trimesh.creation.annulus(r_min=rr - tube, r_max=rr + tube, height=0.012, sections=64)
        ring.visual.vertex_colors = np.tile(np.array([*rattan, 255], dtype=np.uint8), (len(ring.vertices), 1))
        ring.apply_translation((0, cy, z))
        out.append(ring)
    for k in range(48):  # weave: short diagonal ties between the rings
        a = 2 * np.pi * k / 48
        r0, r1 = R * 0.46, R * 0.54
        out.append(_stem(r0 * np.cos(a), -d / 2 + 0.016, cy + r0 * np.sin(a), r1 * np.cos(a + 0.12), -d / 2 + 0.016, cy + r1 * np.sin(a + 0.12), light, 0.0022))
    n = 44
    for k in range(n):  # straight rays, alternating long and short, a little behind and in front of the rings
        a = 2 * np.pi * (k + 0.5) / n
        r_out = R * (1.0 if k % 2 == 0 else 0.88)
        z = -d / 2 + (0.008 if k % 2 == 0 else 0.02)
        out.append(_stem(R * 0.5 * np.cos(a), z, cy + R * 0.5 * np.sin(a), r_out * np.cos(a), z, cy + r_out * np.sin(a), rattan if k % 4 else light, 0.0042))
    return out


def build_parlor_palm(c: Ctx) -> list[trimesh.Trimesh]:
    """Parlor palm (Chamaedorea elegans) in a glossy white tapered pot: slender arching stems carrying two rows of
    feathery dark-green leaflets, dark soil in the pot."""
    w, d, h = c.w, c.d, c.h
    rng = np.random.default_rng(17)
    white: Color = (248, 248, 247)
    pot_h = 0.24
    top_r, base_r = 0.12, 0.085
    out = [frustum(base_r, top_r, pot_h, (0, pot_h / 2, 0), white, 36)]
    out.append(cylinder(top_r * 1.03, 0.012, (0, pot_h - 0.006, 0), shade(white, 0.97), 36))  # rolled rim
    out.append(cylinder(top_r * 0.93, 0.004, (0, pot_h - 0.012, 0), (46, 34, 26), 32))  # dark soil
    spread = 0.5 * min(w, d)
    height = h - pot_h
    greens = [(52, 108, 48), (44, 98, 44), (62, 120, 54), (38, 88, 40)]
    n_fronds = 9
    for f in range(n_fronds):
        a = 2 * np.pi * f / n_fronds + rng.uniform(-0.25, 0.25)
        reach = spread * rng.uniform(0.55, 1.0)
        rise = height * rng.uniform(0.62, 1.0)
        pts = []
        for t in np.linspace(0, 1, 11):
            r = reach * (t ** 1.15)
            y = pot_h + rise * np.sin(t * np.pi * 0.62) * (1.0 - 0.15 * t) - 0.12 * height * max(0.0, t - 0.55)
            pts.append(np.array([r * np.cos(a), y, r * np.sin(a)]))
        for i in range(len(pts) - 1):
            p0, p1 = pts[i], pts[i + 1]
            out.append(_stem(p0[0], p0[2], p0[1], p1[0], p1[2], p1[1], (74, 118, 56), 0.0032 if i > 2 else 0.0042))
        side = np.array([-np.sin(a), 0.0, np.cos(a)])
        for i in range(3, len(pts) - 1):  # leaflets on both sides of the upper two thirds of the stem
            t = i / (len(pts) - 1)
            tangent = pts[i + 1] - pts[i]
            tangent = tangent / max(float(np.linalg.norm(tangent)), 1e-9)
            length = 0.15 * (1.0 - 0.45 * t) + 0.02
            for sgn in (-1, 1):
                direction = side * sgn * 0.95 + tangent * 0.5 + np.array([0.0, -0.28, 0.0])
                direction = direction / np.linalg.norm(direction)
                centre = pts[i] + direction * length / 2
                col = greens[int(rng.integers(0, len(greens)))]
                out.append(_plume(tuple(centre), direction, length, 0.013, col))
        tip_dir = pts[-1] - pts[-2]
        out.append(_plume(tuple(pts[-1] + tip_dir / np.linalg.norm(tip_dir) * 0.04), tip_dir, 0.09, 0.012, greens[0]))
    return out


# ----------------------------------------------------------------------------- personal pieces: mirror, guitar, hamper, shelves

MATTE_BLACK: Color = (34, 34, 36)


def _font(size: int, names: tuple[str, ...]):
    """A TrueType font by file name (Windows / DejaVu locations), else Pillow's built-in scalable font."""
    from PIL import ImageFont

    for name in names:
        for folder in ("C:/Windows/Fonts/", "/usr/share/fonts/truetype/dejavu/", "/Library/Fonts/", ""):
            try:
                return ImageFont.truetype(folder + name, size)
            except OSError:
                continue
    return ImageFont.load_default(size=size)


def _decal(img, w: float, h: float, center: tuple[float, float, float], fallback: Color) -> trimesh.Trimesh:
    """Flat w x h picture facing +Z (a print, a logo), centred on ``center``. Image top = up."""
    x, y, z = center
    m = trimesh.Trimesh(
        vertices=[[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]],
        faces=[[0, 1, 2], [0, 2, 3]],
        process=False,
    )
    uv = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], dtype=np.float32)
    try:
        material = trimesh.visual.material.PBRMaterial(baseColorTexture=img, roughnessFactor=1.0, metallicFactor=0.0)
        m.visual = trimesh.visual.TextureVisuals(uv=uv, material=material)
    except Exception:  # noqa: BLE001  (no texture support: a plain patch)
        m.visual = trimesh.visual.ColorVisuals(mesh=m, vertex_colors=np.tile(np.array([*fallback, 255], dtype=np.uint8), (4, 1)))
    return m


def _flat(faces_xyz: list[list[np.ndarray]], color: Color) -> trimesh.Trimesh:
    """Mesh from triangles given as vertex triples, each face keeping its own flat normal."""
    verts = np.array([v for tri in faces_xyz for v in tri], dtype=float)
    m = trimesh.Trimesh(vertices=verts, faces=np.arange(len(verts)).reshape(-1, 3), process=False)
    m.visual = trimesh.visual.ColorVisuals(mesh=m, vertex_colors=np.tile(np.array([*color, 255], dtype=np.uint8), (len(verts), 1)))
    return m


def _arch_outline(w: float, h: float, corner: float, y0: float = 0.0, n_arc: int = 48, n_corner: int = 8) -> np.ndarray:
    """Counter-clockwise outline (x, y) of an arch-top panel: semicircular top, small rounded bottom corners."""
    R = w / 2
    cy = y0 + h - R
    pts = [(R - corner + corner * np.cos(a), y0 + corner + corner * np.sin(a)) for a in np.linspace(-np.pi / 2, 0, n_corner)]
    pts += [(R * np.cos(a), cy + R * np.sin(a)) for a in np.linspace(0, np.pi, n_arc)]
    pts += [(-R + corner + corner * np.cos(a), y0 + corner + corner * np.sin(a)) for a in np.linspace(np.pi, 1.5 * np.pi, n_corner)]
    return np.array(pts)


def _outline_band(outer: np.ndarray, inner: np.ndarray, t: float, color: Color) -> trimesh.Trimesh:
    """Frame of thickness t (along Z, centred on z = 0) between two outlines with the same point count."""
    tris: list[list[np.ndarray]] = []
    n = len(outer)
    for i in range(n):
        j = (i + 1) % n
        of_i, of_j = np.array([*outer[i], t / 2]), np.array([*outer[j], t / 2])
        ob_i, ob_j = np.array([*outer[i], -t / 2]), np.array([*outer[j], -t / 2])
        if_i, if_j = np.array([*inner[i], t / 2]), np.array([*inner[j], t / 2])
        ib_i, ib_j = np.array([*inner[i], -t / 2]), np.array([*inner[j], -t / 2])
        tris += [[of_i, of_j, if_j], [of_i, if_j, if_i]]  # front
        tris += [[ob_i, ib_j, ob_j], [ob_i, ib_i, ib_j]]  # back
        tris += [[ob_i, ob_j, of_j], [ob_i, of_j, of_i]]  # outer edge
        tris += [[ib_i, if_j, ib_j], [ib_i, if_i, if_j]]  # inner edge
    return _flat(tris, color)


def _outline_fill(outline: np.ndarray, z: float, color: Color, both_sides: bool = True) -> trimesh.Trimesh:
    """Flat convex panel (glass) on the plane z, fanned from its centroid."""
    c = np.array([*outline.mean(axis=0), z])
    tris: list[list[np.ndarray]] = []
    n = len(outline)
    for i in range(n):
        a, b = np.array([*outline[i], z]), np.array([*outline[(i + 1) % n], z])
        tris.append([c, a, b])
        if both_sides:
            tris.append([c, b, a])
    return _flat(tris, color)


def _path(points: list[tuple[float, float, float]], color: Color, r: float) -> list[trimesh.Trimesh]:
    """A rod bent through (x, y, z) points."""
    return [_stem(p[0], p[2], p[1], q[0], q[2], q[1], color, r) for p, q in zip(points, points[1:])
            if float(np.linalg.norm(np.subtract(q, p))) > 1e-6]


def build_arched_floor_mirror(c: Ctx) -> list[trimesh.Trimesh]:
    """Full-length standing mirror (45 x 160 cm): thin matte black metal frame (~2 cm) with a semicircular arched top and
    slightly rounded bottom corners, clear glass, leaning back a little on a fold-out black U-shaped rear kickstand.
    The glass faces +Z; the kickstand reaches back to -Z."""
    w = c.w
    h_frame = 1.6
    band, t = 0.02, 0.02
    outer = _arch_outline(w, h_frame, 0.03)
    inner = _arch_outline(w - 2 * band, h_frame - 2 * band, 0.012, y0=band)
    glass_edge = _arch_outline(w - 1.4 * band, h_frame - 1.4 * band, 0.016, y0=0.7 * band)
    out = [_outline_band(outer, inner, t, MATTE_BLACK)]
    out.append(_outline_fill(glass_edge, 0.002, (196, 208, 214), both_sides=False))  # glass, mirror side
    out.append(_outline_fill(glass_edge[::-1], -0.004, (52, 52, 54), both_sides=False))  # grey backing board
    hinge_y = 0.98
    for sx in (-1, 1):
        out.append(box((0.03, 0.04, 0.012), (sx * 0.13, hinge_y, -t / 2 - 0.006), MATTE_BLACK))  # hinge brackets
    lean = -9.0  # top of the frame leans back toward -Z
    for m in out:
        _rot(m, lean, (1, 0, 0), (0, 0, t / 2))
    hinge = np.array([0.0, hinge_y, -t / 2 - 0.012])
    ang = np.radians(lean)
    hy = hinge[1] * np.cos(ang) - (hinge[2] - t / 2) * np.sin(ang)
    hz = hinge[1] * np.sin(ang) + (hinge[2] - t / 2) * np.cos(ang) + t / 2
    foot_z = hz - 0.27
    for sx in (-1, 1):  # U-shaped kickstand: two legs down to a floor bar
        out += _path([(sx * 0.13, hy, hz), (sx * 0.13, 0.012, foot_z)], MATTE_BLACK, 0.006)
    out += _path([(-0.13, 0.012, foot_z), (0.13, 0.012, foot_z)], MATTE_BLACK, 0.006)
    for sx in (-1, 1):
        out.append(rbox((0.02, 0.012, 0.03), (sx * 0.13, 0.006, foot_z), (20, 20, 22), 0.6, 12, 8))  # rubber feet
        out.append(rbox((0.05, 0.012, 0.03), (sx * (w / 2 - 0.05), 0.006, 0.0), (20, 20, 22), 0.6, 12, 8))  # frame feet
    return out


def _fender_logo(px_w: int = 360, px_h: int = 120, bg: Color = (40, 40, 43)):
    from PIL import Image, ImageDraw

    img = Image.new("RGB", (px_w, px_h), bg)
    draw = ImageDraw.Draw(img)
    font = _font(92, ("BRUSHSCI.TTF", "segoesc.ttf", "DejaVuSans-Oblique.ttf"))
    box_ = draw.textbbox((0, 0), "Fender", font=font)
    tw, th = box_[2] - box_[0], box_[3] - box_[1]
    draw.text(((px_w - tw) / 2 - box_[0], (px_h - th) / 2 - box_[1]), "Fender", font=font, fill=(244, 244, 242))
    return img


def build_guitar_gig_bag(c: Ctx) -> list[trimesh.Trimesh]:
    """Acoustic guitar zipped in a padded matte black nylon gig bag, standing upright (108 x 42 x 15 cm): rounded lower
    and upper bouts, neck and headstock sections, a zippered front pocket with a white script "Fender" logo near its
    bottom right, a side carry handle and two padded shoulder straps on the back (-Z)."""
    black = MATTE_BLACK
    seam: Color = (74, 74, 78)
    pocket: Color = (40, 40, 43)
    out = [
        rbox((0.42, 0.46, 0.15), (0, 0.23, 0), black, 0.7, 40, 24),  # lower bout
        rbox((0.33, 0.34, 0.14), (0, 0.55, 0), black, 0.7, 40, 24),  # upper bout
        rbox((0.115, 0.28, 0.085), (0, 0.81, -0.012), black, 0.45, 24, 16),  # neck
        rbox((0.17, 0.19, 0.09), (0, 0.985, -0.012), black, 0.55, 24, 16),  # headstock end
    ]
    for size, centre in (((0.426, 0.466, 0.012), (0, 0.23, 0)), ((0.336, 0.346, 0.012), (0, 0.55, 0)),
                         ((0.121, 0.28, 0.01), (0, 0.81, -0.012)), ((0.176, 0.196, 0.01), (0, 0.985, -0.012))):
        out.append(rbox(size, centre, seam, 0.7, 40, 6))  # zip seam running round the sides
    out.append(rbox((0.275, 0.27, 0.036), (0, 0.235, 0.058), seam, 0.3, 32, 16))  # pocket zip outline
    out.append(rbox((0.26, 0.255, 0.04), (0, 0.235, 0.0605), pocket, 0.3, 32, 16))  # front pocket
    out.append(box((0.012, 0.03, 0.006), (0.12, 0.355, 0.075), (176, 178, 182)))  # zip pull
    out.append(_decal(_fender_logo(), 0.1, 0.033, (0.055, 0.15, 0.0812), (244, 244, 242)))
    out.append(rbox((0.03, 0.14, 0.04), (0.172, 0.56, 0.0), (26, 26, 28), 0.5, 16, 12))  # side carry handle
    for sx in (-1, 1):
        strap = rbox((0.05, 0.5, 0.022), (sx * 0.07, 0.48, -0.078), (28, 28, 30), 0.35, 16, 12)  # shoulder straps
        tilt(strap, 0, sx * 6, (sx * 0.07, 0.48, -0.078))
        out.append(strap)
        out.append(box((0.04, 0.025, 0.012), (sx * 0.085, 0.24, -0.086), (60, 60, 64)))  # strap buckles
    return out


def _laundry_print(px_w: int = 420, px_h: int = 450, bg: Color = (236, 229, 212)):
    """Front print: DELUXE / LAUNDRY / SERVICE, three care icons between two rules, wash . dry . fold."""
    from PIL import Image, ImageDraw

    ink = (56, 54, 52)
    img = Image.new("RGB", (px_w, px_h), bg)
    d = ImageDraw.Draw(img)
    big = _font(64, ("georgiab.ttf", "timesbd.ttf", "DejaVuSerif-Bold.ttf"))
    small = _font(34, ("georgiai.ttf", "timesi.ttf", "DejaVuSerif-Italic.ttf"))

    def centred(text: str, y: int, font) -> None:
        b = d.textbbox((0, 0), text, font=font)
        d.text(((px_w - (b[2] - b[0])) / 2 - b[0], y - b[1]), text, font=font, fill=ink)

    centred("DELUXE", 18, big)
    centred("LAUNDRY", 96, big)
    centred("SERVICE", 174, big)
    d.line((60, 262, px_w - 60, 262), fill=ink, width=4)
    cy = 312
    # wash tub with water wave
    d.polygon([(92, cy - 26), (152, cy - 26), (142, cy + 26), (102, cy + 26)], outline=ink, width=4)
    d.line([(96, cy - 10), (108, cy - 16), (122, cy - 10), (136, cy - 16), (148, cy - 10)], fill=ink, width=3)
    # tumble dry: square with a circle
    d.rectangle((182, cy - 28, 238, cy + 28), outline=ink, width=4)
    d.ellipse((192, cy - 18, 228, cy + 18), outline=ink, width=4)
    # iron
    d.polygon([(268, cy + 22), (282, cy - 16), (326, cy - 16), (334, cy + 22)], outline=ink, width=4)
    d.line([(288, cy - 16), (292, cy - 28), (320, cy - 28)], fill=ink, width=4)
    d.line((60, 362, px_w - 60, 362), fill=ink, width=4)
    centred("wash \u00b7 dry \u00b7 fold", 384, small)
    return img


def build_laundry_hamper(c: Ctx) -> list[trimesh.Trimesh]:
    """Folding laundry hamper (38 x 34 x 58 cm with handles): a cream canvas bag hung from the top rim of a slim black
    wire X-frame stand, its cuff folded over the rim, wire carry handles rising at both sides, printed on the front
    with "DELUXE LAUNDRY SERVICE", three care icons between two rules and "wash . dry . fold". Empty."""
    w, d = c.w, c.d
    canvas: Color = (236, 229, 212)
    wire = (24, 24, 26)
    r = 0.0045
    rim_y = 0.5
    hw, hd = w / 2 - 0.006, d / 2 - 0.006
    out = [rbox((w - 0.03, 0.42, d - 0.03), (0, 0.29, 0), canvas, 0.14, 32, 18)]  # bag body
    out.append(rbox((w - 0.012, 0.065, d - 0.012), (0, rim_y - 0.026, 0), shade(canvas, 0.96), 0.12, 32, 10))  # folded cuff
    out.append(_decal(_laundry_print(bg=canvas), 0.27, 0.29, (0, 0.27, (d - 0.03) / 2 + 0.0015), canvas))
    out += _path([(-hw, rim_y, -hd), (hw, rim_y, -hd), (hw, rim_y, hd), (-hw, rim_y, hd), (-hw, rim_y, -hd)], wire, r)  # top rim
    for sx in (-1, 1):
        x = sx * (hw + 0.004)
        out += _path([(x, 0.006, -hd), (x, rim_y, hd)], wire, r)  # X legs
        out += _path([(x, 0.006, hd), (x, rim_y, -hd)], wire, r)
        out += _path([(x, rim_y, -0.075), (x, 0.565, -0.065), (x, 0.575, 0.0), (x, 0.565, 0.065), (x, rim_y, 0.075)], wire, r)  # handle
        out.append(cylinder(0.007, 0.012, (x, rim_y * 0.5, 0), (40, 40, 42), 12))  # pivot rivet
    for sz in (-1, 1):
        out += _path([(-hw - 0.004, 0.006, sz * hd), (hw + 0.004, 0.006, sz * hd)], wire, r)  # floor bars
    return out


def build_pine_wall_shelf(c: Ctx) -> list[trimesh.Trimesh]:
    """One natural pine wall shelf: a 65 x 18 x 2 cm board on two wooden right-angle brackets (~16 cm) with diagonal
    braces. Back against the wall (-Z), bottom of the brackets at y = 0. The set of two is this one asset placed twice."""
    w, d, h = c.w, c.d, c.h
    pine: Color = (228, 198, 152)
    bracket: Color = (214, 180, 132)
    knot: Color = (150, 104, 62)
    t = 0.02
    zb = -d / 2
    out = [box((w, t, d), (0, h - t / 2, 0), pine)]
    rng = np.random.default_rng(65)
    for _ in range(9):  # grain on the top and front
        gx, gz = rng.uniform(-w * 0.3, w * 0.3), rng.uniform(-d * 0.4, d * 0.4)
        out.append(box((rng.uniform(0.12, 0.3), 0.0006, 0.0016), (gx, h + 0.0003, gz), shade(pine, 0.9)))
    for kx, kz in ((-0.18, 0.03), (0.21, -0.04)):  # knots
        out.append(rbox((0.014, 0.0012, 0.01), (kx, h + 0.0002, kz), knot, 0.9, 12, 6))
    out.append(rbox((0.01, 0.008, 0.0012), (0.05, h - t / 2, d / 2 + 0.0002), knot, 0.9, 12, 6))
    arm = d - 0.03
    for bx in (-w / 2 + 0.1, w / 2 - 0.1):
        out.append(box((0.02, h - t, 0.022), (bx, (h - t) / 2, zb + 0.011), bracket))  # upright on the wall
        out.append(box((0.02, 0.022, arm), (bx, h - t - 0.011, zb + arm / 2), bracket))  # arm under the board
        y0, z0 = 0.03, zb + 0.022
        y1, z1 = h - t - 0.022, zb + arm - 0.025
        length = float(np.hypot(y1 - y0, z1 - z0))
        brace = box((0.018, length, 0.018), (0, 0, 0), shade(bracket, 0.97))
        _rot(brace, np.degrees(np.arctan2(z1 - z0, y1 - y0)), (1, 0, 0), (0, 0, 0))
        brace.apply_translation((bx, (y0 + y1) / 2, (z0 + z1) / 2))
        out.append(brace)
        for sy in (0.035, h - t - 0.045):  # screw heads
            s = cylinder(0.004, 0.002, (0, 0, 0), (120, 112, 100), 10)
            _rot(s, 90, (1, 0, 0), (0, 0, 0))
            s.apply_translation((bx, sy, zb + 0.0225))
            out.append(s)
    return out


def build_rattan_rainbow_shelf(c: Ctx) -> list[trimesh.Trimesh]:
    """Boho rattan rainbow wall shelf (32 x 38 x 12 cm): concentric woven rainbow arches against the wall, a small
    woven flat ledge, and four curved U-shaped hooks hanging below it. Empty. Back = -Z, bottom of the hooks at y = 0."""
    w, d, h = c.w, c.d, c.h
    rattan: Color = (206, 166, 110)
    light: Color = (228, 198, 148)
    ledge_y = 0.13
    zb = -d / 2 + 0.01
    R0 = w / 2 - 0.009
    cy = h - R0 - 0.009
    out: list[trimesh.Trimesh] = []
    for k, (rr, tube) in enumerate(((R0, 0.009), (R0 - 0.037, 0.0085), (R0 - 0.074, 0.008), (R0 - 0.11, 0.0075))):
        col = rattan if k % 2 == 0 else light
        pts = [(rr, ledge_y, zb)] + [(rr * np.cos(a), cy + rr * np.sin(a), zb) for a in np.linspace(0, np.pi, 26)] + [(-rr, ledge_y, zb)]
        for i, (p, q) in enumerate(zip(pts, pts[1:])):  # wrapped cane: alternating shades along each arch
            out.append(_stem(p[0], p[2], p[1], q[0], q[2], q[1], col if i % 2 else shade(col, 0.9), tube))
    out.append(box((w, 0.015, d - 0.01), (0, ledge_y - 0.0075, 0.005), rattan))  # woven ledge
    for i in range(7):  # weave on the ledge top
        out.append(box((w * 0.96, 0.0012, 0.006), (0, ledge_y + 0.0006, -d / 2 + 0.016 + i * 0.015), shade(light, 1.0 if i % 2 else 0.92)))
    out += _path([(-w / 2, ledge_y + 0.002, d / 2 - 0.004), (w / 2, ledge_y + 0.002, d / 2 - 0.004)], shade(rattan, 0.85), 0.005)  # front rim
    hook: Color = (186, 144, 92)
    for hx in (-0.12, -0.04, 0.04, 0.12):  # four U hooks under the ledge
        pts = [(hx, ledge_y - 0.015, -0.012), (hx, 0.035, -0.012)]
        pts += [(hx, 0.035 - 0.02 * np.sin(a), 0.008 - 0.02 * np.cos(a)) for a in np.linspace(0, np.pi, 10)]
        pts += [(hx, 0.06, 0.028)]
        out += _path(pts, hook, 0.0042)
    return out


def build_oak_white_nightstand(c: Ctx) -> list[trimesh.Trimesh]:
    """Compact 2-drawer nightstand (41 x 41 x 48 cm): light natural oak laminate carcass (flat top, side panels, a
    bottom shelf and a recessed kick rail) holding two stacked matte white flat drawer fronts, each with a slim angled
    white metal lip pull centred on its top edge. Front = +Z; the pulls count in the overall depth."""
    w, h = c.w, c.h
    lip = 0.02  # how far the pulls stand proud of the drawer fronts
    d = c.d - lip
    oak: Color = (214, 178, 128)
    white: Color = (241, 241, 239)
    t = 0.018
    out = [
        box((w, t, d), (0, h - t / 2, 0), oak),  # top
        box((w - 2 * t, h - t, 0.008), (0, (h - t) / 2, -d / 2 + 0.004), shade(oak, 0.9)),  # back
    ]
    for sx in (-1, 1):
        out.append(box((t, h - t, d), (sx * (w / 2 - t / 2), (h - t) / 2, 0), shade(oak, 0.97)))  # side panels
    kick_h = 0.036
    out.append(box((w - 2 * t, kick_h, t), (0, kick_h / 2, d / 2 - 0.012 - t / 2), shade(oak, 0.86)))  # recessed kick rail
    out.append(box((w - 2 * t, t, d - 0.01), (0, kick_h + t / 2, 0.0), oak))  # bottom shelf
    for k in range(5):  # oak grain on the top and the sides
        gz = -d * 0.4 + k * d * 0.2
        out.append(box((w * 0.9, 0.0005, 0.0012), (0, h + 0.0002, gz), shade(oak, 0.92)))
    zone0, zone1 = kick_h + t, h - t
    out.append(box((w - 2 * t, zone1 - zone0, 0.006), (0, (zone0 + zone1) / 2, d / 2 - 0.03), (70, 64, 58)))  # dark inside, seen in the gaps
    gap = 0.004
    dh = (zone1 - zone0 - 3 * gap) / 2
    for k in range(2):
        y0 = zone0 + gap + k * (dh + gap)
        out.append(box((w - 2 * t - 2 * gap, dh, t), (0, y0 + dh / 2, d / 2 - t / 2), white))  # drawer front
        pull = box((0.1, 0.0035, 0.024), (0, 0, 0.012), (226, 227, 228))  # angled lip pull on the top edge
        _rot(pull, 28, (1, 0, 0), (0, 0, 0))
        pull.apply_translation((0, y0 + dh - 0.004, d / 2 - 0.002))
        out.append(pull)
        out.append(box((0.1, 0.012, 0.004), (0, y0 + dh - 0.008, d / 2 + 0.001), (226, 227, 228)))  # pull mounting plate
    for m in out:
        m.apply_translation((0, 0, -lip / 2))
    return out


def build_low_platform_bed(c: Ctx) -> list[trimesh.Trimesh]:
    """Low-profile matte white platform bed (123 x 190 cm, 34 cm high with the mattress), no headboard: a plain rail
    frame whose ends drop to short integrated corner legs, a slatted deck, and a mattress in a crisp white fitted sheet.
    Bare (no pillows or blankets). Length along Z, head end at -Z."""
    w, d, h = c.w, c.d, c.h
    frame: Color = (238, 238, 236)
    sheet: Color = (247, 247, 246)
    rail_t = 0.025
    rail_top = h * 0.5  # ~17 cm: the rails hide the lower third of the mattress
    leg_h = 0.035
    rail_h = rail_top - leg_h
    out: list[trimesh.Trimesh] = []
    for sx in (-1, 1):
        out.append(box((rail_t, rail_h, d), (sx * (w / 2 - rail_t / 2), leg_h + rail_h / 2, 0), frame))  # side rails
    for sz in (-1, 1):
        out.append(box((w - 2 * rail_t, rail_h, rail_t), (0, leg_h + rail_h / 2, sz * (d / 2 - rail_t / 2)), frame))  # end rails
    leg = 0.1
    for sx in (-1, 1):
        for sz in (-1, 1):  # L-shaped corner legs: the rails carried down to the floor at each corner
            out.append(box((rail_t, leg_h, leg), (sx * (w / 2 - rail_t / 2), leg_h / 2, sz * (d / 2 - leg / 2)), frame))
            out.append(box((leg, leg_h, rail_t), (sx * (w / 2 - leg / 2), leg_h / 2, sz * (d / 2 - rail_t / 2)), frame))
            for along_x in (True, False):  # small rounded shoulder where the leg meets the rail
                pos = (sx * (w / 2 - leg - 0.006), leg_h - 0.006, sz * (d / 2 - rail_t / 2)) if along_x else (sx * (w / 2 - rail_t / 2), leg_h - 0.006, sz * (d / 2 - leg - 0.006))
                ext = (0.016, 0.012, rail_t) if along_x else (rail_t, 0.012, 0.016)
                out.append(rbox(ext, pos, frame, 0.5, 12, 8))
    deck_y = rail_top - 0.06
    out.append(box((w - 2 * rail_t, 0.018, d - 2 * rail_t), (0, deck_y - 0.009, 0), shade(frame, 0.92)))  # deck
    m_h = h - deck_y
    out.append(rbox((w - 2 * rail_t - 0.008, m_h, d - 2 * rail_t - 0.008), (0, deck_y + m_h / 2, 0), sheet, 0.12, 40, 20))  # mattress
    return out


# category set each pattern may apply to (a bed titled "... with mattress" must not become a mattress)
SPECIAL: list[tuple[str, tuple[str, ...], Callable[[Ctx], list[trimesh.Trimesh]]]] = [
    (r"STOREDAMM|מתלה קולבים|hook rack", ("decor", "other", "storage"), build_hook_rack),
    (r"מזרן|mattress", ("other",), build_mattress),
    (r"כיריים|גז.*(כיריים|hob)|\bhob\b|cooktop|PPH\w+", ("appliance", "other"), build_hob),
    (r"HBA\d|תנור בנוי|built-?in oven", ("appliance", "other"), build_built_in_oven),
    (r"BinaBin|פח אשפה|פח מגע|trash can|waste bin", ("appliance", "other", "decor"), build_trash_can),
    (r"מחמם קוורץ|מחמם חיצוני|patio heater|EL-?2500", ("appliance", "lighting", "other"), build_patio_heater),
    (r"גייטלג|gate-?leg|drop[- ]?leaf|שולחן.*נפתח", ("dining_table",), build_gateleg_table),
    (r"כיסא מתקפל|folding chair", ("chair",), build_folding_chair),
    (r"tami ?4|טמי ?4|water bar|בר מים", ("appliance", "other"), build_water_bar),
    (r"שישם|sheesham|rustic coffee", ("coffee_table",), build_rustic_coffee_table),
    (r"טלוויזיה.*(אינץ|inch)|\d{2}[\"']? ?inch|smart ?tv|QLED|OLED|\bLED TV", ("appliance", "other"), build_tv),
    (r"ספה פינתית נפתחת|L[- ]?shaped sleeper|sleeper sectional", ("sofa",), build_l_sectional),
    (r"שטיח פרסי|persian rug|oriental rug", ("decor", "other"), build_persian_rug),
    (r"playstation ?5|\bPS5\b|פלייסטיישן", ("appliance", "other"), _fitted(build_ps5)),
    (r"soundbar|סאונדבר|מקרן קול", ("appliance", "other"), _fitted(build_soundbar)),
    (r"פמפס|pampas", ("decor", "other"), _fitted(build_pampas_pot)),
    (r"סטטיס|statice", ("decor", "other"), _fitted(build_statice_basket)),
    (r"בקבוק בירה|baby'?s breath|גיפסנית|ג'יפסנית", ("decor", "other"), _fitted(build_baby_breath_bottle)),
    (r"דליה|דליות|dahlia", ("decor", "other"), _fitted(build_dahlia_vase)),
    (r"מקרמה|macram", ("decor", "other"), _fitted(build_macrame_planter, wall_back=True)),
    (r"פומי|pom[iì]\b", ("decor", "other"), _fitted(build_pomi_bouquet)),
    (r"נעליים|shoe (cabinet|rack|storage)", ("storage", "other"), _fitted(build_shoe_cabinet)),
    (r"מראה.*(שמש|ראטן|במבוק|בוהו)|(sunburst|rattan).*mirror|mirror.*(sunburst|rattan)", ("decor", "other"), _fitted(build_sunburst_mirror, wall_back=True)),
    (r"דקל|parlor palm|chamaedorea", ("decor", "other"), _fitted(build_parlor_palm)),
]


# built for one owned item: store fridges are modelled from their own title by procedural_rules.build_fridge
OWNED_ONLY: list[tuple[str, tuple[str, ...], Callable[[Ctx], list[trimesh.Trimesh]]]] = [
    (r"מקפיא עליון|top.?freezer", ("appliance", "other"), build_top_freezer_fridge),
    (r"מראת עמידה|floor mirror|standing mirror", ("decor", "other"), _fitted(build_arched_floor_mirror)),
    (r"גיטרה|guitar", ("other", "decor"), _fitted(build_guitar_gig_bag)),
    (r"סל כביסה|laundry (hamper|basket)", ("other", "decor", "storage"), _fitted(build_laundry_hamper)),
    (r"מדף קיר.*אורן|pine wall shelf", ("decor", "other", "storage"), _fitted(build_pine_wall_shelf, wall_back=True)),
    (r"מדף קשת|rainbow shelf", ("decor", "other", "storage"), _fitted(build_rattan_rainbow_shelf, wall_back=True)),
    (r"שידת לילה|nightstand|bedside table", ("storage", "other", "decor"), build_oak_white_nightstand),
    (r"מיטת במה|platform bed", ("bed",), build_low_platform_bed),
]


def special_builder(title: str, category: str, owned: bool = False) -> Callable[[Ctx], list[trimesh.Trimesh]] | None:
    if owned:
        for pattern, cats, builder in OWNED_ONLY:
            if category in cats and re.search(pattern, title or "", re.IGNORECASE):
                return builder
    for pattern, cats, builder in SPECIAL:
        if category in cats and re.search(pattern, title or "", re.IGNORECASE):
            return builder
    return None
