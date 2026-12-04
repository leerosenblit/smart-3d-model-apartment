"""Shomrat HaZorea (shw.co.il, Magento 2): live product discovery + variant-aware product extraction.

Discovery reads the store's category listing pages (the sitemap still lists hundreds of discontinued products
that only redirect to a category page). Each product page carries a schema.org ``ProductGroup`` whose variants
differ by size, colour, chair count or add-ons, and a free-text description with labelled measurement blocks
("מידות השולחן / אורך: 150 ס''מ / רוחב: 90 ס''מ ...").

One catalog row is emitted per *physically different* variant (bed 140/190 vs 160/200, two-seater vs
three-seater, dining set with 4 vs 6 chairs); colour and add-on variants (mattress upgrade, nightstands) are
collapsed to the cheapest one. Rows get the variant URL so ``product_url`` stays unique.

Conventions the 3D modeller relies on (see ``procedural_shw``):
  * a dining set's title ends with ``+ N כיסאות`` and its footprint is the table plus ``SET_MARGIN_CM`` on both
    long sides (and both ends when N >= 6), i.e. the chairs tucked in.
"""
from __future__ import annotations

import html as _html
import json
import logging
import re
from typing import Any, Optional

from .common import classify_he, clean_text, parse_product_dims

log = logging.getLogger("roomcraft.crawler")

HOST = "www.shw.co.il"
BASE = f"https://{HOST}"
STORE_NAME = "שמרת הזורע"

SET_MARGIN_CM = 30.0  # tucked-in chair reaches this far beyond the table edge
DEFAULT_CHAIR = (46.0, 55.0, 90.0)

# category listing pages -> catalog category of the products listed there (None = list, but decide by title)
CATEGORY_PAGES: dict[str, Optional[str]] = {
    "living-room-furniture/sofas": "sofa",
    "living-room-furniture/sofas/designed-sofas": "sofa",
    "living-room-furniture/sofas/custom-designed-sofas": "sofa",
    "living-room-furniture/sofas/corner-sofas": "sofa",
    "living-room-furniture/sofas/leather-sofas": "sofa",
    "living-room-furniture/sofas/sofas-bed": "sofa",
    "sofas-open-to-bed": "sofa",
    "sofas-open-to-bed/sofa-bed": "sofa",
    "designed-sofas": "sofa",
    "designed-sofas/sofas": "sofa",
    "living-room-furniture/armchairs": "armchair",
    "living-room-furniture/armchairs/designed-armchairs": "armchair",
    "living-room-furniture/armchairs/custom-designed-armchairs": "armchair",
    "living-room-furniture/armchairs/living-room-tv-armchairs": "armchair",
    "living-room-furniture/armchairs/standing-armchairs": "armchair",
    "living-room-furniture/tv-armchairs": "armchair",
    "living-room-furniture/standing-armchairs-01": "armchair",
    "living-room-furniture/buffets-and-living-room-tables": None,
    "living-room-furniture/buffets-and-living-room-tables/living-room-buffets": "tv_unit",
    "living-room-furniture/buffets-and-living-room-tables/living-room-tables": "coffee_table",
    "living-room-furniture/buffets-and-living-room-tables/living-room-buffets-and-tables": None,
    "galaxy-series": "coffee_table",
    "dining-areas-and-chairs": None,
    "dining-areas-and-chairs/dining-areas": "dining_table",
    "dining-areas-and-chairs/dining-areas/round-dining-areas": "dining_table",
    "dining-areas-and-chairs/dining-areas/rectangular-dining-areas": "dining_table",
    "dining-areas-and-chairs/tabels": "dining_table",
    "dining-areas-and-chairs/round-tables": "dining_table",
    "dining-areas-and-chairs/chairs": "chair",
    "dining-tables": "dining_table",
    "living-room/beds": "bed",
    "living-room/beds/upholstered-beds": "bed",
    "living-room/beds/wooden-beds": "bed",
    "living-room/beds/beds-with-linen-box": "bed",
    "living-room/mattresses-for-bedrooms": "bed",
    "living-room/night-stands": "storage",
    "living-room/nightstands-mirrors-and-wardrobes": "storage",
    "living-room/bedrooms-closets": "wardrobe",
    "waredrobes": "wardrobe",
    "waredrobes/waredrobes": "wardrobe",
    "waredrobes/opening-cabinets": "wardrobe",
    "furniture-for-children-and-youth": None,
    "furniture-for-children-and-youth/rooms-for-children-and-youth": None,
    "furniture-for-children-and-youth/youth-beds": "bed",
    "furniture-for-children-and-youth/bunk-beds": "bed",
    "furniture-for-children-and-youth/childrens-closets": "wardrobe",
    "furniture-for-children-and-youth/childrens-mattress": "bed",
    "complementary-furniture1": None,
    "complementary-furniture1/complementary-furniture": None,
    "complementary-furniture1/console": "storage",
    "complementary-furniture1/bookcase": "other",
    "complementary-furniture1/commodes-and-dressers": "storage",
    "office-furniture": None,
    "office-furniture/officechair": "chair",
    "office-furniture/office-furniture": None,
    "office-furniture/therapy-room": None,
    "rugs": "decor",
    "rugs/rugs": "decor",
    "featured-products": None,
    "best-sellers": None,
    "sale": None,
    "outlet-sale": None,
}

# never furniture: pillows, bedding, gift cards, services
_SKIP_TITLE = re.compile(
    r"^(?:זוג\s+)?כרי(?:ת|ות)\s|^מגן\s+מזרן|^סדין|^שמיכה|^כיסוי|^ציפ|^שובר|^כרטיס|^גיפט|^אחריות|^הובלה|^מעמד\s+(?:מתכת|מרובע)"
)

# --------------------------------------------------------------------------- discovery helpers

_TILE_RE = re.compile(r'<a class="product-item-link"\s+href="(https://www\.shw\.co\.il/[^"?#]+)"[^>]*>\s*([^<]*?)\s*</a>')


def listing_products(html: str) -> list[tuple[str, str]]:
    """(url, tile name) of every product tile on a category page, in page order, deduplicated.

    Each tile has two links: the model line ("דגם בליס") and the full name; the longer text is kept."""
    best: dict[str, str] = {}
    for url, name in _TILE_RE.findall(html):
        name = clean_text(_html.unescape(name))
        if len(name) > len(best.get(url, "")):
            best[url] = name
    return list(best.items())


def listing_total(html: str) -> int:
    nums = [int(x) for x in re.findall(r'class="toolbar-number">(\d+)<', html)]
    return max(nums) if nums else 0


# --------------------------------------------------------------------------- product page parsing

def product_ld(html: str) -> Optional[dict]:
    """The page's ProductGroup / Product JSON-LD node; None on category pages (discontinued redirects)."""
    for m in re.finditer(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', html, re.S):
        raw = m.group(1)
        if '"ProductGroup"' not in raw and '"Product"' not in raw:
            continue
        try:
            node = json.loads(raw, strict=False)
        except ValueError:
            continue
        if not isinstance(node, dict):
            continue
        if node.get("@type") == "ProductGroup" and node.get("hasVariant"):
            return node
        if node.get("@type") == "Product" and isinstance(node.get("offers"), dict) and node["offers"].get("price"):
            return node
    return None


def description_text(html: str) -> str:
    """Visible product description with block elements turned into line breaks."""
    i = html.find('class="product attribute description"')
    if i < 0:
        return ""
    j = html.find('id="tab-label-', i)
    seg = html[i : j if j > 0 else i + 80000]
    seg = re.sub(r"(?is)<(script|style)\b.*?</\1>", " ", seg)
    seg = re.sub(r"(?i)<br\s*/?>|</(?:p|div|li|h\d|tr|td)>", "\n", seg)
    seg = _html.unescape(re.sub(r"<[^>]+>", " ", seg))
    lines = [re.sub(r"[ \t ‏‎]+", " ", ln).strip() for ln in seg.split("\n")]
    return "\n".join(ln for ln in lines if ln)


_PIECE_WORDS = {
    "tv_unit": r"מזנון", "coffee_table": r"שולחן|שולחנות", "dining_table": r"שולחן|פינת|כיסא|כסא|כיסאות|כסאות",
    "chair": r"כיסא|כסא|כיסאות|כסאות|שרפרף", "sofa": r"ספה|ספת|ספות", "armchair": r"כורס", "bed": r"מיטה|מיטת|מזרן",
    "storage": r"שידה|שידת|קומודה|ארונית|כוננית", "wardrobe": r"ארון", "desk": r"שולחן",
}
_SPEC_STOP = re.compile(r"^(?:אחריות|לבירורים|ניתן להוסיף|\d{2,3}-\d{6,}|<)")


def spec_text(desc: str, category: str) -> str:
    """The description lines that describe this row's piece (a page can describe a TV unit and a table together),
    without the warranty / contact footer. Read by the 3D modeller for drawers, doors, legs and finish."""
    lines = [ln for ln in desc.split(chr(10)) if ln and not ln.startswith("class=")]
    out: list[str] = []
    for ln in lines:
        if _SPEC_STOP.search(ln):
            break
        out.append(ln)
    want = _PIECE_WORDS.get(category)
    heads = [i for i, ln in enumerate(out) if re.match(r"^(?:תיאור|מידות)\s+\S", ln) and len(ln) < 40]
    if want and heads and any(re.search(want, out[i]) for i in heads):
        keep = out[: heads[0]]
        for k, i in enumerate(heads):
            end = heads[k + 1] if k + 1 < len(heads) else len(out)
            if re.search(want, out[i]):
                keep += out[i:end]
        out = keep
    return chr(10).join(out)[:4000]


_Q = "\"'״׳”“’`"
_NUM = r"\d+(?:[.,]\d+)?"
_UNIT = rf"(?:ס\s*(?:''|[{_Q}])\s*מ|סמ|cm|מ\s*(?:''|[{_Q}])\s*מ|מ[\"״]מ|mm|מטר)"
_MEASURE_RE = re.compile(
    rf"((?:[א-ת{_Q}\-]+\s*){{1,6}}?)\s*:\s*({_NUM})\s*({_UNIT})?"
)
_HEADING_RE = re.compile(r"מידות[^:\n]{0,90}")


def _unit_cm(v: float, unit: Optional[str]) -> float:
    u = (unit or "").replace(" ", "")
    if u in ("mm",) or re.fullmatch(rf"מ(?:''|[{_Q}])מ", u or "x"):
        return round(v / 10, 1)
    if u == "מטר":
        return round(v * 100, 1)
    return round(v, 1)


def _label_tail(label: str) -> str:
    """Last words of a label, dropping unit tokens / leftovers of the previous measurement on the same line."""
    words = [w.strip(_Q + "-") for w in label.split()]
    words = [w for w in words if w]
    out: list[str] = []
    for w in reversed(words):
        if re.fullmatch(r"ס|סמ|מ|cm|מטר", w) or re.fullmatch(rf"ס(?:''|[{_Q}])?מ", w):
            break
        out.append(w)
        if len(out) == 4:
            break
    return " ".join(reversed(out))


def measurement_blocks(text: str) -> list[dict[str, Any]]:
    """Description -> ``[{"heading": str, "values": [(label, cm), ...]}, ...]`` in reading order.

    A block starts at every "מידות ..." heading; values before the first heading go to a block with an empty
    heading. Headings without any measurement after them (prose like "שתי מידות לבחירה") are dropped."""
    blocks: list[dict[str, Any]] = [{"heading": "", "values": []}]
    for line in text.split("\n"):
        events: list[tuple[int, str, Any]] = []
        for m in _HEADING_RE.finditer(line):
            # a heading word inside a label ("מידות פנים מגירה רוחב: 47") still opens a block
            events.append((m.start(), "h", m.group(0)))
        for m in _MEASURE_RE.finditer(line):
            label = _label_tail(m.group(1))
            if not label:
                continue
            events.append((m.start(), "v", (label, _unit_cm(float(m.group(2).replace(",", ".")), m.group(3)))))
        events.sort(key=lambda e: e[0])
        for _, kind, payload in events:
            if kind == "h":
                head = re.split(r"\s(?=(?:רוחב|עומק|גובה|אורך|קוטר)\b)", payload)[0].strip(" :-–")
                if blocks[-1]["values"] or blocks[-1]["heading"]:
                    blocks.append({"heading": head, "values": []})
                else:
                    blocks[-1]["heading"] = head
            else:
                blocks[-1]["values"].append(payload)
    return [b for b in blocks if b["values"]]


_IGNORE_LABEL = re.compile(
    r"מושב|ישיבה|רגל|מזרן|מזרון|מגיר|פנים|קושרת|הגדל|פתיח|פתוח|ידית|ידיות|מדף|ארגז|מהר[יי]?צפה|משענת|"
    r"אריזה|קרטון|כרית|כריות|שזלונג|פתח|בסיס|מיטה\s+פתוחה|תחתון|עליון|מראה"
)


def block_dims(values: list[tuple[str, float]], category: str) -> dict[str, float]:
    """Overall width/depth/height (+ diameter) from one block's labelled values."""
    cand: dict[str, tuple[int, float]] = {}

    def put(key: str, prio: int, v: float) -> None:
        if v <= 0:
            return
        if key not in cand or prio > cand[key][0]:
            cand[key] = (prio, v)

    for label, v in values:
        lab = label.replace("״", "").replace('"', "")
        overall = bool(re.search(r"כללי|כולל|חיצונ|מקסימלי|סה", lab))
        is_height = bool(re.search(r"(?:^|\s)ת?גובה", lab))
        headboard = bool(re.search(r"ראש", lab))
        if re.search(r"מושב", lab) and not overall:  # seat size: a fallback for chairs without overall size
            if "רוחב" in lab:
                put("seat_w", 1, v)
            elif "עומק" in lab:
                put("seat_d", 1, v)
            continue
        if _IGNORE_LABEL.search(lab) and not (is_height and headboard):
            continue
        if re.search(r"גב(?:\s|$)", lab) and not overall:
            if is_height:
                put("height", 1, v)  # back height is a fallback for the overall height
            continue
        prio = 3 if overall else 2
        if is_height:
            put("height", 4 if headboard else prio, v)
        elif "קוטר" in lab:
            put("diameter", prio, v)
        elif "רוחב" in lab:
            put("rohav", prio, v)
        elif "עומק" in lab:
            put("depth", prio, v)
        elif "אורך" in lab:
            put("length", prio, v)
    g = {k: v for k, (_, v) in cand.items()}
    out: dict[str, float] = {}
    if category == "bed":
        if "rohav" in g:
            out["width"] = g["rohav"]
        if "length" in g:
            out["depth"] = g["length"]
        elif "depth" in g:
            out["depth"] = g["depth"]
    else:
        if "length" in g:
            out["width"] = g["length"]
            if "depth" in g:
                out["depth"] = g["depth"]
            elif "rohav" in g:
                out["depth"] = g["rohav"]
        elif "rohav" in g:
            out["width"] = g["rohav"]
            if "depth" in g:
                out["depth"] = g["depth"]
        elif "depth" in g:
            out["depth"] = g["depth"]
    if "diameter" in g:
        out.setdefault("width", g["diameter"])
        out.setdefault("depth", g["diameter"])
        out["round"] = 1.0
    if "height" in g:
        out["height"] = g["height"]
    if "width" not in out and "seat_w" in g:
        out["width"] = g["seat_w"] + 6
    if "depth" not in out and "seat_d" in g:
        out["depth"] = g["seat_d"] + 10
    return out


def _complete(d: dict[str, float]) -> bool:
    return all(k in d for k in ("width", "depth", "height"))


_SKIP_HEADING = re.compile(r"פנים|ארגז|פתוח|פתיחה|כשהמיטה|כשהספה|מגירות|מגירה|אריזה|הגדל")
_CHAIR_HEADING = re.compile(r"כיס[א]|כסא|כיסאות|כסאות|ספסל")
_TABLE_HEADING = re.compile(r"שולחן")
_ACCESSORY_HEADING = re.compile(r"שיד|ארונ|קומוד|מראה|מזנון|כרית")


def _tokens(s: str) -> tuple[set[str], set[str]]:
    nums = set(re.findall(r"\d{2,3}", s))
    words = {w for w in re.findall(r"[א-ת]{2,}", s) if w not in {"מידות", "ספה", "של", "עם", "בגוון", "גוון", "דגם"}}
    return nums, words


def pick_dims(
    blocks: list[dict[str, Any]], category: str, title: str, variant_hint: str = "", role: str = "main"
) -> dict[str, float]:
    """Choose the measurement block for the product (or ``role='chair'`` / ``'table'`` part of a set)."""
    scored: list[tuple[float, int, dict[str, float]]] = []
    hn, hw = _tokens(variant_hint)
    mattress_product = bool(re.search(r"^\S*\s*מזרן|^מזרון", title))
    for i, b in enumerate(blocks):
        head = b["heading"]
        if _SKIP_HEADING.search(head) and not re.search(r"חיצונ|כללי", head):
            continue
        dims = block_dims(b["values"], category if role == "main" else ("chair" if role == "chair" else "dining_table"))
        if not ("width" in dims or "height" in dims):
            continue
        is_chair = bool(_CHAIR_HEADING.search(head))
        is_table = bool(_TABLE_HEADING.search(head))
        score = 0.0
        if role == "chair":
            if not is_chair:
                continue
            score += 5
        elif role == "table":
            if is_chair:
                continue
            score += 3 if is_table else 0
        else:
            if category == "chair":
                score += 3 if is_chair else (-3 if is_table else 0)
            elif category in ("dining_table", "coffee_table", "desk"):
                score += 3 if is_table else (-4 if is_chair else 0)
            else:
                score -= 4 if is_chair else 0
            if category in ("bed", "sofa", "armchair", "dining_table", "coffee_table", "wardrobe") and _ACCESSORY_HEADING.search(head) \
                    and not re.search(r"מיטה|חיצונ", head):
                score -= 3
            if category == "bed" and not mattress_product and re.search(r"מזרן|מזרון", head) and not re.search(r"מיטה|חיצונ", head):
                score -= 3
        if hn or hw:
            bn, bw = _tokens(head + " " + " ".join(str(int(v)) for _, v in b["values"]))
            score += 3 * len(hn & bn) + 1 * len(hw & bw)
        score += 2 if _complete(dims) else 0
        scored.append((score, -i, dims))
    if not scored:
        return {}
    scored.sort(key=lambda t: (t[0], t[1]), reverse=True)
    best = dict(scored[0][2])
    if not _complete(best):  # fill gaps from other blocks of the same kind, then the title
        for _, _, d in scored[1:]:
            for k, v in d.items():
                best.setdefault(k, v)
            if _complete(best):
                break
    return best


# --------------------------------------------------------------------------- variants

_COLOR_AXIS = re.compile(r"color|colour|גוון|צבע|בד|ריפוד", re.I)
_ADDON_VALUE = re.compile(r"מזרן|מזרון|תוספת|ארונ|קומוד|מראה|\+|שדרוג|ללא|כולל|זוג|הרכב|פלוס")
_CHAIRS_VALUE = re.compile(r"כיס[א]|כסא|כיסאות|כסאות|ספסל")
_SIZE_VALUE = re.compile(
    rf"\d{{2,3}}\s*(?:/|×|x|{_UNIT})|מושב|קוטר|כורס|(?:^|\s)(?:ספה|יחיד|זוגית?|וחצי|גדול|קטן|בינוני)(?:\s|$)"
)
_INTERIOR_VALUE = re.compile(r"סידור|מדפ|מוט|תלי|פנימי")  # wardrobe interior layouts look the same outside


def _prop(variant: dict, name: str) -> str:
    if name.startswith("http"):
        key = name.rsplit("/", 1)[-1]
        return clean_text(variant.get(key))
    for p in variant.get("additionalProperty") or []:
        if isinstance(p, dict) and p.get("name") == name:
            return clean_text(p.get("value"))
    return ""


def _price(v: dict) -> Optional[float]:
    off = v.get("offers")
    if isinstance(off, list):
        off = off[0] if off else {}
    try:
        f = float(str((off or {}).get("price")).replace(",", ""))
    except (TypeError, ValueError):
        return None
    return f if f > 0 else None


def classify_axes(group: dict) -> dict[str, str]:
    """variesBy axis -> 'size' | 'chairs' | 'collapse'."""
    variants = group.get("hasVariant") or []
    out: dict[str, str] = {}
    for axis in group.get("variesBy") or []:
        values = {_prop(v, axis) for v in variants} - {""}
        joined = " | ".join(values)
        if len(values) <= 1 or _COLOR_AXIS.search(axis):
            out[axis] = "collapse"
        elif _CHAIRS_VALUE.search(joined) and re.search(r"\d|בודד", joined) and not re.search(r"שולחן", joined):
            out[axis] = "chairs"
        elif _INTERIOR_VALUE.search(joined):
            out[axis] = "collapse"
        elif axis.endswith("/size") or (
            _SIZE_VALUE.search(joined) and not _ADDON_VALUE.search(joined.replace("+", " "))
        ):
            out[axis] = "size"
        else:
            out[axis] = "collapse"
    return out


_NUM_WORDS = {"שני": 2, "שתי": 2, "ארבעה": 4, "ארבע": 4, "שישה": 6, "ששה": 6, "שש": 6, "שמונה": 8, "עשרה": 10}


def chair_count(text: str) -> Optional[int]:
    m = re.search(r"(\d{1,2})\s*(?:כיסאות|כסאות|כיסאות)", text)
    if m:
        return int(m.group(1))
    m = re.search(r"(" + "|".join(_NUM_WORDS) + r")\s+(?:כיסאות|כסאות)", text)
    if m:
        return _NUM_WORDS[m.group(1)]
    if re.search(r"כיסא\s*1|1\s*כיסא|בודד", text):
        return 1
    return None


_JUNK = [
    r"\s*[-–]?\s*כולל\s+(?:משלוח|הובלה)(?:\s+חינם)?!?",
    r"\s*[-–]?\s*(?:ה)?משלוח\s+חינם!?",
    r"\s*[-–]?\s*הובלה\s+חינם!?",
    r"\s*\(?הרכבה\s+עצמית[^)]*\)?",
    r"^\s*ירד\s+מהאוויר\s*-*\s*",
    r"^\s*רב-?המכר\s+של\s+\S+\s*[-–:]?\s*",
    r"\s*\*+\s*$",
]


def clean_name(name: str) -> str:
    t = clean_text(_html.unescape(name or ""))
    for pat in _JUNK:
        t = re.sub(pat, "", t)
    t = re.sub(r"''", '"', t)  # ס''מ -> ס"מ
    return t.strip(" ,-–")


def _has_color(title: str) -> bool:
    from ..procedural import colors_from_title  # light import: only colour tables are used

    return bool(colors_from_title(title))


def resolve_category(title: str, path_cat: Optional[str]) -> Optional[str]:
    if _SKIP_TITLE.search(title):
        return None
    t = title
    if re.search(r"^(?:\S+\s+){0,2}(?:פינת\s+אוכל|פינות\s+אוכל)", t):
        return "dining_table"
    if re.search(r"^(?:\S+\s+)?(?:מערכת\s+ישיבה|סלון\s+(?!\S*\s*שולחן))", t) and not re.search(r"^(?:\S+\s+)?(?:שולחן|שולחנות)", t):
        return "sofa"
    if re.search(r"^(?:\S+\s+){0,2}(?:ספת|ספות)\s+נוער", t):
        return "bed"
    if re.search(r"^(?:\S+\s+){0,2}(?:חדר\s+שינה|מיטה|מיטת|מיטות)", t):
        return "bed"
    if re.search(r"^(?:\S+\s+){0,2}(?:זוג\s+)?(?:ארוניות|ארונית|שידות|שידת)\s+לילה|^(?:\S+\s+){0,2}קומודה|^(?:\S+\s+){0,1}קונסול", t):
        return "storage"
    if re.search(r"^(?:\S+\s+){0,3}(?:כיסא|כסא|כיסאות|כסאות)", t):
        return "chair"
    if re.search(r"^(?:\S+\s+){0,2}(?:זוג|סט)\s+(?:\S+\s+)?שולחנות\s+(?:סלון|קפה|צד)", t):
        return "coffee_table"
    if re.search(r"^(?:\S+\s+){0,2}(?:כורסת|כורסא|כורסה)", t):
        return "armchair"
    if re.search(r"^(?:\S+\s+){0,1}סט\s+(?:\S+\s+){0,2}מזנון|^מזנון", t):
        return "tv_unit"
    cat = classify_he(t)
    if cat == "table":
        cat = path_cat if path_cat in ("coffee_table", "dining_table", "desk") else "table"
    if cat:
        return cat
    return path_cat


_TITLE_DIM_RE = re.compile(r"(?:קוטר|רוחב|אורך|עומק|גובה)\s*(?:של\s*)?(\d{2,3})|(\d{2,3})\s*[/×x]\s*(\d{2,3})")
_TABLE_PAIR = re.compile(r"זוג\s+שולחנות|סט\s+(?:\S+\s+){0,2}(?:שולחנות|שולחות)|שני\s+שולחנות|(?:2|זוג)\s+שולחנות")
PAIR_OVERLAP = 0.35  # share of the small table's width tucked beside / under the big one


def _title_size_hint(title: str) -> str:
    """Numbers the title ties to a dimension ("קוטר 90", "160/90") - picks the matching block."""
    out = []
    for m in _TITLE_DIM_RE.finditer(title):
        out += [g for g in m.groups() if g]
    return " ".join(out)


def table_pair(blocks: list[dict[str, Any]]) -> Optional[dict[str, float]]:
    """Footprint of a two-table set from its two measurement blocks (big + small, side by side, overlapping)."""
    tables = []
    for b in blocks:
        if _SKIP_HEADING.search(b["heading"]) or _CHAIR_HEADING.search(b["heading"]):
            continue
        d = block_dims(b["values"], "coffee_table")
        if _complete(d):
            tables.append(d)
    if len(tables) < 2:
        return None
    big, small = sorted(tables[:2], key=lambda d: d["width"] * d["depth"], reverse=True)
    return {
        "width": round(big["width"] + small["width"] * (1 - PAIR_OVERLAP), 1),
        "depth": max(big["depth"], small["depth"]),
        "height": max(big["height"], small["height"]),
    }


def extract_products(html: str, url: str, path_cat: Optional[str], tile_name: str = "") -> list[dict[str, Any]]:
    """All catalog rows of one product page (``[]`` for discontinued pages / non-furniture)."""
    node = product_ld(html)
    if node is None:
        return []
    group_name = clean_name(node.get("name") or tile_name)
    category = resolve_category(group_name, path_cat)
    if not category:
        return []
    image = node.get("image") if isinstance(node.get("image"), str) else ""
    desc = description_text(html)
    blocks = measurement_blocks(desc)

    if node.get("@type") == "Product":
        variants = [node]
        axes: dict[str, str] = {}
    else:
        variants = [v for v in node.get("hasVariant") or [] if isinstance(v, dict) and _price(v)]
        axes = classify_axes(node)
    if not variants:
        return []

    size_axes = [a for a, k in axes.items() if k == "size"]
    chair_axes = [a for a, k in axes.items() if k == "chairs"]
    color_axes = [a for a in (node.get("variesBy") or []) if _COLOR_AXIS.search(a)]

    groups: dict[tuple[str, str], list[dict]] = {}
    for v in variants:
        key = (" / ".join(_prop(v, a) for a in size_axes), " / ".join(_prop(v, a) for a in chair_axes))
        groups.setdefault(key, []).append(v)
    if size_axes:  # "2-seater + 3-seater" bundles duplicate the single pieces: keep the pieces
        single = {k: g for k, g in groups.items() if "+" not in k[0]}
        if single and len(single) < len(groups):
            groups = single
    if category == "chair" and chair_axes:  # a chair is placed one by one: keep the single-chair price
        singles = {k: g for k, g in groups.items() if chair_count(k[1]) == 1}
        if singles:
            groups = singles

    rows: list[dict[str, Any]] = []
    for (size_val, chairs_val), vs in groups.items():
        cheapest = min(vs, key=lambda v: _price(v) or 1e12)
        price = _price(cheapest)
        title = group_name
        if size_val and len({k[0] for k in groups}) > 1:
            title += f" | {clean_name(size_val)}"
        color = ""
        for a in color_axes:
            color = _prop(cheapest, a)
            if color:
                break
        if not color:
            color = _prop(cheapest, "בחר גוון")
        if color and not _has_color(group_name):
            title += f" | גוון {clean_name(color)}"

        cat = category
        if cat == "sofa" and re.fullmatch(r"\s*(?:כורסא|כורסה|כורסת\s+\S+)\s*", size_val or ""):
            cat = "armchair"  # the armchair option of a seating system
        hint = f"{size_val} {_prop(cheapest, 'מידה')}" if size_val else _title_size_hint(group_name)
        dims = pick_dims(blocks, cat, group_name, hint)
        if not _complete(dims):
            td = parse_product_dims(f"{group_name} {size_val}", "")
            for k, v in td.items():
                dims.setdefault(k, v)
        if cat == "table":
            cat = "coffee_table" if dims.get("height", 99) <= 58 else "dining_table"

        # dining sets: table + chairs tucked in
        n_chairs = chair_count(chairs_val) if chairs_val else None
        if cat == "dining_table" and n_chairs is None and re.search(r"פינת\s+אוכל|כולל\s+(?:\S+\s+)?(?:כיסאות|כסאות)", group_name) \
                and not re.search(r"ללא\s+(?:כיסאות|כסאות)", group_name):
            n_chairs = chair_count(group_name) or (4 if any(_CHAIR_HEADING.search(b["heading"]) for b in blocks) else None)
        if cat == "dining_table" and n_chairs and n_chairs > 1:
            table = pick_dims(blocks, cat, group_name, hint, role="table") or dims
            chair = pick_dims(blocks, "chair", group_name, role="chair")
            tw, td_, th = table.get("width"), table.get("depth"), table.get("height")
            if tw and td_ and th:
                ch = chair.get("height") or DEFAULT_CHAIR[2]
                ends = n_chairs >= 6 or bool(table.get("round"))
                dims = {
                    "width": tw + (2 * SET_MARGIN_CM if ends else 0),
                    "depth": td_ + 2 * SET_MARGIN_CM,
                    "height": max(th, ch),
                }
                if table.get("round"):
                    dims["round"] = 1.0
                title += f" | שולחן {int(round(tw))}×{int(round(td_))} + {n_chairs} כיסאות"

        # pairs of coffee tables: both tables, the small one half tucked beside the big one
        if cat == "coffee_table" and _TABLE_PAIR.search(group_name) and not size_val:
            pair = table_pair(blocks)
            if pair:
                dims = pair
                title += " | זוג שולחנות"

        if re.search(r"^(?:\S+\s+){0,2}זוג\s+(?:ארוניות|ארונית|שידות|כורסאות|כורסות)", group_name) and price:
            price = round(price / 2, 2)
            title += " | מחיר ליחידה"

        variant_url = clean_text(cheapest.get("url")) or url
        if len(groups) == 1:
            variant_url = url
        rows.append({
            "url": variant_url,
            "title": title,
            "category": cat,
            "price_ils": price,
            "width_cm": dims.get("width"),
            "depth_cm": dims.get("depth"),
            "height_cm": dims.get("height"),
            "image_url": (cheapest.get("image") if isinstance(cheapest.get("image"), str) else "") or image,
            "store_name": STORE_NAME,
            "round": bool(dims.get("round")),
            # tall cabinets from the wardrobe listings are wardrobes even without "ארון בגדים" in the title
            "wardrobe_confirmed": cat == "wardrobe" and path_cat == "wardrobe",
            "details": spec_text(desc, cat),
        })
    return rows
