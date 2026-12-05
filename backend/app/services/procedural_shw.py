"""Dedicated models for the Shomrat HaZorea (shw.co.il) catalog.

The store's product titles are long, precise descriptions ("ספה תלת מושבית ... כריות גב נשלפות, ריפוד בד בגוון
בז', רגלי מתכת בגוון שחור"), so the shape is read from the title instead of being guessed: seat count, corner /
chaise side, recliners, sofa beds, leg material and colour, headboard style, storage boxes and drawers,
door / drawer counts, sliding and mirror doors, table shape and base, and dining sets with their chairs.
Every part is coloured by its role (fabric, wood, metal) from the colour words around it.

Same conventions as :mod:`procedural`: metres, X = width, Y = up, Z = depth, bottom-centre origin on the
floor, FRONT = +Z, back (wall side) = -Z.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Callable, Optional

import numpy as np
import trimesh

from .procedural import (
    _COLOR_WORDS,
    _DARK_WORDS,
    _LIGHT_WORDS,
    BRASS,
    GLASS,
    METAL,
    WHITE,
    Color,
    Ctx,
    box,
    cylinder,
    frustum,
    mix,
    rbox,
    shade,
    spin,
    tilt,
)
from .model_spec import hex_color, layout, merge, text_spec

STORE_NAME = "שמרת הזורע"

OAK: Color = (201, 166, 124)
WALNUT: Color = (128, 88, 60)
BLACK_METAL: Color = (38, 38, 41)
MIRROR: Color = (196, 212, 222)
LINEN: Color = (238, 236, 230)
MATTRESS: Color = (240, 239, 235)

_WOOD_WORDS = {"אלון": OAK, "אגוז": WALNUT, "טבעי": (205, 175, 135), "וונגה": (72, 52, 40), "שיטה": (176, 128, 84),
               "מייפל": (222, 196, 156), "בוצ'ר": (190, 150, 108), "טיק": (160, 112, 70)}
_EXTRA_COLORS = {"טרוורטין": (218, 204, 180), "חול": (214, 196, 160), "קאמל": (193, 154, 107), "פחם": (58, 58, 62),
                 "גרפיט": (72, 74, 80), "אנתרציט": (70, 74, 80), "מוקה": (120, 92, 74), "טאופ": (150, 134, 120),
                 "קוניאק": (150, 90, 50), "פטרול": (40, 92, 104), "נייבי": (40, 60, 105), "שמפניה": (226, 210, 178),
                 "בקבוק": (40, 84, 62), "תכלת": (130, 185, 220), "חרדל": (204, 152, 52), "פליז": BRASS, "זהב": (200, 170, 92)}
_PREFIXES = "בהולכמש"


# ----------------------------------------------------------------------------- reading the title

@dataclass
class Look:
    fabric: Color  # upholstery / main body colour
    wood: Color  # frame, legs, veneer
    metal: Color  # metal legs / frames
    body: Color  # cabinet body when it is not wood
    has_wood: bool
    has_metal: bool
    upholstered: bool


def _color_of(word: str) -> Optional[Color]:
    w = word.strip("'׳\"")
    for cand in (w, w[1:] if len(w) > 3 and w[0] in _PREFIXES else None):
        if not cand:
            continue
        if cand in _WOOD_WORDS:
            return _WOOD_WORDS[cand]
        if cand in _EXTRA_COLORS:
            return _EXTRA_COLORS[cand]
        if cand in _COLOR_WORDS:
            return _COLOR_WORDS[cand]
        if cand in ("בז", "בז'", "בז׳"):
            return (205, 186, 156)
    return None


def _is_wood_word(word: str) -> bool:
    w = word.strip("'׳\"")
    return w in _WOOD_WORDS or (len(w) > 3 and w[0] in _PREFIXES and w[1:] in _WOOD_WORDS)


def read_look(title: str, fallback: Color) -> Look:
    """Colours per role from the words around each colour word ("רגלי מתכת בגוון שחור", "ריפוד בד בגוון בז')."""
    tokens = re.findall(r"[א-ת]+['׳]?|[A-Za-z]+", title)
    fabric = wood = metal = body = None
    wood_generic = False
    for i, tok in enumerate(tokens):
        c = _color_of(tok)
        if c is None:
            continue
        nxt = tokens[i + 1] if i + 1 < len(tokens) else ""
        if nxt in _DARK_WORDS:
            c = shade(c, 0.62)
        elif nxt in _LIGHT_WORDS:
            c = mix(c, (255, 255, 255), 0.42)
        ctx = " ".join(tokens[max(0, i - 4) : i])
        prev = tokens[i - 1] if i else ""
        if prev in ("עץ", "מעץ", "פורניר", "בפורניר") and _is_wood_word(tok):  # "בשילוב מתכת דגם סמארט עץ טבעי"
            if wood is None or wood_generic:
                wood, wood_generic = c, tok.lstrip(_PREFIXES) == "טבעי"
            continue
        if re.search(r"מתכת|ברזל|אלומיניום", ctx) and not re.search(r"ריפוד|בד|עור", ctx.split("מתכת")[-1]):
            metal = metal or c
        elif _is_wood_word(tok) or re.search(r"עץ|פורניר|מסגרת|רגלי|רגל|משטח|פלטה", ctx):
            # "עץ טבעי בגוון אגוז": the species names the tone, "natural" alone does not
            if wood is None or (wood_generic and _is_wood_word(tok) and tok.lstrip(_PREFIXES) != "טבעי"):
                wood = c
                wood_generic = tok.lstrip(_PREFIXES) == "טבעי" or not _is_wood_word(tok)
        elif re.search(r"ריפוד|בד|עור|דמוי|כריות|קטיפה", ctx):
            fabric = fabric or c
        else:
            body = body or c
    upholstered = bool(re.search(r"ריפוד|מרופד|בד |בד,|דמוי עור|עור|קטיפה|בוקלה", title))
    has_metal = bool(re.search(r"מתכת|ברזל", title))
    has_wood = bool(re.search(r"עץ|פורניר|אלון|אגוז|שיטה|וונגה|בוצ'ר", title)) or wood is not None
    if wood is None:
        wood = WALNUT if "אגוז" in title else OAK
    if metal is None:
        metal = BRASS if re.search(r"מתכת\s+(?:בגוון\s+)?(?:זהב|פליז)", title) else BLACK_METAL
    main = fabric or body or fallback
    return Look(fabric=fabric or main, wood=wood, metal=metal, body=body or fabric or main,
                has_wood=has_wood, has_metal=has_metal, upholstered=upholstered)


_NUMS = {"חד": 1, "יחיד": 1, "דו": 2, "שני": 2, "שתי": 2, "שניים": 2, "תלת": 3, "שלוש": 3, "שלושה": 3,
         "ארבע": 4, "ארבעה": 4, "חמש": 5, "חמישה": 5, "שש": 6, "שישה": 6, "ששה": 6, "שמונה": 8}


def count_of(title: str, noun: str) -> Optional[int]:
    """'3 מגירות' / 'שלוש מגירות' / 'שתי דלתות' -> int."""
    m = re.search(rf"(\d+)\s*{noun}", title)
    if m:
        return int(m.group(1))
    m = re.search(rf"({'|'.join(_NUMS)})\s+{noun}", title)
    return _NUMS[m.group(1)] if m else None


def seats_of(title: str) -> Optional[int]:
    """Seat count of the piece the row is about (a ' | ספה תלת מושבית' variant suffix wins)."""
    tail = title.split("|")[1:] or [title]
    for part in tail + [title]:
        m = re.search(r"(חד|דו|תלת|ארבע|ארבעה)[\s-]*מושב", part)
        if m:
            return {"חד": 1, "דו": 2, "תלת": 3, "ארבע": 4, "ארבעה": 4}[m.group(1)]
        m = re.search(r"(\d)\s*מושבים", part)
        if m:
            return int(m.group(1))
    return None


def leg_kind(title: str) -> str:
    if re.search(r"רגל(?:י|יים)?\s+(?:ה\S+\s+)?(?:מ)?מתכת|רגלי\s+ברזל|רגל\s+מתכת|מסגרת\s+(?:ו?רגלי\s+)?מתכת", title):
        return "metal"
    if re.search(r"רגל(?:י|יים)?\s+(?:ה\S+\s+)?(?:מ)?עץ|רגל\s+עץ|רגל\s+אלון|רגלי\s+אלון", title):
        return "wood"
    return ""


def _shade_line(c: Color) -> Color:
    return shade(c, 0.72)


# ----------------------------------------------------------------------------- shared parts

def taper_leg(x: float, z: float, h: float, color: Color, r: float = 0.022, splay: float = 0.0) -> trimesh.Trimesh:
    m = frustum(r * 0.6, r, h, (x, h / 2, z), color, 16)
    if splay:
        tilt(m, deg_x=splay * np.sign(z), deg_z=-splay * np.sign(x), about=(x, h, z))
    return m


def metal_leg(x: float, z: float, h: float, color: Color, r: float = 0.011) -> trimesh.Trimesh:
    return cylinder(r, h, (x, h / 2, z), color, 12)


def legs4(w: float, d: float, h: float, kind: str, look: Look, inset: float = 0.06, splay: float = 0.0) -> list[trimesh.Trimesh]:
    out = []
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - inset), sz * (d / 2 - inset)
            if kind == "metal":
                out.append(metal_leg(x, z, h, look.metal))
            elif kind == "block":
                out.append(box((0.05, h, 0.05), (x, h / 2, z), look.wood))
            else:
                out.append(taper_leg(x, z, h, look.wood, 0.022, splay))
    return out


def drawer_front(x: float, y: float, z: float, w: float, h: float, color: Color, pull: Color, style: str = "bar") -> list[trimesh.Trimesh]:
    """A drawer / door front on the plane z (front face), with a pull. style: bar | knob | groove | none."""
    out = [box((w - 0.006, h - 0.006, 0.018), (x, y, z + 0.009), color)]
    if style == "bar":
        out.append(box((min(0.16, w * 0.45), 0.012, 0.014), (x, y + h * 0.28, z + 0.025), pull))
    elif style == "knob":
        out.append(rbox((0.028, 0.028, 0.02), (x, y + h * 0.2, z + 0.028), pull, 0.9, 12, 8))
    elif style == "groove":
        out.append(box((w - 0.03, 0.01, 0.004), (x, y + h / 2 - 0.012, z + 0.019), shade(color, 0.55)))
    return out


def pull_color(title: str, look: Look) -> Color:
    if re.search(r"ידיות?\s+(?:מ)?זהב|ידיות?\s+פליז|זהב", title):
        return BRASS
    if re.search(r"ידיות?\s+(?:מ)?עץ", title):
        return shade(look.wood, 0.8)
    return look.metal if look.has_metal else (70, 72, 76)


def pillow(cx: float, cy: float, cz: float, w: float, h: float, color: Color, tilt_x: float = -12, tilt_z: float = 0) -> trimesh.Trimesh:
    return tilt(rbox((w, h, 0.13), (cx, cy, cz), color, 0.5, 20, 12), deg_x=tilt_x, deg_z=tilt_z)


# ----------------------------------------------------------------------------- sofas & armchairs

def _sofa_section(x0: float, x1: float, z0: float, z1: float, seat_y: float, base_y: float, n: int, c: Ctx, look: Look,
                  loose_back: bool, back_h: float, back_t: float, recliner: bool, bench: bool) -> list[trimesh.Trimesh]:
    """One straight run of seats between x0..x1, from the back (z0) to the front (z1)."""
    out = []
    w, d = x1 - x0, z1 - z0
    out.append(rbox((w, seat_y - base_y - 0.12, d), ((x0 + x1) / 2, base_y + (seat_y - base_y - 0.12) / 2, (z0 + z1) / 2), shade(look.fabric, 0.86), 0.08))
    cushion_y = seat_y - 0.06
    seat_d = d - back_t
    k = 1 if bench else n
    cw = w / k
    for i in range(k):
        cx = x0 + cw * (i + 0.5)
        out.append(rbox((cw - 0.012, 0.13, seat_d), (cx, cushion_y, z1 - seat_d / 2), shade(look.fabric, 1.04), 0.22))
        if recliner and not bench:  # footrest seam: a thin dark line across the base front
            out.append(box((cw - 0.05, 0.01, 0.005), (cx, base_y + 0.06, z1 + 0.002), shade(look.fabric, 0.6)))
    # back
    if loose_back:
        for i in range(n):
            cx = x0 + (w / n) * (i + 0.5)
            m = rbox((w / n - 0.02, back_h, back_t + 0.06), (cx, seat_y + back_h / 2 - 0.03, z0 + back_t / 2 + 0.04), look.fabric, 0.3)
            out.append(tilt(m, deg_x=-9, about=(cx, seat_y, z0 + 0.15)))
    else:
        m = rbox((w, back_h, back_t), ((x0 + x1) / 2, seat_y + back_h / 2 - 0.04, z0 + back_t / 2), look.fabric, 0.18)
        out.append(tilt(m, deg_x=-5, about=((x0 + x1) / 2, seat_y, z0)))
        for i in range(1, n):  # stitched seams between the fixed back seats
            x = x0 + (w / n) * i
            out.append(box((0.008, back_h * 0.8, 0.01), (x, seat_y + back_h * 0.45, z0 + back_t + 0.004), _shade_line(look.fabric)))
    return out


def build_sofa(c: Ctx, armchair: bool = False) -> list[trimesh.Trimesh]:
    t = c.title
    look = read_look(t, c.pal.main)
    w, d, h = c.w, c.d, c.h
    recliner = bool(re.search(r"ריקליינר|רקליינר|ריקלינר|מכאני|חשמלי|כורסת\s+טלוויזיה|כורסת\s+קימה|קימה", t))
    sofa_bed = bool(re.search(r"נפתח(?:ת)?\s+ל?מיטה|ספה\s+מיטה|הופכת\s+למיטה", t))
    corner = not armchair and bool(re.search(r"פינתי|פינתית|שזלונג|פרסה|בצורת\s+[LUר]", t)) and d >= 1.2
    u_shape = corner and bool(re.search(r"פרסה|בצורת\s+U", t))
    wood_frame = bool(re.search(r"מסגרת\s+(?:\S+\s+){0,2}עץ|מעץ\s+מלא", t)) and not sofa_bed and not recliner
    wing = armchair and bool(re.search(r"כנפיים|כנף|משענת\s+גב\s+גבוהה|גב\s+גבוה", t))
    loose_back = bool(re.search(r"כריות\s+(?:ה)?גב\s+(?:ה)?נשלפות|כריות\s+גב\s+נשלפות|נשלפות|כריות\s+גב\s+רכות", t)) or (
        not re.search(r"קבוע|קבועות", t) and not sofa_bed and not recliner and c.rng.random() < 0.5)
    legs = leg_kind(t) or ("plinth" if (recliner or sofa_bed) else "wood")
    n = 1 if armchair else (seats_of(t) or max(2, min(4, int(round(w / (0.95 if corner else 0.72))))))

    leg_h = 0.0 if legs == "plinth" else (0.16 if legs == "metal" and not corner else 0.11)
    seat_y = min(0.47, max(0.40, h * 0.5)) if not recliner else min(0.5, h * 0.48)
    back_t = 0.22 if loose_back else 0.17
    arm_w = 0.0
    arm_kind = "none"
    if not (re.search(r"ללא\s+(?:ידיות|משענות)", t)):
        arm_kind = "wood" if wood_frame else ("round" if re.search(r"ידיות\s+מעוגלות|מעוגל", t) else ("thick" if recliner else "track"))
        arm_w = {"wood": 0.07, "round": 0.2, "thick": 0.24, "track": 0.16}[arm_kind]
        arm_w = min(arm_w, w * (0.2 if armchair else 0.12))
    back_h = max(0.28, h - seat_y + 0.02)
    out: list[trimesh.Trimesh] = []
    base_y = leg_h

    main_d = d if not corner else min(d * 0.62, 1.02)
    chaise_w = 0.0
    side = 1 if re.search(r"ימין|ימני", t) and not re.search(r"שמאל", t) else (-1 if re.search(r"שמאל", t) else (1 if c.rng.random() < 0.5 else -1))
    if corner:
        chaise_w = max(0.8, min(1.05, w * 0.33))

    # main seat run (between the arms, minus the chaise)
    x0 = -w / 2 + (arm_w if (not corner or side == 1 or u_shape) else 0)
    x1 = w / 2 - (arm_w if (not corner or side == -1 or u_shape) else 0)
    if corner:
        if side == 1:
            x1 = w / 2 - chaise_w
        else:
            x0 = -w / 2 + chaise_w
        if u_shape:
            x0, x1 = -w / 2 + chaise_w, w / 2 - chaise_w
    z0 = -d / 2
    out += _sofa_section(x0, x1, z0, z0 + main_d, seat_y, base_y, max(1, n - (1 if corner else 0)) if corner else n, c, look,
                         loose_back, back_h, back_t, recliner, sofa_bed)
    # chaise(s): full depth, back along the wall
    if corner:
        for s in ((-1, 1) if u_shape else (side,)):
            cx0, cx1 = (w / 2 - chaise_w, w / 2) if s == 1 else (-w / 2, -w / 2 + chaise_w)
            cxm = (cx0 + cx1) / 2
            out.append(rbox((chaise_w, seat_y - base_y - 0.12, d), (cxm, base_y + (seat_y - base_y - 0.12) / 2, 0), shade(look.fabric, 0.86), 0.08))
            out.append(rbox((chaise_w - 0.02, 0.13, d - back_t), (cxm, seat_y - 0.06, back_t / 2), shade(look.fabric, 1.04), 0.22))
            bm = rbox((chaise_w - 0.02, back_h, back_t), (cxm, seat_y + back_h / 2 - 0.04, z0 + back_t / 2), look.fabric, 0.25)
            out.append(tilt(bm, deg_x=-6, about=(cxm, seat_y, z0)))
            # low side bolster at the outer end of the chaise
            out.append(rbox((0.14, 0.22, d * 0.55), (cx1 - 0.07 if s == 1 else cx0 + 0.07, seat_y + 0.02, d / 2 - d * 0.3), look.fabric, 0.35))
    # arms
    arm_sides = [-1, 1] if not corner else ([] if u_shape else [-side])
    arm_top = seat_y + (0.12 if arm_kind != "wood" else 0.16)
    for s in arm_sides:
        ax = s * (w / 2 - arm_w / 2)
        az = z0 + main_d / 2
        if arm_kind == "wood":  # open wooden frame: front + back posts, a flat arm board and a stretcher
            for pz in (z0 + 0.05, z0 + main_d - 0.05):
                out.append(box((0.045, arm_top, 0.045), (ax, arm_top / 2, pz), look.wood))
            out.append(box((arm_w, 0.03, main_d), (ax, arm_top - 0.015, az), look.wood))
            out.append(box((0.035, 0.035, main_d - 0.1), (ax, base_y + 0.06 if base_y else 0.1, az), look.wood))
        elif arm_kind != "none":
            e = 0.4 if arm_kind == "round" else 0.14
            out.append(rbox((arm_w, arm_top - base_y, main_d), (ax, base_y + (arm_top - base_y) / 2, az), shade(look.fabric, 0.94), e))
    if wing:
        for s in (-1, 1):
            m = rbox((0.12, h - arm_top, 0.28), (s * (w / 2 - 0.08), arm_top + (h - arm_top) / 2, z0 + 0.2), look.fabric, 0.3)
            out.append(m)
    # back frame behind the cushions
    out.append(rbox((x1 - x0 + (arm_w * 2 if not corner else arm_w), h - base_y - 0.08, 0.07), ((x0 + x1) / 2, base_y + (h - base_y - 0.08) / 2, z0 + 0.035), shade(look.fabric, 0.82), 0.1))
    # legs / plinth
    if legs == "plinth":
        out.append(box((w - 0.06, 0.03, main_d - 0.06), (0, 0.015, z0 + main_d / 2), (40, 40, 42)))
    elif arm_kind != "wood":
        foot_pts = [(-w / 2 + 0.08, z0 + 0.08), (w / 2 - 0.08, z0 + 0.08), (-w / 2 + 0.08, z0 + main_d - 0.08), (w / 2 - 0.08, z0 + main_d - 0.08)]
        if corner:
            ex = side * (w / 2 - 0.08)
            foot_pts.append((ex, d / 2 - 0.08))
        if n >= 3 and not corner:
            foot_pts += [(0, z0 + 0.08), (0, z0 + main_d - 0.08)]
        for x, z in foot_pts:
            out.append(metal_leg(x, z, leg_h, look.metal, 0.012) if legs == "metal" else taper_leg(x, z, leg_h, look.wood, 0.024))
    # decorative pillows
    if not armchair and re.search(r"כריות\s+נוי|כריות\s+קישוט|כולל\s+\d?\s*כריות", t):
        pc = mix(look.fabric, (255, 255, 255), 0.3) if not re.search(r"כריות\s+(?:בגוון\s+)?ורוד", t) else (224, 162, 178)
        for s in (-1, 1):
            px = (x0 + 0.3) if s < 0 else (x1 - 0.3)
            out.append(pillow(px, seat_y + 0.2, z0 + back_t + 0.12, 0.42, 0.4, pc, -12, s * 8))
    return out


def build_armchair(c: Ctx) -> list[trimesh.Trimesh]:
    t = c.title
    look = read_look(t, c.pal.main)
    if re.search(r"מסגרת\s+(?:\S+\s+){0,2}עץ|מעץ\s+מלא|מסגרת\s+ורגלי", t) and not re.search(r"ריקליינר|קימה", t):
        return _wood_frame_armchair(c, look)
    if re.search(r"כורסא\s+(?:קומפקטית\s+)?עגולה|עגולה", t):
        return _tub_chair(c, look)
    return build_sofa(c, armchair=True)


def _wood_frame_armchair(c: Ctx, look: Look) -> list[trimesh.Trimesh]:
    """Scandinavian lounge chair: open solid-wood frame, slanted back, loose seat and back cushions."""
    w, d, h = c.w, c.d, c.h
    out = []
    seat_y = min(0.43, h * 0.5)
    arm_y = seat_y + 0.2
    post = 0.042
    for sx in (-1, 1):
        x = sx * (w / 2 - post / 2)
        out.append(box((post, arm_y, post), (x, arm_y / 2, d / 2 - 0.08), look.wood))  # front post
        bp = box((post, h * 0.95, post), (x, h * 0.475, -d / 2 + 0.1), look.wood)  # back post, leaning back
        out.append(tilt(bp, deg_x=-10, about=(x, 0, -d / 2 + 0.1)))
        out.append(box((0.07, 0.028, d - 0.06), (x, arm_y, 0.0), look.wood))  # arm board
        out.append(box((post * 0.8, post * 0.8, d - 0.2), (x, seat_y - 0.1, 0), look.wood))  # side rail
    out.append(box((w - 0.1, 0.04, 0.04), (0, seat_y - 0.08, d / 2 - 0.08), look.wood))
    out.append(box((w - 0.1, 0.04, 0.04), (0, seat_y - 0.08, -d / 2 + 0.14), look.wood))
    out.append(rbox((w - 0.1, 0.12, d - 0.22), (0, seat_y, 0.04), look.fabric, 0.22))
    back = rbox((w - 0.12, h - seat_y - 0.08, 0.12), (0, seat_y + (h - seat_y) / 2, -d / 2 + 0.17), look.fabric, 0.25)
    out.append(tilt(back, deg_x=-12, about=(0, seat_y, -d / 2 + 0.17)))
    return out


def _tub_chair(c: Ctx, look: Look) -> list[trimesh.Trimesh]:
    w, d, h = c.w, c.d, c.h
    legs = leg_kind(c.title) or "metal"
    leg_h = 0.12
    out = [rbox((w, h - leg_h, d), (0, leg_h + (h - leg_h) / 2, 0), shade(look.fabric, 0.92), 0.55, 36, 18)]
    out.append(rbox((w * 0.72, 0.12, d * 0.66), (0, leg_h + (h - leg_h) * 0.5, d * 0.1), shade(look.fabric, 1.06), 0.45))
    out += legs4(w * 0.8, d * 0.8, leg_h, legs, look, 0.05)
    return out


# ----------------------------------------------------------------------------- beds

def build_bed(c: Ctx) -> list[trimesh.Trimesh]:
    t = c.title
    look = read_look(t, c.pal.main)
    if re.search(r"^\S*\s*(?:מזרן|מזרון)|^סט\s+מזרני", t):
        return _mattress(c, look)
    if re.search(r"קומותיים|קומתיים|מיטת\s+קומות", t):
        return _bunk_bed(c, look)
    if re.search(r"ספת\s+נוער|ספות\s+נוער|מיטת\s+נוער\s+מרופדת", t):
        return _daybed(c, look)
    if re.search(r"מיטת\s+תינוק|עריסה|לול", t):
        return _crib(c, look)
    w, d, h = c.w, c.d, c.h
    out: list[trimesh.Trimesh] = []
    storage = bool(re.search(r"ארגז\s+מצעים|ארגז\s+אחסון|ארגז", t))
    drawers = bool(re.search(r"מגירות?\s+(?:ה)?אחסון|מגירות", t)) and not storage
    head_up = bool(re.search(r"ראש\s+(?:ה)?מיטה\s+(?:\S+\s+)?(?:מרופד|בבד|בד)|ריפוד|מרופד|דמוי\s+עור|קטיפה|בוקלה", t))
    wood = look.wood
    frame_col = look.fabric if head_up and not re.search(r"מסגרת\s+(?:\S+\s+){0,2}(?:עץ|אלון)|מעץ\s+מלא", t) else wood
    head_col = look.fabric if head_up else wood
    legs = "plinth" if storage else (leg_kind(t) or "wood")
    leg_h = 0.0 if storage else (0.2 if re.search(r"רגל(?:י|יים)?\s+(?:עץ\s+)?גבוה", t) else 0.14)
    rail_top = 0.36 if storage else min(0.36, max(0.28, leg_h + 0.16))
    hb_t = 0.09 if head_up else 0.05
    # side and foot rails / storage box
    if storage:
        out.append(box((w, rail_top - 0.03, d - hb_t), (0, 0.03 + (rail_top - 0.03) / 2, hb_t / 2), frame_col))
        out.append(box((w - 0.06, 0.03, d - hb_t - 0.06), (0, 0.015, hb_t / 2), (40, 38, 36)))  # recessed kick
    else:
        rh = rail_top - leg_h
        for sx in (-1, 1):
            out.append(box((0.05, rh, d - hb_t), (sx * (w / 2 - 0.025), leg_h + rh / 2, hb_t / 2), frame_col))
        out.append(box((w, rh, 0.05), (0, leg_h + rh / 2, d / 2 - 0.025), frame_col))
        out.append(box((w - 0.1, 0.02, d - hb_t - 0.06), (0, leg_h + 0.06, hb_t / 2), shade(wood, 0.8)))  # slats
        pts = [(-w / 2 + 0.05, d / 2 - 0.05), (w / 2 - 0.05, d / 2 - 0.05), (-w / 2 + 0.05, -d / 2 + hb_t + 0.03), (w / 2 - 0.05, -d / 2 + hb_t + 0.03)]
        for x, z in pts:
            out.append(metal_leg(x, z, leg_h, look.metal, 0.014) if legs == "metal" else taper_leg(x, z, leg_h, wood, 0.028))
        if drawers:
            for sx in (-1, 1):
                out.append(box((0.02, rh - 0.05, d * 0.32), (sx * (w / 2 + 0.002), leg_h + rh / 2, d * 0.12), shade(frame_col, 1.05)))
                out.append(box((0.012, 0.012, 0.12), (sx * (w / 2 + 0.014), leg_h + rh * 0.62, d * 0.12), pull_color(t, look)))
    # headboard
    hb_bottom = 0.0 if (storage or re.search(r"ראש\s+מיטה\s+(?:עד\s+)?(?:ה)?רצפה", t)) else leg_h
    hb_h = h - hb_bottom
    hb_z = -d / 2 + hb_t / 2
    if head_up:
        out.append(rbox((w, hb_h, hb_t), (0, hb_bottom + hb_h / 2, hb_z), head_col, 0.14))
        if re.search(r"קפיטונאז|כפתורים", t):
            for row in range(3):
                for col in range(max(4, int(w / 0.22))):
                    x = -w / 2 + (col + 0.5 + (0.5 if row % 2 else 0)) * w / max(4, int(w / 0.22)) - (w / max(4, int(w / 0.22)) / 2 if row % 2 else 0)
                    if abs(x) > w / 2 - 0.05:
                        continue
                    out.append(rbox((0.025, 0.025, 0.015), (x, rail_top + 0.18 + row * (hb_h - rail_top - 0.25) / 3, hb_z + hb_t / 2), shade(head_col, 0.7), 0.9, 10, 6))
        elif re.search(r"ערוצים|תפרים|חלוקה\s+אנכית|פסים\s+אנכיים|קווים\s+אנכיים", t) or c.rng.random() < 0.5:
            k = max(4, int(w / 0.2))
            for i in range(1, k):
                out.append(box((0.008, hb_h - (rail_top - hb_bottom) - 0.08, 0.008), (-w / 2 + w * i / k, rail_top + (hb_h - (rail_top - hb_bottom)) / 2, hb_z + hb_t / 2), _shade_line(head_col)))
        if re.search(r"מסגרת\s+(?:\S+\s+){0,2}(?:עץ|אלון)", t) and legs == "wood":  # wooden frame around the upholstered panel
            for sx in (-1, 1):
                out.append(box((0.05, hb_h, hb_t + 0.02), (sx * (w / 2 - 0.025), hb_bottom + hb_h / 2, hb_z), wood))
            out.append(box((w, 0.05, hb_t + 0.02), (0, h - 0.025, hb_z), wood))
    else:
        out.append(box((w, hb_h, hb_t), (0, hb_bottom + hb_h / 2, hb_z), head_col))
        if re.search(r"חלוקה\s+אנכית|לוחות\s+אנכיים|פסים", t):
            k = max(4, int(w / 0.25))
            for i in range(1, k):
                out.append(box((0.01, hb_h * 0.7, 0.008), (-w / 2 + w * i / k, rail_top + hb_h * 0.35, hb_z + hb_t / 2 + 0.002), shade(head_col, 0.75)))
        if re.search(r"פינות\s+(?:עליונות\s+)?מעוגלות|מעוגל", t):
            # soften the two top corners: replace the square corners with quarter-round caps
            r = min(0.12, hb_h * 0.2)
            out[-1] = box((w, hb_h - r, hb_t), (0, hb_bottom + (hb_h - r) / 2, hb_z), head_col)
            out.append(box((w - 2 * r, r, hb_t), (0, h - r / 2, hb_z), head_col))
            for sx in (-1, 1):
                cap = cylinder(r, hb_t, (0, 0, 0), head_col, 24)
                cap.apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2, [1, 0, 0]))
                cap.apply_translation([sx * (w / 2 - r), h - r, hb_z])
                out.append(cap)
    # mattress + bedding
    m_h = 0.22
    m_y = rail_top - 0.06
    out.append(rbox((w - 0.08, m_h, d - hb_t - 0.08), (0, m_y + m_h / 2, hb_t / 2), MATTRESS, 0.18))
    duvet = mix(look.fabric if head_up else (220, 214, 204), WHITE, 0.55)
    out.append(rbox((w - 0.02, 0.07, (d - hb_t) * 0.64), (0, m_y + m_h + 0.015, d / 2 - (d - hb_t) * 0.32 - 0.02), duvet, 0.25))
    per = 2 if w >= 1.3 else 1
    for i in range(per):
        px = (i + 0.5) / per * (w - 0.2) - (w - 0.2) / 2
        out.append(pillow(px, m_y + m_h + 0.09, -d / 2 + hb_t + 0.24, min(0.62, (w - 0.24) / per), 0.13, WHITE, -14))
    return out


def _mattress(c: Ctx, look: Look) -> list[trimesh.Trimesh]:
    w, d, h = c.w, c.d, c.h
    out = [rbox((w, h, d), (0, h / 2, 0), MATTRESS, 0.16)]
    out.append(rbox((w - 0.04, h * 0.22, d - 0.04), (0, h * 0.92, 0), (248, 247, 244), 0.4))  # pillow top
    for i in range(1, int(d / 0.25)):
        out.append(box((w - 0.1, 0.004, 0.006), (0, h + 0.001, -d / 2 + i * 0.25), (214, 212, 206)))
    out.append(box((w + 0.004, 0.012, d + 0.004), (0, h * 0.35, 0), (150, 150, 156)))  # side band
    return out


def _bunk_bed(c: Ctx, look: Look) -> list[trimesh.Trimesh]:
    w, d, h = c.w, c.d, c.h
    col = look.body if not look.has_wood else look.wood
    out = []
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(box((0.06, h, 0.06), (sx * (w / 2 - 0.03), h / 2, sz * (d / 2 - 0.03)), col))
    for y in (0.3, h * 0.58):
        out.append(box((w, 0.12, 0.04), (0, y, d / 2 - 0.02), col))
        out.append(box((w, 0.12, 0.04), (0, y, -d / 2 + 0.02), col))
        for sx in (-1, 1):
            out.append(box((0.04, 0.12, d), (sx * (w / 2 - 0.02), y, 0), col))
        out.append(rbox((w - 0.1, 0.16, d - 0.1), (0, y + 0.1, 0), MATTRESS, 0.2))
    out.append(box((w - 0.06, 0.18, 0.03), (0, h - 0.12, d / 2 - 0.02), col))  # top guard rail
    out.append(box((0.03, 0.18, d * 0.6), (w / 2 - 0.02, h - 0.12, -d * 0.15), col))
    for i in range(5):  # ladder
        out.append(box((0.035, 0.03, 0.4), (w / 2 + 0.0, 0.3 + i * (h - 0.4) / 5, d / 2 - 0.3), shade(col, 0.9)))
    return out


def _daybed(c: Ctx, look: Look) -> list[trimesh.Trimesh]:
    """Youth sofa bed: upholstered back along the wall and two side arms, mattress seat, back cushions."""
    w, d, h = c.w, c.d, c.h
    out = []
    base_h = 0.36
    out.append(box((w, base_h - 0.05, d), (0, 0.05 + (base_h - 0.05) / 2, 0), shade(look.fabric, 0.9)))
    out.append(box((w - 0.04, 0.05, d - 0.04), (0, 0.025, 0), (40, 38, 36)))
    out.append(rbox((w, h, 0.14), (0, h / 2, -d / 2 + 0.07), look.fabric, 0.14))
    for sx in (-1, 1):
        out.append(rbox((0.12, h * 0.75, d), (sx * (w / 2 - 0.06), h * 0.375, 0), look.fabric, 0.16))
    out.append(rbox((w - 0.26, 0.18, d - 0.16), (0, base_h + 0.09, 0.07), MATTRESS, 0.2))
    for i in range(3):
        x = -w / 2 + 0.12 + (w - 0.24) * (i + 0.5) / 3
        out.append(pillow(x, base_h + 0.32, -d / 2 + 0.24, (w - 0.3) / 3, 0.36, shade(look.fabric, 1.08), -10))
    return out


def _crib(c: Ctx, look: Look) -> list[trimesh.Trimesh]:
    w, d, h = c.w, c.d, c.h
    col = WHITE if not look.has_wood else look.wood
    out = []
    for sx in (-1, 1):
        out.append(box((0.04, h, d), (sx * (w / 2 - 0.02), h / 2, 0), col))
    for sz in (-1, 1):
        for y in (0.25, h - 0.03):
            out.append(box((w, 0.04, 0.035), (0, y, sz * (d / 2 - 0.02)), col))
        k = int(w / 0.07)
        for i in range(1, k):
            out.append(box((0.018, h - 0.3, 0.018), (-w / 2 + i * w / k, 0.25 + (h - 0.3) / 2, sz * (d / 2 - 0.02)), col))
    out.append(rbox((w - 0.08, 0.1, d - 0.06), (0, 0.32, 0), MATTRESS, 0.2))
    return out


# ----------------------------------------------------------------------------- cabinets

def _cabinet_body(w: float, d: float, h: float, y0: float, color: Color, rounded: bool) -> list[trimesh.Trimesh]:
    if rounded:
        return [rbox((w, h, d), (0, y0 + h / 2, 0), color, 0.12, 36, 12)]
    return [box((w, h, d), (0, y0 + h / 2, 0), color)]


def _cabinet_legs(w: float, d: float, leg_h: float, kind: str, look: Look) -> list[trimesh.Trimesh]:
    if leg_h <= 0:
        return []
    if kind == "metal":
        return [metal_leg(sx * (w / 2 - 0.05), sz * (d / 2 - 0.05), leg_h, look.metal, 0.01) for sx in (-1, 1) for sz in (-1, 1)]
    return [taper_leg(sx * (w / 2 - 0.06), sz * (d / 2 - 0.06), leg_h, look.wood, 0.022, 5) for sx in (-1, 1) for sz in (-1, 1)]


def _front_style(t: str) -> str:
    if re.search(r"ידיות\s+אינטגרליות|פתיחה\s+בלחיצה|פתיחת\s+טאצ|בטאצ|ללא\s+ידיות|push", t):
        return "groove"
    if re.search(r"כפתור|ידית\s+עגולה|ידיות\s+עגולות", t):
        return "knob"
    return "bar"


def build_storage(c: Ctx) -> list[trimesh.Trimesh]:
    """Nightstands, dressers (קומודה), consoles and other cabinets."""
    t = c.title
    look = read_look(t, c.pal.main)
    w, d, h = c.w, c.d, c.h
    if re.search(r"ארון", t) and h >= 1.5:
        return build_wardrobe(c)
    if re.search(r"קונסול", t):
        return _console(c, look)
    if not re.search(r"כוננית|מדפים", t):
        return build_case(c, "storage", look, spec_of(c, "storage"), default_case_sections("storage", c.w, c.h))
    body = look.wood if (look.has_wood and not look.body or re.search(r"פורניר|עץ\s+מלא", t)) else look.body
    front = look.body if (look.body and look.body != body) else body
    kind = leg_kind(t) or ("wood" if re.search(r"רגל", t) else "")
    leg_h = 0.0 if not kind else min(0.2, h * 0.25)
    rounded = bool(re.search(r"מעוגל|עגול", t))
    out = _cabinet_body(w, d - 0.02, h - leg_h, leg_h, body, rounded)
    out.append(box((w + 0.01, 0.022, d), (0, h - 0.011, 0), shade(body, 1.05)))
    out += _cabinet_legs(w, d, leg_h, kind, look)
    pull = pull_color(t, look)
    style = _front_style(t)
    zf = (d - 0.02) / 2
    inner_h = h - leg_h - 0.05
    y0 = leg_h + 0.025
    n_dr = count_of(t, "מגירות") or (1 if re.search(r"מגירה|מגירת", t) else None)
    n_doors = count_of(t, "דלתות") or (2 if re.search(r"שתי\s+דלתות|זוג\s+דלתות", t) else (1 if re.search(r"דלת", t) else 0))
    open_shelf = bool(re.search(r"מדף\s+(?:אחסון\s+)?פתוח|נישה", t))
    if n_dr is None:
        n_dr = 2 if w < 0.7 else (6 if w > 1.0 else 4)
    if n_doors and n_dr:  # drawers on the left, doors on the right
        dw = w * (0.4 if n_doors >= 2 else 0.5)
        for i in range(n_dr):
            hh = inner_h / n_dr
            out += drawer_front(-w / 2 + dw / 2 + 0.01, y0 + hh * (i + 0.5), zf, dw - 0.02, hh, front, pull, style)
        rest = w - dw
        for i in range(n_doors):
            ww = rest / n_doors
            x = -w / 2 + dw + ww * (i + 0.5)
            out += drawer_front(x, y0 + inner_h / 2, zf, ww - 0.01, inner_h, shade(front, 1.03), pull, "none" if style == "groove" else "none")
            out.append(box((0.012, 0.14, 0.014), (x + (ww / 2 - 0.04) * (-1 if i % 2 == 0 else 1), y0 + inner_h * 0.6, zf + 0.025), pull))
        return out
    if open_shelf:
        shelf_h = inner_h * 0.4
        out.append(box((w - 0.04, shelf_h, 0.01), (0, y0 + shelf_h / 2, zf - 0.15), shade(body, 0.55)))  # open niche (dark back)
        y0 += shelf_h
        inner_h -= shelf_h
    cols = 2 if (w > 0.95 and n_dr >= 4) else 1
    rows = max(1, int(math.ceil(n_dr / cols)))
    for col in range(cols):
        for r in range(rows):
            hh = inner_h / rows
            x = -w / 2 + (col + 0.5) * w / cols
            out += drawer_front(x, y0 + hh * (r + 0.5), zf, w / cols - 0.012, hh, front, pull, style)
    if re.search(r"אלכסונית|דוגמא\s+אלכסונית|מחורצ", t):
        for i in range(int(w / 0.04)):
            out.append(box((0.006, inner_h * 0.9, 0.004), (-w / 2 + 0.02 + i * 0.04, y0 + inner_h / 2, zf + 0.02), shade(front, 0.82)))
    return out


def _console(c: Ctx, look: Look) -> list[trimesh.Trimesh]:
    w, d, h = c.w, c.d, c.h
    t = c.title
    body = look.wood if look.has_wood else look.body
    box_h = 0.16
    out = [box((w, box_h, d), (0, h - box_h / 2, 0), body)]
    n = count_of(t, "מגירות") or 2
    for i in range(n):
        out += drawer_front(-w / 2 + (i + 0.5) * w / n, h - box_h / 2, d / 2, w / n - 0.01, box_h - 0.02, shade(body, 1.04), pull_color(t, look), _front_style(t))
    kind = leg_kind(t) or "wood"
    out += legs4(w, d, h - box_h, "metal" if kind == "metal" else "taper", look, 0.04, 3)
    if re.search(r"מדף\s+תחתון|מדף", t):
        out.append(box((w - 0.08, 0.02, d - 0.04), (0, 0.18, 0), body))
    return out


def build_wardrobe(c: Ctx) -> list[trimesh.Trimesh]:
    t = c.title.split("|")[0]
    look = read_look(t, c.pal.main)
    w, d, h = c.w, c.d, c.h
    body = look.wood if (re.search(r"בגוון\s+(?:עץ\s+)?(?:אלון|אגוז)|פורניר", t)) else (look.body if look.body else WHITE)
    sliding = bool(re.search(r"הזזה|מרחפות", t))
    n_mirror = count_of(t, "דלתות\\s+מראה") or (1 if re.search(r"דלת\s+מראה|כולל\s+מראה|מראה", t) else 0)
    n_doors = count_of(t, "דלתות") or (2 if sliding and w < 2.0 else (3 if sliding else max(1, int(round(w / 0.5)))))
    if sliding:
        n_doors = max(2, min(4, n_doors))
    ext_drawers = count_of(t, "מגירות(?:\\s+אחסון)?\\s+חיצוניות") or (2 if re.search(r"מגירות\s+(?:אחסון\s+)?חיצוניות", t) else 0)
    plinth = 0.06
    out = [box((w, h - plinth, d - 0.03), (0, plinth + (h - plinth) / 2, -0.015), shade(body, 0.93))]
    out.append(box((w - 0.04, plinth, d - 0.08), (0, plinth / 2, -0.03), shade(body, 0.5)))
    zf = d / 2 - 0.03
    glossy = shade(body, 1.04) if re.search(r"מבריק", t) else body
    if sliding:
        track = h - plinth - 0.04
        dw = w / n_doors
        mirror_idx = set(range(n_doors - n_mirror, n_doors)) if n_mirror else set()
        if n_mirror == 1 and n_doors >= 3:
            mirror_idx = {n_doors // 2}
        for i in range(n_doors):
            x = -w / 2 + dw * (i + 0.5)
            z = zf + (0.012 if i % 2 else 0.035)
            col = MIRROR if i in mirror_idx else glossy
            out.append(box((dw + 0.02, track, 0.02), (x, plinth + track / 2, z), col))
            if i in mirror_idx:
                out.append(box((dw + 0.02, track, 0.006), (x, plinth + track / 2, z - 0.012), shade(body, 0.9)))  # door frame behind glass
            out.append(box((0.016, track * 0.92, 0.008), (x + (dw / 2 - 0.02) * (1 if i % 2 else -1), plinth + track / 2, z + 0.013), shade(body, 0.8)))
        out.append(box((w, 0.04, d), (0, h - 0.02, 0), shade(body, 0.97)))  # top track
    else:
        door_h = h - plinth - 0.02 - (0.24 * (1 if ext_drawers else 0))
        y_door = plinth + (0.24 if ext_drawers else 0)
        dw = w / n_doors
        for i in range(n_doors):
            x = -w / 2 + dw * (i + 0.5)
            col = MIRROR if (n_mirror and (i >= n_doors - n_mirror if n_mirror > 1 else i == n_doors // 2)) else glossy
            out.append(box((dw - 0.006, door_h, 0.02), (x, y_door + door_h / 2, zf + 0.01), col))
            hx = x + (dw / 2 - 0.04) * (1 if i % 2 == 0 else -1)
            out.append(box((0.012, 0.3, 0.016), (hx, y_door + door_h * 0.48, zf + 0.028), pull_color(t, look)))
        if ext_drawers:
            n = max(1, ext_drawers)
            for i in range(n):
                out += drawer_front(-w / 2 + (i + 0.5) * w / n, plinth + 0.12, zf, w / n - 0.008, 0.22, glossy, pull_color(t, look))
    return out


def spec_of(c: Ctx, category: str) -> dict:
    """Text spec (title + store description) overlaid with the vision / curated spec passed in."""
    return merge(text_spec(category, c.title.split("|")[0], c.details), c.spec)


def build_tv_unit(c: Ctx) -> list[trimesh.Trimesh]:
    look = read_look(c.title, c.pal.main)
    return build_case(c, "tv_unit", look, spec_of(c, "tv_unit"), default_case_sections("tv_unit", c.w, c.h))


# ----------------------------------------------------------------------------- case goods from a model spec

def _hex(spec: dict, key: str) -> Optional[Color]:
    return hex_color((spec.get("colors") or {}).get(key))


def plan_prism(w: float, d: float, h: float, y0: float, r: float, color: Color, z0: float = 0.0) -> list[trimesh.Trimesh]:
    """Upright block whose plan corners are rounded with radius r (crisp top and bottom)."""
    yc = y0 + h / 2
    if r <= 0.005:
        return [box((w, h, d), (0, yc, z0), color)]
    r = min(r, w / 2 - 0.001, d / 2 - 0.001)
    out = [box((w - 2 * r, h, d), (0, yc, z0), color), box((w, h, d - 2 * r), (0, yc, z0), color)]
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(cylinder(r, h, (sx * (w / 2 - r), yc, z0 + sz * (d / 2 - r)), color, 28))
    return out


def _patch_front(x: float, y: float, z: float, fw: float, fh: float, color: Color, rng, tile: float = 0.21) -> list[trimesh.Trimesh]:
    """A veneer front made of panels whose grain runs alternately across and along (seams + grain lines)."""
    out = []
    nc = max(1, int(round(fw / tile)))
    nr = max(1, int(round(fh / tile)))
    tw, th = fw / nc, fh / nr
    for i in range(nc):
        for j in range(nr):
            cx = x - fw / 2 + tw * (i + 0.5)
            cy = y - fh / 2 + th * (j + 0.5)
            across = (i + j) % 2 == 0
            col = shade(color, (1.07 if across else 0.93) * rng.uniform(0.97, 1.03))
            out.append(box((tw - 0.003, th - 0.003, 0.018), (cx, cy, z + 0.009), col))
            line = shade(col, 0.86)
            if across:  # horizontal grain
                for k in range(1, 4):
                    out.append(box((tw - 0.02, 0.0016, 0.0012), (cx, cy - th / 2 + th * k / 4, z + 0.0185), line))
            else:
                for k in range(1, 4):
                    out.append(box((0.0016, th - 0.02, 0.0012), (cx - tw / 2 + tw * k / 4, cy, z + 0.0185), line))
    return out


def _front(x: float, y: float, z: float, fw: float, fh: float, color: Color, pattern: str, rng) -> list[trimesh.Trimesh]:
    """One door / drawer front on the plane z (its back face), facing +Z."""
    if pattern == "patchwork":
        return _patch_front(x, y, z, fw, fh, color, rng)
    out = [box((fw, fh, 0.018), (x, y, z + 0.009), color)]
    if pattern == "fluted_v":
        n = int(fw / 0.028)
        for j in range(n):
            out.append(box((0.012, fh - 0.006, 0.006), (x - fw / 2 + 0.014 + j * (fw - 0.028) / max(1, n - 1), y, z + 0.021), shade(color, 1.04)))
    elif pattern == "fluted_h":
        n = int(fh / 0.028)
        for j in range(n):
            out.append(box((fw - 0.006, 0.012, 0.006), (x, y - fh / 2 + 0.014 + j * (fh - 0.028) / max(1, n - 1), z + 0.021), shade(color, 1.04)))
    elif pattern == "cane":
        out.append(box((fw - 0.06, fh - 0.06, 0.004), (x, y, z + 0.019), (214, 190, 150)))
        for j in range(int((fw - 0.06) / 0.02)):
            out.append(box((0.0025, fh - 0.06, 0.002), (x - fw / 2 + 0.04 + j * 0.02, y, z + 0.0215), (176, 148, 108)))
    return out


def _handle(kind: str, x: float, y: float, z: float, color: Color, vertical: bool, size: float) -> list[trimesh.Trimesh]:
    if kind == "slot":  # finger pull routed into the top edge: a dark recess line
        return [box((size, 0.009, 0.004), (x, y, z + 0.0185), shade(color, 1.0))]
    if kind == "bar":
        ext = (0.012, size, 0.012) if vertical else (size, 0.012, 0.012)
        out = [box(ext, (x, y, z + 0.034), color)]
        dx, dy = (0, size / 2 - 0.01) if vertical else (size / 2 - 0.01, 0)
        for s in (-1, 1):
            out.append(box((0.008, 0.008, 0.016), (x + s * dx, y + s * dy, z + 0.022), color))
        return out
    if kind == "knob":
        return [rbox((0.03, 0.03, 0.022), (x, y, z + 0.03), color, 0.9, 14, 8)]
    return []


def _base(kind: str, style: str, w: float, d: float, leg_h: float, inset: float, look: Look, base_col: Optional[Color]) -> list[trimesh.Trimesh]:
    out: list[trimesh.Trimesh] = []
    if leg_h <= 0.005 or kind in ("none", "floating"):
        return out
    if kind == "panel_legs":  # two slab legs set in from the ends
        col = base_col or look.wood
        x = w / 2 - max(inset, w * 0.12)
        return [box((0.035, leg_h, d * 0.8), (s * x, leg_h / 2, 0), shade(col, 0.95)) for s in (-1, 1)]
    if kind == "plinth":
        return [box((w - 2 * inset - 0.04, leg_h, d - 2 * inset - 0.04), (0, leg_h / 2, -0.01), shade(base_col or look.wood, 0.45))]
    metal = base_col or look.metal
    wood = base_col or look.wood
    ix, iz = w / 2 - inset, d / 2 - inset
    if kind == "metal_frame":
        rail = 0.022
        y = leg_h - rail / 2
        out.append(box((2 * ix, rail, 0.02), (0, y, iz - 0.01), metal))
        out.append(box((2 * ix, rail, 0.02), (0, y, -iz + 0.01), metal))
        out.append(box((0.02, rail, 2 * iz), (ix - 0.01, y, 0), metal))
        out.append(box((0.02, rail, 2 * iz), (-ix + 0.01, y, 0), metal))
        for sx in (-1, 1):
            for sz in (-1, 1):
                x, z = sx * (ix - 0.012), sz * (iz - 0.012)
                lg = frustum(0.0065, 0.012, leg_h - rail * 0.5, (x, (leg_h - rail * 0.5) / 2, z), metal, 16)
                tilt(lg, deg_x=4 * sz, deg_z=-4 * sx, about=(x, leg_h - rail * 0.5, z))
                out.append(lg)
        return out
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * ix, sz * iz
            if kind == "metal_legs":
                if style == "hairpin":
                    for k in (-1, 1):
                        rod = cylinder(0.005, leg_h, (x + k * 0.025 * sx, leg_h / 2, z), metal, 10)
                        tilt(rod, deg_z=-6 * k * sx, about=(x, leg_h, z))
                        out.append(rod)
                elif style == "splayed":  # angled outwards along the length
                    lg = frustum(0.007, 0.012, leg_h, (x, leg_h / 2, z), metal, 12)
                    tilt(lg, deg_z=-18 * sx, about=(x, leg_h, z))
                    out.append(lg)
                else:
                    out.append(cylinder(0.011, leg_h, (x, leg_h / 2, z), metal, 14))
            else:
                out.append(taper_leg(x, z, leg_h, wood, 0.022, 0 if style == "straight" else 5))
    return out


def build_case(c: Ctx, category: str, look: Look, spec: dict, default_sections: list[dict]) -> list[trimesh.Trimesh]:
    """A cabinet (TV unit, sideboard, dresser, nightstand, drawer coffee table) built from its spec:
    rounded or square ends, metal frame / legs / plinth base, door + drawer sections with real gaps,
    handles or finger pulls, and the front pattern (veneer patchwork, flutes, cane)."""
    w, d, h, t = c.w, c.d, c.h, c.title
    veneer = bool(re.search(r"פורניר|עץ\s+מלא|גוון\s+(?:עץ|אלון|אגוז)|אלון|אגוז", t))
    body = _hex(spec, "body") or (look.wood if veneer or (look.has_wood and not look.body) else look.body)
    front = _hex(spec, "front")
    if front is None:
        m = re.search(r"חזיתות?\s+(?:בגוון\s+)?(\S+)", t)
        front = (_color_of(m.group(1)) if m else None) or (look.body if look.body and look.body != body and not veneer else body)
    top = _hex(spec, "top") or body
    base_col = _hex(spec, "base")
    pattern = spec.get("pattern") or "plain"
    handles = spec.get("handles") or ("slot" if veneer or pattern == "patchwork" else "bar")
    handle_col = _hex(spec, "handle") or (BRASS if re.search(r"ידיות?\s+(?:\S+\s+)?(?:זהב|פליז)", t) else
                                          (shade(body, 0.32) if handles == "slot" else pull_color(t, look)))
    base = spec.get("base") or ("wood_legs" if re.search(r"רגל", t) else "plinth" if category == "storage" and h > 0.6 else "none")
    leg_h = spec.get("leg_height_cm", 0) / 100 or {"metal_frame": 0.13, "metal_legs": 0.15, "wood_legs": 0.14, "plinth": 0.06}.get(base, 0.0)
    leg_h = min(leg_h, h * 0.45)
    shape = spec.get("shape") or "rect"
    r = 0.0
    if shape == "rounded_ends":
        r = spec.get("corner_radius_cm", 0) / 100 or min(0.14, d * 0.32)
    elif shape == "rounded":
        r = min(w, d) / 2 - 0.001
    rng = c.rng

    proud = 0.035 if handles in ("bar", "knob") else 0.0  # keep pulls inside the depth
    d_body = d - 0.02 - proud  # fronts (18 mm) sit on the carcass front
    zb = -(d - d_body) / 2  # carcass centre
    body_h = h - leg_h
    top_th = 0.022
    out = plan_prism(w, d_body, body_h - top_th, leg_h, r, body, zb)
    out += plan_prism(w, d_body, top_th, h - top_th, r, top, zb)  # top slab, flush
    inset = max(0.03, r * 0.55)
    if spec.get("leg_style") == "splayed":
        inset = max(inset, leg_h * 0.33 + 0.02)  # the feet land inside the footprint
    out += _base(base, spec.get("leg_style") or "", w, d_body, leg_h, inset, look, base_col)

    # fronts
    zf = zb + d_body / 2  # carcass front plane
    side = max(r, 0.018)
    xa, xb = -w / 2 + side, w / 2 - side
    fy0, fy1 = leg_h + 0.018, h - top_th - 0.004
    fw_all, fh = xb - xa, fy1 - fy0
    out.append(box((fw_all, fh, 0.004), ((xa + xb) / 2, (fy0 + fy1) / 2, zf + 0.001), shade(body, 0.3)))  # dark reveal
    secs = spec.get("sections") or default_sections
    fixed = sum(s.get("width_frac", 0) for s in secs)
    free = [s for s in secs if not s.get("width_frac")]
    share = (1 - fixed) / len(free) if free else 0
    widths = [fw_all * (s.get("width_frac") or share) for s in secs]
    scale = fw_all / sum(widths)
    gap = 0.004
    x = xa
    z = zf + 0.001
    for i, s in enumerate(secs):
        sw = widths[i] * scale
        cx = x + sw / 2
        n = max(1, int(s.get("count", 1)))
        inner = "right" if cx < 0 else "left"
        if s["type"] == "drawers":
            hh = fh / n
            for k in range(n):
                cy = fy0 + hh * (k + 0.5)
                out += _front(cx, cy, z, sw - gap, hh - gap, front, s.get("pattern", pattern), rng)
                if handles == "slot":
                    out += _handle("slot", cx, cy + hh / 2 - 0.016, z, handle_col, False, min(0.16, sw * 0.42))
                else:
                    out += _handle(handles, cx, cy + (hh * 0.22 if handles == "bar" else 0), z, handle_col, False, min(0.16, sw * 0.45))
        elif s["type"] in ("door", "glass_door"):
            dw = sw / n
            for k in range(n):
                dx = x + dw * (k + 0.5)
                if s["type"] == "glass_door":
                    out.append(box((dw - gap, fh - gap, 0.018), (dx, fy0 + fh / 2, z + 0.009), front))
                    out.append(box((dw - 0.07, fh - 0.07, 0.02), (dx, fy0 + fh / 2, z + 0.01), GLASS))
                else:
                    out += _front(dx, fy0 + fh / 2, z, dw - gap, fh - gap, front, s.get("pattern", pattern), rng)
                # handle on the edge that opens (towards the middle of the piece, or alternating in a pair)
                edge = (1 if inner == "right" else -1) if n == 1 else (1 if k % 2 == 0 else -1)
                hx = dx + edge * (dw / 2 - 0.035)
                if handles == "slot":
                    out += _handle("slot", hx - edge * 0.035, fy1 - 0.02, z, handle_col, False, min(0.12, dw * 0.35))
                else:
                    out += _handle(handles, hx, fy0 + fh * (0.62 if fh > 0.5 else 0.5), z, handle_col, True, min(0.16, fh * 0.4))
        else:  # open niche: dark inside with a shelf
            out.append(box((sw - gap, fh - gap, 0.004), (cx, fy0 + fh / 2, zf - d_body * 0.85), shade(body, 0.42)))
            out.append(box((sw - 0.02, 0.016, d_body * 0.8), (cx, fy0 + fh / 2, zf - d_body * 0.42), shade(body, 0.9)))
        x += sw
    return out


def default_case_sections(category: str, w: float, h: float) -> list[dict]:
    if category == "tv_unit":
        if w >= 1.4:
            return layout(2, 2, 0, False, category)
        return layout(2, 0, 0, False, category) if w < 0.9 else layout(2, 1, 0, False, category)
    if category == "coffee_table":
        return layout(2, 0, 0, False, "storage")
    n_dr = 2 if w < 0.7 else (6 if w > 1.0 else 4)
    if h < 0.75 and w > 1.2:  # low sideboard
        return layout(3, 2, 0, False, category)
    return layout(n_dr, 0, 0, False, category)


# ----------------------------------------------------------------------------- tables & chairs

def disc(w: float, d: float, th: float, y_top: float, color: Color) -> trimesh.Trimesh:
    m = cylinder(0.5, th, (0, 0, 0), color, 56)
    m.apply_scale([w, 1, d])
    m.apply_translation([0, y_top - th / 2 - (m.bounds[0][1] + m.bounds[1][1]) / 2, 0])
    return m


def table_shape(t: str, w: float, d: float) -> str:
    if re.search(r"אובלי|אליפס", t):
        return "oval"
    if re.search(r"עגול|קוטר", t) or abs(w - d) < 0.02 and re.search(r"עגול|קוטר|שמש", t):
        return "round"
    return "rect"


def _table(w: float, d: float, h: float, t: str, look: Look, kind: str, rng) -> list[trimesh.Trimesh]:
    """A table of exactly w x d x h at the origin. kind: dining | coffee."""
    shape = table_shape(t, w, d)
    top_col = look.wood if (look.has_wood or not look.body) else look.body
    m = re.search(r"(?:פלטה|משטח)\s+(?:עליון(?:ה)?\s+)?(?:מ)?(?:פורמייקה|פורניר)?\s*(?:בגימור\s+|בגוון\s+)?(\S+)", t)
    if m:
        cc = _color_of(m.group(1))
        top_col = cc or top_col
    if re.search(r"טרוורטין", t):
        top_col = _EXTRA_COLORS["טרוורטין"]
    if re.search(r"שיש|מראה\s+שיש", t):
        top_col = (236, 234, 230) if "שחור" not in t else (40, 40, 44)
    th = 0.035 if kind == "dining" else 0.03
    out: list[trimesh.Trimesh] = []
    if shape == "rect":
        out.append(rbox((w, th, d), (0, h - th / 2, 0), top_col, 0.06, 40, 6))
    else:
        out.append(disc(w, d, th, h, top_col))
    base_h = h - th
    legs = leg_kind(t)
    leg_col = look.metal if legs == "metal" else look.wood
    if re.search(r"רגל\s+מרכזית|בסיס\s+מרכזי|רגל\s+אחת|בסיס\s+(?:חזק\s+ו?יציב\s+)?(?:מ)?לוחות|בסיס\s+(?:חזק\s+ו?יציב\s+)?(?:מ)?עץ\s+מלא|פדסטל", t) or \
            (shape != "rect" and not legs and kind == "coffee"):
        if re.search(r"לוחות|צלב|X", t):  # cross of solid-wood slabs
            s = min(w, d) * 0.62
            out.append(box((s, base_h, 0.04), (0, base_h / 2, 0), leg_col))
            out.append(box((0.04, base_h, s), (0, base_h / 2, 0), leg_col))
        else:
            out.append(frustum(min(w, d) * 0.16, min(w, d) * 0.1, base_h, (0, base_h / 2, 0), leg_col, 32))
            out.append(disc(min(w, d) * 0.55, min(w, d) * 0.55, 0.025, 0.025, leg_col))
    elif kind == "coffee" and re.search(r"מגירה|מגירות|אחסון|קופסא|תיבה", t):
        out.append(box((w - 0.04, base_h - 0.06, d - 0.04), (0, 0.06 + (base_h - 0.06) / 2, 0), shade(top_col, 0.95)))
        out += drawer_front(0, 0.06 + (base_h - 0.06) / 2, d / 2 - 0.02, w * 0.5, base_h - 0.1, shade(top_col, 1.05), pull_color(t, look), _front_style(t))
        out += legs4(w, d, 0.06, legs or "wood", look, 0.06)
    elif legs == "metal" and kind == "dining" and re.search(r"מסגרת", t):  # sled / frame legs at both ends
        for sx in (-1, 1):
            x = sx * (w / 2 - 0.12) if shape == "rect" else sx * w * 0.25
            out.append(box((0.04, base_h, 0.04), (x, base_h / 2, d / 2 - 0.12), leg_col))
            out.append(box((0.04, base_h, 0.04), (x, base_h / 2, -d / 2 + 0.12), leg_col))
            out.append(box((0.04, 0.04, d - 0.2), (x, base_h - 0.02, 0), leg_col))
        out.append(box((w - 0.3, 0.04, 0.04), (0, base_h - 0.02, 0), leg_col))
    else:
        inset = 0.08 if shape == "rect" else min(w, d) * 0.2
        lw = w - 2 * inset if shape == "rect" else w * 0.7
        ld = d - 2 * inset if shape == "rect" else d * 0.7
        for sx in (-1, 1):
            for sz in (-1, 1):
                x, z = sx * lw / 2, sz * ld / 2
                if legs == "metal":
                    out.append(metal_leg(x, z, base_h, leg_col, 0.014 if kind == "dining" else 0.01))
                elif kind == "dining":
                    out.append(box((0.055, base_h, 0.055), (x, base_h / 2, z), leg_col) if rng.random() < 0.4 else taper_leg(x, z, base_h, leg_col, 0.03, 3))
                else:
                    out.append(taper_leg(x, z, base_h, leg_col, 0.022, 4))
        if kind == "dining" and shape == "rect":  # apron
            for sz in (-1, 1):
                out.append(box((lw, 0.07, 0.025), (0, base_h - 0.035, sz * (ld / 2)), shade(leg_col, 0.95)))
            for sx in (-1, 1):
                out.append(box((0.025, 0.07, ld), (sx * lw / 2, base_h - 0.035, 0), shade(leg_col, 0.95)))
        if kind == "coffee" and re.search(r"מדף\s+תחתון|מדף", t):
            out.append(box((lw, 0.02, ld), (0, 0.14, 0), top_col) if shape == "rect" else disc(lw, ld, 0.02, 0.15, top_col))
    if re.search(r"שמש|חיתוך", t) and shape != "rect":  # sunburst veneer: radial seams
        for i in range(8):
            seam = box((w * 0.48, 0.002, 0.004), (w * 0.24, h + 0.001, 0), shade(top_col, 0.8))
            out.append(spin(seam, i * 45))
    return out


def build_dining(c: Ctx) -> list[trimesh.Trimesh]:
    t = c.title
    look = read_look(t, c.pal.main)
    m = re.search(r"\+\s*(\d+)\s*כיסאות\s*$", t) or re.search(r"\|\s*שולחן\s+\S+\s*\+\s*(\d+)\s*כיסאות", t)
    if not m:
        return _table(c.w, c.d, c.h, t, look, "dining", c.rng)
    n = int(m.group(1))
    margin = 0.30  # SET_MARGIN_CM: chairs tucked in reach this far beyond the table edge
    shape = table_shape(t, c.w, c.d)
    ends = n >= 6 or shape != "rect"
    tw, td = c.w - (2 * margin if ends else 0), c.d - 2 * margin
    th = min(0.79, c.h - 0.02) if c.h > 0.8 else c.h
    out = _table(tw, td, th, t.split("|")[0], look, "dining", c.rng)
    chair_title = t.split("כולל")[-1] if "כולל" in t else t
    chair_look = read_look(chair_title, mix(look.fabric, (255, 255, 255), 0.2))
    ch_w, ch_d, ch_h = 0.46, min(0.56, margin + 0.26), c.h
    spots: list[tuple[float, float, float]] = []  # x, z, facing (deg; 0 = chair front +z)
    if shape != "rect":
        r = td / 2 + margin - ch_d / 2
        for i in range(n):
            a = 2 * math.pi * i / n + math.pi / n
            spots.append((math.sin(a) * (tw / 2 + margin - ch_d / 2), math.cos(a) * r, math.degrees(a) + 180))
    else:
        per_side = n // 2
        end_chairs = 0
        if ends and per_side * 0.52 > tw - 0.1:
            per_side = (n - 2) // 2
            end_chairs = n - 2 * per_side
        z = td / 2 + margin - ch_d / 2
        for i in range(per_side):
            x = -tw / 2 + tw * (i + 0.5) / per_side
            spots.append((x, z, 180))
            spots.append((x, -z, 0))
        for k in range(end_chairs):
            sx = -1 if k == 0 else 1
            spots.append((sx * (tw / 2 + margin - ch_d / 2), 0, 90 * sx))
    for x, z, rot in spots:
        for part in _dining_chair(ch_w, ch_d, ch_h, chair_title, chair_look, c.rng, upholstered=True):
            spin(part, rot)
            part.apply_translation([x, 0, z])
            out.append(part)
    return out


def _dining_chair(w: float, d: float, h: float, t: str, look: Look, rng, upholstered: bool = True) -> list[trimesh.Trimesh]:
    """A dining chair of w x d x h at the origin, front +z."""
    seat_y = 0.47
    out = []
    padded = upholstered and not re.search(r"מושב\s+עץ|כיסא\s+עץ|כולו\s+עץ", t)
    legs = leg_kind(t) or ("metal" if re.search(r"מתכת", t) else "wood")
    seat_col = look.fabric if padded else look.wood
    out.append(rbox((w, 0.07 if padded else 0.035, d - 0.04), (0, seat_y - 0.035, 0.02), seat_col, 0.22 if padded else 0.1))
    leg_h = seat_y - 0.06
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.04), sz * (d / 2 - 0.05)
            out.append(metal_leg(x, z, leg_h, look.metal, 0.011) if legs == "metal" else taper_leg(x, z, leg_h, look.wood, 0.018, 3))
    back_h = h - seat_y
    if re.search(r"רשת|קש|ראטן|קנים", t):
        frame = box((w - 0.02, back_h * 0.55, 0.025), (0, seat_y + back_h * 0.6, -d / 2 + 0.04), look.wood)
        out.append(tilt(frame, deg_x=-8, about=(0, seat_y, -d / 2)))
        out.append(tilt(box((w - 0.08, back_h * 0.45, 0.01), (0, seat_y + back_h * 0.6, -d / 2 + 0.045), (214, 184, 134)), deg_x=-8, about=(0, seat_y, -d / 2)))
    else:
        bm = rbox((w * 0.96, back_h * (0.85 if padded else 0.45), 0.06 if padded else 0.025),
                  (0, seat_y + back_h * (0.48 if padded else 0.7), -d / 2 + 0.05), seat_col if padded else look.wood, 0.22)
        out.append(tilt(bm, deg_x=-9, about=(0, seat_y, -d / 2 + 0.05)))
    if not padded or legs == "wood":
        for sx in (-1, 1):  # back uprights
            up = box((0.03, back_h * 0.9, 0.03), (sx * (w / 2 - 0.04), seat_y + back_h * 0.45, -d / 2 + 0.04), look.wood if legs == "wood" else look.metal)
            out.append(tilt(up, deg_x=-9, about=(0, seat_y, -d / 2)))
    if re.search(r"ידיות|משענות\s+יד", t):
        for sx in (-1, 1):
            out.append(box((0.04, 0.03, d * 0.7), (sx * (w / 2 - 0.02), seat_y + 0.2, -0.02), look.wood if legs == "wood" else look.metal))
            out.append(box((0.025, 0.2, 0.025), (sx * (w / 2 - 0.02), seat_y + 0.1, d / 2 - 0.12), look.wood if legs == "wood" else look.metal))
    return out


def build_chair(c: Ctx) -> list[trimesh.Trimesh]:
    t = c.title
    look = read_look(t, c.pal.main)
    if re.search(r"משרדי|מחשב|מנהלים|ארגונומי|גיימינג", t):
        return _office_chair(c, look)
    if re.search(r"בר\b|כיסא\s+בר|בר\s+סטול|גבוה\s+לבר", t) or c.h > 1.0:
        return _bar_stool(c, look)
    return _dining_chair(c.w, c.d, c.h, t, look, c.rng, upholstered=look.upholstered)


def _office_chair(c: Ctx, look: Look) -> list[trimesh.Trimesh]:
    w, d, h = c.w, c.d, c.h
    t = c.title
    dark = (36, 36, 40)
    body = look.body if look.body and _lum(look.body) > 0 else dark
    shell = WHITE if re.search(r"לבן", t) else dark
    seat_y = 0.48
    out = []
    r = min(w, d) / 2 - 0.03
    for i in range(5):  # star base + casters
        a = i * 72
        arm = box((r, 0.03, 0.04), (r / 2, 0.08, 0), shell)
        out.append(spin(arm, a))
        cx, cz = math.cos(math.radians(a)) * r, -math.sin(math.radians(a)) * r
        out.append(rbox((0.05, 0.05, 0.03), (cx, 0.03, cz), dark, 0.8, 12, 8))
    out.append(cylinder(0.025, seat_y - 0.1, (0, 0.06 + (seat_y - 0.1) / 2, 0), (150, 154, 160), 16))  # gas lift
    out.append(rbox((w * 0.85, 0.08, d * 0.78), (0, seat_y, 0.03), body if look.upholstered else dark, 0.25))
    back_h = (h - seat_y) * (0.75 if re.search(r"משענת\s+ראש", t) else 0.95)
    mesh = (60, 62, 68) if re.search(r"רשת", t) else body
    bk = rbox((w * 0.78, back_h, 0.05), (0, seat_y + 0.06 + back_h / 2, -d / 2 + 0.08), mesh, 0.25)
    out.append(tilt(bk, deg_x=-8, about=(0, seat_y, -d / 2 + 0.08)))
    out.append(box((0.04, 0.2, 0.03), (0, seat_y + 0.05, -d / 2 + 0.06), shell))
    if re.search(r"משענת\s+ראש", t):
        hr = rbox((w * 0.45, (h - seat_y) * 0.18, 0.05), (0, h - (h - seat_y) * 0.09, -d / 2 + 0.03), mesh, 0.3)
        out.append(hr)
    for sx in (-1, 1):  # armrests
        out.append(box((0.04, 0.2, 0.04), (sx * (w / 2 - 0.05), seat_y + 0.1, 0.0), shell))
        out.append(rbox((0.06, 0.03, 0.24), (sx * (w / 2 - 0.05), seat_y + 0.21, 0.02), dark, 0.3))
    return out


def _lum(c: Color) -> float:
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def _bar_stool(c: Ctx, look: Look) -> list[trimesh.Trimesh]:
    w, d, h = c.w, c.d, c.h
    seat_y = min(0.78, h * 0.72)
    out = [rbox((w * 0.9, 0.07, d * 0.85), (0, seat_y, 0), look.fabric, 0.25)]
    out += legs4(w * 0.9, d * 0.9, seat_y - 0.03, leg_kind(c.title) or "metal", look, 0.04)
    out.append(box((w * 0.7, 0.02, 0.02), (0, seat_y * 0.35, d * 0.4), look.metal))  # footrest
    if h - seat_y > 0.1:
        bk = rbox((w * 0.85, h - seat_y - 0.05, 0.05), (0, seat_y + (h - seat_y) / 2, -d / 2 + 0.05), look.fabric, 0.25)
        out.append(tilt(bk, deg_x=-8, about=(0, seat_y, -d / 2)))
    return out


def build_coffee(c: Ctx) -> list[trimesh.Trimesh]:
    t = c.title
    look = read_look(t, c.pal.main)
    if re.search(r"\|\s*זוג\s+שולחנות", t):
        # big table at one end, a smaller, lower one beside it (PAIR_OVERLAP of its width tucked in)
        big = min(c.d, c.w * 0.62)
        small = (c.w - big) / 0.65
        small = max(0.3, min(small, big * 0.9))
        out = []
        for part in _table(big, big if table_shape(t, 1, 1) != "rect" else c.d, c.h, t, look, "coffee", c.rng):
            part.apply_translation([-c.w / 2 + big / 2, 0, 0])
            out.append(part)
        sh = c.h * 0.82
        sd = small if table_shape(t, 1, 1) != "rect" else c.d * 0.8
        for part in _table(small, sd, sh, t, look, "coffee", c.rng):
            part.apply_translation([c.w / 2 - small / 2, 0, c.d / 2 - sd / 2])
            out.append(part)
        return out
    spec = spec_of(c, "coffee_table")
    if any(s["type"] == "drawers" for s in spec.get("sections", [])) and not re.search(r"זכוכית|שיש|עגול", t):
        return build_case(c, "coffee_table", look, spec, default_case_sections("coffee_table", c.w, c.h))
    return _table(c.w, c.d, c.h, t, look, "coffee", c.rng)


def build_other(c: Ctx) -> Optional[list[trimesh.Trimesh]]:
    t = c.title
    look = read_look(t, c.pal.main)
    if not re.search(r"כוננית|ספרי|מדפים", t):
        return None
    w, d, h = c.w, c.d, c.h
    frame = look.metal if look.has_metal else look.wood
    shelf = look.wood
    out = []
    tube = 0.025
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(box((tube, h, tube), (sx * (w / 2 - tube / 2), h / 2, sz * (d / 2 - tube / 2)), frame))
    n = max(3, min(6, int(round(h / 0.35))))
    asym = bool(re.search(r"א-?סימטרי", t))
    for i in range(n):
        y = 0.05 + (h - 0.07) * i / (n - 1)
        sw = w if not asym or i % 2 == 0 else w * 0.6
        sx = 0 if sw == w else (-1 if i % 4 == 1 else 1) * (w - sw) / 2
        out.append(box((sw, 0.022, d), (sx, y, 0), shelf))
        if asym and i < n - 1:
            out.append(box((tube, (h - 0.07) / (n - 1), tube), (sx + sw / 2 * (1 if sx <= 0 else -1), y + (h - 0.07) / (n - 1) / 2, d / 2 - tube), frame))
    if re.search(r"מגירה|מגירת", t):
        dc = WHITE if "לבן" in t else shelf
        out.append(box((w - 0.05, (h - 0.07) / (n - 1) * 0.7, d - 0.02), (0, 0.05 + (h - 0.07) / (n - 1) * 0.4, 0), dc))
    for i in range(1, n - 1):  # a few books for scale
        if c.rng.random() < 0.6:
            y = 0.05 + (h - 0.07) * i / (n - 1) + 0.011
            bx = c.rng.uniform(-w * 0.25, w * 0.25)
            out.append(box((0.18, 0.22, d * 0.7), (bx, y + 0.11, 0), mix(look.fabric, WHITE, c.rng.uniform(0.2, 0.6))))
    return out


def build_decor(c: Ctx) -> Optional[list[trimesh.Trimesh]]:
    t = c.title
    look = read_look(t, c.pal.main)
    w, d, h = c.w, c.d, c.h
    if re.search(r"מראה", t):
        frame = look.wood if look.has_wood else look.metal
        if re.search(r"עגול", t):
            out = [disc(w, h, 0.03, 0.03, frame)]
            out[0].apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2, [1, 0, 0], [0, 0, 0]))
            g = disc(w - 0.06, h - 0.06, 0.012, 0.012, MIRROR)
            g.apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2, [1, 0, 0], [0, 0, 0]))
            for m in out + [g]:
                lo = m.bounds[0]
                m.apply_translation([0, -lo[1], -m.bounds[0][2] - d / 2])
            g.apply_translation([0, 0, 0.012])
            return out + [g]
        return [box((w, h, d), (0, h / 2, 0), frame), box((w - 0.06, h - 0.06, 0.006), (0, h / 2, d / 2 + 0.003), MIRROR)]
    if re.search(r"שטיח", t):
        out = [box((w, max(h, 0.012), d), (0, max(h, 0.012) / 2, 0), look.fabric)]
        out.append(box((w - 0.16, max(h, 0.012) + 0.002, d - 0.16), (0, max(h, 0.012) / 2 + 0.001, 0), mix(look.fabric, WHITE, 0.25)))
        return out
    return None


def _desk(c: Ctx) -> list[trimesh.Trimesh]:
    from .procedural_rules import build_desk  # lazy: procedural_rules imports this module

    return build_desk(c, read_look(c.title.split("|")[0], c.pal.main))


_BUILDERS: dict[str, Callable[[Ctx], Optional[list[trimesh.Trimesh]]]] = {
    "sofa": lambda c: build_sofa(c),
    "armchair": build_armchair,
    "bed": build_bed,
    "wardrobe": build_wardrobe,
    "storage": build_storage,
    "tv_unit": build_tv_unit,
    "coffee_table": build_coffee,
    "dining_table": build_dining,
    "desk": lambda c: _desk(c),
    "chair": build_chair,
    "other": build_other,
    "decor": build_decor,
}


def build_shw(category: str, ctx: Ctx) -> Optional[list[trimesh.Trimesh]]:
    """Parts of a Shomrat HaZorea product, or None to fall back to the generic modeller."""
    fn = _BUILDERS.get(category)
    return fn(ctx) if fn else None
