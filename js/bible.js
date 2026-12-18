/* Bible data: book names, XML import (Zefania, OSIS, OpenSong, Beblia/"holy-bible-xml"),
   reference parsing and text search. */
(function () {
  'use strict';

  // [name, aliases...] in canonical order (book number = index + 1). Aliases include OSIS codes.
  const BOOKS = [
    ['Genesis', 'gen ge gn'], ['Exodus', 'exod exo ex'], ['Leviticus', 'lev le lv'], ['Numbers', 'num nu nm nb'],
    ['Deuteronomy', 'deut deu de dt'], ['Joshua', 'josh jos jsh'], ['Judges', 'judg jdg jg jdgs'], ['Ruth', 'ruth rth ru'],
    ['1 Samuel', '1sam 1sa 1sm'], ['2 Samuel', '2sam 2sa 2sm'], ['1 Kings', '1kgs 1ki 1kg 1kin'], ['2 Kings', '2kgs 2ki 2kg 2kin'],
    ['1 Chronicles', '1chr 1ch 1chron'], ['2 Chronicles', '2chr 2ch 2chron'], ['Ezra', 'ezra ezr'], ['Nehemiah', 'neh ne'],
    ['Esther', 'esth est es'], ['Job', 'job jb'], ['Psalms', 'ps psa psalm pss psm pslm'], ['Proverbs', 'prov pro prv pr'],
    ['Ecclesiastes', 'eccl ecc ec qoh eccles'], ['Song of Solomon', 'song sos so songofsongs sng canticles'],
    ['Isaiah', 'isa is'], ['Jeremiah', 'jer je jr'], ['Lamentations', 'lam la'], ['Ezekiel', 'ezek eze ezk'],
    ['Daniel', 'dan da dn'], ['Hosea', 'hos ho'], ['Joel', 'joel jl'], ['Amos', 'amos am'], ['Obadiah', 'obad ob'],
    ['Jonah', 'jonah jnh jon'], ['Micah', 'mic mc'], ['Nahum', 'nah na'], ['Habakkuk', 'hab hb'], ['Zephaniah', 'zeph zep zp'],
    ['Haggai', 'hag hg'], ['Zechariah', 'zech zec zc'], ['Malachi', 'mal ml'],
    ['Matthew', 'matt mat mt'], ['Mark', 'mark mrk mk mr'], ['Luke', 'luke luk lk'], ['John', 'john joh jn jhn'],
    ['Acts', 'acts act ac'], ['Romans', 'rom ro rm'], ['1 Corinthians', '1cor 1co'], ['2 Corinthians', '2cor 2co'],
    ['Galatians', 'gal ga'], ['Ephesians', 'eph ephes'], ['Philippians', 'phil php pp'], ['Colossians', 'col'],
    ['1 Thessalonians', '1thess 1th 1thes'], ['2 Thessalonians', '2thess 2th 2thes'], ['1 Timothy', '1tim 1ti 1tm'],
    ['2 Timothy', '2tim 2ti 2tm'], ['Titus', 'titus tit'], ['Philemon', 'phlm phm philem'], ['Hebrews', 'heb'],
    ['James', 'jas jm jam'], ['1 Peter', '1pet 1pe 1pt'], ['2 Peter', '2pet 2pe 2pt'], ['1 John', '1john 1jn 1jo 1jhn'],
    ['2 John', '2john 2jn 2jo 2jhn'], ['3 John', '3john 3jn 3jo 3jhn'], ['Jude', 'jude jd'],
    ['Revelation', 'rev re rv revelations apocalypse']
  ];

  function norm(s) {
    return String(s || '').toLowerCase().trim()
      .replace(/^(iii|3rd|third)\s+/, '3').replace(/^(ii|2nd|second)\s+/, '2').replace(/^(i|1st|first)\s+/, '1')
      .replace(/[^\p{L}\p{N}]/gu, '');
  }

  const ALIAS = new Map();
  BOOKS.forEach(([name, al], i) => {
    ALIAS.set(norm(name), i + 1);
    al.split(' ').forEach(a => ALIAS.set(norm(a), i + 1));
  });
  const standardName = n => (BOOKS[n - 1] ? BOOKS[n - 1][0] : 'Book ' + n);

  /* ---------- Model helpers ---------- */
  // Bible model: { id, abbr, name, books: [{ n, name, chapters: [{ n, verses: [{ n, t }] }] }] }
  function fromCompact(c) {
    return {
      id: c.id, abbr: c.abbr, name: c.name, builtin: true,
      books: c.compact.map((chs, bi) => ({
        n: bi + 1, name: standardName(bi + 1),
        chapters: chs.map((vs, ci) => ({ n: ci + 1, verses: vs.map((t, vi) => ({ n: vi + 1, t })) }))
      }))
    };
  }

  function builder() {
    const books = new Map();
    return {
      add(bn, bname, cn, vn, text) {
        text = String(text || '').replace(/\s+/g, ' ').trim();
        if (!text || !bn || !cn || !vn) return;
        let b = books.get(bn);
        if (!b) { b = { n: bn, name: bname || standardName(bn), ch: new Map() }; books.set(bn, b); }
        if (!b.ch.has(cn)) b.ch.set(cn, new Map());
        const c = b.ch.get(cn);
        c.set(vn, c.has(vn) ? c.get(vn) + ' ' + text : text);
      },
      done() {
        return [...books.values()].sort((a, b) => a.n - b.n).map(b => ({
          n: b.n, name: b.name,
          chapters: [...b.ch.entries()].sort((a, b) => a[0] - b[0])
            .map(([n, vs]) => ({ n, verses: [...vs.entries()].sort((a, b) => a[0] - b[0]).map(([n, t]) => ({ n, t })) }))
        }));
      }
    };
  }

  const SKIP_TEXT = new Set(['note', 'footnote', 'xref', 'rf', 'f', 'x', 'crossref']);
  function textOf(el) {
    let s = '';
    for (let c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3 || c.nodeType === 4) s += c.data;
      else if (c.nodeType === 1) {
        const t = c.localName.toLowerCase();
        if (SKIP_TEXT.has(t)) continue;
        if (t === 'br') { s += ' '; continue; }
        s += textOf(c);
      }
    }
    return s;
  }
  const intAttr = (el, names) => {
    for (const n of names) { const v = el.getAttribute(n); if (v != null && /^\s*\d+/.test(v)) return parseInt(v, 10); }
    return 0;
  };
  const strAttr = (el, names) => {
    for (const n of names) { const v = el.getAttribute(n); if (v && !/^\s*\d+\s*$/.test(v)) return v.trim(); }
    return '';
  };

  /* Generic walker: Zefania (XMLBIBLE/BIBLEBOOK/CHAPTER/VERS), OpenSong (bible/b/c/v),
     Beblia (bible/testament/book/chapter/verse) and similar nested formats. */
  function parseNested(doc) {
    const out = builder();
    const BOOK = new Set(['biblebook', 'book', 'b']), CHAP = new Set(['chapter', 'c']), VERSE = new Set(['vers', 'verse', 'v']);
    let bookSeq = 0, bn = 0, bname = '', cn = 0, chapSeq = 0, verseSeq = 0;
    (function walk(el) {
      for (const c of el.children) {
        const t = c.localName.toLowerCase();
        if (BOOK.has(t)) {
          bookSeq++;
          bname = strAttr(c, ['bname', 'name', 'n', 'title', 'bsname']);
          bn = intAttr(c, ['bnumber', 'number', 'n', 'id']) || (bname && lookupStandard(bname, true)) || bookSeq;
          if (!bname) bname = standardName(bn);
          chapSeq = 0; walk(c);
        } else if (CHAP.has(t)) {
          chapSeq++; cn = intAttr(c, ['cnumber', 'number', 'n', 'id']) || chapSeq; verseSeq = 0; walk(c);
        } else if (VERSE.has(t)) {
          verseSeq++;
          const vn = intAttr(c, ['vnumber', 'number', 'n', 'id']) || verseSeq;
          out.add(bn, bname, cn, vn, textOf(c));
        } else if (t !== 'information' && t !== 'caption' && t !== 'prolog' && !SKIP_TEXT.has(t)) {
          walk(c);
        }
      }
    })(doc.documentElement);
    return out.done();
  }

  /* OSIS: supports both container verses and milestone (sID/eID) verses. */
  function parseOsis(doc) {
    const out = builder();
    let cur = null;
    const finish = () => {
      if (!cur) return;
      const id = cur.id.split(/\s+/)[0].split('!')[0];
      const [bk, ch, vs] = id.split('.');
      const bn = lookupStandard(bk, true);
      if (bn) out.add(bn, standardName(bn), parseInt(ch, 10), parseInt(vs, 10), cur.t);
      cur = null;
    };
    (function walk(node) {
      for (let c = node.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3 || c.nodeType === 4) { if (cur) cur.t += c.data; continue; }
        if (c.nodeType !== 1) continue;
        const t = c.localName;
        if (t === 'note' || t === 'header' || t === 'title') continue;
        if (t === 'verse') {
          if (c.hasAttribute('eID')) { finish(); continue; }
          const id = c.getAttribute('osisID') || c.getAttribute('sID') || '';
          finish();
          cur = { id, t: '' };
          if (c.hasAttribute('sID') || !c.firstChild) continue;
          walk(c); finish(); continue;
        }
        if (t === 'chapter' && c.hasAttribute('eID')) { finish(); continue; }
        if (t === 'div' && c.getAttribute('type') === 'book') { finish(); walk(c); finish(); continue; }
        walk(c);
      }
    })(doc.documentElement);
    finish();
    return out.done();
  }

  function decodeXmlBytes(bytes) {
    // Honour the encoding declared in the XML prolog when there is no BOM.
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
    const m = head.match(/encoding\s*=\s*["']([\w.-]+)["']/i);
    if (m && !/utf-?8/i.test(m[1]) && bytes[0] !== 0xEF && bytes[0] !== 0xFF && bytes[0] !== 0xFE) {
      try { return new TextDecoder(m[1]).decode(bytes); } catch (e) { /* fall through */ }
    }
    return CMZip.decodeText(bytes);
  }

  function parseBibleXml(bytes, fileName) {
    const text = typeof bytes === 'string' ? bytes : decodeXmlBytes(bytes);
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('This file is not valid XML');
    const root = doc.documentElement;
    const isOsis = root.localName.toLowerCase() === 'osis' || doc.getElementsByTagNameNS('*', 'osisText').length > 0;
    const books = isOsis ? parseOsis(doc) : parseNested(doc);
    const verses = books.reduce((s, b) => s + b.chapters.reduce((x, c) => x + c.verses.length, 0), 0);
    if (!verses) throw new Error('No verses were found. Supported formats: Zefania, OSIS, OpenSong, Beblia.');

    const q = sel => { const el = doc.querySelector(sel); return el ? el.textContent.trim() : ''; };
    const base = (fileName || 'Bible').replace(/\.[^.]+$/, '');
    const name = root.getAttribute('biblename') || q('INFORMATION > title') || root.getAttribute('translation') ||
      root.getAttribute('name') || (isOsis ? (q('work > title') || q('title')) : '') || base;
    let abbr = q('INFORMATION > identifier') || root.getAttribute('abbreviation') ||
      (isOsis ? (doc.querySelector('osisText') || root).getAttribute('osisIDWork') || '' : '');
    const known = guessAbbr(name + ' ' + base);
    if (known) abbr = known;
    if (!abbr || abbr.length > 10) abbr = base.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'BIBLE';
    // 1.4.2: the language the file names (Zefania <language>TGL</language>, OSIS xml:lang, Beblia's language="…"), for
    // grouping the translation lists; Settings → Bible can change it
    const osisText = isOsis ? doc.getElementsByTagNameNS('*', 'osisText')[0] : null;
    const lang = langName(q('INFORMATION > language') || root.getAttribute('language') || root.getAttribute('lang') ||
      (osisText ? osisText.getAttribute('xml:lang') || '' : '') || (isOsis ? q('work > language') : ''));
    return { id: abbr.toLowerCase(), abbr: abbr.toUpperCase(), name, books, verseCount: verses, lang };
  }

  // 1.4.2: a language code (ENG, en, TGL, tl-PH…) as its name; a name stays as written; '' for nothing usable
  const LANG_CODES = { en: 'English', eng: 'English', tl: 'Tagalog', tgl: 'Tagalog', fil: 'Filipino', es: 'Spanish', spa: 'Spanish',
    pt: 'Portuguese', por: 'Portuguese', fr: 'French', fra: 'French', fre: 'French', de: 'German', deu: 'German', ger: 'German',
    nl: 'Dutch', nld: 'Dutch', dut: 'Dutch', it: 'Italian', ita: 'Italian', ko: 'Korean', kor: 'Korean', zh: 'Chinese', zho: 'Chinese', chi: 'Chinese',
    ja: 'Japanese', jpn: 'Japanese', id: 'Indonesian', ind: 'Indonesian', sm: 'Samoan', smo: 'Samoan', to: 'Tongan', ton: 'Tongan',
    mi: 'Māori', mri: 'Māori', mao: 'Māori', hi: 'Hindi', hin: 'Hindi', ru: 'Russian', rus: 'Russian', ar: 'Arabic', ara: 'Arabic',
    ceb: 'Cebuano', ilo: 'Ilocano', hil: 'Hiligaynon', vi: 'Vietnamese', vie: 'Vietnamese', th: 'Thai', tha: 'Thai', fj: 'Fijian', fij: 'Fijian',
    niu: 'Niuean', rar: 'Cook Islands Māori', tpi: 'Tok Pisin', af: 'Afrikaans', afr: 'Afrikaans', ro: 'Romanian', ron: 'Romanian', rum: 'Romanian',
    pl: 'Polish', pol: 'Polish', uk: 'Ukrainian', ukr: 'Ukrainian', ta: 'Tamil', tam: 'Tamil', ml: 'Malayalam', mal: 'Malayalam', pa: 'Punjabi', pan: 'Punjabi' };
  function langName(v) {
    const s = String(v || '').trim();
    if (!s) return '';
    const code = s.toLowerCase().split(/[-_]/)[0];
    if (LANG_CODES[code]) return LANG_CODES[code];
    return /^[a-z]{2,3}$/i.test(s) ? '' : s.charAt(0).toUpperCase() + s.slice(1, 30);
  }

  function guessAbbr(s) {
    s = ' ' + String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ';
    if (/ nkjv | new king james /.test(s)) return 'NKJV';
    if (/ nlt | new living /.test(s)) return 'NLT';
    if (/ niv | new international /.test(s)) return 'NIV';
    if (/ esv | english standard /.test(s)) return 'ESV';
    if (/ nasb | new american standard /.test(s)) return 'NASB';
    if (/ kjv | king james /.test(s)) return 'KJV';
    return '';
  }

  /* ---------- Lookup & references ---------- */
  function lookupStandard(q, exactOnly) {
    const k = norm(q);
    if (!k) return 0;
    if (ALIAS.has(k)) return ALIAS.get(k);
    if (exactOnly) return 0;
    for (let i = 0; i < BOOKS.length; i++) if (norm(BOOKS[i][0]).startsWith(k)) return i + 1;
    return 0;
  }

  // Finds a book in a specific Bible (handles translated book names too). Returns book object or null.
  function findBook(bible, q, exactOnly) {
    if (!bible) return null;
    const k = norm(q);
    if (!k) return null;
    const byN = n => bible.books.find(b => b.n === n) || null;
    let b = bible.books.find(b => norm(b.name) === k);
    if (b) return b;
    const n = lookupStandard(q, true);
    if (n) return byN(n);
    if (exactOnly) return null;
    b = bible.books.find(b => norm(b.name).startsWith(k));
    if (b) return b;
    const m = lookupStandard(q, false);
    return m ? byN(m) : null;
  }

  /* Parses "John 3:16", "jn 3 16-18", "1 Cor 13", "Psalm 23:1-4", "Romans". Returns null if not a reference. */
  function parseReference(bible, input) {
    const s = String(input || '').trim().replace(/\s+/g, ' ');
    const m = s.match(/^((?:[1-3]\s?)?[^\d\s][^\d]*?)\s*(\d+)?(?:\s*[:.\s]\s*(\d+))?(?:\s*[-–—]\s*(\d+))?\s*$/);
    if (!m) return null;
    const chapter = m[2] ? parseInt(m[2], 10) : 0;
    // A bare word ("love") is only a reference if it is exactly a book name/abbreviation.
    const book = findBook(bible, m[1], !chapter);
    if (!book) return null;
    const ch = book.chapters.find(c => c.n === (chapter || 1)) || null;
    if (!ch) return { book, chapter: null, error: `${book.name} has no chapter ${chapter}` };
    const from = m[3] ? parseInt(m[3], 10) : 0;
    let to = m[4] ? parseInt(m[4], 10) : from;
    if (to < from) to = from;
    return { book, chapter: ch, from, to };
  }

  function refLabel(bookName, ch, from, to) {
    if (!from) return `${bookName} ${ch}`;
    return from === to ? `${bookName} ${ch}:${from}` : `${bookName} ${ch}:${from}-${to}`;
  }

  function search(bible, query, scope, limit) {
    limit = limit || 300;
    const q = String(query || '').trim().toLowerCase();
    if (!bible || q.length < 2) return { results: [], total: 0, terms: [] };
    let terms;
    const phrase = q.match(/^"(.+)"$/);
    if (phrase) terms = [phrase[1]];
    else terms = q.split(/\s+/).filter(Boolean);
    const results = [];
    let total = 0;
    for (const b of bible.books) {
      if (scope === 'ot' && b.n > 39) continue;
      if (scope === 'nt' && b.n <= 39) continue;
      if (typeof scope === 'number' && b.n !== scope) continue;
      for (const c of b.chapters) for (const v of c.verses) {
        const t = v.t.toLowerCase();
        if (terms.every(w => t.includes(w))) {
          total++;
          if (results.length < limit) results.push({ book: b, chapter: c, verse: v });
        }
      }
    }
    return { results, total, terms };
  }

  // Writes a Bible model back out as Zefania XML (used when copying to a shared library).
  function toZefania(b) {
    const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    let out = `<?xml version="1.0" encoding="utf-8"?>\n<XMLBIBLE biblename="${x(b.name)}">\n<INFORMATION><title>${x(b.name)}</title><identifier>${x(b.abbr)}</identifier></INFORMATION>\n`;
    for (const bk of b.books) {
      out += `<BIBLEBOOK bnumber="${bk.n}" bname="${x(bk.name)}">\n`;
      for (const c of bk.chapters) {
        out += `<CHAPTER cnumber="${c.n}">`;
        for (const v of c.verses) out += `<VERS vnumber="${v.n}">${x(v.t)}</VERS>`;
        out += '</CHAPTER>\n';
      }
      out += '</BIBLEBOOK>\n';
    }
    return out + '</XMLBIBLE>\n';
  }

  window.CMBible = { BOOKS, toZefania, standardName, fromCompact, parseBibleXml, parseReference, findBook, refLabel, search, guessAbbr, norm };
})();
