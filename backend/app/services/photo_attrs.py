"""Offline photo reading: what the product photo shows, from a CLIP image encoder and small trained classifiers.

No API and no GPU: OpenAI's CLIP ViT-B/16 runs on the CPU through ONNX Runtime (``storage/ml/``, fetched once by
``python -m scripts.train_photo_attrs --download``). Every question (attribute) is answered one of three ways,
whichever measured best on the catalogue when the heads were trained (``data/photo_attrs.json``):

* **probe** - a small logistic-regression head trained on photos whose own title / description already gives the
  answer (an IKEA "LAGKAPTEN / ADILS" has metal legs, a "מקפיא תחתון" fridge has its freezer below), then used on
  photos of products whose words say nothing;
* **zero-shot** - the photo compared with short English descriptions of each answer;
* **halves** - which half of the product the storage unit stands in (left / right as seen from the front), by
  comparing the two halves of the photo with "a cabinet with drawers" vs "a table leg";
* **presence** - whether a storage unit stands under the top at all: the same half scores, the stronger half against
  a cut-off. It needs no training, so it cannot learn one store's photo style (a probe trained on IKEA / Shomrat
  words called every ACE desk "with a unit"); its cut-off is tuned and tested on desk photos checked by eye
  (``data/photo_labels.json``).

Each attribute keeps a confidence threshold picked so that its measured precision is at least ``TARGET_PRECISION``;
answers below it are dropped, so the modeller falls back to its rules instead of guessing. An attribute may also be
limited to the answers that measured well (storage only ever says "unit": "none" fell short). Everything fails soft:
without onnxruntime, the model files or the trained heads, :func:`read` returns ``{}``.

The answers are spec keys (see :mod:`model_spec`): they sit *under* the product's own words, so a title or a
description always wins over the photo.
"""
from __future__ import annotations

import json
import logging
import threading
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Callable, Optional

import numpy as np
from PIL import Image

from ..config import get_settings

log = logging.getLogger("roomcraft.photo_attrs")

MODEL_REPO = "Xenova/clip-vit-base-patch16"
MODEL_FILES = {"vision": "onnx/vision_model.onnx", "text": "onnx/text_model_quantized.onnx", "tokenizer": "tokenizer.json"}
HEADS_PATH = Path(__file__).resolve().parents[2] / "data" / "photo_attrs.json"
TARGET_PRECISION = 0.9
_MEAN = np.array([0.48145466, 0.4578275, 0.40821073], dtype=np.float32)
_STD = np.array([0.26862954, 0.26130258, 0.27577711], dtype=np.float32)


def model_dir() -> Path:
    return get_settings().storage_path / "ml" / MODEL_REPO.split("/")[-1]


# ============================================================================= the questions

@dataclass(frozen=True)
class Attr:
    """One question about a photo. ``classes`` maps each answer to the English phrases that describe it."""

    name: str
    kind: str  # "desk" | "fridge"
    classes: dict[str, tuple[str, ...]]
    mode: str = "full"  # "full" photo, "halves" (left vs right half) or "presence" (stronger half vs a cut-off)
    #: a trained probe only answers among the classes it saw: it needs at least this many, or zero-shot is used
    min_classes: int = 2
    #: the only answers ever used (empty: all); the others are still predicted, to measure them
    answers: tuple[str, ...] = ()


#: what one half of a desk photo shows: a storage unit, or a leg / free space
_HALF_PHRASES = {
    "unit": ("a cabinet with drawers", "a chest of drawers", "a small cupboard with a door", "a bookcase with shelves"),
    "leg": ("a table leg", "a metal desk leg", "empty space under a table", "a side panel of a desk"),
}

ATTRS: list[Attr] = [
    Attr("storage", "desk", _HALF_PHRASES, mode="presence", answers=("unit",)),
    Attr("base", "desk", {
        "metal_legs": ("a desk with four thin metal legs", "a table top on straight black metal legs"),
        "metal_frame": ("a desk with closed rectangular metal frame legs", "a desk on a metal sled frame"),
        "wood_legs": ("a desk with four wooden legs", "a desk on tapered wooden legs"),
        "panel_legs": ("a desk whose ends are solid wooden side panels", "a desk standing on flat board sides"),
        "trestle": ("a desk on two trestles", "a table top resting on A-frame trestle legs"),
    }, min_classes=4),  # metal frame vs metal legs alone would call every panel or wooden desk "metal"
    Attr("storage_side", "desk", _HALF_PHRASES, mode="halves"),
    Attr("fridge_layout", "fridge", {
        "top_freezer": ("a refrigerator with a small freezer door on top and a tall door below",),
        "bottom_freezer": ("a refrigerator with the freezer drawer at the bottom and a tall door on top",),
        "side_by_side": ("a side by side refrigerator with two tall doors next to each other",),
        "french": ("a french door refrigerator with two doors on top and a drawer below",),
        "four_door": ("a refrigerator with four doors, two on top and two below",),
        "single": ("a small single door refrigerator",),
    }),
    Attr("finish", "fridge", {
        "white": ("a white refrigerator",),
        "steel": ("a stainless steel silver refrigerator",),
        "dark_steel": ("a dark grey graphite steel refrigerator",),
        "black": ("a black refrigerator",),
        "beige": ("a beige cream refrigerator",),
        "glass_black": ("a refrigerator with glossy black glass doors",),
        "glass_white": ("a refrigerator with glossy white glass doors",),
        "glass_silver": ("a refrigerator with glossy silver glass doors",),
    }),
]
ATTR_BY_NAME = {a.name: a for a in ATTRS}


# ============================================================================= images -> CLIP input

def _product_box(img: Image.Image) -> tuple[int, int, int, int]:
    """Bounding box of the product on a (near-)white background; the whole image for a room scene."""
    a = np.asarray(img.convert("L"), dtype=np.uint8)
    mask = a < 235
    if mask.mean() > 0.85 or not mask.any():
        return 0, 0, img.width, img.height
    ys, xs = np.nonzero(mask)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def _square(img: Image.Image, size: int = 224) -> np.ndarray:
    """Pad to a white square (nothing cut off) and resize: CHW float32, CLIP-normalised."""
    img = img.convert("RGB")
    side = max(img.width, img.height)
    canvas = Image.new("RGB", (side, side), (255, 255, 255))
    canvas.paste(img, ((side - img.width) // 2, (side - img.height) // 2))
    arr = np.asarray(canvas.resize((size, size), Image.BICUBIC), dtype=np.float32) / 255.0
    return ((arr - _MEAN) / _STD).transpose(2, 0, 1)


def crops(img: Image.Image) -> dict[str, np.ndarray]:
    """The full product, its left half and its right half (as seen in the photo), each padded square."""
    img = img.convert("RGB")
    x0, y0, x1, y1 = _product_box(img)
    prod = img.crop((x0, y0, x1, y1))
    mid = prod.width // 2
    return {"full": _square(prod), "left": _square(prod.crop((0, 0, max(1, mid), prod.height))),
            "right": _square(prod.crop((mid, 0, prod.width, prod.height)))}


# ============================================================================= the encoder

class Encoder:
    """CLIP image (and, for training, text) encoder on ONNX Runtime. Outputs unit-length 512-d vectors."""

    def __init__(self, with_text: bool = False):
        import onnxruntime as ort

        d = model_dir()
        opts = ort.SessionOptions()
        opts.log_severity_level = 3
        self.vision = ort.InferenceSession(str(d / MODEL_FILES["vision"]), opts, providers=["CPUExecutionProvider"])
        self._vin = self.vision.get_inputs()[0].name
        self._vout = next(o.name for o in self.vision.get_outputs() if "embed" in o.name)
        self.text = self.tok = None
        if with_text:
            from tokenizers import Tokenizer

            self.text = ort.InferenceSession(str(d / MODEL_FILES["text"]), opts, providers=["CPUExecutionProvider"])
            self.tok = Tokenizer.from_file(str(d / MODEL_FILES["tokenizer"]))
            self.tok.enable_padding(pad_id=49407, pad_token="<|endoftext|>")
            self.tok.enable_truncation(77)

    def images(self, batch: np.ndarray) -> np.ndarray:
        out = self.vision.run([self._vout], {self._vin: batch.astype(np.float32)})[0]
        return out / np.linalg.norm(out, axis=1, keepdims=True)

    def texts(self, phrases: list[str]) -> np.ndarray:
        assert self.text is not None and self.tok is not None
        enc = self.tok.encode_batch(phrases)
        feeds: dict[str, np.ndarray] = {}
        for inp in self.text.get_inputs():
            if inp.name == "input_ids":
                feeds[inp.name] = np.array([e.ids for e in enc], dtype=np.int64)
            elif inp.name == "attention_mask":
                feeds[inp.name] = np.array([e.attention_mask for e in enc], dtype=np.int64)
        name = next(o.name for o in self.text.get_outputs() if "embed" in o.name)
        out = self.text.run([name], feeds)[0]
        return out / np.linalg.norm(out, axis=1, keepdims=True)


_encoder: Optional[Encoder] = None
_encoder_lock = threading.Lock()


def _get_encoder() -> Optional[Encoder]:
    global _encoder
    with _encoder_lock:
        if _encoder is None:
            try:
                _encoder = Encoder()
            except Exception as exc:  # noqa: BLE001  (missing package / files: the feature is just off)
                log.info("photo reading off: %s", exc)
                return None
        return _encoder


def embed_image(img: Image.Image, enc: Optional[Encoder] = None) -> Optional[dict[str, np.ndarray]]:
    """{"full", "left", "right"} -> unit 512-d vectors, or None when the encoder is unavailable."""
    enc = enc or _get_encoder()
    if enc is None:
        return None
    c = crops(img)
    keys = list(c)
    vecs = enc.images(np.stack([c[k] for k in keys]))
    return dict(zip(keys, vecs))


# ============================================================================= trained heads

@lru_cache(maxsize=1)
def heads() -> dict[str, Any]:
    try:
        return json.loads(HEADS_PATH.read_text("utf-8"))
    except (OSError, ValueError):
        return {}


def reload_heads() -> None:
    heads.cache_clear()


def available() -> bool:
    if not heads().get("attrs") or not (model_dir() / MODEL_FILES["vision"]).exists():
        return False
    try:
        import onnxruntime  # noqa: F401
    except ImportError:
        return False
    return True


def _softmax(z: np.ndarray) -> np.ndarray:
    z = z - z.max(axis=-1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=-1, keepdims=True)


def predict(head: dict[str, Any], emb: dict[str, np.ndarray]) -> tuple[str, float]:
    """(answer, confidence) of one trained head for one photo's embeddings."""
    classes = head["classes"]
    if head["method"] in ("halves", "presence"):
        protos = np.array(head["protos"], dtype=np.float32)  # [unit, leg]
        score = {s: float(emb[s] @ protos[0] - emb[s] @ protos[1]) for s in ("left", "right")}
        if head["method"] == "presence":
            p_unit = float(1 / (1 + np.exp(-head["scale"] * (max(score.values()) - head["cut"]))))
            return ("unit", p_unit) if p_unit >= 0.5 else ("none", 1 - p_unit)
        p_left = float(1 / (1 + np.exp(-head["scale"] * (score["left"] - score["right"]))))
        return ("left", p_left) if p_left >= 0.5 else ("right", 1 - p_left)
    x = emb["full"]
    if head["method"] == "probe":
        logits = head["scale"] * (np.array(head["W"], dtype=np.float32) @ x) + np.array(head["b"], dtype=np.float32)
    else:  # zero-shot
        logits = head["scale"] * (np.array(head["protos"], dtype=np.float32) @ x)
    p = _softmax(logits)
    i = int(np.argmax(p))
    return classes[i], float(p[i])


def answers(kind: str, emb: dict[str, np.ndarray]) -> dict[str, tuple[str, float]]:
    """Every confident answer for a product of this kind: {attr: (value, confidence)}."""
    out: dict[str, tuple[str, float]] = {}
    for name, head in (heads().get("attrs") or {}).items():
        if head.get("kind") != kind or not head.get("enabled"):
            continue
        value, conf = predict(head, emb)
        if head.get("answers") and value not in head["answers"]:
            continue
        if conf >= head["threshold"]:
            out[name] = (value, conf)
    return out


def to_spec(kind: str, ans: dict[str, tuple[str, float]]) -> dict[str, Any]:
    """Confident answers as model-spec keys (see model_spec.clean)."""
    spec: dict[str, Any] = {}
    if kind == "desk":
        if "base" in ans:
            spec["base"] = ans["base"][0]
        side = ans.get("storage_side", ("",))[0]
        if side:
            spec["storage_side"] = side  # also places a unit that only the words name, when they do not say where
        if ans.get("storage", ("",))[0] == "unit":
            spec["storage"] = [{"side": side or "right", "sections": [{"type": "drawers", "count": 3}]}]
        elif ans.get("storage", ("",))[0] == "none":
            spec["storage"] = []
    elif kind == "fridge":
        if "fridge_layout" in ans:
            spec["fridge_layout"] = ans["fridge_layout"][0]
        if "finish" in ans:
            spec["finish"] = ans["finish"][0]
    return spec


def kind_of(category: str, title: str) -> Optional[str]:
    from .procedural_rules import is_fridge

    if category == "desk":
        return "desk"
    if category == "appliance" and is_fridge(title):
        return "fridge"
    return None


def read(category: str, title: str, img: Image.Image) -> dict[str, Any]:
    """What the photo says, as spec keys, or {} (off, not a desk / fridge, nothing confident)."""
    kind = kind_of(category, title)
    if kind is None or not available():
        return {}
    emb = embed_image(img)
    if emb is None:
        return {}
    return to_spec(kind, answers(kind, emb))


# ============================================================================= training (scripts/train_photo_attrs.py)

def fit_probe(X: np.ndarray, y: np.ndarray, n_classes: int, scale: float = 10.0, l2: float = 1e-3,
              iters: int = 600, lr: float = 0.5) -> tuple[np.ndarray, np.ndarray]:
    """Class-balanced multinomial logistic regression on unit vectors (plain gradient descent)."""
    n, dim = X.shape
    W = np.zeros((n_classes, dim), dtype=np.float64)
    b = np.zeros(n_classes, dtype=np.float64)
    counts = np.bincount(y, minlength=n_classes).astype(np.float64)
    sw = (n / (n_classes * np.maximum(counts, 1)))[y]
    Y = np.eye(n_classes)[y]
    Xs = X.astype(np.float64)
    for _ in range(iters):
        P = _softmax(scale * Xs @ W.T + b)
        G = (P - Y) * sw[:, None] / n
        W -= lr * (scale * G.T @ Xs + l2 * W)
        b -= lr * G.sum(axis=0)
    return W.astype(np.float32), b.astype(np.float32)


def pick_threshold(conf: np.ndarray, correct: np.ndarray, target: float = TARGET_PRECISION,
                   min_coverage: float = 0.15) -> Optional[float]:
    """Lowest confidence cut whose answers are right at least `target` of the time (None: no such cut)."""
    for k in range(50, 100):
        t = k / 100
        keep = conf >= t - 1e-9
        if keep.sum() >= 4 and keep.mean() >= min_coverage and correct[keep].mean() >= target:
            return t
    return None


LabelFn = Callable[[str, str, float], Optional[str]]
