# WorshipLink — website

Worship presentation app for songs and scripture. Plain HTML, CSS and JavaScript; the desktop apps for Windows, Mac and Linux run this same app.

This folder is the **website**. You only need it for the optional syncing between computers, phones and tablets (through your church's Google Drive, or since 1.5.0 the website itself on Cloudflare, with a D1 database: `_worker.js` and `_routes.json` must stay at the top of the upload), the phone remote over the internet, phone cameras for the live stream and the Smart TV page. The desktop app works on its own without it.

1. Follow **WorshipLink Setup Guide** (once): either Cloudflare only (the library on the website: a D1 database linked as `LIBRARY`, then **Set up syncing… → Cloudflare** on the desktop app), or Cloudflare and Google (it ends with filling in `js/config.js` and uploading this whole folder to Cloudflare, Workers & Pages).
2. Full instructions for using WorshipLink: [USER-GUIDE.md](USER-GUIDE.md), and the user's manual (`help.html`, also under Help in the app).

When updating to a new version, upload the new folder **with your own `js/config.js`** (copy yours over the new, empty one first).

KJV is built in (public domain). Add other Bibles (Zefania, OSIS, OpenSong or Beblia XML) with **Settings → Bible → Add a Bible (XML)…**, and songs with **Import…** in the Songs tab (WorshipLink's own files, or songs from CCLI SongSelect, OpenLP, OpenSong, ChordPro, ProPresenter, EasyWorship or plain text). Only add material your church is licensed to use.
