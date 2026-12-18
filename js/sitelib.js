/* The OLD library that was published with the website (church-app/library, used up to v16). Since v17 the library
   lives in Google Drive; this file is only used for the one-time copy into Google Drive (Settings → Library →
   "Copy into Google Drive"). It reads:
     library/index.json            the list of files (a website can't list its own folders)
     library/Songs/*.txt           one song per file ("Title -by- Artist.txt")
     library/Bibles/*.xml(.gz)     Bible translations
     library/Backgrounds/*.jpg     background images
     library/Schedules/*.json      saved service schedules
     library/settings.json         slide style
   After the copy, the library folder can be left out of the website. */
(function () {
  'use strict';
  const BASE = new URL('library/', location.href);
  const DIRS = { songs: 'Songs', bibles: 'Bibles', schedules: 'Schedules', backgrounds: 'Backgrounds' };
  let index = null, indexAt = 0;

  class ReadOnlyError extends Error {
    constructor() {
      super('The library comes from the website. Put the file in the library folder and upload the web app again (Settings → Library).');
      this.name = 'ReadOnlyError';
    }
  }
  const readOnly = async () => { throw new ReadOnlyError(); };

  // Folder names as listed in index.json (the website is case-sensitive: "songs" and "Songs" are different folders)
  const dirOf = key => encodeURIComponent((index && index.dirs && index.dirs[key]) || DIRS[key]);
  const urlOf = (key, name) => new URL((key ? dirOf(key) + '/' : '') + encodeURIComponent(name), BASE).href;
  async function get(url, asJson) {
    let res;
    try { res = await fetch(url, { cache: 'no-cache' }); }
    catch (e) { throw new Error('No connection to the website (fetch failed)'); }
    // A site set up to answer unknown addresses with its start page sends HTML instead of "404 not found"
    const page = res.ok && /text\/html/i.test(res.headers.get('content-type') || '') && !/\.html?$/i.test(new URL(url).pathname);
    if (!res.ok || page) {
      const status = page ? 404 : res.status;
      const e = new Error(`${status} ${decodeURIComponent(url.split('/library/')[1] || url)}`); e.status = status; throw e;
    }
    return asJson ? res.json() : new Uint8Array(await res.arrayBuffer());
  }
  async function gunzip(bytes) {
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;   // already unpacked on the way (served with Content-Encoding: gzip)
    const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }

  const EMPTY = { songs: [], bibles: [], schedules: [], backgrounds: [], settings: null };
  async function loadIndex() {
    try { index = Object.assign({}, EMPTY, await get(new URL('index.json', BASE).href, true)); }
    catch (e) { if (e.status === 404) index = Object.assign({ missing: true }, EMPTY); else throw e; }
    indexAt = Date.now();
    return index;
  }
  // One index read serves a whole refresh (songs, Bibles, settings, backgrounds).
  async function ensureIndex() { if (!index || Date.now() - indexAt > 5000) await loadIndex(); return index; }

  async function pool(items, n, fn) {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
  }

  const songId = name => 'f:' + name.toLowerCase();   // same ids as the folder on the computer, so schedules match

  async function readSongs(cache) {
    const ix = await ensureIndex();
    const songs = [], newCache = new Map(), missing = [];
    await pool(ix.songs, 8, async e => {
      const c = cache && cache.get(e.name);
      let song;
      if (c && c.mtime === e.mtime && c.size === e.size) song = c.song;
      else {
        try { song = CMSongs.fromFile(e.name, CMZip.decodeText(await get(urlOf('songs', e.name)))); }
        catch (err) { if (err.status) { missing.push(e.name); return; } throw err; }
        song.id = songId(e.name); song.file = e.name;
      }
      song.mtime = e.mtime;
      if (!song.sections.length) return;
      songs.push(song);
      newCache.set(e.name, { mtime: e.mtime, size: e.size, song });
    });
    return { songs, cache: newCache, missing };
  }

  async function readBibles(cache) {
    const ix = await ensureIndex();
    const out = [], newCache = new Map(), errors = [];
    for (const e of ix.bibles) {
      const c = cache && cache.get(e.name);
      let bible;
      // Same name and size = same Bible (timestamps change when the folder is unzipped or copied; Bibles are big)
      if (c && c.size === e.size) bible = c.bible;
      else {
        try {
          let bytes = await get(urlOf('bibles', e.name));
          if (/\.gz$/i.test(e.name)) bytes = await gunzip(bytes);
          bible = CMBible.parseBibleXml(bytes, e.name.replace(/\.gz$/i, ''));
        } catch (err) { if (/fetch failed/.test(err.message)) throw err; errors.push(`${e.name}: ${err.message}`); continue; }
      }
      bible.file = e.name;
      out.push(bible);
      newCache.set(e.name, { mtime: e.mtime, size: e.size, bible });
    }
    return { bibles: out, cache: newCache, errors };
  }

  async function listSchedules() { return (await ensureIndex()).schedules.map(e => ({ name: e.name, mtime: e.mtime })).sort((a, b) => b.mtime - a.mtime); }
  async function readSchedule(name) { return get(urlOf('schedules', name), true); }
  async function listBackgrounds() { return (await ensureIndex()).backgrounds.map(e => ({ name: e.name, mtime: e.mtime })); }
  async function readBackground(name) { return get(urlOf('backgrounds', name)); }
  async function settingsMtime() { const s = (await ensureIndex()).settings; return s ? s.mtime : 0; }
  async function readSettings() { try { return await get(urlOf('', 'settings.json'), true); } catch (e) { return null; } }

  window.CMSite = {
    ReadOnlyError, songId,
    readSongs, readBibles, listSchedules, readSchedule, listBackgrounds, readBackground, settingsMtime, readSettings,
    writeSong: readOnly, deleteSong: readOnly, writeBible: readOnly, deleteBible: readOnly,
    writeSchedule: readOnly, deleteSchedule: readOnly, writeBackground: readOnly, deleteBackground: readOnly, writeSettings: readOnly,
    songChangedOnDisk: async () => false,
    get info() { return index; },
    refreshIndex: loadIndex,
    readRaw: (key, name) => get(urlOf(key, name)),
    indexUrl: () => new URL('index.json', BASE).href
  };
})();
