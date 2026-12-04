"""Model specs: reading the store description, merging sources, and building cabinets from a spec."""
from __future__ import annotations

import numpy as np

from app.services import model_spec
from app.services.crawler.shw import spec_text
from app.services.procedural import build_model
from app.services.procedural_shw import STORE_NAME, read_look

YAHALOM_TITLE = ("מזנון לסלון, פורניר עץ טבעי בגוון אגוז, מסגרת הבנויה מלוחות עם כיווני סיבים מגוונים, אורך המזנון 180 ס\"מ, "
                 "אזורי אחסון רבים, מסגרת תחתונה מתכת בגוון שחור, דגם 'יהלום'")
YAHALOM_DESC = """class="product attribute description">
שולחן סלון ומזנון לסלון, פורניר עץ טבעי בגוון אגוז
תיאור המזנון
מסגרת בציפוי פורניר עץ בגוון אגוז, החזית מחולקת לפנלים בדוגמאת לוחות עץ בעלי סיבים אנכיים ואופקיים
אזורי אחסון רבים, 2 מגירות ו2 אזורי אחסון סגורים בדלת (מדף אמצעי בכל צד)
מסגרת תחתונה חזקה ויציבה ממתכת בגוון שחור
מידות המזנון
אורך: 180 ס''מ
גובה רגל: 14 ס''מ
תיאור השולחן
בעל 2 מגירות אחסון עמוקות
מידות השולחן
אורך: 120 ס''מ
גובה רגל: 16 ס''מ
אחריות
שנה של אחריות מלאה
לבירורים
073-2221815"""


def test_spec_text_keeps_only_the_rows_piece_and_drops_the_footer():
    tv = spec_text(YAHALOM_DESC, "tv_unit")
    assert "גובה רגל: 14" in tv and "גובה רגל: 16" not in tv
    assert "אחריות" not in tv and "073" not in tv
    table = spec_text(YAHALOM_DESC, "coffee_table")
    assert "גובה רגל: 16" in table and "אזורי אחסון סגורים" not in table


def test_text_spec_reads_layout_base_legs_and_pattern():
    spec = model_spec.text_spec("tv_unit", YAHALOM_TITLE, spec_text(YAHALOM_DESC, "tv_unit"))
    assert spec["base"] == "metal_frame"
    assert spec["leg_height_cm"] == 14
    assert spec["pattern"] == "patchwork"
    assert [s["type"] for s in spec["sections"]] == ["door", "drawers", "door"]
    assert spec["sections"][1]["count"] == 2


def test_merge_later_sources_win_and_bad_values_are_dropped():
    merged = model_spec.merge(
        {"base": "metal_frame", "colors": {"body": "#804020"}},
        {"base": "panel_legs", "shape": "blob", "leg_height_cm": 900, "colors": {"front": "#ABCDEF", "top": "red"}},
    )
    assert merged["base"] == "panel_legs"
    assert "shape" not in merged and "leg_height_cm" not in merged
    assert merged["colors"] == {"body": "#804020", "front": "#abcdef"}


def test_curated_specs_are_keyed_by_url_without_query():
    assert model_spec.url_key("https://www.shw.co.il/Buffet-Yahalom/?a=1") == "www.shw.co.il/buffet-yahalom"
    model_spec.reload_curated()
    assert model_spec.curated_for("https://www.shw.co.il/buffet-yahalom?x=2").get("shape") == "rounded_ends"


def test_species_beats_natural_for_the_wood_tone():
    look = read_look(YAHALOM_TITLE, (200, 200, 200))
    assert look.wood == read_look("פורניר בגוון אגוז", (200, 200, 200)).wood  # walnut, not "natural" beige
    assert look.metal[0] < 60  # black metal base


def test_case_built_from_spec_fills_its_box_and_stands_on_legs():
    details = spec_text(YAHALOM_DESC, "tv_unit")
    for spec in ({}, {"shape": "rounded_ends", "corner_radius_cm": 12}, {"base": "panel_legs"}, {"base": "metal_legs", "leg_style": "splayed"}):
        scene = build_model("tv_unit", 180, 45, 50, None, YAHALOM_TITLE, 7, STORE_NAME, details, spec)
        ext = scene.extents
        assert np.allclose(ext, [1.8, 0.5, 0.45], atol=0.012), (spec, ext)
        assert abs(scene.bounds[0][1]) < 1e-6
