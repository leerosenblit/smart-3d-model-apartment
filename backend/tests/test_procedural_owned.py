"""Hand-modelled meshes for the household's own purchases: dispatch by title and exact real-world size."""
import pytest

from app.services.procedural import build_model
from app.services.procedural_owned import SPECIAL, special_builder

# (category, w, d, h cm, title) -> every owned piece must be built by its dedicated builder, at its stated size
OWNED = [
    ("sofa", 217, 155, 78, "ספה פינתית נפתחת עם שזלונג – אפור כהה"),
    ("decor", 156, 233, 1.2, "שטיח פרסי וינטג׳ 156×233 ס״מ"),
    ("appliance", 145, 6, 84, "טלוויזיה 65 אינץ׳ לתלייה על הקיר"),
    ("appliance", 26, 11, 39, "קונסולת Sony PlayStation 5 (PS5)"),
    ("appliance", 85, 7.5, 5.8, "סאונדבר Samsung שחור מט"),
    ("decor", 42, 30, 45, "זר פמפס מיובש בעציץ לבן כפרי"),
    ("decor", 28, 28, 35, "זר סטטיס סגול מיובש בכד סיבי ים"),
    ("decor", 25, 25, 55, "בקבוק בירה חום עם גיפסנית מיובשת"),
    ("decor", 40, 35, 58, "כד טרקוטה מחורץ עם דליות לבנות"),
    ("decor", 25, 12, 95, "מתלה מקרמה לקיר עם פוטוס"),
    ("decor", 30, 25, 42, "בקבוק פומי עם זר פרחים מיובשים"),
    ("storage", 60, 28, 130, "ארון נעליים לבן צר 3 תאים עם מדף עליון פתוח"),
    ("decor", 60, 5, 60, "מראה שמש ראטן בוהו 60 ס״מ"),
    ("decor", 55, 55, 68, "דקל פרלור בעציץ לבן מבריק"),
]


@pytest.mark.parametrize("category,w,d,h,title", OWNED)
def test_owned_piece_has_a_dedicated_builder(category, w, d, h, title):
    assert special_builder(title, category) is not None


@pytest.mark.parametrize("category,w,d,h,title", OWNED)
def test_owned_piece_measures_its_real_size_and_rests_on_the_floor(category, w, d, h, title):
    scene = build_model(category, w, d, h, None, title, seed=1)
    lo, hi = scene.bounds
    size = [(hi[0] - lo[0]) * 100, (hi[1] - lo[1]) * 100, (hi[2] - lo[2]) * 100]
    for got, want in zip(size, (w, h, d)):
        assert abs(got - want) <= max(1.0, want * 0.04), (title, size)
    assert abs(lo[1]) < 1e-6  # flush on the floor plane
    glb = scene.export(file_type="glb")
    assert glb[:4] == b"glTF"


def test_decor_pieces_are_separate_assets():
    """Seven independent products: each title maps to a different builder, nothing is grouped into one mesh."""
    decor_titles = [t for c, _w, _d, _h, t in OWNED if c == "decor" and "שטיח" not in t]
    builders = {special_builder(t, "decor") for t in decor_titles}
    assert len(builders) == len(decor_titles)


def test_a_bed_with_a_mattress_is_not_turned_into_a_mattress():
    assert special_builder("מיטה זוגית עם מזרן", "bed") is None


def test_every_pattern_names_the_categories_it_applies_to():
    for pattern, cats, builder in SPECIAL:
        assert pattern and cats and callable(builder)


# personal pieces only a household owns: modelled for the owned product, never for a catalog look-alike
PERSONAL = [
    ("decor", 45, 40, 160, "מראת עמידה קשתית במסגרת מתכת שחורה עם רגל תמיכה"),
    ("other", 42, 15, 108, "גיטרה אקוסטית שחורה בתיק נשיאה רך Fender"),
    ("other", 38, 34, 58, "סל כביסה מתקפל מקנבס DELUXE LAUNDRY SERVICE על מעמד X שחור"),
    ("decor", 65, 18, 18, "מדף קיר מעץ אורן טבעי עם זוויות תמיכה 65 ס״מ"),
    ("decor", 32, 12, 38, "מדף קשת ראטן בוהו עם 4 ווים"),
    ("storage", 41, 41, 48, "שידת לילה 2 מגירות – מסגרת אלון טבעי וחזיתות לבנות 41×41"),
    ("bed", 123, 190, 34, "מיטת במה נמוכה לבנה מיטה וחצי 123×190 עם מזרן"),
]


@pytest.mark.parametrize("category,w,d,h,title", PERSONAL)
def test_personal_piece_is_its_own_asset_at_its_real_size(category, w, d, h, title):
    assert special_builder(title, category, owned=True) is not None
    assert special_builder(title, category) is None  # a store product with a similar title keeps the catalog builders
    scene = build_model(category, w, d, h, title=title, store="רכישה פרטית")
    assert scene.bounds[0][1] == pytest.approx(0.0, abs=1e-6)
    assert [round(float(x) * 100, 1) for x in scene.extents] == [w, h, d]


def test_personal_pieces_each_get_a_different_builder():
    builders = {special_builder(t, c, owned=True) for c, _w, _d, _h, t in PERSONAL}
    assert len(builders) == len(PERSONAL)
