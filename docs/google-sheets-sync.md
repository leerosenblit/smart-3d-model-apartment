# Shopping list → Google Sheets (optional)

The budget tab can send the shopping list (bought items included, with a "נקנה" column) to a tab of your own Google
Sheet. The tab (default name `RoomCraft`) is rewritten on every send; the rest of the spreadsheet is never touched, so
it can sit next to a list you keep by hand.

It works through a tiny Apps Script that lives inside your sheet, so RoomCraft never needs your Google password or
an API key. One-time setup, about two minutes:

1. Open the spreadsheet → **Extensions → Apps Script**.
2. Replace the editor's content with the script below. Optionally put a secret of your own in `TOKEN`.
3. **Deploy → New deployment** → type **Web app**. *Execute as*: **Me**. *Who has access*: **Anyone**. Deploy and
   allow the permissions Google asks for (the script only writes to this spreadsheet).
4. Copy the **Web app URL** (it ends with `/exec`).
5. In RoomCraft: budget tab → **📤 Google Sheets** → paste the URL (and the secret, if you set one) → **שלח לגיליון**.

"Anyone" means anyone who has the long, unguessable URL can write that one tab; set a `TOKEN` if that matters to
you. After changing the script, deploy a new version (Deploy → Manage deployments → edit → New version); the URL stays.

```javascript
// RoomCraft → Google Sheets. Paste into Extensions → Apps Script of the spreadsheet, then deploy as a Web app.
const TOKEN = '' // optional: the same secret as in RoomCraft's "קוד סודי" field

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents)
    if (TOKEN && data.token !== TOKEN) return out({ ok: false, error: 'קוד סודי שגוי' })
    const ss = SpreadsheetApp.getActiveSpreadsheet()
    const name = String(data.sheet || 'RoomCraft')
    const sh = ss.getSheetByName(name) || ss.insertSheet(name)
    const header = data.header
    const rows = [header].concat(data.rows.map((r) => header.map((_, i) => (r[i] === undefined || r[i] === null ? '' : r[i]))))
    sh.clearContents()
    sh.getRange(1, 1, rows.length, header.length).setValues(rows)
    sh.setFrozenRows(1)
    sh.getRange(1, 1, 1, header.length).setFontWeight('bold')
    sh.setRightToLeft(true)
    return out({ ok: true, rows: data.rows.length, url: ss.getUrl() + '#gid=' + sh.getSheetId() })
  } catch (err) {
    return out({ ok: false, error: String(err) })
  }
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)
}
```
