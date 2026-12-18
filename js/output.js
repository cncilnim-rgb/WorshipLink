/* Output rendering. Every display (live monitor, preview, external output window, local fullscreen)
   renders the same 1080-high stage and scales it to fit, so what you see is what is projected. The stage is 1920 wide
   (16:9) unless a display is given another shape (1.4.2: Slide shape, for the Main Screen and the Stage). */
(function () {
  'use strict';
  const W = 1920, H = 1080;
  // The logo shown by the Logo button and at the top left is the one picked in Settings (logoImage: a picture). 1.0.0:
  // no church logo comes with the app any more; without a picture the Logo button shows the church name.
  // Addresses that other devices open (the TV page, the phone remote, the logo on a TV) must be the website's,
  // also when this page runs inside the desktop app (app://…) or from a file.
  // 1.0.0 (public): worked out on each use: the desktop app can be given the website's address while it runs
  const OWN_SRC = document.currentScript && document.currentScript.src;
  function siteBase() {
    try {
      const own = OWN_SRC ? new URL('../', OWN_SRC).href : new URL('./', location.href).href;
      if (/^https?:/.test(own)) return own;
      const site = window.CM_CONFIG && window.CM_CONFIG.siteUrl;
      return site ? new URL(site.replace(/\/?$/, '/')).href : own;
    } catch (e) { return ''; }
  }
  const siteURL = path => { try { return new URL(path, siteBase() || location.href).href; } catch (e) { return path; } };
  // 1.0.0 (public): false in a desktop app that has no website address yet (the TV page, the internet remote and the
  // lower third link need the website)
  const hasSite = () => /^https?:/i.test(siteBase());
  // '' (none picked) and 'none' (the old "Name only") both mean no picture.
  const logoSrc = theme => (theme.logoImage && theme.logoImage !== 'none' ? theme.logoImage : '');

  const STAGE_CSS = `
.cm-wrap{position:relative;width:100%;height:100%;overflow:hidden;background:#000;-webkit-text-size-adjust:none;text-size-adjust:none}
.cm-stage{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;overflow:hidden;background:#000}
.cm-bg{position:absolute;inset:0;background-size:cover;background-position:center;transition:opacity .4s}
.cm-bg::after{content:"";position:absolute;inset:0;background:rgba(0,0,0,var(--dim,0))}
.cm-bgvid{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover}
.cm-layer{position:absolute;inset:0;display:flex;flex-direction:column;transition-property:opacity;transition-timing-function:ease}
.cm-layer.out{opacity:0}
.cm-content{position:relative;flex:1;display:flex;align-items:center;justify-content:center;padding:80px 110px 40px;min-height:0}
.cm-text{width:100%;max-height:100%;line-height:1.22;text-wrap:balance;overflow:hidden}
.cm-text .ln{display:block}
.cm-text.notes{display:block;flex:none;height:auto;min-height:0;border:0;background:none;position:static;text-wrap:wrap;line-height:1.28}
.cm-text.notes .ln{min-height:1.28em}
.cm-text sup{font-size:.5em;vertical-align:.7em;opacity:.75;margin:0 .15em 0 .3em;font-weight:600}
.cm-text.bible{line-height:1.3;text-wrap:pretty}
.cm-text.bible.compact{line-height:1.18}
.cm-text.compact .cm-aside{line-height:1.2}
.cm-footer{position:relative;padding:0 110px 56px;font-size:40px;opacity:.85;letter-spacing:.02em;min-height:40px}
.cm-pic{position:absolute;inset:0;background-position:center;background-repeat:no-repeat}
.cm-pic.fit{background-size:contain;background-color:#000}
.cm-pic.fill{background-size:cover}
.cm-pic.fill::after{content:"";position:absolute;inset:0;background:rgba(0,0,0,.45)}
.cm-vid{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;background:#000}
.cm-text .cm-h{display:block;font-weight:700;font-size:1.3em;line-height:1.15;margin-bottom:.3em}
.cm-text.custom .ln{min-height:1.22em}
.cm-logo{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:30px;opacity:0;transition:opacity .5s}
.cm-logo.on{opacity:1}
.cm-logo img{max-width:60%;max-height:60%;object-fit:contain}
.cm-logo .name{font-size:110px;font-weight:600;letter-spacing:.02em;text-align:center;padding:0 100px}
.cm-black{position:absolute;inset:0;background:#000;opacity:0;transition:opacity .4s;pointer-events:none}
.cm-share{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;background:#000;display:none}
.cm-share.on{display:block}
.cm-cd{position:absolute;left:52px;top:44px;display:none;background:rgba(0,0,0,.58);border:2px solid rgba(255,255,255,.28);border-radius:20px;padding:16px 30px 20px;color:#fff;line-height:1;text-shadow:none;font-family:'Segoe UI',system-ui,-apple-system,'Helvetica Neue',Arial,sans-serif}
.cm-cd.on{display:block}
.cm-cd small{display:block;font-size:30px;font-weight:500;opacity:.88;margin-bottom:10px;max-width:760px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cm-cd small:empty{display:none}
.cm-cd b{display:block;font-size:92px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.01em}
.cm-cd.warn b{color:#ffd166}
.cm-black.on{opacity:1}
.cm-layers{position:absolute;left:0;top:0;right:0;bottom:0}
.cm-content.top{align-items:flex-start}
.cm-ref{position:relative;flex:none;padding:64px 110px 0;text-align:center;font-weight:700;line-height:1.15;white-space:nowrap;overflow:hidden;letter-spacing:.01em}
.cm-ref .ab{font-size:.5em;font-weight:600;opacity:.8;margin-left:.45em;letter-spacing:.05em}
.cm-content.under-ref{padding:24px 110px 64px}
.cm-cols{display:flex;align-items:flex-start;width:100%}
.cm-col{flex:1 1 0;min-width:0}
.cm-col+.cm-col{margin-left:80px}
.cm-col .cm-lab{display:block;font-size:.55em;font-weight:700;letter-spacing:.08em;opacity:.7;margin-bottom:.3em}
.cm-cols.tithes .cm-aside{flex:0 1 44%;font-size:.86em;line-height:1.3;padding-right:56px;border-right:4px solid rgba(255,255,255,.3)}
.cm-cols.tithes .cm-col+.cm-col{margin-left:56px}
.cm-aside .ah{display:block;font-weight:700;font-size:1.12em;margin-bottom:.1em}
.cm-aside .tl{display:block;font-size:.55em;font-weight:700;letter-spacing:.09em;text-transform:uppercase;opacity:.7;margin-top:.7em}
.cm-aside .tv{display:block;font-weight:600}
.cm-msg{position:absolute;left:0;right:0;bottom:0;display:none;padding:24px 90px 28px;background:rgba(0,0,0,.82);color:#fff;font-size:52px;font-weight:600;line-height:1.25;text-align:center;overflow:hidden;max-height:178px;text-shadow:none}
.cm-msg.on{display:block}
.cm-text.cm-lines{white-space:nowrap;text-wrap:nowrap}
`;
  // The Bible reference sits at the top, this much larger than the verses (17.5).
  const REF_K = 1.2;
  const MSG_MAX = 200;

  function ensureCss(doc) {
    if (doc.getElementById('cm-stage-css')) return;
    const st = doc.createElement('style');
    st.id = 'cm-stage-css';
    st.textContent = STAGE_CSS;
    doc.head.appendChild(st);
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // 1.4.2: the text of an element, piece by piece in order (for keepLines)
  function textNodes(root) {
    const out = [], w = root.ownerDocument.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */, null);
    for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n);
    return out;
  }
  // a line break before each [text piece, position]; done from the end so the earlier positions stay right
  function setBreaks(el, breaks) {
    const nodes = textNodes(el);
    for (let k = breaks.length - 1; k >= 0; k--) {
      const t = nodes[breaks[k][0]], at = breaks[k][1];
      if (!t || !t.parentNode) continue;
      const br = el.ownerDocument.createElement('br');
      if (at <= 0) t.parentNode.insertBefore(br, t);
      else if (at < t.data.length) t.parentNode.insertBefore(br, t.splitText(at));
    }
  }

  // Custom slides (announcements): heading and text lines.
  function customTextHTML(c) {
    let h = c.heading ? `<span class="cm-h">${esc(c.heading)}</span>` : '';
    if (c.text) h += String(c.text).split('\n').map(l => `<span class="ln">${esc(l)}</span>`).join('');
    return h;
  }
  // Only picture data (data URLs) or a link from this site are put in a style attribute.
  // 17.5.2: the check reads the whole picture (up to a few MB), so its answer is remembered for the latest pictures.
  const PIC_OK = new Map();
  function picURL(v) {
    if (typeof v !== 'string' || !v) return '';
    const known = PIC_OK.get(v);
    if (known !== undefined) return known;
    const ok = /^(data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+|https?:\/\/[^"'()\s]+)$/.test(v) ? v : '';
    PIC_OK.set(v, ok);
    if (PIC_OK.size > 64) PIC_OK.delete(PIC_OK.keys().next().value);
    return ok;
  }
  // 17.5.2: on the computer, the app gives each picture a short blob: address (setPictureResolver), so a slide change no
  // longer pastes megabytes of picture data into every screen. TVs and the OBS page have none: the data is used as is.
  let picResolver = null;
  const blobPic = v => (typeof v === 'string' && /^blob:[^"'()<>\s]+$/.test(v) ? v : '');
  function showPic(v) {
    const u = picURL(v);
    if (!u || !picResolver) return u;
    try { return blobPic(picResolver(u)) || u; } catch (e) { return u; }
  }
  // A video on this device (blob: address made by the app from its saved copy).
  const mediaURL = v => (typeof v === 'string' && /^blob:[^"'<>\s]+$/.test(v) ? v : '');
  // Identifies a picture cheaply (the data can be large): its length and two pieces of it.
  const picKey = v => (v ? v.length + ':' + v.slice(30, 90) + v.slice(-60) : '');

  // Two translations side by side (17.5): one verse each, with the translation's short name above it.
  // several verses on one slide (Compress) carry their numbers, as a plain Bible slide does
  const versesHTML = (verses, theme) => (verses || []).map(v => (theme && theme.verseNumbers && verses.length > 1 ? `<sup>${v.n}</sup>` : '') + esc(v.t)).join(' ');
  function bibleCol(verses, abbr, theme) {
    const t = versesHTML(verses, theme);
    return `<div class="cm-col"><span class="cm-lab">${esc(abbr || '')}</span>${t || '—'}</div>`;
  }
  // The tithes slide (17.5): the church's online giving details on the left, the verse on the right.
  const TITHE_ROWS = [['name', 'Account Name'], ['number', 'Account Details'], ['code', 'Code'], ['reference', 'Reference']];
  function tithesHTML(t) {
    const keep = v => esc(v).replace(/-/g, '\u2011');   // non-breaking hyphens: 12-3456-7890123-00 stays on one line
    return '<span class="ah">Online tithes</span>' + TITHE_ROWS.filter(r => t && t[r[0]]).map(r => `<span class="tl">${r[1]}</span><span class="tv">${keep(t[r[0]])}</span>`).join('');
  }
  // Notes (17.6): lines of runs { t, b, i, u, c } — only bold, italic, underline and a colour; always left-aligned.
  function notesHTML(lines) {
    return (Array.isArray(lines) ? lines : []).map(function (l) {
      const runs = (Array.isArray(l) ? l : []).map(function (r) {
        if (!r || r.t == null) return '';
        const css = (r.b ? 'font-weight:700;' : '') + (r.i ? 'font-style:italic;' : '') + (r.u ? 'text-decoration:underline;' : '') +
          (/^#[0-9a-f]{6}$/i.test(r.c || '') ? 'color:' + r.c + ';' : '');
        return css ? '<span style="' + css + '">' + esc(r.t) + '</span>' : esc(r.t);
      }).join('');
      return '<span class="ln">' + runs + '</span>';
    }).join('');
  }
  function slideHTML(slide, theme) {
    if (slide.notes) return notesHTML(slide.notes);
    if (!slide) return '';
    if (slide.custom) return customTextHTML(slide.custom);
    if (slide.verses2) return `<div class="cm-cols">${bibleCol(slide.verses, slide.abbr, theme)}${bibleCol(slide.verses2, slide.abbr2, theme)}</div>`;
    if (slide.verses && slide.tithes) {
      return `<div class="cm-cols tithes"><div class="cm-col cm-aside">${tithesHTML(slide.tithes)}</div><div class="cm-col">${versesHTML(slide.verses, theme)}</div></div>`;
    }
    if (slide.verses) {
      return slide.verses.map(v => (theme.verseNumbers ? `<sup>${v.n}</sup>` : '') + esc(v.t)).join(' ');
    }
    return (slide.lines || []).map(l => `<span class="ln">${esc(theme.uppercase ? l.toUpperCase() : l)}</span>`).join('');
  }

  // The reference above Bible verses: "John 3:16" with the translation's short name smaller beside it
  // (slides from computers before 17.5 only have the footer text, "John 3:16 (KJV)").
  function refHTML(slide) {
    if (slide.ref) return esc(slide.ref) + (slide.abbr && !slide.verses2 ? `<span class="ab">${esc(slide.abbr)}</span>` : '');
    return esc(slide.footer || '');
  }

  class Display {
    // container: element to fill. opts: { animate: bool }
    constructor(container, opts) {
      this.c = container;
      this.doc = container.ownerDocument;
      this.opts = opts || {};
      ensureCss(this.doc);
      this.c.classList.add('cm-wrap');
      this.c.innerHTML = '<div class="cm-stage"><div class="cm-bg"></div><div class="cm-layers"></div><video class="cm-share" muted playsinline></video><div class="cm-logo"></div><div class="cm-msg"></div><div class="cm-cd"><small></small><b></b></div><div class="cm-black"></div></div>';
      this.stage = this.c.querySelector('.cm-stage');
      this.msg = this.c.querySelector('.cm-msg');
      this.msgText = ''; this.reserve = 0;
      this.shareEl = this.c.querySelector('.cm-share'); this.shareEl.muted = true;   // 1.4.0: Share a screen
      this.cdEl = this.c.querySelector('.cm-cd'); this.cdEnd = 0; this.cdLeft = 0; this.cdPaused = false; this.cdShown = ''; this.cdTimer = 0;   // 1.4.0
      this.bg = this.c.querySelector('.cm-bg');
      this.layers = this.c.querySelector('.cm-layers');
      this.logo = this.c.querySelector('.cm-logo');
      this.black = this.c.querySelector('.cm-black');
      this.key = null;
      this.W = W; this.H = H; this.shape = '16:9';   // 1.4.2: see setShape
      this.scale();
      const win = this.doc.defaultView;
      if (win.ResizeObserver) { this.ro = new win.ResizeObserver(() => this.scale()); this.ro.observe(this.c); }
      else win.addEventListener('resize', () => this.scale());
    }
    scale() {
      const w = this.c.clientWidth, h = this.c.clientHeight;
      if (!w || !h) return;
      if (this.shape !== '16:9') this.reshape(w, h);
      const s = Math.min(w / this.W, h / this.H);
      this.stage.style.transform = `translate(${(w - this.W * s) / 2}px,${(h - this.H * s) / 2}px) scale(${s})`;
      // A slide drawn while this display was hidden (e.g. the Live tab on a phone) is fitted once it can be measured.
      if (this.pending) { const p = this.pending; this.pending = null; if (p.el.isConnected) this.fit(p.el, p.max, p.ref, p.k); }
      if (this.lastText && this.lastText.isConnected) this.keepLines(this.lastText);   // 1.4.2: turned, or shown at last
    }
    // 1.4.2: the slide's shape — '16:9' (1920 x 1080, as always), '16:10' (1728 x 1080), '4:3' (1440 x 1080), a number
    // (width / height: the Live monitor takes the Main Screen's), or 'auto': the shape of the window it fills, between 5:4
    // and 21:9, so the slides fill a screen of any shape with no black bars. The height stays 1080 and only the width
    // changes; the slide on screen is laid out again for its new room (its words fitted again, without fading: a video
    // slide plays on).
    setShape(shape) {
      shape = shape || '16:9';
      if (shape === this.shape) return;
      this.shape = shape;
      this.reshape(this.c.clientWidth, this.c.clientHeight);
      this.scale();
    }
    reshape(cw, ch) {
      const sh = this.shape;
      let r = 16 / 9;
      if (sh === '4:3') r = 4 / 3;
      else if (sh === '16:10') r = 16 / 10;
      else if (typeof sh === 'number' && sh > 0) r = sh;
      else if (sh === 'auto' && cw && ch) r = cw / ch;
      r = Math.max(5 / 4, Math.min(21 / 9, r));
      const w = Math.round(H * r);
      if (Math.abs(w - this.W) < 2) return;   // a pixel of rounding is not a new shape
      this.W = w;
      this.stage.style.width = w + 'px';
      if (this.msgText) { const t = this.msgText; this.msgText = null; this.setMessage(t); }   // its height, measured again
      [...this.layers.children].forEach(l => {
        const t = !l.classList.contains('out') && l.querySelector('.cm-text');
        if (t && t._cmFit) this.fit(t, t._cmFit[0], t._cmFit[1], t._cmFit[2]);
      });
      if (this.onShape) this.onShape(w, this.H);
    }
    applyTheme(theme) {
      const st = this.stage.style;
      st.color = theme.fg; st.fontFamily = theme.font;
      st.background = theme.bg;
      const bgi = theme.bgImage ? (showPic(theme.bgImage) || theme.bgImage) : '';
      if (bgi !== this.bgImage) { this.bgImage = bgi; this.bg.style.backgroundImage = bgi ? `url("${bgi}")` : 'none'; }
      this.bg.style.setProperty('--dim', theme.bgImage || theme.bgVideo ? (theme.dim || 0) / 100 : 0);
      this.setBgVideo(this.opts.stillBackground ? '' : mediaURL(theme.bgVideo));
      st.textShadow = theme.shadow ? '0 4px 18px rgba(0,0,0,.65), 0 2px 4px rgba(0,0,0,.6)' : 'none';
      const src = logoSrc(theme);
      const logoHtml = src ? `<img src="${esc(src)}" alt="">` : `<div class="name">${esc(theme.churchName && theme.churchName !== 'Church ' + 'Presenter' ? theme.churchName : '')}</div>`;
      if (logoHtml !== this.logoHtml) { this.logo.innerHTML = logoHtml; this.logoHtml = logoHtml; }   // don't reload the image on every slide
    }
    // A moving background: a silent looping video over the background picture (its first frame), which still shows
    // where the video can't play (TVs get only the picture). Kept playing across slides; replaced only when it changes.
    setBgVideo(url) {
      if (url === (this.bgVideoUrl || '')) return;
      this.bgVideoUrl = url;
      const old = this.bg.querySelector('video');
      if (old) { try { old.pause(); } catch (e) { /* ignore */ } old.remove(); }
      if (!url) return;
      const v = this.doc.createElement('video');
      v.className = 'cm-bgvid'; v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      v.src = url;
      this.bg.insertBefore(v, this.bg.firstChild);
      const p = v.play();
      if (p && p.catch) p.catch(() => {});
    }
    // A message along the bottom of the screen (Function tab, 17.5). The slide moves up to make room for it.
    setMessage(text) {
      text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MSG_MAX);
      if (text === this.msgText) return;
      this.msgText = text;
      this.msg.textContent = text;
      this.msg.classList.toggle('on', !!text);
      let h = 0;
      if (text) {   // its height, measured off-screen (works while this display is hidden too)
        const m = this.measureBox(this.W);
        const c = this.msg.cloneNode(true);
        c.style.position = 'static'; c.style.fontFamily = this.stage.style.fontFamily;
        m.appendChild(c); h = Math.min(178, c.offsetHeight || 104); m.textContent = '';
      }
      this.reserve = h;
      this.layers.style.bottom = h + 'px';
    }
    /* 1.4.0: the countdown in the top left corner (Function tab → Countdown on screen). cd: { label, left (ms), paused }.
       The time left is turned into an end time on this device's own clock when it arrives, and the display counts on
       by itself; at zero it goes away. */
    setCountdown(cd) {
      const self = this;
      if (!cd || !(+cd.left > 0)) {
        if (this.cdEl.classList.contains('on')) this.cdEl.classList.remove('on');
        if (this.cdTimer) { this.doc.defaultView.clearInterval(this.cdTimer); this.cdTimer = 0; }
        return;
      }
      const label = String(cd.label || '').slice(0, 60);
      const sm = this.cdEl.firstChild;
      if (sm.textContent !== label) sm.textContent = label;
      this.cdPaused = !!cd.paused; this.cdLeft = +cd.left; this.cdEnd = Date.now() + this.cdLeft;
      this.cdEl.classList.add('on');
      this.tickCountdown();
      if (!this.cdTimer) this.cdTimer = this.doc.defaultView.setInterval(function () { self.tickCountdown(); }, 250);
    }
    tickCountdown() {
      const left = this.cdPaused ? this.cdLeft : this.cdEnd - Date.now();
      if (left <= 0) { this.setCountdown(null); return; }
      const sec = Math.ceil(left / 1000), h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, r = sec % 60;
      const p = function (n) { return (n < 10 ? '0' : '') + n; };
      const txt = h ? h + ':' + p(m) + ':' + p(r) : m + ':' + p(r);
      if (txt !== this.cdShown) { this.cdShown = txt; this.cdEl.lastChild.textContent = txt; }
      const warn = left <= 60000;
      if (warn !== this.cdEl.classList.contains('warn')) this.cdEl.classList.toggle('warn', warn);
    }
    // 1.4.0: Share a screen. stream: the MediaStream (null: none); show: false while Clear, Logo or Black is on.
    setShare(stream, show) {
      const v = this.shareEl;
      if (v.srcObject !== stream) {
        v.srcObject = stream || null;
        if (stream) { const p = v.play(); if (p && p.catch) p.catch(function () {}); }
      }
      const on = !!stream && !!show;
      if (on !== v.classList.contains('on')) v.classList.toggle('on', on);
    }
    measureBox(width) {
      const doc = this.doc;
      let m = doc.getElementById('cm-measure');
      if (!m) {
        m = doc.createElement('div');
        m.id = 'cm-measure';
        m.setAttribute('aria-hidden', 'true');
        m.style.cssText = 'position:absolute;left:-40000px;top:0;visibility:hidden;pointer-events:none;-webkit-text-size-adjust:none;text-size-adjust:none';
        doc.body.appendChild(m);
      }
      m.style.width = width + 'px';
      m.textContent = '';
      return m;
    }
    // state: { slide, mode: 'live'|'clear'|'black'|'logo', msg }, theme
    render(state, theme) {
      this.applyTheme(theme);
      const mode = state.mode || 'live';
      this.setMessage(mode === 'black' ? '' : state.msg);
      this.setCountdown(mode === 'black' ? null : state.cd);   // 1.4.0
      const slide = mode === 'live' ? state.slide : null;
      this.black.classList.toggle('on', mode === 'black');
      this.logo.classList.toggle('on', mode === 'logo');
      this.bg.style.opacity = mode === 'black' ? '0' : '1';
      const c = slide && slide.custom;
      // A moving background rests while the screen is black, and while a picture or video slide covers it
      // (so the computer never decodes two videos at once).
      const covered = !!(c && ((c.layout === 'video' && (c.videoUrl || c.poster)) || ((c.layout === 'image' || c.layout === 'image-text') && c.image)));
      const bv = this.bg.querySelector('video');
      if (bv) { if (mode === 'black' || covered) { if (!bv.paused) bv.pause(); } else if (bv.paused) { const p = bv.play(); if (p && p.catch) p.catch(() => {}); } }
      const key = !slide ? '' : c ? JSON.stringify(['custom', c.layout, c.heading, c.text, picKey(c.image), c.video || '', c.videoUrl || '', picKey(c.poster), !!c.loop, c.sound !== false, theme.align, theme.font, theme.maxFont, this.reserve])
        : JSON.stringify([slide.notes || 0, slide.lines, slide.verses && slide.verses.map(v => v.n + v.t), slide.verses2 && slide.verses2.map(v => v.n + v.t), slide.tithes, slide.footer, slide.ref, slide.abbr, slide.abbr2,
          theme.uppercase, theme.verseNumbers, theme.align, theme.bibleAlign, theme.songValign, theme.font, theme.maxFont, theme.showFooter, this.reserve, !!theme.compress]);
      if (key === this.key) return;
      this.key = key;
      const dur = this.opts.animate ? (theme.fade || 0) : 0;
      [...this.layers.children].forEach(old => {
        const ov = old.querySelector('video');
        if (ov) { try { ov.pause(); } catch (e) { /* ignore */ } }   // a video stops at once (the picture fades)
        if (!dur) { old.remove(); return; }
        old.style.transitionDuration = dur + 'ms';
        old.classList.add('out');
        setTimeout(() => old.remove(), dur + 50);
      });
      if (!slide) return;
      const layer = this.doc.createElement('div');
      layer.className = 'cm-layer';
      if (c && c.layout === 'video') {
        // A video slide: plays from the start (its first frame shows meanwhile). Without the video on this device yet,
        // or on a TV (which can't fetch it), the picture of its first frame is shown instead.
        const src = mediaURL(c.videoUrl), poster = showPic(c.poster);
        layer.innerHTML = src
          ? `<video class="cm-vid" playsinline preload="auto"${c.loop ? ' loop' : ''}${poster ? ` poster="${poster}"` : ''} src="${src}"></video>`
          : (poster ? `<div class="cm-pic fit" style="background-image:url(&quot;${poster}&quot;)"></div>` : '');
        if (dur) { layer.style.opacity = '0'; layer.style.transitionDuration = dur + 'ms'; }
        this.layers.appendChild(layer);
        const v = layer.querySelector('video');
        if (v) this.playVideo(v, c);
        if (dur) { void layer.offsetWidth; layer.style.opacity = '1'; }
        return;
      }
      if (c) {
        // Custom slide: a picture (whole, or filling the screen behind the words) and/or a heading with text.
        const pic = c.layout !== 'text' ? showPic(c.image) : '';
        const words = c.layout === 'image' ? '' : customTextHTML(c);
        layer.innerHTML = (pic ? `<div class="cm-pic ${c.layout === 'image' ? 'fit' : 'fill'}" style="background-image:url(&quot;${pic}&quot;)"></div>` : '') +
          (words ? `<div class="cm-content"><div class="cm-text custom" style="text-align:${theme.align || 'center'}">${words}</div></div>` : '');
        if (dur) { layer.style.opacity = '0'; layer.style.transitionDuration = dur + 'ms'; }
        this.layers.appendChild(layer);
        if (words) this.fit(layer.querySelector('.cm-text'), theme.maxFont || 96);
        if (dur) { void layer.offsetWidth; layer.style.opacity = '1'; }
        return;
      }
      const isBible = !!slide.verses;
      if (isBible) {
        // Bible (17.5): the reference at the top centre, larger than the verses; the verses centred below it.
        const ref = theme.showFooter !== false && (slide.ref || slide.footer) ? refHTML(slide) : '';
        layer.innerHTML = (ref ? `<div class="cm-ref">${ref}</div>` : '') +
          `<div class="cm-content${ref ? ' under-ref' : ''}"><div class="cm-text bible${theme.compress ? ' compact' : ''}" style="text-align:${theme.bibleAlign || 'left'}">${slideHTML(slide, theme)}</div></div>` +
          (ref ? '' : '<div class="cm-footer"></div>');
      } else {
        layer.innerHTML = slide.notes ? `<div class="cm-content"><div class="cm-text notes" style="text-align:left">${slideHTML(slide, theme)}</div></div><div class="cm-footer"></div>` :
          `<div class="cm-content${theme.songValign === 'top' ? ' top' : ''}"><div class="cm-text" style="text-align:${theme.align || 'center'}">${slideHTML(slide, theme)}</div></div>` +
          `<div class="cm-footer" style="text-align:${theme.align || 'center'}">${theme.showFooter !== false ? esc(slide.footer || '') : ''}</div>`;
      }
      if (dur) { layer.style.opacity = '0'; layer.style.transitionDuration = dur + 'ms'; }
      this.layers.appendChild(layer);
      // 1.0.0: with Compress the whole passage is on one slide (app.js); here its lines sit a little closer
      this.fit(layer.querySelector('.cm-text'), isBible ? Math.round((theme.maxFont || 96) * 0.8) : (theme.maxFont || 96), layer.querySelector('.cm-ref'));
      if (dur) { void layer.offsetWidth; layer.style.opacity = '1'; }
    }
    // Video sound: never on the small monitor (opts.muted); elsewhere unless the slide or the operator turned it off.
    playVideo(v, c) {
      v.muted = !!this.opts.muted || c.sound === false || !!this.videoMuted;
      const p = v.play();
      if (p && p.catch) p.catch(() => {
        if (v.muted || !v.isConnected) return;
        v.muted = true;   // the browser wants a click in this window before it plays sound: play without for now
        v.play().catch(() => {});
        this.blocked = v;
        if (this.onSoundBlocked) this.onSoundBlocked();
      });
    }
    // A click in this display's window: the sound of a video the browser had started silently can come on now.
    unblockSound() {
      const v = this.blocked;
      this.blocked = null;
      if (v && v.isConnected && !this.videoMuted) v.muted = false;
    }
    // The video on screen now (null if the slide is not a video).
    video() {
      const ls = this.layers.children;
      for (let i = ls.length - 1; i >= 0; i--) if (!ls[i].classList.contains('out')) return ls[i].querySelector('video');
      return null;
    }
    // Largest font size (16…max) at which the slide text fits the stage. The text is measured on a copy in a plain,
    // unscaled box off-screen — not inside the scaled stage, where some browsers (Safari on iPhone) measured wrongly
    // and the text fell to the smallest size. This also works while the display itself is hidden (phone tabs).
    // ref: the Bible reference above the verses (17.5), sized REF_K times the verses — smaller only when it would
    // not fit the width on one line. The room a message takes at the bottom (this.reserve) is left free.
    fit(el, max, ref, k) {
      max = +max || 96; k = +k || 1;
      el._cmFit = [max, ref, k];   // 1.4.2: fitted again when the slide's shape changes (reshape)
      const availW = this.W - 220;   // stage width minus the text padding
      // 17.5.2: the same text in the same font and room gets the same size on every screen of this computer, so it is
      // measured once and remembered (the monitor, output, stage and stream windows each measured it before).
      const layer0 = el.closest ? el.closest('.cm-layer') : null, foot0 = !ref && layer0 ? layer0.querySelector('.cm-footer') : null;
      const fkey = [this.W, this.stage.style.fontFamily, max, this.reserve || 0, el.className, el.getAttribute('style') || '', el.innerHTML,
        ref ? ref.innerHTML : '', foot0 ? foot0.getAttribute('style') + foot0.innerHTML : '', k].join('\u0001');
      const known = FIT_SIZES.get(fkey);
      if (known) {
        this.pending = null;
        el.style.fontSize = known[0] + 'px';
        if (ref) ref.style.fontSize = known[1] + 'px';
        el._cmH = known[2] || 0;
        this.watchLines(el);
        return;
      }
      const m = this.measureBox(availW);
      m.style.fontFamily = this.stage.style.fontFamily;
      const reserve = this.reserve || 0;
      let availH, refW = 0;
      if (ref) {
        const r = ref.cloneNode(true);
        r.style.cssText = 'display:inline-block;padding:0;font-size:100px';
        m.appendChild(r); refW = r.offsetWidth || 0; m.textContent = '';
        availH = this.H - reserve - 64 - 24 - 64;   // the reference's top padding, and the verses' padding (.under-ref)
      } else {
        // height left for the text: the stage minus the text padding and the footer (title — artist)
        const layer = el.closest ? el.closest('.cm-layer') : null, foot = layer ? layer.querySelector('.cm-footer') : null;
        let footH = 104;
        if (foot) { const f = foot.cloneNode(true); f.style.width = availW + 'px'; m.appendChild(f); footH = f.offsetHeight || 104; m.textContent = ''; }
        availH = this.H - reserve - 120 - footH;
      }
      const refPx = px => Math.max(16, Math.min(Math.round(px * REF_K), refW ? Math.floor(100 * availW / refW) : 999));
      const c = el.cloneNode(true);
      m.appendChild(c);
      const fits = px => {
        c.style.fontSize = px + 'px';
        const rh = ref ? Math.ceil(refPx(px) * 1.15) : 0;
        return c.scrollHeight <= availH - rh && c.scrollWidth <= availW + 2;
      };
      c.style.fontSize = max + 'px';
      if (!c.scrollHeight || (ref && !refW)) { m.textContent = ''; this.pending = { el, max, ref, k }; el._cmH = 0; el.style.fontSize = Math.round(max * k) + 'px'; if (ref) ref.style.fontSize = Math.round(max * REF_K) + 'px'; return; }   // not laid out yet: fit later
      this.pending = null;
      let size = max;
      if (!fits(max)) {
        let lo = 16, hi = max;
        // 17.5.2: each try lays the text out again, so start where it should fit — its area grows with the square of the
        // size — and look just beside that, before halving what is left (about 4 tries instead of 7; the same answer)
        const room = availH - (ref ? Math.ceil(refPx(max) * 1.15) : 0), h0 = c.scrollHeight;
        const g = Math.floor(max * Math.sqrt(Math.max(1, room) / Math.max(1, h0)));
        if (g > lo && g < hi) {
          if (fits(g)) { lo = g; if (g + 2 < hi) { if (fits(g + 2)) lo = g + 2; else hi = g + 2; } }
          else { hi = g; if (g - 2 > lo) { if (fits(g - 2)) lo = g - 2; else hi = g - 2; } }
        }
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid; }
        size = lo;
      }
      const shown = k < 1 ? Math.max(16, Math.round(size * k)) : size;   // Compress: smaller than what fits (the reference stays)
      c.style.fontSize = shown + 'px';
      const tall = c.scrollHeight;   // 1.4.2: how tall the words are at that size (keepLines)
      m.textContent = '';
      el.style.fontSize = shown + 'px';
      if (ref) ref.style.fontSize = refPx(size) + 'px';
      FIT_SIZES.set(fkey, [shown, ref ? refPx(size) : 0, tall]);
      if (FIT_SIZES.size > 300) FIT_SIZES.delete(FIT_SIZES.keys().next().value);
      el._cmH = tall;
      this.watchLines(el);
    }
    // the words just put on the screen: checked now, again a moment later (Safari can wrap them again after the first
    // layout) and whenever the screen changes size (scale)
    watchLines(el) {
      this.lastText = el;
      this.keepLines(el);
      const self = this;
      this.doc.defaultView.setTimeout(function () { if (self.lastText === el) self.keepLines(el); }, 600);
    }
    /* 1.4.2: the words wrap on the screen as they did when measured. Safari on an iPhone or iPad could wrap them much
       shorter inside the scaled stage (two or three words a line), so the slide ran off the bottom of a phone or tablet
       used as a TV. When the words are taller on the screen than they measured, each line is set as measured — a line
       break where the measuring box wrapped, and no wrapping of its own — and if they still don't fit their room, they
       get smaller until they do. Where the screen agrees with the measure (Chrome, Edge, the desktop app) nothing
       changes. */
    keepLines(el) {
      const want = el._cmH;
      if (!want || !el.isConnected) return;
      const h = el.scrollHeight;
      if (!h) return;   // not on screen yet (a hidden tab): when it is (scale)
      if (h <= want + 2) return;
      const full = this.W - 220;   // the room it was measured in: as wide on the screen too
      if (el.clientWidth && el.clientWidth < full - 4) { el.style.flex = '0 0 ' + full + 'px'; el.style.width = full + 'px'; }
      if (!el.classList.contains('cm-lines') && el.scrollHeight > want + 2) {
        const breaks = this.lineBreaks(el);
        if (breaks) { setBreaks(el, breaks); el.classList.add('cm-lines'); }
      }
      let px = parseFloat(el.style.fontSize) || 0;
      while (px > 16 && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)) {
        px = Math.max(16, Math.floor(px * 0.92));
        el.style.fontSize = px + 'px';
      }
    }
    // where the words of el wrap in the measuring box: [text piece, position] for each line break inside a block
    // (null: a word that wraps by itself, as Chinese or Japanese with no spaces — those are left to the screen)
    lineBreaks(el) {
      const m = this.measureBox(this.W - 220), win = this.doc.defaultView;
      m.style.fontFamily = this.stage.style.fontFamily;
      const c = el.cloneNode(true);
      c.classList.remove('cm-lines');
      m.appendChild(c);
      const nodes = textNodes(c), range = this.doc.createRange(), out = [];
      const blockOf = n => { let e = n.parentNode; while (e && e !== c && win.getComputedStyle(e).display === 'inline') e = e.parentNode; return e || c; };
      let block = null, top = 0, ok = true;
      for (let i = 0; i < nodes.length && ok; i++) {
        const t = nodes[i], bl = blockOf(t), gap = 0.6 * (parseFloat(win.getComputedStyle(bl).fontSize) || 40);
        const re = /[^\s\-\u2013\u2014]+[\-\u2013\u2014]*|[\-\u2013\u2014]+/g;
        let w;
        while ((w = re.exec(t.data))) {
          range.setStart(t, w.index); range.setEnd(t, w.index + w[0].length);
          const rs = range.getClientRects();
          if (!rs.length) continue;
          if (rs[rs.length - 1].top > rs[0].top + gap) { ok = false; break; }
          if (bl !== block) { block = bl; top = rs[0].top; continue; }
          if (rs[0].top > top + gap) { out.push([i, w.index]); top = rs[0].top; }
        }
      }
      m.textContent = '';
      return ok ? out : null;
    }
  }
  const FIT_SIZES = new Map();

  /* ---------- External output window ---------- */
  let outWin = null, outDisplay = null;

  // Opens the window immediately (must run inside the click, or pop-up blockers stop it).
  // Placing it on the projector is done afterwards with moveOutput().
  function openOutputWindow(onKey) {
    if (outWin && !outWin.closed) { outWin.focus(); return outWin; }
    const w = window.open('', 'cm-output', 'popup,width=960,height=540');
    if (!w) return null;
    const d = w.document;
    d.title = 'Main Screen — WorshipLink';   // 1.4.2: was Output
    d.body.innerHTML = '';
    const st = d.createElement('style');
    st.textContent = 'html,body{margin:0;height:100%;background:#000;overflow:hidden}#out{position:fixed;inset:0}' +
      'body.idle{cursor:none}' +
      '.fs{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);cursor:pointer;z-index:5}' +
      '.fs div{font:600 22px system-ui,sans-serif;color:#fff;background:#e2b04a;color:#1b1505;padding:16px 26px;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.5);text-align:center;line-height:1.4}' +
      '.fs small{display:block;font-weight:400;font-size:14px;opacity:.8}' +
      'body.full .fs{display:none}';
    d.head.appendChild(st);
    const box = d.createElement('div'); box.id = 'out'; d.body.appendChild(box);
    const desk = window.cmDesktop && window.cmDesktop.isDesktop ? window.cmDesktop : null;
    if (desk) {
      // Desktop app: the app itself puts this window full screen on the chosen screen.
      d.body.classList.add('full');
      d.addEventListener('dblclick', () => desk.outputFullscreen());
    } else {
      const fs = d.createElement('div'); fs.className = 'fs';
      fs.innerHTML = '<div>Click here to fill this screen<small>Press Esc to leave fullscreen</small></div>';
      d.body.appendChild(fs);
      const goFull = () => d.documentElement.requestFullscreen().catch(() => {});
      fs.addEventListener('click', goFull);
      d.addEventListener('dblclick', () => { if (d.fullscreenElement) d.exitFullscreen(); else goFull(); });
    }
    d.addEventListener('fullscreenchange', () => { d.body.classList.toggle('full', !!d.fullscreenElement); outDisplay && outDisplay.scale(); });
    let idle;
    d.addEventListener('mousemove', () => { d.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => d.body.classList.add('idle'), 2000); });
    d.addEventListener('keydown', e => onKey && onKey(e));
    d.addEventListener('pointerdown', () => { if (outDisplay) outDisplay.unblockSound(); });
    outWin = w;
    outDisplay = new Display(box, { animate: true });
    w.addEventListener('resize', () => outDisplay && outDisplay.scale());
    return w;
  }

  function moveOutput(screen) {
    if (!outWin || outWin.closed || !screen) return false;
    try {
      outWin.moveTo(screen.availLeft, screen.availTop);
      outWin.resizeTo(screen.availWidth, screen.availHeight);
      return true;
    } catch (e) { return false; }
  }

  function outputDisplay() {
    if (outWin && outWin.closed) { outWin = null; outDisplay = null; }
    return outDisplay;
  }
  function closeOutputWindow() { if (outWin && !outWin.closed) outWin.close(); outWin = null; outDisplay = null; }

  /* ---------- Receiving slides as messages (the TV page, tv.html: 1.4.2 a screen showing the output) ----------
     Messages: { t:'theme', theme } · { t:'img', key, n } + n × { t:'chunk', key, i, d } · { t:'state', state }.
     Kept in ES2017 syntax so older smart TV browsers can run it. Returns the message handler. */
  function Receiver(display) {
    let theme = { bg: '#000000', fg: '#ffffff' }, state = { slide: null, mode: 'clear' };
    const imgs = { bgImage: '', logoImage: '' }, partial = {}, slideImgs = {};
    // A custom slide's picture is sent before the state that uses it; the state names it as '@s:<id>'.
    const slideRef = st => {
      const c = st && st.slide && st.slide.custom;
      return c && typeof c.image === 'string' && c.image.charAt(0) === '@' ? c.image.slice(1) : '';
    };
    const withPicture = st => {
      const ref = slideRef(st);
      if (!ref) return st;
      const custom = Object.assign({}, st.slide.custom, { image: slideImgs[ref] || '' });
      return Object.assign({}, st, { slide: Object.assign({}, st.slide, { custom: custom }) });
    };
    const render = () => display.render(withPicture(state), Object.assign({}, theme, imgs));
    function onMessage(data) {
      let m;
      try { m = typeof data === 'string' ? JSON.parse(data) : data; } catch (e) { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'theme') {
        theme = m.theme || {};
        // 1.4.2: the Slide shape of this screen's part on the computer ('auto': this screen's own shape); 16:9 when a
        // computer from before this sends none
        if (display.setShape) display.setShape(theme.shape === 'auto' || theme.shape === '16:10' || theme.shape === '4:3' ? theme.shape : '16:9');
        render();
      }
      else if (m.t === 'img') {
        if (!m.n) { if (m.key.indexOf('s:') !== 0) { imgs[m.key] = ''; render(); } } else partial[m.key] = { n: m.n, parts: [], got: 0 };
      } else if (m.t === 'chunk') {
        const p = partial[m.key];
        if (!p || p.parts[m.i] !== undefined) return;
        p.parts[m.i] = m.d; p.got++;
        if (p.got === p.n) {
          delete partial[m.key];
          if (m.key.indexOf('s:') === 0) slideImgs[m.key] = p.parts.join('');   // shown once a state uses it
          else { imgs[m.key] = p.parts.join(''); render(); }
        }
      } else if (m.t === 'state') {
        state = m.state || { slide: null, mode: 'clear' };
        const ref = slideRef(state);
        Object.keys(slideImgs).forEach(k => { if (k !== ref) delete slideImgs[k]; });   // the sender forgets them too
        render();
      }
    }
    render();
    return onMessage;
  }

  // 17.5.2: the app on the computer passes a function that gives a picture's data URL a short blob: address.
  function setPictureResolver(fn) { picResolver = typeof fn === 'function' ? fn : null; }
  // 1.4.2: what the Stage shows (the Stage window, and the screens with the Stage code): the Stage's own message
  // (Function tab → Message on the Stage) instead of the Main Screen's, no countdown on screen, and the Tithes slide with
  // the verse only — the giving details are for the congregation. Plain ES2017: the TV page loads this file.
  function forStage(state) {
    const st = Object.assign({}, state || {});
    st.msg = st.stageMsg || '';
    delete st.stageMsg;
    st.cd = null;
    if (st.slide && st.slide.tithes) { st.slide = Object.assign({}, st.slide); delete st.slide.tithes; }
    return st;
  }
  // …and what the Main Screen and its screens get: everything but the Stage's message
  function forMain(state) {
    if (!state || !('stageMsg' in state)) return state;
    const st = Object.assign({}, state);
    delete st.stageMsg;
    return st;
  }
  window.CMOutput = { Display, Receiver, openOutputWindow, moveOutput, outputDisplay, closeOutputWindow, slideHTML, esc, STAGE_CSS, logoSrc, siteURL, hasSite, setPictureResolver, forStage, forMain };
})();
