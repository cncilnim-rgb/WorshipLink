/* Notes (17.6): a small rich-text box at the foot of the Preview, for typing sermon notes during the message and
   putting them on the screen. Computers only (not phones or tablets). Kept on this computer, one set per schedule.

   Text keeps only bold, italic, underline and colour. On the screen it is always left-aligned and sized to fit.
   A "slide break" line cuts the notes into slides. Nothing reaches the screen until a Show button is pressed.

   Model: slides → lines → runs. A run is { t: text, b, i, u, c } (c = '#rrggbb'); a slide is an array of lines; a
   line an array of runs. The screens draw a slide's `notes` (js/output.js); `lines` holds the same words plain, for
   the live list, the phone remote and older screens. */
window.CMNotes = (function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = [['#ffffff', 'White'], ['#f6c64f', 'Gold'], ['#ff6b6b', 'Red'], ['#6fb2ff', 'Blue'], ['#7fd69a', 'Green']];
  const LOOP_SECS = 10;
  const KEY = name => 'notes:' + (name || '');
  let api = null, doc = null, rec = null, key = null, lastId = '', saveTimer = null, loaded = false;

  /* ---------- model <-> editor ---------- */
  function hex(color) {
    const s = String(color || '').trim().toLowerCase();
    let m = /^#([0-9a-f]{6})$/.exec(s);
    if (m) return '#' + m[1];
    m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
    if (m) return '#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3];
    m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(s);
    if (m) return '#' + [m[1], m[2], m[3]].map(n => Math.min(255, +n).toString(16).padStart(2, '0')).join('');
    return '';
  }
  const cleanColor = c => { const h = hex(c); return h && h !== '#ffffff' && COLORS.some(x => x[0] === h) ? h : ''; };
  function fmtOf(el, fmt) {
    const f = { b: fmt.b, i: fmt.i, u: fmt.u, c: fmt.c }, tag = el.tagName, st = el.style || {};
    if (tag === 'B' || tag === 'STRONG') f.b = true;
    if (tag === 'I' || tag === 'EM') f.i = true;
    if (tag === 'U') f.u = true;
    if (st.fontWeight) f.b = st.fontWeight === 'bold' || +st.fontWeight >= 600;
    if (st.fontStyle) f.i = st.fontStyle === 'italic';
    if (st.textDecorationLine ? /underline/.test(st.textDecorationLine) : /underline/.test(st.textDecoration || '')) f.u = true;
    const col = tag === 'FONT' && el.getAttribute('color') ? el.getAttribute('color') : st.color;
    if (col) f.c = hex(col) === '#ffffff' ? '' : cleanColor(col);
    return f;
  }
  const isBreak = n => n.nodeType === 1 && n.tagName === 'HR';
  // The editor's content as slides (every part, also empty ones, so a part's number is its place in the editor).
  function parse(root) {
    const slides = [[[]]];
    const line = () => { const s = slides[slides.length - 1]; return s[s.length - 1]; };
    const newline = () => slides[slides.length - 1].push([]);
    const walk = (node, fmt) => {
      node.childNodes.forEach(n => {
        if (n.nodeType === 3) {
          const t = n.nodeValue.replace(/[​\r\n]/g, '').replace(/ /g, ' ');
          if (!t) return;
          const l = line(), last = l[l.length - 1], r = { t };
          if (fmt.b) r.b = 1; if (fmt.i) r.i = 1; if (fmt.u) r.u = 1; if (fmt.c) r.c = fmt.c;
          if (last && !!last.b === !!r.b && !!last.i === !!r.i && !!last.u === !!r.u && (last.c || '') === (r.c || '')) last.t += t; else l.push(r);
          return;
        }
        if (n.nodeType !== 1) return;
        if (isBreak(n)) { slides.push([[]]); return; }
        if (n.tagName === 'BR') { newline(); return; }
        const block = /^(DIV|P|LI|H[1-6]|BLOCKQUOTE)$/.test(n.tagName);
        if (block && line().length) newline();
        walk(n, fmtOf(n, fmt));
        if (block && line().length) newline();
      });
    };
    walk(root, {});
    return slides.map(trimSlide);
  }
  const lineText = l => l.map(r => r.t).join('');
  function trimSlide(s) {
    const out = s.map(l => l.filter(r => r.t));
    while (out.length && !lineText(out[0]).trim()) out.shift();
    while (out.length && !lineText(out[out.length - 1]).trim()) out.pop();
    return out;
  }
  // Slides from anywhere (saved on this computer): only the known fields, in the known shapes. The limits are far
  // above anything typed in a sermon (a whole chapter from Insert verse is one run of 5,000 to 15,000 characters):
  // what was typed is never cut, only a damaged record is kept to a size.
  const MAX_SLIDES = 2000, MAX_LINES = 5000, MAX_RUNS = 5000, MAX_TEXT = 200000;
  function clean(slides) {
    if (!Array.isArray(slides)) return [];
    return slides.slice(0, MAX_SLIDES).map(s => Array.isArray(s) ? s.slice(0, MAX_LINES).map(l => Array.isArray(l) ? l.slice(0, MAX_RUNS).map(r => {
      const o = { t: (r && (typeof r.t === 'string' || typeof r.t === 'number') ? String(r.t) : '').slice(0, MAX_TEXT) };
      if (r && r.b) o.b = 1; if (r && r.i) o.i = 1; if (r && r.u) o.u = 1;
      const c = r && cleanColor(r.c); if (c) o.c = c;
      return o;
    }).filter(r => r.t) : []) : []);
  }
  function runHTML(r) {
    let h = esc(r.t);
    if (r.c) h = `<span style="color:${r.c}">${h}</span>`;
    if (r.u) h = `<u>${h}</u>`;
    if (r.i) h = `<i>${h}</i>`;
    if (r.b) h = `<b>${h}</b>`;
    return h;
  }
  const BREAK = '<hr class="nbreak" contenteditable="false">';
  const editorHTML = slides => slides.map(s => s.length ? s.map(l => `<div>${l.map(runHTML).join('') || '<br>'}</div>`).join('') : '<div><br></div>').join(BREAK);
  const plain = s => s.map(lineText);

  /* ---------- what the app asks for ---------- */
  const filled = () => model().map((s, i) => ({ s, part: i })).filter(x => x.s.length);
  const model = () => (doc ? parse(doc) : []);
  function slideOf(s, n, total) {
    return { label: 'Notes', part: total > 1 ? String(n + 1) : '', lines: plain(s), notes: s, footer: '' };
  }
  // The slides of a notes item: the selected words alone, or every part that has text.
  function slides(item) {
    if (item && item.sel) return [slideOf(clean([item.sel])[0] || [], 0, 1)].filter(s => s.lines.length);
    const f = filled();
    return f.map((x, n) => slideOf(x.s, n, f.length));
  }
  const info = item => ({ title: 'Notes', sub: item && item.sel ? 'selection' : (rec && rec.name) || '' });
  // Seconds a slide stays while the notes loop (0 = no loop): the whole notes only, never a selection.
  const loopSecs = item => (rec && rec.loop && item && !item.sel ? LOOP_SECS : 0);

  /* ---------- storage: this computer, one set of notes per schedule ---------- */
  const blank = () => ({ name: '', slides: [[]], loop: false });
  function save() {
    clearTimeout(saveTimer); saveTimer = null;
    if (!loaded || key == null) return;
    rec.slides = model(); rec.name = $('#notesName').value.trim().slice(0, 120); rec.updated = Date.now();
    api.store.setKV(key, rec);
  }
  const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 600); };
  async function load(k, carry) {
    if (loaded && saveTimer) save();
    loaded = false; key = k;
    let r = carry || null;
    if (!r) { try { r = await api.store.getKV(k, null); } catch (e) { r = null; } }
    if (key !== k) return;
    rec = r && typeof r === 'object' ? { name: String(r.name || ''), slides: clean(r.slides), loop: !!r.loop } : blank();
    if (!rec.slides.length) rec.slides = [[]];
    doc.innerHTML = editorHTML(rec.slides);
    $('#notesName').value = rec.name; $('#notesLoop').checked = rec.loop;
    loaded = true;
    if (carry) save();
    refresh();
  }
  // The open schedule changed (another one opened, a new one, renamed): its own notes. A rename keeps the notes.
  function follow() {
    const s = api.schedule(), k = KEY(s.name);
    if (k === key) { lastId = s.id || lastId; return; }
    const renamed = loaded && s.id && s.id === lastId && key != null;
    if (renamed) { rec.slides = model(); rec.name = $('#notesName').value.trim(); }
    lastId = s.id || '';
    const old = key;
    load(k, renamed ? { name: rec.name, slides: rec.slides, loop: rec.loop } : null);
    // the notes moved with the schedule: nothing stays under the old name, where a later schedule of that name
    // (New on the same day takes "<date> Service" again) would open with them
    if (renamed && old !== k) { try { Promise.resolve(api.store.del('kv', old)).catch(() => {}); } catch (e) { /* ignore */ } }
  }

  /* ---------- the editor ---------- */
  const inDoc = n => !!n && doc.contains(n.nodeType === 1 ? n : n.parentNode);
  function selRange() {
    const s = window.getSelection();
    return s && s.rangeCount && inDoc(s.anchorNode) && inDoc(s.focusNode) ? s.getRangeAt(0) : null;
  }
  // Which part (0 = before the first slide break) the cursor is in.
  function cursorPart() {
    const r = selRange();
    if (!r) return -1;
    const probe = document.createRange();
    probe.setStart(doc, 0); probe.setEnd(r.startContainer, r.startOffset);
    return probe.cloneContents().querySelectorAll('hr').length;
  }
  function cmd(name, value) {
    doc.focus();
    try { document.execCommand('styleWithCSS', false, name === 'foreColor'); document.execCommand(name, false, value); } catch (e) { /* ignore */ }
    changed();
  }
  function insertBreak() {
    doc.focus();
    if (!selRange()) placeEnd();
    document.execCommand('insertHTML', false, BREAK + '<div><br></div>');
    changed();
  }
  function placeEnd() {
    const r = document.createRange(); r.selectNodeContents(doc); r.collapse(false);
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function insertVerse() {
    const v = api.verse();
    if (!v) { api.toast('Open a passage in the Scripture tab first, then Insert verse puts it in the notes.', 'warn'); return; }
    doc.focus();
    if (!selRange()) placeEnd();
    document.execCommand('insertHTML', false, `<i>${esc('“' + v.text + '”')}</i>${esc(' — ' + v.ref)}`);
    changed();
  }
  // The selected words as one slide (whole lines keep their breaks).
  function selection() {
    const r = selRange();
    if (!r || r.collapsed) return null;
    const box = document.createElement('div'), wrap = document.createElement('div');
    // the formatting around the selection (bold set on a parent) travels with it
    let fmt = {}; const chain = [];
    for (let n = r.commonAncestorContainer; n && n !== doc; n = n.parentNode) if (n.nodeType === 1) chain.unshift(n);
    chain.forEach(n => { fmt = fmtOf(n, fmt); });
    wrap.appendChild(r.cloneContents()); box.appendChild(wrap);
    wrap.querySelectorAll('hr').forEach(h => h.replaceWith(document.createElement('br')));
    if (fmt.b) wrap.style.fontWeight = 'bold';
    if (fmt.i) wrap.style.fontStyle = 'italic';
    if (fmt.u) wrap.style.textDecoration = 'underline';
    if (fmt.c) wrap.style.color = fmt.c;
    const s = parse(box)[0];
    return s && s.length ? s : null;
  }

  /* ---------- showing ---------- */
  function showSlide() {
    const f = filled();
    if (!f.length) { api.toast('Type something in the notes first.', 'warn'); return; }
    let part = cursorPart();
    if (part < 0) part = shownPart() >= 0 ? shownPart() : f[0].part;
    const n = f.findIndex(x => x.part === part);
    if (n < 0) { api.toast('Nothing is typed in this slide yet.', 'warn'); return; }
    save();
    api.show({ type: 'notes' }, n);
  }
  function showSelection() {
    const s = selection();
    if (!s) { api.toast('Select the words to show first (drag over them in the notes).', 'warn'); return; }
    api.show({ type: 'notes', sel: s }, 0);
  }
  // The part of the editor that is on the screen now (-1: none, or a selection).
  function shownPart() {
    const L = api.live();
    if (!L || L.item.type !== 'notes' || L.item.sel || L.mode !== 'live') return -1;
    const cur = L.slides[L.index], f = filled();
    if (!cur) return -1;
    const same = x => JSON.stringify(x.s) === JSON.stringify(cur.notes);
    return f[L.index] && same(f[L.index]) ? f[L.index].part : (f.find(same) || { part: -1 }).part;
  }

  /* ---------- drawing the drawer ---------- */
  function refresh() {
    if (!doc || $('#notes').hidden) return;
    const f = filled(), L = api.live(), onNotes = !!L && L.item.type === 'notes', part = shownPart();
    const n = f.findIndex(x => x.part === part);
    $('#notesMeta').textContent = !f.length ? 'Kept on this computer, with this schedule'
      : `${f.length} slide${f.length === 1 ? '' : 's'}` + (onNotes && L.mode === 'live' ? (L.item.sel ? ' · a selection is on the screen' : n >= 0 ? ` · slide ${n + 1} on the screen` : ' · on the screen (changed since)') : ' · not on the screen');
    // marks beside each part: on the screen / not shown yet
    const marks = $('#notesMarks'), hrs = Array.from(doc.querySelectorAll('hr')), parts = model();
    let html = '';
    if (f.length) {
      for (let i = 0; i <= hrs.length; i++) {
        if (!parts[i] || !parts[i].length) continue;
        const top = i === 0 ? 0 : hrs[i - 1].offsetTop + hrs[i - 1].offsetHeight;
        const bottom = i < hrs.length ? hrs[i].offsetTop : doc.scrollHeight;
        const live = i === part;
        html += `<div class="nmark${live ? ' live' : ''}" style="top:${top}px;height:${Math.max(18, bottom - top)}px"><span>${live ? 'ON THE SCREEN' : onNotes && !L.item.sel ? '' : 'NOT SHOWN YET'}</span></div>`;
      }
    }
    if (marks._html !== html) { marks.innerHTML = html; marks._html = html; }
    marks.style.height = doc.scrollHeight + 'px';
    doc.classList.toggle('is-empty', !f.length && hrs.length === 0 && !doc.textContent.trim());
    toolState();
  }
  function toolState() {
    const r = selRange();
    let b = false, i = false, u = false;
    if (r) { try { b = document.queryCommandState('bold'); i = document.queryCommandState('italic'); u = document.queryCommandState('underline'); } catch (e) { /* ignore */ } }
    document.querySelectorAll('#notes [data-ncmd="bold"]').forEach(x => x.classList.toggle('on', b));
    document.querySelectorAll('#notes [data-ncmd="italic"]').forEach(x => x.classList.toggle('on', i));
    document.querySelectorAll('#notes [data-ncmd="underline"]').forEach(x => x.classList.toggle('on', u));
    // the little bar beside selected words
    const bub = $('#notesBubble'), body = $('#notesBody');
    if (r && !r.collapsed && !$('#notes').classList.contains('folded')) {
      const a = r.getBoundingClientRect(), o = body.getBoundingClientRect();
      bub.hidden = false;
      const below = a.bottom - o.top + 8, above = a.top - o.top - bub.offsetHeight - 8;
      bub.style.top = (below + bub.offsetHeight < o.height ? below : Math.max(4, above)) + 'px';
      bub.style.left = Math.max(6, Math.min(a.left - o.left, o.width - bub.offsetWidth - 6)) + 'px';
    } else bub.hidden = true;
  }
  // 17.7.1: called on every slide change. The drawer only needs redrawing when notes are, or just were, on the screen.
  let wasOnNotes = true;
  function liveChanged() {
    const L = api.live(), on = !!L && L.item.type === 'notes';
    if (!on && !wasOnNotes) return;
    wasOnNotes = on; refresh();
  }
  function changed() { saveSoon(); refresh(); }

  /* ---------- size: drag the top edge; right down = folded ---------- */
  const FOLD_AT = 120, MIN_H = 200;
  function setHeight(h, remember) {
    const el = $('#notes'), pane = el.parentNode, max = Math.max(MIN_H, pane.clientHeight - 150);
    const fold = h < FOLD_AT;
    el.classList.toggle('folded', fold);
    if (!fold) { h = Math.max(MIN_H, Math.min(max, h)); el.style.setProperty('--notes-h', h + 'px'); }
    $('#notesFold').title = fold ? 'Open the notes' : 'Fold the notes away';
    if (remember) { try { localStorage.setItem('cm-notes-fold', fold ? '1' : '0'); if (!fold) localStorage.setItem('cm-notes-h', String(Math.round(h))); } catch (e) { /* ignore */ } }
    refresh();
  }
  const savedH = () => { const h = +localStorage.getItem('cm-notes-h'); return h >= MIN_H ? h : 320; };
  const toggle = () => setHeight($('#notes').classList.contains('folded') ? savedH() : 0, true);

  function init(a) {
    api = a;
    const el = $('#notes');
    if (!el || api.handheld) return;   // phones and tablets: no notes
    doc = $('#notesDoc');
    el.hidden = false;
    $('#notesColors').innerHTML = COLORS.map(c => `<button type="button" class="nsw" data-ncolor="${c[0]}" title="${c[1]} text" style="background:${c[0]}"></button>`).join('');
    setHeight(localStorage.getItem('cm-notes-fold') === '0' ? savedH() : 0, false);

    // buttons keep the selection: act on mousedown
    el.addEventListener('mousedown', e => {
      const b = e.target.closest('[data-ncmd], [data-ncolor], #notesVerse, #notesBreak, #notesShowSel, #notesShow, #notesSelShow');
      if (!b) return;
      e.preventDefault();
      if (b.dataset.ncmd) cmd(b.dataset.ncmd);
      else if (b.dataset.ncolor) cmd('foreColor', b.dataset.ncolor);
      else if (b.id === 'notesVerse') insertVerse();
      else if (b.id === 'notesBreak') insertBreak();
      else if (b.id === 'notesShow') showSlide();
      else showSelection();
    });
    $('#notesFold').onclick = toggle;
    $('#notesToggle').onclick = toggle;
    $('#notesLoop').onchange = e => { rec.loop = e.target.checked; save(); api.loopChanged(); refresh(); };
    $('#notesName').addEventListener('input', saveSoon);
    doc.addEventListener('input', changed);
    doc.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === 'Enter') { e.preventDefault(); if (e.shiftKey) showSlide(); else insertBreak(); }
      else if (mod && !e.shiftKey && /^[biu]$/i.test(e.key)) { e.preventDefault(); cmd({ b: 'bold', i: 'italic', u: 'underline' }[e.key.toLowerCase()]); }
    });
    // pasted text comes in plain: only the notes' own formatting exists here
    doc.addEventListener('paste', e => {
      e.preventDefault();
      const t = (e.clipboardData || window.clipboardData).getData('text/plain');
      if (t) document.execCommand('insertText', false, t.replace(/\r/g, ''));
    });
    doc.addEventListener('drop', e => e.preventDefault());
    document.addEventListener('selectionchange', () => { if (doc && (selRange() || !$('#notesBubble').hidden)) toolState(); });
    doc.parentNode.addEventListener('scroll', toolState);
    window.addEventListener('resize', refresh);
    window.addEventListener('pagehide', () => { if (saveTimer) save(); });

    // drag the top edge
    const grip = $('#notesGrip');
    grip.addEventListener('pointerdown', e => {
      e.preventDefault(); grip.setPointerCapture(e.pointerId);
      const pane = el.parentNode.getBoundingClientRect();
      const move = ev => setHeight(pane.bottom - ev.clientY, false);
      const up = ev => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); setHeight(pane.bottom - ev.clientY, true); };
      grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
    grip.addEventListener('dblclick', toggle);

    follow();
    setInterval(follow, 700);
  }

  return { init, slides, info, loopSecs, refresh, liveChanged, parse, clean, editorHTML, LOOP_SECS, get ready() { return !!doc; } };
})();
