"""Desks and fridges built from what the product says, for every store.

Nothing here is picked at random: the title, the store description and (when configured) the photo spec say
where the storage unit stands and what is in it, what the frame is made of and its colour, whether there is a
modesty panel, a drawer under the top, a lower shelf or a hutch; for a fridge, where the freezer is, how many
doors there are, the finish and the handles. What nothing says falls back to the most common build.

Same conventions as :mod:`procedural`: metres, X = width, Y = up, Z = depth, bottom-centre origin on the floor,
FRONT = +Z.
"""
from __future__ import annotations

import re
from typing import Any, Optional

import trimesh

from .model_spec import _count, hex_color, merge
from .procedural import BRASS, GLASS, Color, Ctx, box, cylinder, frustum, mix, rbox, shade
from .procedural_shw import Look, _color_of, _handle, read_look

# ============================================================================= desks: reading the words

_LEFT = r"שמאל|השמאלי|השמאלית|left"
_RIGHT = r"ימין|הימני|הימנית|right"
# a desk with its own storage unit at one end (not "a drawer under the top")
_UNIT = r"יחידת\s+אחסון|ארונית|שידת\s+(?:מגירות|אחסון)|שידה|מגירות\s+בצד|כוננית\s+(?:צד|אחסון)|\bALEX\b|משולב\s+מגירות|ספריי?ה|אחסון\s+פתוח|מדפים\s+בצד"
_IKEA_METAL_LEGS = r"\b(?:ADILS|OLOV|KRILLE|TILLSLAG|DALSHULT)\b"
_IKEA_METAL_FRAME = r"\b(?:SPÄND|SPAND|TROTTEN|MITTZON|BEKANT)\b"
_IKEA_TRESTLE = r"\b(?:MITTBACK|FINNVARD|LERBERG)\b|חמור"


def _sentence_with(text: str, pattern: str) -> str:
    """The description line that says most about the pattern ("יחידת אחסון (בצידו השמאלי...) הכוללת מגירה ...")."""
    lines = [ln for ln in re.split(r"[\n.]", text) if re.search(pattern, ln, re.I)]
    return max(lines, key=lambda ln: len(re.findall(r"מגיר|דלת|מדף|מדפים|שמאל|ימין|פתוח", ln)), default="")


def _unit_line(head: str, details: str) -> str:
    return _sentence_with(details, _UNIT) or (head if re.search(_UNIT, head, re.I) else "")


def desk_unit_side_said(title: str, details: str = "") -> Optional[str]:
    """"left" / "right" when the words place the desk's storage unit, None when they name it but not where."""
    head = re.split(r"\s+ו?כיסא\b|\s+וכסא\b", title.split("|")[0])[0]
    line = _unit_line(head, details)
    if re.search(_LEFT, line + " " + _sentence_with(details, r"תמיד\s+בצד"), re.I):
        return "left"
    if re.search(_RIGHT, line, re.I):
        return "right"
    return None


def desk_text_spec(title: str, details: str = "", h_cm: float = 75) -> dict[str, Any]:
    """Desk-only spec keys read from the title and description (see model_spec for the shared keys)."""
    head = title.split("|")[0]
    # a set with a chair: the chair's words ("משענת גב רשת", "ריפוד") must not describe the desk
    head = re.split(r"\s+ו?כיסא\b|\s+וכסא\b", head)[0]
    t = f"{head}\n{details}"
    spec: dict[str, Any] = {}

    unit_line = _unit_line(head, details)
    if unit_line:
        side = desk_unit_side_said(title, details) or "right"
        m = re.search(r"(?:היחידה|הארונית|השידה)[^\n]*\n(?:[^\n]*\n){0,3}?\s*רוחב\s*:\s*(\d+(?:\.\d+)?)", details)
        width = float(m.group(1)) if m else None
        drawers = _count(unit_line, "מגירות") or (1 if re.search(r"מגירה|מגירת", unit_line) else 0)
        if re.search(r"\bALEX\b", head, re.I):
            drawers = drawers or 5
        sections: list[dict[str, Any]] = []
        door = re.search(r"דלת", unit_line)
        shelves = re.search(r"מדפים|מדף|תא\s+פתוח|נישה|ספריי?ה|פתוח", unit_line)
        if drawers:
            sections.append({"type": "drawers", "count": min(drawers, 6)})
        if door:
            sections.append({"type": "door", "count": 1})
        elif shelves:
            sections.append({"type": "open", "count": 2 if re.search(r"שני|שתי|2", unit_line) else 1})
        if not sections:
            sections = [{"type": "drawers", "count": 3}]
        unit: dict[str, Any] = {"side": side, "sections": sections}
        if width and 20 <= width <= 80:
            unit["width_cm"] = width
        spec["storage"] = [unit]
    elif re.search(r"מגירה|מגירת|מגירות|drawer", head, re.I) or re.search(r"\bALEX\b", head, re.I):
        spec["desk_drawer"] = True

    m = re.search(r"(?:מסתור|לוח|פאנל)\s+צניעות\s*:\s*(\d+(?:\.\d+)?)", details)
    if m:
        spec["modesty_panel_cm"] = float(m.group(1))
    elif re.search(r"צניעות|לוח\s+גב\s+קדמי", t):
        spec["modesty_panel_cm"] = 25.0
    if re.search(r"מדף\s+תחתון|מדף\s+רגליים|מדף\s+אחסון\s+תחתון", t):
        spec["lower_shelf"] = True
    if h_cm > 110 or re.search(r"כוננית\s+עליונה|מדפים\s+עליונים|הכוללת?\s+כוננית", t):
        spec["hutch"] = True
    if re.search(r"פינתי|פינתית|בצורת\s+L|L[- ]?shape", head, re.I):
        spec["corner"] = True
    if re.search(r"משטח\s+(?:עליון\s+)?(?:מ)?זכוכית|פלטת?\s+זכוכית|זכוכית\s+מחוסמת", t) or re.search(r"/\s*זכוכית", head):
        spec["glass_top"] = True
    if re.search(r"חשמלי|מתכוונן|גובה\s+משתנה|עמידה\s+וישיבה|sit.?stand", t, re.I):
        spec["base"] = "adjustable"
    elif re.search(_IKEA_TRESTLE, head, re.I):
        spec["base"] = "trestle"
    elif re.search(r"מסגרת\s+(?:ה\S+\s+)?(?:מ)?(?:מתכת|ברזל)|(?:מתכת|ברזל)\s+בגוון|בשילוב\s+(?:מתכת|ברזל)|שלדת?\s+מתכת", t) or re.search(_IKEA_METAL_FRAME, head, re.I):
        spec["base"] = "metal_frame"
    elif re.search(r"רגל(?:י|יים)?\s+(?:\S+\s+)?(?:מ)?(?:מתכת|ברזל)", t) or re.search(_IKEA_METAL_LEGS, head, re.I):
        spec["base"] = "metal_legs"
    elif re.search(r"רגל(?:י|יים)?\s+(?:\S+\s+)?(?:מ)?(?:עץ|אלון|אגוז|בוק)", t):
        spec["base"] = "wood_legs"
    elif re.search(r"גיימינג|gaming", t, re.I):
        spec["base"] = "metal_legs"

    colors: dict[str, str] = {}
    for key, pat in (("base", r"(?:מתכת|ברזל|מסגרת\S*)\s+(?:\S+\s+)?(?:ב)?גוון\s+([א-ת]+['׳]?)"),
                     ("top", r"(?:פלט\S*|משטח\S*)\s+(?:\S+\s+){0,3}?(?:במראה|בגוון|גוון)\s+([א-ת]+['׳]?)")):
        m = re.search(pat, t)
        c = _color_of(m.group(1)) if m else None
        if c:
            colors[key] = "#%02x%02x%02x" % c
    if colors:
        spec["colors"] = colors
    return spec


# ============================================================================= desks: building

def _desk_colors(c: Ctx, spec: dict, look: Look) -> tuple[Color, Color, Color]:
    """(top, body of the storage unit, frame)."""
    t = c.title.split("|")[0]
    top = hex_color((spec.get("colors") or {}).get("top"))
    if top is None:
        if re.search(r"אלון|אגוז|עץ|oak|walnut|wood|פורניר|טבעי", t, re.I):
            top = look.wood
        else:
            top = look.body if look.body != c.pal.main or c.pal.pale else c.pal.main
    body = hex_color((spec.get("colors") or {}).get("body"))
    if body is None:
        # "לבן/אלון": a white unit under an oak top
        two = re.search(r"(\S+)\s*/\s*(\S+)", t)
        first = _color_of(two.group(1)) if two else None
        body = first if first and first != top else top
    frame = hex_color((spec.get("colors") or {}).get("base"))
    if frame is None:
        frame = look.metal if look.has_metal or spec.get("base") in ("metal_frame", "metal_legs", "adjustable") else top
        if re.search(r"מתכת\s+(?:ב)?גוון\s+לבן|לבן\s*/|-\s*לבן$", t) and not look.has_metal:
            frame = (236, 236, 236)
    return top, body, frame


def _unit(x0: float, x1: float, y0: float, y1: float, d: float, sections: list[dict], body: Color, front: Color,
          handle_col: Color, rng) -> list[trimesh.Trimesh]:
    """A storage unit filling x0..x1 from y0 to y1, sections stacked from the top down. The carcass is hollow
    (sides, bottom, back), so open shelves read as open."""
    t = 0.016
    zf = d / 2 - 0.042  # front plane of the carcass: fronts (18 mm) and bar pulls stay inside the depth
    cd = zf + d / 2
    zc = (zf - d / 2) / 2
    out = [box((t, y1 - y0, cd), (x0 + t / 2, (y0 + y1) / 2, zc), body),
           box((t, y1 - y0, cd), (x1 - t / 2, (y0 + y1) / 2, zc), body),
           box((x1 - x0, 0.05, cd - 0.03), ((x0 + x1) / 2, y0 + 0.025, zc - 0.015), shade(body, 0.8)),  # kick
           box((x1 - x0, y1 - y0, 0.006), ((x0 + x1) / 2, (y0 + y1) / 2, -d / 2 + 0.003), shade(body, 0.9))]
    gap = 0.004
    fw = x1 - x0 - 0.012
    cx = (x0 + x1) / 2
    y = y1 - 0.01
    total = y1 - y0 - 0.02
    drawer_h = min(0.16, total / max(1, sum(s.get("count", 1) for s in sections if s["type"] == "drawers")))
    fixed = sum(drawer_h * s.get("count", 1) for s in sections if s["type"] == "drawers")
    rest = [s for s in sections if s["type"] != "drawers"]
    rest_h = (total - fixed) / len(rest) if rest else 0.0
    if not rest:  # drawers only: share the whole height
        drawer_h = total / max(1, sum(s.get("count", 1) for s in sections))
    for s in sections:
        n = max(1, int(s.get("count", 1)))
        if s["type"] == "drawers":
            for _ in range(n):
                cy = y - drawer_h / 2
                out.append(box((fw, drawer_h - gap, 0.018), (cx, cy, zf + 0.009), front))
                out += _handle("bar", cx, cy + drawer_h * 0.18, zf, handle_col, False, min(0.12, fw * 0.45))
                y -= drawer_h
        elif s["type"] in ("door", "glass_door"):
            cy = y - rest_h / 2
            out.append(box((fw, rest_h - gap, 0.018), (cx, cy, zf + 0.009), front))
            if s["type"] == "glass_door":
                out.append(box((fw - 0.05, rest_h - 0.05, 0.02), (cx, cy, zf + 0.01), GLASS))
            edge = 1 if x0 < 0 else -1  # handle on the side towards the middle of the desk
            out += _handle("bar", cx + edge * (fw / 2 - 0.03), cy + rest_h * 0.25, zf, handle_col, True, min(0.12, rest_h * 0.4))
            y -= rest_h
        else:  # open shelves: dark back + shelf boards
            cy = y - rest_h / 2
            out.append(box((fw, rest_h - gap, 0.004), (cx, cy, -d / 2 + 0.03), shade(body, 0.55)))
            for k in range(n):
                sy = y - rest_h * (k + 1) / (n + 1) if n > 1 else y - rest_h
                out.append(box((fw, 0.016, d - 0.06), (cx, max(sy, y0 + 0.02), 0), shade(body, 0.95)))
            y -= rest_h
    return out


def _support(kind: str, x: float, d: float, leg_h: float, frame: Color, wood: Color, side: int) -> list[trimesh.Trimesh]:
    """What holds up one free end of the top at x (side -1 = left end, +1 = right end)."""
    out: list[trimesh.Trimesh] = []
    zf, zb = d / 2 - 0.04, -d / 2 + 0.04
    if kind == "panel_legs":
        return [box((0.025, leg_h, d - 0.02), (x - side * 0.0125, leg_h / 2, 0), frame)]
    if kind == "metal_frame":  # closed rectangular frame: two tubes, a top rail and a floor rail
        t = 0.03
        xx = x - side * t / 2
        for z in (zf, zb):
            out.append(box((t, leg_h, t), (xx, leg_h / 2, z), frame))
        out.append(box((t, t, zf - zb + t), (xx, leg_h - t / 2, 0), frame))
        out.append(box((t, t * 0.8, zf - zb + t), (xx, t * 0.4, 0), frame))
        return out
    if kind == "trestle":
        xx = x - side * 0.12
        for z in (zf - 0.02, zb + 0.02):
            out.append(box((0.03, leg_h, 0.03), (xx, leg_h / 2, z), wood))
        out.append(box((0.03, 0.03, d - 0.12), (xx, leg_h * 0.35, 0), wood))
        return out
    if kind == "adjustable":  # a column on a foot, the foot runs front to back
        xx = x - side * 0.12
        out.append(box((0.07, leg_h - 0.03, 0.05), (xx, (leg_h - 0.03) / 2 + 0.03, 0), frame))
        out.append(rbox((0.07, 0.03, d - 0.06), (xx, 0.015, 0), frame, 0.3))
        return out
    for z in (zf, zb):
        if kind == "wood_legs":
            out.append(frustum(0.016, 0.022, leg_h, (x - side * 0.04, leg_h / 2, z), wood, 16))
        else:  # metal_legs: square tube
            out.append(box((0.035, leg_h, 0.035), (x - side * 0.03, leg_h / 2, z), frame))
    return out


def _corner_desk(w: float, d: float, desk_h: float, top_t: float, side: int, base: str, top_col: Color, body: Color,
                 frame: Color, look: Look, spec: dict) -> list[trimesh.Trimesh]:
    """L-shaped corner desk: a run along the back wall and a return along the side wall (side +1 = right)."""
    md = min(0.65, d * 0.55)  # depth of the run along the back
    rw = min(0.6, w * 0.45)  # width of the return
    under = desk_h - top_t
    zr = -d / 2 + md / 2
    out = [rbox((w, top_t, md), (0, desk_h - top_t / 2, zr), top_col, 0.08),
           rbox((rw, top_t, d - md + 0.002), (side * (w / 2 - rw / 2), desk_h - top_t / 2, -d / 2 + md + (d - md) / 2), top_col, 0.08)]
    wood = look.wood if look.has_wood else frame
    sup = "panel_legs" if base in ("trestle", "adjustable") else base
    # far end of the run
    for p in _support(sup, -side * w / 2, md, under, frame, wood, -side):
        p.apply_translation((0, 0, zr))
        out.append(p)
    # outer side of the return, full depth
    out += _support(sup, side * w / 2, d, under, frame, wood, side)
    # front end of the return: legs / panel across its width
    xi = side * (w / 2 - rw)
    if sup == "panel_legs":
        out.append(box((rw - 0.03, under, 0.025), (side * (w / 2 - rw / 2), under / 2, d / 2 - 0.0125), frame))
    elif sup == "wood_legs":
        out.append(frustum(0.016, 0.022, under, (xi + side * 0.04, under / 2, d / 2 - 0.04), wood, 16))
    else:
        out.append(box((0.035, under, 0.035), (xi + side * 0.03, under / 2, d / 2 - 0.04), frame))
    mp = (spec.get("modesty_panel_cm") or 30) / 100
    out.append(box((w - rw - 0.03, min(mp, under - 0.05), 0.016), (-side * rw / 2, under - min(mp, under - 0.05) / 2, -d / 2 + 0.03),
                   frame if base == "metal_frame" else body))
    return out


def desk_words_decide_storage(title: str, words: dict[str, Any]) -> bool:
    """The words already say what is under the top (a unit, a drawer, or "LAGKAPTEN / ADILS": legs only), so the
    photo's storage answer is not used."""
    legs_only = re.search(f"{_IKEA_METAL_LEGS}|{_IKEA_METAL_FRAME}|{_IKEA_TRESTLE}", title.split("|")[0], re.I)
    return bool(words.get("storage") or words.get("desk_drawer") or legs_only)


def fridge_fallback_layout(h_m: float) -> str:
    """The door layout of a fridge when nothing says it."""
    return "single" if h_m < 1.2 else "top_freezer"


def build_desk(c: Ctx, look: Optional[Look] = None) -> list[trimesh.Trimesh]:
    """A desk read from its words: top, storage units, frame / legs, modesty panel, drawer, shelf, hutch."""
    look = look or read_look(c.title, c.pal.main)
    words = desk_text_spec(c.title, c.details, c.h * 100)
    photo = dict(c.photo or {})
    if desk_words_decide_storage(c.title, words):
        photo.pop("storage", None)
    if len(words.get("storage") or []) == 1 and photo.get("storage_side") and desk_unit_side_said(c.title, c.details) is None:
        words["storage"] = [dict(words["storage"][0], side=photo["storage_side"])]  # the words name it, the photo places it
    spec = merge(photo, words, c.spec)
    w, d, h = c.w, c.d, c.h
    top_col, body, frame = _desk_colors(c, spec, look)
    handle_col = hex_color((spec.get("colors") or {}).get("handle")) or (
        BRASS if re.search(r"ידיות?\s+(?:\S+\s+)?(?:זהב|פליז)", c.title) else shade(frame, 0.9) if frame != top_col else (70, 72, 76))
    hutch = bool(spec.get("hutch")) and h > 1.0
    desk_h = min(h, 0.76) if hutch else h
    glass = bool(spec.get("glass_top"))
    top_t = 0.012 if glass else 0.025
    out: list[trimesh.Trimesh] = []
    base = spec.get("base")
    if base not in ("metal_frame", "metal_legs", "wood_legs", "panel_legs", "trestle", "adjustable"):
        base = "metal_legs" if look.has_metal else ("wood_legs" if re.search(r"רגל", c.title) else "panel_legs")
    if spec.get("corner") and d >= 0.85 and w >= 0.9:
        side = -1 if re.search(_LEFT, c.title + " " + c.details[:400], re.I) else 1
        return _corner_desk(w, d, desk_h, top_t, side, base, top_col, body, frame, look, spec)
    if glass:
        out.append(box((w, top_t, d), (0, desk_h - top_t / 2, 0), mix(GLASS, (40, 44, 48), 0.35)))
    else:
        out.append(rbox((w, top_t, d), (0, desk_h - top_t / 2, 0), top_col, 0.08))
    under = desk_h - top_t

    units = [u for u in spec.get("storage") or [] if isinstance(u, dict)]
    taken: dict[int, float] = {}  # side -> inner x of the unit at that end
    for u in units[:2]:
        side = -1 if u.get("side") == "left" else 1
        if side in taken:
            side = -side
        uw = (u.get("width_cm") or 0) / 100 or min(0.45, max(0.32, w * 0.3))
        uw = min(uw, w * 0.5)
        x_out = side * w / 2
        x_in = x_out - side * uw
        x0, x1 = sorted((x_in, x_out))
        secs = [s for s in u.get("sections") or [] if isinstance(s, dict) and s.get("type")] or [{"type": "drawers", "count": 3}]
        out += _unit(x0, x1, 0.0, under, d, secs, body, body, handle_col, c.rng)
        taken[side] = x_in

    for side in (-1, 1):
        if side not in taken:
            out += _support(base, side * w / 2, d, under, frame, look.wood if look.has_wood else frame, side)
    # free span between whatever stands at the two ends
    xl = taken.get(-1, -w / 2 + (0.03 if base != "trestle" else 0.12))
    xr = taken.get(1, w / 2 - (0.03 if base != "trestle" else 0.12))
    span = max(0.1, xr - xl)
    cx = (xl + xr) / 2
    if base in ("metal_frame", "metal_legs", "adjustable"):  # back rail under the top ties the ends together
        out.append(box((span, 0.03, 0.03), (cx, under - 0.015, -d / 2 + 0.05), frame))
    if base == "trestle":
        out.append(box((span, 0.035, 0.03), (cx, under * 0.35, 0), look.wood if look.has_wood else frame))
    mp = (spec.get("modesty_panel_cm") or 0) / 100
    if mp > 0.05:
        mp = min(mp, under - 0.05)
        out.append(box((span, mp, 0.016), (cx, under - mp / 2, -d / 2 + 0.07), frame if base == "metal_frame" else body))
    if spec.get("desk_drawer"):
        dw = min(span - 0.04, 0.6 if units else span * 0.6)
        dx = cx if units else (xr - dw / 2 - 0.02 if w > 1.0 else cx)
        out.append(box((dw, 0.09, d - 0.08), (dx, under - 0.045, 0), body))
        out.append(box((dw - 0.006, 0.08, 0.016), (dx, under - 0.045, d / 2 - 0.035), body))
        out += _handle("bar", dx, under - 0.045, d / 2 - 0.043, handle_col, False, min(0.14, dw * 0.4))
    if spec.get("lower_shelf"):
        out.append(box((span, 0.018, d * 0.7), (cx, 0.14, -d * 0.1), body))
    if hutch:
        hd = min(0.3, d * 0.55)
        z = -d / 2 + hd / 2
        hh = h - desk_h
        for s in (-1, 1):
            out.append(box((0.018, hh, hd), (s * (w / 2 - 0.009), desk_h + hh / 2, z), body))
        out.append(box((w, 0.018, hd), (0, h - 0.009, z), body))
        out.append(box((w - 0.036, hh, 0.006), (0, desk_h + hh / 2, -d / 2 + 0.003), shade(body, 0.85)))
        n = max(1, int(hh / 0.35))
        for k in range(1, n + 1):
            y = desk_h + hh * k / (n + 1)
            out.append(box((w - 0.036, 0.018, hd - 0.01), (0, y, z), body))
    return out


# ============================================================================= fridges

_FINISH_COLOR: dict[str, Color] = {
    "white": (238, 239, 240), "steel": (186, 190, 194), "dark_steel": (92, 94, 98), "black": (38, 39, 42),
    "beige": (222, 208, 184), "glass_black": (22, 23, 26), "glass_white": (246, 246, 246),
    "glass_silver": (168, 172, 178), "glass_beige": (214, 198, 172),
}
# model-code colour suffixes ("SJ-3850-BK", "RT42CG6004WW", "RT53DG7A64B1", "SJ-2430DS")
_CODE_FINISH = [(r"BK|B1|BS1", "black"), (r"WH|WW|W\b", "white"), (r"DS|DSL", "dark_steel"), (r"BG|BE", "beige"),
                (r"SL|SS\d?|S9|SR|BS", "steel")]


def fridge_text_spec(title: str, details: str = "") -> dict[str, Any]:
    t = f"{title}\n{details}"
    spec: dict[str, Any] = {}
    if re.search(r"side\s*by\s*side|\bSBS\b|סייד", t, re.I):
        spec["fridge_layout"] = "side_by_side"
    elif re.search(r"french|פרנץ'?|4\s*דלתות|ארבע\s+דלתות", t, re.I):
        spec["fridge_layout"] = "french" if re.search(r"french|פרנץ", t, re.I) else "four_door"
    elif re.search(r"מקפיא\s+תחתון|bottom\s*freezer", t, re.I):
        spec["fridge_layout"] = "bottom_freezer"
    elif re.search(r"מקפיא\s+עליון|top\s*freezer|2\s*דלתות|שתי\s+דלתות", t, re.I):
        spec["fridge_layout"] = "top_freezer"
    elif re.search(r"דלת\s+אחת|מקרר\s+משרדי|מיני\s*בר|מקרר\s+מיני|מקרר\s+יין", t, re.I):
        spec["fridge_layout"] = "single"
    # freezer share of the volume ("241 ליטר נטו ... 74 ליטר נטו במקפיא", "292 ליטר / 138 ליטר")
    m = re.search(r"(\d{2,3})\s*ליטר\s*/\s*(\d{2,3})\s*ליטר", t)
    if m:
        a, b = float(m.group(1)), float(m.group(2))
        spec["freezer_frac"] = round(b / (a + b), 3)

    glass = bool(re.search(r"זכוכית|glass", t, re.I))
    finish = None
    if re.search(r"נירוסטה\s+מושחרת|דארק\s+סילבר|סילבר\s+מושחר|נירוסטה\s+כהה|dark\s+silver|black\s+steel", t, re.I):
        finish = "dark_steel"
    elif re.search(r"שחור|black", t, re.I):
        finish = "black"
    elif re.search(r"לבן|white", t, re.I):
        finish = "white"
    elif re.search(r"בז'?|beige|שמנת", t, re.I):
        finish = "beige"
    elif re.search(r"נירוסטה|כסוף|סילבר|silver|פלטינ|inox|stainless", t, re.I):
        finish = "steel"
    else:
        for code in re.findall(r"\b[A-Z0-9]*\d[A-Z0-9]*(?:-[A-Z0-9]+)*\b", title.upper()):
            for pat, fin in _CODE_FINISH:
                if re.search(rf"(?:\d|-)(?:{pat})\d?$", code):
                    finish = fin
                    break
            if finish:
                break
    if glass:
        finish = {"black": "glass_black", "white": "glass_white", "beige": "glass_beige"}.get(finish or "", "glass_silver" if finish in ("steel", "dark_steel") else "glass_black")
    if finish:
        spec["finish"] = finish
    if re.search(r"ידיות?\s+(?:שקועות|נסתרות|מובנות)|ללא\s+ידיות", t) or glass or re.search(r"samsung|סמסונג", t, re.I):
        spec["handles"] = "slot"
    return spec


def build_fridge(c: Ctx) -> list[trimesh.Trimesh]:
    """Body, doors with real gaps where the freezer is, handles on the opening edge, kick grille, feet."""
    spec = merge(c.photo, fridge_text_spec(c.title, c.details), c.spec)
    w, d, h = c.w, c.d, c.h
    layout = spec.get("fridge_layout") or fridge_fallback_layout(h)
    finish = spec.get("finish")
    door_col = _FINISH_COLOR.get(finish or "") or hex_color((c.spec.get("colors") or {}).get("front")) or (
        (238, 239, 240) if c.pal.pale or sum(c.pal.main) > 600 else c.pal.main)
    side_col = door_col if not (finish or "").startswith("glass") else ((52, 54, 58) if finish == "glass_black" else (196, 198, 202))
    glass = (finish or "").startswith("glass")
    handles = spec.get("handles") or "bar"
    steel = (200, 204, 208) if door_col[0] < 120 else (150, 154, 160)

    door_t = 0.045
    proud = 0.035 if handles == "bar" else 0.0
    body_d = d - door_t - proud
    zb = -d / 2 + body_d / 2
    zf = zb + body_d / 2  # door back plane
    kick = 0.07
    out: list[trimesh.Trimesh] = [rbox((w, h - kick + 0.01, body_d), (0, kick + (h - kick) / 2 - 0.005, zb), side_col, 0.04)]
    out.append(box((w - 0.02, kick, body_d - 0.04), (0, kick / 2, zb - 0.02), (34, 35, 38)))  # recessed plinth
    for k in range(5):  # grille slats
        out.append(box((w * 0.6, 0.006, 0.004), (0, 0.016 + k * 0.011, zb + body_d / 2 - 0.038), (60, 62, 66)))
    for sx in (-1, 1):
        out.append(cylinder(0.018, 0.02, (sx * (w / 2 - 0.05), 0.01, zf - 0.06), (30, 30, 32), 12))

    gap = 0.006
    y0, y1 = kick + 0.004, h - 0.004

    def door(x0: float, x1: float, ya: float, yb: float, hinge: int, handle_at: str) -> None:
        cx, cy, dw, dh = (x0 + x1) / 2, (ya + yb) / 2, x1 - x0 - gap, yb - ya - gap
        out.append(rbox((dw, dh, door_t), (cx, cy, zf + door_t / 2), door_col, 0.05))
        if glass:  # a thin bright frame line around the glass panel
            out.append(box((dw - 0.01, 0.003, 0.002), (cx, cy + dh / 2 - 0.006, zf + door_t + 0.001), shade(door_col, 1.6)))
        edge = -hinge  # handles on the side away from the hinge
        hx = cx + edge * (dw / 2 - (0.035 if handles == "bar" else 0.004))
        length = min(0.45, dh * 0.55)
        hy = {"bottom": ya + gap + length / 2 + 0.03, "top": yb - gap - length / 2 - 0.03}.get(handle_at, cy)
        if handles == "bar":
            out.append(box((0.022, length, 0.022), (hx, hy, zf + door_t + 0.03), steel))
            for s in (-1, 1):
                out.append(box((0.016, 0.02, 0.03), (hx, hy + s * (length / 2 - 0.02), zf + door_t + 0.015), steel))
        else:  # pocket handle: a dark recess along the opening edge
            out.append(box((0.006, length, door_t * 0.8), (hx, hy, zf + door_t / 2), shade(door_col, 0.35) if door_col[0] > 80 else (10, 10, 12)))

    if layout == "side_by_side":
        xm = -w / 2 + w * 0.45
        door(-w / 2, xm, y0, y1, -1, "mid")
        door(xm, w / 2, y0, y1, 1, "mid")
    elif layout in ("french", "four_door"):
        ym = y0 + (y1 - y0) * (0.4 if layout == "four_door" else 0.33)
        door(-w / 2, 0, ym, y1, -1, "bottom")
        door(0, w / 2, ym, y1, 1, "bottom")
        if layout == "four_door":
            door(-w / 2, 0, y0, ym, -1, "top")
            door(0, w / 2, y0, ym, 1, "top")
        else:  # freezer drawer with a horizontal bar
            out.append(rbox((w - gap, ym - y0 - gap, door_t), (0, (y0 + ym) / 2, zf + door_t / 2), door_col, 0.05))
            out.append(box((w * 0.6, 0.022, 0.022), (0, ym - 0.06, zf + door_t + 0.03), steel) if handles == "bar"
                       else box((w * 0.6, 0.006, door_t * 0.8), (0, ym - gap - 0.003, zf + door_t / 2), (12, 12, 14)))
    elif layout == "single":
        door(-w / 2, w / 2, y0, y1, 1, "mid")
    else:
        frac = float(spec.get("freezer_frac") or 0)
        frac = min(0.42, max(0.18, frac * 0.92)) if frac else (0.28 if layout == "top_freezer" else 0.36)
        if layout == "top_freezer":
            ym = y1 - (y1 - y0) * frac
            door(-w / 2, w / 2, ym, y1, 1, "bottom")
            door(-w / 2, w / 2, y0, ym, 1, "top")
        else:  # bottom freezer
            ym = y0 + (y1 - y0) * frac
            door(-w / 2, w / 2, ym, y1, 1, "bottom")
            door(-w / 2, w / 2, y0, ym, 1, "top")
    return out


def is_fridge(title: str) -> bool:
    return bool(re.search(r"מקרר|fridge|refrigerator|מקפיא|freezer", title, re.I)) and not re.search(
        r"מגנט|מדבקה|ארגונית|קופסת|מסנן|פילטר", title)


__all__ = ["build_desk", "build_fridge", "desk_text_spec", "fridge_text_spec", "is_fridge"]
