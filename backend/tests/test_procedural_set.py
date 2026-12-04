"""The procedural modeller builds a whole seating set (sofa + 2 armchairs + coffee table) from one product."""
from app.services.procedural import build_model

TITLE = "מערכת ישיבה אלומיניום דגם Capri PLAYA – ספה תלת-מושבית, 2 כורסאות ושולחן קפה"


def test_seating_set_title_builds_a_group_filling_the_footprint():
    scene = build_model("sofa", 244, 155, 74, None, TITLE, seed=1)
    lo, hi = scene.bounds
    assert abs((hi[0] - lo[0]) - 2.44) < 0.1 and abs((hi[2] - lo[2]) - 1.55) < 0.1
    assert abs(lo[1]) < 1e-6 and hi[1] <= 0.82
    assert len(scene.geometry) > 25  # several pieces, not one sofa


def test_plain_sofa_title_is_still_a_single_sofa():
    single = build_model("sofa", 220, 92, 82, None, "ספה תלת מושבית", seed=1)
    group = build_model("sofa", 244, 155, 74, None, TITLE, seed=1)
    assert len(group.geometry) > 2 * len(single.geometry)
