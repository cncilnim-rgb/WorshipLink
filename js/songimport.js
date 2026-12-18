/* 1.5.0: Import songs from other programs. Everything is read here, on this computer: nothing is uploaded.
   CMSongImport.read(items) takes [{ file: File|Blob, path: 'folder/name.ext' }] and gives
     { songs: [{ song, from, note, file }], bibles: [{ name, bytes }], unreadable: [{ file, from, why }], ignored }
   Each file is looked inside (its name and folder don't matter), and read as
     WorshipLink .txt (and the .zip from Export all) · CCLI SongSelect (.txt, .usr) · OpenLyrics (.xml: OpenLP and others)
     · OpenSong · ChordPro (the chords are left out) · ProPresenter 6 and 5 (.pro6, .pro5) and its plain-text export
     · EasyWorship 6 and 7 (Songs.db and SongWords.db in its Data folder) · plain text (a blank line starts a new slide,
     the file name becomes the title).
   A song is { title, artist, key, ccli, copyright, sections: [{ label, lines }] }, as CMSongs reads WorshipLink's files:
   one entry per slide group, and parts of one section follow each other with the same label.
   ProPresenter 7 (.pro) files are a binary format: they are named as files that can't be read, with what to do instead. */
(function () {
  'use strict';
  const MAX_FILE = 64 * 1048576;    // a song file is a few KB; anything this big isn't one
  const MAX_DB = 1024 * 1048576;    // an EasyWorship database with thousands of songs and their words
  const MAX_SONGS = 50000;

  /* ---------- Small helpers ---------- */
  const decode = bytes => CMZip.decodeText(bytes);
  const tidy = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  const ccliOf = v => { const m = String(v == null ? '' : v).match(/\d{2,10}/); return m && +m[0] > 0 ? String(+m[0]) : ''; };
  const baseName = p => String(p || '').split(/[\\/]/).pop();
  const ext = p => { const b = baseName(p).toLowerCase(), i = b.lastIndexOf('.'); return i > 0 ? b.slice(i + 1) : ''; };
  const titleFromName = p => CMSongs.parseFilename(baseName(p).replace(/\.[a-z0-9]{1,9}$/i, '') + '.txt');
  const joinNames = list => [...new Set(list.flatMap(x => String(x || '').split(/\s*[|;]\s*|,\s+/)).map(tidy).filter(Boolean))].join(', ');

  // Section names: the usual English ones become WorshipLink's own spelling ("pre chorus 2" → "Pre-Chorus 2");
  // a few other languages are recognised as headers and kept as written.
  const CANON = { 'pre-chorus': 'Pre-Chorus', 'prechorus': 'Pre-Chorus', 'pre chorus': 'Pre-Chorus', 'post-chorus': 'Post-Chorus',
    'postchorus': 'Post-Chorus', 'post chorus': 'Post-Chorus', chorus: 'Chorus', verse: 'Verse', bridge: 'Bridge', tag: 'Tag',
    intro: 'Intro', outro: 'Outro', ending: 'Ending', interlude: 'Interlude', refrain: 'Refrain', vamp: 'Vamp',
    instrumental: 'Instrumental', coda: 'Coda', turnaround: 'Turnaround', misc: 'Misc', hook: 'Hook', channel: 'Channel', other: 'Other' };
  const WORDS = 'pre[ -]?chorus|post[ -]?chorus|chorus|verse|bridge|tag|intro|outro|ending|interlude|refrain|vamp|instrumental|coda|turnaround|misc|hook|channel'
    + '|strophe|vers|couplet|refrein|estrofa|coro|puente|pont|brug|br\u00fccke|ponte|ritornello|strofa|zwrotka|refren|k\u00f3rus|kor|verso';
  const HEAD = new RegExp(`^[\\[(]?\\s*(${WORDS})\\s*(\\d{1,2}[a-z]?)?\\s*(?:\\(?\\s*(?:[x\u00d7]\\s*\\d+|\\d+\\s*[x\u00d7])\\s*\\)?)?\\s*[\\])]?\\s*:?$`, 'i');
  function labelOf(word, num) {
    const w = String(word).toLowerCase().replace(/\s+/g, ' ');
    const name = CANON[w] || CANON[w.replace(/ /g, '-')] || (w.charAt(0).toUpperCase() + w.slice(1));
    return name + (num ? ' ' + String(num).toUpperCase() : '');
  }
  // "Verse 1", "[Chorus]", "Pre-Chorus 2:", "(Bridge)", "Chorus x2" → the label; anything else → ''
  function headerOf(line) {
    const t = String(line).trim();
    if (t.length > 32) return '';
    const m = t.match(HEAD);
    return m ? labelOf(m[1], m[2]) : '';
  }

  function makeSong(o) {
    const sections = [];
    for (const s of o.sections || []) {
      const lines = (s.lines || []).map(tidy).filter(Boolean);
      if (lines.length) sections.push({ label: tidy(s.label).slice(0, 40), lines });
    }
    return { title: tidy(o.title).slice(0, 200), artist: tidy(o.artist).slice(0, 300), key: tidy(o.key).slice(0, 12),
      ccli: ccliOf(o.ccli), copyright: tidy(o.copyright).slice(0, 400), sections };
  }

  // Lines of plain words → sections: a blank line ends a slide group; a header line ("Verse 1", "[Chorus]") starts a
  // section of that name (headers: false reads every line as words).
  function sectionsFromLines(lines, headers) {
    const out = [];
    let label = '', cur = null;
    for (const raw of lines) {
      const t = String(raw).replace(/\s+$/, '').trim();
      if (!t) { cur = null; continue; }
      const h = headers !== false ? headerOf(t) : '';
      if (h) { label = h; cur = null; continue; }
      if (!cur) { cur = { label, lines: [] }; out.push(cur); }
      cur.lines.push(t);
    }
    return out.filter(s => s.lines.length);
  }

  /* ---------- RTF → plain text (ProPresenter, EasyWorship) ---------- */
  const CP1252 = (() => {
    try { return new TextDecoder('windows-1252'); } catch (e) { return new TextDecoder('utf-8'); }
  })();
  function rtfToText(rtf) {
    const s = String(rtf || '');
    if (!/^\s*\{\\rtf/.test(s)) return s;
    let out = '', i = 0, uc = 1, skip = 0;
    const stack = [];
    let ignore = false;
    const SKIP_DEST = /^(fonttbl|colortbl|stylesheet|info|pict|object|header|footer|footnote|themedata|colorschememapping|datastore|latentstyles|listtable|listoverridetable|rsidtbl|generator|xmlnstbl|mmathPr|fldinst|bkmkstart|bkmkend|expandedcolortbl)$/;
    const bytes = [];
    const flush = () => { if (bytes.length) { out += ignore ? '' : CP1252.decode(new Uint8Array(bytes)); bytes.length = 0; } };
    while (i < s.length) {
      const c = s[i];
      if (c === '{') { flush(); stack.push({ ignore, uc }); i++; continue; }
      if (c === '}') { flush(); const st = stack.pop(); if (st) { ignore = st.ignore; uc = st.uc; } i++; continue; }
      if (c === '\\') {
        const n = s[i + 1];
        if (n === '\\' || n === '{' || n === '}') { flush(); if (!ignore && !skip) out += n; else if (skip) skip--; i += 2; continue; }
        if (n === '*') { ignore = true; i += 2; continue; }
        if (n === "'") {
          const h = parseInt(s.substr(i + 2, 2), 16);
          if (skip) skip--; else if (!isNaN(h)) bytes.push(h);
          i += 4; continue;
        }
        if (n === '~') { flush(); if (!ignore) out += '\u00a0'; i += 2; continue; }
        if (n === '_' || n === '-') { i += 2; continue; }
        if (n === '\n' || n === '\r') { flush(); if (!ignore) out += '\n'; i += 2; continue; }
        const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(s.slice(i, i + 40));
        if (!m) { i++; continue; }
        flush();
        const w = m[1], arg = m[2] != null ? +m[2] : null;
        i += m[0].length;
        if (SKIP_DEST.test(w)) { ignore = true; continue; }
        if (ignore) continue;
        if (w === 'par' || w === 'line' || w === 'sect' || w === 'page') out += '\n';
        else if (w === 'sdslidemarker') out += '\n\n';
        else if (w === 'tab') out += ' ';
        else if (w === 'uc') uc = arg == null ? 1 : arg;
        else if (w === 'u') { let cp = arg; if (cp < 0) cp += 65536; out += String.fromCharCode(cp); skip = uc; }
        else if (w === 'emdash') out += '\u2014'; else if (w === 'endash') out += '\u2013';
        else if (w === 'lquote') out += '\u2018'; else if (w === 'rquote') out += '\u2019';
        else if (w === 'ldblquote') out += '\u201c'; else if (w === 'rdblquote') out += '\u201d';
        else if (w === 'bullet') out += '\u2022';
        continue;
      }
      if (c === '\r' || c === '\n') { i++; continue; }
      if (skip) { skip--; i++; continue; }
      if (!ignore) { const cc = c.charCodeAt(0); if (cc < 256) bytes.push(cc); else { flush(); out += c; } }
      i++;
    }
    flush();
    return out.replace(/\u00a0/g, ' ');
  }

  /* ---------- XML ---------- */
  function parseXml(text) {
    const doc = new DOMParser().parseFromString(String(text).replace(/^\ufeff/, ''), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) return null;
    return doc;
  }
  const kids = (el, name) => el ? [...el.children].filter(c => c.localName === name) : [];
  const kid = (el, name) => kids(el, name)[0] || null;
  const txt = el => (el ? el.textContent : '') || '';

  // OpenLyrics (OpenLP, Quelea, and others): <song xmlns="http://openlyrics.info/namespace/2009/song">
  const OL_NAMES = { v: 'Verse', c: 'Chorus', p: 'Pre-Chorus', b: 'Bridge', e: 'Ending', i: 'Intro', o: 'Other' };
  function olLabel(name) {
    const m = String(name || '').trim().match(/^([a-z])(\d*)([a-z]?)$/i);
    if (m && OL_NAMES[m[1].toLowerCase()]) return OL_NAMES[m[1].toLowerCase()] + (m[2] ? ' ' + m[2] + m[3] : '');
    return headerOf(name) || tidy(name);
  }
  function olLines(el) {   // the words of one <lines>: <br/> breaks a line; chords, tags and comments
    let cur = '';
    const lines = [];
    const walk = node => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) cur += n.nodeValue;
        else if (n.nodeType === 1) {
          if (n.localName === 'br') { lines.push(cur); cur = ''; }
          else if (n.localName === 'comment') continue;
          else walk(n);   // chord (OpenLyrics 0.9 wraps the syllables), tag, beam
        }
      }
    };
    walk(el);
    lines.push(cur);
    return lines.map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  }
  function readOpenLyrics(doc, path) {
    const root = doc.documentElement, props = kid(root, 'properties'), lyr = kid(root, 'lyrics');
    const titles = kids(kid(props, 'titles'), 'title').map(txt).map(tidy).filter(Boolean);
    const authors = kids(kid(props, 'authors'), 'author').filter(a => a.getAttribute('type') !== 'translation').map(txt);
    const sections = [];
    for (const v of kids(lyr, 'verse')) {
      const label = olLabel(v.getAttribute('name'));
      const parts = kids(v, 'lines');
      if (parts.length) for (const p of parts) sections.push({ label, lines: olLines(p) });
      else sections.push({ label, lines: olLines(v) });   // OpenLyrics 0.7: words straight in <verse>
    }
    const chords = !!root.getElementsByTagNameNS('*', 'chord').length;
    return [{ song: makeSong({ title: titles[0] || titleFromName(path).title, artist: joinNames(authors), key: txt(kid(props, 'key')),
      ccli: txt(kid(props, 'ccliNo')), copyright: txt(kid(props, 'copyright')) || txt(kid(props, 'released')), sections }), from: 'OpenLP', note: chords ? 'chords left out' : '' }];
  }

  // OpenSong: <song><title>…</title><author>…</author><lyrics>[V1] …</lyrics></song>
  const OS_NAMES = { v: 'Verse', c: 'Chorus', b: 'Bridge', p: 'Pre-Chorus', t: 'Tag', i: 'Intro', e: 'Ending', o: 'Other' };
  function osLabel(h) {
    const m = String(h).trim().match(/^([a-z])(\d*)([a-z]?)$/i);
    if (m && OS_NAMES[m[1].toLowerCase()]) return OS_NAMES[m[1].toLowerCase()] + (m[2] ? ' ' + m[2] + m[3] : '');
    return headerOf(h) || tidy(h);
  }
  function readOpenSongLyrics(text) {
    const sections = [];
    let label = '', cur = null, numbered = null;   // numbered: lines "1 …", "2 …" under one header (verses side by side)
    const close = () => { cur = null; numbered = null; };
    for (const raw of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
      const h = raw.match(/^\s*\[([^\]]{1,40})\]\s*$/);
      if (h) { label = osLabel(h[1]); close(); continue; }
      if (/^\s*[.;]/.test(raw)) continue;   // chords, comments
      const num = raw.match(/^([1-9])(\s.*|)$/);
      let line = (num ? num[2] : raw).replace(/_/g, '').replace(/\s+/g, ' ').trim();
      if (num) {
        if (!numbered) numbered = {};
        const k = num[1];
        if (!numbered[k]) { numbered[k] = { label: (label || 'Verse').replace(/\s+\d+[a-z]?$/i, '') + ' ' + k, lines: [] }; sections.push(numbered[k]); }
        if (line) line.split(/\s*\|\|\s*|\s*\|\s*/).filter(Boolean).forEach(l => numbered[k].lines.push(l));
        continue;
      }
      if (!line) { close(); continue; }
      for (const [i, piece] of line.split(/\s*\|\|\s*/).entries()) {
        if (i > 0) cur = null;
        for (const l of piece.split(/\s*\|\s*/).filter(Boolean)) {
          if (!cur) { cur = { label, lines: [] }; sections.push(cur); }
          cur.lines.push(l);
        }
      }
    }
    return sections;
  }
  function readOpenSong(doc, path) {
    const root = doc.documentElement, get = n => txt(kid(root, n));
    const lyrics = get('lyrics');
    return [{ song: makeSong({ title: get('title') || titleFromName(path).title, artist: get('author'), key: get('key'),
      ccli: get('ccli'), copyright: get('copyright'), sections: readOpenSongLyrics(lyrics) }), from: 'OpenSong',
      note: /^\s*\./m.test(lyrics) ? 'chords left out' : '' }];
  }

  // ProPresenter 6 (.pro6) and 5 (.pro5): <RVPresentationDocument CCLISongTitle="…"> with groups of slides; the words of a
  // slide are in PlainText (6, base64) or RTFData (base64 RTF: an element in 6, an attribute in 5).
  function b64Text(s) {
    try {
      const bin = atob(String(s || '').replace(/\s+/g, ''));
      const b = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      return decode(b);
    } catch (e) { return ''; }
  }
  function proSlideText(slide) {
    const texts = [];
    for (const el of slide.getElementsByTagName('RVTextElement')) {
      let plain = '', rtf = '';
      for (const n of el.children) {
        const iv = n.getAttribute('rvXMLIvarName');
        if (iv === 'PlainText') plain = b64Text(n.textContent);
        else if (iv === 'RTFData') rtf = b64Text(n.textContent);
      }
      if (!rtf && el.getAttribute('RTFData')) rtf = b64Text(el.getAttribute('RTFData'));
      const t = plain.trim() ? plain : rtfToText(rtf);
      if (t.trim()) texts.push(t);
    }
    return texts.join('\n');
  }
  function readProPresenter(doc, path) {
    const root = doc.documentElement, a = n => root.getAttribute(n) || '';
    const sections = [];
    const groups = [...root.getElementsByTagName('RVSlideGrouping')];
    const slidesOf = g => [...g.getElementsByTagName('RVDisplaySlide')];
    const add = (label, slide) => {
      const lines = proSlideText(slide).replace(/\r\n?|\u2028|\u2029/g, '\n').split('\n');
      if (lines.some(l => l.trim())) sections.push({ label, lines });
    };
    if (groups.length) for (const g of groups) { const label = headerOf(g.getAttribute('name') || '') || tidy(g.getAttribute('name') || ''); for (const s of slidesOf(g)) add(label, s); }
    else for (const s of root.getElementsByTagName('RVDisplaySlide')) add('', s);
    const year = a('CCLICopyrightYear') || a('CCLICopyrightInfo'), pub = a('CCLIPublisher');
    return [{ song: makeSong({ title: a('CCLISongTitle') || titleFromName(path).title, artist: a('CCLIAuthor') || a('CCLIArtistCredits'),
      ccli: a('CCLISongNumber'), copyright: [year && /^\d{4}$/.test(year.trim()) ? '\u00a9 ' + year.trim() : year, pub].filter(x => tidy(x)).join(' '), sections }), from: 'ProPresenter', note: '' }];
  }

  /* ---------- Text formats ---------- */
  // CCLI SongSelect lyrics (.txt): the title, the sections ("Verse 1" and its lines), then "CCLI Song # 22025", the
  // writers ("John Newton | Edwin Excell"), the copyright lines, the terms of use and "CCLI License # …".
  const SS_FOOT = /^(ccli\s*(song|lied|canci\u00f3n|cantique)?\s*(#|nr\.?|no\.?|n\u00ba)|ccli-liednummer|ccli-songnummer)\s*:?\s*(\d+)/i;
  const isSongSelect = text => /^ccli\s*(song|lied)?\s*(#|no\.?|nr\.?)\s*:?\s*\d|^ccli-liednummer|^ccli-songnummer/im.test(text) && /ccli\.com|songselect|ccli\s*licen[cs]e/i.test(text);
  function readSongSelectTxt(text, path) {
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    let i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    const title = lines[i++] || '';
    let end = lines.findIndex((l, k) => k >= i && SS_FOOT.test(l.trim()));
    if (end < 0) end = lines.length;
    const body = lines.slice(i, end), foot = lines.slice(end).map(l => l.trim()).filter(Boolean);
    let ccli = '', artist = '', copyright = [];
    // the writers on the line right under the title (some downloads), when a blank line follows them
    if (body.length > 1 && body[0].trim() && !headerOf(body[0]) && !body[1].trim()) artist = body.shift().split('|').map(tidy).join(', ');
    if (foot.length) {
      // after the number: the writers and then the copyright, or (older downloads) "\u00a9 \u2026" first and the writers after
      const m = foot[0].match(SS_FOOT); ccli = m ? m[4] : '';
      const isC = l => /^(\u00a9|\(c\)|copyright|public domain|words:|music:)/i.test(l);
      const rest = foot.slice(1).filter(l => !/for use solely|ccli\.com|^ccli\s*licen[cs]e|^ccli-(lied)?lizenz|^ccli-licentie|^note:/i.test(l));   // the terms of use (in any language) name ccli.com
      let k = 0;
      if (rest[0] && isC(rest[0])) { copyright.push(rest[0]); k = 1; }
      if (rest[k] && !isC(rest[k]) && (k === 0 || rest.length === k + 1 || rest[k].includes('|'))) { if (!artist) artist = rest[k].split('|').map(tidy).join(', '); k++; }
      for (; k < rest.length; k++) copyright.push(rest[k]);
    }
    return [{ song: makeSong({ title: title || titleFromName(path).title, artist, ccli, copyright: copyright.join('; '), sections: sectionsFromLines(body) }), from: 'SongSelect', note: '' }];
  }
  // SongSelect's older .usr files: [S A22025] Title= Author= Copyright= Keys= Fields=Verse 1/tChorus Words=…/n…/t…
  function readUsr(text, path) {
    const v = {};
    let ccli = '';
    for (const raw of String(text).replace(/\r\n?/g, '\n').split('\n')) {
      const s = raw.match(/^\[S\s*A?(\d+)\]/i);
      if (s) { ccli = s[1]; continue; }
      const m = raw.match(/^([A-Za-z]+)=(.*)$/);
      if (m) v[m[1].toLowerCase()] = m[2];
    }
    const fields = String(v.fields || '').split('/t'), words = String(v.words || '').split('/t');
    const sections = [];
    words.forEach((w, k) => {
      const label = headerOf(fields[k] || '') || tidy(fields[k] || '');
      // a blank line inside a part ("/n/n") starts another slide of the same section
      for (const part of w.split(/\/n\s*\/n/)) sections.push({ label, lines: part.split('/n') });
    });
    return [{ song: makeSong({ title: v.title || titleFromName(path).title, artist: String(v.author || '').split('|').map(a => { const m = tidy(a).match(/^([^,]+),\s*([^,]+)$/); return m ? m[2] + ' ' + m[1] : tidy(a); }).filter(Boolean).join(', '),
      ccli: ccli || v.ccli, copyright: v.copyright, key: String(v.keys || '').split(/[\/,|]/)[0], sections }), from: 'SongSelect', note: '' }];
  }
  // ChordPro (.cho, .chopro, .chordpro; SongSelect chord sheets, OnSong and others): {title: …} directives, [G] chords in
  // the words (left out), {comment: Verse 1} or {start_of_verse: Verse 1} as headers. {new_song} starts another song.
  function isChordPro(text) { return /^\s*\{\s*(title|t|start_of_(chorus|verse|bridge)|soc|sov|sob|new_song|ns|subtitle|st)\s*[:}]/im.test(text); }
  function readChordPro(text, path) {
    const songs = [];
    let s = null, label = '', cur = null, skipBlock = false, chords = false, foot = 0, footNames = false;
    const fresh = () => { s = { title: '', artists: [], key: '', ccli: '', copyright: '', sections: [] }; label = ''; cur = null; foot = 0; footNames = false; };
    const done = () => { if (s && (s.title || s.sections.length)) songs.push(s); };
    fresh();
    for (const raw of String(text).replace(/\r\n?/g, '\n').split('\n')) {
      const t = raw.trim();
      if (/^#/.test(t)) continue;
      const d = t.match(/^\{\s*([a-z_-]+)\s*(?:[:\s]\s*(.*?))?\s*\}$/i);
      if (d) {
        const name = d[1].toLowerCase(), val = (d[2] || '').trim();
        if (skipBlock) { if (/^(end_of_(tab|grid|abc|ly|svg|textblock)|eot|eog)$/.test(name)) skipBlock = false; continue; }
        if (name === 'new_song' || name === 'ns') { done(); fresh(); continue; }
        if (name === 'title' || name === 't') s.title = val;
        else if (['subtitle', 'st', 'artist', 'composer', 'lyricist'].includes(name)) { if (val) s.artists.push(val); }
        else if (name === 'key') s.key = val;
        else if (name === 'copyright' || name === 'footer') { if (/\u00a9|copyright|\(c\)|\d{4}/i.test(val) || name === 'copyright') s.copyright = val; }
        else if (name === 'ccli') s.ccli = val;
        else if (/^(comment|c|ci|cb|comment_italic|comment_box|highlight)$/.test(name)) {
          const cc = val.match(SS_FOOT) || val.match(/^ccli\s*(song)?\s*#?\s*(\d+)$/i);
          if (cc) { s.ccli = cc[4] || cc[2]; continue; }
          if (/^ccli\s*licen[cs]e|for use solely|www\.ccli\.com/i.test(val)) continue;
          if (/^(\u00a9|\(c\))/.test(val)) { s.copyright = val; continue; }
          const h = headerOf(val) || (/^[A-Z\u00c0-\u024f][\w\u00c0-\u024f-]{1,20}( \d{1,2}[a-z]?)?$/.test(val) ? tidy(val) : '');
          if (h) { label = h; cur = null; }
        } else if (/^(start_of_(chorus|verse|bridge|part)|soc|sov|sob)$/.test(name)) {
          label = val ? (headerOf(val) || tidy(val)) : ({ soc: 'Chorus', start_of_chorus: 'Chorus', sob: 'Bridge', start_of_bridge: 'Bridge' }[name] || 'Verse');
          cur = null;
        } else if (/^(end_of_(chorus|verse|bridge|part)|eoc|eov|eob)$/.test(name)) cur = null;
        else if (/^(start_of_(tab|grid|abc|ly|svg|textblock)|sot|sog)$/.test(name)) skipBlock = true;
        continue;
      }
      if (skipBlock) continue;
      if (/\[[^\]\s]{1,12}\]/.test(raw)) chords = true;
      const words = raw.replace(/\[[^\]]{0,16}\]/g, '').replace(/\s+/g, ' ').trim();
      if (!t) { cur = null; continue; }
      if (!words) continue;   // a line of chords only
      const ft = words.match(SS_FOOT);   // SongSelect's footer as plain lines: the writers and the copyright follow it
      if (ft) { s.ccli = ft[4]; foot = 1; continue; }
      if (foot) {
        if (/for use solely|www\.ccli\.com|^ccli\s*licen[cs]e/i.test(words)) continue;
        if (foot <= 2 && !footNames && !/^(\u00a9|\(c\)|copyright|public domain|words:|music:)/i.test(words)) { s.artists.push(words.split('|').map(tidy).join(', ')); footNames = true; }
        else s.copyright = s.copyright ? s.copyright + '; ' + words : words;
        foot++; continue;
      }
      const h = headerOf(words);
      if (h) { label = h; cur = null; continue; }
      if (!cur) { cur = { label, lines: [] }; s.sections.push(cur); }
      cur.lines.push(words);
    }
    done();
    const name = titleFromName(path);
    return songs.map((x, k) => ({ song: makeSong({ title: x.title || (songs.length > 1 ? `${name.title} ${k + 1}` : name.title), artist: joinNames(x.artists),
      key: x.key, ccli: x.ccli, copyright: x.copyright, sections: x.sections }), from: 'ChordPro', note: chords ? 'chords left out' : '' }));
  }
  // WorshipLink's own .txt ([Verse 1] headers, Title:/Artist:/Key:/CCLI: lines), or plain words: a blank line starts a
  // new slide and the file name gives the title (headers written as plain lines, "Verse 1", are read as headers).
  function readText(text, path) {
    const t = String(text);
    if (/^\s*\[[^\]\n]{1,40}\]\s*$/m.test(t) || /^\s*(title|artist)\s*:/im.test(t.split(/\n\s*\n/)[0] || '')) {
      const song = CMSongs.fromFile(baseName(path).replace(/\.[a-z0-9]{1,9}$/i, '') + '.txt', t);
      return [{ song: makeSong(song), from: 'WorshipLink', note: '' }];
    }
    const name = titleFromName(path);
    return [{ song: makeSong({ title: name.title, artist: name.artist, sections: sectionsFromLines(t.replace(/\r\n?/g, '\n').split('\n')) }), from: 'Text', note: '' }];
  }

  /* ---------- SQLite (EasyWorship 6 and 7 keep their songs in Songs.db and the words in SongWords.db) ----------
     A small reader of the SQLite file format: tables only (no indexes), enough to read every row of a table. */
  function sqlite(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const head = 'SQLite format 3\u0000';
    for (let k = 0; k < 16; k++) if (b[k] !== head.charCodeAt(k)) throw new Error('not a database');
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let pageSize = v.getUint16(16); if (pageSize === 1) pageSize = 65536;
    const usable = pageSize - b[20];
    const enc = v.getUint32(56);
    const td = new TextDecoder(enc === 2 ? 'utf-16le' : enc === 3 ? 'utf-16be' : 'utf-8');
    const pages = Math.floor(b.length / pageSize);
    function varint(p) {
      let r = 0;
      for (let k = 0; k < 8; k++) { const x = b[p + k]; r = r * 128 + (x & 0x7f); if (!(x & 0x80)) return [r, p + k + 1]; }
      return [r * 256 + b[p + 8], p + 9];
    }
    function payload(p, size) {   // a cell's record, gathered from its overflow pages when it is long
      const X = usable - 35;
      if (size <= X) return b.subarray(p, p + size);
      const M = Math.floor((usable - 12) * 32 / 255) - 23;
      let local = M + ((size - M) % (usable - 4)); if (local > X) local = M;
      const out = new Uint8Array(size);
      out.set(b.subarray(p, p + local), 0);
      let got = local, next = v.getUint32(p + local), guard = 0;
      while (got < size && next && next <= pages && guard++ < 1e6) {
        const o = (next - 1) * pageSize, n = Math.min(usable - 4, size - got);
        out.set(b.subarray(o + 4, o + 4 + n), got); got += n;
        next = v.getUint32(o);
      }
      return out;
    }
    function record(r) {
      const rv = new DataView(r.buffer, r.byteOffset, r.byteLength);
      let [hs, p] = (function (q) { let x = 0; for (let k = 0; k < 9; k++) { const y = r[q + k]; x = x * 128 + (y & 0x7f); if (!(y & 0x80)) return [x, q + k + 1]; } return [x, q + 9]; })(0);
      const types = [];
      while (p < hs) { let x = 0, k = 0; for (; k < 9; k++) { const y = r[p + k]; x = x * 128 + (y & 0x7f); if (!(y & 0x80)) break; } types.push(x); p += k + 1; }
      let d = hs;
      return types.map(t => {
        let val = null;
        if (t === 0) val = null;
        else if (t >= 1 && t <= 6) { const n = [0, 1, 2, 3, 4, 6, 8][t]; let x = 0; for (let k = 0; k < n; k++) x = x * 256 + r[d + k]; if (r[d] & 0x80) x -= Math.pow(2, 8 * n); val = x; d += n; }
        else if (t === 7) { val = rv.getFloat64(d); d += 8; }
        else if (t === 8) val = 0;
        else if (t === 9) val = 1;
        else if (t >= 12 && t % 2 === 0) { const n = (t - 12) / 2; val = r.slice(d, d + n); d += n; }
        else if (t >= 13) { const n = (t - 13) / 2; val = td.decode(r.subarray(d, d + n)); d += n; }
        return val;
      });
    }
    function* rows(root) {   // every row of the table whose b-tree starts at page `root`: [rowid, values]
      const todo = [root], seen = new Set();
      while (todo.length) {
        const pg = todo.pop();
        if (!pg || pg > pages || seen.has(pg)) continue;
        seen.add(pg);
        const o = (pg - 1) * pageSize, h = pg === 1 ? o + 100 : o, type = b[h], n = v.getUint16(h + 3);
        if (type === 0x05) {
          const kids = [];
          for (let k = 0; k < n; k++) kids.push(v.getUint32(o + v.getUint16(h + 12 + 2 * k)));
          kids.push(v.getUint32(h + 8));
          for (let k = kids.length - 1; k >= 0; k--) todo.push(kids[k]);
        } else if (type === 0x0d) {
          for (let k = 0; k < n; k++) {
            let p = o + v.getUint16(h + 8 + 2 * k), size, rowid;
            [size, p] = varint(p); [rowid, p] = varint(p);
            yield [rowid, record(payload(p, size))];
          }
        }
      }
    }
    const master = [...rows(1)].map(([, r]) => ({ type: r[0], name: r[1], root: r[3], sql: r[4] }));
    function columns(sql) {
      const m = String(sql || '').match(/\(([\s\S]*)\)/);
      if (!m) return [];
      const parts = []; let depth = 0, cur = '';
      for (const ch of m[1]) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && !depth) { parts.push(cur); cur = ''; } else cur += ch; }
      parts.push(cur);
      return parts.map(x => x.trim()).filter(x => x && !/^(constraint|primary|unique|check|foreign)\b/i.test(x))
        .map(x => { const nm = x.match(/^(?:"([^"]+)"|\[([^\]]+)\]|`([^`]+)`|(\S+))(.*)$/s); return { name: (nm[1] || nm[2] || nm[3] || nm[4]).toLowerCase(), rowid: /^\s*integer\s+primary\s+key/i.test(nm[5] || '') }; });
    }
    return {
      tables: master.filter(t => t.type === 'table').map(t => t.name),
      // every row as an object of its columns (by lower-case name), with `rowid`
      read(name) {
        const t = master.find(x => x.type === 'table' && String(x.name).toLowerCase() === String(name).toLowerCase());
        if (!t) return null;
        const cols = columns(t.sql), out = [];
        for (const [rowid, vals] of rows(t.root)) {
          const o = { rowid };
          cols.forEach((c, k) => { o[c.name] = c.rowid && vals[k] == null ? rowid : vals[k]; });
          out.push(o);
          if (out.length > MAX_SONGS * 4) break;
        }
        return out;
      }
    };
  }
  function readEasyWorship(songsBytes, wordsBytes) {
    const sdb = sqlite(songsBytes), wdb = sqlite(wordsBytes);
    const songs = sdb.read('song'), words = wdb.read('word');
    if (!songs || !words) throw new Error('These aren\u2019t EasyWorship\u2019s song files');
    const byId = new Map();
    for (const w of words) {
      const id = w.song_id != null ? w.song_id : w.songid;
      if (id != null && w.words != null && !byId.has(id)) byId.set(id, typeof w.words === 'string' ? w.words : decode(w.words));
    }
    const out = [];
    for (const s of songs) {
      const rtf = byId.get(s.rowid) != null ? byId.get(s.rowid) : byId.get(s.song_id);
      const plain = rtfToText(rtf || '').replace(/\r\n?/g, '\n');
      const num = [s.vendor_id, s.ccli_number, s.ccli, s.reference_number].map(ccliOf).find(Boolean) || '';
      const text = s.title != null ? String(s.title) : '';
      out.push({ song: makeSong({ title: text, artist: String(s.author || '').split(/\s*[;|]\s*|\s+&\s+|\s+and\s+/).join(', '),
        copyright: s.copyright, ccli: num, sections: sectionsFromLines(plain.split('\n')) }), from: 'EasyWorship', note: '' });
    }
    return out;
  }

  /* ---------- One file ---------- */
  const SONG_EXT = /^(txt|text|usr|xml|cho|chopro|chordpro|crd|chord|pro|pro5|pro6|song|sng|zip|db|lyrics|onsong|bin|)$/;
  function readBytes(name, bytes) {
    const e = ext(name);
    if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4) return { zip: true };
    if (bytes.length > 16 && decode(bytes.subarray(0, 15)) === 'SQLite format 3') return { db: true };
    const text = decode(bytes);
    const start = text.replace(/^\ufeff/, '').trimStart();
    if (!e && !start.startsWith('<')) return { skip: true };
    if (e === 'bin' && !/^\s*\[File\]/i.test(start)) return { skip: true };   // SongSelect's .usr files are also named .bin; any other .bin isn't a song
    if (e === 'pro' && !/^[<{]/.test(start) && !isChordPro(text) && /[\u0000-\u0008]/.test(text.slice(0, 400))) {
      return { problem: 'A ProPresenter 7 file. In ProPresenter, export its songs as plain text first (File \u25b8 Export).', from: 'ProPresenter 7' };
    }
    if (/[\u0000-\u0008\u000e-\u001a]/.test(text.slice(0, 2000)) && !/^</.test(start)) return { problem: 'Not a song file', from: '' };
    if (start.startsWith('<')) {
      const doc = parseXml(start);
      if (!doc) return { problem: 'This XML file is damaged', from: '' };
      const root = doc.documentElement, n = root.localName.toLowerCase();
      if (n === 'song' && /openlyrics/i.test(root.namespaceURI || '')) return { songs: readOpenLyrics(doc, name) };
      if (n === 'song' && kid(root, 'lyrics')) return { songs: readOpenSong(doc, name) };
      if (n === 'rvpresentationdocument') return { songs: readProPresenter(doc, name) };
      if (n === 'xmlbible' || n === 'bible' || n === 'osis' || n === 'biblebooks') return { bible: true };
      return { problem: 'Not a song file that WorshipLink knows', from: 'XML' };
    }
    if (/^\s*\[File\]/i.test(start) || (/^\[S\s*A?\d+\]/im.test(text) && /^Words=/m.test(text))) return { songs: readUsr(text, name) };
    if (isChordPro(text) || /^(cho|chopro|chordpro|crd|chord|onsong)$/.test(e)) return { songs: readChordPro(text, name) };
    if (isSongSelect(text)) return { songs: readSongSelectTxt(text, name) };
    if (!text.trim()) return { problem: 'The file is empty', from: '' };
    return { songs: readText(text, name) };
  }

  async function bytesOf(f) { return new Uint8Array(await (f.arrayBuffer ? f.arrayBuffer() : new Response(f).arrayBuffer())); }

  // items: [{ file, path }]; progress(n, total) as files are read
  async function read(items, progress) {
    const res = { songs: [], bibles: [], unreadable: [], ignored: 0 };
    const list = [...items].filter(x => x && x.file);
    const skipName = p => { const b = baseName(p); return b.startsWith('.') || b === 'Thumbs.db' || b === 'desktop.ini' || /(^|\/)__MACOSX\//.test(p); };
    // EasyWorship: Songs.db with SongWords.db in the same folder
    const dir = p => (/[\\/]/.test(String(p)) ? String(p).replace(/[\\/][^\\/]*$/, '') : '');
    const dbs = list.filter(x => ext(x.path) === 'db' && !skipName(x.path));
    const used = new Set();
    for (const s of dbs.filter(x => baseName(x.path).toLowerCase() === 'songs.db')) {
      const w = dbs.find(x => baseName(x.path).toLowerCase() === 'songwords.db' && dir(x.path) === dir(s.path));
      used.add(s);
      if (!w) { res.unreadable.push({ file: s.path, from: 'EasyWorship', why: 'SongWords.db is missing. Choose the whole Data folder.' }); continue; }
      used.add(w);
      try {
        if (s.file.size > MAX_DB || w.file.size > MAX_DB) throw new Error('too large');
        for (const x of readEasyWorship(await bytesOf(s.file), await bytesOf(w.file))) {
          if (x.song.sections.length && x.song.title) res.songs.push({ ...x, file: s.path });
          else res.unreadable.push({ file: x.song.title || '(a song with no title)', from: 'EasyWorship', why: x.song.sections.length ? 'This song has no title' : 'This song has no words' });
        }
      } catch (e) { res.unreadable.push({ file: s.path, from: 'EasyWorship', why: 'Can\u2019t read these EasyWorship files. Close EasyWorship and try again.' }); }
    }
    let n = 0;
    const one = async (name, bytes, inZip) => {
      const r = readBytes(name, bytes);
      if (r.zip) {
        if (inZip) { res.ignored++; return; }
        let entries;
        try { entries = await CMZip.readZip(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); }
        catch (e) { res.unreadable.push({ file: name, from: 'Zip', why: 'This zip file can\u2019t be opened' }); return; }
        for (const z of entries) {
          if (skipName(z.name)) continue;
          if (!SONG_EXT.test(ext(z.name)) || ext(z.name) === 'db') { res.ignored++; continue; }
          await one(name + ' \u203a ' + z.name, z.data, true);
        }
        return;
      }
      if (r.db || r.skip) { res.ignored++; return; }
      if (r.bible) { res.bibles.push({ name: baseName(name.split(' \u203a ').pop()), bytes }); return; }
      if (r.problem) { res.unreadable.push({ file: name, from: r.from || '', why: r.problem }); return; }
      for (const x of r.songs) {
        if (!x.song.sections.length) { res.unreadable.push({ file: name, from: x.from, why: 'No words found in this file' }); continue; }
        if (!x.song.title) x.song.title = titleFromName(name).title || 'Untitled';
        res.songs.push({ ...x, file: name });
      }
    };
    for (const it of list) {
      n++;
      if (progress) progress(n, list.length);
      if (used.has(it) || skipName(it.path)) continue;
      const e = ext(it.path);
      if (!SONG_EXT.test(e) || e === 'db') { res.ignored++; continue; }
      if (it.file.size > MAX_FILE) { res.unreadable.push({ file: it.path, from: '', why: 'Too large to be a song file' }); continue; }
      try { await one(it.path, await bytesOf(it.file), false); }
      catch (err) { res.unreadable.push({ file: it.path, from: '', why: 'Can\u2019t read this file' }); }
      if (res.songs.length > MAX_SONGS) break;
    }
    return res;
  }

  window.CMSongImport = { read, readBytes, rtfToText, sqlite, headerOf, sectionsFromLines };
})();
