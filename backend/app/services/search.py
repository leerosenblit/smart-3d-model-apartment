"""Catalog text search and colour filter (SQL clauses over Product.title / store / category).

Search is word-based: every word of the query must match (in any order), and each word also matches its
common Hebrew forms - construct state and plural (שידת / שידה / שידות), a one-letter prefix (לאיפור, הספה,
וכיסא) and spelling variants (כסא / כיסא, כורסא / כורסה). A word can also match a category by its Hebrew
label ("שידות" finds storage items).
"""
from __future__ import annotations

import re
from typing import Any

from sqlalchemy import and_, case, or_

from ..models import Product

# same Hebrew labels the UI shows (frontend/src/utils/labels.ts) plus everyday words for each category
CATEGORY_WORDS: dict[str, list[str]] = {
    "sofa": ["ספה", "ספות", "סלון", "ספת"],
    "armchair": ["כורסא", "כורסה", "כורסאות", "כורסת", "ריקליינר"],
    "tv_unit": ["מזנון", "מזנונים", "טלוויזיה"],
    "coffee_table": ["שולחן סלון", "שולחנות סלון", "שולחן קפה"],
    "dining_table": ["שולחן אוכל", "פינת אוכל", "פינות אוכל"],
    "chair": ["כיסא", "כסא", "כיסאות", "כסאות", "שרפרף"],
    "bed": ["מיטה", "מיטות", "מזרן", "מזרנים"],
    "wardrobe": ["ארון בגדים", "ארונות בגדים", "ארון", "ארונות"],
    "storage": ["שידה", "שידות", "אחסון", "קומודה", "כוננית"],
    "desk": ["שולחן עבודה", "שולחן כתיבה", "שולחנות עבודה"],
    "appliance": ["מכשיר", "מכשירי חשמל", "מוצרי חשמל"],
    "lighting": ["מנורה", "מנורות", "תאורה"],
    "decor": ["עיצוב", "דקור", "שטיח", "מראה"],
}

# spelling variants that a stem cannot bridge
_SYNONYMS: list[set[str]] = [
    {"כסא", "כיסא", "כסאות", "כיסאות"},
    {"כורסא", "כורסה", "כורסת", "כורסאות", "כורסות"},
    {"ספה", "ספת", "ספות"},
    {"טלוויזיה", "טלויזיה", "טלוויזיות", "tv"},
    {"מזרן", "מזרון", "מזרנים", "מזרונים"},
    {"אפור", "אפורה", "grey", "gray"},
    {"לבן", "לבנה", "white"},
    {"שחור", "שחורה", "black"},
]

_STOP = {"של", "עם", "את", "או", "גם", "ו", "ה", "ל", "ב"}
_PREFIXES = "והלב"  # one-letter prefixes safe to strip (ש/מ/כ start too many real words)
_SUFFIXES = ("יות", "ות", "ים", "ית", "ת", "ה")


def word_forms(word: str) -> set[str]:
    """LIKE fragments that should count as this word (the shortest safe stem plus spelling variants)."""
    w = word.lower().strip("\"'׳״.,:;!?()[]-–")
    if not w:
        return set()
    forms = {w}
    for group in _SYNONYMS:
        if w in group:
            forms |= group
    if re.fullmatch(r"[א-ת]+", w):
        bases = {w}
        if w[0] in _PREFIXES and (len(w) >= 5 or any(w[1:] in g for g in _SYNONYMS)):
            bases.add(w[1:])  # לאיפור -> איפור, הספה -> ספה
        # stem the prefix-less form when there is one ("הספה" -> "ספה", not "הספ")
        for b in list(bases - {w} if len(bases) > 1 else bases):
            for group in _SYNONYMS:
                if b in group:
                    forms |= group
            suf = next((x for x in _SUFFIXES if b.endswith(x)), None)
            if suf and len(b) - len(suf) >= 3:
                bases.add(b[: -len(suf)])  # שידת / שידות -> שיד, מיטות -> מיט
        forms |= bases
    # the shortest form already matches the longer ones that contain it
    return {f for f in forms if not any(o != f and o in f for o in forms)}


def tokenize(query: str) -> list[str]:
    return [t for t in re.split(r"[\s,/|+]+", query.strip()) if t and t.lower() not in _STOP]


def _category_hits(forms: set[str]) -> list[str]:
    hits = []
    for cat, words in CATEGORY_WORDS.items():
        if any(f in w for f in forms for w in words):
            hits.append(cat)
    return hits


def search_clause(query: str) -> Any:
    """AND over the words of the query; each word = OR over its forms in title / store, or its category."""
    parts = []
    for tok in tokenize(query):
        forms = word_forms(tok)
        if not forms:
            continue
        ors = [Product.title.ilike(f"%{f}%") for f in forms] + [Product.store_name.ilike(f"%{f}%") for f in forms]
        cats = _category_hits(forms) if len(tok) >= 3 else []
        if cats:
            ors.append(Product.category.in_(cats))
        parts.append(or_(*ors))
    return and_(*parts) if parts else None


def relevance_order(query: str) -> Any:
    """Exact phrase in the title first, then titles containing every word literally, then the rest."""
    q = query.strip()
    words = tokenize(q)
    literal = and_(*[Product.title.ilike(f"%{w}%") for w in words]) if words else None
    whens = [(Product.title.ilike(f"%{q}%"), 0)]
    if literal is not None:
        whens.append((literal, 1))
    return case(*whens, else_=2)


# --------------------------------------------------------------------------- colours

COLOR_WORDS: dict[str, list[str]] = {
    "white": ["לבן", "לבנה", "לבנים", "white"],
    "black": ["שחור", "שחורה", "שחורים", "black"],
    "grey": ["אפור", "אפורה", "אפורים", "אנתרציט", "גרפיט", "פחם", "grey", "gray", "anthracite"],
    "beige": ["בז'", "בז׳", "בז ", "שמנת", "קרם", "שנהב", "חול", "טאופ", "beige", "cream", "ivory", "taupe"],
    "brown": ["חום", "חומה", "חומים", "אגוז", "וונגה", "מוקה", "שוקולד", "קאמל", "קוניאק", "brown", "walnut"],
    "wood": ["אלון", "עץ טבעי", "גוון עץ", "בגוון עץ", "טבעי", "אשור", "oak", "natural", "birch", "pine"],
    "blue": ["כחול", "כחולה", "תכלת", "נייבי", "טורקיז", "פטרול", "blue", "navy"],
    "green": ["ירוק", "ירוקה", "זית", "מרווה", "מנטה", "green", "olive", "sage"],
    "red": ["אדום", "אדומה", "בורדו", "red", "burgundy"],
    "pink": ["ורוד", "ורודה", "pink", "blush"],
    "yellow": ["צהוב", "צהובה", "חרדל", "yellow", "mustard"],
    "orange": ["כתום", "כתומה", "טרקוטה", "orange", "terracotta"],
    "gold": ["זהב", "פליז", "נחושת", "gold", "brass", "copper"],
}


def color_clause(color: str) -> Any:
    words = COLOR_WORDS.get(color)
    if not words:
        return None
    return or_(*[Product.title.ilike(f"%{w}%") for w in words])
