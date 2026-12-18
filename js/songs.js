/* Song text format (matches the imported library):
     File name:  "<Title> -by- <Artist>.txt"   (also accepts "<Title> by <Artist>.txt" or just "<Title>.txt")
     Contents:   [Verse] / [Chorus] / [Bridge 2] ... headers, each followed by lyric lines; a blank line under a
                 header starts the next slide of that section. Optional "Title:", "Artist:", "Key:", "CCLI:" lines at the top
                 (1.4.3: Title and Artist are written there when the file's name can't hold them exactly).
   In a song as read, `sections` holds one entry per blank-line part: the parts of one section follow each other with
   the same label. 1.0.0: the header is written once per section (it used to be repeated before every part; both read
   the same), and slides are numbered within their section: "Verse 2 (1/2)". */
(function () {
  'use strict';

  function parseFilename(fname) {
    const base = String(fname).split('/').pop().replace(/\.(txt|text|song)$/i, '');
    let title = base, artist = '';
    const m = base.match(/^(.*?)\s+-by-\s+(.*)$/i) || base.match(/^(.*)\s+by\s+(.*)$/);
    if (m) { title = m[1]; artist = m[2]; }
    const fix = s => s.replace(/([A-Za-z])_(s|t|ll|re|ve|d|m)\b/g, "$1'$2").replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    return { title: fix(title), artist: fix(artist) };
  }

  function parseText(text) {
    const lines = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
    const meta = {};
    const sections = [];
    let cur = null, gap = false;
    for (const raw of lines) {
      const line = raw.replace(/\s+$/, '');
      const t = line.trim();
      const h = t.match(/^\[(.+?)\]$/);
      if (h) { cur = { label: h[1].trim(), lines: [] }; sections.push(cur); gap = false; continue; }
      if (!t) { if (cur && cur.lines.length) gap = true; continue; }
      if (!sections.length && !cur) {
        const mm = t.match(/^(title|artist|author|key|ccli|copyright)\s*:\s*(.*)$/i);
        if (mm) { meta[mm[1].toLowerCase() === 'author' ? 'artist' : mm[1].toLowerCase()] = mm[2].trim(); continue; }
      }
      if (!cur || gap) { cur = { label: cur ? cur.label : '', lines: [] }; sections.push(cur); gap = false; }
      cur.lines.push(t);
    }
    return { meta, sections: sections.filter(s => s.lines.length) };
  }

  // A part continues the section before it when it has the same label (a blank line made it, or an older copy of
  // the app wrote the header again before it).
  const continues = (sections, i) => i > 0 && sections[i].label === sections[i - 1].label;
  // The words: what the song editor shows.
  function toLyrics(song) {
    return song.sections.map((s, i) => (s.label && !continues(song.sections, i) ? `[${s.label}]\r\n` : '') + s.lines.join('\r\n')).join('\r\n\r\n');
  }
  // The file: 1.0.0 keeps the song's key, CCLI song number and copyright line at the top (before, the editor's Key and
  // CCLI # were lost when the song was saved, and so was an imported "Copyright:" line). Every version reads them.
  // 1.4.3: the title and artist are written at the top as well ("Title:", "Artist:") when the file's name can't hold
  // them exactly: a name has no ? : " / \ * < > |, turns _ into a space, takes " by " for the artist ("Day by Day.txt")
  // and gets " (2)" when two songs share a name. Before, such a song came back with another title after a reload and
  // on the other devices ("Who Am I?" as "Who Am I"). Every version reads these lines. `fileName`: the name the file
  // is saved under, when it isn't simply toFilename(song).
  function toText(song, fileName) {
    const one = v => String(v || '').replace(/\s+/g, ' ').trim();
    const title = one(song.title), artist = one(song.artist), named = parseFilename(fileName || toFilename(song));
    const meta = [];
    if (title && (named.title !== title || named.artist !== artist)) {
      meta.push(`Title: ${title}`);
      if (artist || named.artist) meta.push(`Artist: ${artist}`);   // an empty one says: no artist, whatever the name looks like
    }
    for (const [k, v] of [['Key', song.key], ['CCLI', song.ccli], ['Copyright', song.copyright]]) if (one(v)) meta.push(`${k}: ${one(v)}`);
    return (meta.length ? meta.join('\r\n') + '\r\n\r\n' : '') + toLyrics(song) + '\r\n';
  }
  // How many sections (headers) a song has.
  function sectionCount(sections) { return sections.filter((s, i) => !continues(sections, i)).length; }

  function toFilename(song) {
    const clean = s => String(s || '').replace(/[\\/:*?"<>|]+/g, '_').trim();
    return clean(song.title || 'Untitled') + (song.artist ? ' -by- ' + clean(song.artist) : '') + '.txt';
  }

  function fromFile(fileName, text) {
    const { title, artist } = parseFilename(fileName);
    const p = parseText(text);
    return {
      title: p.meta.title || title,
      artist: p.meta.title && 'artist' in p.meta ? p.meta.artist : (p.meta.artist || artist),   // 1.4.3: with a Title line, an empty Artist line means none
      key: p.meta.key || '', ccli: p.meta.ccli || '', copyright: p.meta.copyright || '',
      sections: p.sections
    };
  }

  // Split each part into slides with at most `maxLines` lines (balanced: 7 lines -> 4 + 3). `part` numbers the slides
  // of one section ("1/2", shown as "Verse 2 (1/2)"); a section with one slide has none.
  function toSlides(song, maxLines) {
    maxLines = Math.max(1, maxLines || 4);
    const slides = [];
    let start = 0;
    const number = end => { const n = end - start; for (let k = start; k < end; k++) slides[k].part = n > 1 ? `${k - start + 1}/${n}` : ''; };
    song.sections.forEach((s, si) => {
      if (!continues(song.sections, si)) { number(slides.length); start = slides.length; }
      const n = Math.ceil(s.lines.length / maxLines);
      const per = Math.ceil(s.lines.length / n);
      for (let i = 0; i < n; i++) {
        slides.push({ label: s.label || 'Lyrics', part: '', section: si, lines: s.lines.slice(i * per, (i + 1) * per) });
      }
    });
    number(slides.length);
    return slides;
  }

  // Identity used to match songs on import. Keeps letters and digits in any language
  // (the old ASCII-only key made every non-English title look identical).
  const key = s => {
    const k = (String(s.title || '') + '|' + String(s.artist || '')).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}|]/gu, '');
    return k.replace(/\|/g, '') ? k : (String(s.title || '') + '|' + String(s.artist || '')).trim().toLowerCase();
  };

  window.CMSongs = { parseFilename, parseText, toText, toLyrics, toFilename, fromFile, toSlides, sectionCount, key };
})();
