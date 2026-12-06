"""Optional push of the shopping list to the user's own Google Sheet.

The user deploys a tiny Apps Script web app inside their sheet (docs/google-sheets-sync.md) and pastes its URL in
the budget tab. The browser cannot post to it directly (Apps Script sends no CORS headers), so the server relays the
rows. Only script.google.com web-app URLs are accepted, so this can't be used to reach anything else.
"""
from __future__ import annotations

from typing import Any, Optional
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/sheets", tags=["sheets"])

TIMEOUT_S = 30


class SheetPush(BaseModel):
    url: str
    token: str = ""
    sheet: str = Field(default="RoomCraft", max_length=100)
    header: list[str] = Field(max_length=40)
    rows: list[list[Any]] = Field(max_length=5000)


class SheetPushResult(BaseModel):
    ok: bool
    rows: int = 0
    sheet_url: Optional[str] = None
    error: Optional[str] = None


def is_apps_script_url(url: str) -> bool:
    u = urlparse(url.strip())
    return u.scheme == "https" and u.hostname == "script.google.com" and u.path.startswith("/macros/") and u.path.endswith("/exec")


@router.post("/push", response_model=SheetPushResult)
def push(body: SheetPush) -> SheetPushResult:
    if not is_apps_script_url(body.url):
        raise HTTPException(400, "הכתובת צריכה להיות כתובת Web App של Apps Script (https://script.google.com/macros/s/…/exec)")
    payload = {"token": body.token, "sheet": body.sheet, "header": body.header, "rows": body.rows}
    try:
        # Apps Script answers a POST with a redirect to the result on script.googleusercontent.com
        r = httpx.post(body.url.strip(), json=payload, timeout=TIMEOUT_S, follow_redirects=True)
    except httpx.HTTPError as e:
        return SheetPushResult(ok=False, error=f"אין חיבור ל-Google: {e.__class__.__name__}")
    try:
        data = r.json()
    except ValueError:
        # an HTML page: usually the deployment is not shared with "Anyone", so Google asks to sign in
        return SheetPushResult(ok=False, error="Google החזיר דף במקום תשובה — ודאו שה-Web App פרוס עם גישה 'Anyone'")
    if not data.get("ok"):
        return SheetPushResult(ok=False, error=str(data.get("error") or "הסקריפט החזיר שגיאה"))
    return SheetPushResult(ok=True, rows=int(data.get("rows") or len(body.rows)), sheet_url=data.get("url"))
