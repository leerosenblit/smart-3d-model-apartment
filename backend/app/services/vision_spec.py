"""Optional: read a product photo into a model spec with Claude's vision, so the modeller "sees" the piece.

Off unless configured: ``VISION_SPECS=auto`` (default) runs only when ``ANTHROPIC_API_KEY`` is set,
``VISION_SPECS=on`` also uses any other credential the Anthropic SDK finds (e.g. ``ant auth login``),
``VISION_SPECS=off`` never runs. The result is cached on the product (``Product.model_spec``) so each photo
is read once. Everything here fails soft: no key, no network or a bad answer simply means no vision spec.
"""
from __future__ import annotations

import base64
import json
import logging
from typing import Any, Literal, Optional

import httpx
from pydantic import BaseModel, Field

from ..config import get_settings
from . import model_spec

log = logging.getLogger(__name__)

_UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"}
MAX_IMAGE_BYTES = 4_500_000


class SectionOut(BaseModel):
    type: Literal["door", "drawers", "open", "glass_door"]
    count: int = Field(description="doors side by side in this section, or drawers stacked in it")
    width_frac: Optional[float] = Field(None, description="share of the front's width, 0-1; omit when sections are equal")
    pattern: Optional[Literal["plain", "patchwork", "fluted_v", "fluted_h", "cane"]] = Field(
        None, description="only when this section's front differs from the rest")


class ColorsOut(BaseModel):
    body: Optional[str] = Field(None, description="#rrggbb of the carcass / frame / upholstery")
    front: Optional[str] = Field(None, description="#rrggbb of doors and drawer fronts when they differ from the body")
    top: Optional[str] = Field(None, description="#rrggbb of the top when it differs (marble, contrasting wood)")
    base: Optional[str] = Field(None, description="#rrggbb of legs / base")
    handle: Optional[str] = Field(None, description="#rrggbb of the handles")


class StorageOut(BaseModel):
    side: Literal["left", "right"] = Field(description="end of the desk the unit stands at, as seen from the front")
    width_cm: Optional[float] = None
    sections: list[SectionOut] = Field(description="the unit's fronts from TOP to BOTTOM (drawers / door / open shelves)")


class SpecOut(BaseModel):
    shape: Optional[Literal["rect", "rounded_ends", "rounded"]] = Field(
        None, description="plan outline: square corners, rounded ends / corners, or fully oval / round")
    corner_radius_cm: Optional[float] = None
    base: Optional[Literal["metal_frame", "metal_legs", "wood_legs", "panel_legs", "plinth", "floating", "none",
                           "trestle", "adjustable"]] = Field(
        None, description="metal_frame = metal rails under the body with legs (on a desk: closed rectangular metal "
                          "end frames); panel_legs = slab legs; plinth = recessed closed base; none = the body sits on "
                          "the floor; trestle = A-frame trestles; adjustable = sit-stand columns on feet")
    storage: Optional[list[StorageOut]] = Field(None, description="DESKS: storage units built in at the ends of the top")
    modesty_panel_cm: Optional[float] = Field(None, description="DESKS: height of the panel under the top at the back")
    desk_drawer: Optional[bool] = Field(None, description="DESKS: a shallow drawer directly under the top")
    lower_shelf: Optional[bool] = Field(None, description="DESKS: a shelf near the floor between the legs")
    hutch: Optional[bool] = Field(None, description="DESKS: shelves standing on the desk top")
    corner: Optional[bool] = Field(None, description="DESKS: L-shaped corner desk")
    glass_top: Optional[bool] = None
    fridge_layout: Optional[Literal["top_freezer", "bottom_freezer", "side_by_side", "french", "four_door", "single"]] = Field(
        None, description="FRIDGES: where the freezer is / how the doors are arranged")
    freezer_frac: Optional[float] = Field(None, description="FRIDGES: share of the front height taken by the freezer door(s)")
    finish: Optional[Literal["white", "steel", "dark_steel", "black", "beige", "glass_black", "glass_white", "glass_silver",
                             "glass_beige"]] = Field(None, description="FRIDGES: door finish")
    leg_height_cm: Optional[float] = None
    leg_style: Optional[Literal["taper", "straight", "hairpin", "splayed"]] = None
    sections: Optional[list[SectionOut]] = Field(None, description="front sections from left to right as seen in the photo")
    handles: Optional[Literal["none", "slot", "bar", "knob"]] = Field(
        None, description="slot = finger pull / groove at the edge; none = push-to-open")
    pattern: Optional[Literal["plain", "patchwork", "fluted_v", "fluted_h", "cane"]] = Field(
        None, description="front surface: patchwork = veneer panels with alternating grain; fluted = ribs")
    colors: Optional[ColorsOut] = None


PROMPT = """You describe a piece of furniture or an appliance from its product photo so a procedural 3D modeller
can rebuild it. Fill the fields that belong to its kind (the DESKS / FRIDGES fields only for those).

Product: {title}
Category: {category}
Exact size (W x D x H): {w:.0f} x {d:.0f} x {h:.0f} cm
Store description:
{details}

Fill only the fields you can see in the photo or read in the description; leave the rest empty. When the photo
shows several pieces (a TV unit with a matching table), describe only the piece named in the product line.
Give colours as they look in good daylight, not in shadow."""


def enabled() -> bool:
    s = get_settings()
    mode = (s.vision_specs or "auto").lower()
    if mode == "off":
        return False
    return mode == "on" or bool(s.anthropic_api_key)


def _image_block(url: str) -> Optional[dict[str, Any]]:
    try:
        r = httpx.get(url, headers=_UA, timeout=20, follow_redirects=True)
        r.raise_for_status()
    except httpx.HTTPError:
        return None
    media = r.headers.get("content-type", "").split(";")[0].strip()
    if media not in ("image/jpeg", "image/png", "image/webp", "image/gif") or len(r.content) > MAX_IMAGE_BYTES:
        return None
    return {"type": "image", "source": {"type": "base64", "media_type": media, "data": base64.standard_b64encode(r.content).decode()}}


def read_spec(title: str, category: str, details: str, image_url: str, w: float, d: float, h: float) -> Optional[dict[str, Any]]:
    """The photo + description as a cleaned spec dict, or None (vision off, no image, any API failure)."""
    if not enabled() or not image_url.startswith(("http://", "https://")):
        return None
    try:
        import anthropic
    except ImportError:
        log.info("anthropic package not installed; skipping vision spec")
        return None
    img = _image_block(image_url)
    if img is None:
        return None
    s = get_settings()
    client = anthropic.Anthropic(api_key=s.anthropic_api_key) if s.anthropic_api_key else anthropic.Anthropic()
    text = PROMPT.format(title=title, category=category, w=w, d=d, h=h, details=(details or "-")[:3000])
    try:
        response = client.beta.messages.parse(
            model=s.vision_model,
            max_tokens=16000,
            output_config={"effort": "medium"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            messages=[{"role": "user", "content": [img, {"type": "text", "text": text}]}],
            output_format=SpecOut,
        )
    except anthropic.APIError as exc:
        log.warning("vision spec failed for %r: %s", title[:60], exc)
        return None
    if response.stop_reason == "refusal" or response.parsed_output is None:
        return None
    raw = json.loads(response.parsed_output.model_dump_json(exclude_none=True))
    return model_spec.clean(raw) or None
