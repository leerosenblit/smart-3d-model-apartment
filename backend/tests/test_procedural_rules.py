"""Desks and fridges are built from what the product says (title, description, photo spec), in every store."""
import numpy as np
import pytest

from app.services import model_spec
from app.services.crawler.common import normalize_dims
from app.services.crawler.stores import _NOT_TOP_FREEZER_RE, citydeal_dims
from app.services.procedural import build_model
from app.services.procedural_owned import special_builder
from app.services.procedural_rules import desk_text_spec, fridge_text_spec

RUBY_TITLE = "שולחן עבודה, כתיבה, גוון לבן עדין וקלאסי, כולל יחידת אחסון ומגירה,, דגם 'רובי'"
RUBY_DETAILS = """שולחן עבודה, כתיבה, גוון לבן עדין וקלאסי, כולל יחידת אחסון ומגירה, משלוח חינם!, דגם 'רובי'
תיאור
מסגרת השולחן ממתכת בגוון לבן, פלטת השולחן גם היא בגוון לבן עדין וקלאסי
יחידת אחסון (בצידו השמאלי של השולחן) הכוללת מגירה ושני מדפים סגורים בדלת לאחסון נוח
המגירות תמיד בצד שמאל
מידות
אורך כללי: 120 ס''מ
גובה מסתור צניעות: 24 ס''מ
מידות היחידה הסגורה
עומק: 43.8 ס''מ
גובה מדף: 23.2 ס''מ
רוחב: 36.6 ס''מ"""


def _size_cm(scene):
    lo, hi = scene.bounds
    return (hi - lo) * 100, lo


# ----------------------------------------------------------------------------- desks

def test_desk_description_gives_the_storage_unit_frame_and_panel():
    spec = desk_text_spec(RUBY_TITLE, RUBY_DETAILS, 76)
    assert spec["storage"] == [{"side": "left", "width_cm": 36.6,
                                "sections": [{"type": "drawers", "count": 1}, {"type": "door", "count": 1}]}]
    assert spec["modesty_panel_cm"] == 24
    assert spec["base"] == "metal_frame"
    assert spec["colors"]["base"] == spec["colors"]["top"]  # white frame, white top


@pytest.mark.parametrize("title,key,value", [
    ("LAGKAPTEN / ALEX שולחן כתיבה - לבן", "storage", [{"side": "right", "sections": [{"type": "drawers", "count": 5}]}]),
    ("LAGKAPTEN / ADILS שולחן כתיבה - לבן", "base", "metal_legs"),
    ("LINNMON / SPÄND שולחן כתיבה - לבן", "base", "metal_frame"),
    ("שולחן מחשב עבודה פרקטי כולל מדף תחתון מעץ בשילוב מתכת", "lower_shelf", True),
    ("שולחן כתיבה פינתי ברוחב 120 ס''מ בגוון אלון", "corner", True),
    ("שולחן עבודה חשמלי מתכוונן לגובה", "base", "adjustable"),
    ("שולחן עבודה ווד - עם רגלי עץ ואחסון פתוח", "storage", [{"side": "right", "sections": [{"type": "open", "count": 1}]}]),
])
def test_desk_title_words(title, key, value):
    assert desk_text_spec(title, "", 75)[key] == value


def test_desk_chair_set_reads_only_the_desk_words():
    spec = desk_text_spec("שולחן עבודה עם מגירה וכיסא מחשב עם רגלי מתכת", "", 75)
    assert spec.get("desk_drawer") is True and "base" not in spec


@pytest.mark.parametrize("title,details,size", [
    (RUBY_TITLE, RUBY_DETAILS, (120, 48, 76)),
    ("LAGKAPTEN / ALEX שולחן כתיבה - לבן", "", (140, 60, 73)),
    ("שולחן כתיבה פינתי בגוון אלון", "", (160, 100, 75)),
    ("שולחן כתיבה עם 2 מגירות וספריה", "", (117, 50, 143)),
    ("שולחן עבודה חשמלי מתכוונן לגובה", "", (140, 70, 72)),
])
def test_desk_fills_its_box_and_stands_on_the_floor(title, details, size):
    scene = build_model("desk", *size, None, title, 7, "", details)
    got, lo = _size_cm(scene)
    assert np.allclose(got, (size[0], size[2], size[1]), atol=1.2), got
    assert abs(lo[1]) < 1e-6


def test_desk_storage_unit_stands_on_the_side_the_description_names():
    scene = build_model("desk", 120, 48, 76, None, RUBY_TITLE, 7, "שמרת הזורע", RUBY_DETAILS)
    below = [g for g in scene.dump() if g.bounds[1][1] < 0.70]  # everything under the top
    left = sum(g.volume for g in below if g.centroid[0] < 0)
    right = sum(g.volume for g in below if g.centroid[0] > 0)
    assert left > 3 * right


# ----------------------------------------------------------------------------- fridges

@pytest.mark.parametrize("title,layout,finish", [
    ("מקרר מקפיא עליון Sharp SJ-S430-SS5 בנפח 315 ליטר NO FROST", "top_freezer", "steel"),
    ("מקרר 2 דלתות מקפיא עליון 530 ליטר Samsung RT53DG7A64B1 נירוסטה מושחרת", "top_freezer", "dark_steel"),
    ("Sharp SJ-GTR820G-WH מקרר מקפיא עליון שארפ 601 ליטר זכוכית לבנה", "top_freezer", "glass_white"),
    ("מקרר Samsung RT48CB6626BK בנפח 470 ליטר מקפיא עליון", "top_freezer", "black"),
    ("מקרר מקפיא עליון Sharp דגם SJ-3760W יבואן רשמי", "top_freezer", "white"),
    ("מקרר 2 דלתות שארפ Sharp SJ-GTR760S-DS סילבר מושחר 558 ליטר", "top_freezer", "dark_steel"),
    ("מקרר מקפיא תחתון 442 ליטר", "bottom_freezer", None),
    ("מקרר Side by Side 617 ליטר נירוסטה", "side_by_side", "steel"),
    ("מקרר 4 דלתות 470 ליטר", "four_door", None),
])
def test_fridge_title_gives_layout_and_finish(title, layout, finish):
    spec = fridge_text_spec(title)
    assert spec.get("fridge_layout") == layout
    assert spec.get("finish") == finish


def test_fridge_freezer_share_from_the_volumes():
    assert fridge_text_spec("מקרר", "תא קירור / תא הקפאה | 292 ליטר / 138 ליטר")["freezer_frac"] == pytest.approx(0.321, abs=0.001)


@pytest.mark.parametrize("title", [
    "מקרר מקפיא עליון Sharp SJ-S430-SS5", "מקרר מקפיא תחתון Samsung", "מקרר Side by Side LG", "מקרר 4 דלתות", "מקרר משרדי"])
def test_fridge_fills_its_box(title):
    scene = build_model("appliance", 61, 67.2, 176.7, None, title, 3, "סיטי דיל")
    got, lo = _size_cm(scene)
    assert np.allclose(got, (61, 176.7, 67.2), atol=1.2), got
    assert abs(lo[1]) < 1e-6


def test_store_fridges_do_not_use_the_household_fridge_builder():
    assert special_builder("מקרר מקפיא עליון Sharp", "appliance") is None
    assert special_builder("מקרר מקפיא עליון Sharp", "appliance", owned=True) is not None


def test_spec_keeps_desk_and_fridge_keys_and_drops_bad_ones():
    spec = model_spec.clean({"storage": [{"side": "left", "width_cm": 36, "sections": [{"type": "drawers", "count": 2}]},
                                         {"side": "middle"}],
                             "modesty_panel_cm": 24, "hutch": True, "corner": "yes",
                             "fridge_layout": "top_freezer", "finish": "gold", "freezer_frac": 0.3})
    assert spec == {"storage": [{"side": "left", "width_cm": 36.0, "sections": [{"type": "drawers", "count": 2}]}],
                    "modesty_panel_cm": 24.0, "hutch": True, "fridge_layout": "top_freezer", "freezer_frac": 0.3}


# ----------------------------------------------------------------------------- the fridge catalogue

def test_appliance_width_and_depth_are_kept_as_the_store_gives_them():
    assert normalize_dims("appliance", 61, 67.2, 176.7) == (61, 67.2, 176.7)
    assert normalize_dims("sofa", 90, 200, 80) == (200, 90, 80)


@pytest.mark.parametrize("page,want", [
    ("<p>רוחב: 70</p><p>עומק: 72</p><p>גובה: 177.</p>", (70, 72, 177)),
    ("<td>רוחב המקרר</td><td>70 ס״מ</td><td>גובה כולל ציר</td><td>178.5 ס״מ</td><td>עומק כולל ידית</td><td>67.2 ס״מ</td>",
     (70, 67.2, 178.5)),
    ("<div>61 ס״מ</div><div>רוחב</div><div>176.7 ס״מ</div><div>גובה</div><div>67.2 ס״מ</div><div>עומק כולל ידיות</div>",
     (61, 67.2, 176.7)),
    ("<li>גובה 186</li><li>רוחב 83.1</li><li>עומק 75.7</li><li>עומק גוף: 65.7 ס\"מ</li><li>עומק כולל ידיות: 80 ס\"מ</li>",
     (83.1, 75.7, 186)),
    ("<td>רוחב × גובה × עומק</td><td>70 × 168 × 72.6</td><td>ס״מ</td>", (70, 72.6, 168)),
])
def test_citydeal_sizes_in_every_layout(page, want):
    menu = '<a href="/c">מקרר רוחב 120 סמ</a><span>רוחב המקרר</span><span>61-70 ס״מ</span>'
    got = citydeal_dims(menu + page)
    assert (got["width"], got["depth"], got["height"]) == want


@pytest.mark.parametrize("title,ok", [
    ("מקרר 2 דלתות שארפ Sharp SJ-GTR760S-DS סילבר מושחר 558 ליטר", True),
    ("מקרר 4 דלתות Samsung 600 ליטר", False),
    ("מקרר מקפיא תחתון Sharp", False),
    ("מקרר Samsung Side By Side", False),
    ("מקרר מקפיא עליון Samsung אלומיניום", True),
])
def test_citydeal_keeps_only_two_door_top_freezers(title, ok):
    assert (_NOT_TOP_FREEZER_RE.search(title) is None) == ok


@pytest.mark.parametrize("title, light", [
    ("תנור בנוי טורבו 8 תוכניות זכוכית לבנה", True),
    ("תנור בנוי 72 ליטר", False),
    ("תנור בנוי נירוסטה 70 ליטר", True),
])
def test_built_in_oven_front_takes_the_finish_the_title_names(title, light):
    scene = build_model("appliance", 59.5, 55, 59.5, None, title, 1, "ACE", "", None, None)
    # the glass front: the full-width, full-height thin panel at the front
    fronts = [g for g in scene.dump() if g.extents[0] > 0.58 and g.extents[1] > 0.58 and g.extents[2] < 0.02]
    assert fronts
    rgb = np.asarray(fronts[0].visual.face_colors)[:, :3].mean()
    assert (rgb > 150) == light
