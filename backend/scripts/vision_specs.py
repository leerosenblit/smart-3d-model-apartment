"""Read product photos into model specs in bulk (needs ANTHROPIC_API_KEY, see app/services/vision_spec.py).

    python -m scripts.vision_specs --store "שמרת הזורע" [--limit 50] [--force] [--regenerate]

Each photo is read once and cached in ``products.model_spec``; ``--force`` reads again, ``--regenerate`` rebuilds
the 3D models of the products that got a new spec (products placed in a saved project are left alone).
"""
from __future__ import annotations

import argparse
import asyncio
import json
import sys

from sqlmodel import Session, select

from app.db import get_engine, init_db
from app.models import Product
from app.services import model_3d, vision_spec
from app.services.crawler.runner import placed_product_urls


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--store", default="שמרת הזורע")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--regenerate", action="store_true")
    a = ap.parse_args()
    if not vision_spec.enabled():
        sys.exit("vision specs are off: set ANTHROPIC_API_KEY (or VISION_SPECS=on with an `ant auth login` profile)")
    init_db()
    done: list[int] = []
    with Session(get_engine()) as session:
        q = select(Product).where(Product.store_name == a.store)
        if not a.force:
            q = q.where(Product.model_spec.is_(None))  # type: ignore[union-attr]
        rows = session.exec(q.order_by(Product.id)).all()
        if a.limit:
            rows = rows[: a.limit]
        protected = placed_product_urls(session)
        for i, p in enumerate(rows, 1):
            spec = vision_spec.read_spec(p.title, p.category, p.details or "", p.image_url, p.width_cm, p.depth_cm, p.height_cm)
            print(f"[{i}/{len(rows)}] {p.id} {'ok' if spec else 'skip'} {p.title[:50]}", file=sys.stderr)
            if not spec:
                continue
            p.model_spec = json.dumps(spec, ensure_ascii=False)
            session.add(p)
            session.commit()
            if p.product_url not in protected and p.product_url.split("?")[0] not in protected:
                done.append(p.id)
    if a.regenerate:
        for pid in done:
            asyncio.run(model_3d.run_generation(pid))
    print(f"specs: {len(done)} new; regenerated: {len(done) if a.regenerate else 0}", file=sys.stderr)


if __name__ == "__main__":
    main()
