import httpx

from app.routers import sheets


def test_only_apps_script_web_apps_are_accepted(client):
    assert sheets.is_apps_script_url("https://script.google.com/macros/s/AKfy123/exec")
    for bad in ("http://script.google.com/macros/s/x/exec", "https://evil.example/macros/s/x/exec", "https://script.google.com/macros/s/x/dev", "http://127.0.0.1:8000/exec"):
        assert not sheets.is_apps_script_url(bad)
    r = client.post("/api/sheets/push", json={"url": "http://127.0.0.1/x", "header": ["a"], "rows": [[1]]})
    assert r.status_code == 400


def test_push_relays_rows_and_reports_script_errors(client, monkeypatch):
    sent = {}

    def fake_post(url, json, timeout, follow_redirects):
        sent.update(json)
        ok = json["token"] == "s3cret"
        body = {"ok": True, "rows": len(json["rows"]), "url": "https://docs.google.com/spreadsheets/d/abc"} if ok else {"ok": False, "error": "bad token"}
        return httpx.Response(200, json=body)

    monkeypatch.setattr(sheets.httpx, "post", fake_post)
    url = "https://script.google.com/macros/s/AKfy123/exec"
    r = client.post("/api/sheets/push", json={"url": url, "token": "s3cret", "header": ["מוצר", "מחיר"], "rows": [["ספה", 2500], ["שולחן", 800]]})
    assert r.json() == {"ok": True, "rows": 2, "sheet_url": "https://docs.google.com/spreadsheets/d/abc", "error": None}
    assert sent["sheet"] == "RoomCraft" and sent["rows"][0] == ["ספה", 2500]
    r = client.post("/api/sheets/push", json={"url": url, "token": "nope", "header": ["a"], "rows": []})
    assert r.json()["ok"] is False and r.json()["error"] == "bad token"


def test_push_explains_a_sign_in_page(client, monkeypatch):
    monkeypatch.setattr(sheets.httpx, "post", lambda *a, **k: httpx.Response(200, text="<html>Sign in</html>"))
    r = client.post("/api/sheets/push", json={"url": "https://script.google.com/macros/s/x/exec", "header": ["a"], "rows": []})
    assert r.json()["ok"] is False and "Anyone" in r.json()["error"]
