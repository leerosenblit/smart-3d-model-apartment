"""Train the offline photo readers (app/services/photo_attrs.py) on the catalogue and measure them.

    python -m scripts.train_photo_attrs --download     # fetch CLIP ViT-B/16 (ONNX) into storage/ml/ once (~410 MB)
    python -m scripts.train_photo_attrs                # embed photos, train, evaluate, write data/photo_attrs.json
    python -m scripts.train_photo_attrs --apply        # also store each desk / fridge's photo answers on the product

Labels come from the products themselves: a photo is a training example for a question only when the product's own
title / description already answers it (see the label functions below). Each question is scored by 5-fold cross
validation for a zero-shot reader and (when there are enough labels) a trained probe; the better one is kept, with
the lowest confidence cut that keeps its measured precision >= photo_attrs.TARGET_PRECISION. A question that cannot
reach that precision is written disabled and never used. A question that can be checked on photos checked by eye
(data/photo_labels.json) is then kept only if it is better than nothing there: on products whose words are silent,
its answers must fix more models than they break, compared with what the modeller does without them.

Words-only labels come mostly from IKEA and Shomrat, whose studio photos look nothing like ACE / Home Center room
shots: a probe trained on them learned the store, not the furniture. So whether a desk has a storage unit is read
without training ("presence", see photo_attrs) and its cut is tuned and tested on desk photos checked by eye
(data/photo_labels.json: a 'tune' half and a held-out 'test' half).
"""
from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Optional

import httpx
import numpy as np
from PIL import Image, ImageOps
from sqlmodel import Session, select

from app.db import get_engine, init_db
from app.models import Product
from app.services import photo_attrs as pa
from app.services import thumbs
from app.services.procedural_rules import (_LEFT, _RIGHT, _sentence_with, _UNIT, desk_text_spec, desk_words_decide_storage,
                                           fridge_fallback_layout, fridge_text_spec)

CACHE = "embeddings.npz"
SEED = 7


# ----------------------------------------------------------------------------- labels from the product's own words

_STORAGE_WORDS = re.compile(r"מגיר|ארונית|כוננית|מדף|מדפים|אחסון|ספרי|שידה|drawer|ALEX|MICKE|MALM|HEMNES", re.I)
_LEG_NAMES = re.compile(r"\b(?:ADILS|OLOV|KRILLE|SPÄND|MITTBACK|TILLSLAG|DALSHULT|FINNVARD|LERBERG)\b", re.I)


def label_desk(p: Product) -> dict[str, str]:
    head = p.title.split("|")[0]
    details = p.details or ""
    spec = desk_text_spec(p.title, details, p.height_cm)
    out: dict[str, str] = {}
    words = f"{head}\n{details}"
    if spec.get("storage"):
        out["storage"] = "unit"
        line = _sentence_with(details, _UNIT) or head
        if re.search(_LEFT, line + " " + _sentence_with(details, r"תמיד\s+בצד"), re.I):
            out["storage_side"] = "left"
        elif re.search(_RIGHT, line, re.I):
            out["storage_side"] = "right"
    elif not _STORAGE_WORDS.search(words) and (_LEG_NAMES.search(head) or (len(details) > 200 and spec.get("base"))):
        out["storage"] = "none"  # a legs-only IKEA combination, or a full description that names no storage
    if spec.get("base") in pa.ATTR_BY_NAME["base"].classes:
        out["base"] = spec["base"]
    return out


def label_fridge(p: Product) -> dict[str, str]:
    spec = fridge_text_spec(p.title, p.details or "")
    return {k: spec[k] for k in ("fridge_layout", "finish") if spec.get(k)}


# ----------------------------------------------------------------------------- data

def download() -> None:
    d = pa.model_dir()
    for rel in pa.MODEL_FILES.values():
        dest = d / rel
        if dest.exists() and dest.stat().st_size > 1000:
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://huggingface.co/{pa.MODEL_REPO}/resolve/main/{rel}"
        print(f"downloading {url}", file=sys.stderr)
        tmp = dest.with_suffix(dest.suffix + ".part")
        with httpx.stream("GET", url, follow_redirects=True, timeout=120) as r:
            r.raise_for_status()
            with open(tmp, "wb") as f:
                for chunk in r.iter_bytes(1 << 20):
                    f.write(chunk)
        tmp.replace(dest)
    print(f"model ready in {d}", file=sys.stderr)


def products(session: Session) -> list[tuple[Product, str]]:
    rows = session.exec(select(Product).where(Product.category.in_(["desk", "appliance"]))).all()  # type: ignore[attr-defined]
    out = []
    for p in rows:
        if (p.product_url or "").startswith("owned://") or not thumbs.is_remote_image(p.image_url or ""):
            continue  # never train on or read the household's own items
        kind = pa.kind_of(p.category, p.title)
        if kind:
            out.append((p, kind))
    return out


async def _thumbs(rows: list[Product]) -> dict[int, Path]:
    sem = asyncio.Semaphore(6)

    async def one(p: Product):
        async with sem:
            try:
                return p.id, await thumbs.get_or_create_thumb(p)
            except Exception:  # noqa: BLE001
                return p.id, None

    res = await asyncio.gather(*(one(p) for p in rows))
    return {pid: path for pid, path in res if path}


def embed_all(rows: list[tuple[Product, str]]) -> dict[int, dict[str, np.ndarray]]:
    """Embeddings of every photo (full, halves and mirrored halves), cached by product id + image url."""
    cache_path = pa.model_dir().parent / CACHE
    cache: dict[str, np.ndarray] = dict(np.load(cache_path)) if cache_path.exists() else {}
    keys = {p.id: f"{p.id}|{p.image_url}" for p, _ in rows}
    todo = [p for p, _ in rows if f"{keys[p.id]}|full" not in cache]
    if todo:
        paths = asyncio.run(_thumbs(todo))
        enc = pa.Encoder()
        for i, p in enumerate(todo, 1):
            path = paths.get(p.id)
            if not path:
                continue
            try:
                img = Image.open(path).convert("RGB")
            except OSError:
                continue
            c = pa.crops(img)
            m = pa.crops(ImageOps.mirror(img))
            names = ["full", "left", "right", "mleft", "mright"]
            vecs = enc.images(np.stack([c["full"], c["left"], c["right"], m["left"], m["right"]]))
            for n, v in zip(names, vecs):
                cache[f"{keys[p.id]}|{n}"] = v.astype(np.float32)
            if i % 50 == 0:
                print(f"  embedded {i}/{len(todo)}", file=sys.stderr)
                np.savez_compressed(cache_path, **cache)
        np.savez_compressed(cache_path, **cache)
    out: dict[int, dict[str, np.ndarray]] = {}
    for p, _ in rows:
        k = keys[p.id]
        if f"{k}|full" in cache:
            out[p.id] = {n: cache[f"{k}|{n}"] for n in ("full", "left", "right", "mleft", "mright")}
    return out


# ----------------------------------------------------------------------------- training

_CODE_COLOUR = re.compile(r"(\d)-?(?:BK|WH|WW|SL|SS\d?|DS|BG|BE|BS|S9|B1|W)\b", re.I)
_COLOUR_WORDS = re.compile(r"\b(?:ב?גוון\s+)?(?:שחור|שחורה|לבן|לבנה|אפור|אפורה|בז'?|אלון|אגוז|נירוסטה|כסוף|סילבר|מושחר|מושחרת|"
                           r"כהה|בהיר|זכוכית|white|black|oak|grey|gray)\b", re.I)


def family(p: Product) -> str:
    """Colour variants of one product share a photo shape: they must land in the same fold."""
    t = p.title.split(" - ")[0] if p.store_name.startswith("IKEA") else p.title
    t = _COLOUR_WORDS.sub(" ", _CODE_COLOUR.sub(r"\1", t))
    return " ".join(re.findall(r"\w+", t.lower())[:6])


def _folds(y: np.ndarray, groups: list[str], k: int = 5) -> list[np.ndarray]:
    """K folds that never split a product family, roughly balanced in size."""
    rng = np.random.default_rng(SEED)
    fams = sorted(set(groups))
    rng.shuffle(fams)
    size = np.zeros(k)
    where: dict[str, int] = {}
    for f in sorted(fams, key=lambda f: -groups.count(f)):
        i = int(np.argmin(size))
        where[f] = i
        size[i] += groups.count(f)
    fold = np.array([where[g] for g in groups])
    return [np.flatnonzero(fold == i) for i in range(k)]


def _balanced(pred: np.ndarray, y: np.ndarray) -> float:
    return float(np.mean([np.mean(pred[y == c] == c) for c in np.unique(y)]))


def _lowest_cut(scores: np.ndarray, truth: np.ndarray, target: float, min_answers: int = 5) -> Optional[float]:
    """The lowest score cut whose "yes" answers are right >= target (and at least min_answers of them)."""
    for t in np.sort(scores):
        sel = scores >= t
        if sel.sum() < min_answers:
            break
        if truth[sel].mean() >= target:
            return float(t)
    return None


def train_presence(attr: pa.Attr, emb: dict[int, dict[str, np.ndarray]], eye: dict[int, dict], words: list[tuple[int, bool]],
                   protos: np.ndarray, report: list[str]) -> dict:
    """Storage unit or not, from the stronger half: cut tuned on the eye-checked 'tune' photos, measured on 'test'
    and on photos whose words decide it (whether it is kept: check_on_eye)."""
    head: dict = {"kind": attr.kind, "classes": ["unit", "none"], "answers": list(attr.answers), "enabled": False,
                  "threshold": 0.5, "method": "presence", "protos": protos.round(5).tolist(), "scale": 400.0, "cut": 1.0}

    def scored(rows: list[tuple[int, bool]]) -> tuple[np.ndarray, np.ndarray]:
        rows = [(i, u) for i, u in rows if i in emb]
        s = np.array([max(float(emb[i][h] @ protos[0] - emb[i][h] @ protos[1]) for h in ("left", "right")) for i, _ in rows])
        return s, np.array([u for _, u in rows], dtype=bool)

    sets = {part: [(i, r["storage"] == "unit") for i, r in eye.items() if r.get("storage") and r["set"] == part]
            for part in ("tune", "test")}
    sets["words"] = words
    s, y = scored(sets["tune"])
    cut = _lowest_cut(s, y, pa.TARGET_PRECISION) if len(y) >= 20 else None
    if cut is None:
        report.append(f"{attr.name:14s} presence n={len(y)} eye-checked: no cut reaches the target -> NOT used")
        return head
    parts = []
    for part, rows in sets.items():
        s, y = scored(rows)
        said = s >= cut
        prec = float(y[said].mean()) if said.any() else 0.0
        found = float(said[y].mean()) if y.any() else 0.0
        parts.append(f"{part} n={len(y)}: 'unit' said {int(said.sum())} right {prec:.0%} (finds {found:.0%} of units)")
        if part == "test":
            head.update(precision=round(prec, 3), coverage=round(found, 3))
    head.update(cut=round(cut, 5), enabled=True)  # check_on_eye decides whether it is kept
    report.append(f"{attr.name:14s} presence cut={cut:.4f} | " + " | ".join(parts))
    return head


def eye_labels(session: Session) -> dict[int, dict]:
    """data/photo_labels.json (photos checked by eye, desks and fridges), by product id."""
    path = Path(__file__).resolve().parents[1] / "data" / "photo_labels.json"
    if not path.exists():
        return {}
    doc = json.loads(path.read_text("utf-8"))
    rows = doc.get("desk", []) + doc.get("fridge", [])
    ids = {p.product_url: p.id for p in session.exec(select(Product)).all()}
    return {ids[r["url"]]: r for r in rows if r["url"] in ids}


def check_on_eye(name: str, head: dict, eye: dict[int, dict], emb: dict[int, dict[str, np.ndarray]],
                 fallback: dict[int, Optional[str]], report: list[str]) -> None:
    """Better than nothing? On the eye-checked 'test' photos whose words are silent (fallback[id] is what the
    builder does then; None: the words decide, the photo is not used), count the models the photo's answers would
    fix (photo right, fallback wrong) and break (photo wrong, fallback right). Kept only if it fixes more."""
    if head.get("threshold", 2) > 1:
        return  # never confident on its own word labels: nothing to keep
    rows = [(i, r[name]) for i, r in eye.items() if r.get(name) and r.get("set") == "test" and fallback.get(i)]
    fixed = broken = answered = 0
    for i, truth in rows:
        v, c = pa.predict(head, emb[i])
        if c < head["threshold"] or (head.get("answers") and v not in head["answers"]):
            continue
        answered += 1
        fixed += v == truth and fallback[i] != truth
        broken += v != truth and fallback[i] == truth
    ok = answered >= 5 and fixed > broken
    head["enabled"] = ok
    head["eye_check"] = {"photos": len(rows), "answered": answered, "fixed": fixed, "broken": broken}
    report.append(f"{'':14s} eye-checked photos with silent words: {answered} of {len(rows)} answered, "
                  f"fixes {fixed} models, breaks {broken} -> {'used (better than nothing)' if ok else 'NOT used'}")


def train_attr(attr: pa.Attr, X: dict[str, np.ndarray], labels: list[str], groups: list[str], protos: np.ndarray,
               report: list[str]) -> dict:
    """Pick zero-shot or probe for one question by cross validation; return its head."""
    classes = list(attr.classes)
    counts = Counter(labels)
    head: dict = {"kind": attr.kind, "classes": classes, "labels": dict(counts), "enabled": False, "threshold": 1.01}
    if attr.mode == "halves":
        # Not a free claim like the others: the side only places a unit that the words or the photo already say is
        # there, and it must go somewhere. So it is used whenever it beats the fallback ("right") clearly, at any
        # confidence, and its plain accuracy is what is reported.
        y = np.array([0 if v == "left" else 1 for v in labels])
        diff = (X["left"] @ protos[0] - X["left"] @ protos[1]) - (X["right"] @ protos[0] - X["right"] @ protos[1])
        pred = np.where(diff > 0, 0, 1)
        acc = float(np.mean(pred == y)) if len(y) else 0.0
        # the mirrored photos must flip the answer, or the reader only learned a left / right habit
        mdiff = (X["mleft"] @ protos[0] - X["mleft"] @ protos[1]) - (X["mright"] @ protos[0] - X["mright"] @ protos[1])
        macc = float(np.mean(np.where(mdiff > 0, 1, 0) == y)) if len(y) else 0.0
        base = float(np.mean(y == 1)) if len(y) else 1.0
        head.update(method="halves", classes=["left", "right"], protos=protos.round(5).tolist(), scale=60.0)
        ok = len(y) >= 20 and min(acc, macc) >= base + 0.15
        report.append(f"{attr.name:14s} halves   n={len(labels):3d} acc={acc:.2f} mirrored={macc:.2f} "
                      f"always-right={base:.2f} -> {'used (places units)' if ok else 'NOT used'}")
        if ok:
            head.update(enabled=True, threshold=0.5, accuracy=round(acc, 3), baseline=round(base, 3))
        return head

    keep = [i for i, v in enumerate(labels) if v in classes]
    y_all = np.array([classes.index(labels[i]) for i in keep])
    F = X["full"][keep]
    gk = [groups[i] for i in keep]
    if len(y_all) < 8 or len(set(y_all)) < 2:
        report.append(f"{attr.name:14s} skipped  n={len(y_all)} {dict(counts)} (too few labels to measure)")
        return head
    # zero-shot on every labelled photo
    zs_scale = 100.0
    zs_p = pa._softmax(zs_scale * F @ protos.T)
    zs_pred = zs_p.argmax(1)
    zs_acc = _balanced(zs_pred, y_all)
    best = ("zero_shot", zs_acc, zs_p.max(1), zs_pred == y_all)
    # probe: only the classes with enough examples
    probe_classes = [c for c in range(len(classes)) if (y_all == c).sum() >= 5]
    pr_acc = None
    if len(probe_classes) >= attr.min_classes:
        sel = np.isin(y_all, probe_classes)
        Fp, yp = F[sel], np.array([probe_classes.index(c) for c in y_all[sel]])
        gp = [g for g, k in zip(gk, sel) if k]
        oof = np.zeros((len(yp), len(probe_classes)))
        for test in _folds(yp, gp):
            train = np.setdiff1d(np.arange(len(yp)), test)
            W, b = pa.fit_probe(Fp[train], yp[train], len(probe_classes))
            oof[test] = pa._softmax(10.0 * Fp[test] @ W.T + b)
        pr_pred = oof.argmax(1)
        pr_acc = _balanced(pr_pred, yp)
        if pr_acc > zs_acc + 0.02:
            best = ("probe", pr_acc, oof.max(1), pr_pred == yp)
    method, acc, conf, correct = best
    t = pa.pick_threshold(conf, correct)
    line = (f"{attr.name:14s} {method:9s}n={len(y_all):3d} families={len(set(gk)):3d} zero-shot={zs_acc:.2f} "
            f"probe={'-' if pr_acc is None else f'{pr_acc:.2f}'} threshold={t} labels={dict(counts)}")
    if method == "probe":
        sel = np.isin(y_all, probe_classes)
        W, b = pa.fit_probe(F[sel], np.array([probe_classes.index(c) for c in y_all[sel]]), len(probe_classes))
        head.update(method="probe", classes=[classes[c] for c in probe_classes], W=W.round(5).tolist(), b=b.round(5).tolist(), scale=10.0)
    else:
        head.update(method="zero_shot", protos=protos.round(5).tolist(), scale=zs_scale)
    if t is not None:
        cov = float(np.mean(conf >= t))
        prec = float(correct[conf >= t].mean())
        head.update(enabled=True, threshold=t, accuracy=round(acc, 3), coverage=round(cov, 3), precision=round(prec, 3))
        line += f" -> used at {prec:.0%} precision on {cov:.0%} of photos"
    else:
        line += " -> NOT used (cannot reach the target precision)"
    report.append(line)
    return head


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--download", action="store_true")
    ap.add_argument("--apply", action="store_true", help="store each desk / fridge's photo answers on the product")
    a = ap.parse_args()
    if a.download:
        download()
        return
    init_db()
    enc = pa.Encoder(with_text=True)
    with Session(get_engine()) as session:
        rows = products(session)
        print(f"{len(rows)} desk / fridge photos", file=sys.stderr)
        emb = embed_all(rows)
        report: list[str] = []
        attrs_out: dict[str, dict] = {}
        eye = {i: r for i, r in eye_labels(session).items() if i in emb}
        # what the builder does for each eye-checked product when only its words count (None: the words decide)
        fallbacks: dict[str, dict[int, Optional[str]]] = {"storage": {}, "fridge_layout": {}}
        for i in eye:
            p = session.get(Product, i)
            d = p.details or ""
            if pa.kind_of(p.category, p.title) == "desk":
                fallbacks["storage"][i] = None if desk_words_decide_storage(p.title, desk_text_spec(p.title, d, p.height_cm)) else "none"
            else:
                fallbacks["fridge_layout"][i] = None if fridge_text_spec(p.title, d).get("fridge_layout") else fridge_fallback_layout(p.height_cm / 100)
        for attr in pa.ATTRS:
            label_of = label_desk if attr.kind == "desk" else label_fridge
            ids, labels, groups = [], [], []
            for p, kind in rows:
                if kind != attr.kind or p.id not in emb or p.id in eye:
                    continue
                v = label_of(p).get(attr.name)
                if v:
                    ids.append(p.id)
                    labels.append(v)
                    groups.append(family(p))
            protos = np.stack([enc.texts(list(ph)).mean(0) for ph in attr.classes.values()])
            protos /= np.linalg.norm(protos, axis=1, keepdims=True)
            if attr.mode == "presence":
                attrs_out[attr.name] = train_presence(attr, emb, eye, [(i, v == "unit") for i, v in zip(ids, labels)], protos, report)
                check_on_eye(attr.name, attrs_out[attr.name], eye, emb, fallbacks[attr.name], report)
                continue
            if attr.name == "storage_side":  # the eye-checked one-sided units too
                for i, r in eye.items():
                    if r.get("side") in ("left", "right"):
                        ids.append(i)
                        labels.append(r["side"])
                        groups.append(f"eye{i}")
            X = {n: np.array([emb[i][n] for i in ids]).reshape(len(ids), -1) for n in ("full", "left", "right", "mleft", "mright")}
            attrs_out[attr.name] = train_attr(attr, X, labels, groups, protos, report)
            if attr.name in fallbacks:
                check_on_eye(attr.name, attrs_out[attr.name], eye, emb, fallbacks[attr.name], report)
        pa.HEADS_PATH.write_text(json.dumps({"model": pa.MODEL_REPO, "target_precision": pa.TARGET_PRECISION,
                                             "attrs": attrs_out}, ensure_ascii=False), "utf-8")
        pa.reload_heads()
        print("\n".join(report))
        # how much the photos add for products whose words are silent
        added = Counter()
        n_kind = Counter()
        for p, kind in rows:
            if p.id not in emb:
                continue
            n_kind[kind] += 1
            spec = pa.to_spec(kind, pa.answers(kind, emb[p.id]))
            words = desk_text_spec(p.title, p.details or "", p.height_cm) if kind == "desk" else fridge_text_spec(p.title, p.details or "")
            for k in spec:
                if k not in words:
                    added[f"{kind}.{k}"] += 1
            if a.apply:
                p.photo_spec = json.dumps(spec, ensure_ascii=False)
                session.add(p)
        if a.apply:
            session.commit()
        print(f"photos read: {dict(n_kind)}; answers the words did not give: {dict(added)}")


if __name__ == "__main__":
    main()
