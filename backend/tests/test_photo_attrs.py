"""Offline photo readers: training maths, confidence cuts, turning answers into spec keys, and words beating photos.

These tests never need the CLIP model files: heads and embeddings are synthetic.
"""
import numpy as np
import pytest
from PIL import Image

from app.services import photo_attrs as pa
from app.services.procedural import build_model


def _unit(v):
    v = np.asarray(v, dtype=np.float32)
    return v / np.linalg.norm(v)


def test_probe_learns_two_separable_groups():
    rng = np.random.default_rng(0)
    a = rng.normal(0, 0.05, (30, 16)) + np.eye(16)[0]
    b = rng.normal(0, 0.05, (30, 16)) + np.eye(16)[1]
    X = np.concatenate([a, b])
    X /= np.linalg.norm(X, axis=1, keepdims=True)
    y = np.array([0] * 30 + [1] * 30)
    W, bias = pa.fit_probe(X, y, 2)
    pred = (10 * X @ W.T + bias).argmax(1)
    assert (pred == y).mean() == 1.0


def test_threshold_is_the_lowest_cut_that_reaches_the_precision():
    conf = np.array([0.95, 0.9, 0.85, 0.8, 0.7, 0.6, 0.55, 0.52])
    correct = np.array([1, 1, 1, 1, 1, 0, 0, 1], dtype=bool)
    assert pa.pick_threshold(conf, correct, target=0.9, min_coverage=0.1) == 0.61  # 0.60 would keep a wrong answer
    assert pa.pick_threshold(conf, np.zeros(8, dtype=bool)) is None


def test_halves_reader_finds_the_side_with_the_cabinet():
    unit, leg = _unit([1, 0, 0]), _unit([0, 1, 0])
    head = {"method": "halves", "classes": ["left", "right"], "protos": [unit.tolist(), leg.tolist()], "scale": 60.0}
    emb = {"full": _unit([1, 1, 0]), "left": _unit([0.9, 0.1, 0.2]), "right": _unit([0.1, 0.9, 0.2])}
    side, conf = pa.predict(head, emb)
    assert side == "left" and conf > 0.9


def test_answers_below_the_threshold_are_dropped(monkeypatch):
    protos = [_unit([1, 0]).tolist(), _unit([0, 1]).tolist()]
    fake = {"attrs": {
        "storage": {"kind": "desk", "enabled": True, "method": "zero_shot", "classes": ["unit", "none"], "protos": protos,
                    "scale": 100.0, "threshold": 0.9},
        "base": {"kind": "desk", "enabled": False, "method": "zero_shot", "classes": ["metal_legs", "wood_legs"],
                 "protos": protos, "scale": 100.0, "threshold": 0.5},
    }}
    monkeypatch.setattr(pa, "heads", lambda: fake)
    sure = pa.answers("desk", {"full": _unit([1, 0.01])})
    assert set(sure) == {"storage"} and sure["storage"][0] == "unit"  # disabled heads never answer
    assert pa.answers("desk", {"full": _unit([1, 1])}) == {}  # 50/50: not confident


def test_answers_become_spec_keys():
    spec = pa.to_spec("desk", {"storage": ("unit", 0.95), "storage_side": ("left", 0.93), "base": ("metal_frame", 0.9)})
    assert spec == {"base": "metal_frame", "storage_side": "left",
                    "storage": [{"side": "left", "sections": [{"type": "drawers", "count": 3}]}]}
    assert pa.to_spec("desk", {"storage_side": ("right", 0.6)}) == {"storage_side": "right"}  # no unit claimed
    assert pa.to_spec("fridge", {"finish": ("black", 0.97)}) == {"finish": "black"}


def test_square_crops_keep_the_whole_product():
    img = Image.new("RGB", (320, 160), (255, 255, 255))
    img.paste((40, 40, 40), (20, 60, 300, 120))  # a wide dark product on white
    c = pa.crops(img)
    assert set(c) == {"full", "left", "right"}
    assert all(v.shape == (3, 224, 224) for v in c.values())


def test_photo_fills_what_the_words_leave_out_but_never_overrides_them():
    photo = {"storage": [{"side": "left", "sections": [{"type": "drawers", "count": 3}]}], "base": "wood_legs"}
    plain = build_model("desk", 120, 60, 75, None, "שולחן כתיבה יובל לבן", 3, "ACE", "", None, photo)
    words = build_model("desk", 120, 60, 75, None, "LAGKAPTEN / ADILS שולחן כתיבה - לבן", 3, "IKEA", "", None, photo)

    def left_mass(scene):
        parts = [g for g in scene.dump() if g.bounds[1][1] < 0.7]
        return sum(g.volume for g in parts if g.centroid[0] < 0), sum(g.volume for g in parts if g.centroid[0] > 0)

    left, right = left_mass(plain)
    assert left > 3 * right  # the photo's drawer unit stands on the left
    l2, r2 = left_mass(words)
    assert l2 == pytest.approx(r2, rel=0.2)  # "/ ADILS" names legs for both ends: the photo's unit is not added


def test_reader_is_off_without_the_model(monkeypatch):
    monkeypatch.setattr(pa, "available", lambda: False)
    assert pa.read("desk", "שולחן", Image.new("RGB", (64, 64))) == {}
    assert pa.read("sofa", "ספה", Image.new("RGB", (64, 64))) == {}


def test_presence_reader_says_unit_when_one_half_shows_a_cabinet():
    unit, leg = _unit([1, 0, 0]), _unit([0, 1, 0])
    head = {"method": "presence", "classes": ["unit", "none"], "protos": [unit.tolist(), leg.tolist()],
            "scale": 400.0, "cut": 0.1}
    cabinet = {"full": _unit([1, 1, 0]), "left": _unit([0.9, 0.1, 0.2]), "right": _unit([0.1, 0.9, 0.2])}
    legs = {"full": _unit([0, 1, 0]), "left": _unit([0.1, 0.9, 0.2]), "right": _unit([0.1, 0.9, 0.2])}
    assert pa.predict(head, cabinet)[0] == "unit"
    assert pa.predict(head, legs)[0] == "none"


def test_a_head_only_gives_the_answers_it_is_trusted_with(monkeypatch):
    unit, leg = _unit([1, 0, 0]), _unit([0, 1, 0])
    head = {"kind": "desk", "enabled": True, "method": "presence", "classes": ["unit", "none"], "answers": ["unit"],
            "protos": [unit.tolist(), leg.tolist()], "scale": 400.0, "cut": 0.1, "threshold": 0.5}
    monkeypatch.setattr(pa, "heads", lambda: {"attrs": {"storage": head}})
    legs = {"full": _unit([0, 1, 0]), "left": _unit([0.1, 0.9, 0.2]), "right": _unit([0.1, 0.9, 0.2])}
    assert pa.answers("desk", legs) == {}  # "none" measured below the target: never said


def _mass_left_right(scene):
    parts = [g for g in scene.dump() if g.bounds[1][1] < 0.7]
    return sum(g.volume for g in parts if g.centroid[0] < 0), sum(g.volume for g in parts if g.centroid[0] > 0)


def test_photo_places_a_unit_the_words_name_but_do_not_place():
    named = "שולחן כתיבה עם שידה לבן"
    left, right = _mass_left_right(build_model("desk", 120, 60, 75, None, named, 3, "ACE", "", None, {"storage_side": "left"}))
    assert left > 3 * right
    left, right = _mass_left_right(build_model("desk", 120, 60, 75, None, named, 3, "ACE", "", None, None))
    assert right > 3 * left  # nothing says where: the fallback side


def test_photo_side_never_moves_a_unit_the_words_place():
    placed = "שולחן כתיבה עם מגירות בצד ימין לבן"
    left, right = _mass_left_right(build_model("desk", 120, 60, 75, None, placed, 3, "ACE", "", None, {"storage_side": "left"}))
    assert right > 3 * left


def test_a_reader_is_kept_only_when_it_fixes_more_models_than_it_breaks():
    from scripts.train_photo_attrs import check_on_eye

    unit, leg = _unit([1, 0, 0]), _unit([0, 1, 0])
    cabinet = {"full": unit, "left": _unit([0.9, 0.1, 0.2]), "right": _unit([0.1, 0.9, 0.2])}
    emb = {i: cabinet for i in range(10)}  # the reader says "unit" for every photo

    def head():
        return {"enabled": True, "method": "presence", "classes": ["unit", "none"], "answers": ["unit"],
                "protos": [unit.tolist(), leg.tolist()], "scale": 400.0, "cut": 0.1, "threshold": 0.5}

    fallback = {i: "none" for i in range(10)}
    mostly_units = {i: {"storage": "unit" if i < 7 else "none", "set": "test"} for i in range(10)}
    h = head()
    check_on_eye("storage", h, mostly_units, emb, fallback, [])
    assert h["enabled"] and h["eye_check"]["fixed"] == 7 and h["eye_check"]["broken"] == 3
    mostly_plain = {i: {"storage": "unit" if i < 3 else "none", "set": "test"} for i in range(10)}
    h = head()
    check_on_eye("storage", h, mostly_plain, emb, fallback, [])
    assert not h["enabled"]  # worse than drawing no unit at all
    words_decide = {i: None for i in range(10)}
    h = head()
    check_on_eye("storage", h, mostly_units, emb, words_decide, [])
    assert not h["enabled"]  # nothing to measure where the photo would be used: not kept
