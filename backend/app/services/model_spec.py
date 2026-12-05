"""Model specs: what a piece of furniture looks like, as a small JSON-friendly dict the procedural modeller builds from.

A spec is merged from three sources, the later ones winning per key:

1. **text** - parsed from the title and the store-page description (always available, free);
2. **vision** - read from the product photo by a vision model when an API key is configured (cached on the product);
3. **curated** - written by hand after looking at the photos (``backend/data/model_specs.json``, keyed by product URL).

Keys (all optional):
    shape            "rect" | "rounded_ends" | "rounded"
    corner_radius_cm float
    base             "metal_frame" | "metal_legs" | "wood_legs" | "panel_legs" (two slabs) | "plinth" | "floating" | "none"
    leg_height_cm    float
    leg_style        "taper" | "straight" | "hairpin" | "splayed"
    sections         [{"type": "door" | "drawers" | "open" | "glass_door", "count": int, "width_frac": float,
                       "pattern": <pattern of this section only>}], left to right as seen from the front
    handles          "none" | "slot" | "bar" | "knob"
    pattern          "plain" | "patchwork" | "fluted_v" | "fluted_h" | "cane"
    colors           {"body", "front", "top", "base", "handle": "#rrggbb"}

Desks (procedural_rules.build_desk):
    storage          [{"side": "left" | "right", "width_cm": float, "sections": [... top to bottom ...]}]
    storage_side     "left" | "right": where the photo shows the unit (places a unit the words name but do not place)
    modesty_panel_cm float; desk_drawer / lower_shelf / hutch / corner / glass_top: bool
    base             also "trestle" | "adjustable" (sit-stand columns)
Fridges (procedural_rules.build_fridge):
    fridge_layout    "top_freezer" | "bottom_freezer" | "side_by_side" | "french" | "four_door" | "single"
    freezer_frac     share of the height behind the freezer door(s)
    finish           "white" | "steel" | "dark_steel" | "black" | "beige" | "glass_black" | "glass_white" | ...
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional
from urllib.parse import urlsplit

CURATED_PATH = Path(__file__).resolve().parents[2] / "data" / "model_specs.json"

SHAPES = {"rect", "rounded_ends", "rounded"}
BASES = {"metal_frame", "metal_legs", "wood_legs", "panel_legs", "plinth", "floating", "none", "trestle", "adjustable"}
LEG_STYLES = {"taper", "straight", "hairpin", "splayed"}
SECTION_TYPES = {"door", "drawers", "open", "glass_door"}
HANDLES = {"none", "slot", "bar", "knob"}
PATTERNS = {"plain", "patchwork", "fluted_v", "fluted_h", "cane"}
COLOR_KEYS = {"body", "front", "top", "base", "handle"}
FRIDGE_LAYOUTS = {"top_freezer", "bottom_freezer", "side_by_side", "french", "four_door", "single"}
FRIDGE_FINISHES = {"white", "steel", "dark_steel", "black", "beige", "glass_black", "glass_white", "glass_silver", "glass_beige"}
DESK_FLAGS = ("desk_drawer", "lower_shelf", "hutch", "corner", "glass_top")

_NUMS = {"אחת": 1, "אחד": 1, "שתי": 2, "שני": 2, "שתיים": 2, "שניים": 2, "שלוש": 3, "שלושה": 3, "ארבע": 4, "ארבעה": 4,
         "חמש": 5, "חמישה": 5, "שש": 6, "שישה": 6}


def url_key(url: str) -> str:
    """'https://www.shw.co.il/buffet-yahalom?x=1' -> 'www.shw.co.il/buffet-yahalom'."""
    u = urlsplit(url or "")
    return (u.netloc + u.path).rstrip("/").lower()


@lru_cache(maxsize=1)
def _curated() -> dict[str, dict[str, Any]]:
    try:
        data = json.loads(CURATED_PATH.read_text("utf-8"))
    except (OSError, ValueError):
        return {}
    return {url_key(k): v for k, v in data.items() if isinstance(v, dict) and not k.startswith("_")}


def curated_for(url: str) -> dict[str, Any]:
    return dict(_curated().get(url_key(url), {}))


def reload_curated() -> None:
    _curated.cache_clear()


def _count(text: str, noun: str) -> Optional[int]:
    m = re.search(rf"(\d+)\s*-?\s*(?:ה)?{noun}", text)
    if m:
        return int(m.group(1))
    m = re.search(rf"({'|'.join(_NUMS)})\s+{noun}", text)
    return _NUMS[m.group(1)] if m else None


def text_spec(category: str, title: str, details: str = "") -> dict[str, Any]:
    """What the words say. Title facts win over the description (a page may describe several pieces)."""
    t = f"{title}\n{details}"
    spec: dict[str, Any] = {}
    m = re.search(r"גובה\s+(?:ה)?רגל(?:יים|י)?\s*:\s*(\d+(?:\.\d+)?)", details)
    if m:
        spec["leg_height_cm"] = float(m.group(1))
    if re.search(r"מרחף|תלוי(?:ה)?\s+על\s+הקיר|התקנה\s+על\s+הקיר", t):
        spec["base"] = "floating"
    elif re.search(r"מסגרת\s+(?:תחתונה|בסיס)[^\n,.]{0,30}מתכת|בסיס[^\n,.]{0,20}מתכת|מסגרת\s+מתכת\s+תחתונה", t):
        spec["base"] = "metal_frame"
    elif re.search(r"רגל(?:י|יים)?\s+(?:\S+\s+)?(?:מ)?(?:מתכת|ברזל)|רגליים\s+ממתכת", t):
        spec["base"] = "metal_legs"
    elif re.search(r"רגל(?:י|יים)?\s+(?:\S+\s+)?(?:מ)?(?:עץ|אלון|אגוז)", t):
        spec["base"] = "wood_legs"
    elif re.search(r"בסיס\s+(?:עץ\s+)?(?:סגור|אטום)|סוקל|צוקל", t):
        spec["base"] = "plinth"
    if re.search(r"רגלי\s+סיכה|hairpin", t):
        spec["leg_style"] = "hairpin"
    elif re.search(r"רגל(?:י|יים)?\s+(?:\S+\s+)?(?:מחודדות|קוניות|משופעות)", t):
        spec["leg_style"] = "taper"
    if re.search(r"פינות\s+מעוגלות|קצוות\s+מעוגלים|צדדים\s+מעוגלים|דפנות\s+מעוגלות|מעוגל|אובלי", t):
        spec["shape"] = "rounded_ends"

    drawers = _count(title, "מגירות") or _count(details, "מגירות")
    if drawers is None and re.search(r"\bמגירה\b|מגירת", title):
        drawers = 1
    doors = (_count(title, "דלתות") or _count(details, r"(?:אזורי\s+אחסון\s+סגורים|תאים\s+סגורים|דלתות)")
             or (1 if re.search(r"\bדלת\b", title) else None))
    open_n = 1 if re.search(r"נישה|מדף\s+פתוח|תא\s+פתוח|אחסון\s+פתוח", t) else 0
    glass = bool(re.search(r"דלת(?:ות)?\s+זכוכית|ויטרינה", t))
    if drawers or doors or open_n:
        spec["sections"] = layout(drawers or 0, doors or 0, open_n, glass, category)

    if re.search(r"ידיות?\s+(?:\S+\s+)?(?:זהב|פליז|מתכת|שחורות|שחורה|ברונזה)|ידיות\s+מוארכות", t):
        spec["handles"] = "bar"
    elif re.search(r"כפתור|ידיות?\s+עגולות?", t):
        spec["handles"] = "knob"
    elif re.search(r"ללא\s+ידיות|פתיחה\s+בלחיצה|פתיחת\s+טאצ|push|בטאצ'?", t):
        spec["handles"] = "none"
    elif re.search(r"ידיות?\s+אינטגרלי|ידית\s+שקועה|חריץ", t):
        spec["handles"] = "slot"

    if re.search(r"כיווני\s+סיבים|סיבים\s+אנכיים\s+ואופקיים|פנלים\s+בדוגמ|טלאים|פסיפס", t):
        spec["pattern"] = "patchwork"
    elif re.search(r"ראטן|קש\s+וינאי|וינאית|קליעה", t):
        spec["pattern"] = "cane"
    elif re.search(r"מחורצ|חריצים|פסים\s+אנכיים|קווים\s+אנכיים|רפפות", t):
        spec["pattern"] = "fluted_v"
    elif re.search(r"פסים\s+אופקיים|קווים\s+אופקיים", t):
        spec["pattern"] = "fluted_h"
    return spec


def layout(drawers: int, doors: int, open_n: int, glass: bool, category: str) -> list[dict[str, Any]]:
    """Front sections left to right: doors at both ends with the drawers (or an open niche) between them."""
    door = "glass_door" if glass else "door"
    secs: list[dict[str, Any]] = []
    if doors >= 2 and drawers:
        left = doors // 2
        secs = [{"type": door, "count": 1}] * left
        secs.append({"type": "drawers", "count": min(drawers, 3), "width_frac": 0.44 if doors == 2 else 0.3})
        secs += [{"type": door, "count": 1}] * (doors - left)
        if drawers > 3:  # more drawers than one stack: a second stack
            secs.insert(left + 1, {"type": "drawers", "count": drawers - 3})
    elif doors and drawers:
        secs = [{"type": "drawers", "count": drawers, "width_frac": 0.45}, {"type": door, "count": 1}]
    elif drawers:
        cols = 1 if drawers <= 3 or category in ("storage",) and drawers <= 4 else 2
        per = -(-drawers // cols)
        secs = [{"type": "drawers", "count": per} for _ in range(cols)]
    elif doors:
        secs = [{"type": door, "count": 1} for _ in range(doors)]
    if open_n:
        secs.insert(len(secs) // 2, {"type": "open", "count": 1})
    return [dict(s) for s in secs]


def clean(spec: Any) -> dict[str, Any]:
    """Keep only well-formed keys (vision output and hand-written files both pass through here)."""
    if not isinstance(spec, dict):
        return {}
    out: dict[str, Any] = {}
    if spec.get("shape") in SHAPES:
        out["shape"] = spec["shape"]
    if spec.get("base") in BASES:
        out["base"] = spec["base"]
    if spec.get("leg_style") in LEG_STYLES:
        out["leg_style"] = spec["leg_style"]
    if spec.get("handles") in HANDLES:
        out["handles"] = spec["handles"]
    if spec.get("pattern") in PATTERNS:
        out["pattern"] = spec["pattern"]
    for k, lo, hi in (("leg_height_cm", 0, 80), ("corner_radius_cm", 0, 60)):
        v = spec.get(k)
        if isinstance(v, (int, float)) and lo <= v <= hi:
            out[k] = float(v)
    good = _sections(spec.get("sections"))
    if good:
        out["sections"] = good
    for k, lo, hi in (("modesty_panel_cm", 0, 80), ("freezer_frac", 0.1, 0.6)):
        v = spec.get(k)
        if isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi:
            out[k] = float(v)
    for k in DESK_FLAGS:
        if isinstance(spec.get(k), bool):
            out[k] = spec[k]
    if spec.get("fridge_layout") in FRIDGE_LAYOUTS:
        out["fridge_layout"] = spec["fridge_layout"]
    if spec.get("storage_side") in ("left", "right"):
        out["storage_side"] = spec["storage_side"]
    if spec.get("finish") in FRIDGE_FINISHES:
        out["finish"] = spec["finish"]
    units = spec.get("storage")
    if isinstance(units, list):
        good_u = []
        for u in units[:2]:
            if not isinstance(u, dict) or u.get("side") not in ("left", "right"):
                continue
            item_u: dict[str, Any] = {"side": u["side"], "sections": _sections(u.get("sections"))}
            wc = u.get("width_cm")
            if isinstance(wc, (int, float)) and 15 <= wc <= 100:
                item_u["width_cm"] = float(wc)
            good_u.append(item_u)
        if good_u:
            out["storage"] = good_u
    cols = spec.get("colors")
    if isinstance(cols, dict):
        good_c = {k: v.lower() for k, v in cols.items() if k in COLOR_KEYS and isinstance(v, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", v)}
        if good_c:
            out["colors"] = good_c
    return out


def _sections(secs: Any) -> list[dict[str, Any]]:
    if not isinstance(secs, list):
        return []
    good = []
    for s in secs:
        if isinstance(s, dict) and s.get("type") in SECTION_TYPES:
            c = s.get("count", 1)
            item: dict[str, Any] = {"type": s["type"], "count": int(c) if isinstance(c, (int, float)) and 1 <= c <= 8 else 1}
            f = s.get("width_frac")
            if isinstance(f, (int, float)) and 0.05 <= f <= 1:
                item["width_frac"] = float(f)
            if s.get("pattern") in PATTERNS:
                item["pattern"] = s["pattern"]
            good.append(item)
    return good[:8]


def merge(*specs: Optional[dict[str, Any]]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for s in specs:
        for k, v in clean(s).items():
            if k == "colors":
                out["colors"] = {**out.get("colors", {}), **v}
            else:
                out[k] = v
    return out


def hex_color(v: Optional[str]) -> Optional[tuple[int, int, int]]:
    if not v or not re.fullmatch(r"#[0-9a-fA-F]{6}", v):
        return None
    return int(v[1:3], 16), int(v[3:5], 16), int(v[5:7], 16)
