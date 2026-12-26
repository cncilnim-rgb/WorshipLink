/* WorshipLink 1.5.0: the library on Cloudflare (no Google needed).
   This file runs on Cloudflare with the website (Pages "advanced mode": a _worker.js file in the uploaded folder;
   _routes.json sends only /api/* here, so the website's own files stay free and fast). It keeps the church's library
   in a D1 database linked to the website as LIBRARY (website → Settings → Bindings → D1 database).
   Tables (made on first use):
     meta(k, v)            the password's check (salt + PBKDF2), "mode" (readonly | closed), a change number per folder
     files(id, dir, name, mtime, size, parts, blob, binned, binned_at, by_dev)   one row per version of a file
     parts(blob, i, data)  a file's bytes, in pieces of at most 1.9 MB (a D1 row holds 2 MB at most)
     devices(id, tok, name, kind, made, seen)    the computers and devices that entered the password (tok: its hash)
     tries(ip, at)         wrong passwords: 5 in 10 minutes, then wait
     backups(id, made, by_dev, files) / backup_files(backup, dir, name, mtime, size, parts, blob)   the weekly backup
   Without the password the library is read-only (mode "readonly", the default) or closed (mode "closed").
   Every answer is JSON, except a piece of a file (the bytes). Nothing here is sent to anyone but the asking device. */
const PART = 1900000;
const MAX_FILE = 20 * 1048576;   // 1.0.0: 20 MB as Windows counts it (it was 20,000,000 bytes)
// 0.0.1: a new library opens with this password until the church chooses its own (Settings → Library → Change password…),
// so the website or any computer can start; every signed-in device is told to change it meanwhile
const DEFAULT_PW = '1234';   // the largest file the library takes (videos): 20 MB
const DIRS = ['root', 'songs', 'bibles', 'schedules', 'backgrounds', 'custom', 'videos', 'templates', 'reports'];
const KEEP_BIN_MS = 30 * 86400e3;
const VERSION = '1.0.2';
// 1.0.1: small files can be read together, at most this many in one request (GET /api/files?blobs=a,b,…). The answers to
// list and revs say so ("bulk"), so a device only asks a website that can.
const BULK = 40, BULK_PART = 262144;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400'
};
const json = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
const fail = (status, error, more) => json({ error, ...(more || {}) }, status);

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? enc.encode(s) : s));
const randomHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
async function pbkdf2(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 10000 }, key, 256));
}
function same(a, b) {   // compares in the same time whatever the difference
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

let ready = false;
async function setup(db) {
  if (ready) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)'),
    db.prepare('CREATE TABLE IF NOT EXISTS files (id INTEGER PRIMARY KEY AUTOINCREMENT, dir TEXT NOT NULL, name TEXT NOT NULL, mtime INTEGER NOT NULL, size INTEGER NOT NULL, parts INTEGER NOT NULL, blob TEXT NOT NULL, binned INTEGER NOT NULL DEFAULT 0, binned_at INTEGER, by_dev TEXT)'),
    db.prepare('CREATE INDEX IF NOT EXISTS files_live ON files (dir, binned, name)'),
    db.prepare('CREATE TABLE IF NOT EXISTS parts (blob TEXT NOT NULL, i INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (blob, i))'),
    db.prepare('CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, tok TEXT NOT NULL UNIQUE, name TEXT, kind TEXT, made INTEGER, seen INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS tries (ip TEXT, at INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS backups (id INTEGER PRIMARY KEY AUTOINCREMENT, made INTEGER, by_dev TEXT, files INTEGER)'),
    db.prepare('CREATE TABLE IF NOT EXISTS backup_files (backup INTEGER, dir TEXT, name TEXT, mtime INTEGER, size INTEGER, parts INTEGER, blob TEXT)')
  ]);
  ready = true;
}
const getMeta = async (db, k) => { const r = await db.prepare('SELECT v FROM meta WHERE k = ?').bind(k).first(); return r ? r.v : null; };
const setMeta = (db, k, v) => db.prepare('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, String(v));
const bump = (db, dir) => db.prepare("INSERT INTO meta (k, v) VALUES (?, '1') ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + 1").bind('rev:' + dir);

// The device behind a request (its "Bearer" token), or null
async function device(db, req) {
  const m = /^Bearer\s+(\S+)$/.exec(req.headers.get('Authorization') || '');
  if (!m) return null;
  const d = await db.prepare('SELECT id, name, kind, seen FROM devices WHERE tok = ?').bind(await sha256(m[1])).first();
  if (d && Date.now() - (d.seen || 0) > 3600e3) await db.prepare('UPDATE devices SET seen = ? WHERE id = ?').bind(Date.now(), d.id).run();   // at most once an hour
  return d || null;
}
const ipOf = req => req.headers.get('CF-Connecting-IP') || 'local';
async function tooMany(db, req) {
  await db.prepare('DELETE FROM tries WHERE at < ?').bind(Date.now() - 600e3).run();
  const r = await db.prepare('SELECT COUNT(*) AS n, MIN(at) AS first FROM tries WHERE ip = ?').bind(ipOf(req)).first();
  return r && r.n >= 5 ? Math.max(1, Math.ceil((r.first + 600e3 - Date.now()) / 60000)) : 0;
}
async function newDevice(db, body) {
  const token = randomHex(32), id = randomHex(8);
  const name = String((body && body.name) || 'A device').slice(0, 60), kind = String((body && body.kind) || '').slice(0, 30);
  await db.prepare('INSERT INTO devices (id, tok, name, kind, made, seen) VALUES (?, ?, ?, ?, ?, ?)').bind(id, await sha256(token), name, kind, Date.now(), Date.now()).run();
  return { token, device: id };
}
const readBody = async req => { try { return await req.json(); } catch (e) { return {}; } };
const validDir = d => DIRS.includes(d);
const validName = n => typeof n === 'string' && n.length > 0 && n.length <= 300 && !/[\/\\\u0000]/.test(n);

async function api(req, env, url) {
  const db = env.LIBRARY;
  const path = url.pathname.replace(/^\/api\/?/, '');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (!db) return path === 'hello' ? json({ app: 'WorshipLink', version: VERSION, db: false }) : fail(503, 'No library database is linked to this website yet (Settings → Bindings → D1 database, named LIBRARY)');
  await setup(db);
  const hash = await getMeta(db, 'pw');
  const mode = (await getMeta(db, 'mode')) || 'readonly';
  const me = await device(db, req);
  const q = k => url.searchParams.get(k);

  // ---- No password needed ----
  if (path === 'hello') {
    const used = await db.prepare('SELECT COALESCE(SUM(size), 0) AS b, COUNT(*) AS n FROM files WHERE binned = 0').first();
    return json({ app: 'WorshipLink', version: VERSION, db: true, ready: true, defaultPw: !hash, mode, signedIn: !!me, device: me ? me.id : '', used: used.b, files: used.n, name: (await getMeta(db, 'name')) || '' });
  }
  if (path === 'setup' && req.method === 'POST') {   // the first computer may choose the password (while it is still 1234)
    if (hash) return fail(409, 'This library has a password already');
    const b = await readBody(req);
    if (typeof b.password !== 'string' || b.password.length < 10) return fail(400, 'The password needs at least 10 characters');
    const salt = randomHex(16);
    await db.batch([setMeta(db, 'pw', salt + ':' + await pbkdf2(b.password, salt)), setMeta(db, 'mode', 'readonly')]);
    return json({ ok: true, ...(await newDevice(db, b.device)) });
  }
  if (path === 'login' && req.method === 'POST') {
    const wait = await tooMany(db, req);
    if (wait) return fail(429, `Too many wrong passwords: wait ${wait} minute${wait === 1 ? '' : 's'}`, { wait });
    const b = await readBody(req);
    const [salt, want] = hash ? hash.split(':') : ['', ''];
    if (typeof b.password !== 'string' || (hash ? !same(await pbkdf2(b.password, salt), want) : b.password !== DEFAULT_PW)) {
      await db.prepare('INSERT INTO tries (ip, at) VALUES (?, ?)').bind(ipOf(req), Date.now()).run();
      const r = await db.prepare('SELECT COUNT(*) AS n FROM tries WHERE ip = ?').bind(ipOf(req)).first();
      return fail(403, 'Wrong password', { left: Math.max(0, 5 - r.n) });
    }
    return json({ ok: true, ...(await newDevice(db, b.device)) });
  }
  if (path === 'logout' && req.method === 'POST') {
    if (me) await db.prepare('DELETE FROM devices WHERE id = ?').bind(me.id).run();
    return json({ ok: true });
  }

  // ---- Reading: with the password, or by anyone while the library is read-only for them ----
  // A key that is no longer good (the device was removed, or the password changed) is told so, so it asks again
  if (!me && /^Bearer \S/.test(req.headers.get('Authorization') || '') && path !== 'logout') return fail(401, 'This device needs the church password again');
  const canRead = !!me || mode === 'readonly';
  if (path === 'list' || path === 'file' || path === 'files' || path === 'revs') {
    if (!canRead) return fail(401, 'The church password is needed to open this library');
    if (path === 'revs') {
      const r = await db.prepare("SELECT k, v FROM meta WHERE k LIKE 'rev:%'").all();
      const revs = {}; for (const x of r.results) revs[x.k.slice(4)] = +x.v;
      return json({ revs, bulk: BULK });
    }
    if (path === 'list') {
      const dir = q('dir');
      if (!validDir(dir)) return fail(400, 'Unknown folder');
      const rev = +((await getMeta(db, 'rev:' + dir)) || 0);
      if (q('since') !== null && +q('since') === rev) return json({ rev, same: true, bulk: BULK });
      const r = await db.prepare('SELECT name, mtime, size, parts, blob FROM files WHERE dir = ? AND binned = 0').bind(dir).all();
      return json({ rev, files: r.results, bulk: BULK });
    }
    if (path === 'files') {   // 1.0.1: many small one-piece files in one answer (a new device's 400 songs took 400 requests)
      const blobs = [...new Set(String(q('blobs') || '').split(','))];
      if (blobs.length > BULK || blobs.some(b => !/^[0-9a-f]{16,40}$/.test(b))) return fail(400, 'Unknown files');
      // only files of one small piece: any other is simply not in the answer, and is read by itself (file)
      const r = await db.prepare(`SELECT blob, data FROM parts WHERE i = 0 AND blob IN (${blobs.map(() => '?').join(',')}) AND LENGTH(data) <= ${BULK_PART} AND NOT EXISTS (SELECT 1 FROM parts p WHERE p.blob = parts.blob AND p.i = 1)`).bind(...blobs).all();
      // each file found: the length of its name (1 byte), its name, its length (4 bytes), its bytes
      const rows = r.results.map(x => [enc.encode(x.blob), new Uint8Array(x.data)]);
      const out = new Uint8Array(rows.reduce((n, [k, d]) => n + 5 + k.length + d.length, 0)), view = new DataView(out.buffer);
      let o = 0;
      for (const [k, d] of rows) { out[o++] = k.length; out.set(k, o); o += k.length; view.setUint32(o, d.length); o += 4; out.set(d, o); o += d.length; }
      return new Response(out, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', ...CORS } });
    }
    const blob = q('blob'), i = +q('i') || 0;
    if (!/^[0-9a-f]{16,40}$/.test(blob || '')) return fail(400, 'Unknown file');
    const p = await db.prepare('SELECT data FROM parts WHERE blob = ? AND i = ?').bind(blob, i).first();
    if (!p) return fail(404, 'That file is no longer there');
    // 0.0.1: D1 gives a BLOB back as an Array of numbers (Miniflare and Node's SQLite give bytes): always send bytes
    return new Response(new Uint8Array(p.data), { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', ...CORS } });
  }

  // ---- Everything else needs the password (a device that entered it) ----
  if (!me) return fail(401, 'The church password is needed to change the library');
  const now = Date.now();
  if (path === 'part' && req.method === 'POST') {   // one piece of a file being saved (put/commit makes it the file)
    const blob = q('blob'), i = +q('i');
    if (!/^[0-9a-f]{32}$/.test(blob || '') || !(i >= 0 && i * PART < MAX_FILE)) return fail(i * PART >= MAX_FILE ? 413 : 400, i * PART >= MAX_FILE ? `Too big: a file can be up to ${MAX_FILE / 1048576} MB` : 'Bad piece');
    const data = new Uint8Array(await req.arrayBuffer());
    if (data.length > PART) return fail(413, 'Piece too big');
    await db.prepare('INSERT OR REPLACE INTO parts (blob, i, data) VALUES (?, ?, ?)').bind(blob, i, data).run();
    return json({ ok: true });
  }
  if (path === 'put' && req.method === 'POST') {   // a whole small file, or the last step of a big one (commit)
    const dir = q('dir'), name = q('name');
    if (!validDir(dir) || !validName(name)) return fail(400, 'Bad file name');
    let blob = q('blob'), parts = +q('parts') || 1, size = +q('size') || 0;
    const stmts = [];
    if (!blob) {   // the bytes came with this request
      const data = new Uint8Array(await req.arrayBuffer());
      if (data.length > PART) return fail(413, 'Too big for one piece');
      blob = randomHex(16); parts = 1; size = data.length;
      stmts.push(db.prepare('INSERT INTO parts (blob, i, data) VALUES (?, 0, ?)').bind(blob, data));
    } else {
      if (!/^[0-9a-f]{32}$/.test(blob)) return fail(400, 'Bad file');
      if (size > MAX_FILE) { await db.prepare('DELETE FROM parts WHERE blob = ?').bind(blob).run(); return fail(413, `Too big: a file can be up to ${MAX_FILE / 1048576} MB`); }
      const c = await db.prepare('SELECT COUNT(*) AS n FROM parts WHERE blob = ?').bind(blob).first();
      if (c.n !== parts) return fail(409, 'Not every piece arrived: save again');
    }
    stmts.push(db.prepare('UPDATE files SET binned = 1, binned_at = ? WHERE dir = ? AND name = ? AND binned = 0').bind(now, dir, name));
    stmts.push(db.prepare('INSERT INTO files (dir, name, mtime, size, parts, blob, by_dev) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(dir, name, now, size, parts, blob, me.id));
    stmts.push(bump(db, dir));
    await db.batch(stmts);
    return json({ id: blob + '.' + parts, mtime: now, size });
  }
  if (path === 'trash' && req.method === 'POST') {
    const b = await readBody(req);
    if (!validDir(b.dir) || !validName(b.name)) return fail(400, 'Bad file name');
    await db.batch([db.prepare('UPDATE files SET binned = 1, binned_at = ? WHERE dir = ? AND name = ? AND binned = 0').bind(now, b.dir, b.name), bump(db, b.dir)]);
    return json({ ok: true });
  }
  if (path === 'backup' && req.method === 'GET') {
    const r = await db.prepare('SELECT id, made, by_dev, files FROM backups ORDER BY id DESC LIMIT 1').first();
    return json(r ? { made: r.made, by: r.by_dev, files: r.files } : { made: 0 });
  }
  if (path === 'backup' && req.method === 'POST') {   // the weekly backup: the list of files as they are (the bytes aren't copied: a version is never changed)
    const b = await readBody(req);
    const n = await db.prepare('SELECT COUNT(*) AS n FROM files WHERE binned = 0').first();
    const ins = await db.prepare('INSERT INTO backups (made, by_dev, files) VALUES (?, ?, ?)').bind(now, String(b.by || me.name || ''), n.n).run();
    const id = ins.meta.last_row_id;
    await db.prepare('INSERT INTO backup_files (backup, dir, name, mtime, size, parts, blob) SELECT ?, dir, name, mtime, size, parts, blob FROM files WHERE binned = 0').bind(id).run();
    // keep the last two backups; free what nothing needs any more (binned over 30 days ago and in no backup kept)
    await db.batch([
      db.prepare('DELETE FROM backup_files WHERE backup NOT IN (SELECT id FROM backups ORDER BY id DESC LIMIT 2)'),
      db.prepare('DELETE FROM backups WHERE id NOT IN (SELECT id FROM backups ORDER BY id DESC LIMIT 2)'),
      db.prepare('DELETE FROM files WHERE binned = 1 AND binned_at < ? AND blob NOT IN (SELECT blob FROM backup_files)').bind(now - KEEP_BIN_MS),
      db.prepare('DELETE FROM parts WHERE blob NOT IN (SELECT blob FROM files) AND blob NOT IN (SELECT blob FROM backup_files)')
    ]);
    return json({ made: now, files: n.n, by: String(b.by || '') });
  }
  if (path === 'restore' && req.method === 'POST') {   // back to the last backup (Reports stay: they are a record, not library)
    const bk = await db.prepare('SELECT id, made FROM backups ORDER BY id DESC LIMIT 1').first();
    if (!bk) return fail(404, 'There is no backup in Cloudflare yet');
    const changed = await db.prepare(`SELECT COUNT(*) AS n FROM backup_files bf WHERE bf.backup = ? AND bf.dir != 'reports' AND NOT EXISTS
      (SELECT 1 FROM files f WHERE f.binned = 0 AND f.dir = bf.dir AND f.name = bf.name AND f.blob = bf.blob)`).bind(bk.id).first();
    const extra = await db.prepare(`SELECT COUNT(*) AS n FROM files f WHERE f.binned = 0 AND f.dir != 'reports' AND NOT EXISTS
      (SELECT 1 FROM backup_files bf WHERE bf.backup = ? AND bf.dir = f.dir AND bf.name = f.name AND bf.blob = f.blob)`).bind(bk.id).first();
    await db.batch([
      db.prepare(`UPDATE files SET binned = 1, binned_at = ? WHERE binned = 0 AND dir != 'reports' AND NOT EXISTS
        (SELECT 1 FROM backup_files bf WHERE bf.backup = ? AND bf.dir = files.dir AND bf.name = files.name AND bf.blob = files.blob)`).bind(now, bk.id),
      db.prepare(`INSERT INTO files (dir, name, mtime, size, parts, blob, by_dev) SELECT dir, name, ?, size, parts, blob, ? FROM backup_files bf
        WHERE bf.backup = ? AND bf.dir != 'reports' AND NOT EXISTS (SELECT 1 FROM files f WHERE f.binned = 0 AND f.dir = bf.dir AND f.name = bf.name)`).bind(now, me.id, bk.id),
      ...DIRS.map(d => bump(db, d))
    ]);
    return json({ copied: changed.n, binned: Math.max(0, extra.n - 0), made: bk.made });
  }
  if (path === 'devices') {
    const r = await db.prepare('SELECT id, name, kind, made, seen FROM devices ORDER BY seen DESC').all();
    return json({ devices: r.results, me: me.id, mode });
  }
  if (path === 'remove-device' && req.method === 'POST') {
    const b = await readBody(req);
    await db.prepare('DELETE FROM devices WHERE id = ?').bind(String(b.id || '')).run();
    return json({ ok: true });
  }
  if (path === 'mode' && req.method === 'POST') {
    const b = await readBody(req);
    if (!['readonly', 'closed'].includes(b.mode)) return fail(400, 'Unknown choice');
    await setMeta(db, 'mode', b.mode).run();
    return json({ ok: true, mode: b.mode });
  }
  if (path === 'password' && req.method === 'POST') {   // a new password: every other device has to enter it again
    const b = await readBody(req);
    if (typeof b.password !== 'string' || b.password.length < 10) return fail(400, 'The password needs at least 10 characters');
    const salt = randomHex(16);
    await db.batch([setMeta(db, 'pw', salt + ':' + await pbkdf2(b.password, salt)), db.prepare('DELETE FROM devices WHERE id != ?').bind(me.id)]);
    return json({ ok: true });
  }
  if (path === 'name' && req.method === 'POST') {
    const b = await readBody(req);
    await setMeta(db, 'name', String(b.name || '').slice(0, 80)).run();
    return json({ ok: true });
  }
  return fail(404, 'Unknown request');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      try { return await api(req, env, url); }
      catch (e) { return fail(500, 'The library on Cloudflare had a problem: ' + (e && e.message || e)); }
    }
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Not found', { status: 404 });
  }
};
