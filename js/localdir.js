/* The library folder on this computer (17.4).
   A copy of the church's Google Drive library in an ordinary folder — Songs, Bibles, Backgrounds, Custom, Videos,
   Schedules and settings.json, as in Drive — kept up to date ONE WAY: Google Drive → this folder. Nothing is ever
   sent from the folder to Google Drive, and a file changed or deleted here by hand is simply replaced from Drive.
   The desktop app and the website (Chrome or Edge on a computer) can share one folder, so a computer downloads the
   library only once — also after the browser's data has been cleared.
   Which Drive version each file is (Drive id, modified time, size) is kept in .worshiplink-library.json; a file
   is only used while it is exactly the version Google Drive lists.
   Back ends: the desktop app's own file access (window.cmDesktop.library), or the browser's File System Access API. */
(function () {
  'use strict';
  const INDEX = '.worshiplink-library.json';
  const README = 'READ ME.txt';
  const DIRS = { songs: 'Songs', bibles: 'Bibles', schedules: 'Schedules', backgrounds: 'Backgrounds', custom: 'Custom', videos: 'Videos', templates: 'Templates', reports: 'Reports', root: '' };
  const desk = () => (window.cmDesktop && window.cmDesktop.library) || null;
  // Phones and tablets keep their own copy in the browser, as before: the folder is for computers (17.4.1).
  // Chrome on Android can pick folders since version 132, so without this it would be offered there too.
  function handheld() {
    const ua = navigator.userAgent || '', d = navigator.userAgentData, touch = navigator.maxTouchPoints || 0;
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (d && (d.mobile || /Android/i.test(d.platform || '')))) return true;
    if (/Macintosh/i.test(ua) && touch > 1) return true;   // an iPad (it says it is a Mac; Macs have no touch screen)
    // An Android tablet showing the "desktop site" says it is Linux: a touch screen and no mouse or trackpad give it away.
    try { return /Linux/i.test(ua) && !/CrOS/i.test(ua) && touch > 0 && !matchMedia('(any-pointer: fine)').matches; }
    catch (e) { return false; }
  }
  const isHandheld = handheld();
  const canPick = () => typeof window.showDirectoryPicker === 'function' && !isHandheld;
  const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', json: 'application/json', txt: 'text/plain' };
  const mimeOf = p => MIME[(p.split('.').pop() || '').toLowerCase()] || '';
  const enc = s => new TextEncoder().encode(s);

  let be = null;               // the folder, while it can be read and written
  let pending = null;          // browser: the folder chosen before, waiting for the browser's OK (needs a click)
  let idx = { files: {} };     // 'Songs/Amazing Grace.txt' -> { id, mtime, size, file } (+ offline: true, see write)
  let dirty = new Map();       // changes not yet written to the index file (entry, or null = removed)
  let saveTimer = null, account = '', warned = false;
  // 1.0.0: the desktop app's Offline mode writes into this folder; the index then says mode 'offline'. The website
  // (Chrome or Edge on the same computer) leaves the folder alone meanwhile, so it doesn't replace those changes.
  let mode = '', forceSave = false, heldBack = false;
  const listeners = new Set();
  const notify = () => listeners.forEach(f => { try { f(); } catch (e) { /* ignore */ } });
  let onWarn = null;

  const relOf = (key, name) => (DIRS[key] ? DIRS[key] + '/' : '') + name;
  const inKey = (key, r) => key === 'root' ? !r.includes('/') : r.startsWith(DIRS[key] + '/');

  /* ---------- File names: what Drive allows isn't always allowed on Windows ---------- */
  const BAD = /[<>:"/\\|?*\u0000-\u001f]/g;
  function safeName(name) {
    let n = String(name).replace(BAD, '_').replace(/[. ]+$/, '');
    if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n)) n = '_' + n;
    return n || '_';
  }
  function fileFor(r) {
    const have = idx.files[r];
    if (have && have.file) return have.file;
    const cut = r.lastIndexOf('/');
    let f = (cut >= 0 ? r.slice(0, cut + 1) : '') + safeName(r.slice(cut + 1));
    const taken = new Set(Object.entries(idx.files).filter(([k]) => k !== r).map(([, v]) => v.file.toLowerCase()));
    if (taken.has(f.toLowerCase())) {
      const m = f.match(/^(.*?)(\.[^./]*)?$/);
      let k = 2;
      while (taken.has(`${m[1]} (${k})${m[2] || ''}`.toLowerCase())) k++;
      f = `${m[1]} (${k})${m[2] || ''}`;
    }
    return f;
  }

  /* ---------- Back ends ---------- */
  function browserBackend(root) {
    async function at(path, create) {
      const parts = path.split('/'), name = parts.pop();
      let d = root;
      for (const p of parts) d = await d.getDirectoryHandle(p, { create });
      return { d, name };
    }
    async function getFile(path) {
      try { const { d, name } = await at(path, false); return await (await d.getFileHandle(name)).getFile(); }
      catch (e) { if (e && e.name === 'NotAllowedError') throw e; return null; }
    }
    return {
      kind: 'browser', label: root.name, handle: root,
      readBlob: getFile,
      async read(path) { const f = await getFile(path); return f ? new Uint8Array(await f.arrayBuffer()) : null; },
      async size(path) { const f = await getFile(path); return f ? f.size : -1; },
      async write(path, data) {
        const { d, name } = await at(path, true);
        const w = await (await d.getFileHandle(name, { create: true })).createWritable();
        try { await w.write(data); await w.close(); } catch (e) { try { await w.abort(); } catch (x) { /* ignore */ } throw e; }
      },
      async remove(path) { try { const { d, name } = await at(path, false); await d.removeEntry(name); } catch (e) { /* already gone */ } },
      async isEmpty() { for await (const k of root.keys()) { if (k !== INDEX) return false; } return true; }
    };
  }
  function desktopBackend(info) {
    const L = desk();
    return {
      kind: 'desktop', label: info.path,
      async readBlob(path) { const b = await L.read(path); return b ? new Blob([b], { type: mimeOf(path) }) : null; },
      async read(path) { const b = await L.read(path); return b ? new Uint8Array(b) : null; },
      size: path => L.size(path),
      async write(path, data) { await L.write(path, data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data); },
      remove: path => L.remove(path),
      isEmpty: () => L.isEmpty()
    };
  }

  /* ---------- The index of what is in the folder ---------- */
  async function readIndexFile() {
    try { const b = await be.read(INDEX); if (b) { const j = JSON.parse(new TextDecoder().decode(b)); if (j && j.files) return j; } }
    catch (e) { if (e && e.name === 'NotAllowedError') throw e; }
    return null;
  }
  async function loadIndex() {
    const j = await readIndexFile();
    idx = j || { files: {} };
    dirty = new Map();
  }
  function remember(r, entry) {
    if (entry) idx.files[r] = entry; else delete idx.files[r];
    dirty.set(r, entry);
    clearTimeout(saveTimer); saveTimer = setTimeout(saveIndex, 1500);
  }
  // Written from what is on disk now plus this device's changes: the desktop app and the website may both keep
  // the same folder up to date.
  // 1.0.0: one save at a time (Offline mode saves the index after every change; two at once could each miss the
  // other's change).
  let saving = Promise.resolve();
  function saveIndex() { const p = saving.then(saveIndexNow, saveIndexNow); saving = p.catch(() => {}); return p; }
  async function saveIndexNow() {
    clearTimeout(saveTimer); saveTimer = null;
    if (!be || (!dirty.size && !forceSave && (!account || idx.account === account))) return;
    const changes = dirty; dirty = new Map();
    const force = forceSave; forceSave = false;
    try {
      const disk = await readIndexFile();
      if (holdBack(disk)) return;
      const files = disk ? disk.files : {};
      for (const [r, e] of changes) { if (e) files[r] = e; else delete files[r]; }
      const next = { app: 'worshiplink-library', version: 1, account: account || (disk && disk.account) || idx.account || '', updated: Date.now(), files };
      if (mode) next.mode = mode;
      await be.write(INDEX, enc(JSON.stringify(next)));
      for (const [r, e] of dirty) { if (e) files[r] = e; else delete files[r]; }   // changed meanwhile: saved next time
      idx = next;
    } catch (e) {
      for (const [r, en] of changes) if (!dirty.has(r)) dirty.set(r, en);
      if (force) forceSave = true;
      failed(e);
    }
  }
  // The website, when the desktop app on this computer is in Offline mode: stop using the folder (until reloaded).
  function holdBack(disk) {
    if (desk() || !disk || disk.mode !== 'offline') return false;
    be = null; pending = null; idx = { files: {} }; dirty = new Map(); heldBack = true;
    notify();
    return true;
  }
  function failed(e) {
    if (e && e.name === 'NotAllowedError' && be && be.kind === 'browser') { pending = be.handle; be = null; notify(); }
    if (!warned && onWarn) { warned = true; onWarn('Could not write to the library folder on this computer: ' + ((e && e.message) || e)); }
  }
  async function readme() {
    try {
      if (await be.size(README) >= 0) return;
      await be.write(README, enc([
        'WorshipLink - library folder on this computer',
        '',
        'A copy of the church\'s WorshipLink library in Google Drive (the "WorshipLink" folder), kept',
        'up to date by the WorshipLink desktop app and website (Chrome or Edge) on this computer. Both can use this',
        'folder, so the library is downloaded only once, also after the browser\'s data has been cleared.',
        '',
        'It is updated one way: Google Drive -> this folder. Don\'t change files here: make changes in the',
        'app (they go to Google Drive and come back here). A file changed or deleted here is replaced',
        'from Google Drive.',
        '',
        'In the desktop app\'s Offline mode (Settings -> Library) this folder IS the library: changes are saved',
        'here only. Switching back to Online wipes them and copies the library from Google Drive again.',
        '',
        'Don\'t move this folder into a Google Drive folder on this computer (it would be uploaded again).',
        'It can also be used as a backup: WorshipLink -> Import a library folder...'
      ].join('\r\n') + '\r\n'));
    } catch (e) { /* not needed for anything */ }
  }

  /* ---------- Use from the Drive module ---------- */
  // The file of exactly this Drive version (e = { id, mtime, size }), if the folder has it: bytes, or a Blob for videos.
  // 17.7.3: the folder is often in Documents, which OneDrive may be syncing; a read or write that takes longer than
  // this no longer holds up the app (a read is downloaded from Google Drive instead; a write finishes in the background).
  const DISK_LIMIT = 6000;
  const timeLimit = (p, ms, fallback) => Promise.race([p, new Promise(r => setTimeout(() => r(fallback), ms))]);
  function get(key, name, e, asBlob) { return timeLimit(getNow(key, name, e, asBlob), DISK_LIMIT, null); }
  async function getNow(key, name, e, asBlob) {
    if (!be) return null;
    const ent = idx.files[relOf(key, name)];
    if (!ent || ent.id !== e.id || ent.mtime !== e.mtime || ent.size !== e.size) return null;
    try {
      if (asBlob) { const b = await be.readBlob(ent.file); return b && b.size === e.size ? b : null; }
      const b = await be.read(ent.file);
      return b && b.length === e.size ? b : null;
    } catch (err) { failed(err); return null; }
  }
  async function has(key, name, e) {
    if (!be) return false;
    const ent = idx.files[relOf(key, name)];
    if (!ent || ent.id !== e.id || ent.mtime !== e.mtime || ent.size !== e.size) return false;
    try { return (await be.size(ent.file)) === e.size; } catch (err) { return false; }
  }
  // Keep this Drive version (bytes or Blob) in the folder.
  function put(key, name, e, data) { return timeLimit(putNow(key, name, e, data), DISK_LIMIT, undefined); }
  async function putNow(key, name, e, data) {
    if (!be) return;
    const r = relOf(key, name), old = idx.files[r], file = fileFor(r);
    try {
      await be.write(file, data);
      if (old && old.file && old.file !== file) await be.remove(old.file);
      remember(r, { id: e.id, mtime: e.mtime, size: e.size, file });
    } catch (err) { failed(err); }
  }
  async function drop(key, name) {
    if (!be) return;
    const r = relOf(key, name), ent = idx.files[r];
    if (!ent) return;
    try { await be.remove(ent.file); } catch (err) { /* ignore */ }
    remember(r, null);
    if (mode === 'offline') await saveIndex();   // deleted in Offline mode: noted at once, like a save
  }
  // After a complete Google Drive listing of one folder: what Drive no longer has goes from here too.
  async function prune(key, map) {
    if (!be) return;
    const pre = DIRS[key] ? DIRS[key] + '/' : '';
    const gone = Object.keys(idx.files).filter(r => inKey(key, r) && !map.has(r.slice(pre.length)));
    if (!gone.length) return;
    if (!desk() && holdBack(await readIndexFile().catch(() => null))) return;   // files the desktop app's Offline mode made: not ours to remove
    for (const r of gone) await drop(key, r.slice(pre.length));
  }

  /* ---------- 1.0.0: Offline mode (desktop app): the folder is the library, read and written here ---------- */
  // Saves a file (bytes or a Blob) as a new version made on this computer. Unlike put(), a failure is passed on (the
  // app then says it could not save). keepId: the same file under a new name (a renamed schedule).
  async function write(key, name, data, keepId) {
    if (!be) throw new Error('The library folder on this computer can’t be used');
    const r = relOf(key, name), old = idx.files[r], file = fileFor(r);
    const size = data instanceof Blob ? data.size : data.length;
    const e = { id: keepId || 'offline:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
                mtime: Math.max(Date.now(), old ? old.mtime + 1 : 0), size, file, offline: true };
    await be.write(file, data);
    if (old && old.file && old.file !== file) { try { await be.remove(old.file); } catch (err) { /* ignore */ } }
    remember(r, e);
    await saveIndex();   // at once: the index must say which version the file is, also if the app is closed right away
    return { id: e.id, mtime: e.mtime, size: e.size };
  }
  // Back to Online: every file saved in Offline mode goes (the Google Drive versions are copied in again, also of the
  // files deleted in Offline mode), and the folder is no longer marked as in Offline mode. Returns how many went.
  async function wipeOffline() {
    if (!be) { mode = ''; return 0; }
    let n = 0;
    for (const [r, e] of Object.entries(idx.files)) {
      if (!e.offline && !String(e.id).startsWith('offline:')) continue;
      try { await be.remove(e.file); } catch (err) { /* ignore */ }
      remember(r, null); n++;
    }
    mode = ''; forceSave = true;
    await saveIndex();
    return n;
  }
  // Desktop app: Offline mode on or off for this folder (kept in the index, so it also holds after a restart).
  async function setMode(m) {
    mode = m === 'offline' ? 'offline' : '';
    if (!be) return;
    forceSave = true;
    await saveIndex();
    if (forceSave) throw new Error('Could not write to the library folder on this computer');
  }
  // 1.0.0 (public): the files made in Offline mode, as File objects named like an exported library folder
  // ("Songs/x.txt"), so they can be copied into a new, empty Google Drive library before Offline mode is left.
  async function offlineFiles() {
    if (!be) return [];
    const out = [];
    for (const [r, e] of Object.entries(idx.files)) {
      if (!e.offline && !String(e.id).startsWith('offline:')) continue;
      const blob = await be.readBlob(e.file);
      if (!blob) continue;
      const f = new File([blob], r.split('/').pop(), { type: blob.type || mimeOf(r) });
      Object.defineProperty(f, 'webkitRelativePath', { value: r });
      out.push(f);
    }
    return out;
  }
  // 1.0.0 (public): a plain copy of these files in a folder of its own inside the library folder. It isn't part of the
  // library (nothing indexes, reads or tidies it): a safety copy, made before an Offline library is copied into Google Drive.
  async function saveCopy(files, dir) {
    if (!be) throw new Error('The library folder on this computer can’t be used');
    const base = safeName(dir);
    for (const f of files) await be.write(base + '/' + String(f.webkitRelativePath || f.name).split('/').map(safeName).join('/'), f);
    return base;
  }
  // 1.5.0: the same files by name, each read only when asked for (the copy saved before going back Online: a library
  // with videos is never in memory whole)
  function offlineEntries() {
    if (!be) return [];
    return Object.entries(idx.files).filter(([, e]) => e.offline || String(e.id).startsWith('offline:'))
      .map(([r, e]) => ({ name: r, size: e.size || 0, read: () => be.readBlob(e.file) }));
  }
  const offlineCount = () => Object.values(idx.files).filter(e => e.offline || String(e.id).startsWith('offline:')).length;
  // What the folder holds for one Drive folder, in the shape of a Drive listing (for loading without Google).
  function listing(key) {
    const pre = DIRS[key] ? DIRS[key] + '/' : '', out = new Map();
    for (const [r, e] of Object.entries(idx.files)) if (inKey(key, r)) out.set(r.slice(pre.length), { id: e.id, mtime: e.mtime, size: e.size });
    return out;
  }
  function counts() {
    const c = { songs: 0, bibles: 0, backgrounds: 0, custom: 0, videos: 0, schedules: 0 };
    for (const r of Object.keys(idx.files)) for (const k of Object.keys(c)) if (inKey(k, r)) c[k]++;
    return c;
  }

  /* ---------- Connecting ---------- */
  async function use(backend) {
    await saveIndex();
    be = backend; pending = null; warned = false; heldBack = false;
    await loadIndex();
    if (holdBack(idx)) return;
    mode = desk() && idx.mode === 'offline' ? 'offline' : '';
    await readme();
    notify();
  }
  // At start: the desktop app's folder, or the folder this browser was given before (if it still may use it).
  async function init() {
    be = null; pending = null;
    try {
      if (desk()) {
        const info = await desk().info();
        if (info && info.enabled && info.path) await use(desktopBackend(info));
      } else if (canPick()) {
        const h = await CMStore.getKV('pcFolder', null);
        if (h && typeof h.queryPermission === 'function') {
          if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') await use(browserBackend(h));
          else pending = h;
        }
      }
    } catch (e) { be = null; }
    notify();
    return !!be;
  }
  // Choose the folder (a click is needed). Returns false if cancelled. A non-empty folder that isn't a library
  // copy is checked with `confirmNonEmpty` first (it shouldn't be the Google Drive or OneDrive folder itself).
  async function choose(confirmNonEmpty) {
    if (desk()) {
      const info = await desk().choose();
      if (!info || !info.path) return false;
      if (/(^|[\\/])(My Drive|Google Drive|GoogleDrive|Shared drives)([\\/]|$)/i.test(info.path) && confirmNonEmpty && !confirmNonEmpty(info.path)) {
        await desk().setEnabled(false);
        return false;
      }
      await use(desktopBackend(info));
      return true;
    }
    if (!canPick()) throw new Error(isHandheld ? 'Phones and tablets keep the library in the browser: the library folder is for computers.' : 'This browser can’t keep the library in a folder. Use Chrome or Edge on a computer, or the desktop app.');
    let h;
    try { h = await window.showDirectoryPicker({ id: 'worshiplink-library', mode: 'readwrite', startIn: 'documents' }); }
    catch (e) { if (e && e.name === 'AbortError') return false; throw e; }
    const b = browserBackend(h);
    if (!(await b.size(INDEX) >= 0) && !(await b.isEmpty()) && confirmNonEmpty && !confirmNonEmpty(h.name)) return false;
    await CMStore.setKV('pcFolder', h);
    await use(b);
    return true;
  }
  // Browser: the folder chosen before, after the browser asks for its OK again (a click is needed).
  async function reconnect() {
    const h = pending;
    if (!h) return false;
    try { if ((await h.requestPermission({ mode: 'readwrite' })) !== 'granted') return false; } catch (e) { return false; }
    await use(browserBackend(h));
    return true;
  }
  // Desktop: use the folder again (the one set before, or Documents/WorshipLink Library).
  async function start() {
    if (!desk()) return false;
    const info = await desk().setEnabled(true);
    if (!info || !info.path) return false;
    await use(desktopBackend(info));
    return true;
  }
  // Stop using the folder on this device (the folder and its files stay).
  async function stop() {
    await saveIndex();
    if (desk()) { try { await desk().setEnabled(false); } catch (e) { /* ignore */ } }
    else { try { await CMStore.setKV('pcFolder', null); } catch (e) { /* ignore */ } }
    be = null; pending = null; idx = { files: {} }; dirty = new Map(); mode = ''; heldBack = false;
    notify();
  }
  function setAccount(email) {
    account = email || '';
    if (be && account && idx.account !== account) { clearTimeout(saveTimer); saveTimer = setTimeout(saveIndex, 1500); }
  }

  window.addEventListener('pagehide', () => { saveIndex(); });

  window.CMLocal = {
    init, choose, reconnect, start, stop, get, has, put, drop, prune, listing, counts, saveIndex, setAccount, safeName,
    write, wipeOffline, setMode, offlineCount, offlineFiles, offlineEntries, saveCopy,
    get mode() { return mode; },
    get heldBack() { return heldBack; },   // website: not used because the desktop app here is in Offline mode
    onChange: f => listeners.add(f),
    set onWarn(f) { onWarn = f; },
    open: () => { const d = desk(); return d && be ? d.open() : false; },
    get connected() { return !!be; },
    get needsPermission() { return !be && !!pending; },
    get available() { return !!desk() || canPick(); },
    get isDesktop() { return !!desk(); },
    get handheld() { return !desk() && isHandheld; },
    get label() { return be ? be.label : pending ? pending.name : ''; },
    get account() { return idx.account || ''; },
    get count() { return Object.keys(idx.files).length; }
  };
})();
