/* WorshipLink — operator console. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = CMOutput.esc;
  const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const uid = p => (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const DEFAULTS = {
    churchName: '', logoImage: '',
    desktopLink: '',   // 1.0.0: where the website's Desktop app button sends people (Settings → Church)
    bg: '#0d1b2a', fg: '#ffffff', bgImage: '', bgVideo: '', bgName: '', dim: 35,   // bgVideo: this device's copy of a moving background (never saved)
    font: "'Segoe UI', 'Helvetica Neue', Arial, sans-serif", maxFont: 96, align: 'center', bibleAlign: 'left', songValign: 'center',
    shadow: true, uppercase: false, showFooter: true, songCredits: false, verseNumbers: true, fade: 300,
    ccliLicence: '',   // 1.4.3: the church's CCLI licence number (Settings → Church info): song credits and the CCLI report
    linesPerSlide: 4, charsPerSlide: 300, libHeight: 42,
    // 17.5: the online giving details on the Tithes slide (Scripture → second list → Tithes)
    tithesName: '', tithesNumber: '', tithesCode: '', tithesRef: '',
    // 1.4.2: Settings → Bible: the Bibles not in use (their ids; unticked, they leave the translation lists and aren't
    // loaded), and each Bible's language as typed there (id → language; the translation lists are grouped by it)
    bibleOff: [], bibleLang: {},
    // Live stream lower third (see js/stream.js)
    ltSize: 'medium', ltStyle: 'band', ltMaxFont: 64, ltJoin: true, ltSongTitle: false, ltRef: true
  };
  // Translation slots shown from the start. KJV is bundled (public domain); the others are filled by importing XML.
  const SLOTS = [
    { id: 'kjv', abbr: 'KJV', name: 'King James Version' },
    { id: 'nkjv', abbr: 'NKJV', name: 'New King James Version' },
    { id: 'nlt', abbr: 'NLT', name: 'New Living Translation' },
    { id: 'niv', abbr: 'NIV', name: 'New International Version' }
  ];

  const S = {
    settings: { ...DEFAULTS },
    songs: [], songMap: new Map(),
    bibles: new Map(),          // id -> bible model
    bibleId: 'kjv',
    bibleId2: '',               // a second translation beside the first (17.5), '' = none
    tithes: false,              // the Tithes choice in the second list (17.5): giving details beside the verse; resets by itself
    nav: { book: 43, chapter: 1, from: 0, to: 0 },
    searchResults: null,
    schedule: [],
    preview: null,              // { item, slides, schedIndex }
    previewSel: 0,
    live: null,                 // { item, slides, index, schedIndex }
    mode: 'live',
    tab: 'songs',
    songQuery: '',
    editingSongId: null,
    importSlot: null,
    folder: null,               // { status: 'connected'|'reconnect', name }
    songCache: null, bibleCache: null, folderSig: '', settingsMtime: 0, folderBusy: false,
    scheduleName: '',           // the open schedule's name in Google Drive (Schedules/<name>.json); '' = not saved there yet
    schedMeta: { id: '', mtime: 0, rev: '', history: [], base: null, prevRev: '', prevBase: null },   // its Drive file and versions (see blankMeta)
    schedDirty: false, schedSaving: false, schedPolling: false, schedSeq: 0, schedTimer: 0, schedError: '',
    schedEpoch: 0,              // +1 whenever another schedule is opened here: a save or check still running for the old one stops
    schedTarget: null,          // uid of the section that new items are added to
    schedKnown: null,           // ids of the schedules this device has seen (to point out new ones)
    customs: new Map(), customCache: {},   // custom presentations (announcements): id -> { id, title, slides, file, mtime }
    videoURLs: new Map(), videoBusy: false, videoMuted: false, videoTick: 0, videoGoneTold: new Set(),   // videos kept on this device: name -> blob: address
    backgrounds: new Map(),     // name -> { id, data (data URL), mtime }
    // Function tab (17.5), this computer only: a message along the bottom of the slide, and a countdown for the stage window
    // 1.4.2: stageMsg — the Stage's own message (the Stage window and the Stage screens), apart from the Main Screen's
    fn: { msg: { text: '', on: false }, stageMsg: { text: '', on: false }, timer: { run: false, end: 0, left: 0, dur: 0 },
      cd: { mode: 'fixed', mins: 5, at: '', label: 'Service starts in', on: false, run: false, end: 0, left: 0 } },   // 1.4.0: Countdown on screen
    share: { stream: null, pending: null, on: false, label: '', to: { projector: true, stage: false, stream: false } },   // 1.4.0: Share a screen
  };
  // Slide-style settings shared through the library folder (settings.json). Others stay per computer.
  // The church's name, if one was typed in Settings. The default name of very old versions counts as none (the app then
  // says WorshipLink), so it never shows. Nothing stored is changed.
  const OLD_DEFAULT = 'Church ' + 'Presenter';
  const churchLabel = s => { const n = String((s && s.churchName) || '').trim(); return n === OLD_DEFAULT ? '' : n; };
  // 1.2.0: what a saved file is (its "app" field ends with -schedule, -template or -custom; files saved before 1.2.0
  // carry the earlier prefix and are read the same way, and get the new one when next saved)
  const isKind = (d, kind) => !!d && typeof d.app === 'string' && d.app.endsWith('-' + kind);
  const SHARED = ['churchName', 'logoImage', 'desktopLink', 'bg', 'fg', 'bgName', 'dim', 'font', 'maxFont', 'align', 'bibleAlign', 'songValign',
    'shadow', 'uppercase', 'showFooter', 'songCredits', 'verseNumbers', 'fade', 'linesPerSlide', 'charsPerSlide', 'tithesName', 'tithesNumber', 'tithesCode', 'tithesRef',
    'ltSize', 'ltStyle', 'ltMaxFont', 'ltJoin', 'ltSongTitle', 'ltRef', 'bibleOff', 'bibleLang', 'ccliLicence'];
  // The library lives in Google Drive (the only source). Every device keeps an offline copy of it.
  // Signed in and online: the library can be changed. Offline or signed out: the copy is shown, read-only.
  const inFolder = () => !!(S.folder && S.folder.status === 'connected');
  const onSite = () => false;
  const LIB = () => CMDrive;
  // 1.0.0: Offline mode (desktop app only): the library folder on this computer is the library, changed here only.
  const offlineMode = () => S.libMode === 'offline';
  // 1.5.0: or on Cloudflare (S.cloud: the church website's own library, chosen on the desktop app)
  const libWord = () => offlineMode() ? 'this computer' : S.cloud ? 'Cloudflare' : 'Google Drive';
  const libIn = () => offlineMode() ? 'on this computer' : S.cloud ? 'in Cloudflare' : 'in Google Drive';
  const libTo = () => offlineMode() ? 'on this computer' : S.cloud ? 'to Cloudflare' : 'to Google Drive';
  // 1.0.2: the same for copying a whole library in, and for why nothing can be changed just now (messages said Google Drive,
  // "offline" or "signed in to Google" to a church whose library is on Cloudflare)
  const libInto = () => offlineMode() ? 'on this computer (Offline mode)' : S.cloud ? 'into the library on Cloudflare' : 'into Google Drive';
  const noNet = () => !navigator.onLine || !!(S.folder && (S.folder.offline || S.folder.noConn));
  const roWhy = () => offlineMode() ? 'the library folder on it can’t be used' : noNet() ? 'no internet' : S.cloud ? 'the church password hasn’t been entered' : 'not signed in to Google';
  const editable = () => S.switching ? false : offlineMode() ? !!(S.folder && CMLocal.connected)
    : !!(S.folder && S.folder.status === 'connected' && !S.folder.offline && !S.folder.readonly && navigator.onLine);
  function canEdit() {
    if (editable()) return true;
    if (S.switching) toast('Switching between Online and Offline mode — one moment.', 'warn', 'ro', 5000);
    else if (offlineMode()) toast('Offline mode: the library folder on this computer can’t be used (Settings → Data). Switch back to Online in Settings → Library.', 'warn', 'ro', 9000);
    else if (S.cloud && S.folder && !S.folder.offline && (S.folder.readonly || S.folder.status !== 'connected')) { toast('Read-only: enter the church password to make changes.', 'warn', 'ro', 7000); openCloudPassword(); }
    else if (cloudMissing()) toast('This website has no library yet: its database on Cloudflare isn’t linked. Settings → Library says what to do.', 'warn', 'ro', 9000);
    else if (!S.folder) toast('The library lives in Google Drive. Sign in with Google first (the Library button at the top).', 'warn', 'ro', 7000);
    else if (S.folder.status !== 'connected' && S.folder.noConn) toast('Read-only while there is no connection to Google Drive. Changes can be made again when the connection is back.', 'warn', 'ro', 7000);
    else if (S.folder.status !== 'connected') toast('Read-only: sign in to Google (gold button at the top) to make changes.', 'warn', 'ro', 7000);
    else if (S.folder.gone) toast(`Read-only: ${S.folder.gone}. Restore it from the bin in Google Drive to make changes.`, 'warn', 'ro', 9000);
    else toast('Read-only while offline. Changes can be made again when the internet is back.', 'warn', 'ro', 7000);
    return false;
  }

  /* ================= Utilities ================= */
  function toast(msg, kind, key, ms) {
    let t = key ? document.querySelector(`.toast[data-key="${key}"]`) : null;
    if (!t) {
      t = document.createElement('div');
      if (key) t.dataset.key = key;
      const box = $('#toasts');
      box.insertBefore(t, box.querySelector(':scope > .job'));   // 1.5.0: above the progress cards
    }
    t.className = 'toast ' + (kind || '');
    t.textContent = msg;
    clearTimeout(t._h); clearTimeout(t._r);
    t._h = setTimeout(() => t.classList.add('hide'), ms || 3800);
    t._r = setTimeout(() => t.remove(), (ms || 3800) + 500);
  }

  /* ================= 1.5.0: a progress card for each long job =================
     A restore, a backup, Switch to Online or Offline, video uploads, imports, the schedule zip… show a card at the
     bottom middle, where the messages are, once they take longer than a moment: what is happening, a bar, how many
     files and MB, about how long is left, Hide, and Cancel where stopping halfway is safe (uploads, downloads, the
     zip, backups; never a restore or a switch). Hide puts the job in a button in the top bar (“2 jobs · 41%”), whose
     list shows each hidden job. A job that ends well shows a green card for 15 seconds (only a message if it was
     hidden or quick); one that stops keeps its card open (opened again if it was hidden), saying what to do.
     The card is part of this window only: never on the screens, the stream or the phones.
       const job = startJob({ title, sub, note, steps: ['…', '…'], cancel: true, hidden, delay, label });
       job.set({ done, total, unit, bytes, totalBytes, frac, detail }); job.step(i, sub); job.stepNote(i, text);
       job.check()   (throws a CancelledError once Cancel was clicked)
       job.done(text, { title }); job.fail(text, { title, retry, retryLabel }); job.end()   (quietly) */
  const JOBS = [];
  let jobSeq = 0;
  const JOB_DELAY = 800;   // a job done sooner only shows its message
  const cancelledError = () => Object.assign(new Error('Cancelled'), { name: 'CancelledError' });
  const isCancel = e => !!e && e.name === 'CancelledError';
  // the reason a job stopped, in words
  const jobWhy = e => {
    if (!e) return 'it stopped';
    if (e.name === 'OfflineError' || /failed to fetch|networkerror|network error|load failed|ERR_INTERNET|ERR_NETWORK/i.test(e.message || '')) return 'the internet went away';
    if (e.name === 'AuthError') return S.cloud ? 'the church password has to be entered again' : 'the Google sign-in has to be done again';
    return String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '').replace(/\.$/, '')
      .replace(/^(?!Google|WorshipLink|Drive|OBS|CCLI)([A-Z])(?=[a-z])/, c => c.toLowerCase());
  };
  const jobNum = n => Number(n || 0).toLocaleString();
  function jobBytes(a, b) {   // "180 of 520 MB", "0.4 of 1.8 GB"
    const GB = 1073741824, MB = 1048576, one = v => v >= 0.05 ? v.toFixed(1) : '0';
    if (b >= GB) return `${one(a / GB)} of ${(b / GB).toFixed(1)} GB`;
    if (b >= 10 * MB) return `${Math.round(a / MB)} of ${Math.round(b / MB)} MB`;
    if (b >= MB) return `${one(a / MB)} of ${(b / MB).toFixed(1)} MB`;
    return `${Math.round(a / 1024)} of ${Math.max(1, Math.round(b / 1024))} KB`;
  }
  // how far the job (or its step) is: 0…1, or null while it isn't known yet (the bar then moves to and fro)
  // Files and MB both shown: the middle of the two (a copy in Google Drive takes about as long for a small song as for a
  // big picture, a download goes by the MB), so neither a thousand small songs nor one big video holds the bar still.
  function jobFrac(p) {
    const cut = v => Math.max(0, Math.min(1, v));
    if (typeof p.frac === 'number') return cut(p.frac);
    const byN = p.total > 0 ? cut((p.done || 0) / p.total) : null, byB = p.totalBytes > 0 ? cut((p.bytes || 0) / p.totalBytes) : null;
    if (byB !== null && byN !== null && p.unit !== false) return (byN + byB) / 2;
    return byB !== null ? byB : byN;
  }
  function jobOverall(job) {   // the whole job: its steps count equally
    const f = jobFrac(job.p);
    if (!job.steps.length) return f;
    return Math.min(1, (job.cur + (f || 0)) / job.steps.length);
  }
  function jobLeft(job) {   // "about 2 minutes left", from how fast it has gone in the last minute or so
    const f = jobFrac(job.p), now = Date.now();
    if (f === null || f >= 1 || f < 0.02) return '';
    const h = job.hist;
    while (h.length > 2 && now - h[0].t > 60000) h.shift();
    const a = h[0];
    if (!a || now - job.t0 < 3000 || now - a.t < 2500 || f <= a.f) return '';
    const s = (1 - f) * (now - a.t) / (f - a.f) / 1000;
    if (s < 50) return 'less than a minute left';
    if (s < 90) return 'about a minute left';
    const m = Math.round(s / 60);
    if (m < 60) return `about ${m} minutes left`;
    if (m < 90) return 'about an hour left';
    return `about ${Math.round(m / 60)} hours left`;
  }
  function jobLine(p) {   // "Video 1 of 2, Welcome · 41 of 120 files · 180 of 520 MB"
    const parts = [];
    if (p.detail) parts.push(p.detail);
    if (p.total > 0 && p.unit !== false) parts.push(`${jobNum(p.done)} of ${jobNum(p.total)} ${p.unit || (p.total === 1 ? 'file' : 'files')}`);
    if (p.totalBytes > 0) parts.push(jobBytes(p.bytes || 0, p.totalBytes));
    return parts.join(' · ');
  }
  const JOB_SPIN = '<svg class="job-spin" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 2a8 8 0 0 1 8 8"/></svg>';
  const JOB_OK = '<svg class="job-mark ok" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5"/><path d="M6 10.3l2.6 2.6 5.3-5.6"/></svg>';
  const JOB_BAD = '<svg class="job-mark bad" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5"/><path d="M10 5.5v5.5M10 14v.3"/></svg>';
  function jobBar(f, label, kind) {
    if (f === null) return `<div class="job-bar busy" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100"><i></i></div>`;
    const v = Math.floor(f * 100);
    return `<div class="job-bar${kind ? ' ' + kind : ''}" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v}"><i style="width:${(f * 100).toFixed(1)}%"></i></div>`;
  }
  function startJob(o) {
    const job = {
      id: 'j' + (++jobSeq), title: o.title, sub: o.sub || '', note: o.note || '', label: o.label || o.title,
      steps: (o.steps || []).filter(Boolean).map(s => typeof s === 'string' ? { title: s, sub: '' } : { sub: '', ...s }),
      cur: 0, p: {}, t0: Date.now(), hist: [], hidden: !!o.hidden, shown: false, state: 'run', canCancel: !!o.cancel, cancelled: false, onCancel: typeof o.cancel === 'function' ? o.cancel : null,
      el: null, timer: 0, drawT: 0,
      set(p) { Object.assign(job.p, p); const f = jobFrac(job.p); if (f !== null) job.hist.push({ t: Date.now(), f }); job.draw(); return job; },
      step(i, sub) {
        if (i === job.cur && sub === undefined) return job;
        job.cur = Math.max(0, Math.min(i, job.steps.length - 1)); job.p = {}; job.t0 = Date.now(); job.hist = [];
        if (sub !== undefined && job.steps[job.cur]) job.steps[job.cur].sub = sub;
        job.draw(true); return job;
      },
      stepNote(i, text) { if (job.steps[i]) { job.steps[i].sub = text; job.draw(true); } return job; },
      check() { if (job.cancelled) throw cancelledError(); },
      draw(now) { if (job.state !== 'run') return; if (now) { clearTimeout(job.drawT); job.drawT = 0; renderJob(job); } else if (!job.drawT) job.drawT = setTimeout(() => { job.drawT = 0; renderJob(job); }, 180); },
      done(text, opt) { finishJob(job, 'ok', text, opt || {}); },
      fail(text, opt) { finishJob(job, 'bad', text, opt || {}); },
      end() { finishJob(job, 'end', '', {}); }
    };
    JOBS.push(job);
    job.timer = setTimeout(() => { job.timer = 0; if (job.state === 'run') { job.shown = true; if (!job.hidden) jobCard(job); renderJobsButton(); } }, o.delay === undefined ? JOB_DELAY : o.delay);
    return job;
  }
  // The card: made once, its moving parts drawn again as the job goes (at most about five times a second)
  function jobCard(job) {
    if (job.el) return job.el;
    const el = document.createElement('div');
    el.className = 'toast job'; el.dataset.job = job.id;
    el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    el.innerHTML = `<div class="job-head"><span class="job-icon">${JOB_SPIN}</span><b class="job-title"></b><span class="job-of"></span><span class="job-pct"></span>
      <button type="button" class="btn sm job-hide" title="Hide the card: the job goes on, in a button at the top">Hide</button>${job.canCancel ? '<button type="button" class="btn sm job-cancel">Cancel</button>' : ''}</div>
      <p class="job-sub"></p><div class="job-body" aria-live="off"></div><p class="job-note"></p>`;   // (the bar's numbers change often: not read out each time)
    el.querySelector('.job-hide').onclick = () => hideJob(job, true);
    const c = el.querySelector('.job-cancel');
    if (c) c.onclick = () => cancelJob(job);
    job.el = el;
    $('#toasts').appendChild(el);   // below the messages: the card stays put while they come and go above it
    renderJob(job);
    return el;
  }
  function renderJob(job) {
    renderJobsButton();
    const el = job.el;
    if (!el || job.state !== 'run') return;
    const f = jobFrac(job.p), steps = job.steps;
    el.querySelector('.job-title').textContent = job.title;
    el.querySelector('.job-of').textContent = steps.length ? `Step ${job.cur + 1} of ${steps.length}` : '';
    el.querySelector('.job-pct').textContent = !steps.length && f !== null ? Math.floor(f * 100) + '%' : '';
    const sub = el.querySelector('.job-sub'); sub.textContent = job.sub; sub.hidden = !job.sub;
    const note = el.querySelector('.job-note'); note.textContent = job.cancelled ? 'Stopping…' : job.note; note.hidden = !note.textContent;
    const line = jobLine(job.p), left = jobLeft(job);
    const meter = label => `${jobBar(f, label)}${line || left ? `<div class="job-line"><span>${esc(line)}</span><span class="job-left">${esc(left)}</span></div>` : ''}`;
    el.querySelector('.job-body').innerHTML = !steps.length ? meter(job.label) : `<ol class="job-steps">${steps.map((s, i) => i < job.cur
      ? `<li class="done"><span class="job-dot" aria-label="Done">✓</span><div><b>${esc(s.title)}</b>${s.sub ? `<p>${esc(s.sub)}</p>` : ''}</div></li>`
      : i === job.cur
        ? `<li class="now" aria-current="step"><span class="job-dot">${i + 1}</span><div><div class="job-st"><b>${esc(s.title)}</b><span class="job-pct">${f !== null ? Math.floor(f * 100) + '%' : ''}</span></div>${s.sub && f === null && !line ? `<p>${esc(s.sub)}</p>` : ''}${meter(s.title)}</div></li>`
        : `<li class="next"><span class="job-dot">${i + 1}</span><div><b>${esc(s.title)}</b>${s.sub ? `<p>${esc(s.sub)}</p>` : ''}</div></li>`).join('')}</ol>`;
  }
  function hideJob(job, hide) {
    job.hidden = hide;
    if (hide && job.el) { const el = job.el; job.el = null; el.classList.add('hide'); setTimeout(() => el.remove(), 300); }
    if (!hide && job.state === 'run') jobCard(job);
    renderJobsButton();
  }
  function cancelJob(job) {
    if (job.state !== 'run' || job.cancelled) return;
    job.cancelled = true;
    if (job.el) job.el.querySelectorAll('.job-cancel, .job-hide').forEach(b => { if (b.classList.contains('job-cancel')) { b.disabled = true; b.textContent = 'Cancelling…'; } });
    if (job.onCancel) try { job.onCancel(); } catch (e) { /* ignore */ }
    job.draw(true); renderJobsButton();
  }
  // The end. ok: the green card for 15 seconds (a message if hidden or quick); bad: the card stays (opened again if
  // hidden) with Close and, where there is one, the way to try again; end: away without a word (the caller says it).
  function finishJob(job, how, text, o) {
    if (job.state !== 'run') return;
    job.state = how;
    clearTimeout(job.timer); clearTimeout(job.drawT);
    const at = JOBS.indexOf(job); if (at >= 0) JOBS.splice(at, 1);
    const title = o.title || job.title;
    const plain = o.plain || `${title}${text ? (/[.:!?…]$/.test(title) ? ' ' : '. ') + text : ''}`;
    const was = job.el, f = how === 'ok' ? 1 : jobOverall(job);
    if (how === 'end' || (how === 'ok' && (!job.shown || job.hidden || !was))) {
      if (was) { job.el = null; was.classList.add('hide'); setTimeout(() => was.remove(), 300); }
      if (how === 'ok' && text !== false) toast(plain, '', 'job-' + job.id, o.ms || 9000);
      renderJobsButton(); return;
    }
    if (how === 'bad' && !job.shown && !was) { toast(plain, 'warn', 'job-' + job.id, o.ms || 15000); renderJobsButton(); return; }
    const el = was || jobCard(Object.assign(job, { state: 'run' }));
    job.state = how; job.hidden = false;
    el.className = 'toast job ' + (how === 'ok' ? 'job-ok' : 'job-bad');
    el.setAttribute('role', how === 'ok' ? 'status' : 'alert');
    el.innerHTML = `<div class="job-head"><span class="job-icon">${how === 'ok' ? JOB_OK : JOB_BAD}</span><b class="job-title">${esc(title)}</b>${f !== null ? `<span class="job-pct">${Math.floor(f * 100)}%</span>` : ''}</div>
      ${f !== null ? jobBar(f, job.label, how) : ''}${text ? `<p class="job-text">${esc(text.charAt(0).toUpperCase() + text.slice(1))}</p>` : ''}
      <div class="job-foot"><span class="job-left">${how === 'ok' ? 'Closes by itself after 15 seconds' : 'Stays until you close it'}</span><button type="button" class="btn sm job-close">Close</button>${how === 'bad' && o.retry ? `<button type="button" class="btn sm primary job-retry">${esc(o.retryLabel || 'Try again')}</button>` : ''}</div>`;
    const close = () => { clearTimeout(el._t); el.classList.add('hide'); setTimeout(() => el.remove(), 300); if (job.el === el) job.el = null; };
    el.querySelector('.job-close').onclick = close;
    const r = el.querySelector('.job-retry');
    if (r) r.onclick = () => { close(); o.retry(); };
    if (how === 'ok') el._t = setTimeout(close, 15000);
    renderJobsButton();
  }
  // The top bar's button for hidden jobs (“2 jobs · 41%”), and its list
  function renderJobsButton() {
    const btn = $('#btnJobs');
    if (!btn) return;
    const list = JOBS.filter(j => j.hidden && j.shown && j.state === 'run');
    btn.hidden = !list.length;
    if (!list.length) { closeJobsMenu(); renderJobsButton.n = 0; return; }
    // 1.0.0: while its list is closed, the button is redrawn once a second at most (every redraw of the top bar makes the
    // browser look again at which of a long library's rows are on screen)
    const now = Date.now(), menuShut = $('#jobsMenu').hidden;
    if (menuShut && renderJobsButton.n === list.length && now - (renderJobsButton.t || 0) < 1000) {
      if (!renderJobsButton.later) renderJobsButton.later = setTimeout(() => { renderJobsButton.later = 0; renderJobsButton(); }, 1000 - (now - renderJobsButton.t));
      return;
    }
    renderJobsButton.t = now; renderJobsButton.n = list.length;
    const fs = list.map(jobOverall), known = fs.filter(f => f !== null);
    const pct = known.length ? Math.floor(known.reduce((a, b) => a + b, 0) / known.length * 100) : null;
    // written only when it changes, and the bar grows by a transform, not its width: with a job in this button (the
    // weekly backup) the page was laid out and painted again 40 times a second, which slowed every click meanwhile
    const put = (el, t) => { if (el.textContent !== t) el.textContent = t; };
    put($('#btnJobsText'), `${list.length} ${list.length === 1 ? 'job' : 'jobs'}${pct !== null ? ' · ' : ''}`);
    put($('#btnJobsPct'), pct !== null ? pct + '%' : '');
    const bar = $('#btnJobsBar'), sx = `scaleX(${(pct || 0) / 100})`; if (bar.style.transform !== sx) bar.style.transform = sx;
    const tip = list.map(j => j.title).join(' · ') + ' — click for the list'; if (btn.title !== tip) btn.title = tip;
    const spin = btn.querySelector('.job-spin');   // (a step at each redraw: see css/app.css)
    if (spin) { renderJobsButton.k = ((renderJobsButton.k || 0) + 1) % 8; spin.style.transform = `rotate(${renderJobsButton.k * 45}deg)`; }
    const menu = $('#jobsMenu');
    if (menu.hidden) return;
    $('#jobsList').innerHTML = list.map(j => {
      const f = jobOverall(j), p = j.p;
      const line = [j.steps.length ? `Step ${j.cur + 1} of ${j.steps.length}: ${j.steps[j.cur].title}` : '', jobLine(p), jobLeft(j)].filter(Boolean).join(' · ');
      return `<div class="jm-job" data-job="${j.id}"><div class="jm-head"><b>${esc(j.title)}</b><span class="job-pct">${f !== null ? Math.floor(f * 100) + '%' : ''}</span></div>
        ${jobBar(f, j.label)}<div class="jm-foot"><span>${esc(j.cancelled ? 'Stopping…' : line)}</span><button type="button" class="btn sm" data-job-show="${j.id}">Show card</button>${j.canCancel ? `<button type="button" class="btn sm" data-job-cancel="${j.id}"${j.cancelled ? ' disabled' : ''}>Cancel</button>` : ''}</div></div>`;
    }).join('');
    $('#jobsFoot').textContent = `The button goes away when ${list.length === 1 ? 'it’s' : 'they’re all'} done. A job that ends with a problem opens its card again.`;
  }
  function openJobsMenu() { $('#jobsMenu').hidden = false; $('#btnJobs').setAttribute('aria-expanded', 'true'); renderJobsButton(); }
  function closeJobsMenu() { const m = $('#jobsMenu'); if (m && !m.hidden) { m.hidden = true; $('#btnJobs').setAttribute('aria-expanded', 'false'); } }
  function initJobs() {
    $('#btnJobs').onclick = () => $('#jobsMenu').hidden ? openJobsMenu() : closeJobsMenu();
    $('#jobsList').addEventListener('click', e => {
      const s = e.target.closest('[data-job-show]'), c = e.target.closest('[data-job-cancel]');
      const id = s ? s.dataset.jobShow : c ? c.dataset.jobCancel : '', job = JOBS.find(j => j.id === id);
      if (!job) return;
      if (s) { hideJob(job, false); if (!JOBS.some(j => j.hidden && j.shown && j.state === 'run')) closeJobsMenu(); }
      else cancelJob(job);
    });
    document.addEventListener('pointerdown', e => { if (!$('#jobsMenu').hidden && !e.target.closest('#jobsMenu, #btnJobs')) closeJobsMenu(); });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || $('#jobsMenu').hidden) return;
      closeJobsMenu(); e.stopPropagation(); e.preventDefault();
      try { $('#btnJobs').focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    }, true);
    setInterval(() => { for (const j of JOBS) if (j.state === 'run' && (j.el || j.hidden)) j.draw(); }, 2000);   // the time left goes on
    // The messages and cards stay on top of an open window (Settings, an import…), where they can be read and clicked
    const stack = [];
    new MutationObserver(recs => {
      for (const r of recs) {
        const d = r.target; if (d.tagName !== 'DIALOG') continue;
        const i = stack.indexOf(d); if (i >= 0) stack.splice(i, 1);
        let modal = d.open;
        try { modal = d.open && d.matches(':modal'); } catch (e) { /* an older browser: every open window counts */ }
        if (modal) stack.push(d);
      }
      for (let i = stack.length - 1; i >= 0; i--) if (!stack[i].isConnected || !stack[i].open) stack.splice(i, 1);
      const box = $('#toasts'), host = stack[stack.length - 1] || document.body;
      if (box && box.parentNode !== host) host.appendChild(box);
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  }
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const readFile = f => f.arrayBuffer().then(b => new Uint8Array(b));
  const readDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  /* 17.5.2: pictures by a short address. A picture is kept as a data URL (its whole file as text, often 0.5–2 MB);
     putting that into the page — preview cards, the presentation list, the backgrounds, every screen's slide — made
     the browser read megabytes on every redraw. picSrc gives each one a blob: address once (the latest PIC_MAX kept). */
  const PIC_URLS = new Map(), PIC_MAX = 64;
  function picSrc(v) {
    if (typeof v !== 'string' || !v.startsWith('data:image/')) return v || '';
    let u = PIC_URLS.get(v);
    if (u) { PIC_URLS.delete(v); PIC_URLS.set(v, u); return u; }   // used again: last to go
    try {
      const comma = v.indexOf(','), mime = v.slice(5, v.indexOf(';'));
      if (comma < 0 || v.slice(comma - 7, comma) !== ';base64') return v;
      const bin = atob(v.slice(comma + 1)), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      u = URL.createObjectURL(new Blob([bytes], { type: mime }));
    } catch (e) { return v; }
    PIC_URLS.set(v, u);
    if (PIC_URLS.size > PIC_MAX) {   // the oldest goes; its address stays valid a little longer for anything still drawing it
      const [k0, u0] = PIC_URLS.entries().next().value;
      PIC_URLS.delete(k0);
      setTimeout(() => URL.revokeObjectURL(u0), 120000);
    }
    return u;
  }
  CMOutput.setPictureResolver(picSrc);   // the monitor, output, stage and stream windows use the short addresses too
  const inField = el => el && (el.matches('input, textarea, select, [contenteditable]') || el.closest('dialog[open]'));

  function sectionClass(label) {
    const l = String(label || '').toLowerCase();
    if (l === 'notes') return 'sec-notes';
    if (l.includes('pre')) return 'sec-pre';
    if (l.includes('chorus') || l.includes('refrain')) return 'sec-chorus';
    if (l.includes('bridge')) return 'sec-bridge';
    if (l.includes('verse')) return 'sec-verse';
    if (l.includes('intro') || l.includes('outro') || l.includes('ending') || l.includes('tag')) return 'sec-end';
    return 'sec-other';
  }

  /* ================= Items & slides ================= */
  const currentBible = () => S.bibles.get(S.bibleId) || S.bibles.get('kjv') || [...S.bibles.values()][0] || null;
  /* Two translations on one slide (17.5) need both to number every verse on its own, so that verse 16 of one is beside
     verse 16 of the other. The Message (MSG) runs verses together, so it is left out, and so is any translation whose
     chapters skip many verse numbers. (A few verses left out of modern translations, such as Matthew 17:21, are fine:
     that side shows a dash.) */
  const pairCache = new WeakMap();
  function pairable(b) {
    if (!b) return false;
    if (pairCache.has(b)) return pairCache.get(b);
    let ok = !/^MSG\b/i.test(b.abbr || '') && !/\bmessage\b/i.test(b.name || '');
    if (ok) {
      let total = 0, missing = 0;
      for (const bk of b.books) for (const c of bk.chapters) {
        if (!c.verses.length) continue;
        const nums = new Set(c.verses.map(v => v.n));
        total += nums.size; missing += Math.max(0, Math.max(...nums) - nums.size);
      }
      ok = total > 0 && missing / total < 0.02;
    }
    pairCache.set(b, ok);
    return ok;
  }

  /* 1.4.0: memory. Every translation used to stay in memory (about 5 MB each once unpacked: 10 Bibles were 40+ MB of
     the app's memory). Now only those in use stay: the one shown, the second translation, and any in the schedule, on
     screen, in the Preview or in the Scripture history. The others are parked: their text is dropped, and read back from
     this device's saved copy (IndexedDB) the moment they are chosen, which takes a moment the first time. What is
     known about a parked Bible without its text (its verse count, whether it can go side by side) is kept. */
  const NO_BOOKS = Object.freeze([]);
  function parkBible(b) {
    if (!b || b.builtin || b._parked || !b.file || !Array.isArray(b.books) || !b.books.length) return;
    pairable(b);   // worked out while the text is here (kept in pairCache: the same object)
    b._verses = b.books.reduce((s, bk) => s + bk.chapters.reduce((x, c) => x + c.verses.length, 0), 0);
    delete b.books;
    b._parked = true;
    Object.defineProperty(b, 'books', { configurable: true, enumerable: true, get() { wakeBible(b); return NO_BOOKS; } });
  }
  function wakeBible(b) {
    if (!b || !b._parked) return Promise.resolve(b);
    if (b._waking) return b._waking;
    b._waking = (async () => {
      let e = null;
      try { e = await CMStore.get('biblecache', b.file); } catch (err) { e = null; }
      const books = e && e.bible && Array.isArray(e.bible.books) ? e.bible.books : null;
      if (!books) {   // no saved copy (cleared?): read the library again, which brings every translation back in full
        b._waking = null;
        try { if (!offlineMode() || CMLocal.connected) { S.folderSig = ''; await readLibrary(true); } } catch (err) { /* reported there */ }
        return b;
      }
      delete b.books;
      Object.defineProperty(b, 'books', { configurable: true, enumerable: true, writable: true, value: books });
      b._parked = false; b._waking = null;
      afterBibleWoke(b);
      return b;
    })();
    return b._waking;
  }
  function afterBibleWoke(b) {
    const uses = it => it && it.type === 'bible' && (it.bibleId === b.id || it.bibleId2 === b.id);
    if (S.schedule.some(uses)) renderSchedule();
    if (S.preview && uses(S.preview.item)) { S.preview.slides = buildSlides(S.preview.item); renderPreview(); }
    if (S.tab === 'bible') { if (b === currentBible()) renderScripture(); renderBibleHistory(); }
    parkSoon();
  }
  function inUseBibleIds() {
    const ids = new Set([S.bibleId, S.bibleId2, 'kjv']);
    const add = it => { if (it && it.type === 'bible') { ids.add(it.bibleId); if (it.bibleId2) ids.add(it.bibleId2); } };
    S.schedule.forEach(add);
    if (S.live) add(S.live.item);
    if (S.preview) add(S.preview.item);
    bibleHistory().forEach(h => { ids.add(h.bibleId); if (h.bibleId2) ids.add(h.bibleId2); });
    return ids;
  }
  async function parkUnused() {
    if (!(await CMStore.persistent())) return;   // no saved copy to read a parked Bible back from (private mode)
    const keep = inUseBibleIds();
    for (const b of S.bibles.values()) if (!keep.has(b.id)) parkBible(b);
  }
  let parkTimer = 0;
  const parkSoon = () => { clearTimeout(parkTimer); parkTimer = setTimeout(parkUnused, 20000); };
  window.CM_PARKED = () => [...S.bibles.values()].filter(b => b._parked).map(b => b.id).sort();   // for the tests: which translations are parked
  // The Tithes slide's details (Settings → Tithes), shared by every computer.
  const tithesDetails = () => ({ name: String(S.settings.tithesName || '').trim(), number: String(S.settings.tithesNumber || '').trim(),
    code: String(S.settings.tithesCode || '').trim(), reference: String(S.settings.tithesRef || '').trim() });
  const hasTithes = () => Object.values(tithesDetails()).some(Boolean);
  // The second translation of a Bible item, if it can be shown beside the first.
  const secondBible = item => {
    const b2 = item && item.bibleId2 && item.bibleId2 !== item.bibleId ? S.bibles.get(item.bibleId2) : null;
    return b2 && pairable(b2) && pairable(S.bibles.get(item.bibleId)) ? b2 : null;
  };

  function songCredits(s) {
    const lic = String(S.settings.ccliLicence || '').trim(), c = String(s.copyright || '').trim();
    return [s.title, s.artist, c ? (/^(©|\(c\)|copyright\b)/i.test(c) || !/^\d{4}\b/.test(c) ? c : '© ' + c) : '', s.ccli ? 'CCLI Song # ' + s.ccli : '', lic ? 'CCLI Licence # ' + lic : '']
      .filter(Boolean).join('  ·  ');
  }
  function resolveSong(item) {
    let s = S.songMap.get(item.songId);
    if (!s && item.title) {
      const k = CMSongs.key({ title: item.title, artist: item.artist || '' });
      s = S.songs.find(x => CMSongs.key(x) === k);
    }
    return s || null;
  }
  function resolveCustom(item) {
    return S.customs.get(item.customId) || [...S.customs.values()].find(c => c.title === item.title) || null;
  }
  const customItem = c => ({ type: 'custom', customId: c.id, title: c.title });
  const isSection = it => !!it && it.type === 'section';
  // The next schedule item that can be shown, from index i in direction d (sections are only headings).
  function nextPlayable(i, d) {
    for (let j = i + d; j >= 0 && j < S.schedule.length; j += d) if (!isSection(S.schedule[j])) return j;
    return -1;
  }
  function songItem(id) {
    const s = S.songMap.get(id);
    return { type: 'song', songId: id, title: s ? s.title : '', artist: s ? s.artist || '' : '' };
  }

  function itemInfo(item) {
    if (!item) return { title: '', sub: '' };
    if (item.type === 'song') {
      const s = resolveSong(item);
      return s ? { title: s.title, sub: s.artist || '' } : { title: 'Missing song', sub: 'deleted from library', missing: true };
    }
    if (item.type === 'bible') {
      const bible = S.bibles.get(item.bibleId);
      const book = bible && bible.books.find(b => b.n === item.book);
      const name = book ? book.name : CMBible.standardName(item.book);
      const b2 = bible && secondBible(item);
      return { title: CMBible.refLabel(name, item.chapter, item.from, item.to), sub: bible ? bible.abbr + (b2 ? ' · ' + b2.abbr : '') + (item.tithes ? ' · Tithes' : '') : String(item.bibleId || '?').toUpperCase() + ' (not loaded)', missing: !bible };
    }
    if (item.type === 'custom') {
      const c = resolveCustom(item);
      return c ? { title: c.title, sub: `${c.slides.length} slide${c.slides.length === 1 ? '' : 's'}` } : { title: item.title || 'Presentation', sub: 'presentation deleted', missing: true };
    }
    if (item.type === 'section') return { title: item.title || 'Section', sub: '' };
    if (item.type === 'notes') return CMNotes.info(item);   // 17.6
    return { title: '?', sub: '' };
  }

  function buildSlides(item) {
    const st = S.settings;
    if (!item) return [];
    if (item.type === 'notes') return CMNotes.slides(item);   // 17.6: the notes typed under the Preview (never in a schedule)
    if (item.type === 'song') {
      const s = resolveSong(item);
      if (!s) return [];
      const slides = CMSongs.toSlides(s, st.linesPerSlide);
      slides.forEach(sl => { sl.title = s.title; });   // for the stream's lower third (song title option)
      // The song's credits on its first slide, if Settings asks for them (off by default). 1.4.3: as CCLI asks for them:
      // the title, the writers, the copyright, the CCLI song number and the church's licence number
      if (slides[0] && S.settings.songCredits) slides[0].footer = songCredits(s);
      return slides;
    }
    if (item.type === 'bible') {
      const bible = S.bibles.get(item.bibleId);
      if (!bible) return [];
      if (bible._parked) { wakeBible(bible); return []; }   // 1.4.0: back in a moment (afterBibleWoke redraws)
      const sb = secondBible(item); if (sb && sb._parked) { wakeBible(sb); return []; }
      const book = bible.books.find(b => b.n === item.book);
      const ch = book && book.chapters.find(c => c.n === item.chapter);
      if (!ch) return [];
      const verses = ch.verses.filter(v => !item.from || (v.n >= item.from && v.n <= (item.to || item.from)));
      /* 1.0.0: Compress (Scripture tab, per computer): the whole passage on ONE slide (Gen 1:1-5: one slide, not three),
         the text shrinking to fit. A passage too long to read on one screen still goes on as few slides as it takes,
         evenly: about 4 × "characters per slide" on a slide (2 × for Tithes and side by side, which have half the width). */
      const compress = bibleCompress.on;
      const groups = (cap, size) => {
        const total = verses.reduce((n, v) => n + size(v), 0), n = Math.max(1, Math.ceil(total / cap)), each = total / n;
        const out = []; let cur = [], len = 0;
        for (const v of verses) {
          if (cur.length && out.length < n - 1 && len + size(v) / 2 > each) { out.push(cur); cur = []; len = 0; }
          cur.push(v); len += size(v);
        }
        if (cur.length) out.push(cur);
        return out;
      };
      const range = g => CMBible.refLabel(book.name, ch.n, g[0].n, g[g.length - 1].n);
      const label = g => (g.length > 1 ? `v${g[0].n}-${g[g.length - 1].n}` : `v${g[0].n}`);
      // The tithes slide (17.5): one verse per slide, with the online giving details (Settings) on the left.
      if (item.tithes) {
        const tithes = tithesDetails();
        if (compress) return groups(st.charsPerSlide * 2, v => v.t.length).map(g => {
          const ref = range(g);
          return { label: label(g), verses: g, tithes, ref, abbr: bible.abbr, footer: `${ref} (${bible.abbr})` };
        });
        return verses.map(v => {
          const ref = CMBible.refLabel(book.name, ch.n, v.n, v.n);
          return { label: `v${v.n}`, verses: [v], tithes, ref, abbr: bible.abbr, footer: `${ref} (${bible.abbr})` };
        });
      }
      // Two translations side by side (17.5): one verse per slide, the same verse of the second translation beside it.
      const b2 = secondBible(item);
      if (b2) {
        const bk2 = b2.books.find(b => b.n === item.book), ch2 = bk2 && bk2.chapters.find(c => c.n === item.chapter);
        const other = v => { const v2 = ch2 && ch2.verses.find(x => x.n === v.n); return v2 && v2.t ? v2 : { n: v.n, t: '' }; };
        if (compress) return groups(st.charsPerSlide * 2, v => Math.max(v.t.length, other(v).t.length)).map(g => {
          const ref = range(g);
          return { label: label(g), verses: g, verses2: g.map(other), ref, abbr: bible.abbr, abbr2: b2.abbr, footer: `${ref} (${bible.abbr} · ${b2.abbr})` };
        });
        return verses.map(v => {
          const v2 = ch2 && ch2.verses.find(x => x.n === v.n);
          const ref = CMBible.refLabel(book.name, ch.n, v.n, v.n);
          return { label: `v${v.n}`, verses: [v], verses2: [v2 && v2.t ? v2 : { n: v.n, t: '' }], ref, abbr: bible.abbr, abbr2: b2.abbr, footer: `${ref} (${bible.abbr} · ${b2.abbr})` };
        });
      }
      const slides = [];
      let cur = [], len = 0;
      const push = () => {
        if (!cur.length) return;
        const a = cur[0].n, b = cur[cur.length - 1].n;
        const ref = CMBible.refLabel(book.name, ch.n, a, b);
        // ref + abbr: the reference above the verses (17.5); footer: the same as one line, for older TVs and the stream
        slides.push({ label: a === b ? `v${a}` : `v${a}-${b}`, verses: cur, ref, abbr: bible.abbr, footer: `${ref} (${bible.abbr})` });
        cur = []; len = 0;
      };
      if (compress) {
        for (const g of groups(st.charsPerSlide * 4, v => v.t.length)) { cur = g; push(); }
        return slides;
      }
      for (const v of verses) {
        if (cur.length && len + v.t.length > st.charsPerSlide) push();
        cur.push(v); len += v.t.length;
      }
      push();
      return slides;
    }
    if (item.type === 'custom') {
      const c = resolveCustom(item);
      if (!c) return [];
      return c.slides.map((sl, i) => ({
        label: `Slide ${i + 1}`, title: c.title, footer: '',
        custom: { layout: sl.layout || 'text', heading: sl.heading || '', text: sl.text || '', image: sl.image || '',
          video: sl.video || '', poster: sl.poster || '', videoUrl: sl.video ? S.videoURLs.get(sl.video) || '' : '', loop: !!sl.loop, sound: sl.sound !== false,
          stream: sl.stream || '', ltText: sl.ltText || '' }
      }));
    }
    return [];
  }

  /* ================= Rendering: schedule ================= */
  const ITEM_ICON = { song: 'music', bible: 'book', custom: 'slides' };
  // In Google Drive mode the schedule can only be changed online and signed in, like the rest of the library.
  const schedReadOnly = () => !!S.folder && !editable();
  const schedCanEdit = () => !S.folder || canEdit();
  function renderSchedule() {
    CMRemoteHost.notify(); CMCameras.notify();
    const ol = $('#schedList');
    if (!S.schedule.length) {
      renderSchedule.sig = null;
      ol.innerHTML = '<li class="empty">Add songs, scripture and presentations here.<br><span class="muted">Drag from the library, or use “Add to schedule”. “Add section” puts in headings to group them.</span></li>';
      return;
    }
    const ro = schedReadOnly();
    // A section heading: its item count, or that new items go there (the chosen section).
    const secNote = (it, i) => {
      if (S.schedTarget === it.uid) return { small: 'adding here', title: 'New items are added at the end of this section. Click again to add at the end of the schedule.' };
      let n = 0;
      for (let j = i + 1; j < S.schedule.length && !isSection(S.schedule[j]); j++) n++;
      return { small: n ? n + ' item' + (n === 1 ? '' : 's') : 'empty', title: 'Click to add new items to this section · double-click to rename' };
    };
    // If only the selection/live/chosen-section markers changed, patch classes (keeps double-click working).
    const sig = S.schedule.map(it => (it.uid || '') + itemInfo(it).title).join('|') + (ro ? '#ro' : '');
    if (sig === renderSchedule.sig && ol.children.length === S.schedule.length) {
      [...ol.children].forEach((li, i) => {
        const it = S.schedule[i];
        if (isSection(it)) {
          const note = secNote(it, i);
          li.classList.toggle('is-target', S.schedTarget === it.uid);
          li.querySelector('small').textContent = note.small; li.title = note.title;
          return;
        }
        li.classList.toggle('is-live', !!(S.live && S.live.schedIndex === i));
        li.classList.toggle('is-sel', !!(S.preview && S.preview.schedIndex === i));
      });
      return;
    }
    renderSchedule.sig = sig;
    const mv = '<span class="mv"><button class="x up" data-move="-1" title="Move up">▲</button><button class="x dn" data-move="1" title="Move down">▼</button></span>';
    let inSec = false;   // 1.0.0: items under a section heading get a stripe in the theme colour
    ol.innerHTML = S.schedule.map((it, i) => {
      if (isSection(it)) {
        inSec = true;
        const note = secNote(it, i);
        return `<li class="sched-section ${S.schedTarget === it.uid ? 'is-target' : ''}" draggable="${!ro}" data-i="${i}" title="${note.title}">
        <span class="txt"><b>${esc(it.title || 'Section')}</b><small>${note.small}</small></span>
        ${mv}<button class="x" data-ren title="Rename"><svg class="ic"><use href="#i-pen"/></svg></button>
        <button class="x" data-del="${i}" title="Remove this heading (the items under it stay)"><svg class="ic"><use href="#i-x"/></svg></button></li>`;
      }
      const info = itemInfo(it);
      const live = S.live && S.live.schedIndex === i;
      const sel = S.preview && S.preview.schedIndex === i;
      return `<li class="sched-item ${inSec ? 'in-sec' : ''} ${live ? 'is-live' : ''} ${sel ? 'is-sel' : ''} ${info.missing ? 'is-missing' : ''}" draggable="${!ro}" data-i="${i}">
        <svg class="ic type"><use href="#i-${ITEM_ICON[it.type] || 'book'}"/></svg>
        <span class="txt"><b>${esc(info.title)}</b><small>${esc(info.sub)}</small></span>
        ${mv}<button class="x" data-del="${i}" title="Remove"><svg class="ic"><use href="#i-x"/></svg></button></li>`;
    }).join('');
  }

  // Inserts at index `at`, keeping what is live / in Preview pointing at the same items.
  function insertScheduleItem(it, at) {
    if (at == null || at < 0 || at > S.schedule.length) at = S.schedule.length;
    if (S.live && S.live.schedIndex >= at) S.live.schedIndex++;
    if (S.preview && S.preview.schedIndex >= at) S.preview.schedIndex++;
    S.schedule.splice(at, 0, it);
    return at;
  }
  function addToSchedule(item, at) {
    if (!schedCanEdit()) return -1;
    const copy = { ...item, uid: uid('i') };
    let where = '';
    if (at == null && S.schedTarget) {   // a section is chosen: at the end of that section
      const t = S.schedule.findIndex(x => x.uid === S.schedTarget);
      if (t >= 0) { at = t + 1; while (at < S.schedule.length && !isSection(S.schedule[at])) at++; where = S.schedule[t].title; }
    }
    at = insertScheduleItem(copy, at);
    scheduleEdited(); renderSchedule(); renderLive();
    toast(`Added “${itemInfo(copy).title}” to ${where ? '“' + where + '”' : 'the schedule'}`);
    return at;
  }
  /* A short question with a text box, in the app's own dialog (the desktop app can't show the browser's prompt()).
     Resolves to the text, or null when cancelled. */
  function askText(title, message, value, okLabel) {
    return new Promise(resolve => {
      const d = $('#askDialog'), inp = $('#askInput');
      if (d.open) d.close('cancel');
      $('#askTitle').textContent = title;
      $('#askMsg').textContent = message || '';
      $('#askOk').textContent = okLabel || 'OK';
      inp.value = value || '';
      d.returnValue = '';
      const onKey = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); d.close('ok'); } };
      const onClose = () => {
        inp.removeEventListener('keydown', onKey); d.removeEventListener('close', onClose);
        resolve(d.returnValue === 'ok' ? inp.value : null);
      };
      inp.addEventListener('keydown', onKey);
      d.addEventListener('close', onClose);
      d.showModal();
      inp.focus(); inp.select();
    });
  }
  /* 1.0.0: a yes that can't be given by accident: the button only works once the word asked for is typed (Delete to
     delete something; Online or Offline to switch the desktop app's mode). Capitals don't matter. Resolves true/false. */
  // 1.5.0 (second round): opts.box { title, hint, checked, okLabel } — a tick box above the word (its state is put in
  // opts.checked; okLabel is the button's name while it is ticked); opts.note — a line under the word.
  function confirmTyped(title, message, word, okLabel, opts) {
    return new Promise(resolve => {
      const d = $('#typeDialog'), inp = $('#typeInput'), ok = $('#typeOk'), o = opts || {};
      if (d.open) d.close('cancel');
      $('#typeTitle').textContent = title;
      $('#typeMsg').innerHTML = message ? (o.html ? message : esc(message)) : '';
      $('#typeWord').textContent = word;
      const box = $('#typeBox'), check = $('#typeBoxCheck');
      box.hidden = !o.box;
      if (o.box) { $('#typeBoxTitle').textContent = o.box.title; $('#typeBoxHint').innerHTML = o.box.hint || ''; check.checked = o.box.checked !== false; }
      $('#typeNote').hidden = !o.note; $('#typeNote').textContent = o.note || '';
      const label = () => (o.box && check.checked && o.box.okLabel ? o.box.okLabel : okLabel || word);
      ok.textContent = label();
      inp.value = ''; ok.disabled = true;
      d.returnValue = '';
      const right = () => inp.value.trim().toLowerCase() === word.toLowerCase();
      const onInput = () => { ok.disabled = !right(); };
      const onCheck = () => { ok.textContent = label(); };
      const onKey = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); if (right()) d.close('ok'); } };
      const onClose = () => {
        inp.removeEventListener('input', onInput); inp.removeEventListener('keydown', onKey); d.removeEventListener('close', onClose); check.removeEventListener('change', onCheck);
        o.checked = !!(o.box && check.checked);
        resolve(d.returnValue === 'ok' && right());
      };
      inp.addEventListener('input', onInput); inp.addEventListener('keydown', onKey); d.addEventListener('close', onClose); check.addEventListener('change', onCheck);
      d.showModal();
      inp.focus();
    });
  }
  // Deleting from the library: where it goes, in the words of the mode this device is in.
  const delNote = () => offlineMode() ? ' Offline mode: it is deleted on this computer only.' : S.cloud ? ' It disappears on every device (Cloudflare can take the library back to any moment in the last 7 days: Time Travel).' : ' It disappears on every device (it goes to the Google Drive bin).';
  const confirmDelete = (what, extra) => confirmTyped(`Delete ${what.kind}`, `Delete ${what.name} from ${libWord()}?${extra || ''}${delNote()}`, 'Delete');

  async function addSection() {
    if (!schedCanEdit()) return;
    const t = await askText('Add section', 'Section heading, for example Worship, Word or Announcements:', '', 'Add section');
    const title = (t || '').trim().slice(0, 60);
    if (!title || !schedCanEdit()) return;
    const sec = { type: 'section', uid: uid('s'), title };
    // After the chosen section's items, otherwise at the end
    let at = S.schedule.length;
    const ti = S.schedTarget ? S.schedule.findIndex(x => x.uid === S.schedTarget) : -1;
    if (ti >= 0) { at = ti + 1; while (at < S.schedule.length && !isSection(S.schedule[at])) at++; }
    insertScheduleItem(sec, at);
    S.schedTarget = sec.uid;   // what is added next goes into the new section
    scheduleEdited(); renderSchedule(); renderLive();
    const li = $(`#schedList [data-i="${at}"]`); if (li) li.scrollIntoView({ block: 'nearest' });
  }
  async function renameSection(i) {
    const it = S.schedule[i];
    if (!isSection(it) || !schedCanEdit()) return;
    const t = await askText('Rename section', 'Section heading:', it.title || '', 'Rename');
    const title = (t || '').trim().slice(0, 60);
    const j = S.schedule.findIndex(x => x.uid === it.uid);   // found again: another device may have changed the schedule meanwhile
    if (!title || j < 0 || !schedCanEdit() || title === S.schedule[j].title) return;
    S.schedule[j] = { ...S.schedule[j], title };
    scheduleEdited(); renderSchedule(); renderLive();
  }
  function removeScheduleItem(i) {
    const it = S.schedule[i];
    if (!it) return;
    S.schedule.splice(i, 1);
    if (S.live && S.live.schedIndex >= 0) S.live.schedIndex = S.live.schedIndex === i ? -1 : S.live.schedIndex - (S.live.schedIndex > i ? 1 : 0);
    if (S.preview && S.preview.schedIndex >= 0) S.preview.schedIndex = S.preview.schedIndex === i ? -1 : S.preview.schedIndex - (S.preview.schedIndex > i ? 1 : 0);
    if (S.schedTarget === it.uid) S.schedTarget = null;
  }

  /* ================= Rendering: preview grid ================= */
  function setPreview(item, schedIndex) {
    S.preview = item ? { item, slides: buildSlides(item), schedIndex: schedIndex == null ? -1 : schedIndex } : null;
    S.previewSel = 0;
    renderPreview(); renderSchedule();
  }

  function thumbHTML(slide, i, isLive) {
    const st = S.settings;
    if (slide.custom) {
      const c = slide.custom, vid = c.layout === 'video', pic = vid ? c.poster : c.layout !== 'text' && c.image;
      const words = c.layout === 'image' || vid ? '' : (c.heading ? `<b>${esc(c.heading)}</b>${c.text ? '<br>' : ''}` : '') + esc(c.text).replace(/\n/g, '<br>');
      return `<button class="thumb ${isLive ? 'is-live' : ''}" data-i="${i}">
      <span class="tag sec-custom">${esc(slide.label)}${vid ? ' <em>video</em>' : ''}</span>
      <span class="num">${i + 1}</span>
      <span class="screen custom ${pic ? (c.layout === 'image' || vid ? 'pic-fit' : 'pic-fill') : ''} ${vid ? 'is-video' : ''}" style="background-color:#000;color:#fff;font-family:${esc(st.font)}${pic ? `;background-image:url('${picSrc(pic)}')` : ''}">
        ${words ? `<span class="t" style="text-align:${st.align}">${words}</span>` : ''}</span>
    </button>`;
    }
    const dual = !!slide.verses2 || !!(slide.verses && slide.tithes);
    const body = slide.tithes && slide.verses
      ? `<span class="aside"><em>Online tithes</em>${esc([slide.tithes.name, slide.tithes.number, slide.tithes.code, slide.tithes.reference].filter(Boolean).join('\n'))}</span><span>${esc(slide.verses[0].t)}</span>`
      : dual
      ? `<span><em>${esc(slide.abbr)}</em>${esc(slide.verses[0].t)}</span><span><em>${esc(slide.abbr2)}</em>${esc(slide.verses2[0].t) || '—'}</span>`
      : slide.verses
        ? slide.verses.map(v => `<sup>${v.n}</sup>${esc(v.t)}`).join(' ')
        : slide.lines.map(l => esc(st.uppercase ? l.toUpperCase() : l)).join('<br>');
    // Preview thumbnails are plain black with white text; only Live (and the screens it feeds) uses the background.
    return `<button class="thumb ${isLive ? 'is-live' : ''}" data-i="${i}">
      <span class="tag ${slide.verses ? 'sec-bible' : sectionClass(slide.label)}">${esc(slide.label)}${slide.part ? ' <em>(' + slide.part + ')</em>' : ''}</span>
      <span class="num">${i + 1}</span>
      <span class="screen ${!slide.verses && st.songValign === 'top' ? 'top' : ''}" style="background-color:#000;color:#fff;font-family:${esc(st.font)}">
        <span class="t ${slide.verses ? 'bible' : ''} ${dual ? 'dual' : ''}" style="text-align:${slide.verses ? 'left' : st.align}">${body}</span></span>
    </button>`;
  }

  function sameItem(a, b) {
    if (!a || !b || a.type !== b.type) return false;
    if (a.type === 'song') { const x = resolveSong(a), y = resolveSong(b); return !!x && x === y; }
    if (a.type === 'custom') return a.customId === b.customId;
    if (a.type === 'section') return false;
    if (a.type === 'notes') return !a.sel === !b.sel;
    return a.bibleId === b.bibleId && (a.bibleId2 || '') === (b.bibleId2 || '') && !!a.tithes === !!b.tithes && a.book === b.book && a.chapter === b.chapter && a.from === b.from && a.to === b.to;
  }

  function renderPreview() {
    const grid = $('#slideGrid');
    const p = S.preview;
    $('#pvAdd').hidden = $('#pvLive').hidden = !p;
    $('#pvEdit').hidden = !(p && ((p.item.type === 'song' && resolveSong(p.item)) || (p.item.type === 'custom' && resolveCustom(p.item))));
    $('#pvEdit').textContent = p && p.item.type === 'custom' ? 'Edit presentation' : 'Edit song';
    $('#pvAdd').disabled = !!(p && p.schedIndex >= 0);
    // 1.0.0: the Preview title can be dragged into the schedule, like the Add to schedule button
    const pt = $('#previewTitle'), canDrag = !!(p && p.schedIndex < 0 && p.item.type !== 'notes');
    pt.draggable = canDrag; pt.classList.toggle('can-drag', canDrag);
    pt.title = canDrag ? 'Drag into the schedule to add it there' : '';
    if (!p) {
      $('#previewTitle').textContent = 'Preview'; $('#previewSub').textContent = '';
      grid.innerHTML = firstRunHTML() || '<div class="empty big">Pick a song or a passage in the library below to see its slides here.<br><span class="muted">Click a slide to put it on the screen.</span></div>';
      return;
    }
    const info = itemInfo(p.item);
    $('#previewTitle').textContent = info.title;
    $('#previewSub').textContent = info.sub;
    const liveHere = S.live && sameItem(S.live.item, p.item);
    grid.innerHTML = p.slides.length
      ? p.slides.map((s, i) => thumbHTML(s, i, liveHere && S.live.index === i)).join('')
      : '<div class="empty big">This item has no slides.</div>';
  }

  /* ================= Live ================= */
  let monitor, localDisplay = null;

  function goLive(item, index, schedIndex) {
    const slides = buildSlides(item);
    if (!slides.length) { toast('Nothing to show for this item', 'warn'); return; }
    S.live = { item, slides, index: Math.max(0, Math.min(index || 0, slides.length - 1)), schedIndex: schedIndex == null ? -1 : schedIndex };
    S.mode = 'live';
    S.loopPaused = false;
    if (item.type === 'bible') noteBibleHistory(item); else clearTithes();
    updateOutputs(); renderLive(); renderPreview(); renderSchedule();
  }

  function liveStep(d) {
    const L = S.live;
    if (!L) return;
    if (S.mode !== 'live') { S.mode = 'live'; updateOutputs(); renderLive(); if (d === 0) return; }
    if (d && L.item.type === 'notes' && CMNotes.loopSecs(L.item)) S.loopPaused = true;   // 17.6: ← → take over from the notes loop
    const n = L.index + d;
    if (n >= 0 && n < L.slides.length) { L.index = n; }
    else if (d > 0 && L.schedIndex >= 0 && nextPlayable(L.schedIndex, 1) >= 0) {
      const ni = nextPlayable(L.schedIndex, 1), was = L.schedIndex;
      goLive(S.schedule[ni], 0, ni);
      if (S.preview && S.preview.schedIndex === was) setPreview(S.schedule[ni], ni);
      return;
    } else if (d < 0 && L.schedIndex > 0 && n < 0 && nextPlayable(L.schedIndex, -1) >= 0) {
      const pi = nextPlayable(L.schedIndex, -1);
      const slides = buildSlides(S.schedule[pi]);
      goLive(S.schedule[pi], slides.length - 1, pi);
      return;
    } else return;
    updateOutputs(); markLive();
  }

  function setMode(m) {
    S.mode = S.mode === m ? 'live' : m;
    updateOutputs(); renderLiveHead();   // (17.5.2: the live list itself doesn't change)
  }

  function outputState() {
    return { slide: S.live ? S.live.slides[S.live.index] : null, mode: S.live ? S.mode : (S.mode === 'live' ? 'clear' : S.mode),
      msg: S.fn.msg.on ? S.fn.msg.text : '',   // the Function tab's message (17.5): the Main Screen and its TVs — not the stream
      // 1.4.2: the Stage's own message (CMOutput.forStage puts it in place of msg for the Stage window and Stage screens)
      stageMsg: S.fn.stageMsg.on ? S.fn.stageMsg.text : '',
      cd: cdState() };   // 1.4.0: Countdown on screen: the main output and the TVs only (taken off for the stage and the stream)
  }
  const noCd = st => (st.cd ? { ...st, cd: null } : st);
  // Notes (17.6) are for the room: the stream's lower third stays empty while they are on the screen.
  const noNotes = st => (st.slide && st.slide.notes ? { ...st, slide: null } : st);
  // 1.0.0: what the screens are drawn with: the shared settings, plus this computer's Compress (Scripture tab)
  const look = () => (bibleCompress.on ? { ...S.settings, compress: true } : S.settings);
  function updateOutputs() {
    const full = outputState(), st = CMOutput.forMain(full), th = look();
    monitor.render(st, th);
    const od = CMOutput.outputDisplay();
    if (od) od.render(st, th);
    CMStage.render(CMOutput.forStage(full), th);   // 1.4.2: its own message; the Tithes slide without the giving details
    if (localDisplay && !$('#localOut').hidden) localDisplay.render(st, th);
    // the stream window and (1.5.0) the Stream Screen: the stream's lower third is never compressed
    const sst = S.streamTest ? { ...noNotes(noCd(st)), ...S.streamTest } : noNotes(noCd(st));   // 1.5.0 (second round): the test line
    CMStream.displays().forEach(sd => sd.render(sst, S.settings, S.streamTest ? false : S.streamHidden));
    CMRemoteHost.sendTV(full, th);   // 1.4.2: screens showing the output (Connect): each gets its own (Main Screen or Stage)
    applyShare();
    updateOutStatus();
    CMRemoteHost.notify(); CMCameras.notify();
    noteSongShown();   // 1.4.3: the CCLI report
  }

  /* ================= 1.4.0: Share a screen (computers only) =================
     The picture of another program (PowerPoint in a window, a PDF, a video…) replaces the slides on the screens ticked:
     Projector (the output window, Fullscreen here and the live monitor), Stage, Live stream. Clear, Logo and Black work
     over it as always. TVs keep the slides (the picture can't be sent to them). The program is controlled in itself. */
  const canShare = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !matchMedia('(pointer: coarse)').matches;
  function shareOverlay(win, stream, show) {   // the stage and stream windows: the picture over the whole window
    if (!win || win.closed) return;
    const d = win.document;
    let v = d.getElementById('cm-share');
    if (!stream) { if (v) { v.srcObject = null; v.remove(); } return; }
    if (!v) {
      v = d.createElement('video'); v.id = 'cm-share'; v.muted = true; v.autoplay = true; v.playsInline = true; v.setAttribute('playsinline', '');
      v.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:2147483000;display:none';
      d.body.appendChild(v);
    }
    if (v.srcObject !== stream) { v.srcObject = stream; const p = v.play(); if (p && p.catch) p.catch(() => {}); }
    v.style.display = show ? 'block' : 'none';
  }
  function applyShare() {
    const sh = S.share, stream = sh.on ? sh.stream : null, show = S.mode === 'live';
    const proj = stream && sh.to.projector ? stream : null;
    monitor.setShare(proj, show);
    const od = CMOutput.outputDisplay(); if (od) od.setShare(proj, show);
    if (localDisplay) localDisplay.setShare(proj, show);
    shareOverlay(CMStage.window, stream && sh.to.stage ? stream : null, show);
    CMStream.windows().forEach(w => shareOverlay(w, stream && sh.to.stream ? stream : null, show));   // 1.5.0: and the Stream Screen
    const btn = $('#btnShare');
    if (btn) {
      btn.classList.toggle('sharing', !!stream);
      $('#btnShareText').textContent = stream ? 'Sharing · Stop' : 'Share screen';
      btn.title = stream ? 'Stop sharing (the screens go back to the slides)' : 'Share another program’s window or a screen (computers only)';
    }
    renderLiveHead();
  }
  function shareTo() { return { projector: $('#shareProj').checked, stage: $('#shareStage').checked, stream: $('#shareStream').checked }; }
  function renderShareDialog() {
    const sh = S.share, s = sh.pending || sh.stream, any = Object.values(shareTo()).some(Boolean);
    $('#sharePrev').srcObject = s || null;
    if (s) { const p = $('#sharePrev').play(); if (p && p.catch) p.catch(() => {}); }
    $('#sharePrevWrap').classList.toggle('has', !!s);
    $('#shareName').textContent = s ? (sh.label || 'A window or screen') : 'Nothing chosen yet';
    $('#shareChoose span').textContent = s ? 'Choose another window or screen…' : 'Choose a window or screen…';
    $('#shareStart').disabled = !s || !any;
    $('#shareStartText').textContent = sh.on ? 'Update' : 'Start sharing';
    $('#shareNone').hidden = any;
  }
  function openShareDialog() {
    if (S.share.on) { stopShare(); return; }   // the button says "Sharing · Stop"
    const to = S.share.to;
    $('#shareProj').checked = !!to.projector; $('#shareStage').checked = !!to.stage; $('#shareStream').checked = !!to.stream;
    $('#sharePicker').hidden = true;
    renderShareDialog();
    $('#shareDialog').showModal();
  }
  async function chooseShare() {
    let stream;
    try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30 }, cursor: 'never' }, audio: false }); }
    catch (e) {
      $('#sharePicker').hidden = true;
      if (e && e.name !== 'NotAllowedError' && e.name !== 'AbortError') toast('This window or screen can’t be shared: ' + (e.message || e.name), 'warn', 'share');
      return;
    }
    const old = S.share.pending; if (old && old !== S.share.stream) old.getTracks().forEach(t => t.stop());
    const track = stream.getVideoTracks()[0];
    S.share.pending = stream; S.share.label = (track && track.label) || '';
    if (track) track.addEventListener('ended', () => { if (S.share.stream === stream) { stopShare(); toast('The shared window was closed: the screens are back to the slides.', 'warn', 'share'); } else if (S.share.pending === stream) { S.share.pending = null; renderShareDialog(); } });
    $('#sharePicker').hidden = true;
    renderShareDialog();
  }
  function startShare() {
    const sh = S.share, s = sh.pending || sh.stream;
    if (!s) return;
    sh.to = shareTo();
    try { localStorage.setItem('cm-share-to', JSON.stringify(sh.to)); } catch (e) { /* ignore */ }
    if (sh.stream && sh.stream !== s) sh.stream.getTracks().forEach(t => t.stop());
    sh.stream = s; sh.pending = null; sh.on = true;
    $('#shareDialog').close();
    applyShare();
    const where = [sh.to.projector && 'the projector', sh.to.stage && 'the stage', sh.to.stream && 'the live stream'].filter(Boolean).join(', ');
    toast('Sharing on ' + where + '. Control the program in itself (click it first). Clear, Logo and Black still work.', '', 'share', 6000);
  }
  function stopShare() {
    const sh = S.share;
    [sh.stream, sh.pending].forEach(s => { if (s) s.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* ignore */ } }); });
    sh.stream = null; sh.pending = null; sh.on = false; sh.label = '';
    applyShare();
  }
  function setupShare() {
    try { const t = JSON.parse(localStorage.getItem('cm-share-to') || 'null'); if (t && typeof t === 'object') S.share.to = { projector: t.projector !== false, stage: !!t.stage, stream: !!t.stream }; } catch (e) { /* ignore */ }
    $('#btnShare').hidden = !canShare();
    $('#btnShare').onclick = openShareDialog;
    $('#shareChoose').onclick = chooseShare;
    $('#shareStart').onclick = startShare;
    ['#shareProj', '#shareStage', '#shareStream'].forEach(id => $(id).addEventListener('change', renderShareDialog));
    $('#shareDialog').addEventListener('close', () => {
      const sh = S.share;
      if (sh.pending && sh.pending !== sh.stream) { sh.pending.getTracks().forEach(t => t.stop()); }
      sh.pending = null; $('#sharePrev').srcObject = null;
      if (desk() && desk().sharePicked && !$('#sharePicker').hidden) desk().sharePicked(null);
    });
    // the desktop app: its own picker (the windows and screens, with a small picture of each)
    if (desk() && desk().onSharePick) desk().onSharePick(list => {
      const grid = $('#sharePicker');
      grid.innerHTML = list.length ? list.map(x => `<button type="button" class="share-src" data-src="${esc(x.id)}" title="${esc(x.name)}">${x.thumb ? `<img src="${esc(x.thumb)}" alt="">` : '<span class="share-noimg"></span>'}<span>${x.screen ? 'Screen · ' : ''}${esc(x.name)}</span></button>`).join('')
        : '<p class="hint">No windows found yet. Open the program (for example PowerPoint), then <button type="button" class="btn sm" data-share-again>Look again</button></p>';
      grid.hidden = false;
      grid.onclick = e => {
        if (e.target.closest('[data-share-again]')) { grid.hidden = true; desk().sharePicked(null); setTimeout(chooseShare, 300); return; }   // ask again
        const b = e.target.closest('[data-src]'); if (!b) return; grid.hidden = true; desk().sharePicked(b.dataset.src);
      };
    });
  }

  // The texts and buttons above the live list (and the phone layout's live bar).
  function renderLiveHead() {
    const L = S.live;
    const mt = $('#mLiveText');
    if (mt) {
      const cur = L && L.slides[L.index];
      mt.textContent = L ? `${itemInfo(L.item).title} · ${cur.label}${cur.part ? ' (' + cur.part + ')' : ''} · ${L.index + 1}/${L.slides.length}` : 'Nothing live';
      $('#mBlack').classList.toggle('on', !!L && S.mode === 'black');
    }
    const shownMode = L ? S.mode : (S.mode === 'live' || S.mode === 'clear' ? '' : S.mode);
    $$('.live-controls .mode').forEach(b => b.classList.toggle('on', shownMode === b.dataset.mode));
    const shareBadge = S.share && S.share.on ? 'SCREEN SHARE · ' + [S.share.to.projector && 'Projector', S.share.to.stage && 'Stage', S.share.to.stream && 'Live stream'].filter(Boolean).join(' + ') : '';   // 1.4.0
    const badge = ({ black: 'BLACK', clear: 'TEXT CLEARED', logo: 'LOGO' }[shownMode] || '') || shareBadge;
    $('#modeBadge').textContent = badge; $('#modeBadge').hidden = !badge;
    if (L) $('#liveSub').textContent = `${itemInfo(L.item).title} · ${L.index + 1}/${L.slides.length}`;
    CMNotes.liveChanged();   // which notes slide is on the screen
  }
  // 17.5.2: the live slide moved within the same item (Next, Prev, a slide clicked, the loop): the screens were updated
  // already; here only the marks move — the live list and the preview cards are not drawn again for every step.
  function markLive() {
    const L = S.live, list = $('#liveList');
    const cur = L && list.querySelector(`.live-row[data-i="${L.index}"]`);
    if (!cur) { renderLive(); renderPreview(); return; }
    renderLiveHead();
    const old = list.querySelector('.live-row.on');
    if (old !== cur) { if (old) old.classList.remove('on'); cur.classList.add('on'); cur.scrollIntoView({ block: 'nearest' }); }
    if (S.preview && sameItem(S.preview.item, L.item)) {
      const g = $('#slideGrid'), was = g.querySelector('.thumb.is-live'), now = g.querySelector(`.thumb[data-i="${L.index}"]`);
      if (was !== now) { if (was) was.classList.remove('is-live'); if (now) now.classList.add('is-live'); }
    }
    renderVideoBar();
  }
  // The same item, another slide (or the screen back on): the quick way.
  function showLiveIndex(i) {
    const L = S.live;
    if (!L) return;
    L.index = Math.max(0, Math.min(i, L.slides.length - 1));
    S.mode = 'live';
    updateOutputs(); markLive();
  }
  function renderLive() {
    const L = S.live;
    renderLiveHead();
    if (S.tab === 'bible' && renderLive.histLive !== (L && L.item.type === 'bible' ? L.item : null)) { renderLive.histLive = L && L.item.type === 'bible' ? L.item : null; renderBibleHistory(); }
    if (!L) {
      renderVideoBar();
      $('#liveSub').textContent = 'Nothing live';
      $('#liveList').innerHTML = '<div class="empty">Click a slide in Preview to go live.</div>';
      $('#upNext').textContent = '';
      return;
    }
    $('#liveList').innerHTML = L.slides.map((s, i) => {
      const c = s.custom;
      const first = s.verses ? s.verses[0].t : c ? (c.layout === 'video' ? 'Video' : c.layout === 'image' ? 'Picture' : (c.heading || c.text.split('\n')[0] || 'Picture')) : (s.lines[0] || '');
      return `<button class="live-row ${i === L.index ? 'on' : ''}" data-i="${i}">
        <span class="tag ${s.verses ? 'sec-bible' : c ? 'sec-custom' : sectionClass(s.label)}">${esc(s.label)}${s.part ? ' (' + s.part + ')' : ''}</span>
        <span class="first">${esc(first)}</span></button>`;
    }).join('');
    const cur = $('#liveList .live-row.on');
    if (cur) cur.scrollIntoView({ block: 'nearest' });
    renderVideoBar();
    const ni = L.schedIndex >= 0 ? nextPlayable(L.schedIndex, 1) : -1;
    const next = ni >= 0 ? S.schedule[ni] : null;
    $('#upNext').innerHTML = next ? `Up next: <b>${esc(itemInfo(next).title)}</b>` : '';
  }

  /* ---- Video slides: play / pause / restart / sound / jump, for every screen showing it ---- */
  function soundBlocked() {
    toast('The browser started the video without sound: click once anywhere in the Main Screen window and the sound comes on (needed once per window).', 'warn', 'vidsound', 10000);
  }
  const liveVideoSlide = () => { const sl = S.live && S.mode === 'live' && S.live.slides[S.live.index]; return sl && sl.custom && sl.custom.layout === 'video' && sl.custom.videoUrl ? sl : null; };
  const soundDisplays = () => [CMOutput.outputDisplay(), localDisplay && !$('#localOut').hidden ? localDisplay : null].filter(Boolean);
  const liveVideos = () => [monitor, ...soundDisplays()].map(d => d.video()).filter(Boolean);
  const mainVideo = () => soundDisplays().map(d => d.video()).find(Boolean) || monitor.video();
  function renderVideoBar() {
    const sl = liveVideoSlide();
    $('#videoBar').hidden = !sl;
    clearInterval(S.videoTick);
    if (!sl) return;
    const muted = S.videoMuted || sl.custom.sound === false;
    $('#vidMute').innerHTML = `<svg class="ic"><use href="#i-${muted ? 'mute' : 'sound'}"/></svg>`;
    $('#vidMute').title = sl.custom.sound === false ? 'This video plays without sound (set in its presentation)' : S.videoMuted ? 'Turn the sound on' : 'Turn the sound off';
    $('#vidMute').disabled = sl.custom.sound === false;
    const tick = () => {
      const v = mainVideo(); if (!v) return;
      const d = isFinite(v.duration) ? v.duration : 0, t = v.currentTime || 0;
      $('#vidTime').textContent = `${fmtTime(t)} / ${fmtTime(d)}`;
      $('#vidProg').style.width = d ? Math.min(100, t / d * 100) + '%' : '0';
      const icon = v.paused || v.ended ? 'play' : 'pause';
      if ($('#vidPlay').dataset.icon !== icon) { $('#vidPlay').dataset.icon = icon; $('#vidPlay').innerHTML = `<svg class="ic"><use href="#i-${icon}"/></svg>`; }
      // the small monitor follows the projector
      const m = monitor.video();
      if (m && m !== v) {
        if (Math.abs((m.currentTime || 0) - t) > 0.5 && d) m.currentTime = t;
        if (m.paused !== v.paused) { if (v.paused) m.pause(); else m.play().catch(() => {}); }
      }
    };
    tick(); S.videoTick = setInterval(tick, 250);
  }
  function videoCommand(op, arg) {
    const vs = liveVideos();
    if (!vs.length) return;
    if (op === 'toggle') { const play = mainVideo().paused || mainVideo().ended; vs.forEach(v => (play ? v.play().catch(() => {}) : v.pause())); }
    else if (op === 'restart') vs.forEach(v => { v.currentTime = 0; v.play().catch(() => {}); });
    else if (op === 'seek') vs.forEach(v => { if (isFinite(v.duration)) v.currentTime = arg * v.duration; });
    else if (op === 'mute') {
      S.videoMuted = !S.videoMuted;
      const sl = liveVideoSlide();
      soundDisplays().forEach(d => { d.videoMuted = S.videoMuted; const v = d.video(); if (v) v.muted = S.videoMuted || !!(sl && sl.custom.sound === false); });
      renderVideoBar();
    }
  }

  // 1.4.2: the green dot on the Main Screen button shows it is on (before: "Output open / closed" beside it)
  /* ================= 1.5.0: Activate screen — every screen output in one place =================
     The top bar's Activate screen (was Main Screen, Stage and Stream): its name turns on every output that has a screen,
     in one click, or turns them all off (asked first: the screens go blank); a green dot shows they are on. Its ▾ opens
     the panel: Assign screen — each screen connected to this computer and what it shows (Not used, Main Screen, Stage
     Screen or Stream Screen: an output goes on one screen only), with Identify — and each output's settings (Slide
     shape; the stream window, background, camera, sound and lower third). Choosing an output for a screen turns it on
     there; Not used turns it off. The choices are kept on this computer. Without the list of the screens (Safari,
     Firefox, or before the browser may see them) each output opens in a window to drag onto its screen, as before. */
  const OUTS = ['output', 'stage', 'stream'];
  const outName = f => (f === 'stage' ? 'Stage Screen' : f === 'stream' ? 'Stream Screen' : 'Main Screen');
  const OUT_ID = { output: 'Output', stage: 'Stage', stream: 'Stream' };   // the panel's ids (#spStateOutput…)
  const isOpenFor = f => (f === 'stage' ? CMStage.isOpen() : f === 'stream' ? CMStream.isScreenOpen() : !!CMOutput.outputDisplay());
  const blankWhat = f => (f === 'stage' ? 'The stage screen goes blank.' : f === 'stream' ? 'The Stream Screen goes blank (the Zoom/OBS window stays).' : 'The projector goes blank.');
  function updateScreensStatus() {
    const on = OUTS.filter(isOpenFor), b = $('#btnScreens');
    if (b) {
      const off = wanted().filter(f => !isOpenFor(f));
      b.classList.toggle('on-air', on.length > 0); b.setAttribute('aria-pressed', String(on.length > 0));
      b.title = on.length && off.length ? `On: ${on.map(outName).join(', ')} — click to turn on the ${off.map(outName).join(' and the ')} too (the ▾ beside it: which screen shows what)`
        : on.length ? `On: ${on.map(outName).join(', ')} — click to turn the screens off (the ▾ beside it: which screen shows what)`
        : 'Activate screen: turn on the screens (the ▾ beside it: which screen shows what)';
    }
    if (!$('#screenPop').hidden) renderPop();
  }
  // (the names of 1.4.x, called from many places)
  function updateOutStatus() {
    updateMonitorShape();   // 1.4.2: off: the shape of its screen again
    updateScreensStatus();
  }

  function openOutput(quiet) {
    // Open first, inside the click; placing it on the projector happens afterwards.
    const w = CMOutput.openOutputWindow(handleKey);
    if (!w) { if (!quiet) toast('The browser blocked the Main Screen window. Click the pop-up icon in the address bar, choose “Always allow”, then try again.', 'warn'); return null; }
    const od = CMOutput.outputDisplay();
    if (od) { od.onSoundBlocked = soundBlocked; od.videoMuted = S.videoMuted; }
    applyShapes();   // 1.4.2: Slide shape
    updateOutputs();
    w.addEventListener('beforeunload', () => setTimeout(updateOutStatus, 100));
    placeFor('output');
    frMark('screens');   // 1.5.0 (second round): the first steps list
    return w;
  }

  /* ---- Stage window (17.5): the slide without background, date and time, countdown — for a screen facing the stage ---- */
  function openStage(quiet) {
    const was = CMStage.isOpen();
    CMStage.setShape(shapeOf('stage'));   // 1.4.2: Slide shape
    const w = CMStage.open(handleKey);   // inside the click, or pop-up blockers stop it
    if (!w) { if (!quiet) toast('The browser blocked the Stage Screen window. Click the pop-up icon in the address bar, choose “Always allow”, then try again.', 'warn'); return null; }
    CMStage.setTimer(S.fn.timer); CMRemoteHost.sendTimer(S.fn.timer);
    updateOutputs(); updateStageStatus();
    w.addEventListener('beforeunload', () => setTimeout(updateStageStatus, 100));
    if (!was) placeFor('stage');
    frMark('screens');
    return w;
  }
  // 1.5.0: the Stream Screen: the stream's picture (as in the stream window), full screen on a screen of its own
  function openStreamScreen(quiet) {
    const was = CMStream.isScreenOpen();
    const w = CMStream.openScreen(handleKey, () => { updateScreensStatus(); CMCameras.reconcile(); }, () => updateOutputs());
    if (!w) { if (!quiet) toast('The browser blocked the Stream Screen window. Click the pop-up icon in the address bar, choose “Always allow”, then try again.', 'warn'); return null; }
    applyStreamShape();
    updateOutputs(); updateScreensStatus();
    applyStreamSource();
    if (!was) placeFor('stream');
    frMark('screens');
    return w;
  }
  const openFor = (f, quiet) => (f === 'stage' ? openStage(quiet) : f === 'stream' ? openStreamScreen(quiet) : openOutput(quiet));
  function closeFor(f) {
    if (f === 'stage') CMStage.close();
    else if (f === 'stream') { CMStream.closeScreen(); CMCameras.reconcile(); }
    else CMOutput.closeOutputWindow();
    updateOutputs(); updateOutStatus();
  }
  function updateStageStatus() { updateScreensStatus(); }
  // 1.4.2: the name on the split button turns it on — or off, asked first (the projector or the stage screen goes blank)
  // 1.5.0: Activate screen. On: every output with a screen goes on it (the Main Screen alone, when none has a screen yet:
  // it finds the projector, the one other screen, or asks which). One of them off while the others are on (its window
  // was closed, its screen was unplugged): a click turns it back on and leaves the others. All of them on: a click turns
  // them all off, asked first (the screens go blank). The stream window isn't one of them: it never cuts the stream.
  // What one click on Activate screen turns on: every output that has a screen, or — none has one yet (screens not
  // listed, Safari, Firefox: outputs opened from the panel's window rows) — the Main Screen, as its button did.
  function wanted() {
    const given = OUTS.filter(f => localStorage.getItem(SCREEN_KEY[f]));
    return given.length ? given : ['output'];
  }
  function activateScreens() {
    // 1.5.0 (second round): Standard mode, nothing on, only this computer's screen: the slides full screen here (Esc
    // leaves); a second click while it is full screen (the phone remote, a key) leaves it
    if (!expert() && !OUTS.some(isOpenFor)) {
      if (!$('#localOut').hidden) { closeLocal(); return; }
      if (desk()) { singleScreen().then(one => { if (one) openLocal(); else activateScreensNow(); }); return; }
      if ((window.screen && window.screen.isExtended === false) || matchMedia('(pointer: coarse)').matches) { openLocal(); return; }   // (a phone or tablet: its own screen)
    }
    activateScreensNow();
  }
  function activateScreensNow() {
    const on = OUTS.filter(isOpenFor), given = OUTS.filter(f => localStorage.getItem(SCREEN_KEY[f])), missing = wanted().filter(f => !isOpenFor(f));
    if (on.length && !missing.length) {
      const q = on.length === 1 ? `Turn off the ${outName(on[0])}? ${blankWhat(on[0])}` : `Turn off the screens? The ${on.map(outName).join(', the ').replace(/, the ([^,]*)$/, ' and the $1')} go blank${on.includes('stream') ? ' (the Zoom/OBS window stays)' : ''}.`;
      if (!confirm(q)) return;
      on.forEach(closeFor);
      return;
    }
    if (!given.length) { openOutput(); return; }
    let blocked = 0;
    missing.forEach(f => { if (!openFor(f, missing.length > 1)) blocked++; });
    if (blocked && missing.length > 1) toast(`The browser blocked ${blocked} of the ${missing.length} screen windows. Allow pop-ups for this site (the icon at the right of the address bar → Always allow), then click Activate screen again.`, 'warn', 'screens', 12000);
  }

  /* ---- the panel (1.4.2: one for the Main Screen and one for the Stage; 1.5.0: one for every screen output). It opens
     under its ▾, takes the focus (Tab goes through it, Esc gives the focus back to the ▾), stays open while choosing and
     closes with Esc, its ▾ or a click outside. ---- */
  const pop = { d: null, ask: false, err: '', note: '' };
  function togglePop() {
    if (!$('#screenPop').hidden) { closePop(); return; }
    openPop();
    try { $('#screenPop').focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function openPop(note) {
    const was = !$('#screenPop').hidden;
    pop.note = note || '';
    $('#screenPop').hidden = false;
    $('#btnScreensPick').setAttribute('aria-expanded', 'true');
    if (!was) { fillStreamSettings(); renderReadOnly(); refreshCameras(false); renderSoundList(); }
    placePop();
    renderPop(true);
    if (!was || !pop.d) loadPopScreens(false);
  }
  function closePop() {
    $('#screenPop').hidden = true; pop.note = '';
    $('#btnScreensPick').setAttribute('aria-expanded', 'false');
  }
  function placePop() {
    const el = $('#screenPop'), r = $('#screensSplit').getBoundingClientRect(), w = el.offsetWidth || 520;
    el.style.left = Math.round(Math.max(8, Math.min(r.left, window.innerWidth - w - 8))) + 'px';
    const top = Math.round(r.bottom + 6);
    el.style.top = top + 'px';
    el.style.maxHeight = Math.max(240, window.innerHeight - top - 10) + 'px';   // it scrolls inside
  }
  // fromClick: the website may ask for the screens now (a fresh click — Chrome shows its question)
  async function loadPopScreens(fromClick) {
    pop.ask = false; pop.err = '';
    if (!fromClick && !desk() && 'getScreenDetails' in window && await screenPermission() !== 'granted') { pop.ask = true; pop.d = null; renderPop(true); return; }
    const d = await getScreens();
    if ($('#screenPop').hidden && !fromClick) return;
    if (d.error) { pop.d = null; pop.err = d.error; } else pop.d = d;
    renderPop(true);
  }
  // Which screen each output is on: the one saved for it — found again by its name and size when the screens were moved
  // around since. One screen per output, and one output per screen. null: no screen, or not connected now.
  function assignment(d) {
    const map = {}, taken = new Set();
    OUTS.forEach(f => {
      const key = localStorage.getItem(SCREEN_KEY[f]);
      let sc = null;
      if (key) {
        sc = d.screens.find(x => screenKey(x) === key && !taken.has(x)) || null;
        if (!sc) {
          const [label, size] = key.split('|');
          const same = d.screens.filter(x => !taken.has(x) && (x.label || '') === label && `${x.width}x${x.height}` === size);
          if (same.length === 1) sc = same[0];
        }
      }
      if (sc) taken.add(sc);
      map[f] = sc;
    });
    return map;
  }
  function renderPop(force) {
    if ($('#screenPop').hidden) return;
    const d = pop.d, map = d ? assignment(d) : {}, on = OUTS.filter(isOpenFor);
    const st = $('#screenPopState');
    st.textContent = on.length ? `On · ${on.length === 1 ? outName(on[0]) : on.length + ' screens'}` : 'Off';
    st.classList.toggle('on', on.length > 0);
    $('#screenPopIdentify').disabled = !d || d.screens.length < 1;
    let rows = '', hint = '';
    if (d) {
      rows = d.screens.map((sc, i) => {
        const f = OUTS.find(g => map[g] === sc) || '', cur = sc === d.currentScreen;
        const sub = `${sc.width}×${sc.height}${cur ? ' · the one WorshipLink is on' : ''}${f && isOpenFor(f) ? ' · on' : ''}`;
        const opts = [`<option value=""${f ? '' : ' selected'}>Not used</option>`].concat(OUTS.map(g => {
          const at = map[g] && map[g] !== sc ? d.screens.indexOf(map[g]) + 1 : 0;   // greyed out: on another screen
          return `<option value="${g}"${g === f ? ' selected' : ''}${at ? ' disabled' : ''}>${outName(g)}${at ? ` · on screen ${at}` : ''}</option>`;
        })).join('');
        return `<div class="sp-row${f ? ' on' : ''}"><span class="sp-num">${i + 1}</span>`
          + `<div class="sp-name"><b title="${esc(sc.label || 'Screen ' + (i + 1))}">${esc(sc.label || 'Screen ' + (i + 1))}</b><small>${esc(sub)}</small></div>`
          + `<select data-sp-sel="${i}" aria-label="Screen ${i + 1} shows">${opts}</select></div>`;
      }).join('');
      const n = d.screens.length;
      // 1.5.0 (second round): shorter
      hint = (pop.note ? `<b>${esc(pop.note)}</b> ` : '') + 'Choose what each screen shows: it turns on there, and <b>Not used</b> turns it off. An output goes on one screen at a time. <b>Identify</b> puts each screen’s number on it.'
        + (n < 2 ? (expert() ? ' Only this screen is connected: connect the projector (or use <b>Fullscreen here</b>).' : ' Only this screen is connected: connect the projector, or click <b>Activate screen</b> to show the slides full screen here (Esc leaves).') : '');
    } else if (pop.ask || pop.err) {
      // no list of the screens: each output in a window, to drag onto its screen (as before 1.5.0)
      if (pop.ask) rows = '<button type="button" class="btn sm" data-sp="find">Find my screens</button>';
      rows += OUTS.map(g => {
        const o = isOpenFor(g);
        return `<div class="sp-row${o ? ' on' : ''}"><span class="sp-num"><svg class="ic"><use href="#i-screen"/></svg></span><div class="sp-name"><b>${outName(g)}</b><small>${o ? 'On, in a window' : 'In a window, to drag onto its screen'}</small></div>`
          + `<button type="button" class="btn sm" data-sp-win="${g}">${o ? 'Turn off' : 'Turn on'}</button></div>`;
      }).join('');
      hint = pop.ask ? `To give each output its screen, the browser needs to see your screens: click <b>Find my screens</b>, then <b>Allow</b>.${fromFile ? ' (The app is opened from a file: if this does not work, open it from its web address.)' : ''} Meanwhile each one opens in a window: drag it onto its screen and click it once to fill it.`
        : esc(pop.err) + ' Each output opens in a window: drag it onto its screen and click it once to fill it.';
    } else hint = 'Looking for the screens…';
    const box = $('#screenPopRows'), a = document.activeElement;
    // (not while one of its lists has the focus: drawing it again would close the list the operator has open)
    if (box._h !== rows && (force || !(a && a.tagName === 'SELECT' && box.contains(a)))) { box.innerHTML = rows; box._h = rows; }
    // a choice asked about and cancelled leaves the same rows: each list back to what its screen shows
    else if (force) box.querySelectorAll('select').forEach(x => { const o = [...x.options].find(y => y.defaultSelected); x.value = o ? o.value : ''; });
    $('#screenPopHint').innerHTML = hint;
    // each output: on or off, where; and its Slide shape (1.4.2)
    OUTS.forEach(f => {
      const el = $('#spState' + OUT_ID[f]), sc = map[f], o = isOpenFor(f), key = localStorage.getItem(SCREEN_KEY[f]);
      const at = sc ? d.screens.indexOf(sc) + 1 : 0;
      el.textContent = o ? (at ? `On · screen ${at}` : 'On · in a window') : at ? `Off · screen ${at}` : key && d ? 'Off · its screen isn’t connected' : key ? 'Off' : 'Not on a screen';
      el.classList.toggle('on', o);
      const sh = shapeOf(f);
      $$(`[data-shape-for="${f}"] [data-shape]`).forEach(b => { const x = b.dataset.shape === sh; b.classList.toggle('on', x); b.setAttribute('aria-pressed', String(x)); });
      $('#spShapeHint' + OUT_ID[f]).textContent = shapeTip(f, d, sc);
    });
    renderStreamSection();
  }
  function shapeTip(f, d, scr) {
    const sh = shapeOf(f), at = scr ? d.screens.indexOf(scr) : -1, sr = scr ? ratioName(scr.width, scr.height) : '', where = scr ? `Screen ${at + 1} is ${sr}` : '';
    const what = { '16:9': 'the usual shape for TVs and projectors', '16:10': 'for laptop-style screens', '4:3': 'for older projectors' }[sh];
    if (f === 'stage') {
      return sh === 'auto' ? 'Match screen: the words use the whole stage screen under the clock bar, so they can be as big as it allows. Connect’s Stage screens fill theirs too.'
        : `${sh}: ${what}. The words keep this shape under the clock bar; the rest stays black.`;
    }
    if (f === 'stream') {
      return (sh === 'auto' ? `Match screen: the camera and the lower third fill the Stream Screen${where ? `. ${where}` : ''}.` : `${sh}: ${what}. On a screen of another shape, black bars fill the rest.`)
        + ' The Zoom/OBS window and the links in Connect stay 16:9.';
    }
    if (sh === 'auto') return `Match screen: the slides take the shape of the screen they are on${where ? `. ${where}, so they fill it` : ', so they fill it'}, with no black bars. Phones, tablets and TVs through Connect fill theirs too.`;
    const r = ratioOf(sh), s2 = scr ? scr.width / scr.height : 0;
    return `${sh}: ${what}. ` + (!scr ? 'On a screen of another shape, black bars fill the rest.'
      : Math.abs(s2 - r) < 0.02 ? `It fills screen ${at + 1}.`
      : `On screen ${at + 1} (${sr}), black bars ${s2 < r ? 'above and below' : 'at the sides'}.`);
  }
  // A screen's list: what it shows. The output it showed gives it up (turned off, asked first); the one chosen goes on.
  function pickScreen(i, v) {
    const d = pop.d, sc = d && d.screens[i];
    if (!sc) return;
    const map = assignment(d), prev = OUTS.find(g => map[g] === sc) || '';
    if (prev === v) return;
    if (v && map[v] && map[v] !== sc) { renderPop(true); return; }   // (greyed out: on another screen)
    if (v && sc === d.currentScreen && d.screens.length > 1 && !confirm(`That is the screen this control window is on. Put the ${outName(v)} there anyway?`)) { renderPop(true); return; }
    if (prev) {
      if (isOpenFor(prev) && !confirm(`Turn off the ${outName(prev)}? ${blankWhat(prev)}`)) { renderPop(true); return; }
      localStorage.removeItem(SCREEN_KEY[prev]);
      if (isOpenFor(prev)) closeFor(prev);
    }
    pop.note = '';
    if (v) {
      localStorage.setItem(SCREEN_KEY[v], screenKey(sc));
      if (isOpenFor(v)) sendToScreen(sc, d, v);
      else openFor(v);   // it goes to its screen
    }
    setTimeout(updateMonitorShape, 0);   // Match screen follows the screen chosen
    updateScreensStatus(); renderPop(true);
  }

  /* ---- Live stream output: camera + lower third (js/stream.js), in the stream window and (1.5.0) on the Stream Screen ----
     The background, the camera and the Stream Screen's sound are chosen per computer; the lower-third style is shared
     (settings.json). 1.5.0: they are set in the Activate screen panel (was Stream in the top bar). */
  const streamPref = {
    get bg() { const v = localStorage.getItem('cm-stream-bg'); return ['camera', 'green', 'black'].includes(v) ? v : 'camera'; },
    set bg(v) { localStorage.setItem('cm-stream-bg', v); },
    get cam() { return localStorage.getItem('cm-stream-cam') || ''; },
    set cam(v) { localStorage.setItem('cm-stream-cam', v || ''); },
    // 1.5.0: the speaker for the Stream Screen's sound ('' = off: at first)
    get sound() { return localStorage.getItem('cm-stream-sound') || ''; },
    set sound(v) { localStorage.setItem('cm-stream-sound', v || ''); }
  };
  function cameraErrorText(e) {
    const n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'The camera is blocked. Allow it for this app (the camera icon in the address bar, or the computer’s privacy settings for the camera), then try again.';
    if (n === 'NotReadableError' || n === 'AbortError' || n === 'TrackStartError') return 'The camera is in use by another program (OBS, Zoom, Teams?). Close it there — or choose Green screen and let that program show the camera.';
    if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return 'No camera found. Plug one in, or choose Green screen.';
    return 'Camera: ' + ((e && e.message) || e);
  }
  function fillStreamSettings() {
    const s = S.settings;
    $('#setLtSize').value = s.ltSize; $('#setLtStyle').value = s.ltStyle; $('#setLtMaxFont').value = s.ltMaxFont;
    $('#setLtJoin').checked = s.ltJoin !== false; $('#setLtSongTitle').checked = !!s.ltSongTitle; $('#setLtRef').checked = s.ltRef !== false;
  }
  function renderStreamSection() {
    const open = CMStream.isOpen(), bg = streamPref.bg;
    $('#streamOpen span').textContent = open ? 'Close Zoom/OBS window' : 'Open Zoom/OBS window';
    $('#streamOpen').classList.toggle('primary', !open);
    $('#streamToggle').textContent = S.streamHidden ? 'Show lower third' : 'Hide lower third';
    $('#streamToggle').classList.toggle('off', !!S.streamHidden);
    const st = $('#streamState');
    st.textContent = !open ? '' : S.streamHidden ? 'Zoom/OBS window open · lower third hidden' : 'Zoom/OBS window open';
    st.classList.toggle('on', open && !S.streamHidden);
    $$('#streamBg .btn').forEach(b => b.classList.toggle('on', b.dataset.bg === bg));
    $('#streamCamRow').hidden = bg !== 'camera';
    $('#streamBgHint').textContent = bg === 'camera' ? 'The camera fills the Stream Screen and the Zoom/OBS window, with the lower third on top. The cameras are set up in Connect → Cameras.'
      : bg === 'green' ? 'For keying: in OBS put the Zoom/OBS window above your camera and add a Chroma Key filter (green).'
      : 'A black background, for a switcher or software that keys out black.';
    $('#streamSoundRow').hidden = !canSinkSound();
  }
  // 1.5.0: the Stream Screen's sound — the camera's, on the speaker chosen for it (a kids room TV), never the stream window's
  const canSinkSound = () => typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype && !!(navigator.mediaDevices && navigator.mediaDevices.enumerateDevices);
  async function renderSoundList() {
    const sel = $('#streamSound');
    if (!sel || !canSinkSound()) return;
    let list = [];
    try { list = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'audiooutput' && x.deviceId && x.deviceId !== 'communications'); } catch (e) { /* none */ }
    const cur = streamPref.sound;
    const opts = [['', 'Off']].concat(list.map((x, i) => [x.deviceId, x.deviceId === 'default'
      ? 'This computer’s default speaker' + (x.label ? ` (${x.label.replace(/^default\s*-\s*/i, '')})` : '') : x.label || `Speaker ${i + 1}`]));
    if (cur && !opts.some(o => o[0] === cur)) opts.push([cur, 'The speaker chosen before (not connected now)']);
    const html = opts.map(([v, t]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`).join('');
    if (sel._h !== html && document.activeElement !== sel) { sel.innerHTML = html; sel._h = html; }
  }
  async function applyStreamSound() {
    if (!CMStream.isScreenOpen()) return;
    const note = await CMStream.setScreenSound(streamPref.sound);
    if (note) toast(note, 'warn', 'streamsound', 9000);
  }
  function applyStreamShape() {
    const sh = shapeOf('stream');
    CMStream.setScreenShape(sh === 'auto' ? 0 : ratioOf(sh));
  }
  function updateStreamStatus() {
    CMCameras.reconcile();
    updateScreensStatus();   // (the panel too, if it is open)
  }
  // 1.4.0: the stream's camera is one of WorshipLink's five cameras — the computer's own (Camera 1 unless set otherwise),
  // a USB camera or a phone — set up in Cameras…; Off ones aren't listed (the chosen one is, even if set to Off since).
  function refreshCameras() {
    const sel = $('#streamCam'), cur = streamPref.cam;
    const list = CMCameras.list().filter(c => c.type !== 'off' || 'slot:' + c.n === cur);
    sel.innerHTML = list.map(c => `<option value="slot:${c.n}">${esc(c.label)} (${esc(c.typeName)})${c.live ? ' · live' : ''}</option>`).join('');
    sel.value = cur;
    return Promise.resolve(list);
  }
  async function applyStreamSource() {
    if (!CMStream.displays().length) return;
    try {
      const note = await CMStream.setSource({ kind: streamPref.bg, deviceId: streamPref.cam });
      if (note) toast(note, 'warn', 'stream', 9000);
    } catch (e) { toast(cameraErrorText(e), 'warn', 'stream', 12000); }
    CMCameras.reconcile();   // 1.4.0: a camera on this computer runs only while something shows it
    applyStreamSound();      // 1.5.0
  }
  // 1.4.0: Cameras → Show on stream
  function showCameraOnStream(n) {
    streamPref.bg = 'camera'; streamPref.cam = 'slot:' + n;
    if (!$('#screenPop').hidden) { renderStreamSection(); refreshCameras(false); }
    if (CMStream.displays().length) { applyStreamSource(); toast(CMCameras.label(n) + ' is on the stream.', '', 'stream', 3000); }
    else toast(CMCameras.label(n) + ' will show on the Stream Screen and the Zoom/OBS window when they are on (Activate screen ▾).', '', 'stream', 7000);
    CMCameras.reconcile();
  }
  function openStream() {
    const w = CMStream.open(handleKey, updateStreamStatus);   // inside the click, or pop-up blockers stop it
    if (!w) { toast('The browser blocked the Zoom/OBS window. Click the pop-up icon in the address bar, choose “Always allow”, then try again.', 'warn'); return; }
    updateOutputs(); updateStreamStatus();
    applyStreamSource();
  }

  /* ---- Choosing the projector screen (Window Management API, Chrome / Edge) ---- */
  const screenKey = sc => `${sc.label || ''}|${sc.width}x${sc.height}|${sc.left},${sc.top}`;
  const fromFile = location.protocol === 'file:';
  // Returns screen details, or { error } with a message the operator can act on. Never hangs.
  const desk = () => (window.cmDesktop && window.cmDesktop.isDesktop ? window.cmDesktop : null);
  async function getScreens() {
    if (desk()) {
      const r = await desk().displays();
      const screens = r.displays.map(x => ({ id: x.id, label: x.label, left: x.bounds.x, top: x.bounds.y, width: x.bounds.width, height: x.bounds.height,
        availLeft: x.workArea.x, availTop: x.workArea.y, availWidth: x.workArea.width, availHeight: x.workArea.height }));
      S.nScreens = screens.length;
      return { screens, currentScreen: screens.find(x => x.id === r.current) || screens[0] };
    }
    if (!('getScreenDetails' in window)) return { error: 'This browser cannot place windows on other screens (use Chrome or Edge). Drag the Main Screen window onto the projector and click it once.' };
    try {
      const d = await Promise.race([
        window.getScreenDetails(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000))
      ]);
      return d;
    } catch (e) {
      if (fromFile) return { error: 'Chrome does not allow screen placement for an app opened from a file. Open it from its web address (Cloudflare) — or drag the Main Screen window onto the projector and click it once.' };
      if (e.message === 'timeout') return { error: 'No answer about the screens. If Chrome is asking to “manage windows on all your displays”, click Allow, then try again.' };
      return { error: 'Screen access was not allowed. Click the window icon in the address bar → allow “Manage windows on all your displays”, then try again.' };
    }
  }
  async function screenPermission() {
    try { return (await navigator.permissions.query({ name: 'window-management' })).state; } catch (e) { return 'unknown'; }
  }
  // The screen dialog places the output window or (17.5) the stage window.
  const SCREEN_KEY = { output: 'cm-output-screen', stage: 'cm-stage-screen', stream: 'cm-stream-screen' };   // 1.5.0: the Stream Screen
  // 1.5.0: one output per screen. 1.4.x could keep the Main Screen and the Stage on the same screen: the Stage gives it
  // up (it is chosen again under Activate screen), instead of opening as a window with "its screen isn't connected".
  try { const a = localStorage.getItem(SCREEN_KEY.output); if (a && a === localStorage.getItem(SCREEN_KEY.stage)) localStorage.removeItem(SCREEN_KEY.stage); } catch (e) {}
  // 1.4.2: Slide shape, for the Main Screen and the Stage (Slide shape in their ▾ panels), kept on this computer like
  // their screens: 'auto' (Match screen: the shape of the screen each is on, so no black bars), '16:9', '16:10' or '4:3'.
  // Fullscreen here follows the Main Screen's (localShape), and Connect's screens their part's (remote-host.js: with
  // Match screen each fills its own screen). 1.5.0: the Stream Screen has its own; the stream window and the links stay 16:9.
  const SHAPE_KEY = { output: 'cm-output-shape', stage: 'cm-stage-shape', stream: 'cm-stream-shape' };
  const SHAPES = ['auto', '16:9', '16:10', '4:3'];
  const shapeOf = f => { const v = localStorage.getItem(SHAPE_KEY[f]); return SHAPES.includes(v) ? v : 'auto'; };
  const ratioOf = sh => sh === '4:3' ? 4 / 3 : sh === '16:10' ? 16 / 10 : 16 / 9;
  // Fullscreen here: the Main Screen's shape, on phones too (Match screen fills a phone; mirrored to a TV, a full phone
  // screen shows larger than a 16:9 slide inside it)
  const localShape = () => shapeOf('output');
  function ratioName(w, h) {
    const r = w / h, near = (a, b) => Math.abs(r - a / b) < 0.02;
    return near(16, 9) ? '16:9' : near(16, 10) ? '16:10' : near(4, 3) ? '4:3' : near(5, 4) ? '5:4' : near(3, 2) ? '3:2' : near(21, 9) ? '21:9' : (Math.round(r * 100) / 100) + ':1';
  }
  // The Live monitor shows the Main Screen's shape: the window's while it is on, else that of its screen (Match screen).
  function mainRatio() {
    const sh = shapeOf('output');
    if (sh !== 'auto') return ratioOf(sh);
    const od = CMOutput.outputDisplay();
    if (od && od.W) return od.W / od.H;
    const m = /\|(\d+)x(\d+)\|/.exec(localStorage.getItem(SCREEN_KEY.output) || '');
    return m ? Math.max(5 / 4, Math.min(21 / 9, +m[1] / +m[2])) : 16 / 9;
  }
  function updateMonitorShape() {
    if (!monitor) return;
    const r = mainRatio(), wide = Math.abs(r - 16 / 9) < 0.01, box = $('#liveMonitor').parentElement;
    box.style.aspectRatio = wide ? '' : String(Math.round(r * 1000) / 1000);
    monitor.setShape(wide ? '16:9' : r);
  }
  function applyShapes() {
    const od = CMOutput.outputDisplay();
    if (od) { od.onShape = updateMonitorShape; od.setShape(shapeOf('output')); }
    if (localDisplay) localDisplay.setShape(localShape());
    CMStage.setShape(shapeOf('stage'));
    applyStreamShape();   // 1.5.0
    updateMonitorShape();
    if (window.CMRemoteHost && CMRemoteHost.shapesChanged) CMRemoteHost.shapesChanged();   // Connect's screens
  }
  let screenFor = 'output';
  // Puts an output's window on its screen: the one given to it in the panel. The Main Screen with no screen yet goes to the
  // one other screen (the projector), or asks which; with only this screen it stays an ordinary window. An output whose
  // screen isn't connected stays an ordinary window, and says so.
  async function placeFor(f) {
    screenFor = f;
    // Opening the window uses up the click; if Chrome still has to ask for screen access, let the operator press a
    // button for it (a fresh click) instead of failing silently.
    if (!desk() && 'getScreenDetails' in window && await screenPermission() !== 'granted') { showScreenAsk(); return; }
    const d = await getScreens();
    if (d.error) { toast(f === 'output' ? d.error : d.error.replace('the Main Screen window', `the ${outName(f)} window`).replace('onto the projector', 'onto its screen'), 'warn'); return; }
    const map = assignment(d);
    let sc = map[f];
    if (!sc && f === 'output') {
      const others = d.screens.filter(x => x !== d.currentScreen), free = others.filter(x => !OUTS.some(g => map[g] === x));
      if (!others.length) { toast('Only one screen is connected: the Main Screen opened as an ordinary window. Connect the projector (or use “Fullscreen here”).', 'warn', 'screen', 8000); return; }
      if (free.length === 1) sc = free[0];
      else if (!localStorage.getItem(SCREEN_KEY.output)) { showScreenPicker(d); return; }
    }
    if (!sc) {
      toast(`The ${outName(f)}’s screen isn’t connected, so it opened as an ordinary window. Connect that screen, or choose another one under Activate screen ▾.`, 'warn', 'screen-' + f, 9000);
      openPop(); return;
    }
    sendToScreen(sc, d, f);
  }
  function screenName(sc, d) {
    const i = d.screens.indexOf(sc) + 1;
    return (sc.label || `Screen ${i}`) + ` (${sc.width}×${sc.height})`;
  }
  function sendToScreen(sc, d, f) {
    f = f || screenFor;
    localStorage.setItem(SCREEN_KEY[f], screenKey(sc));
    // one output per screen: an output kept for this screen before gives it up
    OUTS.forEach(g => { if (g !== f && localStorage.getItem(SCREEN_KEY[g]) === screenKey(sc)) localStorage.removeItem(SCREEN_KEY[g]); });
    if (!$('#screenPop').hidden) renderPop(true);
    if (f === 'stage') {
      if (desk()) { desk().stageTo(sc.id).then(ok => toast(ok ? `The Stage Screen is on ${screenName(sc, d)}.` : 'Could not move the Stage Screen window.', ok ? '' : 'warn')); return; }
      if (CMStage.move(sc)) toast(`The Stage Screen is on ${screenName(sc, d)}. Click it once to fill the screen.`);
      else toast('Could not move the window. Drag it onto the stage monitor instead.', 'warn');
      return;
    }
    if (f === 'stream') {   // 1.5.0
      applyStreamShape();
      if (desk() && desk().streamTo) { desk().streamTo(sc.id).then(ok => toast(ok ? `The Stream Screen is on ${screenName(sc, d)}.` : 'Could not move the Stream Screen window.', ok ? '' : 'warn')); return; }
      if (CMStream.moveScreen(sc)) toast(`The Stream Screen is on ${screenName(sc, d)}. Click it once to fill the screen.`);
      else toast('Could not move the window. Drag it onto its screen instead.', 'warn');
      return;
    }
    if (desk()) { desk().outputTo(sc.id).then(ok => toast(ok ? `The Main Screen is on ${screenName(sc, d)}.` : 'Could not move the Main Screen window.', ok ? '' : 'warn')); return; }
    if (CMOutput.moveOutput(sc)) toast(`The Main Screen is on ${screenName(sc, d)}. Click it once to fill the screen.`);
    else toast('Could not move the window. Drag it onto the projector screen instead.', 'warn');
  }
  // 1.0.0: Identify, as in the computer's display settings: each screen shows its number from the map, big, for a few
  // seconds. The desktop app puts a window on every screen itself. The website opens a small window on each screen
  // (Chrome / Edge, with screen access); one click opens only one window unless pop-ups are allowed for the site.
  let identWins = [], identTimer = 0;
  function identifyPage(n, label, sub) {
    return `<!doctype html><html><head><meta charset="utf-8"><title>Screen ${n}</title><style>html,body{margin:0;height:100%;background:#111;color:#fff;font-family:'Segoe UI',system-ui,sans-serif;overflow:hidden;user-select:none;cursor:default}` +
      `body{display:flex;flex-direction:column;align-items:center;justify-content:center;border:6px solid #e2b04a;box-sizing:border-box}b{font-size:min(60vh,60vw);line-height:.95;font-weight:700}` +
      `small{font-size:max(13px,4.4vmin);color:#e2b04a;text-align:center;line-height:1.3;padding:0 4vmin}</style></head><body><b>${n}</b><small>${esc(label)}<br>${esc(sub)}</small></body></html>`;
  }
  function closeIdentify() { clearTimeout(identTimer); identWins.forEach(w => { try { w.close(); } catch (e) { /* gone */ } }); identWins = []; }
  async function identifyScreens(d) {
    const list = d.screens.map((sc, i) => ({ n: i + 1, sc, label: sc.label || `Screen ${i + 1}`, sub: `${sc.width}×${sc.height}${sc === d.currentScreen ? ' · this window' : ''}` }));
    if (desk()) {
      if (!desk().identify) { toast('Identify needs a newer desktop app.', 'warn'); return; }
      try { await desk().identify(list.map(x => ({ id: x.sc.id, n: x.n, label: x.label, sub: x.sub }))); } catch (e) { toast('Could not show the screen numbers.', 'warn'); }
      return;
    }
    closeIdentify();
    let blocked = 0;
    for (const x of list) {
      const sc = x.sc, side = Math.round(Math.max(240, Math.min(sc.availWidth, sc.availHeight) * 0.42));
      const left = Math.round(sc.availLeft + (sc.availWidth - side) / 2), top = Math.round(sc.availTop + (sc.availHeight - side) / 2);
      let w = null;
      try { w = window.open('', 'cm-identify-' + x.n, `popup=yes,left=${left},top=${top},width=${side},height=${side}`); } catch (e) { w = null; }
      if (!w) { blocked++; continue; }
      try { w.document.open(); w.document.write(identifyPage(x.n, x.label, x.sub)); w.document.close(); } catch (e) { /* closed meanwhile */ }
      identWins.push(w);
    }
    identTimer = setTimeout(closeIdentify, 3500);
    if (blocked) toast(`The browser showed ${list.length - blocked} of ${list.length} screen numbers. To see them all, allow pop-ups for this site (the icon at the right of the address bar → Always allow), then click Identify again.`, 'warn', 'identify', 9000);
  }
  // 1.4.2: the screen questions are answered in the panel (before 1.4.2: the screen dialog); 1.5.0: one panel for all
  function showScreenAsk() { openPop(); }   // its "Find my screens" button asks (a fresh click)
  function showScreenPicker(d) { openPop('Choose the screen for the Main Screen:'); pop.d = d; pop.ask = false; pop.err = ''; renderPop(true); }

  function openLocal() {
    const box = $('#localOut');
    box.hidden = false;
    if (!localDisplay) { localDisplay = new CMOutput.Display($('#localDisplay'), { animate: true }); localDisplay.onSoundBlocked = soundBlocked; }
    localDisplay.setShape(localShape());   // 1.4.2: as the Main Screen's
    localDisplay.videoMuted = S.videoMuted;
    localDisplay.key = null;
    localDisplay.scale();
    updateOutputs();
    const fs = box.requestFullscreen || box.webkitRequestFullscreen;   // not on iPhones: there the view simply fills the page
    if (fs) { try { const p = fs.call(box); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } }
    // 1.3.0: Fullscreen is on phones too. Android: Back leaves it; an iPhone gets no real full screen, so say how
    if (!S.mirror && !fs && matchMedia('(pointer: coarse)').matches) toast('Double-tap the slide to leave.', '', 'local', 4000);   // iPhone: no real full screen, no Back
    applyShare();   // 1.4.0: the shared picture here too, if Projector is ticked
    if (!S.mirror) frMark('screens');   // 1.5.0 (second round)
    keepAwake(true);   // 1.3.0: a phone showing the slides (mirrored to the TV, a second phone as the remote) must not go to sleep
  }
  function closeLocal() {
    $('#localOut').hidden = true;
    $('#localExit').hidden = true;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      try { const p = exit.call(document); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
    }
    if (S.mirror) endMirror();
    else keepAwake(CMRemoteHost.tvCount > 0);
  }

  /* ---------- Mirror mode: this phone or tablet shows only the slide, for AirPlay / screen mirroring ----------
     Screen mirroring copies the whole screen, so the screen shows just the slide and is controlled by touch:
     tap right = next (carries on into the next schedule item), tap left = back, swipe up = black, hold = leave. */
  let mirrorPopping = false;
  function startMirror() {
    if ($('#connectDialog').open) $('#connectDialog').close();
    S.mirror = true;
    document.body.classList.add('mirroring');
    openLocal();
    keepAwake(true);
    try { history.pushState({ cmMirror: 1 }, ''); } catch (e) { /* ignore */ }   // Android back button leaves mirror mode
  }
  function endMirror() {
    S.mirror = false;
    document.body.classList.remove('mirroring');
    keepAwake(CMRemoteHost.tvCount > 0);
    if (!mirrorPopping && history.state && history.state.cmMirror) { try { history.back(); } catch (e) { /* ignore */ } }
    toast('Mirror mode is off. If the phone is still mirroring, the TV now shows this whole screen.', 'warn', 'mirror', 6000);
  }
  function mirrorStep(d) {
    if (S.live && S.mode !== 'live') { liveStep(0); return; }   // first tap after black / clear just shows the slide again
    if (!S.live) {   // nothing on screen yet: start at the top of the schedule (or with the item in Preview if there's no schedule)
      if (d < 0) return;
      const first = nextPlayable(-1, 1);
      if (first >= 0) goLive(S.schedule[first], 0, first);
      else if (S.preview) goLive(S.preview.item, S.previewSel || 0, -1);
      else toast('Add songs or verses to the Schedule first (or pick one in Preview).', 'warn', 'mirror', 5000);
      return;
    }
    liveStep(d);
  }
  function bindMirror() {
    const el = $('#localOut');
    let start = null, holdTimer = null;
    el.addEventListener('pointerdown', e => {
      if (!S.mirror) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => { start = null; closeLocal(); }, 800);   // press and hold: leave mirror mode
    });
    el.addEventListener('pointermove', e => {
      if (start && e.pointerId === start.id && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14) clearTimeout(holdTimer);
    });
    const end = e => {
      clearTimeout(holdTimer);
      if (!start || e.pointerId !== start.id || !S.mirror) { start = null; return; }
      const dx = e.clientX - start.x, dy = e.clientY - start.y, x0 = start.x;
      start = null;
      if (e.type === 'pointercancel') return;
      if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx)) { if (dy < 0) setMode('black'); return; }   // swipe up: black on / off
      if (Math.abs(dx) > 50) { mirrorStep(dx < 0 ? 1 : -1); return; }                                    // swipe left = next, right = back
      if (Math.abs(dx) < 14 && Math.abs(dy) < 14) mirrorStep(x0 > el.clientWidth / 3 ? 1 : -1);          // tap: right two-thirds = next
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', e => { if (S.mirror) e.preventDefault(); });
    window.addEventListener('popstate', () => { if (S.mirror) { mirrorPopping = true; closeLocal(); mirrorPopping = false; } });
  }

  /* ================= Songs library ================= */
  function indexSong(s) {
    s._t = (s.title + ' ' + (s.artist || '')).toLowerCase();
    s._l = s.sections.map(x => x.lines.join(' ')).join(' ').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, '');
    s._nl = null;   // its lines made searchable, when a lyrics search first needs them (17.5.2)
    return s;
  }
  function sortSongs() { S.songs.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })); }

  // scope: 'all' (title, artist and lyrics), 'title' (the title only) or 'lyrics' (the words only)
  const searchTerms = q => q.replace(/[^\p{L}\p{N}\s']/gu, ' ').split(/\s+/).filter(Boolean);
  function searchSongs(query, scope) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return S.songs;
    scope = scope || 'all';
    const terms = searchTerms(q), phrase = terms.join(' ');
    return S.songs.map(s => {
      let score = 0;
      if (scope !== 'lyrics') {
        const t = scope === 'title' ? s.title.toLowerCase() : s._t;
        if (t.includes(q)) score += t.startsWith(q) ? 12 : 10;
        if (terms.every(w => t.includes(w))) score += 5;
      }
      if (scope !== 'title') {
        if (phrase && s._l.includes(phrase)) score += 3;
        else if (terms.length && terms.every(w => s._l.includes(w))) score += 1;
      }
      return [score, s];
    }).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  }
  // The lyric line that matches a search best (shown instead of the first line while searching the words).
  // 17.5.2: each song's lines are made searchable once (s._nl), not again for every song on every key.
  function matchingLine(s, query, terms) {
    terms = terms || searchTerms(String(query || '').toLowerCase());
    const phrase = terms.join(' ');
    if (!terms.length) return '';
    if (!s._nl) { s._nl = []; for (const sec of s.sections) for (const l of sec.lines) s._nl.push([l, l.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, '')]); }
    let best = '', bestN = 0;
    for (const [l, n] of s._nl) {
      if (n.includes(phrase)) return l;
      let k = 0;
      for (const w of terms) if (n.includes(w)) k++;
      if (k > bestN) { bestN = k; best = l; }
    }
    return best;
  }
  // Marks the search words in a text. 17.5.2: termMarker makes the marker once for a whole list (it was made twice a row).
  function termMarker(query) {
    const ws = searchTerms(String(query || '').toLowerCase()).filter(w => w.length > 1).sort((x, y) => y.length - x.length);
    if (!ws.length) return text => esc(text);
    const re = new RegExp('(' + ws.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'giu');
    return text => String(text).split(re).map((part, i) => (i % 2 ? `<mark>${esc(part)}</mark>` : esc(part))).join('');
  }
  const songScope = {
    get v() { try { const v = localStorage.getItem('cm-song-scope'); return ['all', 'title', 'lyrics'].includes(v) ? v : 'all'; } catch (e) { return 'all'; } },
    set v(x) { try { localStorage.setItem('cm-song-scope', x); } catch (e) { /* ignore */ } }
  };

  // Is Google sign-in set up on this device? (website: js/config.js; desktop app: the one-time setup in Settings)
  const googleReady = () => (window.cmDesktop && window.cmDesktop.isDesktop) ? !!(S.deskCfg && S.deskCfg.hasClient) : CMDrive.configured;
  // What the Songs panel says when there are no songs on this device yet.
  function emptySongsHTML() {
    const f = S.folder;
    const pc = !CMLocal.available || (f && f.status === 'connected' && !f.offline) ? ''
      : CMLocal.connected ? (CMLocal.count ? '' : `<span class="muted">The library folder on this computer (${esc(CMLocal.label)}) is still empty: ${S.cloud ? 'it fills by itself with the next sync' : 'sign in once to fill it'}.</span>`)
      : CMLocal.needsPermission ? `<button class="btn" data-act="pcallow">Use the library folder “${esc(CMLocal.label)}”</button><span class="muted">The browser asks for your OK again, then the library loads from this computer.</span>`
      : `<button class="btn" data-act="pcfolder">Use the library folder on this computer…</button><span class="muted">Already downloaded on this computer (the desktop app or Chrome/Edge)? Load it from there instead of downloading it again.</span>`;
    const setup = googleReady() ? '' : (window.cmDesktop ? '<span class="muted">Google isn’t set up on this computer yet: paste your WorshipLink website’s address in Settings → Library (WorshipLink Setup Guide) — or use WorshipLink on this computer only (Offline mode, Settings → Library).</span>'
      : '<span class="muted">First set the Google client ID in js/config.js (USER-GUIDE.md → Google Drive).</span>');
    if (S.localLoading) return '<div class="empty big">Loading the library from the folder on this computer…</div>';
    if (cloudMissing()) return '<div class="empty big">The library on Cloudflare isn’t set up yet.<span class="muted">This website’s database isn’t linked yet. <b>Settings → Library</b> says what to do.</span></div>';
    if (S.cloud && f && !offlineMode()) {   // 1.5.0: the library on Cloudflare
      if (f.notReady) return '<div class="empty big">The library on Cloudflare isn’t set up yet.<span class="muted">On the church computer: WorshipLink desktop app → Settings → Library → Set up syncing… → Cloudflare.</span></div>';
      if (f.status !== 'connected') return '<div class="empty big">The library is closed without the church password.<button class="btn primary" data-act="signin">Enter password</button></div>';
    }
    if (!f) return `<div class="empty big">The song library is kept in Google Drive.
      <button class="btn primary" data-act="signin">Sign in with Google</button>${setup}
      <span class="muted">Use the church’s Google account. This device then keeps a copy for offline use.</span>${pc}</div>`;
    if (f.status !== 'connected') return `<div class="empty big">Sign in to Google to load the song library.
      <button class="btn primary" data-act="signin">Sign in with Google</button>${setup}${pc}</div>`;
    if (f.offline && pc) return `<div class="empty big">No internet, and this device has no saved copy of the library yet.${pc}</div>`;
    if (f.offline) return '<div class="empty big">No internet, and this device has no saved copy of the library yet.<span class="muted">Connect to the internet; the library then downloads by itself.</span></div>';
    if (S.folderBusy || !S.folderSig) return `<div class="empty big">Loading the library from ${libWord()}…</div>`;
    return `<div class="empty big">No songs ${libIn()} yet.
      ${S.siteLib && S.siteLib.songs ? `<button class="btn primary" data-act="migrate">Copy the web app’s library ${libInto()}</button>
      <span class="muted">${S.siteLib.songs} songs, ${S.siteLib.bibles} Bibles and ${S.siteLib.backgrounds} backgrounds from the old library folder.</span>` : ''}
      <button class="btn ${S.siteLib && S.siteLib.songs ? '' : 'primary'}" data-act="libimport">Import a library folder…</button>
      <span class="muted">${offlineMode() ? 'Add songs with <b>New song</b>, or import them. Have a library in folders already? Choose the folder that contains <b>Songs</b>, <b>Bibles</b> and/or <b>Backgrounds</b>: they are added in one go.'
        : 'First time? Choose the folder that contains <b>Songs</b>, <b>Bibles</b> and/or <b>Backgrounds</b>: they all go ' + libInto() + ' in one go.'}</span>
      <button class="btn" data-act="import">Import songs (.zip or .txt)</button>
      <span class="muted">Files named “Title -by- Artist.txt” with [Verse] / [Chorus] sections.</span></div>`;
  }

  // 17.5.2: a long list shows its first rows at once, so typing in the search stays quick.
  // 1.0.1: the rest is drawn as it is scrolled to (150 rows at a time), not all of it a moment later: a library of
  // 3,000 songs no longer puts 3,000 rows in the page at every start and at every key typed. A spacer under the rows
  // drawn keeps the scroll bar as long as the whole list. Drawn again for the same search (a song saved, a sync), the
  // list stays where it was scrolled to; a new search starts at the top.
  const SONG_FIRST = 60, SONG_MORE = 150;
  let songGen = 0, songMore = null, songKey = null, songTop = 0, songRowH = 39;   // (songTop: how far the list is scrolled, kept by its scroll event so drawing never has to ask the page)
  function renderSongs() {
    if (!S.preview && $('#firstRun')) setTimeout(() => { if (!S.preview && $('#firstRun')) renderPreview(); }, 0);   // 1.5.0 (second round): its counts
    const gen = ++songGen;
    const scope = songScope.v, q = S.songQuery.trim();
    const list = searchSongs(q, scope);
    $('#songCount').textContent = S.songs.length || '';
    const box = $('#songList');
    const key = scope + '\n' + q, keep = key === songKey ? songTop : 0;
    songKey = key; songMore = null;
    const place = () => { if (keep > 0) box.scrollTop = keep; else if (songTop > 0) box.scrollTop = 0; songTop = keep; };
    // While searching the words, the third column shows the line that matched instead of the first line.
    const words = !!q && scope !== 'title';
    $('#songCol3').textContent = words ? 'Matching line' : 'First line';
    box.classList.toggle('lyrics', words);
    if (!S.songs.length) { box.innerHTML = emptySongsHTML(); songTop = 0; return; }
    if (!list.length) { box.innerHTML = `<div class="empty">No songs match${scope === 'title' ? ' in the titles' : scope === 'lyrics' ? ' in the lyrics' : ''}.</div>`; songTop = 0; return; }
    const sel = S.preview && S.preview.item.type === 'song' ? S.preview.item.songId : null;
    const mark = termMarker(q), terms = searchTerms(q.toLowerCase());
    const row = s => {
      const first = (s.sections[0] && s.sections[0].lines[0]) || '';
      const hit = words ? matchingLine(s, q, terms) : '';
      const third = hit ? mark(hit) : esc(first);
      return `<div class="song-row ${s.id === sel ? 'is-sel' : ''}" data-id="${s.id}" draggable="true" tabindex="0">
        <span class="t" data-artist="${esc(s.artist || '')}">${scope !== 'lyrics' && q ? mark(s.title) : esc(s.title)}</span><span class="a">${esc(s.artist || '')}</span><span class="f">${third}</span>
        <span class="acts"><button class="mini" data-add="${s.id}" title="Add to schedule"><svg class="ic"><use href="#i-plus"/></svg></button></span></div>`;
    };
    // as far as it was scrolled (a row is never lower than about 30 px), in whole steps
    let at = Math.min(list.length, SONG_FIRST + (keep > 0 ? Math.ceil((keep + box.clientHeight) / 30 / SONG_MORE) * SONG_MORE : 0));
    box.innerHTML = list.slice(0, at).map(row).join('');
    if (at >= list.length) { place(); return; }
    const pad = document.createElement('div'); pad.className = 'song-pad'; pad.setAttribute('aria-hidden', 'true');
    pad.style.height = Math.round((list.length - at) * songRowH) + 'px';   // the rows still to come, at the height rows had last time
    box.appendChild(pad);
    // … and at the height of the rows drawn now, once the page has laid them out
    const size = () => { const h = at ? (pad.offsetTop - box.firstElementChild.offsetTop) / at : 0; if (h > 8) songRowH = h; pad.style.height = Math.round((list.length - at) * songRowH) + 'px'; };
    const more = songMore = () => {
      if (gen !== songGen || !pad.isConnected || !box.clientHeight) return;   // (a hidden tab draws nothing: switchTab asks again)
      size();
      let turns = 0;
      while (at < list.length && pad.offsetTop - box.firstElementChild.offsetTop < box.scrollTop + box.clientHeight + 900 && turns++ < 400) {
        pad.insertAdjacentHTML('beforebegin', list.slice(at, at + SONG_MORE).map(row).join(''));
        at = Math.min(list.length, at + SONG_MORE);
        if (at >= list.length) { pad.remove(); if (songMore === more) songMore = null; return; }
        size();
      }
    };
    place();
    // scrolled: the rows there are needed now; otherwise the first 60 cover the view, and it is measured at the next
    // frame (asking the page for sizes here would make it lay everything out in the middle of a start or a sync)
    if (keep > 0) more(); else requestAnimationFrame(more);
  }
  // more rows as the list is scrolled, made taller, or shown again
  function songListInit() {
    const box = $('#songList'), more = () => { if (songMore) songMore(); };
    box.addEventListener('scroll', () => { songTop = box.scrollTop; more(); }, { passive: true });
    window.addEventListener('resize', more);
    if (window.ResizeObserver) new ResizeObserver(more).observe(box);
  }

  async function saveSong(song) {
    if (!editable()) throw new Error(`read-only — ${S.cloud && !offlineMode() ? 'enter the church password' : 'sign in'} and be online to save changes`);
    if (inFolder()) {
      const old = S.songMap.get(song.id);
      const used = new Set(S.songs.filter(x => x.id !== song.id).map(x => (x.file || '').toLowerCase()));
      const saved = await LIB().writeSong({ ...song, file: old ? old.file : undefined }, used);
      if (old && old.id !== saved.id) {
        S.songMap.delete(old.id); S.songs = S.songs.filter(x => x.id !== old.id);
        let hit = false;
        S.schedule.forEach(it => { if (it.songId === old.id) { it.songId = saved.id; it.title = saved.title; it.artist = saved.artist; hit = true; } });
        if (hit) scheduleEdited();
      }
      song = saved;
    }
    indexSong(song);
    const { _t, _l, ...plain } = song;
    if (!inFolder()) await CMStore.put('songs', plain);
    if (!S.songMap.has(song.id)) S.songs.push(song);
    else S.songs[S.songs.findIndex(x => x.id === song.id)] = song;
    S.songMap.set(song.id, song);
    sortSongs();
    return song;
  }

  // 1.5.0: opts.job: the progress card of a bigger job this is part of (else one of its own, if it takes a while)
  async function importSongFiles(entries, opts) {
    if (!canEdit()) return { added: 0, updated: 0, skipped: entries.length };
    // entries: [{ name, text }]
    const byKey = new Map(S.songs.map(s => [CMSongs.key(s), s]));
    let added = 0, updated = 0, skipped = 0;
    const toSave = [];
    if (inFolder()) {
      const used = new Set(S.songs.map(x => (x.file || '').toLowerCase()));
      // One entry per song: if the import contains the same song twice, the last copy wins.
      const unique = new Map();
      for (const e of entries) {
        const song = CMSongs.fromFile(e.name, e.text);
        if (!song.sections.length || !song.title) { skipped++; continue; }
        unique.set(CMSongs.key(song), song);
      }
      const dupes = entries.length - skipped - unique.size;
      // Reserve every file name up front so parallel uploads never collide.
      const jobs = [];
      for (const [k, song] of unique) {
        const existing = byKey.get(k);
        let file = existing && existing.file;
        if (!file) {
          file = CMSongs.toFilename(song);
          const base = file.replace(/\.txt$/i, '');
          let n = 2;
          while (used.has(file.toLowerCase())) file = `${base} (${n++}).txt`;
        }
        used.add(file.toLowerCase());
        jobs.push({ song, file, existing: !!existing });
      }
      const total = jobs.length, failed = [];
      let done = 0, next = 0, stopped = false;
      const parent = opts && opts.job;
      const job = !total ? null : parent || startJob({ title: `Importing ${total} ${total === 1 ? 'song' : 'songs'}`, sub: `Saving ${libTo()}`, label: 'Song import' });
      const progress = () => job && job.set({ done, total, unit: total === 1 ? 'song' : 'songs', detail: parent ? 'Songs' : '', bytes: 0, totalBytes: 0 });
      if (total) progress();
      await Promise.all(Array.from({ length: Math.min(4, total) }, async () => {
        while (next < jobs.length && !stopped) {
          const j = jobs[next++];
          const own = j.file.toLowerCase();
          try {
            await LIB().writeSong({ ...j.song, file: j.file }, { has: n => n !== own && used.has(n) });
            j.existing ? updated++ : added++;
          } catch (err) {
            if (err.name === 'AuthError' || err.name === 'NotAllowedError') stopped = true;
            failed.push(`${j.song.title}: ${err.message}`);
          }
          done++;
          progress();
        }
      }));
      if (failed.length) console.warn('Songs that could not be saved:\n' + failed.join('\n'));
      if (job) job.set({ detail: parent ? 'Songs: reading the library again…' : 'Reading the library again…' });
      while (S.folderBusy) await new Promise(r => setTimeout(r, 300));   // let a background sync finish first
      try { await folderLoad(true); } finally { if (job && !parent) job.end(); }   // the message after it says how it went
      return { added, updated, skipped, dupes, failed, stopped, notSaved: total - added - updated };
    }
    for (const e of entries) {
      const song = CMSongs.fromFile(e.name, e.text);
      if (!song.sections.length || !song.title) { skipped++; continue; }
      const existing = byKey.get(CMSongs.key(song));
      song.id = existing ? existing.id : uid('s');
      existing ? updated++ : added++;
      indexSong(song);
      byKey.set(CMSongs.key(song), song);
      toSave.push(song);
    }
    await CMStore.putMany('songs', toSave.map(({ _t, _l, ...p }) => p));
    for (const s of toSave) {
      if (S.songMap.has(s.id)) S.songs[S.songs.findIndex(x => x.id === s.id)] = s; else S.songs.push(s);
      S.songMap.set(s.id, s);
    }
    sortSongs(); renderSongs();
    if (S.preview && S.preview.item.type === 'song') setPreview(S.preview.item, S.preview.schedIndex);
    return { added, updated, skipped };
  }

  async function exportSongs() {
    if (!S.songs.length) { toast('No songs to export', 'warn'); return; }
    const used = new Set();
    const files = S.songs.map(s => {
      let name = CMSongs.toFilename(s), n = 2;
      while (used.has(name.toLowerCase())) name = CMSongs.toFilename(s).replace(/\.txt$/, ` (${n++}).txt`);
      used.add(name.toLowerCase());
      return { name, data: CMSongs.toText(s, name) };
    });
    download('songs.zip', CMZip.writeZip(files));
  }

  /* ---- Song editor ---- */
  function openSongEditor(id) {
    const s = id ? S.songMap.get(id) : null;
    S.editingSongId = s ? s.id : null;
    $('#songDlgTitle').textContent = s ? 'Edit song' : 'New song';
    $('#sTitle').value = s ? s.title : '';
    $('#sArtist').value = s ? s.artist || '' : '';
    $('#sKey').value = s ? s.key || '' : '';
    $('#sCcli').value = s ? s.ccli || '' : '';
    $('#sLyrics').value = s ? CMSongs.toLyrics(s).replace(/\r\n/g, '\n').trim() : '[Verse]\n\n\n[Chorus]\n';
    $('#sDelete').hidden = !s || onSite();
    $('#sSave').textContent = onSite() ? 'Download song file' : 'Save song';
    updateSongInfo();
    $('#songDialog').showModal();
    $('#sTitle').focus();
  }
  function updateSongInfo() {
    const p = CMSongs.parseText($('#sLyrics').value);
    const slides = CMSongs.toSlides({ sections: p.sections }, S.settings.linesPerSlide).length, n = CMSongs.sectionCount(p.sections);
    $('#sInfo').textContent = `${n} section${n === 1 ? '' : 's'} · ${slides} slide${slides === 1 ? '' : 's'} at ${S.settings.linesPerSlide} lines per slide. Put each section under a header like [Verse], [Chorus] or [Bridge 2]; a blank line starts the next slide.`;
  }

  /* ================= Bibles ================= */
  const byAbbr = (a, b) => String(a.abbr || '').localeCompare(String(b.abbr || ''), 'en', { sensitivity: 'base', numeric: true });
  // 1.4.2: Settings → Bible — which Bibles are in use (ticked) and each one's language. Unticked Bibles leave the
  // translation lists (and aren't loaded); the lists are grouped by language. Shared by every device (settings.json).
  const bibleInUse = id => !(Array.isArray(S.settings.bibleOff) && S.settings.bibleOff.includes(id));
  // Without a language typed in Settings: the one the Bible's file names (CMBible), or a well-known translation's
  const LANG_BY_ABBR = {
    English: 'KJV KJV2 KJV* AKJV NKJV NIV NIRV NLT ESV NASB NASB95 LSB AMP AMPC MSG CSB HCSB NRSV NRSVUE RSV ASV WEB YLT NET GNT GNB NCV CEV ERV BSB TLB GW ISV LEB NABRE TPT BBE DARBY DRA GNV WBT NLV NKJ',
    Tagalog: 'ADB MBB ASND ABTAG ABTAG01 ABTAG2001 TLAB SND', Filipino: 'FSV'
  };
  const langOfAbbr = a => { const k = String(a || '').toUpperCase(); for (const [lang, list] of Object.entries(LANG_BY_ABBR)) if (list.split(' ').includes(k)) return lang; return ''; };
  function bibleLang(id) {
    const typed = S.settings.bibleLang && typeof S.settings.bibleLang === 'object' ? String(S.settings.bibleLang[id] || '').trim() : '';
    if (typed) return typed;
    const b = S.bibles.get(id), slot = SLOTS.find(s => s.id === id);
    return (b && b.lang) || langOfAbbr(b ? b.abbr : slot && slot.abbr) || 'Other';
  }
  // all: every Bible in the library (Settings → Bible); otherwise only the ones in use (the translation lists)
  function bibleOptions(all) {
    const ids = [...SLOTS.map(s => s.id), ...[...S.bibles.keys()].filter(id => !SLOTS.some(s => s.id === id))];
    return ids.map(id => {
      const b = S.bibles.get(id), slot = SLOTS.find(s => s.id === id);
      return { id, abbr: b ? b.abbr : slot.abbr, name: b ? b.name : slot.name, loaded: !!b, builtin: b && b.builtin, slot: !!slot, use: bibleInUse(id), lang: bibleLang(id) };
    }).filter(o => o.loaded && (all || o.use))   // only list translations that have actually been imported (and, 1.4.2, are in use)
      .sort(byAbbr);           // 1.0.0: in alphabetical order (AMP, ESV, KJV, MSG, NIV …)
  }
  // 1.4.2: <optgroup>s by language (alphabetical; "Other" last), each with its Bibles in alphabetical order
  function groupedOptions(list, sel) {
    const groups = new Map();
    list.forEach(o => { const k = o.lang.toLowerCase(); if (!groups.has(k)) groups.set(k, { label: o.lang, list: [] }); groups.get(k).list.push(o); });
    return [...groups.values()].sort((a, b) => (a.label === 'Other') - (b.label === 'Other') || a.label.localeCompare(b.label))
      .map(g => `<optgroup label="${esc(g.label)}">` + g.list.map(o => `<option value="${o.id}" ${o.id === sel ? 'selected' : ''}>${esc(o.abbr)}</option>`).join('') + '</optgroup>').join('');
  }
  // The translation chosen must be one in use: otherwise the first one in use (KJV when there is nothing else)
  function keepBibleInUse() {
    const list = bibleOptions();
    if (list.length && !list.some(o => o.id === S.bibleId)) { S.bibleId = list[0].id; saveUI(); }
    if (S.bibleId2 && !list.some(o => o.id === S.bibleId2)) { S.bibleId2 = ''; saveUI(); }
  }

  function renderBibleSelect() {
    keepBibleInUse();
    $('#bibleSelect').innerHTML = groupedOptions(bibleOptions(), S.bibleId);
    renderBible2Select();
    renderSlots();
  }
  // A second translation beside the first (17.5): only translations that number every verse on its own.
  function renderBible2Select() {
    const sel = $('#bible2Select'), main = currentBible();
    const can = pairable(main);
    const others = can ? bibleOptions().filter(o => o.id !== (main && main.id) && pairable(S.bibles.get(o.id))) : [];
    const want = S.tithes ? 'tithes' : others.some(o => o.id === S.bibleId2) ? S.bibleId2 : '';
    sel.innerHTML = '<option value="">None</option>' +
      groupedOptions(others, want) +
      `<option disabled>──────</option><option value="tithes" ${want === 'tithes' ? 'selected' : ''}>Tithes</option>`;
    sel.disabled = !main;
    sel.title = S.tithes ? 'Tithes: the online tithes details (Settings → Tithes) on the left, the verse on the right — on the Main Screen and the TVs (the Stage shows the verse only). Back to None when you leave Scripture or show something else.'
      : !main ? '' : !can ? `${main.abbr} runs verses together, so it can’t be shown beside another translation (Tithes still works).`
      : !others.length ? 'Add (or tick) another translation in Settings → Bible to show two side by side — or choose Tithes.'
      : 'Second translation side by side (one verse per slide; only translations that number every verse — not MSG), or Tithes.';
    sel.classList.toggle('on', !!want && !S.tithes);
    sel.classList.toggle('tithes', !!S.tithes);
  }
  // The Tithes choice is for the moment only (17.5): it goes back to None when Scripture is left or something else goes live.
  function clearTithes() {
    if (!S.tithes) return;
    S.tithes = false;
    renderBible2Select();
  }
  const bible2Id = () => { const main = currentBible(), b2 = S.bibles.get(S.bibleId2); return main && b2 && b2 !== main && pairable(main) && pairable(b2) ? b2.id : ''; };

  // 1.4.2: Settings → Bible, a table: Use (ticked: in the translation lists), abbreviation, description, language
  // (typed over to change it), Remove (Bibles added to the library; KJV is built in)
  function renderSlots() {
    const ro = !editable(), tb = $('#bibleSlots');
    if (!tb) return;
    const all = bibleOptions(true), inUse = all.filter(o => o.use).length;
    const focus = document.activeElement && tb.contains(document.activeElement) && document.activeElement.dataset.bibleLang;
    if (focus) return;   // someone is typing a language: the table waits
    tb.innerHTML = all.map(o => {
      const b = S.bibles.get(o.id);
      const count = !b ? 0 : b._parked ? (b._verses || 0) : b.books.reduce((s, bk) => s + bk.chapters.reduce((x, c) => x + c.verses.length, 0), 0);
      const last = o.use && inUse === 1;
      return `<tr data-id="${esc(o.id)}" class="${o.use ? '' : 'off'}">
        <td class="b-use"><input type="checkbox" data-bible-use="${esc(o.id)}" ${o.use ? 'checked' : ''} ${ro || last ? 'disabled' : ''} aria-label="Use ${esc(o.abbr)}" title="${last ? 'At least one Bible stays in use' : o.use ? 'In use: untick to leave it out of the translation lists' : 'Not in use: tick to show it in the translation lists'}"></td>
        <th scope="row" class="b-abbr">${esc(o.abbr)}</th>
        <td>${esc(o.name)}<small>${o.builtin ? 'Built in · public domain' : count.toLocaleString() + ' verses · ' + esc((b && b.file) || '')}</small></td>
        <td class="b-lang"><input data-bible-lang="${esc(o.id)}" value="${esc(o.lang)}" list="bibleLangs" maxlength="30" autocomplete="off" aria-label="Language of ${esc(o.abbr)}" ${ro ? 'disabled' : ''}></td>
        <td class="b-act">${o.builtin || !b || !b.file ? '<span class="muted">Built in</span>' : `<button type="button" class="btn sm ghost danger" data-bible-del="${esc(o.id)}" ${ro ? 'disabled' : ''}>Remove</button>`}</td>
      </tr>`;
    }).join('');
    // the languages typed so far (and a few usual ones), offered while typing
    const langs = [...new Set(all.map(o => o.lang).concat(['English', 'Tagalog', 'Filipino', 'Samoan', 'Tongan', 'Māori', 'Spanish', 'Korean', 'Chinese']))].filter(x => x !== 'Other');
    const dl = $('#bibleLangs'); if (dl) dl.innerHTML = langs.map(x => `<option value="${esc(x)}"></option>`).join('');
  }
  function setBibleUse(id, on) {
    if (!canEdit()) { renderSlots(); return; }
    const off = new Set(Array.isArray(S.settings.bibleOff) ? S.settings.bibleOff : []);
    if (on) off.delete(id); else off.add(id);
    if (!on && !bibleOptions().some(o => o.id !== id)) { toast('At least one Bible stays in use.', 'warn', 'bibleuse'); renderSlots(); return; }
    S.settings.bibleOff = [...off];
    saveSettings(); renderBibleSelect(); parkSoon();
    if (S.tab === 'bible') renderScripture();
    const b = S.bibles.get(id);
    toast(`${b ? b.abbr : id} ${on ? 'is in the translation lists again' : 'is left out of the translation lists (and not loaded)'}`, '', 'bibleuse', 3500);
  }
  function setBibleLang(id, lang) {
    if (!canEdit()) { renderSlots(); return; }
    lang = String(lang || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    const map = { ...(S.settings.bibleLang && typeof S.settings.bibleLang === 'object' ? S.settings.bibleLang : {}) };
    const auto = (() => { const b = S.bibles.get(id), slot = SLOTS.find(s => s.id === id); return (b && b.lang) || langOfAbbr(b ? b.abbr : slot && slot.abbr) || 'Other'; })();
    if (!lang || lang === auto) delete map[id]; else map[id] = lang;
    S.settings.bibleLang = map;
    saveSettings(); renderBibleSelect();
  }

  function assignBibleId(b, slotId) {
    const slot = slotId ? SLOTS.find(s => s.id === slotId) : SLOTS.find(s => s.id !== 'kjv' && s.abbr === b.abbr);
    if (slot && slot.id !== 'kjv') {
      b.id = slot.id; b.abbr = slot.abbr;
      if (!CMBible.guessAbbr(b.name)) b.name = slot.name;
    } else if (b.abbr === 'KJV' || b.id === 'kjv') { b.id = 'kjv-imported'; b.abbr = 'KJV*'; }
    else b.id = b.abbr.toLowerCase();
    return b;
  }

  // Add Bibles to Google Drive. The file name becomes the short name (NIV.xml → NIV); otherwise the app asks for one.
  async function importBibleFiles(list, opts) {
    if (!canEdit()) return;
    const keep = !!(opts && opts.skipExisting);   // folder import: leave Bibles that are already in Drive alone
    let added = 0;
    for (const f of list) {
      try {
        let bytes = f.bytes;
        if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
        const parsed = CMBible.parseBibleXml(bytes, f.name.replace(/\.gz$/i, ''));
        const base = f.name.split('/').pop().replace(/\.xml(\.gz)?$/i, '');
        let abbr = /^[A-Za-z0-9-]{1,10}$/.test(base) ? base.toUpperCase() : '';
        if (!abbr) {
          const ans = await askText('Add a Bible translation', `Short name for “${parsed.name}” (${parsed.verseCount.toLocaleString()} verses), shown in the translation list — e.g. ESV, NASB, TAG:`, parsed.abbr, 'Add');
          if (ans === null) continue;
          abbr = ans.trim().replace(/[^A-Za-z0-9-]/g, '').toUpperCase().slice(0, 10) || parsed.abbr;
        }
        if (abbr === 'KJV') abbr = 'KJV2';   // the built-in KJV keeps its name
        const old = [...S.bibles.values()].find(x => x.file && x.abbr === abbr);
        if (old && keep) continue;
        if (old && !confirm(`${abbr} is already in the library. Replace it with this file?`)) continue;
        const written = await LIB().writeBible(abbr + '.xml', bytes);
        if (old && old.file !== written) await LIB().deleteBible(old.file);
        added++;
        toast(`Added ${abbr} (${parsed.verseCount.toLocaleString()} verses) ${libTo()}`, '', 'bibleadd');
      } catch (err) { toast(`${f.name}: ${err.message}`, 'warn'); if (opts && opts.report) opts.report.problems++; }
    }
    if (added) await libraryReload();
  }

  /* ================= Scripture panel ================= */
  function renderScripture() {
    const bible = currentBible();
    if (!bible) { $('#bookList').innerHTML = ''; $('#chapterList').innerHTML = ''; $('#passage').innerHTML = '<div class="empty">No Bible loaded.</div>'; return; }
    if (bible._parked) { $('#passage').innerHTML = `<div class="empty">Opening ${esc(bible.abbr)}…</div>`; wakeBible(bible); return; }   // 1.4.0
    const nav = S.nav;
    if (!bible.books.some(b => b.n === nav.book)) nav.book = bible.books[0].n;
    classicRef.sync();   // 17.7: the Classic boxes follow the open passage
    const book = bible.books.find(b => b.n === nav.book);
    if (!book.chapters.some(c => c.n === nav.chapter)) nav.chapter = book.chapters[0].n;

    const ot = bible.books.filter(b => b.n <= 39), nt = bible.books.filter(b => b.n > 39);
    const bookBtn = b => `<button class="${b.n === nav.book ? 'on' : ''}" data-book="${b.n}">${esc(b.name)}</button>`;
    $('#bookList').innerHTML = (ot.length ? '<h5>Old Testament</h5>' + ot.map(bookBtn).join('') : '') +
      (nt.length ? '<h5>New Testament</h5>' + nt.map(bookBtn).join('') : '');
    $('#chapterList').innerHTML = `<h5>${esc(book.name)}</h5><div class="ch-grid">` +
      book.chapters.map(c => `<button class="${c.n === nav.chapter ? 'on' : ''}" data-ch="${c.n}">${c.n}</button>`).join('') + '</div>';
    const ob = $('#bookList .on'); if (ob) ob.scrollIntoView({ block: 'nearest' });
    if (S.searchResults) renderSearchResults(); else renderPassage();
    renderBibleHistory();
  }

  function renderPassage() {
    const bible = currentBible();
    const book = bible.books.find(b => b.n === S.nav.book);
    const ch = book.chapters.find(c => c.n === S.nav.chapter);
    const { from, to } = S.nav;
    // (17.5.2: a verse's full text shows on hover — its title is set when the mouse comes, not written twice for every verse)
    const html = ch.verses.map(v => `<div class="vs ${from && v.n >= from && v.n <= to ? 'sel' : ''}" data-v="${v.n}" draggable="true"><span class="vn">${v.n}</span><span class="vt">${esc(v.t)}</span></div>`).join('');
    // 17.7.2: no heading over the chapter (the book list and the boxes already say where you are); the head only
    // carries the History button on narrow screens
    $('#passage').innerHTML = `<div class="passage-head chap-head"><button type="button" class="btn sm ghost hist-btn" data-act="open-hist">History</button></div><div class="verse-list">${html}</div>`;
    const first = $('#passage .vs.sel');
    if (first) first.scrollIntoView({ block: 'center' }); else $('#passage').scrollTop = 0;
  }

  function renderSearchResults() {
    const r = S.searchResults;
    // 17.5.2: one pattern for all the words, made once (it was made again for every word of every result)
    const words = r.terms.filter(Boolean).sort((x, y) => y.length - x.length);
    const re = words.length ? new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi') : null;
    const hl = t => (re ? String(t).split(re).map((part, i) => (i % 2 ? `<mark>${esc(part)}</mark>` : esc(part))).join('') : esc(t));
    $('#passage').innerHTML = `<div class="passage-head"><h4>${r.total.toLocaleString()} result${r.total === 1 ? '' : 's'} for “${esc(r.query.replace(/^"|"$/g, ''))}”</h4>
      <button class="btn sm ghost" data-act="close-search">Back to chapter</button></div>` +
      (r.total > r.results.length ? `<p class="muted">Showing the first ${r.results.length}.</p>` : '') +
      r.results.map(x => `<button class="result" data-rb="${x.book.n}" data-rc="${x.chapter.n}" data-rv="${x.verse.n}">
        <b>${esc(x.book.name)} ${x.chapter.n}:${x.verse.n}</b> ${hl(x.verse.t)}</button>`).join('');
    $('#passage').scrollTop = 0;
  }

  function bibleItemFromNav() {
    const bible = currentBible();
    if (!bible) return null;
    const it = { type: 'bible', bibleId: bible.id, book: S.nav.book, chapter: S.nav.chapter, from: S.nav.from || 0, to: S.nav.to || 0 };
    if (S.tithes) { it.tithes = true; return it; }
    const b2 = bible2Id();
    if (b2) it.bibleId2 = b2;
    return it;
  }

  /* ---- History (17.5; 100 since 17.5.1): the last 100 passages shown on this computer, newest first ---- */
  const HIST_KEY = 'cm-bible-history', HIST_MAX = 100;
  const histKey = h => [h.bibleId, h.bibleId2 || '', h.book, h.chapter, h.from || 0, h.to || 0].join('|');
  function bibleHistory() {
    try { const v = JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); return Array.isArray(v) ? v.filter(h => h && h.bibleId && h.book) : []; } catch (e) { return []; }
  }
  function saveBibleHistory(list) { try { localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, HIST_MAX))); } catch (e) { /* full: ignore */ } }
  function copyHistRef(btn) {
    const h = bibleHistory()[+btn.dataset.histCopy];
    if (!h) return;
    const ref = histText(h).label;
    const done = () => {
      btn.classList.add('done');
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>';
      toast(`Copied “${ref}”`, '', 'histcopy', 1800);
      setTimeout(() => { const b = $('#bibleHist'); if (b) { b._html = ''; } const p = $('#passage .hist-in-passage'); if (p) p._html = ''; renderBibleHistory(); }, 1500);
    };
    const fallback = () => {
      const ta = document.createElement('textarea'); ta.value = ref; ta.style.cssText = 'position:fixed;left:-999px;top:0'; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ } ta.remove();
      if (ok) done(); else toast('Could not copy — the reference is ' + ref, 'warn');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ref).then(done, fallback); else fallback();
  }
  function noteBibleHistory(item) {
    const h = { bibleId: item.bibleId, bibleId2: item.bibleId2 || '', book: item.book, chapter: item.chapter, from: item.from || 0, to: item.to || 0, at: Date.now() };
    const k = histKey(h);
    saveBibleHistory([h, ...bibleHistory().filter(x => histKey(x) !== k)]);
    renderBibleHistory();
  }
  const histItem = h => {
    const it = { type: 'bible', bibleId: h.bibleId, book: h.book, chapter: h.chapter, from: h.from || 0, to: h.to || 0 };
    if (h.bibleId2) it.bibleId2 = h.bibleId2;
    return it;
  };
  // The passage's text for the list: its first verses (the full text shows on hover).
  function histText(h) {
    const b = S.bibles.get(h.bibleId), bk = b && b.books.find(x => x.n === h.book), ch = bk && bk.chapters.find(c => c.n === h.chapter);
    if (!ch) return { label: CMBible.refLabel(CMBible.standardName(h.book), h.chapter, h.from, h.to), abbr: String(h.bibleId).toUpperCase(), text: '(translation not loaded)' };
    const vs = ch.verses.filter(v => !h.from || (v.n >= h.from && v.n <= (h.to || h.from)));
    const b2 = h.bibleId2 && S.bibles.get(h.bibleId2);
    return { label: CMBible.refLabel(bk.name, ch.n, h.from, h.to), abbr: b.abbr + (b2 ? ' · ' + b2.abbr : ''), text: vs.map(v => v.t).join(' ') };
  }
  // 17.5.2: the formats are made once (100 history entries made 200 of them on every redraw)
  const HIST_TIME = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  const HIST_DAY = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
  function histWhen(t) {
    const d = new Date(t), now = new Date();
    const time = HIST_TIME.format(d);
    return d.toDateString() === now.toDateString() ? time : HIST_DAY.format(d) + ' ' + time;
  }
  function bibleHistoryHTML() {
    const list = bibleHistory();
    const live = S.live && S.live.item.type === 'bible' ? histKey(histItem(S.live.item)) : '';
    return `<div class="bhist-head"><h5>History${list.length ? ` · ${list.length}` : ''}</h5>${list.length ? '<button type="button" class="btn sm ghost" data-hist-clear title="Clear the history on this computer">Clear</button>' : ''}${$('#passage .hist-in-passage') ? '<button type="button" class="btn sm ghost" data-act="close-hist">Back to chapter</button>' : ''}</div>` +
      (list.length ? list.map((h, i) => {
        const t = histText(h);
        return `<button type="button" class="hrow ${histKey(h) === live ? 'is-live' : ''}" data-hist="${i}" draggable="true" title="${esc(t.text)}">
          <b>${esc(t.label)}<small>${esc(t.abbr)}</small><span class="hcopy" data-hist-copy="${i}" role="button" title="Copy “${esc(t.label)}”"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></span><span class="hw">${esc(histWhen(h.at))}</span></b><span class="ht">${esc(t.text)}</span></button>`;
      }).join('') : '<div class="empty muted">Passages you show appear here — the last 100, newest first. Click one to see it again in Preview; double-click to show it.</div>');
  }
  function renderBibleHistory() {
    const html = bibleHistoryHTML();
    const box = $('#bibleHist');
    if (box && box._html !== html) { box.innerHTML = html; box._html = html; }   // unchanged: kept (so a double-click still lands)
    const inP = $('#passage .hist-in-passage');   // phones: the history is shown in place of the chapter
    if (inP && inP._html !== html) { inP.innerHTML = html; inP._html = html; }
  }
  function openHistory(i, live) {
    const h = bibleHistory()[i];
    if (!h) return;
    const it = histItem(h);
    if (S.bibles.has(h.bibleId)) { S.bibleId = h.bibleId; S.bibleId2 = h.bibleId2 || ''; renderBibleSelect(); }
    S.searchResults = null;
    S.nav = { book: h.book, chapter: h.chapter, from: h.from || 0, to: h.to || 0 };
    renderScripture(); saveUI();
    setPreview(it);
    if (live) goLive(it, 0);
  }
  function previewNav() { const it = bibleItemFromNav(); if (it) setPreview(it); }

  function runReference(goLiveNow, typed, quiet) {
    const q = (typed != null ? typed : $('#refInput').value).trim();
    const bible = currentBible();
    if (!q || !bible) return false;
    const ref = CMBible.parseReference(bible, q);
    if (ref && ref.chapter) {
      S.searchResults = null;
      const maxV = ref.chapter.verses[ref.chapter.verses.length - 1].n;
      S.nav = { book: ref.book.n, chapter: ref.chapter.n, from: Math.min(ref.from, maxV), to: Math.min(ref.to, maxV) };
      renderScripture(); previewNav(); saveUI();
      if (goLiveNow && S.preview) goLive(S.preview.item, 0);
      return true;
    }
    if (typed != null) { if (!quiet) toast(ref && ref.error ? ref.error : `“${q}” is not in this Bible.`, 'warn'); return false; }   // Classic boxes: references only
    if (ref && ref.error) { toast(ref.error, 'warn'); return false; }
    const scopeSel = $('#searchScope').value;
    const scope = scopeSel === 'book' ? S.nav.book : scopeSel;
    const res = CMBible.search(bible, q, scope, 300);
    S.searchResults = { ...res, query: q };
    renderSearchResults();
  }

  /* Classic scripture search (17.7, per computer): Book, Chapter and Verse boxes instead of the one Smart box.
     The Book box completes the name while typing; Tab or → (at the end of a box) moves on, ← (at the start) or
     Shift+Tab goes back; ":" or a space after the chapter jumps to the verse; Enter shows the passage (Shift+Enter, or
     Auto show: live). It builds a reference such as "Hebrews 11:1-6" and hands it to the same code as the Smart box. */
  const classicRef = {
    get on() { try { return localStorage.getItem('cm-ref-mode') === 'classic'; } catch (e) { return false; } },
    matches: [], pick: 0, typed: '',
    books() { const b = currentBible(); return b ? b.books : []; },
    find(q) {
      const k = CMBible.norm(q); if (!k) return [];
      const all = this.books(), starts = all.filter(b => CMBible.norm(b.name).startsWith(k));
      if (starts.length) return starts;
      const one = CMBible.findBook(currentBible(), q);   // abbreviations such as "jn", "ps", "1 cor"
      return one ? [one] : [];
    },
    book() { return this.matches[this.pick] || this.find($('#clBook').value)[0] || null; },
    setMode(mode) {
      try { localStorage.setItem('cm-ref-mode', mode); } catch (e) { /* ignore */ }
      this.render();
      if (mode === 'classic') { this.sync(true); $('#clBook').focus(); $('#clBook').select(); } else $('#refInput').focus();
    },
    render() {
      const on = this.on;
      $('#refClassic').hidden = !on; $('#refInput').hidden = on; $('#searchScope').hidden = on;
      $('#refMode').querySelectorAll('button').forEach(b => b.classList.toggle('on', (b.dataset.refMode === 'classic') === on));
      if (!on) this.pop(false);
    },
    // the boxes follow the passage that is open (a click in the book list, the history…), unless they are being typed in
    sync(force) {
      if (!this.on) return;
      const a = document.activeElement;
      if (!force && a && a.closest && a.closest('#refClassic')) return;
      const bible = currentBible(), nav = S.nav, bk = bible && bible.books.find(b => b.n === nav.book);
      if (!bk) return;
      $('#clBook').value = bk.name; $('#clCh').value = nav.chapter || '';
      $('#clVs').value = nav.from ? (nav.to && nav.to !== nav.from ? `${nav.from}-${nav.to}` : String(nav.from)) : '';
    },
    pop(show) {
      const p = $('#clPop');
      if (!show || this.matches.length < 2) { p.hidden = true; return; }
      p.innerHTML = this.matches.slice(0, 10).map((b, i) => `<span data-cl-book="${i}" class="${i === this.pick ? 'on' : ''}">${esc(b.name)}<em>${b.chapters.length} chapter${b.chapters.length === 1 ? '' : 's'}</em></span>`).join('');
      p.hidden = false;
    },
    // typing in the Book box: complete the name, the added letters selected (so typing on replaces them)
    typing(e) {
      const el = $('#clBook'), deleting = e && /^delete/.test(e.inputType || '');
      this.typed = el.value; this.matches = this.find(el.value); this.pick = 0;
      const b = this.matches[0];
      if (b && !deleting && el.selectionStart === el.value.length) {
        const name = b.name, k = this.typed;
        if (name.toLowerCase().startsWith(k.toLowerCase()) && name.length > k.length) { el.value = name; el.setSelectionRange(k.length, name.length); }
      }
      this.pop(true);
    },
    accept(i) {
      if (i != null) this.pick = i;
      const b = this.book(); if (!b) return false;
      $('#clBook').value = b.name; this.matches = []; this.pop(false);
      return true;
    },
    go(el) { el.focus(); el.select(); },
    reference() {
      const b = this.book() || this.find($('#clBook').value)[0];
      if (!b) return '';
      const ch = $('#clCh').value.trim(), vs = $('#clVs').value.trim().replace(/\s+/g, '');
      return `${b.name} ${ch || 1}${vs ? ':' + vs : ''}`;
    },
    run(live, quiet) {
      const q = this.reference();
      if (!q) { if (!quiet) toast('Type a book name first (for example “he” for Hebrews).', 'warn'); return false; }
      return runReference(live, q, quiet);
    },
    init() {
      const book = $('#clBook'), ch = $('#clCh'), vs = $('#clVs'), self = this;
      const atStart = el => el.selectionStart === 0 && el.selectionEnd === 0;
      const atEnd = el => el.selectionEnd === el.value.length;   // also true while the completed letters are selected
      const enter = e => { e.preventDefault(); self.accept(); if (self.run(bibleAuto.on || e.ctrlKey || e.metaKey || e.shiftKey)) { self.sync(true); self.go(book); } };
      const live = debounce(() => { if (self.on && $('#clCh').value.trim()) self.run(false, true); }, 350);
      $('#refMode').addEventListener('click', e => { const b = e.target.closest('[data-ref-mode]'); if (b) self.setMode(b.dataset.refMode); });
      book.addEventListener('input', e => self.typing(e));
      book.addEventListener('focus', () => book.select());
      book.addEventListener('blur', () => setTimeout(() => self.pop(false), 150));
      book.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          if (self.matches.length < 2) return;
          e.preventDefault();
          self.pick = (self.pick + (e.key === 'ArrowDown' ? 1 : -1) + Math.min(10, self.matches.length)) % Math.min(10, self.matches.length);
          const b = self.matches[self.pick]; book.value = b.name; book.setSelectionRange(Math.min(self.typed.length, b.name.length), b.name.length); self.pop(true);
        } else if (e.key === 'Enter') { if (ch.value.trim() || !self.book()) enter(e); else { e.preventDefault(); if (self.accept()) self.go(ch); } }
        else if ((e.key === 'Tab' && !e.shiftKey) || (e.key === 'ArrowRight' && atEnd(book))) {
          if (!book.value.trim()) return;                    // an empty box: Tab moves on as usual
          e.preventDefault();
          if (self.accept()) self.go(ch); else toast(`No book starts with “${book.value.trim()}”.`, 'warn');
        } else if (e.key === 'Escape') self.pop(false);
      });
      $('#clPop').addEventListener('mousedown', e => { const r = e.target.closest('[data-cl-book]'); if (!r) return; e.preventDefault(); self.accept(+r.dataset.clBook); self.go(ch); });
      const digits = (el, extra) => el.addEventListener('input', () => { const v = el.value.replace(extra ? /[^0-9,\-–]/g : /[^0-9]/g, '').replace('–', '-'); if (v !== el.value) el.value = v; live(); });
      digits(ch, false); digits(vs, true);
      ch.addEventListener('keydown', e => {
        if (e.key === 'Enter') enter(e);
        else if (e.key === ':' || e.key === ' ' || e.key === '.' || (e.key === 'ArrowRight' && atEnd(ch)) || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); self.go(vs); }
        else if ((e.key === 'ArrowLeft' && atStart(ch)) || (e.key === 'Tab' && e.shiftKey) || (e.key === 'Backspace' && !ch.value)) { e.preventDefault(); self.go(book); }
      });
      vs.addEventListener('keydown', e => {
        if (e.key === 'Enter') enter(e);
        else if ((e.key === 'ArrowLeft' && atStart(vs)) || (e.key === 'Tab' && e.shiftKey) || (e.key === 'Backspace' && !vs.value)) { e.preventDefault(); self.go(ch); }
      });
      this.render(); this.sync(true);
    }
  };

  /* Auto show (per computer): when it is on, Enter (or Find) sends the typed reference live straight away instead of
     only to Preview. Nothing goes live while typing. */
  const bibleAuto = {
    get on() { try { return localStorage.getItem('cm-bible-auto') === '1'; } catch (e) { return false; } },
    set on(v) { try { localStorage.setItem('cm-bible-auto', v ? '1' : '0'); } catch (e) { /* ignore */ } }
  };
  function renderAutoShow() {
    const on = bibleAuto.on;
    $('#refAuto').setAttribute('aria-pressed', String(on));
    $('#refInput').placeholder = on ? 'Auto show: type a reference (John 3:16) and press Enter to show it…' : 'Type a reference (John 3:16-18) or words to search…';
  }

  /* 1.0.0: dragging into the schedule on a touch screen. HTML drag and drop needs a mouse, so here a press held for
     0.45 s (without moving) picks the row up; a chip follows the finger, a line shows where it will land, and lifting
     the finger over the schedule adds it there. Moving first scrolls as usual. */
  function touchDragInit(sources, schedEl) {
    let hold = null, drag = null;
    const clearMarks = () => { schedEl.classList.remove('drop'); $$('#schedList .drop-before').forEach(x => x.classList.remove('drop-before')); };
    const end = () => { if (hold) { clearTimeout(hold.t); hold = null; } if (drag) { drag.chip.remove(); drag = null; clearMarks(); } };
    const over = (x, y) => {
      const el = document.elementFromPoint(x, y);
      return el && schedEl.contains(el) ? el : null;
    };
    sources.forEach(([box, sel, get]) => {
      const root = $(box); if (!root) return;
      root.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'touch') return;
        const el = e.target.closest(sel); if (!el || !root.contains(el)) return;
        end();
        hold = { x: e.clientX, y: e.clientY, el, get, t: setTimeout(() => {
          if (!hold) return;
          const item = hold.get(hold.el); const h = hold; hold = null;
          if (!item || !schedEl.offsetParent || !schedCanEdit()) return;
          const chip = (function () { const info = itemInfo(item), d = document.createElement('div'); d.className = 'drag-chip touch';
            d.innerHTML = `<b>${esc(info.title)}</b>${info.sub ? ` <small>${esc(info.sub)}</small>` : ''}`; document.body.appendChild(d); return d; })();
          drag = { item, chip };
          chip.style.left = h.x + 'px'; chip.style.top = h.y + 'px';
          h.el.classList.add('drag-held'); setTimeout(() => h.el.classList.remove('drag-held'), 250);
          if (navigator.vibrate) { try { navigator.vibrate(15); } catch (err) { /* ignore */ } }
        }, 450) };
      });
    });
    window.addEventListener('pointermove', e => {
      if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) { clearTimeout(hold.t); hold = null; }
      if (!drag) return;
      drag.chip.style.left = e.clientX + 'px'; drag.chip.style.top = e.clientY + 'px';
      clearMarks();
      const el = over(e.clientX, e.clientY);
      if (el) { schedEl.classList.add('drop'); const li = el.closest('[data-i]'); if (li) li.classList.add('drop-before'); }
    }, { passive: true });
    // while a row is picked up, the finger moves it instead of scrolling the page
    window.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });
    window.addEventListener('pointerup', e => {
      if (!drag) { end(); return; }
      const item = drag.item, el = over(e.clientX, e.clientY);
      end();
      if (!el) return;
      const li = el.closest('[data-i]');
      addToSchedule(item, li ? +li.dataset.i : S.schedule.length);
      touchDragInit.justDropped = Date.now();
    });
    window.addEventListener('pointercancel', end);
    // the click a held press ends with does nothing
    document.addEventListener('click', e => { if (Date.now() - (touchDragInit.justDropped || 0) < 400) { e.preventDefault(); e.stopPropagation(); } }, true);
    document.addEventListener('contextmenu', e => { if (drag || hold) e.preventDefault(); });
  }

  /* 1.0.0: Compress (per computer, like Auto show): a Bible passage goes on ONE slide instead of being split by
     "characters per slide" (Gen 1:1-5: one slide, not three), the text shrinking to fit — also Tithes and two
     translations side by side (normally one verse a slide). See buildSlides. The phone remote's Compress button
     changes it too. Songs, notes and custom slides never. */
  const bibleCompress = {
    get on() { try { return localStorage.getItem('cm-bible-compress') === '1'; } catch (e) { return false; } },
    set on(v) { try { localStorage.setItem('cm-bible-compress', v ? '1' : '0'); } catch (e) { /* ignore */ } }
  };
  function setCompress(on, from) {
    on = !!on;
    if (on !== bibleCompress.on) { bibleCompress.on = on; resliceBible(); }
    $('#refCompress').setAttribute('aria-pressed', String(on));
    if (from) toast(on ? 'Compress is on: a Bible passage goes on one slide.' : 'Compress is off: a Bible passage is split into slides as before.', '', 'compress', 4000);
  }
  // Compress switched: the Bible slides in Preview and on screen are cut again; what is on screen stays (the slide
  // that now holds the verse that was showing).
  function resliceBible() {
    const isB = x => x && x.item.type === 'bible';
    if (isB(S.preview)) S.preview.slides = buildSlides(S.preview.item);
    if (isB(S.live)) {
      const was = S.live.slides[S.live.index], n = was && was.verses && was.verses[0] ? was.verses[0].n : 0;
      S.live.slides = buildSlides(S.live.item);
      const at = S.live.slides.findIndex(sl => sl.verses && sl.verses.some(v => v.n === n));
      S.live.index = at >= 0 ? at : Math.min(S.live.index, Math.max(0, S.live.slides.length - 1));
      if (!S.live.slides.length) S.live = null;
    }
    renderPreview(); renderLive(); updateOutputs();
  }

  /* ================= Settings ================= */
  // Settings → Church info → Church logo: the picture picked (1.0.0: none comes with the app), or what shows without one.
  function fillLogo() {
    const src = CMOutput.logoSrc(S.settings), prev = $('#setLogoPrev');
    prev.hidden = !src;
    if (src && prev.getAttribute('src') !== src) prev.src = src;
    if (!src) prev.removeAttribute('src');
    $('#setLogoClear').hidden = !src;
    $('#setLogoNote').textContent = src ? '' : 'No logo picked yet: the top left shows WorshipLink, and the Logo button shows the church name. Pick the church’s logo once here; every device gets it.';
  }
  function fillSettings() {
    const s = S.settings;
    $('#setShortcuts').checked = SHORTCUTS.on;   // 1.0.0 (seventh round)
    fillLogo();
    $('#setChurch').value = churchLabel(s);
    $('#setLicence').value = s.ccliLicence || '';
    $('#setBg').value = s.bg; $('#setFg').value = s.fg; $('#setDim').value = s.dim;
    $('#setFont').value = s.font; $('#setMaxFont').value = s.maxFont; $('#setAlign').value = s.align; $('#setValign').value = s.songValign === 'top' ? 'top' : 'center';
    $('#setFade').value = s.fade; $('#setShadow').checked = s.shadow; $('#setUpper').checked = s.uppercase;
    $('#setFooter').checked = s.showFooter; $('#setCredits').checked = !!s.songCredits; $('#setLines').value = s.linesPerSlide; $('#setChars').value = s.charsPerSlide;
    $('#setVerseNums').checked = s.verseNumbers;
    $('#setTiName').value = s.tithesName || ''; $('#setTiNumber').value = s.tithesNumber || ''; $('#setTiCode').value = s.tithesCode || ''; $('#setTiRef').value = s.tithesRef || '';
    renderSlots();
  }
  function applySettings() {
    const s = S.settings;
    $('#brandName').textContent = $('#brandName').title = churchLabel(s) || 'WorshipLink';
    const logo = CMOutput.logoSrc(s);
    $('#brandLogo').hidden = !logo; $('#brandIcon').style.display = logo ? 'none' : '';   // (an <svg> has no .hidden)
    if (logo && $('#brandLogo').getAttribute('src') !== logo) $('#brandLogo').src = logo;
    document.title = churchLabel(s) ? churchLabel(s) + ' — WorshipLink' : 'WorshipLink';
    document.documentElement.style.setProperty('--lib-h', s.libHeight + '%');
    if (S.preview) S.preview.slides = buildSlides(S.preview.item);
    if (S.live && S.live.item.type !== 'notes') {
      const slides = buildSlides(S.live.item);
      S.live.slides = slides;
      S.live.index = Math.min(S.live.index, Math.max(0, slides.length - 1));
      if (!slides.length) S.live = null;
    }
    renderPreview(); renderLive(); updateOutputs();
  }
  const saveSettings = debounce(async () => {
    CMStore.setKV('settings', { ...S.settings, bgVideo: '' });   // the moving background's address only lives while the page is open
    if (editable()) {
      const shared = {};
      if (!S.settingsLoaded) return;
      SHARED.forEach(k => { shared[k] = S.settings[k]; });
      try { S.settingsMtime = await LIB().writeSettings(shared); } catch (e) { toast(`Could not save the slide style ${libTo()}: ` + e.message, 'warn'); }
    }
  }, 600);
  const saveUI = debounce(() => CMStore.setKV('ui', { bibleId: S.bibleId, bibleId2: S.bibleId2, nav: S.nav, tab: S.tab }), 300);

  function bindSettings() {
    const bind = (sel, key, conv, ev) => $(sel).addEventListener(ev || 'input', e => {
      const el = e.target;
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (conv) v = conv(v);
      if (v === null || v === undefined || (typeof v === 'number' && isNaN(v))) return;
      S.settings[key] = v; saveSettings(); applySettings();
    });
    const num = (min, max) => v => { const n = parseInt(v, 10); return isNaN(n) ? NaN : Math.max(min, Math.min(max, n)); };
    bind('#setChurch', 'churchName');
    bind('#setLicence', 'ccliLicence', v => String(v).replace(/\s+/g, ' ').trim().slice(0, 20));
    bind('#setBg', 'bg'); bind('#setFg', 'fg'); bind('#setDim', 'dim', num(0, 90));
    bind('#setFont', 'font', null, 'change'); bind('#setMaxFont', 'maxFont', num(40, 160));
    bind('#setAlign', 'align', null, 'change'); bind('#setValign', 'songValign', null, 'change'); bind('#setFade', 'fade', num(0, 2000));
    bind('#setShadow', 'shadow', null, 'change'); bind('#setUpper', 'uppercase', null, 'change');
    bind('#setFooter', 'showFooter', null, 'change'); bind('#setCredits', 'songCredits', null, 'change'); bind('#setVerseNums', 'verseNumbers', null, 'change');
    bind('#setLines', 'linesPerSlide', num(1, 12)); bind('#setChars', 'charsPerSlide', num(80, 1200));
    bind('#setTiName', 'tithesName', v => String(v).slice(0, 80)); bind('#setTiNumber', 'tithesNumber', v => String(v).slice(0, 40));
    bind('#setTiCode', 'tithesCode', v => String(v).slice(0, 40)); bind('#setTiRef', 'tithesRef', v => String(v).slice(0, 60));
    bind('#setLtSize', 'ltSize', null, 'change'); bind('#setLtStyle', 'ltStyle', null, 'change');
    bind('#setLtMaxFont', 'ltMaxFont', num(28, 110)); bind('#setLtJoin', 'ltJoin', null, 'change');
    bind('#setLtSongTitle', 'ltSongTitle', null, 'change'); bind('#setLtRef', 'ltRef', null, 'change');

    const img = (input, key) => $(input).addEventListener('change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 8e6) { toast('Image is larger than 8 MB — please use a smaller one', 'warn'); return; }
      S.settings[key] = await readDataURL(f); saveSettings(); applySettings();
      if (key === 'logoImage') { e.target.value = ''; fillLogo(); }
    });
    $('#setBgImg').addEventListener('change', e => { const f = e.target.files[0]; if (f && canEdit()) importBackgrounds([f], true); e.target.value = ''; });
    img('#setLogo', 'logoImage');
    $('#setBgClear').onclick = () => { if (!canEdit()) return; $('#setBgImg').value = ''; selectBackground(null); };
    // 1.0.0: the logo is only the picture picked here (none comes with the app); Remove: the church name instead
    $('#setLogoClear').onclick = () => { S.settings.logoImage = ''; $('#setLogo').value = ''; saveSettings(); applySettings(); fillLogo(); };

    $('#setBackup').onclick = () => {
      const data = { app: 'worshiplink', version: 1, songs: S.songs.map(({ _t, _l, ...p }) => p), schedule: S.schedule, settings: S.settings };
      download(`worshiplink-backup-${localDate()}.json`, new Blob([JSON.stringify(data)], { type: 'application/json' }));
    };
    $('#setRestore').onclick = () => { $('#fileBackup').value = ''; $('#fileBackup').click(); };
    $('#fileBackup').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        // 1.4.3: a file that isn't a backup says so in plain words (before: the browser's own "Unexpected token…"), and
        // only whole songs are taken from one that is
        let data = null;
        try { data = JSON.parse(await f.text()); } catch (err) { /* not JSON: not a backup */ }
        if (!data || typeof data.app !== 'string' || !Array.isArray(data.songs)) throw new Error('“' + f.name + '” is not a WorshipLink backup (a file from Settings → Download backup)');
        data.songs = data.songs.filter(sg => sg && typeof sg === 'object' && typeof sg.title === 'string' && sg.title.trim() && Array.isArray(sg.sections))
          .map(sg => ({ ...sg, sections: sg.sections.filter(x => x && typeof x === 'object' && Array.isArray(x.lines)).map(x => ({ label: String(x.label || ''), lines: x.lines.map(String) })) }));
        if (!canEdit()) return;
        if (!confirm(`Restore ${data.songs.length} songs ${libInto()}, plus the schedule and settings? Songs with the same title and artist are replaced.`)) return;
        const r = await importSongFiles(data.songs.map(sg => ({ name: CMSongs.toFilename(sg), text: CMSongs.toText(sg) })));
        detachSchedule(normalizeItems(data.schedule)); scheduleEdited();
        S.settings = { ...DEFAULTS, ...(data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings) ? data.settings : {}) }; saveSettings();
        fillSettings(); applySettings(); renderSongs(); renderSchedule();
        toast(`Backup restored: ${r.added} songs added, ${r.updated} updated`);
      } catch (err) { toast('Could not restore: ' + err.message, 'warn'); }
    });
    $('#setDeleteSongs').onclick = async () => {
      if (S.folder) { toast(S.cloud || offlineMode() ? 'To delete every song, delete them in the song list yourself, so it is a deliberate choice.' : `To delete every song, delete them in Google Drive (${CMDrive.rootName || 'WorshipLink'}/Songs) yourself, so it is a deliberate choice.`, 'warn'); return; }
      if (!S.songs.length || !(await confirmTyped('Delete all songs', `Delete all ${S.songs.length} songs from this browser? Consider “Export all” first.`, 'Delete'))) return;
      await CMStore.clear('songs');
      S.songs = []; S.songMap.clear();
      renderSongs(); renderSchedule(); renderPreview();
      toast('All songs deleted');
    };
  }

  /* ================= Imports (files / drag & drop) ================= */
  async function importFiles(files) {
    const songEntries = [], bibleFiles = [];
    for (const f of files) {
      const name = f.name.toLowerCase();
      try {
        if (name.endsWith('.zip')) {
          for (const e of await CMZip.readZip(await f.arrayBuffer())) {
            const n = e.name.toLowerCase();
            if (n.endsWith('.txt')) songEntries.push({ name: e.name, text: CMZip.decodeText(e.data) });
            else if (n.endsWith('.xml')) bibleFiles.push({ name: e.name.split('/').pop(), bytes: e.data });
          }
        } else if (name.endsWith('.txt')) songEntries.push({ name: f.name, text: CMZip.decodeText(await readFile(f)) });
        else if (name.endsWith('.xml') || name.endsWith('.xml.gz')) bibleFiles.push({ name: f.name, bytes: await readFile(f) });
        else toast(`Skipped ${f.name} (unsupported type)`, 'warn');
      } catch (err) { toast(`${f.name}: ${err.message}`, 'warn'); }
    }
    if (songEntries.length) {
      try { reportSongImport(await importSongFiles(songEntries)); } catch (err) { toast('Song import failed: ' + err.message, 'warn'); }
      switchTab('songs');
    }
    if (bibleFiles.length) await importBibleFiles(bibleFiles);
    S.importSlot = null;
  }
  function reportSongImport(r) {
    toast(`Songs: ${r.added} added, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped (empty)` : ''}${r.dupes ? `, ${r.dupes} duplicates in the import` : ''}`);
    if (r.stopped) toast(`Stopped: ${r.notSaved} songs not saved. ${S.cloud ? 'Enter the church password again' : 'Sign in again'}, then import the same files again (songs already saved are just updated).`, 'warn');
    else if (r.failed && r.failed.length) toast(`${r.failed.length} songs could not be saved — first: ${r.failed[0]}. Import the same files again to retry.`, 'warn');
  }

  /* ================= 1.4.3: Import songs from WorshipLink or another program =================
     Import… (Songs tab) opens a window: drop files or a folder there, or choose them. CMSongImport reads them on this
     computer (nothing is uploaded), and the songs are shown to be checked before anything is saved. Each has an
     action: New or Cancel when the library doesn't have it; Keep existing or Keep both (a second song, "(2)" after its
     title) when the library has one with the same title and artist, or the same song came earlier in these files.
     A Bible among the files is added as a Bible, as before. Files dropped on the window come here too. */
  const IMP = { res: null, rows: [], busy: false };
  const IMP_ACT = { new: 'New', cancel: 'Cancel', keep: 'Keep existing', both: 'Keep both' };
  const nWord = (n, w, ws) => `${n} ${n === 1 ? w : (ws || w + 's')}`;
  const fileBase = p => String(p || '').split(/[\\/]/).pop().split(' › ').pop();
  function openSongImport(items) {
    if (!canEdit()) return;
    if (!$('#importDialog').open) {
      IMP.res = null; IMP.rows = [];
      impStep('pick');
      $('#impBusy').hidden = true;
      $('#importDialog').showModal();
    }
    if (items && items.length) readImport(items);
  }
  function impStep(step) {
    const check = step === 'check';
    $('#impPick').hidden = check; $('#impCheck').hidden = !check;
    $('#impBack').hidden = !check; $('#impGo').hidden = !check;
    if (!check) $('#impCount').textContent = '';
  }
  async function readImport(items) {
    if (IMP.busy) return;
    IMP.busy = true;
    impStep('pick');
    const busy = $('#impBusy');
    busy.hidden = false; busy.textContent = 'Reading the files…';
    try {
      const res = await CMSongImport.read(items, (n, t) => { if (t > 20 && n % 10 === 0) busy.textContent = `Reading the files… ${n} of ${t}`; });
      if (!res.songs.length && !res.unreadable.length && !res.bibles.length) {
        busy.textContent = res.ignored ? `No song files there (${nWord(res.ignored, 'other file')}). Choose the files or the folder the songs are in.` : 'There are no files there.';
        return;
      }
      IMP.res = res;
      impRows(); renderImport(); impStep('check'); impCount();
      busy.hidden = true;
    } catch (e) { busy.textContent = 'Could not read the files: ' + e.message; }
    finally { IMP.busy = false; }
  }
  const wordsOf = s => CMSongs.toLyrics(s).toLowerCase().replace(/\s+/g, ' ').trim();
  // The library's song for an imported one: the same title and artist; else the same CCLI number; else the same title
  // with the library's artist among the file's writers, or the other way round (SongSelect names every writer:
  // "John Newton, Edwin Othello Excell" is the library's "John Newton")
  const simple = t => String(t || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  function libraryIndex() {
    const names = a => String(a || '').split(/\s*[,;&|]\s*|\s+and\s+/i).map(simple).filter(Boolean);
    const byKey = new Map(), byCcli = new Map(), byTitle = new Map();
    for (const s of S.songs) {
      byKey.set(CMSongs.key(s), s);
      if (s.ccli && !byCcli.has(s.ccli)) byCcli.set(s.ccli, s);
      const t = simple(s.title);
      if (!byTitle.has(t)) byTitle.set(t, []);
      byTitle.get(t).push({ s, names: names(s.artist) });
    }
    return { byKey, byCcli, byTitle, names };
  }
  function libraryMatch(song, ix) {
    const exact = ix.byKey.get(CMSongs.key(song));
    if (exact) return exact;
    if (song.ccli && ix.byCcli.has(song.ccli)) return ix.byCcli.get(song.ccli);
    const mine = ix.names(song.artist);
    if (!mine.length) return null;
    const hit = (ix.byTitle.get(simple(song.title)) || []).find(x => x.names.length && (x.names.every(n => mine.includes(n)) || mine.every(n => x.names.includes(n))));
    return hit ? hit.s : null;
  }
  function impRows() {
    const ix = libraryIndex(), seen = new Set();
    IMP.rows = IMP.res.songs.map((x, i) => {
      const k = CMSongs.key(x.song), have = libraryMatch(x.song, ix);
      const there = have ? 'lib' : seen.has(k) ? 'twice' : '';
      seen.add(k);
      return { ...x, i, there, same: have ? wordsOf(have) === wordsOf(x.song) : false, action: there ? 'keep' : 'new', slides: CMSongs.toSlides(x.song, S.settings.linesPerSlide).length };
    });
  }
  function impSelect(r) {
    const opts = r.there ? ['keep', 'both'] : ['new', 'cancel'];
    return `<select data-imp="${r.i}" aria-label="${esc(r.song.title)}: what to do">${opts.map(o => `<option value="${o}"${o === r.action ? ' selected' : ''}>${IMP_ACT[o]}</option>`).join('')}</select>`;
  }
  function renderImport() {
    const res = IMP.res, rows = IMP.rows;
    const nThere = rows.filter(r => r.there).length, nNew = rows.length - nThere, nLib = rows.filter(r => r.there === 'lib').length, nTwice = nThere - nLib;
    $('#impSum').innerHTML = `<b>${rows.length ? nWord(rows.length, 'song') + ' found' : 'No songs found'}</b>`
      + (nNew ? `<span class="pill">${nNew} new</span>` : '')
      + (nLib ? `<span class="pill">${nLib} already in the library</span>` : '')
      + (nTwice ? `<span class="pill">${nTwice} twice in these files</span>` : '')
      + (res.unreadable.length ? `<span class="pill warn">${nWord(res.unreadable.length, 'file')} can’t be read</span>` : '')
      + (res.bibles.length ? `<span class="pill">${nWord(res.bibles.length, 'Bible')}: added as ${res.bibles.length === 1 ? 'a Bible' : 'Bibles'}</span>` : '')
      + (res.ignored ? `<span class="pill">${nWord(res.ignored, 'other file')} left out</span>` : '');
    const head = '<thead><tr><th scope="col">Song</th><th scope="col" class="c-x">From</th><th scope="col" class="c-x">CCLI #</th><th scope="col" class="num c-x">Slides</th><th scope="col" class="c-x">In the library</th><th scope="col">Action</th></tr></thead>';
    const all = nThere > 1 ? `<tr class="all-row"><th scope="row">For every song already there</th><td class="c-x"></td><td class="c-x"></td><td class="c-x"></td><td class="c-x"></td><td><select id="impAll" aria-label="What to do with every song already there"><option value="">Choose…</option><option value="keep">Keep existing</option><option value="both">Keep both</option></select></td></tr>` : '';
    const body = rows.map(r => {
      const st = r.there === 'twice' ? '<span class="st-there">Twice in these files</span>'
        : r.there ? `<span class="st-there">Already there</span><span class="t-sub">${r.same ? 'the same words' : 'the words differ'}</span>` : '<span class="st-new">New</span>';
      const stm = r.there === 'twice' ? 'Twice in these files' : r.there ? `Already there, ${r.same ? 'the same words' : 'the words differ'}` : '';   // on a phone, under the title
      return `<tr><th scope="row"><span class="t-name">${esc(r.song.title)}</span>${r.song.artist ? `<span class="t-sub">${esc(r.song.artist)}</span>` : ''}${stm ? `<span class="t-sub c-m st-there">${stm}</span>` : ''}</th>`
        + `<td class="c-x">${esc(r.from)}${r.note ? `<span class="t-sub">${esc(r.note)}</span>` : ''}</td>`
        + `<td class="c-x">${r.song.ccli ? esc(r.song.ccli) : '<span class="st-plain">none</span>'}</td><td class="num c-x">${r.slides}</td><td class="c-x">${st}</td><td>${impSelect(r)}</td></tr>`;
    }).join('');
    const bad = res.unreadable.map(u => `<tr><th scope="row"><span class="t-name">${esc(fileBase(u.file))}</span>${u.file !== fileBase(u.file) ? `<span class="t-sub">${esc(u.file)}</span>` : ''}</th>`
      + `<td class="c-x">${esc(u.from || '')}</td><td class="c-x"></td><td class="c-x"></td><td colspan="2"><span class="st-bad">${esc(u.why)}</span></td></tr>`).join('');
    const bibles = res.bibles.map(b => `<tr><th scope="row"><span class="t-name">${esc(b.name)}</span></th><td class="c-x">Bible</td><td class="c-x"></td><td class="c-x"></td><td colspan="2"><span class="st-plain">Added as a Bible (Settings → Bible)</span></td></tr>`).join('');
    $('#impTable').innerHTML = head + `<tbody>${all}${body}${bibles}${bad}</tbody>`;
  }
  function impCount() {
    let add = 0, keep = 0, out = 0;
    for (const r of IMP.rows) { if (r.action === 'new' || r.action === 'both') add++; else if (r.action === 'keep') keep++; else out++; }
    const nb = IMP.res ? IMP.res.bibles.length : 0;
    $('#impCount').textContent = [add ? `Adds ${add}` : 'Adds no songs', keep ? `keeps ${keep}` : '', out ? `leaves out ${out}` : ''].filter(Boolean).join(' · ');
    const go = $('#impGo');
    go.disabled = !add && !nb;
    go.textContent = add ? `Import ${nWord(add, 'song')}` : nb ? `Add the ${nb === 1 ? 'Bible' : 'Bibles'}` : 'Import songs';
  }
  async function runImport() {
    if (!canEdit() || !IMP.res) return;
    const keys = new Set(S.songs.map(s => CMSongs.key(s))), titles = new Set(S.songs.map(s => simple(s.title)));
    const entries = [];
    for (const r of IMP.rows) {
      if (r.action !== 'new' && r.action !== 'both') continue;
      const song = { ...r.song };
      // Keep both (or the same song twice in these files): "(2)" after its title, also when the library's song was
      // found by its CCLI number or its writers
      if (keys.has(CMSongs.key(song)) || (r.action === 'both' && titles.has(simple(song.title)))) {
        const base = song.title;
        let n = 2;
        do { song.title = `${base} (${n++})`; } while (keys.has(CMSongs.key(song)) || titles.has(simple(song.title)));
      }
      keys.add(CMSongs.key(song)); titles.add(simple(song.title));
      entries.push({ name: CMSongs.toFilename(song), text: CMSongs.toText(song) });
    }
    const bibles = IMP.res.bibles;
    IMP.res = null; IMP.rows = [];
    $('#importDialog').close();
    if (entries.length) {
      try { reportSongImport(await importSongFiles(entries)); } catch (err) { toast('Song import failed: ' + err.message, 'warn'); }
      switchTab('songs'); renderSongs();
    }
    if (bibles.length) await importBibleFiles(bibles);
  }
  // The files of a drop, folders included (the folders' entries have to be taken while the drop event lasts)
  function droppedItems(dt) {
    const entries = [...(dt.items || [])].map(it => (it.kind === 'file' && it.webkitGetAsEntry ? it.webkitGetAsEntry() : null)).filter(Boolean);
    const files = [...(dt.files || [])];
    return (async () => {
      if (!entries.length) return files.map(f => ({ file: f, path: f.name }));
      const out = [];
      const walk = async (e, pre) => {
        if (out.length > 20000) return;
        if (e.isFile) { try { const f = await new Promise((res, rej) => e.file(res, rej)); out.push({ file: f, path: pre + f.name }); } catch (err) { /* unreadable: left out */ } }
        else if (e.isDirectory) {
          const rd = e.createReader();
          for (;;) {
            const batch = await new Promise(res => rd.readEntries(res, () => res([])));
            if (!batch.length) break;
            for (const c of batch) await walk(c, pre + e.name + '/');
          }
        }
      };
      for (const e of entries) await walk(e, '');
      return out;
    })();
  }

  /* ================= 1.4.3: The CCLI report: the songs shown on the Main Screen =================
     A song counts once a day (as CCLI counts it) when its words are on the Main Screen (and the TVs that follow it);
     the Preview doesn't count, and neither do Black, Logo and Clear. Each computer keeps what it showed in a small
     file of its own for each month, in the library's Reports folder ("Song usage 2026-12 (k3x9q2).json"): every
     computer adds to the same report, two computers never write the same file, and older versions of WorshipLink
     (which don't know the folder) aren't affected. The report puts the files together, so a song shown on two
     computers on one day still counts once. Without a library (nothing signed in) it stays in this browser.
     "On the live stream": the days its words were on the stream too (the stream window or a lower-third link open,
     and the lower third not hidden), for a church with a CCLI Streaming Licence. */
  const USAGE = { device: '', months: new Map(), dirty: new Set(), seen: new Set(), merged: new Set(), timer: 0, ready: null, cache: new Map() };
  const usageFile = m => `Song usage ${m} (${USAGE.device}).json`;
  function usageInit() {
    if (!USAGE.ready) USAGE.ready = (async () => {
      let dev = await CMStore.getKV('usage:device', '');
      if (!/^[a-z0-9]{4,12}$/.test(dev)) { dev = Math.random().toString(36).slice(2, 8).padEnd(6, '0'); await CMStore.setKV('usage:device', dev); }
      USAGE.device = dev;
      for (const m of await CMStore.getKV('usage:months', [])) {
        const rec = await CMStore.getKV('usage:' + m, null);
        if (!rec || !rec.days) continue;
        USAGE.months.set(m, rec);
        for (const [day, songs] of Object.entries(rec.days)) for (const [k, r] of Object.entries(songs || {})) { USAGE.seen.add(day + '|' + k); if (r && r.s) USAGE.seen.add(day + '|' + k + '|s'); }
      }
      (await CMStore.getKV('usage:dirty', [])).forEach(m => USAGE.dirty.add(m));
      if (USAGE.dirty.size) usageSaveSoon();
    })().catch(e => { console.warn('Song usage:', e); });
    return USAGE.ready;
  }
  // Called whenever the screens change: counts the song on the Main Screen, once a day (and once more for the stream)
  // Is anything showing the slides? The Main Screen or Stage Screen, Fullscreen here (mirror mode too), a phone, tablet
  // or TV joined through Connect, or the live stream (the Stream Screen, the stream window, the lower third link). With
  // none of them on, a song that is only live in this window (trying a schedule at home) is not counted.
  const screenOn = () => !!CMOutput.outputDisplay() || !$('#localOut').hidden || CMStage.isOpen() || CMRemoteHost.tvCount > 0 || CMStream.displays().length > 0 || CMRemoteHost.lowerThirds > 0;
  function noteSongShown() {
    const L = S.live;
    if (!L || S.mode !== 'live' || !L.item || L.item.type !== 'song' || !screenOn()) return;
    const sg = resolveSong(L.item);
    if (!sg) return;
    const day = localDate(), k = CMSongs.key(sg);
    const stream = !S.streamHidden && (CMStream.displays().length > 0 || CMRemoteHost.lowerThirds > 0);
    if (USAGE.seen.has(day + '|' + k) && (!stream || USAGE.seen.has(day + '|' + k + '|s'))) return;
    usageNote(day, k, sg, stream);
  }
  async function usageNote(day, k, sg, stream) {
    await usageInit();
    if (USAGE.seen.has(day + '|' + k) && (!stream || USAGE.seen.has(day + '|' + k + '|s'))) return;
    USAGE.seen.add(day + '|' + k); if (stream) USAGE.seen.add(day + '|' + k + '|s');
    const m = day.slice(0, 7);
    let rec = USAGE.months.get(m);
    if (!rec) { rec = { days: {} }; USAGE.months.set(m, rec); }
    const d = rec.days[day] || (rec.days[day] = {});
    const old = d[k];
    d[k] = { t: sg.title, a: sg.artist || '', c: sg.ccli || (old && old.c) || '', s: stream || (old && old.s) ? 1 : 0 };
    USAGE.dirty.add(m);
    try {
      await CMStore.setKV('usage:' + m, rec);
      await CMStore.setKV('usage:months', [...USAGE.months.keys()].sort());
      await CMStore.setKV('usage:dirty', [...USAGE.dirty]);
    } catch (e) { /* kept in memory; written with the next song */ }
    usageSaveSoon();
  }
  // Offline mode left (its files are wiped, the library is Google Drive's again) or entered: what this computer showed
  // is kept here, and goes to the library it now uses
  function usageResend() { for (const m of USAGE.months.keys()) USAGE.dirty.add(m); USAGE.cache.clear(); USAGE.merged.clear(); usageSaveSoon(4000); }
  function usageSaveSoon(ms) { clearTimeout(USAGE.timer); USAGE.timer = setTimeout(usageSave, ms || 5000); }
  async function usageSave() {
    await usageInit();
    if (!USAGE.dirty.size || !inFolder() || !editable()) return;
    for (const m of [...USAGE.dirty]) {
      const rec = USAGE.months.get(m);
      if (rec) {
        // once a session for each month: what the library's file of this name already holds is kept (this browser's
        // record was cleared, or a copied computer has the same id), so one computer never wipes another's days
        if (!USAGE.merged.has(m)) {
          try {
            if ((await LIB().listReports()).some(f => f.name === usageFile(m))) {
              const old = await LIB().readReport(usageFile(m));
              if (old && old.app === 'worshiplink-usage' && old.days && typeof old.days === 'object' && !Array.isArray(old.days)) {
                for (const [day, songs] of Object.entries(old.days)) {
                  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !songs || typeof songs !== 'object') continue;
                  const d = rec.days[day] || (rec.days[day] = {});
                  for (const [k, r] of Object.entries(songs)) {
                    if (!r || typeof r !== 'object') continue;
                    if (!d[k]) d[k] = { t: String(r.t || '').slice(0, 200), a: String(r.a || '').slice(0, 300), c: String(r.c || '').slice(0, 20), s: r.s ? 1 : 0 };
                    else if (r.s) d[k].s = 1;
                    USAGE.seen.add(day + '|' + k); if (d[k].s) USAGE.seen.add(day + '|' + k + '|s');
                  }
                }
                await CMStore.setKV('usage:' + m, rec);
              }
            }
            USAGE.merged.add(m);
          } catch (e) { if (e && (e.name === 'AuthError' || e.name === 'OfflineError')) { usageSaveSoon(120000); return; } USAGE.merged.add(m); }
        }
        try { await LIB().writeReport(usageFile(m), { app: 'worshiplink-usage', version: 1, month: m, device: USAGE.device, updated: Date.now(), days: rec.days }); }
        catch (e) { usageSaveSoon(120000); return; }   // offline or signed out: again in two minutes
      }
      USAGE.dirty.delete(m);
    }
    try { await CMStore.setKV('usage:dirty', [...USAGE.dirty]); } catch (e) { /* ignore */ }
  }
  // Every computer's months (from the library) and this one's own, for the months fromM..toM ('2026-06'):
  // [{ day: { key: { t, a, c, s } } }]. Only those months' files are read (four at a time), and each is read once.
  async function usageAll(fromM, toM) {
    await usageInit();
    const out = new Map(), inRange = m => m >= fromM && m <= toM;
    let listed = null;
    if (inFolder()) {
      try {
        const files = await LIB().listReports();
        listed = new Set(files.map(f => f.name));
        const want = files.filter(f => { const m = /^song usage (\d{4}-\d{2}) .*\.json$/i.exec(f.name); return m && inRange(m[1]); });
        let next = 0;
        await Promise.all(Array.from({ length: Math.min(4, want.length) }, async () => {
          while (next < want.length) {
            const f = want[next++], c = USAGE.cache.get(f.name);
            let data = c && c.mtime === f.mtime ? c.data : null;
            if (!data) { try { data = await LIB().readReport(f.name); USAGE.cache.set(f.name, { mtime: f.mtime, data }); } catch (e) { if (e && (e.name === 'AuthError' || e.name === 'OfflineError')) throw e; continue; } }
            if (data && data.app === 'worshiplink-usage' && data.days && typeof data.days === 'object' && !Array.isArray(data.days)) out.set(f.name, data.days);
          }
        }));
      } catch (e) { toast(`Could not read the song reports ${libIn()}: ${e.message}. Showing this computer’s songs only.`, 'warn', 'report', 8000); }
    }
    // a month of this computer's that the library doesn't hold (a restored backup, a library made anew): saved again
    if (inFolder() && listed) { let n = 0; for (const m of USAGE.months.keys()) if (!listed.has(usageFile(m)) && !USAGE.dirty.has(m)) { USAGE.dirty.add(m); n++; } if (n) usageSaveSoon(1500); }
    for (const [m, rec] of USAGE.months) if (inRange(m)) out.set(usageFile(m), rec.days);   // this computer's own: the newest
    return [...out.values()];
  }
  function usageReport(all, from, to) {
    const byKey = new Map();
    for (const days of all) for (const [day, songs] of Object.entries(days)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < from || day > to || !songs || typeof songs !== 'object') continue;
      for (const [k, r] of Object.entries(songs)) {
        if (!r || typeof r !== 'object') continue;
        let e = byKey.get(k);
        if (!e) { e = { k, t: '', a: '', c: '', days: new Set(), stream: new Set(), last: '' }; byKey.set(k, e); }
        e.days.add(day); if (r.s) e.stream.add(day);
        if (!e.c && r.c) e.c = String(r.c).slice(0, 20);
        if (day >= e.last) { e.last = day; e.t = String(r.t || e.t).slice(0, 200); e.a = String(r.a || e.a).slice(0, 300); }
      }
    }
    // the song as it is in the library now (by title and artist): its CCLI number, if it has been added since; songs
    // with the same CCLI number are one song for CCLI, whatever their titles
    const lib = new Map(S.songs.map(s => [CMSongs.key(s), s]));
    const merged = new Map();
    for (const e of byKey.values()) {
      const song = lib.get(e.k) || lib.get(CMSongs.key({ title: e.t, artist: e.a })) || null, ccli = (song && song.ccli) || e.c;
      const id = ccli ? 'c' + ccli : 'k' + e.k;
      const m = merged.get(id);
      if (!m) { merged.set(id, { ...e, ccli, song, days: new Set(e.days), stream: new Set(e.stream) }); continue; }
      e.days.forEach(d => m.days.add(d)); e.stream.forEach(d => m.stream.add(d));
      if (e.last > m.last) { m.last = e.last; m.t = e.t; m.a = e.a; }
      if (!m.song && song) m.song = song;
    }
    const rows = [...merged.values()].map(m => ({ ...m, n: m.days.size, ns: m.stream.size }));
    rows.sort((a, b) => b.n - a.n || a.t.localeCompare(b.t));
    const days = new Set(); rows.forEach(r => r.days.forEach(d => days.add(d)));
    return { rows, days: days.size, times: rows.reduce((n, r) => n + r.n, 0), streamed: rows.reduce((n, r) => n + r.ns, 0), missing: rows.filter(r => !r.ccli).length };
  }
  const REP = { all: null, data: null, from: '', to: '', fm: '', tm: '', seq: 0 };
  const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const showDay = day => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || ''); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : ''; };
  function repPeriod(p) {
    const now = new Date(), y = now.getFullYear();
    if (p === 'year') return [`${y}-01-01`, isoDay(now)];
    if (p === 'last') return [`${y - 1}-01-01`, `${y - 1}-12-31`];
    const f = new Date(now); f.setMonth(f.getMonth() - 6);
    return [isoDay(f), isoDay(now)];
  }
  async function openReport() {
    REP.all = null;
    const p = $('#repPeriod').value || '6m';
    if (p !== 'dates' || !$('#repFrom').value) { const [f, t] = repPeriod(p === 'dates' ? '6m' : p); $('#repFrom').value = f; $('#repTo').value = t; if (p === 'dates') $('#repPeriod').value = '6m'; }
    $('#repStats').innerHTML = '';
    $('#repTable').innerHTML = '<tbody><tr><td class="st-plain">Reading the songs shown…</td></tr></tbody>';
    renderReportHead();
    if (!$('#reportDialog').open) $('#reportDialog').showModal();
    await usageSave();   // this computer's newest days first, so the other computers see them too
    renderReport();
  }
  function renderReportHead() {
    const lic = String(S.settings.ccliLicence || '').trim(), church = churchLabel(S.settings);
    $('#repLic').innerHTML = `${esc(church || 'Your church')} · CCLI licence<b>${lic ? esc(lic) : 'No number yet'}</b>${lic ? '' : '<button type="button" class="btn sm ghost" id="repLicSet">Add it in Settings</button>'}`;
  }
  async function renderReport() {
    renderReportHead();
    let from = $('#repFrom').value, to = $('#repTo').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) from = '0000-01-01';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(to)) to = '9999-12-31';
    if (from > to) [from, to] = [to, from];
    // the months of these dates, read when they haven't been yet (a longer period chosen)
    const fm = from.slice(0, 7), tm = to.slice(0, 7), seq = ++REP.seq;
    if (!REP.all || fm < REP.fm || tm > REP.tm) {
      if (!REP.all) $('#repTable').innerHTML = '<tbody><tr><td class="st-plain">Reading the songs shown…</td></tr></tbody>';
      const all = await usageAll(fm, tm);
      if (seq !== REP.seq) return;   // the dates changed meanwhile
      REP.all = all; REP.fm = fm; REP.tm = tm;
    }
    const r = REP.data = usageReport(REP.all, from, to);
    REP.from = from; REP.to = to;
    $('#repStats').innerHTML = [[r.rows.length, 'songs shown'], [r.days, 'days with songs'], [r.times, 'times shown, once a day each'], [r.missing, 'without a CCLI number', r.missing ? 'warn' : '']]
      .map(([n, w, c]) => `<div class="rep-stat ${c || ''}"><b>${n}</b><span>${w}</span></div>`).join('');
    const head = '<thead><tr><th scope="col">Song</th><th scope="col">CCLI #</th><th scope="col" class="num">Days shown</th><th scope="col" class="num">On the live stream</th><th scope="col" class="c-x">Last shown</th></tr></thead>';
    if (!r.rows.length) { $('#repTable').innerHTML = head + '<tbody><tr><td colspan="5" class="st-plain">No songs were shown on a screen in these dates.</td></tr></tbody>'; $('#repCopy').disabled = $('#repCsv').disabled = true; return; }
    $('#repCopy').disabled = $('#repCsv').disabled = false;
    const body = r.rows.map((x, i) => `<tr><th scope="row"><span class="t-name">${esc(x.t)}</span>${x.a ? `<span class="t-sub">${esc(x.a)}</span>` : ''}</th>`
      + `<td data-l="CCLI #">${x.ccli ? esc(x.ccli) : `<span class="st-there">No number</span>${x.song && canEdit() && !onSite() ? ` <button type="button" class="btn sm ghost" data-rep-add="${i}">Add it</button>` : ''}`}</td>`
      + `<td class="num" data-l="Days shown">${x.n}</td><td class="num" data-l="On the live stream">${x.ns}</td><td class="c-x">${esc(showDay(x.last))}</td></tr>`).join('');
    $('#repTable').innerHTML = head + `<tbody>${body}</tbody><tfoot><tr><th scope="row">${nWord(r.rows.length, 'song')}</th><td></td><td class="num" data-l="Days shown">${r.times}</td><td class="num" data-l="On the live stream">${r.streamed}</td><td class="c-x"></td></tr></tfoot>`;
  }
  function reportRows() {
    const r = REP.data, lic = String(S.settings.ccliLicence || '').trim();
    const info = [['CCLI report: songs shown'], churchLabel(S.settings) ? [churchLabel(S.settings)] : null, ['CCLI licence', lic || '(not set)'], ['From', REP.from, 'To', REP.to], []].filter(Boolean);
    const table = [['Song', 'Writers', 'CCLI #', 'Days shown', 'On the live stream', 'Last shown']]
      .concat(r.rows.map(x => [x.t, x.a, x.ccli || '', String(x.n), String(x.ns), x.last]));
    return { info, table };
  }
  // A cell a spreadsheet would read as a formula (=, +, -, @ at the start) is written with ' before it
  const csvCell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  function reportCsv() {
    if (!REP.data) return;
    const { info, table } = reportRows();
    const text = String.fromCharCode(0xFEFF) + info.concat(table).map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
    download(`CCLI report ${REP.from} to ${REP.to}.csv`, new Blob([text], { type: 'text/csv;charset=utf-8' }));
  }
  async function reportCopy() {
    if (!REP.data) return;
    const { table } = reportRows();
    const text = table.map(row => row.map(v => String(v).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
    try { await navigator.clipboard.writeText(text); toast('Copied: paste it into a spreadsheet or an e-mail', '', 'repcopy', 3000); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      $('#reportDialog').appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('Copied', '', 'repcopy', 2500); } catch (err) { toast('Could not copy: ' + err.message, 'warn'); }
      ta.remove();
    }
  }

  // A whole library folder in one go — the "Google Drive folder" from the download, or a copy of the church's
  // Drive folder: Songs/*.txt, Bibles/*.xml(.gz), Backgrounds/*.jpg|png, Schedules/*.json, sorted by the folder each
  // file is in (other files are ignored). Songs already in Drive are updated; Bibles and backgrounds already there are kept.
  function openFolderImport() { if (!canEdit()) return; $('#fileFolder').value = ''; $('#fileFolder').click(); }
  async function importLibraryFolder(files, opts) {
    const quiet = !!(opts && opts.quiet);
    const report = { problems: 0 };   // 1.0.0 (public): what could not be added (the first copy into Google Drive says so)
    if (!canEdit()) return { problems: files.length };
    const by = { songs: [], bibles: [], backgrounds: [], schedules: [], custom: [], videos: [], templates: [], reports: [] };
    for (const f of files) {
      const parts = (f.webkitRelativePath || f.name).split('/');
      const dir = parts.length > 1 ? parts[parts.length - 2].toLowerCase() : '';
      const n = f.name.toLowerCase();
      if (dir === 'songs' && n.endsWith('.txt')) by.songs.push(f);
      else if (dir === 'bibles' && /\.xml(\.gz)?$/.test(n)) by.bibles.push(f);
      else if (dir === 'backgrounds' && /\.(jpe?g|png|webp|mp4|m4v|webm|mov)$/.test(n)) by.backgrounds.push(f);
      else if (dir === 'schedules' && n.endsWith('.json')) by.schedules.push(f);
      else if (dir === 'custom' && n.endsWith('.json')) by.custom.push(f);
      else if (dir === 'videos' && /\.(mp4|m4v|webm|mov)$/.test(n)) by.videos.push(f);
      else if (dir === 'templates' && n.endsWith('.json')) by.templates.push(f);
      else if (dir === 'reports' && /^song usage .*\.json$/.test(n)) by.reports.push(f);   // 1.4.3: the songs shown (the CCLI report)
    }
    const { songs, bibles, backgrounds, schedules, custom, videos } = by;
    if (!songs.length && !bibles.length && !backgrounds.length && !schedules.length && !custom.length) {
      toast('No Songs, Bibles or Backgrounds folder found there. Choose the folder that contains them (for example “WorshipLink Starter Library”).', 'warn', 'libimport', 9000);
      return report;
    }
    if (!quiet && !confirm(`Import ${libInto()}: ${songs.length} songs, ${bibles.length} Bibles, ${backgrounds.length} backgrounds${schedules.length ? `, ${schedules.length} schedules` : ''}${custom.length ? `, ${custom.length} presentations` : ''}?\n\nSongs that are already there are updated; Bibles and backgrounds that are already there are kept.`)) return report;
    if (songs.length) {
      const entries = [];
      for (const f of songs) { try { entries.push({ name: f.name, text: CMZip.decodeText(await readFile(f)) }); } catch (e) { toast(`${f.name}: ${e.message}`, 'warn'); report.problems++; } }
      let r;
      try { r = await importSongFiles(entries, { job: opts && opts.job }); reportSongImport(r); } catch (err) { toast('Song import failed: ' + err.message, 'warn'); report.problems += entries.length; return report; }
      report.problems += r.notSaved || 0;
      if (r.stopped) return report;
    }
    if (bibles.length) {
      const list = [];
      for (const f of bibles) list.push({ name: f.name, bytes: await readFile(f) });
      await importBibleFiles(list, { skipExisting: true, report });
    }
    if (backgrounds.length) await importBackgrounds(backgrounds, false, { skipExisting: true, report });
    let nSched = 0;
    for (const f of schedules) {
      try {
        const data = JSON.parse(CMZip.decodeText(await readFile(f)));
        if (!isKind(data, 'schedule')) continue;
        await LIB().writeSchedule(f.name, data); nSched++;
      } catch (e) { toast(`${f.name}: ${e.message}`, 'warn'); report.problems++; }
    }
    for (const f of custom) {
      try {
        const data = JSON.parse(CMZip.decodeText(await readFile(f)));
        if (!isKind(data, 'custom') || !data.id) continue;
        await LIB().writeCustom(f.name, data); nSched++;
      } catch (e) { toast(`${f.name}: ${e.message}`, 'warn'); report.problems++; }
    }
    for (const f of by.templates) {
      try {
        const data = JSON.parse(CMZip.decodeText(await readFile(f)));
        if (!isKind(data, 'template')) continue;
        await LIB().writeTemplate(f.name, data); nSched++;
      } catch (e) { toast(`${f.name}: ${e.message}`, 'warn'); report.problems++; }
    }
    if (by.reports.length) {   // kept when the library doesn't have a file of that name yet (each computer's months are its own)
      try {
        const have = new Set((await LIB().listReports()).map(x => x.name.toLowerCase()));
        for (const f of by.reports) {
          if (have.has(f.name.toLowerCase())) continue;
          try { const data = JSON.parse(CMZip.decodeText(await readFile(f))); if (isKind(data, 'usage')) await LIB().writeReport(f.name, data); } catch (e) { report.problems++; }
        }
        USAGE.cache.clear();
      } catch (e) { report.problems++; }
    }
    if (videos.length) {
      const have = new Set((await LIB().listVideos()).map(x => x.name));
      const todo = cloudFit(videos.filter(f => !have.has(f.name)), f => f.size, f => videoLabel(f.name));   // (0.0.1: its name as people know it)   // 1.5.0: (Cloudflare: CLOUD_MAX at most)
      // 1.5.0: a progress card (or the bigger job's): the video, and MB of all of them; Cancel leaves the rest out
      const parent = opts && opts.job, totalBytes = todo.reduce((a, f) => a + f.size, 0);
      const job = !todo.length ? null : parent || startJob({ title: `${offlineMode() ? 'Saving' : 'Uploading'} ${todo.length === 1 ? 'a video' : todo.length + ' videos'} ${libTo()}`, label: 'Video upload', cancel: true });
      let k = 0, before = 0;
      for (const f of todo) {
        k++;
        if (job.cancelled) break;
        try {
          await LIB().writeVideo(f.name, f, done => { job.set({ detail: `Video ${k} of ${todo.length}, ${videoLabel(f.name)}`, done: k - 1, total: todo.length, unit: false, bytes: before + done, totalBytes }); job.check(); });
        } catch (e) { if (isCancel(e)) break; toast(`${f.name}: ${e.message}`, 'warn'); report.problems++; }
        before += f.size;
      }
      if (job && !parent) {
        if (job.cancelled) { job.end(); toast(`Video upload cancelled: ${k - 1} of ${todo.length} ${offlineMode() ? 'saved' : 'uploaded'}. Import the folder again to add the rest.`, '', 'vidup', 9000); }
        else job.done(`${todo.length} ${todo.length === 1 ? 'video' : 'videos'} ${offlineMode() ? 'saved' : 'uploaded'} ${libTo()}.`, { title: 'Videos uploaded', plain: 'Videos uploaded', ms: 2500 });
      }
    }
    await libraryReload();
    renderSongs(); renderBibleSelect(); renderBackgrounds();
    if (!quiet) toast(`Library folder imported: ${S.songs.length} songs, ${[...S.bibles.values()].filter(x => x.file).length} Bibles and ${S.backgrounds.size} backgrounds are now ${libIn()}${nSched ? ` (plus ${nSched} schedules and presentations)` : ''}.`, '', 'libimport', 9000);
    switchTab('songs');
    return report;
  }

  /* ================= Schedule: synced through Google Drive =================
     The open schedule is one file, Schedules/<name>.json. Each change is saved there by itself a moment later
     (online and signed in only, like the rest of the library) and every device checks for changes about every
     15 seconds, so a schedule made on one computer shows up on the others. If two devices change the same schedule
     at the same moment, the changes are merged item by item (every item has its own id), so neither is lost.
     Without Google Drive (nothing signed in yet) the schedule stays on this device: Save / Open use a file. */
  const SCHED_SAVE_MS = 1200, SCHED_POLL_MS = 15000;
  const schedFile = name => name + '.json';
  const schedTitle = file => String(file || '').replace(/\.json$/i, '');
  const cleanName = n => String(n || '').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80);
  const copyItems = items => JSON.parse(JSON.stringify(items || []));
  /* Version bookkeeping for merging. Every save gets a new rev; the file lists the revs it grew from (history).
     base: the items of the version this device has (rev); prevRev/prevBase: the version its own last save grew from.
     If another device saved without having seen this device's last save (both saved at the same moment), its file
     does not list our rev but does list prevRev — the two saves are then merged from prevBase, so neither is lost. */
  const blankMeta = base => ({ id: '', mtime: 0, rev: '', history: [], base: base || null, prevRev: '', prevBase: null });
  const metaFrom = (entry, data, items) => ({ id: entry.id || '', mtime: entry.mtime || 0, rev: (data && data.rev) || '', history: (data && Array.isArray(data.history)) ? data.history.slice(0, 40) : [], base: copyItems(items), prevRev: '', prevBase: null });
  function mergeBaseFor(remote) {
    const h = Array.isArray(remote && remote.history) ? remote.history : [], m = S.schedMeta;
    if (m.rev && h.includes(m.rev)) return m.base || [];
    if (m.prevRev && h.includes(m.prevRev)) return m.prevBase || [];
    return m.base || [];
  }
  // Items of an older schedule file may have no id: give them one every device works out the same way.
  // 1.4.3: an item that can't be anything is left out — a Bible passage without its translation, book and chapter, a song
  // without an id or a title (before, one such item, from a damaged schedule file or a phone, stopped the schedule from
  // being drawn on every computer that opened it). A kind this version doesn't know is kept, as before.
  const validItem = it => !!it && typeof it === 'object' && typeof it.type === 'string' && !!it.type
    && (it.type !== 'bible' || (typeof it.bibleId === 'string' && !!it.bibleId && Number.isFinite(it.book) && Number.isFinite(it.chapter)))
    && (it.type !== 'song' || (typeof it.songId === 'string' && !!it.songId) || (typeof it.title === 'string' && !!it.title));
  const normalizeItems = items => (Array.isArray(items) ? items : []).filter(validItem)
    .map((it, i) => (it.uid ? it : { ...it, uid: `l${i}_${it.type}` }));

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // Before switching to another schedule: let a save or check that is running finish, and save what is pending.
  // 17.7.3: waits for a save in progress only. A check for changes (poll) only reads, and a schedule switched to
  // meanwhile is safe (the poll compares S.schedEpoch); waiting for it made New take 15 s when a request hung.
  async function settleSchedule() {
    for (let k = 0; k < 150 && S.schedSaving; k++) await sleep(100);
    if (S.schedDirty && editable()) await flushSchedule();
  }
  function persistSchedule() {
    CMStore.setKV('schedule', S.schedule);
    CMStore.setKV('schedmeta', { ...S.schedMeta, name: S.scheduleName, dirty: S.schedDirty });
  }
  // The schedule was changed on this device: keep it here and save it to Google Drive shortly.
  function scheduleEdited() {
    S.schedSeq++;
    if (S.folder) S.schedDirty = true;
    persistSchedule(); renderSchedHead();
    clearTimeout(S.schedTimer);
    if (S.folder) S.schedTimer = setTimeout(flushSchedule, SCHED_SAVE_MS);
  }
  // Replaces the items, keeping Live, Preview and the chosen section on the same items where they still exist.
  function setScheduleItems(items) {
    const uidAt = i => (i >= 0 && S.schedule[i] ? S.schedule[i].uid : null);
    const liveUid = S.live ? uidAt(S.live.schedIndex) : null, pvUid = S.preview ? uidAt(S.preview.schedIndex) : null;
    S.schedule = items;
    const at = u => (u ? S.schedule.findIndex(x => x.uid === u) : -1);
    if (S.live) S.live.schedIndex = at(liveUid);
    if (S.preview) S.preview.schedIndex = at(pvUid);
    if (S.schedTarget && at(S.schedTarget) < 0) S.schedTarget = null;
    renderSchedule(); renderLive(); renderPreview();
  }
  // This device's schedule stops being a Drive file (deleted elsewhere, or a backup was restored). It is saved
  // again, under a new name, as soon as it is changed.
  function detachSchedule(items) {
    S.schedEpoch++;
    S.scheduleName = ''; S.schedMeta = blankMeta(); S.schedDirty = false;
    if (items) setScheduleItems(items);
    persistSchedule(); renderSchedHead();
  }

  /* Three-way merge by item id. base: the items as this device last saved/loaded them; local: now on this device;
     remote: now in Google Drive. Removals and additions on either side are kept; an item changed on this device
     (a renamed section) keeps this device's version; the order is the one of the side that moved items (Drive's if
     both did). New items go before the item that followed them on their side. */
  function mergeScheduleItems(base, local, remote) {
    const B = new Map(base.map(x => [x.uid, x])), L = new Map(local.map(x => [x.uid, x])), R = new Map(remote.map(x => [x.uid, x]));
    const order = list => list.filter(x => B.has(x.uid) && L.has(x.uid) && R.has(x.uid)).map(x => x.uid).join('\n');
    const frame = order(local) !== order(base) && order(remote) === order(base) ? local : remote;
    const other = frame === local ? remote : local;
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const out = frame.filter(x => !(B.has(x.uid) && (!L.has(x.uid) || !R.has(x.uid)))).map(x => {
      const b = B.get(x.uid), l = L.get(x.uid), r = R.get(x.uid);
      return l && b && !same(l, b) ? l : (r || l);
    });
    // Items new on the other side go before the item that follows them there (at the end if none does).
    for (let i = other.length - 1; i >= 0; i--) {
      const x = other[i];
      if (B.has(x.uid) || out.some(y => y.uid === x.uid)) continue;
      let at = out.length;
      for (let j = i + 1; j < other.length; j++) { const k = out.findIndex(y => y.uid === other[j].uid); if (k >= 0) { at = k; break; } }
      out.splice(at, 0, x);
    }
    return out;
  }

  function scheduleData(items, rev, history) {
    const songs = new Map();
    items.forEach(i => { if (i.type === 'song') { const sg = resolveSong(i); if (sg) { const { _t, _l, ...p } = sg; songs.set(p.id, p); } } });
    return { app: 'worshiplink-schedule', version: 2, name: S.scheduleName, rev: rev || '', history: history || [], items, songs: [...songs.values()], updated: Date.now() };
  }
  const findOpenSchedule = list => (S.schedMeta.id && list.find(x => x.id === S.schedMeta.id))
    || (S.scheduleName && list.find(x => x.name.toLowerCase() === schedFile(S.scheduleName).toLowerCase())) || null;
  function uniqueScheduleName(base, list) {
    const taken = new Set(list.map(x => x.name.toLowerCase()));
    const root = cleanName(base) || 'Service';
    let name = root, k = 2;
    while (taken.has(schedFile(name).toLowerCase())) name = `${root} (${k++})`;
    return name;
  }
  // Remembers which schedules this device has seen; returns the names of new ones made on other devices.
  function noteSchedules(list) {
    S.schedList = list;   // 17.7.3: the last list seen, so New can open at once
    const first = !S.schedKnown;
    if (first) S.schedKnown = new Set();
    const fresh = list.filter(x => x.id && !S.schedKnown.has(x.id) && x.id !== S.schedMeta.id).map(x => schedTitle(x.name));
    list.forEach(x => x.id && S.schedKnown.add(x.id));
    return first ? [] : fresh;
  }
  function cacheSchedule(file, entry, data) {
    S.schedCache = { ...(S.schedCache || {}), [file]: { id: entry.id || '', mtime: entry.mtime, data } };
    CMStore.setKV('schedcache', S.schedCache);
  }

  // Saves the open schedule to Google Drive (merging first if another device changed it meanwhile).
  async function flushSchedule() {
    clearTimeout(S.schedTimer);
    if (!S.schedDirty || S.schedSaving || !S.folder) return;
    if (!editable()) { renderSchedHead(); return; }   // saved when this device is online and signed in again
    S.schedSaving = true; renderSchedHead();
    const seq = S.schedSeq, epoch = S.schedEpoch;
    try {
      const list = await LIB().listSchedules();
      if (epoch !== S.schedEpoch) return;
      noteSchedules(list);
      let cur = findOpenSchedule(list);
      if (!S.scheduleName) {   // first change of a schedule that isn't in Google Drive yet: it gets the date as its name
        S.scheduleName = uniqueScheduleName(`${localDate()} Service`, list);
        S.schedMeta = blankMeta([]); cur = null;
        toast(`Schedule saved ${libTo()} as “${S.scheduleName}”. Click the name above the schedule to rename it.`, '', 'schedname', 8000);
      } else if (cur && cur.name !== schedFile(S.scheduleName)) S.scheduleName = schedTitle(cur.name);   // renamed on another device
      let parent = null;   // the version in Google Drive this save grows from, if another device changed it meanwhile
      if (cur && S.schedMeta.mtime && cur.mtime !== S.schedMeta.mtime) {
        const rd = await LIB().readSchedule(cur.name), remote = normalizeItems(rd.items);
        if (epoch !== S.schedEpoch) return;
        const before = JSON.stringify(S.schedule);
        setScheduleItems(mergeScheduleItems(mergeBaseFor(rd), S.schedule, remote));
        if (JSON.stringify(S.schedule) !== before) toast('This schedule was changed on another device at the same time — both sets of changes are kept.', '', 'schedmerge', 7000);
        parent = { rev: rd.rev || '', history: Array.isArray(rd.history) ? rd.history : [], items: remote };
      }
      const items = copyItems(S.schedule), rev = uid('r');
      const history = [rev, ...(parent ? (parent.history.length ? parent.history : [parent.rev].filter(Boolean)) : S.schedMeta.history || [])].slice(0, 40);
      const data = scheduleData(items, rev, history);
      const e = await LIB().writeSchedule(schedFile(S.scheduleName), data);
      if (epoch !== S.schedEpoch) return;
      S.schedMeta = { id: e.id, mtime: e.mtime, rev, history, base: items,
        prevRev: parent ? parent.rev : S.schedMeta.rev, prevBase: parent ? parent.items : S.schedMeta.base };
      cacheSchedule(schedFile(S.scheduleName), e, data);
      if (S.schedKnown) S.schedKnown.add(e.id);
      S.schedDirty = S.schedSeq !== seq;   // changed again while saving: save once more
      S.schedError = '';
    } catch (err) {
      S.schedError = err.message || 'error';
      if (err.name === 'AuthError') signInLost();
      if (err.name !== 'OfflineError' && err.name !== 'AuthError') toast(`Could not save the schedule ${libTo()}: ` + err.message.replace(/^(Google Drive|Cloudflare): /, ''), 'warn', 'schedsave', err.full ? 15000 : 7000);
    } finally {
      S.schedSaving = false;
      persistSchedule(); renderSchedHead();
      if (S.schedDirty && !S.schedError) S.schedTimer = setTimeout(flushSchedule, 400);
    }
  }

  // Loads changes made on other devices. Runs every ~15 s (and on focus / sign-in) while online and signed in.
  async function pollSchedules(force) {
    // 17.7.3: a check that has not finished after 2 minutes no longer blocks the next ones (requests now time out,
    // so this is only a last safeguard)
    if (S.schedPolling && Date.now() - S.schedPollAt > 120000) S.schedPolling = false;
    if (!inFolder() || !editable() || S.schedPolling || S.schedSaving || S.migrating) return;
    if (!force && document.hidden) return;
    if (S.schedDirty) { flushSchedule(); return; }
    S.schedPolling = true; S.schedPollAt = Date.now();
    const epoch = S.schedEpoch;
    try {
      const list = await LIB().listSchedules();
      const fresh = noteSchedules(list);
      if (S.schedDirty || S.schedSaving || epoch !== S.schedEpoch) return;
      if (S.scheduleName || S.schedMeta.id) {
        const cur = findOpenSchedule(list);
        if (!cur) {
          if (S.schedMeta.id) {
            const was = S.scheduleName;
            detachSchedule();
            toast(`“${was}” was deleted from ${libWord()} on another device. It is still shown here; change it to save it again, or use New or Open.`, 'warn', 'scheddel', 10000);
          }
        } else {
          if (cur.name !== schedFile(S.scheduleName)) { S.scheduleName = schedTitle(cur.name); persistSchedule(); renderSchedHead(); }
          if (cur.mtime !== S.schedMeta.mtime) {
            const data = await LIB().readSchedule(cur.name);
            if (S.schedDirty || S.schedSaving || epoch !== S.schedEpoch) return;   // changed here meanwhile: saving merges the two
            const items = normalizeItems(data.items), m = S.schedMeta;
            const h = Array.isArray(data.history) ? data.history : [];
            // Saved on another device at the same moment as this device's last save, without seeing it: merge.
            const sibling = !!(m.rev && !h.includes(m.rev) && m.prevRev && h.includes(m.prevRev));
            const merged = sibling ? mergeScheduleItems(m.prevBase || [], S.schedule, items) : items;
            S.schedMeta = metaFrom(cur, data, items);
            cacheSchedule(cur.name, cur, data);
            if (JSON.stringify(merged) !== JSON.stringify(S.schedule)) { setScheduleItems(merged); S.schedNote = Date.now(); }
            if (sibling && JSON.stringify(merged) !== JSON.stringify(items)) {
              toast('This schedule was changed on another device at the same time — both sets of changes are kept.', '', 'schedmerge', 7000);
              S.schedSeq++; S.schedDirty = true; S.schedTimer = setTimeout(flushSchedule, 300);
            }
            persistSchedule(); renderSchedHead();
          }
        }
      } else if (!S.schedule.length && list.length && !S.schedAutoOpened) {
        // Nothing open on this device: open the schedule changed most recently (e.g. made on another computer).
        S.schedAutoOpened = true;
        await openScheduleEntry(list[0]);
        return;
      }
      if (fresh.length && (S.scheduleName || S.schedule.length)) toast(`New schedule ${libIn()}: “${fresh[0]}”. Use Open to switch to it.`, '', 'schednew', 9000);
    } catch (e) { if (e.name === 'AuthError') signInLost(); /* else offline: tried again later */ }
    finally { S.schedPolling = false; }
  }

  // Header of the Schedule panel: the name (click to rename) and whether it is saved.
  // 1.4.3: the schedule's head has more buttons (Export…, Import…; Save too before signing in). When they don't fit
  // beside the word Schedule (a narrow panel on a laptop), the word steps aside; if they still don't, they wrap.
  function fitSchedHead() {
    const sp = $('.panel.schedule'), a = $('.schedule .head-actions');
    if (!sp || !a || !sp.clientWidth) return;
    sp.classList.toggle('io-names', sp.clientWidth >= 380);
    sp.classList.remove('head-tight');
    if (a.offsetHeight > 44) sp.classList.add('head-tight');   // wrapped onto a second row
  }
  function renderSchedHead() {
    const drive = !!S.folder;
    $('#schedSave').hidden = drive;
    $('#schedOpen').title = drive ? `Open a schedule from ${libWord()}` : 'Open a schedule file';
    $('#schedNew').title = drive ? `Start a new schedule (saved ${libIn()})` : 'Start a new empty schedule';
    const ro = schedReadOnly();
    document.body.classList.toggle('sched-ro', ro);
    $('#schedBar').hidden = !drive;
    if (!drive) return;
    const nb = $('#schedName');
    nb.textContent = S.scheduleName || (S.schedule.length ? (offlineMode() ? 'Not saved yet' : `Not ${libIn()} yet`) : 'No schedule open');
    nb.classList.toggle('unnamed', !S.scheduleName);
    nb.title = S.scheduleName ? 'Click to rename this schedule' : `It is saved ${libTo()} (with the date as its name) as soon as you change it`;
    let txt = '', cls = '', tip = '';
    if (ro) {
      cls = 'ro';
      if (offlineMode()) { txt = 'Read-only'; tip = 'The library folder on this computer can’t be used, so nothing can be saved (Settings → Data).'; }
      else if (S.cloud) {   // 1.0.2: online without the church password it said "offline", and to sign in to Google
        txt = noNet() ? 'Read-only · offline' : 'Read-only';
        tip = noNet() ? 'The schedule can be changed again when the internet is back.' : 'Enter the church password (the button at the top) to change the schedule.';
      } else { txt = S.folder.status !== 'connected' ? 'Read-only · signed out' : 'Read-only · offline'; tip = 'The schedule can be changed again when this device is online and signed in to Google.'; }
    }
    else if (S.schedSaving || (S.schedDirty && !S.schedError)) { txt = 'Saving…'; cls = 'busy'; }
    else if (S.schedDirty) { txt = 'Not saved yet'; cls = 'ro'; tip = S.schedError; }
    else if (S.scheduleName) {
      const fresh = S.schedNote && Date.now() - S.schedNote < 8000;
      txt = fresh ? 'Updated' : 'Saved'; cls = 'ok';
      tip = fresh ? 'Changed on another device a moment ago' : offlineMode() ? `Saved on this computer (Offline mode)${S.schedMeta.mtime ? ' · ' + fmtDate(S.schedMeta.mtime) : ''}. Other devices don’t see it.` : `Saved ${libIn()}${S.schedMeta.mtime ? ' · ' + fmtDate(S.schedMeta.mtime) : ''}. Every device with this schedule open gets changes within about 15 seconds.`;
      if (fresh) setTimeout(renderSchedHead, 8200);
    }
    const st = $('#schedState');
    st.textContent = txt; st.className = 'sched-state ' + cls; st.title = tip;
    fitSchedHead();
  }

  async function renameSchedule() {
    if (!S.folder || !canEdit()) return;
    const typed = await askText('Rename schedule', 'Schedule name:', S.scheduleName || `${localDate()} Service`, 'Rename');
    if (typed == null || !canEdit()) return;
    const name = cleanName(typed);
    if (!name || name === S.scheduleName) return;
    try {
      await settleSchedule();
      const list = await LIB().listSchedules();
      const cur = findOpenSchedule(list);
      if (list.some(x => x.name.toLowerCase() === schedFile(name).toLowerCase() && (!cur || x.id !== cur.id))) { toast(`There is already a schedule called “${name}”.`, 'warn'); return; }
      if (cur) {
        const mtime = await LIB().renameSchedule(cur.name, schedFile(name));
        if (S.schedCache && S.schedCache[cur.name]) { const c = S.schedCache[cur.name]; delete S.schedCache[cur.name]; cacheSchedule(schedFile(name), { id: cur.id, mtime: c.mtime === cur.mtime ? mtime : c.mtime }, c.data); }
        if (S.schedMeta.mtime === cur.mtime) S.schedMeta.mtime = mtime;   // this device is up to date: still is
        S.schedMeta.id = cur.id;
        S.scheduleName = name;
        persistSchedule();
      } else { S.scheduleName = name; scheduleEdited(); }   // not in Google Drive yet: saved under this name
      renderSchedHead();
      toast(`Schedule renamed to “${name}”`);
    } catch (e) { toast('Could not rename: ' + e.message, 'warn'); }
  }

  async function newSchedule() {
    if (!S.folder) {   // this device only
      if (S.schedule.length && !confirm('Start a new, empty schedule? (Save the current one first if you need it.)')) return;
      S.schedTarget = null; setScheduleItems([]); setPreview(null); persistSchedule();
      return;
    }
    if (!canEdit()) return;
    if (!S.scheduleName && S.schedule.length && !confirm(`The schedule shown now is not saved ${libIn()}. Start a new one anyway? (It is not kept.)`)) return;
    // 17.5: the New schedule dialog — a name, and a blank schedule or a template to start from.
    // 17.7.3: it opens at once with the last list of schedules seen; the fresh list from Google Drive follows.
    const NS = S.newSched = { list: S.schedList || [], fresh: null, templates: null, pick: '', named: false };
    $('#nsName').value = uniqueScheduleName(`${localDate()} Service`, NS.list);
    renderTemplateList();
    $('#newSchedDialog').showModal();
    $('#nsName').focus(); $('#nsName').select();
    NS.fresh = LIB().listSchedules().then(list => {
      NS.list = list;
      if (S.newSched === NS && !NS.named) $('#nsName').value = uniqueScheduleName(`${localDate()} ${NS.pick ? schedTitle(NS.pick) : 'Service'}`, list);
      return true;
    }, () => false);
    try { NS.templates = await LIB().listTemplates(); } catch (e) { NS.templates = []; NS.error = e.message; }
    if (S.newSched === NS) renderTemplateList();
  }
  // Templates (17.5): Templates/<name>.json in Google Drive.
  const TPL_ICON = '<svg class="ic"><use href="#i-slides"/></svg>';
  function templateSummary(items) {
    const n = t => items.filter(i => i.type === t).length;
    const parts = [[n('section'), 'section'], [n('song'), 'song'], [n('bible'), 'reading'], [n('custom'), 'presentation']].filter(x => x[0]).map(([k, w]) => `${k} ${w}${k === 1 ? '' : 's'}`);
    return parts.join(' · ') || 'empty';
  }
  function renderTemplateList() {
    const NS = S.newSched; if (!NS) return;
    // 17.7.6: a labelled list whose rows can be reached with Tab / ↑ ↓ and picked with Enter or Space
    const row = on => `role="listitem" tabindex="0" aria-current="${on ? 'true' : 'false'}"`;
    const rows = [`<div class="ns-row ${!NS.pick ? 'on' : ''}" ${row(!NS.pick)} data-tpl=""><svg class="ic"><use href="#i-plus"/></svg><span><b>Blank schedule</b><small>Start with an empty schedule</small></span></div>`];
    if (NS.templates == null) rows.push('<div class="empty muted">Looking for templates…</div>');
    else if (!NS.templates.length) rows.push(`<div class="empty muted">${NS.error ? 'Could not read the templates: ' + esc(NS.error) : 'No templates yet. Build a schedule, then save it as a template below.'}</div>`);
    else NS.templates.forEach(t => {
      const title = schedTitle(t.name), c = NS.cache && NS.cache[t.name];
      rows.push(`<div class="ns-row ${NS.pick === t.name ? 'on' : ''}" ${row(NS.pick === t.name)} data-tpl="${esc(t.name)}">${TPL_ICON}<span><b>${esc(title)}</b><small>${c ? esc(templateSummary(c.items || [])) : 'Template · changed ' + esc(fmtDate(t.mtime))}</small></span>
        <button type="button" class="x" data-tpl-del="${esc(t.name)}" title="Delete this template"><svg class="ic"><use href="#i-x"/></svg></button></div>`);
    });
    $('#nsList').innerHTML = rows.join('');
  }
  async function pickTemplate(name) {
    const NS = S.newSched; if (!NS) return;
    NS.pick = name;
    if (!NS.named) $('#nsName').value = uniqueScheduleName(`${localDate()} ${name ? schedTitle(name) : 'Service'}`, NS.list);
    renderTemplateList();
    if (name && !(NS.cache && NS.cache[name])) {
      try { const d = await LIB().readTemplate(name); NS.cache = { ...(NS.cache || {}), [name]: d }; renderTemplateList(); } catch (e) { /* shown when creating */ }
    }
  }
  async function createScheduleFromDialog() {
    const NS = S.newSched; if (!NS || !canEdit()) return;
    const wanted = cleanName($('#nsName').value);
    if (!wanted) { $('#nsName').focus(); return; }
    let items = [];
    if (NS.pick) {
      let tpl = NS.cache && NS.cache[NS.pick];
      try { if (!tpl) tpl = await LIB().readTemplate(NS.pick); } catch (e) { toast('Could not read the template: ' + e.message, 'warn'); return; }
      if (!isKind(tpl, 'template')) { toast('That file is not a schedule template.', 'warn'); return; }
      // every item gets a new id: the new schedule is its own, and merging between devices keeps working
      items = normalizeItems(tpl.items).map(it => ({ ...it, uid: uid(it.type === 'section' ? 's' : 'i') }));
    }
    $('#newSchedDialog').close();
    S.newSched = null;
    if (!(await NS.fresh)) {   // the list from Google Drive did not come: try once more before naming the file
      try { NS.list = await LIB().listSchedules(); } catch (e) { toast(`Could not read the schedules ${libIn()}: ` + e.message, 'warn'); return; }
    }
    await settleSchedule();   // the schedule open now is saved first
    const name = uniqueScheduleName(wanted, NS.list);
    if (name !== wanted) toast(`“${wanted}” already exists, so the new schedule is called “${name}”.`, 'warn', 'schedname', 7000);
    S.schedTarget = null; S.schedEpoch++;
    setScheduleItems(items);
    setPreview(null);
    S.scheduleName = name; S.schedMeta = blankMeta([]);
    S.schedAutoOpened = true;
    scheduleEdited();
    await flushSchedule();   // the file is made at once, so the other devices see the new schedule
    if (NS.pick) {
      const missing = items.filter(i => (i.type === 'song' || i.type === 'custom') && itemInfo(i).missing).length;
      toast(`New schedule “${name}” from the template “${schedTitle(NS.pick)}”${missing ? ` — ${missing} item${missing === 1 ? '' : 's'} not found in the library` : ''}.`, missing ? 'warn' : '', 'schedname', 7000);
    }
  }
  async function saveAsTemplate() {
    if (!S.folder || !canEdit()) return;
    if (!S.schedule.length) { toast('The open schedule is empty — add sections and items first, then save it as a template.', 'warn', 'tpl', 7000); return; }
    let list = [];
    try { list = await LIB().listTemplates(); } catch (e) { toast(`Could not read the templates ${libIn()}: ` + e.message, 'warn'); return; }
    const guess = (S.scheduleName || 'Sunday service').replace(/^\d{4}-\d{2}-\d{2}\s*/, '') || 'Sunday service';
    const typed = await askText('Save as a template', 'Template name (for example: Sunday service, Communion Sunday):', guess, 'Save template');
    const name = cleanName(typed || '');
    if (!name || !canEdit()) return;
    const file = schedFile(name), exists = list.some(t => t.name.toLowerCase() === file.toLowerCase());
    if (exists && !confirm(`There is already a template called “${name}”. Replace it with the open schedule?`)) return;
    const items = copyItems(S.schedule);
    const base = scheduleData(items);
    const data = { app: 'worshiplink-template', version: 1, name, items, songs: base.songs, updated: Date.now() };
    try { await LIB().writeTemplate(exists ? list.find(t => t.name.toLowerCase() === file.toLowerCase()).name : file, data); }
    catch (e) { toast('Could not save the template: ' + e.message, 'warn'); return; }
    toast(`Template “${name}” saved (${templateSummary(items)}). Use New to start a schedule from it.`, '', 'tpl', 7000);
    if (S.newSched) { S.newSched.templates = await LIB().listTemplates().catch(() => S.newSched.templates); S.newSched.cache = { ...(S.newSched.cache || {}), [file]: data }; renderTemplateList(); }
  }

  // Opens a schedule from Google Drive (or from this device's saved copy while offline).
  async function openScheduleEntry(entry, data) {
    data = data || await scheduleRead(entry.name);
    if (!isKind(data, 'schedule')) throw new Error('Not a schedule file');
    const items = normalizeItems(data.items);
    const cached = S.schedCache && S.schedCache[entry.name];
    S.schedEpoch++;
    S.scheduleName = schedTitle(entry.name);
    S.schedMeta = metaFrom({ id: entry.id || (cached && cached.id) || '', mtime: entry.mtime || (cached && cached.mtime) || 0 }, data, items);
    S.schedDirty = false; S.schedTarget = null; S.schedAutoOpened = true;
    if (S.live) S.live.schedIndex = -1;
    if (S.preview) S.preview.schedIndex = -1;
    S.schedule = [];
    setScheduleItems(items);
    persistSchedule(); renderSchedHead();
    const missing = items.filter(i => (i.type === 'song' || i.type === 'custom') && itemInfo(i).missing).length;
    toast(`Opened “${S.scheduleName}” (${items.filter(i => !isSection(i)).length} items)${missing ? ` — ${missing} not found in the library` : ''}`, missing ? 'warn' : '');
  }

  // Saved schedules: from Google Drive when online, otherwise the copies kept on this device.
  async function scheduleList() {
    if (inFolder() && !S.folder.offline) { try { return await LIB().listSchedules(); } catch (e) { /* use the saved copies */ } }
    return Object.entries(S.schedCache || {}).map(([name, v]) => ({ name, mtime: v.mtime, id: v.id || '' })).sort((a, b) => b.mtime - a.mtime);
  }
  async function scheduleRead(name) {
    const c = S.schedCache && S.schedCache[name];
    if (inFolder() && !S.folder.offline) { try { return await LIB().readSchedule(name); } catch (e) { if (!c) throw e; } }
    if (c) return c.data;
    throw new Error('This schedule has not been saved on this device yet');
  }
  // Offline copies of every schedule in Google Drive (part of each library sync).
  async function syncSchedules() {
    const list = await LIB().listSchedules();
    const cache = S.schedCache || {}, next = {};
    for (const it of list) {
      const c = cache[it.name];
      next[it.name] = c && c.mtime === it.mtime ? { ...c, id: it.id } : { id: it.id, mtime: it.mtime, data: await LIB().readSchedule(it.name) };
    }
    S.schedCache = next;
    await CMStore.setKV('schedcache', next);
  }
  async function openScheduleDialog() {
    const list = await scheduleList();
    S.schedDlg = list;
    const isOpen = x => (S.schedMeta.id && x.id === S.schedMeta.id) || (S.scheduleName && x.name.toLowerCase() === schedFile(S.scheduleName).toLowerCase());
    $('#schedFiles').innerHTML = list.length ? list.map((x, i) => `<div class="sfile ${isOpen(x) ? 'is-open' : ''}" data-k="${i}">
        <span><b>${esc(schedTitle(x.name))}</b><small>${isOpen(x) ? 'Open now · ' : ''}changed ${esc(fmtDate(x.mtime))}</small></span>
        <button type="button" class="btn sm primary" data-open ${isOpen(x) ? 'disabled' : ''}>Open</button>
        <button type="button" class="btn sm ghost danger" data-remove>Delete</button></div>`).join('')
      : `<div class="empty">No schedules in ${libWord()} yet.</div>`;
    if (!editable()) $('#schedFiles').insertAdjacentHTML('afterbegin', `<p class="hint" style="margin:0 0 6px">${S.folder && S.folder.offline ? 'Offline — showing the copies saved on this device. Opening one shows it read-only until the internet is back.' : offlineMode() ? 'Read-only — the library folder on this computer can’t be used (Settings → Data).' : S.cloud ? 'Read-only — enter the church password (the button at the top) to make changes.' : 'Read-only — sign in to Google to see the latest and to make changes.'}</p>`);
    $('#schedDialog').showModal();
  }

  // This device only (no Google Drive): schedule files
  async function loadScheduleData(data, name) {
    if (!isKind(data, 'schedule')) throw new Error('Not a schedule file');
    S.schedTarget = null; S.schedEpoch++;
    if (S.live) S.live.schedIndex = -1;
    S.schedule = [];
    setScheduleItems(normalizeItems(data.items)); setPreview(null); persistSchedule();
    toast(`Opened schedule “${name || 'schedule'}” (${S.schedule.filter(i => !isSection(i)).length} items)`);
  }
  function scheduleToFile() {
    if (!S.schedule.length) { toast('The schedule is empty', 'warn'); return; }
    download(`schedule-${localDate()}.json`, new Blob([JSON.stringify(scheduleData(S.schedule), null, 1)], { type: 'application/json' }));
  }
  async function scheduleFromFile(f) {
    try {
      await loadScheduleData(JSON.parse(await f.text()), f.name.replace(/\.json$/i, ''));
    } catch (e) { toast('Could not open: ' + e.message, 'warn'); }
  }

  /* ================= 1.4.3: Export… and Import… a schedule, for another computer =================
     Export… puts the open schedule into one zip file, with the songs, the presentations (their pictures are inside
     them) and the videos it uses, in folders named as in the library: Schedules, Songs, Custom, Videos. Bibles stay
     out: a passage only names its translation, and the other computer uses its own. Import… reads such a zip and
     lists what is in it, each with an action: New or Cancel when this computer doesn't have it; Keep existing,
     Replace or Keep both when it does (a song with the same title and artist; the same presentation, or one of the
     same name; a video is the same file when it has the same name). Then the schedule is saved under its own name,
     never over another one ("(2)" when the name is taken), and opened. */
  const SX_README = 'A WorshipLink schedule, with the songs, presentations and videos it uses.\r\n\r\n'
    + 'To open it on another computer: in WorshipLink, Schedule → Import…, then choose this zip file (no need to unzip it).\r\n'
    + 'The Bibles are not in it: the other computer uses its own, and Import says if one is missing there.\r\n';
  const SX_INFO = 'WorshipLink export.json';
  const videoMime = n => /\.webm$/i.test(n) ? 'video/webm' : /\.mov$/i.test(n) ? 'video/quicktime' : 'video/mp4';
  async function videoBlob(name) {
    const v = await CMStore.getKV('video:' + name, null);
    if (v && v.blob) return v.blob;
    const url = S.videoURLs.get(name);
    if (url) { try { return await (await fetch(url)).blob(); } catch (e) { /* from the library instead */ } }
    return LIB().readVideo(name);
  }
  function customData(c) {
    const cached = S.customCache && S.customCache[c.file];
    const d = cached && cached.data;
    if (isKind(d, 'custom') && String(d.id) === c.id) return d;
    const out = { app: 'worshiplink-custom', version: 1, id: c.id, title: c.title, slides: c.slides, updated: Date.now() };
    if (c.loopSlides) { out.loopSlides = true; out.slideSecs = c.slideSecs; }
    return out;
  }
  const passage = it => CMBible.refLabel(CMBible.standardName(it.book), it.chapter, it.from, it.to);
  function schedUses(items) {
    const songs = new Map(), customs = new Map(), videos = new Map(), bibles = new Map(), missing = [];
    for (const it of items) {
      if (it.type === 'song') { const s = resolveSong(it); if (s) songs.set(s.id, s); else missing.push(it.title || 'A song'); }
      else if (it.type === 'custom') { const c = resolveCustom(it); if (c) customs.set(c.id, c); else missing.push(it.title || 'A presentation'); }
      else if (it.type === 'bible') {
        for (const id of [it.bibleId, it.bibleId2]) {
          if (!id || typeof id !== 'string') continue;
          const b = S.bibles.get(id), e = bibles.get(id) || { id, abbr: b ? b.abbr : id.toUpperCase(), refs: [] };
          if (id === it.bibleId) e.refs.push(passage(it));
          bibles.set(id, e);
        }
      }
    }
    for (const c of customs.values()) for (const sl of c.slides) {
      if (sl.layout !== 'video' || !sl.video) continue;
      const v = videos.get(sl.video) || { name: sl.video, users: [], size: 0 };
      if (!v.users.includes(c.title)) v.users.push(c.title);
      videos.set(sl.video, v);
    }
    return { songs, customs, videos, bibles, missing };
  }
  let SX = null;
  async function openSchedExport() {
    if (!S.schedule.some(it => !isSection(it))) { toast('The schedule is empty: add songs, scripture or presentations first.', 'warn'); return; }
    const u = schedUses(S.schedule);
    let have = new Map();
    if (u.videos.size && inFolder()) { try { have = new Map((await LIB().listVideos()).map(v => [v.name, v.size])); } catch (e) { /* sizes unknown */ } }
    for (const v of u.videos.values()) { const c = await CMStore.getKV('video:' + v.name, null); v.size = (c && c.blob && c.blob.size) || have.get(v.name) || 0; }
    const name = S.scheduleName || `Schedule ${localDate()}`;
    SX = { name, u };
    const grp = (t, n, extra) => `<tr class="grp"><th scope="rowgroup" colspan="2">${esc(t)} · ${n}${extra ? ' ' + esc(extra) : ''}</th></tr>`;
    const row = (t, sub, size) => `<tr><th scope="row"><span class="t-name">${esc(t)}</span>${sub ? `<span class="t-sub">${esc(sub)}</span>` : ''}</th><td class="num">${size}</td></tr>`;
    let html = '<thead><tr><th scope="col">In the zip</th><th scope="col" class="num">Size</th></tr></thead><tbody>', total = 2048;
    if (u.songs.size) { html += grp('Songs', u.songs.size); for (const s of u.songs.values()) { const n = CMSongs.toText(s).length; total += n; html += row(s.title, s.artist, fmtSize(n)); } }
    if (u.customs.size) {
      html += grp('Presentations', u.customs.size);
      for (const c of u.customs.values()) { const n = JSON.stringify(customData(c)).length; total += n; const nv = c.slides.filter(x => x.layout === 'video' && x.video).length; html += row(c.title, nWord(c.slides.length, 'slide') + (c.slides.some(x => x.image || x.poster) ? ', with their pictures' : '') + (nv ? `, ${nWord(nv, 'video')}` : ''), fmtSize(n)); }
    }
    if (u.videos.size) { html += grp('Videos', u.videos.size); for (const v of u.videos.values()) { total += v.size; html += row(videoLabel(v.name), 'in ' + v.users.join(', '), v.size ? fmtSize(v.size) : '—'); } }
    if (u.bibles.size) { html += grp('Scripture', [...u.bibles.values()].reduce((n, b) => n + b.refs.length, 0), '(not in the zip)'); for (const b of u.bibles.values()) for (const r of b.refs.length ? b.refs : ['(second translation)']) html += row(`${r} · ${b.abbr}`, `The other computer needs ${b.abbr}`, ''); }
    if (u.missing.length) { html += grp('Not found in the library', u.missing.length, '(left out)'); for (const m of u.missing) html += row(m, '', ''); }
    $('#sxTable').innerHTML = html + '</tbody>';
    $('#sxLead').innerHTML = `<b>${esc(name)}</b> and everything it uses go into one zip file. Copy it to the other computer (a USB stick, an e-mail, a shared folder) and open it there with <b>Import…</b>.`;
    $('#sxSize').textContent = `${cleanName(name) || 'Schedule'}.worshiplink.zip · about ${fmtSize(total)}`;
    $('#sxGo').disabled = false;
    $('#schedExportDialog').showModal();
  }
  // A video's name in the library starts with its presentation's id and a number ("c…-v…-Welcome_loop.mp4")
  const videoLabel = n => String(n).replace(/^c[a-z0-9]+-v[a-z0-9]+-/i, '').replace(/_/g, ' ') || n;
  async function saveSchedZip() {
    if (!SX) return;
    const { name, u } = SX, btn = $('#sxGo');
    btn.disabled = true;
    // 1.5.0: a progress card: the videos (from Google Drive if this computer has no copy), then the zip; Cancel stops it
    const zipName = `${cleanName(name) || 'Schedule'}.worshiplink.zip`;
    const job = startJob({ title: `Making “${zipName}”`, label: 'Schedule zip', cancel: true, steps: u.videos.size ? ['Get the videos', 'Make the zip'] : [] });
    try {
      const files = [], used = new Set();
      const place = (dir, n) => {
        const dot = n.lastIndexOf('.'), base = dot > 0 ? n.slice(0, dot) : n, ext = dot > 0 ? n.slice(dot) : '';
        let f = n, k = 2;
        while (used.has((dir + '/' + f).toLowerCase())) f = `${base} (${k++})${ext}`;
        used.add((dir + '/' + f).toLowerCase());
        return dir + '/' + f;
      };
      const data = scheduleData(copyItems(S.schedule));
      data.name = name;
      files.push({ name: 'Schedules/' + schedFile(cleanName(name) || 'Schedule'), data: JSON.stringify(data, null, 1) });
      for (const s of u.songs.values()) { const f = place('Songs', CMSongs.toFilename(s)); files.push({ name: f, data: CMSongs.toText(s, f.slice(6)) }); }
      for (const c of u.customs.values()) files.push({ name: place('Custom', c.file || customFileName(c.title, new Set())), data: JSON.stringify(customData(c)) });
      let k = 0;
      for (const v of u.videos.values()) {
        k++;
        job.set({ detail: `${videoLabel(v.name)}${inFolder() && !offlineMode() ? ` (from ${libWord()} if this computer has no copy)` : ''}`, done: k - 1, total: u.videos.size, unit: u.videos.size === 1 ? 'video' : 'videos' });
        files.push({ name: place('Videos', v.name), data: await videoBlob(v.name) });
        job.check();
      }
      if (u.videos.size) job.step(1);
      const bibles = {};
      for (const b of u.bibles.values()) bibles[b.id] = b.abbr;
      files.push({ name: SX_INFO, data: JSON.stringify({ app: 'worshiplink-schedule-export', version: 1, schedule: name, made: Date.now(), bibles }, null, 1) });
      files.push({ name: 'READ ME.txt', data: SX_README });
      const blob = await CMZip.writeZipBlob(files, (d, t) => { job.set({ detail: '', bytes: d, totalBytes: t }); job.check(); });
      job.check();
      download(zipName, blob);
      $('#schedExportDialog').close();
      job.done(`${fmtSize(blob.size)}, in Downloads. On the other computer: Schedule → Import…`, { title: `Saved “${zipName}”`,
        plain: `Saved “${zipName}” (${fmtSize(blob.size)}). On the other computer: Schedule → Import…`, ms: 9000 });
    } catch (e) {
      if (isCancel(e) || job.cancelled) { job.end(); toast('The zip was not made (cancelled).', '', 'sxzip', 5000); }
      else job.fail(jobWhy(e) + '.', { title: 'Could not make the zip', plain: 'Could not make the zip: ' + e.message, retry: () => { if ($('#schedExportDialog').open && SX) saveSchedZip(); else openSchedExport(); }, retryLabel: 'Try again' });
    }
    finally { btn.disabled = false; }
  }

  let SI = null;
  const SI_ACT = { new: 'New', cancel: 'Cancel', keep: 'Keep existing', replace: 'Replace', both: 'Keep both' };
  async function openSchedImport(file) {
    if (!canEdit()) return;
    const bad = why => toast(`“${file.name}” can’t be imported: ${why}`, 'warn', 'six', 9000);
    let zip;
    try { zip = await CMZip.openZip(file); } catch (e) { bad(e.message); return; }
    const sched = zip.find(e => /^Schedules\/[^/]+\.json$/i.test(e.name));
    if (!sched) { bad('it isn’t a schedule from Export… (there is no schedule in it).'); return; }
    let data = null, info = {};
    try { data = JSON.parse(CMZip.decodeText(await sched.bytes())); } catch (e) { /* below */ }
    if (!isKind(data, 'schedule')) { bad('its schedule is damaged.'); return; }
    const ie = zip.find(e => e.name === SX_INFO);
    if (ie) { try { info = JSON.parse(CMZip.decodeText(await ie.bytes())) || {}; } catch (e) { /* not needed */ } }
    const zsongs = new Map(), zcustom = new Map(), zvideos = new Map();
    for (const e of zip.filter(x => /^Songs\/[^/]+\.txt$/i.test(x.name))) {
      try { const s = CMSongs.fromFile(e.name.slice(6), CMZip.decodeText(await e.bytes())); if (s.title && s.sections.length) zsongs.set(CMSongs.key(s), s); } catch (err) { /* left out */ }
    }
    for (const s of Array.isArray(data.songs) ? data.songs : []) {   // the songs kept in the schedule file itself
      if (!s || typeof s.title !== 'string' || !s.title.trim() || !Array.isArray(s.sections)) continue;
      const song = { title: s.title, artist: String(s.artist || ''), key: String(s.key || ''), ccli: String(s.ccli || ''), copyright: String(s.copyright || ''),
        sections: s.sections.filter(x => x && Array.isArray(x.lines)).map(x => ({ label: String(x.label || ''), lines: x.lines.map(String) })) };
      if (song.sections.length && !zsongs.has(CMSongs.key(song))) zsongs.set(CMSongs.key(song), song);
    }
    for (const e of zip.filter(x => /^Custom\/[^/]+\.json$/i.test(x.name))) {
      try {
        const d = JSON.parse(CMZip.decodeText(await e.bytes()));
        if (isKind(d, 'custom') && /^[A-Za-z0-9_-]{1,64}$/.test(String(d.id || '')) && Array.isArray(d.slides)) zcustom.set(String(d.id), { ...d, id: String(d.id), title: String(d.title || 'Presentation').slice(0, 120), slides: d.slides.map(cleanCustomSlide) });
      } catch (err) { /* left out */ }
    }
    // a video's name as the app makes them: no path or reserved characters (anything else isn't from Export…)
    for (const e of zip) if (/^Videos\/[^/\\:*?"<>|\u0000-\u001f]{1,200}$/.test(e.name) && !/^\.|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(e.name.slice(7))) zvideos.set(e.name.slice(7), e);
    const items = normalizeItems(data.items);
    const libSongs = new Map(S.songs.map(s => [CMSongs.key(s), s]));
    const R = { file, name: cleanName(data.name || info.schedule || file.name.replace(/(\.worshiplink)?\.zip$/i, '')) || 'Schedule', items, songs: [], customs: [], videos: [], bibles: [], lib: inFolder() };
    const seenSong = new Set(), seenCustom = new Set();
    for (const it of items) {
      if (it.type === 'song') {
        const k = CMSongs.key({ title: it.title || '', artist: it.artist || '' });
        if (seenSong.has(k)) continue;
        seenSong.add(k);
        const z = zsongs.get(k) || null, lib = libSongs.get(k) || (it.songId && S.songMap.get(it.songId) && CMSongs.key(S.songMap.get(it.songId)) === k ? S.songMap.get(it.songId) : null);
        R.songs.push({ k, z, lib, title: (z && z.title) || it.title || 'Song', artist: (z && z.artist) || it.artist || '', same: !!(z && lib && wordsOf(z) === wordsOf(lib)), action: !z ? '' : lib ? 'keep' : 'new' });
      } else if (it.type === 'custom') {
        const z = zcustom.get(String(it.customId)) || [...zcustom.values()].find(c => c.title === it.title) || null;
        const id = z ? z.id : String(it.customId || it.title);
        if (seenCustom.has(id)) continue;
        seenCustom.add(id);
        const lib = z ? (S.customs.get(z.id) || [...S.customs.values()].find(c => c.title.toLowerCase() === z.title.toLowerCase()) || null) : null;
        R.customs.push({ id, itemId: String(it.customId || ''), itemTitle: it.title || '', z, lib, title: z ? z.title : (it.title || 'Presentation'),
          same: !!(z && lib && JSON.stringify(lib.slides) === JSON.stringify(z.slides)), action: !z ? '' : !R.lib ? '' : lib ? 'keep' : 'new' });
      } else if (it.type === 'bible') {
        for (const id of [it.bibleId, it.bibleId2]) {
          if (!id || typeof id !== 'string') continue;
          let b = R.bibles.find(x => x.id === id);
          if (!b) { b = { id, abbr: (S.bibles.get(id) || {}).abbr || (info.bibles && typeof info.bibles[id] === 'string' ? info.bibles[id] : id.toUpperCase()), have: S.bibles.has(id), refs: [] }; R.bibles.push(b); }
          if (id === it.bibleId) b.refs.push(passage(it));
        }
      }
    }
    let haveVideos = new Set();
    if (R.lib && zvideos.size) { try { haveVideos = new Set((await LIB().listVideos()).map(v => v.name)); } catch (e) { /* treated as new */ } }
    for (const [name, entry] of zvideos) {
      const users = R.customs.filter(c => c.z && c.z.slides.some(sl => sl.video === name));
      if (!users.length) continue;
      R.videos.push({ name, entry, users, have: haveVideos.has(name), action: haveVideos.has(name) || !R.lib ? '' : 'new' });
    }
    SI = R;
    renderSchedImport();
    $('#schedImportDialog').showModal();
  }
  const siNeeded = v => v.users.some(c => ['new', 'replace', 'both'].includes(c.action));
  function siSelect(kind, i, r) {
    const opts = r.lib ? ['keep', 'replace', 'both'] : ['new', 'cancel'];
    return `<select data-si="${kind}:${i}" aria-label="${esc(r.title || r.name)}: what to do">${opts.map(o => `<option value="${o}"${o === r.action ? ' selected' : ''}>${SI_ACT[o]}</option>`).join('')}</select>`;
  }
  function renderSchedImport() {
    const R = SI;
    const there = R.songs.filter(s => s.z && s.lib).length + R.customs.filter(c => c.z && c.lib && R.lib).length;
    const fresh = R.songs.filter(s => s.z && !s.lib).length + R.customs.filter(c => c.z && !c.lib && R.lib).length + R.videos.filter(v => !v.have && R.lib).length;
    const missingBibles = R.bibles.filter(b => !b.have).length;
    $('#siSum').innerHTML = `<b>${esc(R.name)}</b>` + (fresh ? `<span class="pill">${fresh} not on this computer</span>` : '') + (there ? `<span class="pill">${there} already on this computer</span>` : '')
      + (missingBibles ? `<span class="pill warn">${nWord(missingBibles, 'translation')} missing</span>` : '');
    const grp = t => `<tr class="grp"><th scope="rowgroup" colspan="3">${esc(t)}</th></tr>`;
    const name = (t, sub) => `<th scope="row"><span class="t-name">${esc(t)}</span>${sub ? `<span class="t-sub">${esc(sub)}</span>` : ''}</th>`;
    let html = '<thead><tr><th scope="col">Item</th><th scope="col">Action</th><th scope="col" class="c-x">On this computer</th></tr></thead><tbody>';
    if (there > 1) html += `<tr class="all-row"><th scope="row">For everything already on this computer</th><td><select id="siAll" aria-label="What to do with everything already on this computer"><option value="">Choose…</option><option value="keep">Keep existing</option><option value="replace">Replace</option><option value="both">Keep both</option></select></td><td class="c-x"></td></tr>`;
    if (R.songs.length) {
      html += grp('Songs');
      R.songs.forEach((s, i) => {
        if (!s.z) { html += `<tr>${name(s.title, s.artist)}<td colspan="2"><span class="st-plain">Not in the zip${s.lib ? ': this computer’s song is used' : ''}</span></td></tr>`; return; }
        html += `<tr>${name(s.title, s.lib ? (s.same ? 'the same words' : 'the words differ from this computer’s copy') : s.artist)}<td>${siSelect('song', i, s)}</td><td class="c-x">${s.lib ? '<span class="st-there">Already there</span>' : '<span class="st-new">Not on this computer</span>'}</td></tr>`;
      });
    }
    if (R.customs.length) {
      html += grp('Presentations');
      R.customs.forEach((c, i) => {
        if (!c.z) { html += `<tr>${name(c.title)}<td colspan="2"><span class="st-plain">Not in the zip</span></td></tr>`; return; }
        if (!R.lib) { html += `<tr>${name(c.title)}<td colspan="2"><span class="st-bad">Presentations need the library: ${cloudMissing() ? 'this website has none yet' : S.cloud ? 'enter the church password first' : 'sign in to Google Drive (or use the desktop app) first'}. Left out.</span></td></tr>`; return; }
        const sub = c.lib ? (c.same ? 'the same slides' : `${nWord(c.z.slides.length, 'slide')} here, ${c.lib.slides.length} on this computer`) : nWord(c.z.slides.length, 'slide');
        html += `<tr>${name(c.title, sub)}<td>${siSelect('custom', i, c)}</td><td class="c-x">${c.lib ? '<span class="st-there">Already there</span>' : '<span class="st-new">Not on this computer</span>'}</td></tr>`;
      });
    }
    if (R.videos.length) {
      html += grp('Videos');
      R.videos.forEach((v, i) => {
        const sub = 'in ' + v.users.map(c => c.title).join(', ');
        if (!R.lib) { html += `<tr>${name(videoLabel(v.name), sub)}<td colspan="2"><span class="st-plain">Left out with its presentation</span></td></tr>`; return; }
        if (v.have) { html += `<tr>${name(videoLabel(v.name), sub)}<td><span class="st-plain">The same file</span></td><td class="c-x"><span class="st-plain">Already there</span></td></tr>`; return; }
        if (!siNeeded(v)) { html += `<tr>${name(videoLabel(v.name), sub)}<td><span class="st-plain">Not needed</span></td><td class="c-x"><span class="st-plain">Its presentation isn’t imported</span></td></tr>`; return; }
        html += `<tr>${name(videoLabel(v.name), sub + ' · ' + fmtSize(v.entry.size))}<td>${siSelect('video', i, v)}</td><td class="c-x"><span class="st-new">Not on this computer</span></td></tr>`;
      });
    }
    if (R.bibles.length) {
      html += grp('Scripture');
      for (const b of R.bibles) for (const r of b.refs.length ? b.refs : ['(second translation)']) {
        html += b.have ? `<tr>${name(`${r} · ${b.abbr}`)}<td><span class="st-plain">${esc(b.abbr)} is on this computer</span></td><td class="c-x"><span class="st-plain">Ready</span></td></tr>`
          : `<tr>${name(`${r} · ${b.abbr}`)}<td colspan="2"><span class="st-bad">${esc(b.abbr)} isn’t on this computer. Add it in Settings → Bible, and the passage will show.</span></td></tr>`;
      }
    }
    $('#siTable').innerHTML = html + '</tbody>';
    siCount();
  }
  function siCount() {
    const R = SI, n = { add: 0, replace: 0, keep: 0, cancel: 0 };
    const count = r => { if (r.action === 'new' || r.action === 'both') n.add++; else if (r.action === 'replace') n.replace++; else if (r.action === 'keep') n.keep++; else if (r.action === 'cancel') n.cancel++; };
    R.songs.forEach(count); R.customs.forEach(count); R.videos.filter(siNeeded).forEach(count);
    $('#siCount').textContent = [`Adds ${n.add}`, n.replace ? `replaces ${n.replace}` : '', n.keep ? `keeps ${n.keep}` : '', n.cancel ? `cancels ${n.cancel}` : ''].filter(Boolean).join(' · ');
  }
  async function runSchedImport() {
    const R = SI;
    if (!R || !canEdit()) return;
    $('#siGo').disabled = true;
    $('#schedImportDialog').close();
    SI = null;
    let added = 0, replaced = 0;
    // 1.5.0: a progress card for the whole import (the videos with their MB, then the presentations and songs)
    const job = startJob({ title: `Importing the schedule “${R.name}”`, sub: `Saving ${libTo()}`, label: 'Schedule import' });
    try {
      // 1. the videos the presentations brought in need
      if (R.lib) {
        const todo = cloudFit(R.videos.filter(v => v.action === 'new' && siNeeded(v)), v => v.entry.size || 0, v => videoLabel(v.name)), totalBytes = todo.reduce((a, v) => a + (v.entry.size || 0), 0);
        let k = 0, before = 0;
        for (const v of todo) {
          k++;
          const blob = await v.entry.blob(videoMime(v.name));
          const e = await LIB().writeVideo(v.name, blob, d => job.set({ detail: `Video ${k} of ${todo.length}, ${videoLabel(v.name)}`, bytes: before + d, totalBytes }));
          await cacheVideo(v.name, blob, e && e.mtime);
          before += v.entry.size || blob.size;
          added++;
        }
        job.set({ detail: 'Presentations', bytes: 0, totalBytes: 0 });
        // 2. the presentations
        const files = new Set(Object.keys(S.customCache || {}).map(n => n.toLowerCase()));
        const titles = new Set([...S.customs.values()].map(c => c.title.toLowerCase()));
        for (const c of R.customs) {
          if (!c.z || !['new', 'replace', 'both'].includes(c.action)) { if (c.z && c.action === 'keep' && c.lib) c.use = { id: c.lib.id, title: c.lib.title }; continue; }
          const d = { app: 'worshiplink-custom', version: 1, id: c.z.id, title: c.z.title, slides: c.z.slides, updated: Date.now() };
          if (c.z.loopSlides) { d.loopSlides = true; d.slideSecs = Math.max(2, Math.min(600, Math.round(+c.z.slideSecs || 8))); }
          let file;
          if (c.action === 'replace') { d.id = c.lib.id; d.title = c.lib.title; file = c.lib.file; replaced++; }
          else {
            if (c.action === 'both' || S.customs.has(d.id)) d.id = uid('c');
            if (titles.has(d.title.toLowerCase())) { const base = d.title; let n = 2; while (titles.has(`${base} (${n})`.toLowerCase())) n++; d.title = `${base} (${n})`; }
            file = customFileName(d.title, files);
            added++;
          }
          files.add(file.toLowerCase()); titles.add(d.title.toLowerCase());
          const mtime = await LIB().writeCustom(file, d);
          S.customCache = { ...(S.customCache || {}), [file]: { mtime, data: d } };
          c.use = { id: d.id, title: d.title };
        }
        await CMStore.setKV('customcache', S.customCache || {});
        applyCustoms(true);
      }
      // 3. the songs
      const keys = new Set(S.songs.map(s => CMSongs.key(s))), entries = [];
      for (const s of R.songs) {
        if (!s.z) continue;
        if (s.action === 'keep') { s.use = { id: s.lib.id, title: s.lib.title, artist: s.lib.artist || '' }; continue; }
        if (s.action === 'replace') {
          const song = { ...s.z, title: s.lib.title, artist: s.lib.artist || '' };
          entries.push({ name: CMSongs.toFilename(song), text: CMSongs.toText(song) });
          s.use = { id: s.lib.id, title: song.title, artist: song.artist }; replaced++;
        } else if (s.action === 'new' || s.action === 'both') {
          const song = { ...s.z };
          if (keys.has(CMSongs.key(song))) { const base = song.title; let n = 2; do { song.title = `${base} (${n++})`; } while (keys.has(CMSongs.key(song))); }
          keys.add(CMSongs.key(song));
          entries.push({ name: CMSongs.toFilename(song), text: CMSongs.toText(song) });
          s.use = { id: '', title: song.title, artist: song.artist || '' }; added++;
        }
      }
      if (entries.length) {
        const r = await importSongFiles(entries, { job });
        if (r.stopped || (r.failed && r.failed.length)) reportSongImport(r);
      }
      job.set({ detail: 'The schedule', done: 0, total: 0 });
      // 4. the schedule: each item pointed at what it now uses; cancelled ones left out; every item a new id
      const songRow = new Map(R.songs.map(s => [s.k, s])), customRow = new Map();
      R.customs.forEach(c => { customRow.set('i:' + c.itemId, c); customRow.set('t:' + c.itemTitle, c); });
      const items = [];
      for (const it of R.items) {
        let out = it;
        if (it.type === 'song') {
          const s = songRow.get(CMSongs.key({ title: it.title || '', artist: it.artist || '' }));
          if (s && s.z) {
            if (!s.use) continue;
            const found = s.use.id ? S.songMap.get(s.use.id) : S.songs.find(x => CMSongs.key(x) === CMSongs.key(s.use));
            out = { ...it, songId: found ? found.id : '', title: s.use.title, artist: s.use.artist };
          }
        } else if (it.type === 'custom') {
          const c = customRow.get('i:' + String(it.customId || '')) || customRow.get('t:' + (it.title || ''));
          if (c && c.z) {
            if (!c.use) continue;
            out = { ...it, customId: c.use.id, title: c.use.title };
          }
        }
        items.push({ ...out, uid: uid(out.type === 'section' ? 's' : 'i') });
      }
      let name = R.name;
      if (inFolder()) {
        await settleSchedule();
        let list = [];
        try { list = await LIB().listSchedules(); } catch (e) { list = S.schedList || []; }
        name = uniqueScheduleName(R.name, list);
        S.schedTarget = null; S.schedEpoch++;
        setScheduleItems(items);
        setPreview(null);
        S.scheduleName = name; S.schedMeta = blankMeta([]);
        S.schedAutoOpened = true;
        scheduleEdited();
        await flushSchedule();
      } else await loadScheduleData({ app: 'worshiplink-schedule', version: 2, items }, name);
      const missing = R.bibles.filter(b => !b.have).map(b => b.abbr);
      const said = `Imported the schedule “${name}”${added || replaced ? ` (${[added ? added + ' added' : '', replaced ? replaced + ' replaced' : ''].filter(Boolean).join(', ')})` : ''}${missing.length ? `. Add ${missing.join(', ')} in Settings → Bible for its scripture.` : ''}`;
      if (missing.length) { job.end(); toast(said, 'warn', 'six', 9000); }
      else job.done(`${added || replaced ? [added ? added + ' added' : '', replaced ? replaced + ' replaced' : ''].filter(Boolean).join(', ') + '.' : 'Everything it uses was here already.'}`, { title: `Imported the schedule “${name}”`, plain: said, ms: 9000 });
    } catch (e) {
      job.fail(jobWhy(e) + '.', { title: 'Could not import the schedule', plain: 'Could not import the schedule: ' + e.message, ms: 9000 });
    } finally { $('#siGo').disabled = false; }
  }

  /* ================= Custom presentations (announcements) =================
     A presentation is a title with slides under it (like a song), made in the app from text, pictures and videos.
     Each one is a file in Google Drive, Custom/<title>.json, with its pictures inside (made smaller first, like
     backgrounds) and its videos in Videos/, and syncs to every device like the songs. */
  const CUSTOM_LAYOUTS = ['text', 'image-text', 'image', 'video'];
  const safeImage = v => (typeof v === 'string' && /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '');
  function cleanCustomSlide(sl) {
    sl = sl || {};
    const out = { layout: CUSTOM_LAYOUTS.includes(sl.layout) ? sl.layout : 'text', heading: String(sl.heading || '').slice(0, 200), text: String(sl.text || '').slice(0, 4000), image: safeImage(sl.image) };
    if (out.layout === 'video') Object.assign(out, { video: String(sl.video || '').slice(0, 200), poster: safeImage(sl.poster), loop: !!sl.loop, sound: sl.sound !== false });
    // 17.5: what the live stream shows for this slide — the lower third (with its own text, if given) or the whole slide
    if (sl.stream === 'slide') out.stream = 'slide';
    const lt = String(sl.ltText || '').replace(/\r/g, '').slice(0, 300);
    if (lt.trim()) out.ltText = lt;
    return out;
  }
  async function syncCustom() {
    const list = await LIB().listCustom();
    const cache = S.customCache || {}, next = {};
    let changed = false;
    for (const it of list) {
      const c = cache[it.name];
      if (c && c.mtime === it.mtime) { next[it.name] = c; continue; }
      try { next[it.name] = { mtime: it.mtime, data: await LIB().readCustom(it.name) }; changed = true; }
      catch (e) { if (c) next[it.name] = c; }
    }
    if (Object.keys(cache).some(n => !next[n])) changed = true;
    if (!changed) return;
    S.customCache = next;
    await CMStore.setKV('customcache', next);
    applyCustoms(true);
  }
  function applyCustoms(refresh) {
    const map = new Map();
    for (const [file, v] of Object.entries(S.customCache || {})) {
      const d = v && v.data;
      if (!isKind(d, 'custom') || !d.id || !Array.isArray(d.slides)) continue;
      const prev = map.get(d.id);
      if (!prev || v.mtime > prev.mtime) map.set(String(d.id), { id: String(d.id), title: String(d.title || 'Presentation').slice(0, 120), slides: d.slides.map(cleanCustomSlide), file, mtime: v.mtime,
        loopSlides: !!d.loopSlides, slideSecs: Math.max(2, Math.min(600, Math.round(+d.slideSecs || 8))) });   // 17.5: plays as a loop
    }
    S.customs = map;
    if (!refresh) return;
    renderCustomList(); renderSchedule();
    if (S.preview && S.preview.item.type === 'custom') { S.preview.slides = buildSlides(S.preview.item); renderPreview(); }
    if (S.live && S.live.item.type === 'custom') {
      const slides = buildSlides(S.live.item);
      if (slides.length) { S.live.slides = slides; S.live.index = Math.min(S.live.index, slides.length - 1); updateOutputs(); renderLive(); }
    }
  }
  /* ---- Videos: files in Google Drive (Videos/); every device keeps its own copy (IndexedDB) so they play offline ---- */
  async function loadCachedVideos() {
    for (const n of await CMStore.getKV('videoindex', [])) {
      if (S.videoURLs.has(n)) continue;
      const v = await CMStore.getKV('video:' + n, null);
      if (v && v.blob) S.videoURLs.set(n, URL.createObjectURL(v.blob));
    }
  }
  function usedVideos() {
    const set = new Set();
    for (const c of S.customs.values()) for (const sl of c.slides) if (sl.layout === 'video' && sl.video) set.add(sl.video);
    return set;
  }
  async function cacheVideo(name, blob, mtime) {
    await CMStore.setKV('video:' + name, { blob, size: blob.size, mtime: mtime || 0 });
    const idx = new Set(await CMStore.getKV('videoindex', [])); idx.add(name);
    await CMStore.setKV('videoindex', [...idx]);
    const old = S.videoURLs.get(name); if (old) URL.revokeObjectURL(old);
    S.videoURLs.set(name, URL.createObjectURL(blob));
  }
  async function forgetVideo(name) {
    await CMStore.del('kv', 'video:' + name);
    const idx = new Set(await CMStore.getKV('videoindex', [])); idx.delete(name);
    await CMStore.setKV('videoindex', [...idx]);
    const old = S.videoURLs.get(name);
    if (old) { S.videoURLs.delete(name); setTimeout(() => URL.revokeObjectURL(old), 60000); }   // later: it may still be on screen
  }
  // 0.0.1: a presentation's video that isn't in the library at all: named, with what to do (once per session each)
  // (a library switch clears this computer's copies, so a video left out of Cloudflare stops playing here too)
  function videoGoneMsg(names) {
    const one = names.length === 1, list = names.map(n => `“${videoLabel(n)}”`).join(', ');
    const titles = [...new Set([...S.customs.values()].filter(c => c.slides.some(sl => sl.layout === 'video' && names.includes(sl.video))).map(c => `“${c.title || 'Presentation'}”`))];
    const pres = titles.length ? ` in ${titles.length === 1 ? 'the presentation' : 'the presentations'} ${titles.join(', ')}` : '';
    const where = S.cloud ? 'on Cloudflare' : libIn(), open = titles.length > 1 ? 'each presentation' : 'the presentation';
    return `${one ? 'The video' : 'The videos'} ${list}${pres} ${one ? 'isn’t' : 'aren’t'} in the library ${where}, so ${one ? 'it' : 'they'} can’t play. ` +
      (S.cloud ? `On Cloudflare a video can be ${CLOUD_MAX_TEXT} at most, and bigger ones were left out when the library was copied in. Make ${one ? 'it' : 'them'} smaller (shorter, or saved at 720p), then open ${open} and use Change video… on the slide.`
        : `Open ${open} and use Change video… on the slide to add ${one ? 'it' : 'them'} again.`);
  }
  // Downloads, one at a time in the background, the videos the presentations use that this device doesn't have yet;
  // drops the copies no presentation uses any more.
  async function syncVideos(local) {
    if (offlineMode()) local = true;   // read from the library folder on this computer
    if (S.videoBusy || !(local || editable())) return;
    S.videoBusy = true;
    try {
      const want = usedVideos(), missing = [...want].filter(n => !S.videoURLs.has(n));
      let i = 0, got = 0;
      const gone = [];   // 0.0.1: not in the library at all (on Cloudflare: most likely left out for being over 20 MB)
      for (const n of missing) {
        if (!local) syncProgress('videos', i, missing.length);
        toast(local ? `Loading video ${++i} of ${missing.length} from the library folder…` : `Downloading video ${++i} of ${missing.length} from ${libWord()}…`, '', 'viddl', 600000);
        try { await cacheVideo(n, await LIB().readVideo(n)); got++; applyCustoms(true); }
        catch (e) {
          if (e.name === 'OfflineError' || e.name === 'AuthError') break;
          if (e.missing) { gone.push(n); continue; }
          toast(`A video could not be downloaded (${e.message})`, 'warn', 'viddlerr', 7000);
        }
      }
      const tried = missing.length - gone.length;
      if (tried) toast(got === tried ? 'Videos downloaded — they play on this computer now, also offline.' : `${got} of ${tried} videos downloaded; the rest are tried again later.`, got === tried ? '' : 'warn', 'viddl', 7000);
      else { const t = document.querySelector('.toast[data-key="viddl"]'); if (t) t.remove(); }   // (only missing ones: no progress left to show)
      const untold = gone.filter(n => !S.videoGoneTold.has(n));
      if (untold.length) { untold.forEach(n => S.videoGoneTold.add(n)); toast(videoGoneMsg(untold), 'warn', 'viddlgone', 30000); }
      if (!local && missing.length && !S.folderBusy) syncFinished(got === tried);   // 1.0.0: the status in the library button
      for (const n of [...S.videoURLs.keys()]) if (!want.has(n)) await forgetVideo(n);
    } finally { S.videoBusy = false; }
  }
  // Checks a video file plays here, and takes a picture of an early frame (shown until it plays, and on TVs).
  async function readVideoFile(file) {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = url;
    try {
      await new Promise((res, rej) => {
        v.onloadeddata = res;
        v.onerror = () => rej(new Error('This video can’t be played here. MP4 (H.264) works everywhere.'));
        setTimeout(() => rej(new Error('The video did not load. MP4 (H.264) works everywhere.')), 30000);
      });
      if (!v.videoWidth) throw new Error('This file has no picture (sound only).');
      const at = Math.min(1, (v.duration || 0) / 3);
      if (at > 0) { v.currentTime = at; await new Promise(res => { v.onseeked = res; setTimeout(res, 4000); }); }
      const k = Math.min(1, 1920 / v.videoWidth, 1080 / v.videoHeight);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k));
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      const poster = c.toDataURL('image/jpeg', 0.82);
      c.width = c.height = 0;   // frees the picture now
      return { url, poster, duration: v.duration || 0 };
    } catch (e) { URL.revokeObjectURL(url); throw e; }
    // Frees this video player now rather than at the browser's next clean-up: downloading several moving
    // backgrounds otherwise keeps one player each in memory for a while (a lot for a phone). (17.4.1)
    finally { v.onloadeddata = v.onerror = v.onseeked = null; v.removeAttribute('src'); v.load(); }
  }
  const fmtSize = n => (n >= 1048576 ? (n / 1048576).toFixed(n >= 104857600 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  const fmtTime = t => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };

  function emptyCustomHTML() {
    if (cloudMissing()) return '<div class="empty big">The library on Cloudflare isn’t set up yet.<span class="muted">Presentations are kept in it with the songs. <b>Settings → Library</b> says what to do.</span></div>';
    if (!S.folder) return '<div class="empty big">Presentations are kept in Google Drive with the songs.<button class="btn primary" data-act="signin">Sign in with Google</button></div>';
    return `<div class="empty big">No presentations yet.
      <span class="muted">A presentation is a title with slides under it — for announcements, a welcome, notices. Each slide can be a heading and text, a picture (a flyer or poster), a picture with text over it, or a video.</span>
      <button class="btn primary" data-act="newcustom"><svg class="ic"><use href="#i-plus"/></svg>New presentation</button></div>`;
  }
  function renderCustomList() {
    const box = $('#customList');
    $('#customCount').textContent = S.customs.size || '';
    if (!S.customs.size) { box.innerHTML = emptyCustomHTML(); return; }
    const q = $('#customSearch').value.trim().toLowerCase();
    let list = [...S.customs.values()].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    if (q) list = list.filter(c => (c.title + ' ' + c.slides.map(x => x.heading + ' ' + x.text).join(' ')).toLowerCase().includes(q));
    if (!list.length) { box.innerHTML = '<div class="empty">Nothing matches.</div>'; return; }
    const sel = S.preview && S.preview.item.type === 'custom' ? S.preview.item.customId : null;
    box.innerHTML = list.map(c => {
      const first = c.slides[0] || {}, pic = first.layout === 'video' ? first.poster : first.layout !== 'text' && first.image;
      return `<div class="custom-row ${c.id === sel ? 'is-sel' : ''}" data-id="${esc(c.id)}" draggable="true" tabindex="0">
        <span class="cthumb ${pic ? 'pic' : ''}"${pic ? ` style="background-image:url('${picSrc(pic)}')"` : ''}>${pic ? '' : esc((first.heading || first.text || '').slice(0, 40))}</span>
        <span class="t"><b>${esc(c.title)}</b><small>${c.slides.length} slide${c.slides.length === 1 ? '' : 's'}${c.slides.some(x => x.layout === 'video') ? ' · with video' : ''}${c.loopSlides ? ` · loops, ${c.slideSecs} s a slide` : ''} · changed ${esc(fmtDate(c.mtime))}</small></span>
        <span class="acts"><button class="mini" data-edit title="Edit"><svg class="ic"><use href="#i-pen"/></svg></button><button class="mini" data-add title="Add to schedule"><svg class="ic"><use href="#i-plus"/></svg></button></span></div>`;
    }).join('');
  }
  function customFileName(title, taken) {
    const root = cleanName(title) || 'Presentation';
    let name = root + '.json', k = 2;
    while (taken.has(name.toLowerCase())) name = `${root} (${k++}).json`;
    return name;
  }

  /* ---- Editor ---- */
  let CE = null;   // being edited: { id, file, mtime, slides, displays, dirty }; a new video waits in slide.upload (File) until Save
  const blankSlide = () => ({ layout: 'text', heading: '', text: '', image: '' });
  function openCustomEditor(id) {
    if (!canEdit()) return;
    const c = id ? S.customs.get(id) : null;
    CE = { id: c ? c.id : '', file: c ? c.file : '', mtime: c ? c.mtime : 0, slides: c ? c.slides.map(x => ({ ...x })) : [blankSlide()], displays: [], dirty: false };
    $('#cTitle').value = c ? c.title : '';
    $('#cLoop').checked = !!(c && c.loopSlides); $('#cLoopSecs').value = c ? c.slideSecs : 8;
    $('#customDlgTitle').textContent = c ? 'Edit presentation' : 'New presentation';
    $('#cDelete').hidden = !c;
    renderCustomSlides();
    $('#customDialog').showModal();
    $(c ? '#cSlides input, #cSlides textarea' : '#cTitle').focus();
  }
  function renderCustomSlides() {
    CE.displays.forEach(d => d.ro && d.ro.disconnect());
    const n = CE.slides.length;
    $('#cSlides').innerHTML = n ? CE.slides.map((sl, i) => {
      const L = sl.layout;
      return `<div class="cslide" data-i="${i}">
        <div class="cs-prev" title="How it looks on the screen"></div>
        <div class="cs-fields">
          <div class="cs-top"><b>Slide ${i + 1}</b>
            <select data-f="layout" title="Layout">
              <option value="text"${L === 'text' ? ' selected' : ''}>Text</option>
              <option value="image-text"${L === 'image-text' ? ' selected' : ''}>Picture with text over it</option>
              <option value="image"${L === 'image' ? ' selected' : ''}>Picture only</option>
              <option value="video"${L === 'video' ? ' selected' : ''}>Video</option>
            </select>
            <span class="spacer"></span>
            <button type="button" class="x" data-mv="-1" title="Move up"${i === 0 ? ' disabled' : ''}>▲</button>
            <button type="button" class="x" data-mv="1" title="Move down"${i === n - 1 ? ' disabled' : ''}>▼</button>
            <button type="button" class="x" data-rm title="Remove this slide"><svg class="ic"><use href="#i-x"/></svg></button>
          </div>
          <input data-f="heading" maxlength="200" placeholder="Heading (optional)" value="${esc(sl.heading)}"${L === 'image' || L === 'video' ? ' hidden' : ''}>
          <textarea data-f="text" rows="3" maxlength="4000" placeholder="Text — each line here is a line on the screen"${L === 'image' || L === 'video' ? ' hidden' : ''}>${esc(sl.text)}</textarea>
          ${L === 'video' ? `<div class="cs-pic">
            <button type="button" class="btn sm" data-vid><svg class="ic"><use href="#i-video"/></svg>${sl.video || sl.upload ? 'Change video…' : 'Choose video…'}</button>
            ${sl.upload ? `<span class="hint">${esc(sl.upload.name)} · ${fmtSize(sl.upload.size)}${sl.duration ? ' · ' + fmtTime(sl.duration) : ''} · uploaded when you save</span>`
              : sl.video ? (S.videoURLs.has(sl.video) || !S.videoGoneTold.has(sl.video) ? `<span class="hint">${S.videoURLs.has(sl.video) ? 'On this computer' : 'Not downloaded to this computer yet'}</span>`
                : `<span class="hint warn">${S.cloud ? `Missing from the library on Cloudflare (a video can be ${CLOUD_MAX_TEXT} at most there): Change video… and pick a smaller one` : 'Missing from the library: Change video… and pick it again'}</span>`)   // 0.0.1
              : '<span class="hint warn">No video yet</span>'}
          </div>
          <div class="cs-opts">
            <label class="check"><input type="checkbox" data-f="loop"${sl.loop ? ' checked' : ''}> Play again and again (loop)</label>
            <label class="check"><input type="checkbox" data-f="sound"${sl.sound !== false ? ' checked' : ''}> Sound</label>
          </div>` : `<div class="cs-pic">
            <button type="button" class="btn sm" data-pic><svg class="ic"><use href="#i-image"/></svg>${sl.image ? 'Change picture…' : L === 'text' ? 'Add a picture…' : 'Choose picture…'}</button>
            ${sl.image ? '<button type="button" class="btn sm ghost" data-nopic>Remove picture</button>' : L === 'text' ? '' : '<span class="hint warn">No picture yet</span>'}
          </div>`}
          <div class="cs-stream">
            <label>Live stream <select data-f="stream" title="What the live stream (the Stream Screen, the Zoom/OBS window and the OBS links) shows for this slide">
              <option value=""${sl.stream !== 'slide' ? ' selected' : ''}>Lower third</option><option value="slide"${sl.stream === 'slide' ? ' selected' : ''}>The whole slide</option></select></label>
            ${sl.stream === 'slide' ? '<span class="hint">The stream shows this slide full screen, in place of the camera' + (L === 'video' ? ' (the video as its first picture)' : '') + '.</span>'
              : `<textarea data-f="ltText" rows="2" maxlength="300" placeholder="${L === 'image' || L === 'video' ? 'Lower-third text for the stream (optional) — a picture or video slide has none otherwise' : 'Lower-third text for the stream (optional) — empty: the slide’s own text'}">${esc(sl.ltText || '')}</textarea>`}
          </div>
        </div>
      </div>`;
    }).join('') : '<div class="empty">No slides. Add a text slide, pictures or a video below.</div>';
    CE.displays = [...$$('#cSlides .cs-prev')].map(el => new CMOutput.Display(el, { muted: true, stillBackground: true }));
    CE.slides.forEach((_, i) => renderCustomPreview(i));
  }
  function renderCustomPreview(i) {
    const d = CE && CE.displays[i], sl = CE && CE.slides[i];
    if (!d || !sl) return;
    const custom = cleanCustomSlide(sl);
    if (custom.layout === 'video') { custom.videoUrl = sl.localUrl || S.videoURLs.get(sl.video) || ''; custom.loop = true; }   // previews loop, silently
    d.render({ slide: { label: '', footer: '', custom }, mode: 'live' }, S.settings);
  }
  // A video chosen for slide `slot` (or a new slide when slot < 0). It is uploaded when the slides are saved.
  async function setCustomVideo(file, slot) {
    if (!CE || !file) return;
    if (file.size > 1024 * 1048576) { toast('That video is over 1 GB. Make it smaller first (for example 1080p MP4).', 'warn', 'cvid', 9000); return; }
    toast('Checking the video…', '', 'cvid', 30000);
    let info;
    try { info = await readVideoFile(file); } catch (e) { toast(e.message, 'warn', 'cvid', 9000); return; }
    if (file.size > 300 * 1048576 && !confirm(`This video is ${fmtSize(file.size)}. Every computer downloads it from ${libWord()}. Use it anyway?`)) { URL.revokeObjectURL(info.url); return; }
    let sl = slot >= 0 ? CE.slides[slot] : null;
    if (!sl) { sl = { layout: 'video', heading: '', text: '', image: '', loop: false, sound: true }; CE.slides.push(sl); }
    if (sl.localUrl) URL.revokeObjectURL(sl.localUrl);
    Object.assign(sl, { layout: 'video', upload: file, localUrl: info.url, poster: info.poster, duration: info.duration, video: sl.video || '' });
    if (sl.sound === undefined) sl.sound = true;
    CE.dirty = true;
    toast(`Video added (${fmtSize(file.size)}). It is ${offlineMode() ? 'saved on this computer' : `uploaded ${libTo()}`} when you save.`, '', 'cvid', 4000);
    renderCustomSlides();
    if (slot < 0) { const last = $('#cSlides .cslide:last-child'); if (last) last.scrollIntoView({ block: 'nearest' }); }
  }
  const customPreviewSoon = debounce(i => renderCustomPreview(i), 150);
  async function addCustomPictures(files) {
    if (!CE || !files.length) return;
    const slot = CE.picFor;
    let n = 0;
    const job = startJob({ title: `Preparing ${files.length === 1 ? 'the picture' : files.length + ' pictures'}`, sub: 'Made smaller for the screen', label: 'Pictures' });   // 1.5.0
    for (const f of files) {
      try {
        job.set({ done: n++, total: files.length, unit: files.length === 1 ? 'picture' : 'pictures', detail: f.name });
        const url = await bytesToDataURL(await prepareImage(f), 'x.jpg');
        if (slot >= 0 && CE.slides[slot] && files.length === 1) {
          const sl = CE.slides[slot]; sl.image = url;
          if (sl.layout === 'text') sl.layout = sl.heading || sl.text ? 'image-text' : 'image';
        } else CE.slides.push({ layout: 'image', heading: '', text: '', image: url });
        CE.dirty = true;
      } catch (e) { toast(`${f.name}: ${e.message}`, 'warn'); }
    }
    job.done('', { title: `${n === 1 ? 'Picture' : n + ' pictures'} added`, ms: 2000 });
    renderCustomSlides();
    if (slot < 0) { const last = $('#cSlides .cslide:last-child'); if (last) last.scrollIntoView({ block: 'nearest' }); }
  }
  async function saveCustom() {
    if (!CE || !canEdit()) return;
    const title = $('#cTitle').value.replace(/\s+/g, ' ').trim().slice(0, 120) || 'Announcements';
    const finish = () => CE.slides.map(cleanCustomSlide).map(sl => {
      if (sl.layout === 'video') { sl.heading = ''; sl.text = ''; sl.image = ''; return sl; }
      if (sl.layout !== 'text' && !sl.image) sl.layout = 'text';   // a picture layout without a picture: just the words
      if (sl.layout === 'text') sl.image = '';
      if (sl.layout === 'image') { sl.heading = ''; sl.text = ''; }
      sl.text = sl.text.replace(/\s+$/, '');
      return sl;
    }).filter(sl => (sl.layout === 'video' ? !!sl.video : sl.heading || sl.text || sl.image));
    const pending = CE.slides.filter(sl => sl.layout === 'video' && sl.upload);
    if (!finish().length && !pending.length) { toast('Add a slide with some text, a picture or a video first.', 'warn'); return; }
    const big = pending.find(sl => cloudBig(sl.upload.size));   // 1.5.0: Cloudflare takes videos of up to CLOUD_MAX
    if (big) { toast(cloudBigMsg(cleanName(big.upload.name), big.upload.size), 'warn', 'cloudbig', 12000); return; }
    const old = CE.id ? S.customs.get(CE.id) : null;
    const id = CE.id || uid('c');
    // New videos go to Google Drive (Videos/) first; this computer keeps its copy straight away.
    $('#cSave').disabled = true;
    // 1.5.0: a progress card (Video 1 of 2, its name · MB), with Cancel: the presentation then stays open, not saved
    const up = offlineMode() ? 'Saving' : 'Uploading', totalBytes = pending.reduce((a, sl) => a + sl.upload.size, 0);
    const job = !pending.length ? null : startJob({ title: `${up} ${pending.length > 1 ? pending.length + ' videos' : 'the video'} ${libTo()}`, sub: `For “${title}”`, label: 'Video upload', cancel: true });
    try {
      let k = 0, before = 0;
      for (const sl of pending) {
        k++;
        const name = `${id}-${uid('v')}-${cleanName(sl.upload.name).replace(/\s+/g, '_')}`.slice(0, 160);
        const e = await LIB().writeVideo(name, sl.upload, done => { job.set({ detail: pending.length > 1 ? `Video ${k} of ${pending.length}, ${cleanName(sl.upload.name)}` : cleanName(sl.upload.name), bytes: before + done, totalBytes }); job.check(); });
        await cacheVideo(name, sl.upload, e.mtime);
        before += sl.upload.size;
        sl.video = name; delete sl.upload;
        if (sl.localUrl) { URL.revokeObjectURL(sl.localUrl); delete sl.localUrl; }
      }
      if (job) job.done(`${pending.length > 1 ? pending.length + ' videos' : 'The video'}, ${fmtSize(totalBytes)}.`, { title: pending.length > 1 ? 'Videos uploaded' : 'Video uploaded', plain: pending.length > 1 ? 'Videos uploaded' : 'Video uploaded', ms: 2000 });
    } catch (e) {
      $('#cSave').disabled = false;
      if (isCancel(e) || (job && job.cancelled)) { job.end(); toast('Upload cancelled. The presentation isn’t saved yet: click Save to upload the video again.', '', 'vidup', 9000); return; }
      job.fail(jobWhy(e) + '. The presentation isn’t saved yet: click Save to try again.', { title: 'Could not upload the video', plain: 'Could not upload the video: ' + e.message, ms: 9000 });
      return;
    }
    $('#cSave').disabled = false;
    const slides = finish();
    const data = { app: 'worshiplink-custom', version: 1, id, title, slides, updated: Date.now() };
    if ($('#cLoop').checked) { data.loopSlides = true; data.slideSecs = Math.max(2, Math.min(600, Math.round(+$('#cLoopSecs').value || 8))); }   // 17.5
    if (JSON.stringify(data).length > 45e6) { toast('These pictures are too large together. Split the slides into two sets.', 'warn'); return; }
    const btn = $('#cSave'); btn.disabled = true;
    try {
      const list = await LIB().listCustom();
      if (old) {
        const cur = list.find(x => x.name === old.file);
        if (cur && cur.mtime !== CE.mtime && !confirm('This presentation was changed on another device after you opened it here. Save yours anyway? (The other changes are replaced.)')) return;
      }
      const taken = new Set(list.map(x => x.name.toLowerCase()));
      if (old) taken.delete(old.file.toLowerCase());
      const file = old && old.title === title && list.some(x => x.name === old.file) ? old.file : customFileName(title, taken);
      const mtime = await LIB().writeCustom(file, data);
      if (old && old.file !== file) { try { await LIB().deleteCustom(old.file); } catch (e) { /* the newest copy wins anyway */ } }
      const kept = new Set(slides.map(x => x.video).filter(Boolean));
      const others = new Set([...S.customs.values()].filter(c => !old || c.id !== old.id).flatMap(c => c.slides.map(x => x.video)).filter(Boolean));
      for (const v of (old ? old.slides : []).map(x => x.video).filter(n => n && !kept.has(n) && !others.has(n))) {   // videos taken out of the set (1.4.3: unless another presentation plays it)
        try { await LIB().deleteVideo(v); await forgetVideo(v); } catch (e) { /* stays in Drive; harmless */ }
      }
      const next = { ...S.customCache };
      if (old && old.file !== file) delete next[old.file];
      next[file] = { mtime, data };
      S.customCache = next; CMStore.setKV('customcache', next);
      applyCustoms(true);
      CE.dirty = false;
      $('#customDialog').close();
      toast(`Saved the presentation “${title}” (${slides.length} slide${slides.length === 1 ? '' : 's'})`);
      // Schedule items keep the title too (shown if the slides are ever deleted)
      if (old && old.title !== title && S.schedule.some(it => it.type === 'custom' && it.customId === id)) {
        S.schedule = S.schedule.map(it => (it.type === 'custom' && it.customId === id ? { ...it, title } : it));
        scheduleEdited(); renderSchedule();
      }
      const c = S.customs.get(id);
      if (c) { setPreview(customItem(c)); renderCustomList(); }
    } catch (e) { toast('Could not save: ' + e.message, 'warn'); }
    finally { btn.disabled = false; }
  }
  async function deleteCustomSlides() {
    const old = CE && CE.id ? S.customs.get(CE.id) : null;
    if (!old || !canEdit()) return;
    const used = S.schedule.some(it => it.type === 'custom' && it.customId === old.id);
    if (!(await confirmDelete({ kind: 'presentation', name: `the presentation “${old.title}” and its pictures and videos` }, used ? ' It is in the open schedule.' : ''))) return;
    try {
      await LIB().deleteCustom(old.file);
      const others = new Set([...S.customs.values()].filter(c => c.id !== old.id).flatMap(c => c.slides.map(x => x.video)).filter(Boolean));   // 1.4.3: shared after Keep both
      for (const v of old.slides.map(x => x.video).filter(n => n && !others.has(n))) { try { await LIB().deleteVideo(v); await forgetVideo(v); } catch (e) { /* ignore */ } }
      const next = { ...S.customCache }; delete next[old.file];
      S.customCache = next; CMStore.setKV('customcache', next);
      CE.dirty = false;
      $('#customDialog').close();
      if (S.preview && S.preview.item.type === 'custom' && S.preview.item.customId === old.id) setPreview(null);
      applyCustoms(true);
      toast(`Deleted the presentation “${old.title}”`);
    } catch (e) { toast('Could not delete: ' + e.message, 'warn'); }
  }
  function closeCustomEditor() {
    if (CE && CE.dirty && !confirm('Close without saving this presentation?')) return false;
    if (CE) { CE.dirty = false; CE.slides.forEach(sl => { if (sl.localUrl) URL.revokeObjectURL(sl.localUrl); }); }
    $('#customDialog').close();
    return true;
  }

  /* ================= Looping presentations (17.5) =================
     While a presentation set to loop is live and on the screen, each slide stays its number of seconds, and after the
     last slide it starts again. A video slide (one that doesn't loop by itself) plays to its end first. Black, Logo and
     Clear pause it; Next / Previous still work (the time starts again on the new slide). */
  let loopKey = '', loopSince = 0, loopLast = 0;
  function liveLoop() {
    const L = S.live;
    if (!L || L.slides.length < 2) return null;
    if (L.item.type === 'notes') { const secs = CMNotes.loopSecs(L.item); return secs ? { slideSecs: secs, id: 'notes', notes: true } : null; }   // 17.6
    if (L.item.type !== 'custom') return null;
    const c = resolveCustom(L.item);
    return c && c.loopSlides ? { slideSecs: c.slideSecs, id: L.item.customId } : null;
  }
  function loopTick() {
    const c = liveLoop();
    if (!c) { if (!$('#loopBar').hidden) $('#loopBar').hidden = true; loopKey = ''; return; }
    const L = S.live, key = c.id + '#' + L.index, now = Date.now();
    if (key !== loopKey) { loopKey = key; loopSince = now; }
    const paused = S.mode !== 'live' || S.loopPaused;
    if (paused && loopLast) loopSince += now - loopLast;   // paused: the slide's time stands still
    loopLast = now;
    const sl = L.slides[L.index], ms = c.slideSecs * 1000;
    const video = sl && sl.custom && sl.custom.layout === 'video' && sl.custom.videoUrl && !sl.custom.loop ? mainVideo() : null;
    const done = video ? (video.ended || (!isFinite(video.duration) && now - loopSince >= ms)) : now - loopSince >= ms;
    if (!paused && done) {
      L.index = (L.index + 1) % L.slides.length;
      loopKey = c.id + '#' + L.index; loopSince = now;
      updateOutputs(); markLive();
      return;
    }
    const bar = $('#loopBar');
    bar.hidden = false;
    bar.classList.toggle('paused', paused);
    const left = video ? (isFinite(video.duration) ? Math.max(0, video.duration - video.currentTime) * 1000 : 0) : Math.max(0, ms - (now - loopSince));
    $('#loopText').textContent = c.notes && !S.loopPaused && S.mode === 'live' ? `Notes loop · next slide in ${Math.ceil(left / 1000)} s` : S.loopPaused ? 'Loop paused' : S.mode !== 'live' ? 'Loop waits (screen is ' + S.mode + ')' : video ? `Loop · next after the video (${Math.ceil(left / 1000)} s)` : `Loop · next in ${Math.ceil(left / 1000)} s`;
    $('#loopProg').style.width = video ? (isFinite(video.duration) && video.duration ? Math.min(100, video.currentTime / video.duration * 100) : 0) + '%' : Math.min(100, (now - loopSince) / ms * 100) + '%';
    $('#loopPause').textContent = S.loopPaused ? 'Resume loop' : 'Pause loop';
  }

  /* ================= Function tab (17.5): message and countdown timer — this computer only ================= */
  const timerLeft = t => (t.run ? t.end - Date.now() : t.left);
  const timerOn = t => !!(t && (t.run || t.dur));
  function loadFn() {
    try { const t = JSON.parse(localStorage.getItem('cm-fn-timer') || 'null'); if (t && typeof t === 'object') S.fn.timer = { run: !!t.run, end: +t.end || 0, left: +t.left || 0, dur: +t.dur || 0 }; } catch (e) { /* ignore */ }
    try { const m = JSON.parse(localStorage.getItem('cm-fn-msg') || 'null'); if (m && typeof m === 'object') S.fn.msg = { text: String(m.text || '').slice(0, 200), on: !!m.on && !!m.text }; } catch (e) { /* ignore */ }
    try { const m = JSON.parse(localStorage.getItem('cm-fn-stagemsg') || 'null'); if (m && typeof m === 'object') S.fn.stageMsg = { text: String(m.text || '').slice(0, 200), on: !!m.on && !!m.text }; } catch (e) { /* ignore */ }
    $('#fnMsgText').value = S.fn.msg.text;
    $('#fnStageText').value = S.fn.stageMsg.text;
  }
  function fnChanged() {
    try { localStorage.setItem('cm-fn-timer', JSON.stringify(S.fn.timer)); localStorage.setItem('cm-fn-msg', JSON.stringify(S.fn.msg)); localStorage.setItem('cm-fn-stagemsg', JSON.stringify(S.fn.stageMsg)); } catch (e) { /* ignore */ }
    CMStage.setTimer(S.fn.timer); CMRemoteHost.sendTimer(S.fn.timer);
    renderFn();
    CMRemoteHost.notify(); CMCameras.notify();
  }
  // A new countdown (ms), or from the minutes typed in the tab.
  // The minutes typed for the timer, in ms: 0 to 600 minutes, as the box says (1.4.3: a larger number ran as typed,
  // 99999 as 1666:39:00).
  const TIMER_MAX = 600 * 60000;
  const typedTimerMs = () => Math.min(TIMER_MAX, Math.max(0, Math.round((parseFloat($('#fnMinutes').value) || 0) * 60000)));
  function timerStart(ms) {
    const d = Math.min(TIMER_MAX, ms != null ? +ms || 0 : typedTimerMs());
    if (!(d > 0)) { toast('Type the minutes first (or click a preset).', 'warn', 'timer'); return; }
    S.fn.timer = { run: true, end: Date.now() + d, left: d, dur: d };
    fnChanged();
  }
  function timerPause() {
    const t = S.fn.timer;
    if (!timerOn(t)) return;
    if (t.run) { t.left = t.end - Date.now(); t.run = false; } else { t.end = Date.now() + t.left; t.run = true; }
    fnChanged();
  }
  function timerReset() { S.fn.timer = { run: false, end: 0, left: 0, dur: 0 }; fnChanged(); }
  function timerAdd(ms) {
    const t = S.fn.timer;
    if (!timerOn(t)) { timerStart(Math.max(60000, ms)); return; }
    if (t.run) t.end += ms; else t.left += ms;
    t.dur = Math.max(1, t.dur + ms);
    fnChanged();
  }
  // The recent messages kept on this computer: only ever a list of texts (1.4.3: a damaged entry there stopped the
  // Function tab from being drawn).
  function recentMessages() {
    try { const r = JSON.parse(localStorage.getItem('cm-fn-recent') || '[]'); return Array.isArray(r) ? r.filter(x => typeof x === 'string' && x).slice(0, 8) : []; }
    catch (e) { return []; }
  }
  function showMessage(text) {
    text = String(text == null ? $('#fnMsgText').value : text).replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!text) { toast('Type the message first.', 'warn', 'msg'); $('#fnMsgText').focus(); return; }
    S.fn.msg = { text, on: true };
    $('#fnMsgText').value = text;
    const recent = [text, ...recentMessages().filter(x => x !== text)].slice(0, 8);
    try { localStorage.setItem('cm-fn-recent', JSON.stringify(recent)); } catch (e) { /* ignore */ }
    fnChanged(); updateOutputs();
  }
  // 1.4.2: the Stage's own message — only on the Stage window and the Stage screens, for the people on stage
  function showStageMessage(text) {
    text = String(text == null ? $('#fnStageText').value : text).replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!text) { toast('Type the message for the Stage first.', 'warn', 'msg'); $('#fnStageText').focus(); return; }
    S.fn.stageMsg = { text, on: true };
    $('#fnStageText').value = text;
    fnChanged(); updateOutputs();
  }
  function hideStageMessage() { if (!S.fn.stageMsg.on) return; S.fn.stageMsg = { ...S.fn.stageMsg, on: false }; fnChanged(); updateOutputs(); }
  /* 1.4.0: Countdown on screen. Fixed time (5, 10 or 15 minutes) or Count to a time (today at, say, 10:00): the time
     left shows in the top left corner of the main output and the TVs, with the words above it; at zero it goes away. */
  const cdLeft = c => (c.run ? c.end - Date.now() : c.left);
  function cdState() {
    const c = S.fn.cd;
    if (!c.on) return null;
    const left = Math.round(cdLeft(c));
    return left > 0 ? { label: c.label, left, paused: !c.run } : null;
  }
  // "10:00" → that time (ms) nearest to now, or 0. Across midnight too: at 23:50, "00:00" is in 10 minutes (a New
  // Year's Eve service); at 00:05, "23:58" passed a few minutes ago.
  function cdTarget(at) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(at || '').trim());
    if (!m || +m[1] > 23 || +m[2] > 59) return 0;
    const on = day => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(+m[1], +m[2], 0, 0); return d.getTime(); };
    const now = Date.now(), H12 = 12 * 3600000;
    let t = on(0);
    if (t - now > H12) t = on(-1); else if (now - t > H12) t = on(1);
    return t;
  }
  function cdChanged() {
    try { localStorage.setItem('cm-fn-cd', JSON.stringify(S.fn.cd)); } catch (e) { /* ignore */ }
    renderCd(); updateOutputs();
  }
  function cdStart(mins) {
    const c = S.fn.cd;
    c.label = $('#cdLabel').value.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (mins) c.mins = mins;
    if (c.on && !c.run && !mins) { c.end = Date.now() + c.left; c.run = true; cdChanged(); return; }   // resume
    let end;
    if (c.mode === 'until') {
      c.at = $('#cdAt').value;
      end = cdTarget(c.at);
      if (!end) { toast('Choose the time to count down to.', 'warn', 'cd'); $('#cdAt').focus(); return; }
      if (end <= Date.now() + 1000) { toast('That time has already passed.', 'warn', 'cd'); $('#cdAt').focus(); return; }
    } else end = Date.now() + (c.mins || 5) * 60000;
    Object.assign(c, { on: true, run: true, end, left: end - Date.now() });
    cdChanged();
  }
  function cdPause() {
    const c = S.fn.cd;
    if (!c.on) return;
    if (c.run) { c.left = c.end - Date.now(); c.run = false; } else { c.end = Date.now() + c.left; c.run = true; }
    cdChanged();
  }
  function cdReset() { Object.assign(S.fn.cd, { on: false, run: false, end: 0, left: 0 }); cdChanged(); }
  function cdTick() { const c = S.fn.cd; if (c.on && c.run && c.end <= Date.now()) cdReset(); else if (c.on) renderCd(); }
  function renderCd() {
    const c = S.fn.cd, left = c.on ? cdLeft(c) : (c.mode === 'until' ? Math.max(0, cdTarget($('#cdAt').value) - Date.now()) : (c.mins || 5) * 60000);
    $$('#cdMode button').forEach(b => b.classList.toggle('on', b.dataset.cdMode === c.mode));
    $('#cdFixed').hidden = c.mode !== 'fixed'; $('#cdUntil').hidden = c.mode !== 'until';
    $$('#cdPresets [data-cd-min]').forEach(b => b.classList.toggle('on', +b.dataset.cdMin === c.mins));
    const show = $('#cdShow');
    show.textContent = CMStage.fmt(Math.max(0, left));
    show.className = 'fn-clock' + (!c.on ? ' idle' : left <= 60000 ? ' warn' : '') + (c.on && !c.run ? ' paused' : '');
    $('#cdState').textContent = !c.on ? '' : c.run ? '● On screen' : 'Paused (on screen)';
    $('#cdState').className = 'fn-state' + (c.on && c.run ? ' live' : '');
    $('#cdStart span').textContent = c.on && !c.run ? 'Resume' : c.on ? 'Restart' : 'Start';
    $('#cdPause').disabled = !c.on || !c.run; $('#cdReset').disabled = !c.on;
    if (c.mode === 'until') {
      const t = cdTarget($('#cdAt').value);
      $('#cdUntilNote').textContent = !t ? 'Choose a time.' : t <= Date.now() ? 'That time has already passed.' : `Counts down to ${new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} (${Math.ceil((t - Date.now()) / 60000)} min from now).`;
    }
    renderTimer();   // the tab's badge shows it too
  }
  function loadCd() {
    try {
      const c = JSON.parse(localStorage.getItem('cm-fn-cd') || 'null');
      if (c && typeof c === 'object') S.fn.cd = { mode: c.mode === 'until' ? 'until' : 'fixed', mins: [5, 10, 15].includes(+c.mins) ? +c.mins : 5, at: String(c.at || ''),
        label: typeof c.label === 'string' ? c.label.slice(0, 60) : 'Service starts in', on: !!c.on, run: !!c.run, end: +c.end || 0, left: +c.left || 0 };
    } catch (e) { /* ignore */ }
    $('#cdLabel').value = S.fn.cd.label; $('#cdAt').value = S.fn.cd.at;
    if (S.fn.cd.on && S.fn.cd.run && S.fn.cd.end <= Date.now()) Object.assign(S.fn.cd, { on: false, run: false });
    renderCd();
  }
  function hideMessage() { if (!S.fn.msg.on) return; S.fn.msg = { ...S.fn.msg, on: false }; fnChanged(); updateOutputs(); }
  function renderFn() {
    const m = S.fn.msg, t = S.fn.timer, typed = $('#fnMsgText').value.replace(/\s+/g, ' ').trim();
    $('#fnMsgState').textContent = m.on ? '● On screen' : '';
    $('#fnMsgState').className = 'fn-state' + (m.on ? ' live' : '');
    $('#fnMsgShow span').textContent = m.on && typed !== m.text ? 'Update message' : 'Show message';
    $('#fnMsgShow').disabled = !typed || (m.on && typed === m.text);
    $('#fnMsgHide').disabled = !m.on;
    $('#fnMsgLen').textContent = $('#fnMsgText').value.length ? `${$('#fnMsgText').value.length}/200` : '';
    // 1.4.2: the Stage's message
    const sm = S.fn.stageMsg, styped = $('#fnStageText').value.replace(/\s+/g, ' ').trim();
    $('#fnStageState').textContent = sm.on ? '● On the Stage' : '';
    $('#fnStageState').className = 'fn-state' + (sm.on ? ' live' : '');
    $('#fnStageShow span').textContent = sm.on && styped !== sm.text ? 'Update message' : 'Show on the Stage';
    $('#fnStageShow').disabled = !styped || (sm.on && styped === sm.text);
    $('#fnStageHide').disabled = !sm.on;
    $('#fnStageLen').textContent = $('#fnStageText').value.length ? `${$('#fnStageText').value.length}/200` : '';
    const recent = recentMessages();
    const rh = recent.length ? '<span class="muted">Recent:</span>' + recent.map((x, i) => `<button type="button" class="chip" data-recent="${i}" title="${esc(x)}">${esc(x.length > 40 ? x.slice(0, 38) + '…' : x)}</button>`).join('') : '';
    if ($('#fnMsgRecent')._h !== rh) { $('#fnMsgRecent').innerHTML = rh; $('#fnMsgRecent')._h = rh; }
    renderTimer();
  }
  function renderTimer() {
    const t = S.fn.timer, on = timerOn(t), left = on ? timerLeft(t) : 0;
    const show = $('#fnTimerShow');
    show.textContent = on ? CMStage.fmt(left) : CMStage.fmt(typedTimerMs());
    show.className = 'fn-clock' + (!on ? ' idle' : left < 0 ? ' over' : left <= 60000 ? ' warn' : '') + (on && !t.run ? ' paused' : '');
    $('#fnTimerState').textContent = !on ? '' : t.run ? (left < 0 ? '● Over time' : '● Running') : 'Paused';
    $('#fnTimerState').className = 'fn-state' + (on && t.run ? (left < 0 ? ' over' : ' live') : '');
    $('#fnPause span').textContent = on && !t.run ? 'Resume' : 'Pause';
    $('#fnPause').disabled = !on; $('#fnReset').disabled = !on;
    // the tab's badge: the message and the timer at a glance from any tab
    const badge = [S.fn.msg.on || S.fn.stageMsg.on ? 'MSG' : '', on ? CMStage.fmt(left) : '', S.fn.cd.on ? 'CD ' + CMStage.fmt(Math.max(0, cdLeft(S.fn.cd))) : ''].filter(Boolean).join(' · ');
    $('#fnCount').hidden = !badge; $('#fnCount').textContent = badge;
    $('#fnCount').classList.toggle('over', on && left < 0);
  }

  /* The Background button (17.5): another background from the library, picked at random. The background is shared
     by every device (settings.json). 1.4.2: read-only too (no internet, signed out): it changes here at once, and goes to
     the library when it can be changed again (selectBackground). */
  function randomBackground() {
    const names = [...S.backgrounds.keys()].filter(n => n !== S.settings.bgName);
    if (!names.length) { toast(S.backgrounds.size ? 'There is only one background in the library — add more in the Backgrounds tab.' : 'No backgrounds yet — add some in the Backgrounds tab.', 'warn', 'bgrand'); return false; }
    const name = names[Math.floor(Math.random() * names.length)];
    selectBackground(name);
    toast(`Background: ${name.replace(/\.[^.]+$/, '')}`, '', 'bgrand', 2500);
    return true;
  }

  /* ================= Tabs & keyboard ================= */
  function switchTab(t) {
    if (t !== 'bible') clearTithes();
    S.tab = t;
    $$('.lib-tabs .tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    $('#tab-songs').hidden = t !== 'songs';
    if (t === 'songs' && songMore) requestAnimationFrame(() => { if (songMore) songMore(); });   // 1.0.1: rows it could not draw while hidden
    $('#tab-bible').hidden = t !== 'bible';
    $('#tab-bg').hidden = t !== 'bg';
    $('#tab-custom').hidden = t !== 'custom';
    $('#tab-fn').hidden = t !== 'fn';
    if (t === 'fn') renderFn();
    if (t === 'bg') renderBackgrounds();
    if (t === 'custom') renderCustomList();
    if (t === 'bible') renderScripture();
    saveUI();
  }

  /* 1.0.0 (seventh round): the church's key layout. Song sections on the left hand — verses on the home row (A S D F G H),
     choruses below them going left (C X Z), bridges going right (B N M), pre-choruses P and [, then Intro, Outro, Ending —
     and L Logo, Q Clear text, W another background, . Black. Esc only closes (Fullscreen here, a window). A section key
     jumps to that section's first slide in the song that is live; when no song is live, the song in Preview goes live
     there. A section that comes more than once (a chorus after each verse) goes to the next one after the current slide. */
  // the letter keys can be turned off on a computer (Settings → Keyboard shortcuts); on unless turned off
  const SHORTCUTS = {
    get on() { try { return localStorage.getItem('cm-shortcuts') !== '0'; } catch (e) { return true; } },
    set on(v) { try { localStorage.setItem('cm-shortcuts', v ? '1' : '0'); } catch (e) { /* ignore */ } }
  };
  const SECTION_KEYS = { a: 'verse 1', s: 'verse 2', d: 'verse 3', f: 'verse 4', g: 'verse 5', h: 'verse 6',
    c: 'chorus 1', x: 'chorus 2', z: 'chorus 3', b: 'bridge 1', n: 'bridge 2', m: 'bridge 3',
    p: 'pre-chorus 1', '[': 'pre-chorus 2', i: 'intro', o: 'outro', e: 'ending' };
  // "Verse", "Verse 1", "verse1", "Pre Chorus 2", "Prechorus", "Ending:" -> the names above ('' for anything else)
  function sectionKeyName(label) {
    const l = String(label || '').toLowerCase().replace(/[.:]+$/, '').replace(/\s+/g, ' ').trim();
    let m = l.match(/^(verse|chorus|bridge|pre[- ]?chorus)\s*(\d+)?$/);
    if (m) return (m[1].startsWith('pre') ? 'pre-chorus' : m[1]) + ' ' + (m[2] ? +m[2] : 1);
    m = l.match(/^(intro|outro|ending)$/);
    return m ? m[1] : '';
  }
  const sectionTitle = want => want.replace(/ 1$/, '').replace(/^./, c => c.toUpperCase()).replace('Pre-chorus', 'Pre-Chorus');
  // The first slide of each block of `want` (a block: the slides of one section, one after the other); the next one
  // after slide `from`, or the first.
  function nextSectionStart(slides, want, from) {
    const starts = [];
    slides.forEach((sl, i) => { if ((i === 0 || slides[i - 1].label !== sl.label) && sectionKeyName(sl.label) === want) starts.push(i); });
    if (!starts.length) return -1;
    const next = starts.find(i => i > from);
    return next == null ? starts[0] : next;
  }
  function sectionJump(want) {
    const L = S.live, P = S.preview;
    const song = x => x && x.item && x.item.type === 'song';
    if (song(L)) {
      const i = nextSectionStart(L.slides, want, L.index);
      if (i < 0) { toast(`This song has no ${sectionTitle(want)}`, '', 'seckey', 2500); return; }
      S.loopPaused = false; showLiveIndex(i);
    } else if (song(P)) {
      const i = nextSectionStart(P.slides, want, -1);
      if (i < 0) { toast(`This song has no ${sectionTitle(want)}`, '', 'seckey', 2500); return; }
      goLive(P.item, i, P.schedIndex);
    } else toast(`${sectionTitle(want)}: put a song live or in Preview first`, '', 'seckey', 2500);
  }
  function handleKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (inField(e.target)) return;
    const k = e.key, low = k.length === 1 ? k.toLowerCase() : k;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(k)) { e.preventDefault(); liveStep(1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); liveStep(-1); }
    else if (k === 'Escape') { if (!$('#localOut').hidden) closeLocal(); }   // Esc only closes (1.0.0, seventh round)
    else if (k === 'Home' && S.live) showLiveIndex(0);
    else if (k === 'End' && S.live) showLiveIndex(S.live.slides.length - 1);
    else if (!SHORTCUTS.on) return;   // the letter keys are off on this computer
    else if (k === '.') setMode('black');
    else if (low === 'l') setMode('logo');
    else if (low === 'q') setMode('clear');
    else if (low === 'w') randomBackground();
    else if (SECTION_KEYS[low] || e.code === 'BracketLeft') { e.preventDefault(); sectionJump(SECTION_KEYS[low] || 'pre-chorus 2'); }
  }

  /* ================= Event wiring ================= */
  function bindEvents() {
    // 1.5.0: Activate screen: its name turns the screens on or off; its ▾ opens the panel (every screen output)
    $('#btnScreens').onclick = activateScreens;
    $('#btnScreensPick').onclick = togglePop;
    $('#screenPopIdentify').onclick = () => { if (pop.d) identifyScreens(pop.d); };
    $('#screenPop').addEventListener('click', e => {
      const b = e.target.closest('[data-shape]');
      if (b) {   // 1.4.2: Slide shape, for the output whose part it is in
        const f = b.closest('[data-shape-for]').dataset.shapeFor;
        localStorage.setItem(SHAPE_KEY[f], b.dataset.shape);
        applyShapes(); renderPop(true);
        return;
      }
      if (e.target.closest('[data-sp="find"]')) { loadPopScreens(true); return; }
      const w = e.target.closest('[data-sp-win]');   // no list of the screens: the output in a window
      if (w) {
        const f = w.dataset.spWin;
        if (!isOpenFor(f)) openFor(f);
        else if (confirm(`Turn off the ${outName(f)}? ${blankWhat(f)}`)) closeFor(f);
        renderPop(true);
      }
    });
    $('#screenPopRows').addEventListener('change', e => { const el = e.target.closest('[data-sp-sel]'); if (el) pickScreen(+el.dataset.spSel, el.value); });
    $('#screenPopRows').addEventListener('focusout', () => setTimeout(() => renderPop(), 0));   // drawn again once its list is left
    document.addEventListener('pointerdown', e => { if (!$('#screenPop').hidden && !e.target.closest('#screenPop, #btnScreensPick')) closePop(); });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || $('#screenPop').hidden) return;
      const inside = $('#screenPop').contains(document.activeElement) || document.activeElement === document.body;
      closePop(); e.stopPropagation();
      if (inside) try { $('#btnScreensPick').focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    }, true);
    window.addEventListener('resize', () => { if (!$('#screenPop').hidden) placePop(); });
    $('#btnConnect').onclick = () => { CMRemoteHost.openConnect(); frMark('connect'); };   // 1.5.0 (second round): the first steps list
    $('#loopPause').onclick = () => { S.loopPaused = !S.loopPaused; loopTick(); };
    setInterval(loopTick, 250);
    $('#cLoop').addEventListener('change', () => { if (CE) CE.dirty = true; });
    $('#cLoopSecs').addEventListener('input', () => { if (CE) CE.dirty = true; $('#cLoop').checked = true; });
    $('#lvBgRand').onclick = randomBackground;
    // Function tab (17.5)
    $('#fnMsgShow').onclick = () => showMessage();
    $('#fnMsgHide').onclick = hideMessage;
    $('#fnMsgText').addEventListener('input', renderFn);
    $('#fnMsgText').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); showMessage(); } });
    // 1.4.2: the Stage's own message
    $('#fnStageShow').onclick = () => showStageMessage();
    $('#fnStageHide').onclick = hideStageMessage;
    $('#fnStageText').addEventListener('input', renderFn);
    $('#fnStageText').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); showStageMessage(); } });
    $('#fnMsgRecent').addEventListener('click', e => {
      const b = e.target.closest('[data-recent]'); if (!b) return;
      $('#fnMsgText').value = recentMessages()[+b.dataset.recent] || ''; renderFn(); $('#fnMsgText').focus();
    });
    $('#fnPresets').addEventListener('click', e => { const b = e.target.closest('[data-min]'); if (!b) return; $('#fnMinutes').value = b.dataset.min; timerStart(+b.dataset.min * 60000); });
    $('#fnStart').onclick = () => timerStart();
    $('#fnPause').onclick = timerPause;
    $('#fnReset').onclick = timerReset;
    $('#fnMinutes').addEventListener('input', renderTimer);
    $('#fnMinutes').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); timerStart(); } });
    $$('#tab-fn [data-add]').forEach(b => b.onclick = () => timerAdd(+b.dataset.add * 1000));
    setInterval(() => { if (timerOn(S.fn.timer)) renderTimer(); }, 500);
    // 1.4.0: Countdown on screen
    loadCd();
    setInterval(cdTick, 500);
    $('#cdMode').addEventListener('click', e => { const b = e.target.closest('[data-cd-mode]'); if (!b) return; S.fn.cd.mode = b.dataset.cdMode; cdChanged(); });
    $('#cdPresets').addEventListener('click', e => { const b = e.target.closest('[data-cd-min]'); if (!b) return; S.fn.cd.mins = +b.dataset.cdMin; if (S.fn.cd.on) cdStart(+b.dataset.cdMin); else cdChanged(); });
    $('#cdAt').addEventListener('input', () => { S.fn.cd.at = $('#cdAt').value; renderCd(); });
    $('#cdLabel').addEventListener('input', () => { S.fn.cd.label = $('#cdLabel').value.replace(/\s+/g, ' ').trim().slice(0, 60); if (S.fn.cd.on) cdChanged(); else try { localStorage.setItem('cm-fn-cd', JSON.stringify(S.fn.cd)); } catch (e) { /* ignore */ } });
    $('#cdStart').onclick = () => cdStart(0);
    $('#cdPause').onclick = cdPause;
    $('#cdReset').onclick = cdReset;
    $('#btnLocal').onclick = openLocal;
    $('#localOut').addEventListener('dblclick', () => { if (!S.mirror) closeLocal(); });   // in mirror mode two quick taps are two "next"s
    // 1.3.0: phones don't send a double-click here (the full-screen view takes all touches), so two quick taps are counted
    // by hand; a single tap shows a ✕ for a few seconds, the plain way out
    { let lastTap = 0, lx = 0, ly = 0, hideX = 0;
      $('#localOut').addEventListener('pointerup', e => {
        if (S.mirror || e.pointerType === 'mouse') return;
        const now = Date.now();
        if (now - lastTap < 380 && Math.abs(e.clientX - lx) < 40 && Math.abs(e.clientY - ly) < 40) { lastTap = 0; closeLocal(); return; }
        lastTap = now; lx = e.clientX; ly = e.clientY;
        const x = $('#localExit'); x.hidden = false; clearTimeout(hideX); hideX = setTimeout(() => { x.hidden = true; }, 3000);
      });
      $('#localExit').addEventListener('pointerup', e => { e.stopPropagation(); closeLocal(); });
    }
    const fsChange = () => { if (!document.fullscreenElement && !document.webkitFullscreenElement && !$('#localOut').hidden) closeLocal(); };
    document.addEventListener('fullscreenchange', fsChange);
    document.addEventListener('webkitfullscreenchange', fsChange);
    $('#mirrorStart').onclick = startMirror;
    bindMirror();
    $('#btnSettings').onclick = () => { fillSettings(); renderStorageStatus(); renderPcFolder(); $('#settingsDialog').showModal(); };
    $('#btnHelp').onclick = () => openHelp();   // 1.0.0
    $('#setShortcuts').addEventListener('change', e => {   // 1.0.0 (seventh round): this computer only
      SHORTCUTS.on = e.target.checked;
      toast(e.target.checked ? 'Keyboard shortcuts on' : 'Keyboard shortcuts off on this computer (the arrow keys, Space and Page Up/Down still move between slides)', '', 'keys', 4000);
    });
    // 1.0.0: Desktop app (the website only)
    $('#btnDesktop').onclick = openDesktopDialog;
    $('#deskOpen').onclick = () => { const to = deskTarget || deskLink(); if (to) window.open(to, '_blank', 'noopener'); };
    $('#pcFolderBtns').addEventListener('click', e => {
      const b = e.target.closest('[data-pc]');
      if (!b) return;
      if (b.dataset.pc === 'stop') stopPcFolder();
      else if (b.dataset.pc === 'open') CMLocal.open();
      else usePcFolder(b.dataset.pc);
    });
    $('#btnLibrary').onclick = onLibraryButton;
    // 1.5.0: the stream's settings, in the Activate screen panel (was the Live stream output window, Stream in the top bar)
    $('#streamOpen').onclick = () => {
      if (!CMStream.isOpen()) { openStream(); return; }
      if (!confirm('Close the Zoom/OBS window? Zoom, Teams, Meet or OBS sharing it lose its picture.')) return;
      CMStream.close(); updateStreamStatus();
    };
    $('#streamToggle').onclick = () => { S.streamHidden = !S.streamHidden; updateOutputs(); renderStreamSection(); };
    // 1.5.0 (second round): Standard and Expert mode, More settings (remembered open or folded), Set up streaming,
    // Set up syncing, the first steps list (and Help → First steps → Show the list again, from the Help window)
    $('#uiModeSeg').addEventListener('click', e => { const b = e.target.closest('[data-ui-mode]'); if (b && b.dataset.uiMode !== uiMode()) setUiMode(b.dataset.uiMode); });
    $('#brandMode').onclick = () => openSettingsAt('#setModeSec');
    $('#spMore').open = lsGet('cm-sp-more') === '1';
    $('#spMore').addEventListener('toggle', () => { lsSet('cm-sp-more', $('#spMore').open ? '1' : ''); });
    $('#streamHelpOpen').onclick = openStreamHelp;
    bindStreamHelp(); bindWizard(); bindCloud(); bindUpdates();
    $('#slideGrid').addEventListener('click', e => { const b = e.target.closest('[data-fr]'); if (b) { e.stopPropagation(); firstRunAction(b.dataset.fr); } });
    window.addEventListener('storage', e => {
      if (e.key === 'cm-fr-show' && e.newValue) firstRunAgain();
      else if (e.key === UI_KEY) { applyUiMode(); renderFolderStatus(); }
    });
    $('#streamBg').addEventListener('click', e => {
      const b = e.target.closest('[data-bg]');
      if (!b) return;
      streamPref.bg = b.dataset.bg; renderStreamSection(); CMCameras.reconcile();   // 1.4.2: (its viewers elsewhere follow)
      (b.dataset.bg === 'camera' ? refreshCameras(false) : Promise.resolve()).then(applyStreamSource);
    });
    $('#streamCam').addEventListener('change', e => { streamPref.cam = e.target.value; CMCameras.reconcile(); applyStreamSource(); });
    $('#streamSound').addEventListener('change', e => { streamPref.sound = e.target.value; e.target.blur(); applyStreamSound(); renderSoundList(); });   // 1.5.0
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', () => { if (!$('#screenPop').hidden) renderSoundList(); });
    // 1.4.2: mirror mode is for a phone or tablet on the website (in Connect); the desktop app has the output window
    if (desk()) { const li = $('#mirrorStart').closest('li'); if (li) li.hidden = true; }
    $('#folderBox').addEventListener('click', e => {
      const b = e.target.closest('[data-folder]'); if (!b) return;
      const a = b.dataset.folder;
      if (a === 'desksave' || a === 'deskclear') {
        const site = a === 'desksave' && $('#gDeskSite') ? $('#gDeskSite').value.trim() : undefined;
        const save = a === 'desksave' ? [$('#gDeskId').value, $('#gDeskSecret').value] : ['', ''];
        if (a === 'desksave' && !save[0].trim() && !site) { toast('Paste the website address (or the client ID) first', 'warn'); return; }
        desk().saveGoogleConfig(save[0], save[1], site)
          .then(r => {
            S.deskCfg = r; renderFolderStatus(); renderSongs();
            if (r.siteUrl) { window.CM_CONFIG = window.CM_CONFIG || {}; window.CM_CONFIG.siteUrl = r.siteUrl; }
            toast(!r.hasClient ? (site ? `The Google setting could not be read from ${site} — check the address (and the internet), or paste the client ID and secret.` : 'Cleared. The website’s js/config.js has no desktop client yet, so set one here or there.')
              : a === 'deskclear' ? 'This computer now uses the website’s Google setting.'
              : offlineMode() ? 'Saved. Now click “Switch to Online…” to sign in to Google.'
              : S.folder && S.folder.status === 'connected' ? 'Saved. Sign out and in again to use the new client.' : 'Saved. Now click “Sign in with Google”.', r.hasClient ? '' : 'warn');
          })
          .catch(err => toast(String(err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'warn'));
        return;
      }
      if (a === 'cfreload') { location.reload(); return; }   // 0.0.1: the website, once its database is linked
      if (cloudAction(a, b)) return;   // 1.5.0: the library on Cloudflare
      if (a === 'signin') libSignIn(); else if (a === 'refresh') { if (S.folder && S.folder.noConn && S.folder.status !== 'connected') onLibraryButton(); else folderLoad(false); }
      else if (a === 'signout') libSignOut(); else if (a === 'migrate') migrateFromSite();
      else if (a === 'libimport') openFolderImport();
      else if (a === 'offline') goOffline(); else if (a === 'online') goOnline(); else if (a === 'wizard') openSyncWizard();   // 1.5.0 (second round; the desktop app: cloudAction, the choice first)
      else if (a === 'backupnow') backupCheck(true); else if (a === 'restore') restoreFrom('drive'); else if (a === 'restorelocal') restoreFrom('local');
      else if (a === 'backupopen' && deskBackup()) deskBackup().open();
    });
    $('#bibleAdd').onclick = () => { if (!canEdit()) return; $('#fileBible').value = ''; $('#fileBible').click(); };
    $('#fileBible').addEventListener('change', async e => {
      const list = [];
      for (const f of e.target.files) list.push({ name: f.name, bytes: await readFile(f) });
      importBibleFiles(list);
    });
    // 1.4.2: Settings → Bible — Use (ticked) and the language (typed over; Enter or leaving the box saves it)
    $('#bibleSlots').addEventListener('change', e => {
      const u = e.target.closest('[data-bible-use]'); if (u) { setBibleUse(u.dataset.bibleUse, u.checked); return; }
      const l = e.target.closest('[data-bible-lang]'); if (l) { const id = l.dataset.bibleLang; l.blur(); setBibleLang(id, l.value); }
    });
    $('#bibleSlots').addEventListener('keydown', e => {
      const l = e.target.closest('[data-bible-lang]'); if (!l) return;
      if (e.key === 'Enter') { e.preventDefault(); l.blur(); }   // (the dialog's form would otherwise close)
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); l.value = bibleLang(l.dataset.bibleLang); l.blur(); }
    });
    $('#bibleSlots').addEventListener('focusout', e => { if (e.target.closest('[data-bible-lang]')) setTimeout(renderSlots, 0); });
    $('#bibleSlots').addEventListener('click', async e => {
      const d = e.target.closest('[data-bible-del]'); if (!d || !canEdit()) return;
      const b = S.bibles.get(d.dataset.bibleDel); if (!b || !b.file) return;
      if (!(await confirmDelete({ kind: 'Bible', name: b.abbr }))) return;
      try { await LIB().deleteBible(b.file); await libraryReload(); toast(`${b.abbr} removed`); }
      catch (err) { toast('Could not remove: ' + err.message, 'warn'); }
    });
    document.addEventListener('keydown', handleKey);

    // Live controls
    $('#lvPrev').onclick = () => liveStep(-1);
    $('#lvNext').onclick = () => liveStep(1);
    $$('.live-controls .mode').forEach(b => b.onclick = () => setMode(b.dataset.mode));
    $('#liveList').addEventListener('click', e => {
      const r = e.target.closest('.live-row'); if (!r || !S.live) return;
      showLiveIndex(+r.dataset.i);
    });

    // Video controls under Live
    $('#vidPlay').onclick = () => videoCommand('toggle');
    $('#vidRestart').onclick = () => videoCommand('restart');
    $('#vidMute').onclick = () => videoCommand('mute');
    $('#vidSeek').addEventListener('click', e => { const r = e.currentTarget.getBoundingClientRect(); videoCommand('seek', Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); });

    // Preview
    $('#slideGrid').addEventListener('click', e => {
      const t = e.target.closest('.thumb'); if (!t || !S.preview) return;
      const L = S.live, i = +t.dataset.i;
      if (L && L.schedIndex === S.preview.schedIndex && i < L.slides.length && sameItem(L.item, S.preview.item)) { S.loopPaused = false; showLiveIndex(i); return; }
      goLive(S.preview.item, i, S.preview.schedIndex);
    });
    $('#pvLive').onclick = () => S.preview && goLive(S.preview.item, 0, S.preview.schedIndex);
    $('#pvAdd').onclick = () => {
      if (!S.preview) return;
      const at = addToSchedule(S.preview.item);
      if (at >= 0) S.preview.schedIndex = at;
      renderPreview(); renderSchedule();
    };
    $('#pvEdit').onclick = () => {
      if (!S.preview) return;
      if (S.preview.item.type === 'custom') { const c = resolveCustom(S.preview.item); if (c) openCustomEditor(c.id); return; }
      const s = resolveSong(S.preview.item); if (s) openSongEditor(s.id);
    };

    // Schedule
    // Moves item i to index j (j counted before the move), keeping Live / Preview on the same items.
    const moveScheduleItem = (i, j) => {
      const liveItem = S.live && S.live.schedIndex >= 0 ? S.schedule[S.live.schedIndex] : null;
      const pvItem = S.preview && S.preview.schedIndex >= 0 ? S.schedule[S.preview.schedIndex] : null;
      const [it] = S.schedule.splice(i, 1);
      S.schedule.splice(j, 0, it);
      if (liveItem) S.live.schedIndex = S.schedule.indexOf(liveItem);
      if (pvItem) S.preview.schedIndex = S.schedule.indexOf(pvItem);
    };
    $('#schedList').addEventListener('click', e => {
      const row = e.target.closest('[data-i]'); if (!row) return;
      const i = +row.dataset.i;
      const mv = e.target.closest('[data-move]');
      if (mv) {
        const j = i + +mv.dataset.move;
        if (j < 0 || j >= S.schedule.length || !schedCanEdit()) return;
        moveScheduleItem(i, j);
        scheduleEdited(); renderSchedule(); renderLive();
        return;
      }
      if (e.target.closest('[data-del]')) {
        if (!schedCanEdit()) return;
        removeScheduleItem(i);
        scheduleEdited(); renderSchedule(); renderPreview(); renderLive();
        return;
      }
      if (e.target.closest('[data-ren]')) { renameSection(i); return; }
      const it = S.schedule[i];
      if (isSection(it)) {   // choose (or un-choose) the section that new items are added to
        S.schedTarget = S.schedTarget === it.uid ? null : it.uid;
        renderSchedule();
        return;
      }
      if (S.schedTarget) { S.schedTarget = null; renderSchedule(); }
      setPreview(it, i); mobileView('preview');
    });
    $('#schedList').addEventListener('dblclick', e => {
      const row = e.target.closest('[data-i]'); if (!row || e.target.closest('[data-del], [data-move], [data-ren]')) return;
      const i = +row.dataset.i;
      if (isSection(S.schedule[i])) renameSection(i); else goLive(S.schedule[i], 0, i);
    });
    // Drag & drop into / within schedule
    const sched = $('#schedList');
    sched.addEventListener('dragstart', e => {
      const li = e.target.closest('[data-i]'); if (!li) return;
      if (schedReadOnly()) { e.preventDefault(); return; }
      e.dataTransfer.setData('text/cm-sched', li.dataset.i); e.dataTransfer.effectAllowed = 'move';
    });
    sched.addEventListener('dragover', e => {
      const types = e.dataTransfer.types;
      if (!types.includes('text/cm-sched') && !types.includes('text/cm-item')) return;
      e.preventDefault();
      $$('#schedList .drop-before').forEach(x => x.classList.remove('drop-before'));
      const li = e.target.closest('[data-i]'); if (li) li.classList.add('drop-before');
      sched.classList.add('drop');
    });
    sched.addEventListener('dragleave', e => { if (!sched.contains(e.relatedTarget)) { sched.classList.remove('drop'); $$('.drop-before').forEach(x => x.classList.remove('drop-before')); } });
    sched.addEventListener('drop', e => {
      e.preventDefault(); e.stopPropagation();
      sched.classList.remove('drop'); $$('.drop-before').forEach(x => x.classList.remove('drop-before'));
      if (!schedCanEdit()) return;
      const li = e.target.closest('[data-i]');
      let at = li ? +li.dataset.i : S.schedule.length;
      const from = e.dataTransfer.getData('text/cm-sched');
      if (from !== '') {
        const fi = +from;
        if (fi < at) at--;
        if (fi === at) return;
        moveScheduleItem(fi, at);
        scheduleEdited(); renderSchedule(); renderLive();
      } else {
        const item = JSON.parse(e.dataTransfer.getData('text/cm-item') || 'null');
        if (item) addToSchedule(item, at);
      }
    });
    /* 1.0.0: more things drag into the schedule: a Bible passage (its highlighted verses, or one verse dragged from
       outside them), a History row, and the Preview title. On touch screens (no mouse dragging there), press and hold
       a song, presentation, verse or History row, then drag it onto the schedule. */
    const passageDragItem = v => {
      const n = +v.dataset.v, it = bibleItemFromNav();
      if (!it) return null;
      if (!(S.nav.from && n >= S.nav.from && n <= S.nav.to)) { it.from = n; it.to = n; }
      return it;
    };
    const dragSources = [
      ['#passage', '.vs', passageDragItem],
      ['#bibleHist', '[data-hist]', r => { const h = bibleHistory()[+r.dataset.hist]; return h ? histItem(h) : null; }],
      ['#passage', '[data-hist]', r => { const h = bibleHistory()[+r.dataset.hist]; return h ? histItem(h) : null; }],
      ['#songList', '.song-row', r => songItem(r.dataset.id)],
      ['#customList', '.custom-row', r => { const c = S.customs.get(r.dataset.id); return c ? customItem(c) : null; }]
    ];
    const dragChip = item => {
      const info = itemInfo(item), d = document.createElement('div');
      d.className = 'drag-chip'; d.innerHTML = `<b>${esc(info.title)}</b>${info.sub ? ` <small>${esc(info.sub)}</small>` : ''}`;
      document.body.appendChild(d);
      return d;
    };
    dragSources.slice(0, 3).forEach(([box, sel, get]) => $(box).addEventListener('dragstart', e => {
      const el = e.target.closest && e.target.closest(sel); if (!el || !$(box).contains(el)) return;
      const item = get(el); if (!item) { e.preventDefault(); return; }
      e.dataTransfer.setData('text/cm-item', JSON.stringify(item)); e.dataTransfer.effectAllowed = 'copy';
      const chip = dragChip(item);
      try { e.dataTransfer.setDragImage(chip, 16, 16); } catch (err) { /* ignore */ }
      setTimeout(() => chip.remove(), 0);
    }));
    $('#previewTitle').addEventListener('dragstart', e => {
      const p = S.preview;
      if (!p || p.schedIndex >= 0 || p.item.type === 'notes') { e.preventDefault(); return; }
      const item = { ...p.item }; delete item.uid;
      e.dataTransfer.setData('text/cm-item', JSON.stringify(item)); e.dataTransfer.effectAllowed = 'copy';
      const chip = dragChip(item);
      try { e.dataTransfer.setDragImage(chip, 16, 16); } catch (err) { /* ignore */ }
      setTimeout(() => chip.remove(), 0);
    });
    touchDragInit(dragSources, sched);
    $('#schedSection').onclick = addSection;
    $('#schedName').onclick = renameSchedule;
    $('#schedNew').onclick = newSchedule;
    // New schedule dialog (17.5)
    $('#nsList').addEventListener('click', async e => {
      const del = e.target.closest('[data-tpl-del]');
      if (del) {
        e.stopPropagation();
        if (!canEdit() || !(await confirmDelete({ kind: 'template', name: `the template “${schedTitle(del.dataset.tplDel)}”` }))) return;
        try { await LIB().deleteTemplate(del.dataset.tplDel); } catch (err) { toast('Could not delete: ' + err.message, 'warn'); return; }
        const NS = S.newSched; if (!NS) return;
        NS.templates = (NS.templates || []).filter(t => t.name !== del.dataset.tplDel);
        if (NS.pick === del.dataset.tplDel) NS.pick = '';
        renderTemplateList();
        return;
      }
      const r = e.target.closest('[data-tpl]'); if (r) pickTemplate(r.dataset.tpl);
    });
    $('#nsList').addEventListener('keydown', e => {
      const r = e.target.closest('.ns-row'); if (!r || e.target.closest('[data-tpl-del]')) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.click(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const all = [...$$('#nsList .ns-row')], n = all[all.indexOf(r) + (e.key === 'ArrowDown' ? 1 : -1)];
        if (n) n.focus();
      }
    });
    $('#nsList').addEventListener('dblclick', e => { const r = e.target.closest('[data-tpl]'); if (r && !e.target.closest('[data-tpl-del]')) createScheduleFromDialog(); });
    $('#nsName').addEventListener('input', () => { if (S.newSched) S.newSched.named = true; });
    $('#nsName').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); createScheduleFromDialog(); } });
    $('#nsCreate').onclick = createScheduleFromDialog;
    $('#nsSaveTpl').onclick = saveAsTemplate;
    $$('#newSchedDialog [data-close]').forEach(b => b.onclick = () => { $('#newSchedDialog').close(); });
    $('#newSchedDialog').addEventListener('close', () => { S.newSched = null; });
    $('#schedSave').onclick = () => { if (!S.folder) scheduleToFile(); };
    $('#schedExport').onclick = openSchedExport;   // 1.4.3: a schedule and what it uses, in one zip for another computer
    // their names beside the arrows when the schedule panel is wide enough (a class, not a container query: that would
    // make the panel the frame of the fixed-position menus inside it)
    if (window.ResizeObserver) new ResizeObserver(fitSchedHead).observe($('.panel.schedule'));
    $('#sxGo').onclick = saveSchedZip;
    $('#schedImport').onclick = () => { if (!canEdit()) return; $('#fileSchedZip').value = ''; $('#fileSchedZip').click(); };
    $('#fileSchedZip').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) openSchedImport(f); });   // (the same file can be chosen again)
    $('#siGo').onclick = runSchedImport;
    $('#siTable').addEventListener('change', e => {
      const t = e.target;
      if (!SI) return;
      if (t.id === 'siAll') {
        if (!t.value) return;
        [...SI.songs, ...SI.customs].forEach(r => { if (r.z && r.lib && r.action) r.action = t.value; });
        renderSchedImport(); return;
      }
      const m = /^(song|custom|video):(\d+)$/.exec((t.dataset && t.dataset.si) || '');
      if (!m) return;
      const r = (m[1] === 'song' ? SI.songs : m[1] === 'custom' ? SI.customs : SI.videos)[+m[2]];
      if (!r) return;
      r.action = t.value;
      if (m[1] !== 'custom') { siCount(); return; }
      renderSchedImport();   // a presentation's action decides whether its videos are needed
      const back = $(`#siTable select[data-si="${t.dataset.si}"]`); if (back) back.focus();
    });
    $('#schedOpen').onclick = () => { if (S.folder) openScheduleDialog(); else { $('#fileSchedule').value = ''; $('#fileSchedule').click(); } };
    $('#schedFiles').addEventListener('click', async e => {
      const row = e.target.closest('.sfile'); if (!row) return;
      const entry = (S.schedDlg || [])[+row.dataset.k]; if (!entry) return;
      const title = schedTitle(entry.name);
      const isOpen = (S.schedMeta.id && entry.id === S.schedMeta.id) || (S.scheduleName && entry.name.toLowerCase() === schedFile(S.scheduleName).toLowerCase());
      try {
        if (e.target.closest('[data-open]')) {
          if (!S.scheduleName && S.schedule.length && !confirm(`The schedule shown now is not saved ${libIn()}. Open the other one anyway? (It is not kept.)`)) return;
          await settleSchedule();   // the open one is saved first
          await openScheduleEntry(entry);
          $('#schedDialog').close();
        } else if (e.target.closest('[data-remove]')) {
          if (!canEdit()) return;
          if (!(await confirmDelete({ kind: 'schedule', name: `the schedule “${title}”` }, isOpen ? ' It is the schedule open now.' : ''))) return;
          await LIB().deleteSchedule(entry.name);
          if (S.schedCache && S.schedCache[entry.name]) { delete S.schedCache[entry.name]; CMStore.setKV('schedcache', S.schedCache); }
          if (isOpen) {
            S.schedTarget = null; S.schedAutoOpened = true;
            detachSchedule([]); setPreview(null);
          }
          openScheduleDialog();
        }
      } catch (err) { toast(err.message, 'warn'); }
    });
    $('#fileSchedule').addEventListener('change', e => e.target.files[0] && scheduleFromFile(e.target.files[0]));

    // Library tabs
    $$('.lib-tabs .tab').forEach(b => b.onclick = () => switchTab(b.dataset.tab));

    // Custom presentations
    $('#customSearch').addEventListener('input', debounce(renderCustomList, 120));
    $('#customNew').onclick = () => openCustomEditor(null);
    const customList = $('#customList');
    customList.addEventListener('click', e => {
      if (e.target.closest('[data-act="signin"]')) { libSignIn(); return; }
      if (e.target.closest('[data-act="newcustom"]')) { openCustomEditor(null); return; }
      const row = e.target.closest('.custom-row'); if (!row) return;
      const c = S.customs.get(row.dataset.id); if (!c) return;
      if (e.target.closest('[data-edit]')) { openCustomEditor(c.id); return; }
      if (e.target.closest('[data-add]')) { addToSchedule(customItem(c)); return; }
      setPreview(customItem(c));
      $$('#customList .custom-row.is-sel').forEach(r => r.classList.remove('is-sel')); row.classList.add('is-sel');
      mobileView('preview');
    });
    customList.addEventListener('dblclick', e => {
      const row = e.target.closest('.custom-row'); if (!row || e.target.closest('[data-add], [data-edit]')) return;
      const c = S.customs.get(row.dataset.id); if (c) addToSchedule(customItem(c));
    });
    customList.addEventListener('dragstart', e => {
      const row = e.target.closest('.custom-row'); if (!row) return;
      const c = S.customs.get(row.dataset.id); if (!c) return;
      e.dataTransfer.setData('text/cm-item', JSON.stringify(customItem(c)));
      e.dataTransfer.effectAllowed = 'copy';
    });
    // Presentation editor
    const cs = $('#cSlides');
    cs.addEventListener('input', e => {
      const f = e.target.dataset.f, card = e.target.closest('.cslide');
      if (card && CE && f === 'ltText') { CE.slides[+card.dataset.i].ltText = e.target.value; CE.dirty = true; return; }   // 17.5
      if (!card || !CE || (f !== 'heading' && f !== 'text')) return;
      const i = +card.dataset.i;
      CE.slides[i][f] = e.target.value; CE.dirty = true;
      customPreviewSoon(i);
    });
    cs.addEventListener('change', e => {
      const card = e.target.closest('.cslide'), f = e.target.dataset.f;
      if (!card || !CE) return;
      const i = +card.dataset.i;
      if (f === 'loop' || f === 'sound') { CE.slides[i][f] = e.target.checked; CE.dirty = true; return; }
      if (f === 'stream') { CE.slides[i].stream = e.target.value; CE.dirty = true; renderCustomSlides(); return; }   // 17.5
      if (f !== 'layout') return;
      CE.slides[i].layout = e.target.value; CE.dirty = true;
      renderCustomSlides();
      const sel = $(`#cSlides .cslide[data-i="${card.dataset.i}"] select`); if (sel) sel.focus();
    });
    cs.addEventListener('click', e => {
      const card = e.target.closest('.cslide'); if (!card || !CE) return;
      const i = +card.dataset.i;
      const mv = e.target.closest('[data-mv]');
      if (mv) {
        const j = i + +mv.dataset.mv;
        if (j < 0 || j >= CE.slides.length) return;
        [CE.slides[i], CE.slides[j]] = [CE.slides[j], CE.slides[i]]; CE.dirty = true;
        renderCustomSlides(); return;
      }
      if (e.target.closest('[data-rm]')) {
        const sl = CE.slides[i];
        if ((sl.heading || sl.text || sl.image || sl.video || sl.upload) && !confirm(`Remove slide ${i + 1}?`)) return;
        if (sl.localUrl) URL.revokeObjectURL(sl.localUrl);
        CE.slides.splice(i, 1); CE.dirty = true;
        renderCustomSlides(); return;
      }
      if (e.target.closest('[data-pic]')) { CE.picFor = i; const inp = $('#fileCustomPic'); inp.multiple = false; inp.value = ''; inp.click(); return; }
      if (e.target.closest('[data-vid]')) { CE.vidFor = i; $('#fileCustomVideo').value = ''; $('#fileCustomVideo').click(); return; }
      if (e.target.closest('[data-nopic]')) {
        CE.slides[i].image = ''; if (CE.slides[i].layout === 'image') CE.slides[i].layout = 'text';
        CE.dirty = true; renderCustomSlides();
      }
    });
    $('#cTitle').addEventListener('input', () => { if (CE) CE.dirty = true; });
    $('#cAddText').onclick = () => {
      if (!CE) return;
      CE.slides.push(blankSlide()); CE.dirty = true;
      renderCustomSlides();
      const last = $('#cSlides .cslide:last-child'); if (last) { last.scrollIntoView({ block: 'nearest' }); last.querySelector('input').focus(); }
    };
    $('#cAddPics').onclick = () => { if (!CE) return; CE.picFor = -1; const inp = $('#fileCustomPic'); inp.multiple = true; inp.value = ''; inp.click(); };
    $('#fileCustomPic').addEventListener('change', e => addCustomPictures([...e.target.files]));
    $('#cAddVideo').onclick = () => { if (!CE) return; CE.vidFor = -1; $('#fileCustomVideo').value = ''; $('#fileCustomVideo').click(); };
    $('#fileCustomVideo').addEventListener('change', e => { if (e.target.files[0]) setCustomVideo(e.target.files[0], CE ? CE.vidFor : -1); });
    $('#cSave').onclick = saveCustom;
    $('#cDelete').onclick = deleteCustomSlides;
    $$('#customDialog [data-close]').forEach(b => b.onclick = closeCustomEditor);
    $('#customDialog').addEventListener('cancel', e => { if (CE && CE.dirty) { e.preventDefault(); closeCustomEditor(); } });
    $('#customDialog').addEventListener('close', () => { if (CE) { CE.displays.forEach(d => d.ro && d.ro.disconnect()); CE.displays = []; } });
    $('#bgImport').onclick = () => { if (!canEdit()) return; $('#fileBg').value = ''; $('#fileBg').click(); };
    $('#fileBg').addEventListener('change', e => importBackgrounds([...e.target.files]));
    $('#bgNone').onclick = () => selectBackground(null);   // 1.4.2: choosing works read-only too (adding and deleting don't)
    $('#bgGrid').addEventListener('click', e => {
      if (e.target.closest('[data-act="bg-import"]')) { $('#bgImport').click(); return; }
      const it = e.target.closest('.bg-item'); if (!it) return;
      if (e.target.closest('[data-del]')) { deleteBackgroundItem(it.dataset.name); return; }
      selectBackground(it.dataset.name === S.settings.bgName ? null : it.dataset.name);   // 1.4.2: read-only too
    });

    // Songs
    $('#songSearch').addEventListener('input', debounce(e => { S.songQuery = e.target.value; renderSongs(); }, 120));
    const songPlaceholder = () => { $('#songSearch').placeholder = { all: 'Search title, artist or lyrics…', title: 'Search song titles…', lyrics: 'Search the lyrics…' }[songScope.v]; };
    $('#songScope').value = songScope.v; songPlaceholder();
    $('#songScope').addEventListener('change', e => { songScope.v = e.target.value; songPlaceholder(); renderSongs(); $('#songSearch').focus(); });
    $('#songSearch').addEventListener('keydown', e => {
      if (e.key === 'Enter') { const r = $('#songList .song-row'); if (r) setPreview(songItem(r.dataset.id)); }
    });
    $('#songImport').onclick = () => openSongImport();   // 1.4.3: the Import songs window (WorshipLink and other programs)
    $('#impFiles').onclick = () => { $('#fileImpFiles').value = ''; $('#fileImpFiles').click(); };
    $('#impFolder').onclick = () => { $('#fileImpFolder').value = ''; $('#fileImpFolder').click(); };
    $('#fileImpFiles').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) readImport(f.map(x => ({ file: x, path: x.name }))); });
    $('#fileImpFolder').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) readImport(f.map(x => ({ file: x, path: x.webkitRelativePath || x.name }))); });
    const impDrop = $('#impDrop');
    impDrop.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); impDrop.classList.add('over'); });
    impDrop.addEventListener('dragleave', () => impDrop.classList.remove('over'));
    impDrop.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); impDrop.classList.remove('over'); droppedItems(e.dataTransfer).then(list => { if (list.length) readImport(list); }); });
    $('#importDialog').addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); });
    $('#importDialog').addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); droppedItems(e.dataTransfer).then(list => { if (list.length) readImport(list); }); });
    $('#impBack').onclick = () => { impStep('pick'); $('#impBusy').hidden = true; };
    $('#impGo').onclick = runImport;
    $('#impTable').addEventListener('change', e => {
      const t = e.target;
      if (t.id === 'impAll') {
        if (!t.value) return;
        IMP.rows.forEach(r => { if (r.there) r.action = t.value; });
        $$('#impTable select[data-imp]').forEach(sel => { const r = IMP.rows[+sel.dataset.imp]; if (r) sel.value = r.action; });
        impCount(); return;
      }
      const r = t.dataset && t.dataset.imp != null ? IMP.rows[+t.dataset.imp] : null;
      if (r) { r.action = t.value; impCount(); }
    });
    $('#importDialog').addEventListener('close', () => { if (!IMP.busy) { IMP.res = null; IMP.rows = []; $('#impTable').innerHTML = ''; } });
    $('#songReport').onclick = openReport;   // 1.4.3: the CCLI report
    $('#repPeriod').addEventListener('change', e => { if (e.target.value !== 'dates') { const [f, t] = repPeriod(e.target.value); $('#repFrom').value = f; $('#repTo').value = t; } renderReport(); });
    ['#repFrom', '#repTo'].forEach(sel => $(sel).addEventListener('change', () => { $('#repPeriod').value = 'dates'; renderReport(); }));
    $('#repCopy').onclick = reportCopy;
    $('#repCsv').onclick = reportCsv;
    $('#reportDialog').addEventListener('click', e => {
      const add = e.target.closest('[data-rep-add]');
      if (add) { const r = REP.data && REP.data.rows[+add.dataset.repAdd]; if (r && r.song) { openSongEditor(r.song.id); setTimeout(() => $('#sCcli').focus(), 60); } return; }
      if (e.target.closest('#repLicSet')) { $('#reportDialog').close(); openSettingsAt('#setLicence'); }
    });
    $('#songDialog').addEventListener('close', () => { if ($('#reportDialog').open && REP.all) setTimeout(renderReport, 300); });
    $('#reportDialog').addEventListener('close', () => { REP.seq++; });
    $('#fileSongs').addEventListener('change', e => importFiles([...e.target.files]));
    $('#fileFolder').addEventListener('change', e => { const files = [...e.target.files]; if (files.length) importLibraryFolder(files); });
    $('#songNew').onclick = () => { if (canEdit()) openSongEditor(null); };
    $('#songExport').onclick = exportSongs;
    const songList = $('#songList');
    songListInit();
    songList.addEventListener('click', e => {
      if (e.target.closest('[data-act="import"]')) { $('#songImport').click(); return; }
      if (e.target.closest('[data-act="libimport"]')) { openFolderImport(); return; }
      if (e.target.closest('[data-act="pcfolder"]')) { usePcFolder('choose'); return; }
      if (e.target.closest('[data-act="pcallow"]')) { usePcFolder('allow'); return; }
      if (e.target.closest('[data-act="signin"]')) { libSignIn(); return; }
      if (e.target.closest('[data-act="migrate"]')) { migrateFromSite(); return; }
      const add = e.target.closest('[data-add]');
      if (add) { addToSchedule(songItem(add.dataset.add)); return; }
      const row = e.target.closest('.song-row'); if (!row) return;
      setPreview(songItem(row.dataset.id));
      $$('#songList .song-row.is-sel').forEach(r => r.classList.remove('is-sel')); row.classList.add('is-sel');
      mobileView('preview');
    });
    songList.addEventListener('dblclick', e => {
      const row = e.target.closest('.song-row'); if (!row || e.target.closest('[data-add]')) return;
      addToSchedule(songItem(row.dataset.id));
    });
    songList.addEventListener('dragstart', e => {
      const row = e.target.closest('.song-row'); if (!row) return;
      e.dataTransfer.setData('text/cm-item', JSON.stringify(songItem(row.dataset.id)));
      e.dataTransfer.effectAllowed = 'copy';
    });

    // Song editor
    $('#sLyrics').addEventListener('input', debounce(updateSongInfo, 150));
    $$('#songDialog [data-ins]').forEach(b => b.onclick = () => {
      const ta = $('#sLyrics'), pos = ta.selectionStart, v = ta.value;
      const header = `[${b.dataset.ins}]`;
      const before = v.slice(0, pos).replace(/\s*$/, ''), after = v.slice(pos);
      ta.value = (before ? before + '\n\n' : '') + header + '\n' + after.replace(/^\s*/, '');
      const c = (before ? before.length + 2 : 0) + header.length + 1;
      ta.setSelectionRange(c, c); ta.focus(); updateSongInfo();
    });
    $('#songForm').addEventListener('submit', async e => {
      if (e.submitter && e.submitter.value !== 'save') return;
      e.preventDefault();
      const title = $('#sTitle').value.trim();
      const parsed = CMSongs.parseText($('#sLyrics').value);
      if (!title) { $('#sTitle').focus(); return; }
      if (!parsed.sections.length) { toast('Add some lyrics first', 'warn'); return; }
      const existing = S.editingSongId ? S.songMap.get(S.editingSongId) : null;
      if (onSite()) {   // the website library can't be changed from here: hand over the file to put in the folder
        const file = { title, artist: $('#sArtist').value.trim(), key: $('#sKey').value.trim(), ccli: $('#sCcli').value.trim(), copyright: existing ? existing.copyright : '', sections: parsed.sections };
        const name = CMSongs.toFilename(file);
        download(name, new Blob([CMSongs.toText(file, name)], { type: 'text/plain' }));
        $('#songDialog').close();
        toast(`Downloaded “${name}”. Put it in church-app/library/Songs (replace the old file if you edited a song) and upload the web app to add it for everyone.`, '', 'songfile', 10000);
        return;
      }
      if (!canEdit()) return;
      if (inFolder() && existing && await LIB().songChangedOnDisk(existing) &&
        !confirm('This song was changed on another computer after you opened it. Save your version over it?')) return;
      let song = { ...(existing || {}), id: S.editingSongId || uid('s'), title, artist: $('#sArtist').value.trim(), key: $('#sKey').value.trim(), ccli: $('#sCcli').value.trim(), sections: parsed.sections };
      try { song = await saveSong(song); } catch (err) { toast('Could not save: ' + err.message, 'warn'); return; }
      $('#songDialog').close();
      renderSongs(); renderSchedule();
      setPreview(songItem(song.id), S.preview && S.preview.item.type === 'song' && resolveSong(S.preview.item) === song ? S.preview.schedIndex : -1);
      if (S.live && S.live.item.type === 'song' && resolveSong(S.live.item) === song) applySettings();
      toast('Song saved');
    });
    $('#sDelete').onclick = async () => {
      const id = S.editingSongId; if (!id || !canEdit()) return;
      const s = S.songMap.get(id);
      if (!(await confirmDelete({ kind: 'song', name: `“${s.title}”` }))) return;
      try { if (inFolder()) await LIB().deleteSong(s); else await CMStore.del('songs', id); }
      catch (err) { toast('Could not delete: ' + err.message, 'warn'); return; }
      S.songMap.delete(id); S.songs = S.songs.filter(x => x.id !== id);
      $('#songDialog').close();
      if (S.preview && S.preview.item.songId === id) setPreview(null);
      renderSongs(); renderSchedule();
      toast('Song deleted');
    };

    // Scripture
    // The Bible item in Preview follows the translation choice (unless it is a schedule item).
    const previewFollowsBible = () => {
      if (!S.preview || S.preview.item.type !== 'bible' || S.preview.schedIndex >= 0) return;
      const it = { ...S.preview.item, bibleId: S.bibleId };
      delete it.bibleId2; delete it.tithes;
      const b2 = bible2Id();
      if (S.tithes) it.tithes = true; else if (b2) it.bibleId2 = b2;
      setPreview(it, -1);
    };
    $('#bibleSelect').addEventListener('change', e => {
      const id = e.target.value;
      if (!S.bibles.has(id)) { e.target.value = S.bibleId; return; }
      S.bibleId = id; saveUI(); renderBible2Select(); renderScripture();
      previewFollowsBible(); parkSoon();
    });
    $('#bible2Select').addEventListener('change', e => {
      const v = e.target.value || '';
      if (v === 'tithes') {
        if (!hasTithes()) {
          toast('First type the tithes details (account name, number, code, reference): Settings → Tithes.', 'warn', 'bible2', 8000);
          renderBible2Select(); return;
        }
        S.tithes = true;
        toast('Tithes: the giving details on the left, the verse on the right. It goes back to None when you leave Scripture or show something else.', '', 'bible2', 7000);
      } else {
        S.tithes = false; S.bibleId2 = v;
        saveUI(); if (v) wakeBible(S.bibles.get(v));
        if (S.bibleId2) toast(`Side by side: ${currentBible().abbr} and ${S.bibles.get(S.bibleId2).abbr}, one verse per slide.`, '', 'bible2', 5000);
      }
      renderBible2Select(); previewFollowsBible();
    });
    // History column (17.5): click = Preview, double-click = live
    const histClick = e => {
      if (e.target.closest('[data-hist-clear]')) {
        if (confirm('Clear the Scripture history on this computer?')) { saveBibleHistory([]); renderBibleHistory(); }
        return true;
      }
      if (e.target.closest('[data-act="close-hist"]')) { renderPassage(); return true; }
      const cp = e.target.closest('[data-hist-copy]');   // 17.6: copy the reference ("Hebrews 11:8")
      if (cp) { if (e.type !== 'dblclick') copyHistRef(cp); return true; }
      const r = e.target.closest('[data-hist]');
      if (!r) return false;
      openHistory(+r.dataset.hist, e.type === 'dblclick');
      if (e.type !== 'dblclick') mobileView('preview');
      return true;
    };
    $('#bibleHist').addEventListener('click', histClick);
    $('#bibleHist').addEventListener('dblclick', histClick);
    $('#refInput').addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      runReference(bibleAuto.on || e.ctrlKey || e.metaKey || e.shiftKey);   // with Auto show on, Enter goes live at once
    });
    $('#refInput').addEventListener('input', debounce(() => {
      // Live-preview references while typing (search runs on Enter).
      const q = $('#refInput').value.trim(), bible = currentBible();
      if (!q || !bible) return;
      const ref = CMBible.parseReference(bible, q);
      if (ref && ref.chapter && /\d/.test(q)) runReference(false);
    }, 350));
    $('#refAuto').onclick = () => {
      bibleAuto.on = !bibleAuto.on; renderAutoShow();
      toast(bibleAuto.on ? 'Auto show is on: type a reference and press Enter — it goes live straight away.' : 'Auto show is off: Enter shows a reference in Preview (Shift+Enter sends it live).', '', 'autoshow', 5000);
      $('#refInput').focus();
    };
    renderAutoShow();
    $('#refCompress').onclick = () => setCompress(!bibleCompress.on, 'button');
    setCompress(bibleCompress.on);
    $('#refGo').onclick = () => (classicRef.on ? classicRef.run(bibleAuto.on) : runReference(bibleAuto.on));
    classicRef.init();
    $('#bookList').addEventListener('click', e => {
      const b = e.target.closest('[data-book]'); if (!b) return;
      S.searchResults = null;
      S.nav = { book: +b.dataset.book, chapter: 1, from: 0, to: 0 }; renderScripture(); saveUI();
    });
    $('#chapterList').addEventListener('click', e => {
      const c = e.target.closest('[data-ch]'); if (!c) return;
      S.searchResults = null;
      S.nav = { ...S.nav, chapter: +c.dataset.ch, from: 0, to: 0 }; renderScripture(); previewNav(); saveUI();
    });
    // A verse's whole text as a tooltip, set when the mouse first comes over it (17.5.2)
    $('#passage').addEventListener('mouseover', e => { const v = e.target.closest('.vs'); if (v && !v.title) v.title = v.querySelector('.vt').textContent; });
    $('#passage').addEventListener('click', e => {
      if (e.target.closest('[data-act="open-hist"]')) { $('#passage').innerHTML = '<div class="hist-in-passage"></div>'; renderBibleHistory(); $('#passage').scrollTop = 0; return; }
      if (histClick(e)) return;
      if (e.target.closest('[data-act="close-search"]')) { S.searchResults = null; renderPassage(); return; }
      const r = e.target.closest('.result');
      if (r) {
        S.searchResults = null;
        S.nav = { book: +r.dataset.rb, chapter: +r.dataset.rc, from: +r.dataset.rv, to: +r.dataset.rv };
        renderScripture(); previewNav(); saveUI(); return;
      }
      const v = e.target.closest('.vs'); if (!v) return;
      const n = +v.dataset.v;
      const touch = window.matchMedia('(hover: none)').matches;
      if ((e.shiftKey || (touch && S.nav.from && S.nav.from === S.nav.to && n > S.nav.from)) && S.nav.from) { S.nav.from = Math.min(S.nav.from, n); S.nav.to = Math.max(S.nav.to, n); window.getSelection().removeAllRanges(); }
      else { S.nav.from = n; S.nav.to = n; }
      $$('#passage .vs').forEach(x => { const k = +x.dataset.v; x.classList.toggle('sel', k >= S.nav.from && k <= S.nav.to); });
      previewNav(); saveUI();
    });
    $('#passage').addEventListener('dblclick', e => {
      if (e.target.closest('[data-hist]')) { histClick(e); return; }
      if (!e.target.closest('.vs') || !S.preview) return;
      window.getSelection().removeAllRanges();
      goLive(S.preview.item, 0);
    });

    // Splitter between top panels and library
    const sp = $('#splitter');
    sp.addEventListener('pointerdown', e => {
      sp.setPointerCapture(e.pointerId);
      const ws = $('#workspace').getBoundingClientRect();
      const move = ev => {
        const pct = Math.max(20, Math.min(75, (ws.bottom - ev.clientY) / ws.height * 100));
        S.settings.libHeight = Math.round(pct);
        document.documentElement.style.setProperty('--lib-h', pct + '%');
      };
      const up = () => { sp.removeEventListener('pointermove', move); sp.removeEventListener('pointerup', up); saveSettings(); monitor.scale(); };
      sp.addEventListener('pointermove', move); sp.addEventListener('pointerup', up);
    });

    // File drag & drop anywhere
    let dragDepth = 0;
    const isFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    window.addEventListener('dragenter', e => { if (isFiles(e)) { dragDepth++; $('#dropHint').classList.add('on'); } });
    window.addEventListener('dragleave', e => { if (isFiles(e) && --dragDepth <= 0) { dragDepth = 0; $('#dropHint').classList.remove('on'); } });
    window.addEventListener('dragover', e => { if (isFiles(e)) e.preventDefault(); });
    window.addEventListener('drop', e => {
      if (!isFiles(e)) return;
      e.preventDefault(); dragDepth = 0; $('#dropHint').classList.remove('on');
      if ($('#importDialog').open) return;   // dropped on the Import songs window: it reads them itself
      const items = droppedItems(e.dataTransfer);   // now: a folder's files can only be read while the drop lasts
      const files = [...e.dataTransfer.files];
      const imgs = files.filter(f => /^image\//.test(f.type));
      if (imgs.length) { importBackgrounds(imgs); switchTab('bg'); }
      // 1.4.3: a schedule zip from Export… opens Import schedule; song files, folders and Bibles the Import songs window
      if (files.length === 1 && /\.worshiplink\.zip$/i.test(files[0].name)) { openSchedImport(files[0]); return; }
      if (files.length > imgs.length) items.then(list => { const rest = list.filter(x => !/^image\//.test(x.file.type)); if (rest.length) openSongImport(rest); });
    });

    setInterval(() => { updateOutStatus(); updateStageStatus(); }, 2000);
    usageInit(); setInterval(() => { if (USAGE.dirty.size) usageSave(); }, 300000);   // 1.4.3: the songs shown, to the library
    setInterval(noteSongShown, 5000);   // a screen turned on, or midnight passed, while a song is up
  }

  /* ================= Permanent storage & offline ================= */
  async function requestPersist() {
    try {
      if (!navigator.storage || !navigator.storage.persist) return false;
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    } catch (e) { return false; }
  }
  async function renderStorageStatus() {
    const el = $('#storageStatus');
    if (!el) return;
    let persisted = false, usage = 0;
    try {
      if (navigator.storage && navigator.storage.persisted) persisted = await navigator.storage.persisted();
      if (navigator.storage && navigator.storage.estimate) usage = (await navigator.storage.estimate()).usage || 0;
    } catch (e) { /* ignore */ }
    const mb = (usage / 1048576).toFixed(1) + ' MB used';
    el.innerHTML = persisted
      ? `<span class="ok">✓ Stored permanently</span><span class="muted">— the browser will not clear this data on its own · ${mb}</span>`
      : `<span class="warn">Not yet permanent</span><span class="muted">— the browser could clear it if the disk gets full · ${mb}</span>
         <button type="button" class="btn sm" id="setPersist">Keep data permanently</button>`;
    const b = $('#setPersist');
    if (b) b.onclick = async () => {
      const ok = await requestPersist();
      if (!ok) toast('The browser declined. Bookmark the site or install it as an app (address bar ⊕), then try again.', 'warn');
      renderStorageStatus();
    };
  }
  function registerOffline() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    // After an upload, this page first opens from the saved copy while the new version downloads. Once it is ready,
    // reload into it — unless something is already being shown (then say so and let the operator reload later).
    const hadVersion = !!navigator.serviceWorker.controller, opened = Date.now();
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadVersion || reloading) return;
      const busy = S.live || CMOutput.outputDisplay() || CMRemoteHost.tvCount > 0 || document.querySelector('dialog[open]');
      if (!busy && Date.now() - opened < 60000) { reloading = true; location.reload(); }
      else toast('A new version of the app was installed. Reload the page when convenient to use it.', '', 'newversion', 12000);
    });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  /* ================= Library: Google Drive (the only source), with an offline copy on every device ================= */
  const fmtDate = ms => ms ? new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';

  // Offline or signed out: everything shared is read-only (songs, Bibles, backgrounds, saved schedules, slide style).
  function renderReadOnly() {
    const ro = !editable();
    document.body.classList.toggle('readonly', ro);
    $$('#settingsDialog [data-shared], #screenPop [data-shared]').forEach(el => { el.disabled = ro; });
    const why = offlineMode() ? 'Offline mode: the library folder on this computer can’t be used (Settings → Data).'
      : S.cloud && S.folder && !S.folder.offline ? 'Read-only: enter the church password (at the top) to change the shared slide style.'
      : cloudMissing() ? 'The slide style is shared through the library, and this website has none yet (Settings → Library says what to do).'
      : !S.folder ? 'The slide style is shared through Google Drive. Sign in with Google to change it.'
      : S.folder.status !== 'connected' ? 'Read-only: sign in to Google to change the shared slide style.'
      : 'Read-only while offline: the shared slide style can be changed again when the internet is back.';
    ['#sharedNote', '#streamSharedNote'].forEach(id => { const note = $(id); if (note) { note.hidden = !ro; note.textContent = why; } });
    const add = $('#bibleAdd'); if (add) add.disabled = ro;
    if ($('#bibleSlots')) renderSlots();
    $('#bgImport').disabled = ro;   // 1.4.2: backgrounds — chosen read-only too, but not added or deleted
    if ($('#bgGrid') && $('#bgGrid')._ro !== ro) { $('#bgGrid')._ro = ro; renderBackgrounds(); }
    if (!ro) flushBgPending();
  }

  /* ---- 1.0.0: the sync status in the library button, and the desktop app's loading screen ----
     While a sync downloads anything (or on the first sync after the start, or a sync someone asked for), the button
     shows a spinner and "Syncing 120/389" (the files being downloaded); afterwards "✓ Up to date" for a few seconds.
     The quiet checks every minute show nothing unless they download something. */
  const SYNC = { on: false, what: '', done: 0, total: 0, shown: false, timer: 0 };
  const SYNC_WORDS = { songs: 'songs', bibles: 'Bibles', backgrounds: 'backgrounds', videos: 'videos' };
  function renderSync() {
    const el = $('#btnLibrarySync'); if (!el) return;
    clearTimeout(SYNC.timer);
    if (!SYNC.on) { el.hidden = true; return; }
    el.hidden = false; el.className = 'lib-sync';
    // the kind ("songs") on wide screens only (CSS); the numbers count the files being downloaded of that kind
    el.innerHTML = '<i class="spin"></i><b class="t">' + (SYNC.total ? `Syncing <span class="k">${esc(SYNC_WORDS[SYNC.what] || SYNC.what)} </span>${SYNC.done}/${SYNC.total}` : 'Syncing…') + '</b>';
    el.title = SYNC.total ? `Downloading ${SYNC_WORDS[SYNC.what] || SYNC.what} from ${libWord()}: ${SYNC.done} of ${SYNC.total}` : `Checking ${libWord()} for changes`;
  }
  function syncStart() { SYNC.on = true; SYNC.shown = true; SYNC.total = 0; renderSync(); deskLoading({ step: 'sync' }); }
  function syncProgress(what, done, total) {
    if (!total) return;
    Object.assign(SYNC, { on: true, shown: true, what, done, total });
    renderSync(); deskLoading({ step: 'sync', what, done, total });
  }
  function syncFinished(ok) {
    if (!SYNC.on && !SYNC.shown) return;   // nothing showing (already finished)
    const shown = SYNC.shown;
    Object.assign(SYNC, { on: false, shown: false, total: 0, done: 0, what: '' });
    const el = $('#btnLibrarySync'); if (!el) return;
    clearTimeout(SYNC.timer);
    if (!ok || !shown) { el.hidden = true; return; }
    el.hidden = false; el.className = 'lib-sync ok';
    el.innerHTML = '<i class="okmark">✓</i><b class="t">Up to date</b>';
    el.title = offlineMode() ? 'Read from the library folder on this computer' : `Synced with ${libWord()}`;
    SYNC.timer = setTimeout(() => { if (!SYNC.on) el.hidden = true; }, 3500);
  }
  // The desktop app's loading screen (main.js): how far the start has got. Ends with { step: 'done', result }.
  let splashOpen = !!(desk() && desk().loading);
  function deskLoading(state) {
    if (!splashOpen) return;
    try { desk().loading(state); } catch (e) { splashOpen = false; }
    if (state.step === 'done') splashOpen = false;
  }
  function libraryCounts() {
    return { songs: S.songs.length, bibles: [...S.bibles.values()].filter(x => x.file).length, backgrounds: S.backgrounds.size };
  }
  function startResult() {
    if (offlineMode()) return { result: 'offlinemode' };
    const f = S.folder;
    // 1.0.2: a closed library on Cloudflare, or one not set up yet, said "Sign in to Google" on the loading screen
    if (S.cloud && f && f.status !== 'connected') return { result: f.notReady ? 'notready' : 'password' };
    if (f && f.status === 'connected') return f.gone ? { result: 'gone', detail: f.gone } : f.offline ? { result: 'offline' } : { result: 'ready' };
    return { result: CMDrive.silentFail === 'offline' || !navigator.onLine ? 'offline' : 'signin' };
  }

  /* ---------- 1.2.0: the weekly backup (Settings → Library → Weekly backup) ----------
     Google Drive: "WorshipLink Restore" next to the library folder, copied by Google Drive itself (CMDrive.backupNow) —
     by whichever device finds it more than a week old (checked after a sync, then every 6 hours). The desktop app also
     keeps one on this computer: Documents ▸ WorshipLink Restore, copied from the library folder here. Restore… needs the
     word "restore" typed; what it replaces goes to the Google Drive bin (Online) or is replaced in the folder (Offline). */
  const WEEK = 7 * 24 * 3600e3;
  const driveUsable = () => !offlineMode() && !!S.folder && S.folder.status === 'connected' && !S.folder.offline && !S.folder.noConn;
  const deskBackup = () => desk() && desk().backup ? desk().backup : null;
  // 1.5.0: job (a progress card's job, made when the copy starts) shows how far it is; without one (the weekly copy,
  // by itself) the copy only shows in the top bar's button for hidden jobs, if it takes a while.
  async function localBackupCheck(force, getJob) {
    const db = deskBackup();
    if (!db) return;
    S.backup = S.backup || {};
    let own = null;
    const job = () => getJob ? getJob() : own || (own = startJob({ title: 'Weekly backup on this computer', sub: 'To Documents ▸ WorshipLink Restore', hidden: true, label: 'Backup',
      cancel: () => { db.cancel && db.cancel().catch(() => {}); } }));
    const off = db.onProgress ? db.onProgress(p => { if (p && p.total) job().set(p); }) : null;
    try {
      S.backup.local = (CMLocal.connected && (offlineMode() || S.pcFilled)) ? await db.make(!!force) : await db.info();
      S.backup.localErr = S.backup.local && S.backup.local.skipped && force ? S.backup.local.skipped : '';
    } catch (e) {
      if (getJob && getJob(true) && getJob(true).cancelled) throw cancelledError();
      S.backup.localErr = own && own.cancelled ? '' : String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
    } finally {
      if (off) off();
      if (own) { if (own.cancelled) toast('The weekly backup on this computer was cancelled. The last complete one is kept; it is made again later.', '', 'backup', 8000); own.end(); }
    }
  }
  async function backupCheck(force) {
    S.backup = S.backup || {};
    if (S.backupRun || (!force && S.backupAt && Date.now() - S.backupAt < 6 * 3600e3)) return;
    S.backupAt = Date.now(); S.backupRun = true; renderFolderStatus();
    // 1.5.0: Back up now shows a progress card (Cancel keeps the last complete backup); the weekly backup, made by
    // itself, only shows in the top bar's button for hidden jobs while it copies, and says nothing when done.
    const db = deskBackup(), onDrive = driveUsable() && editable(), onPc = !!db && CMLocal.connected && (offlineMode() || S.pcFilled);
    let job = null;
    const getJob = peek => job || peek ? job : (job = startJob({
      title: force ? 'Backing up the library' : 'Weekly backup', label: 'Backup',
      sub: [onDrive ? (S.cloud ? 'In Cloudflare' : 'To WorshipLink Restore in Google Drive') : '', onPc ? `${onDrive ? 'and' : 'To'} Documents ▸ WorshipLink Restore on this computer` : ''].filter(Boolean).join(', '),
      steps: onDrive && onPc ? [S.cloud ? 'Back up in Cloudflare' : 'Copy to Google Drive', 'Copy to this computer'] : [], hidden: !force,
      cancel: () => { if (db && db.cancel) db.cancel().catch(() => {}); } }));
    if (force) getJob().set({ detail: 'Listing the library’s files…' });
    let madeDrive = null, busy = false;
    try {
      if (onDrive) {
        try {
          let info = await CMDrive.backupInfo();
          if (force || !info.made || Date.now() - info.made >= WEEK) {
            const j = getJob();
            const r = await CMDrive.backupNow(desk() ? 'desktop app' : 'website', { progress: p => j.set({ ...p, detail: '' }), check: () => j.check() });
            if (r.busy) busy = true; else { info = { ...info, ...r }; madeDrive = r; }
          }
          S.backup.drive = info; S.backup.driveErr = '';
        } catch (e) { if (isCancel(e)) throw e; S.backup.driveErr = jobWhy(e); }
      }
      if (job && job.steps.length) job.step(1);
      const before = S.backup.local && S.backup.local.made;
      await localBackupCheck(force, getJob);
      const madePc = S.backup.local && S.backup.local.made && S.backup.local.made !== before ? S.backup.local : null;
      const err = S.backup.driveErr || S.backup.localErr;
      const where = [madeDrive ? `${S.cloud ? 'in Cloudflare' : 'to WorshipLink Restore in Google Drive'} (${jobNum(madeDrive.files)} files)` : '', madePc ? `to Documents ▸ WorshipLink Restore on this computer (${jobNum(madePc.files)} files)` : ''].filter(Boolean);
      const again = { retry: () => backupCheck(true), retryLabel: 'Back up again' };
      if (!force) { if (job) job.end(); }
      else if (err && !where.length) job.fail(`${err}. The last complete backup is kept.`, { title: 'The backup stopped', ...again });
      else if (err) job.fail(`Copied ${where.join(' and ')}. Not copied ${S.backup.driveErr ? libTo() : 'to this computer'}: ${err}.`, { title: 'Backup made, with a problem', ...again });
      else if (busy && !madePc) job.done(`Another computer or phone is making the backup ${libIn()} right now.`, { title: 'A backup is being made already' });
      else job.done(where.length ? `Copied ${where.join(' and ')}.` : 'The library is copied.', { title: 'Backup made' });
    } catch (e) {
      if (job) job.end();
      if (isCancel(e) || (job && job.cancelled)) toast('Backup cancelled. The last complete backup is kept.', '', 'backup', 8000);
      else if (force) toast('Backup: ' + jobWhy(e), 'warn', 'backup', 8000);
    } finally { S.backupRun = false; renderFolderStatus(); }
  }
  async function backupInfoOnce() {
    if (S.backup) return;
    S.backup = {};
    try { if (driveUsable()) S.backup.drive = await CMDrive.backupInfo(); } catch (e) { S.backup.driveErr = e.message; }
    if (deskBackup()) try { S.backup.local = await deskBackup().info(); } catch (e) { /* ignore */ }
    renderFolderStatus();
  }
  function backupBox() {
    const b = S.backup || {}, on = driveUsable(), db = deskBackup();
    if (!on && !db) return '';
    const when = i => i === undefined ? 'checking…' : i && i.made ? 'last copy ' + esc(fmtDate(i.made)) : 'no copy yet';
    const line = (icon, where, i, act, err) => `<div class="backup-line">${icon} <b>${where}</b> <span class="muted">${when(i)}</span>${err ? ` <span class="warn">${esc(err)}</span>` : ''}
        <button type="button" class="btn sm ghost" data-folder="${act}"${i && i.made && (on || offlineMode()) ? '' : ' disabled'}>Restore…</button></div>`;
    return `<div class="lib-option mode-box" id="backupBox"><b>Weekly backup</b>
        <span class="hint">A last resort if something goes wrong. Once a week WorshipLink copies the whole library${on ? (S.cloud ? ' in <b>Cloudflare</b>' : ' to <b>WorshipLink Restore</b> in Google Drive') : ''}${db ? `${on ? ', and' : ''} to <b>Documents ▸ WorshipLink Restore</b> on this computer` : ''}. <b>Restore</b> puts the library back as it was then${offlineMode() ? ' (on this computer: Offline mode)' : ', on every device'}.</span>
        ${on ? line('☁', S.cloud ? 'In Cloudflare' : 'Google Drive', b.drive, 'restore', b.driveErr) : ''}
        ${db ? line('💻', 'This computer', b.local, 'restorelocal', b.localErr) : ''}
        <div class="btn-row"><button type="button" class="btn sm" data-folder="backupnow"${S.backupRun ? ' disabled' : ''}>${S.backupRun ? 'Backing up…' : 'Back up now'}</button>${db ? '<button type="button" class="btn sm ghost" data-folder="backupopen">Open the backup folder</button>' : ''}</div></div>`;
  }
  async function restoreFrom(which) {
    const b = (S.backup || {})[which];
    if (!b || !b.made) return;
    if (which === 'drive' ? !(driveUsable() && editable()) : !(offlineMode() || (driveUsable() && editable()))) { toast(S.cloud ? 'Restoring needs the church password and the internet (or Offline mode).' : 'Restoring needs the Google sign-in and the internet (or Offline mode).', 'warn'); return; }
    const where = which === 'drive' ? `the backup ${libIn()}` : 'the backup on this computer';
    const scope = offlineMode() ? 'The library on this computer (Offline mode)' : 'The library on every computer, phone and tablet';
    const binNote = offlineMode() ? '' : S.cloud ? ' Cloudflare can still take the library back to any moment in the last 7 days (Time Travel).' : ' Files replaced or removed go to the Google Drive bin, where they can be taken back for 30 days.';
    if (!await confirmTyped('Restore the library', `${scope} goes back to ${where}, made ${fmtDate(b.made)}: songs, Bibles, backgrounds, presentations, videos, schedules and the slide style. Anything added or changed since then is replaced.${binNote}`, 'restore', 'Restore')) return;
    // 1.5.0: a progress card: how many files and MB are back, and about how long is left (no Cancel: a restore can't
    // be stopped halfway). If it stops, the card stays, with Restore again.
    const job = startJob({ title: 'Restoring the library', sub: `From ${where}, made ${fmtDate(b.made)}`, label: 'Restore',
      note: 'Keep WorshipLink open until it’s done. A restore can’t be stopped halfway.' });
    job.set({ detail: which === 'drive' ? 'Working out what to put back…' : 'Reading the backup on this computer…' });
    try {
      const tell = p => job.set({ ...p, detail: '' });
      const r = which === 'drive' ? await CMDrive.restoreBackup(tell)
        : await CMDrive.restoreFromFiles(await deskBackup().list(), async (dir, name) => new Uint8Array(await deskBackup().read(dir, name)), tell);
      job.set({ detail: 'Loading the library again…' });
      await libraryReload(true);
      job.done(`From ${where}, made ${fmtDate(b.made)}: ${r.copied} ${r.copied === 1 ? 'file' : 'files'} put back, ${r.binned} removed.${r.binned && !offlineMode() && !S.cloud ? ' Files removed are in the Google Drive bin for 30 days.' : ''}`,
        { title: 'Restored the library' });
    } catch (e) {
      const p = job.p, why = jobWhy(e);
      job.fail(`${p.total ? `At file ${jobNum(Math.min((p.done || 0) + 1, p.total))} of ${jobNum(p.total)}: ` : ''}${why}. Nothing is lost: run Restore again${why === 'the internet went away' ? ' when the connection is back' : ''}.`,
        { title: 'The restore stopped', retry: () => restoreFrom(which), retryLabel: 'Restore again' });
    }
  }

  /* ================= 1.5.0: the library on Cloudflare =================
     The church website on Cloudflare (a Pages project, or 0.0.1: a Worker from GitHub with the website's wrangler.jsonc)
     keeps the library in its own D1 database (_worker.js). Only the desktop app chooses it (Set up syncing… →
     Cloudflare); the website finds it by itself, at its own address. Without the church password a device opens the
     library read-only (or not at all, when it is Closed in Settings). */
  const CLOUD_KEY = 'cm-cloud';
  const cloudHost = s => String(s || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const siteShown = s => /^https:\/\//i.test(String(s || '')) ? cloudHost(s) : String(s || '').trim().replace(/\/+$/, '');   // (http:// kept: tests, a local server)
  function cloudSaved() { try { const c = JSON.parse(lsGet(CLOUD_KEY) || 'null'); return c && c.site ? c : null; } catch (e) { return null; } }
  // Kept on this device: the address always; the device's key only when "Remember" was ticked (the website: always)
  function cloudKeep(c) { lsSet(CLOUD_KEY, c ? JSON.stringify({ site: c.site, token: c.remember === false ? '' : c.token || '', device: c.device || '', remember: c.remember !== false }) : ''); keepNow(); }
  // The desktop app: written to disk now (Chromium may otherwise wait a minute; a computer turned off would forget)
  function keepNow() { if (desk() && desk().flushStorage) desk().flushStorage().catch(() => {}); }
  // 1.0.1 (desktop app): everything kept in this computer's own storage — the colours, which screen shows what, the
  // slide shape, Connect's code, the Notes' height — is written to disk half a second after it changes. Chromium writes
  // it when it sees fit (that can be a minute away): a setting changed just before the computer was switched off, or the
  // app was ended by the system, was forgotten. (Found by the upgrade test from 1.0.0: the colours chosen seconds before.)
  if (desk() && desk().flushStorage) {
    let soon = 0;
    const later = () => { clearTimeout(soon); soon = setTimeout(keepNow, 500); };
    ['setItem', 'removeItem', 'clear'].forEach(m => {
      const was = Storage.prototype[m];
      Storage.prototype[m] = function () { const r = was.apply(this, arguments); try { if (this === window.localStorage) later(); } catch (e) { /* ignore */ } return r; };
    });
  }
  function cloudDevice() {
    const ua = navigator.userAgent;
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(ua) ? 'Android'
      : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Device';
    if (desk()) return { name: os === 'Mac' ? 'Mac' : os + ' computer', kind: 'desktop app' };
    const br = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'a browser';
    return { name: `${os}, ${br}`, kind: 'website' };
  }
  const mbText = b => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e7 ? Math.round(b / 1e6) + ' MB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
  // 1.5.0: the largest file the library on Cloudflare takes (videos; the database keeps files in pieces, and big
  // ones would soon fill its free 500 MB). Checked before a video is saved; the server refuses bigger ones too.
  // 1.0.0: 20 MB as Windows counts it (20 × 1024 × 1024 bytes; it was 20,000,000, so a file Windows showed as 19.5 MB was
  // refused as "20 MB"), and the size of a file over it is said to two places when it is close
  const CLOUD_MAX = 20 * 1048576, CLOUD_MAX_TEXT = Math.round(CLOUD_MAX / 1048576) + ' MB';   // (gdrive.js and _worker.js have the same)
  const overText = n => { const v = n / 1048576; return (v < CLOUD_MAX / 1048576 + 0.05 ? v.toFixed(2) : v >= 100 ? v.toFixed(0) : v.toFixed(1)) + ' MB'; };
  const cloudBig = size => !!S.cloud && !offlineMode() && size > CLOUD_MAX;
  const cloudBigMsg = (name, size) => `${name} is ${overText(size)}: on Cloudflare a video can be up to ${CLOUD_MAX_TEXT}. Make it smaller (shorter, or saved at 720p) and add it again.`;
  // Videos too big for Cloudflare are left out, with a message (list: files, or items whose file is at .entry/.upload)
  function cloudFit(list, sizeOf, nameOf) {
    const big = list.filter(x => cloudBig(sizeOf(x)));
    if (big.length) toast(big.length === 1 ? cloudBigMsg(nameOf(big[0]), sizeOf(big[0]))
      : `${big.length} videos are over ${CLOUD_MAX_TEXT}, the most a video can be on Cloudflare, and are left out: ${big.map(nameOf).join(', ')}. Make them smaller (shorter, or saved at 720p) and add them again.`, 'warn', 'cloudbig', 15000);
    return list.filter(x => !big.includes(x));
  }
  const withLimit = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('no answer')), ms))]);
  // 0.0.1: a Worker from GitHub gets its database from Cloudflare by itself (wrangler.jsonc), so a church on Google Drive
  // has one it doesn't use: a website with Google sign-in (js/config.js) keeps to Google Drive while that database is
  // untouched (no files, still the first password 1234)
  function googleSet() { return !!(window.CM_CONFIG && window.CM_CONFIG.googleClientId); }
  const cloudUnused = h => googleSet() && !!h.defaultPw && !h.files;
  // 0.0.1: a website without Google's sign-in (js/config.js) keeps its library on Cloudflare: it never asks for Google.
  // Until its database is linked, the website says so and what to do (S.cloudMissing; server: its library server answers)
  function cloudMissing() { return !!S.cloudMissing && !S.cloud && !desk() && !offlineMode(); }
  // At start: is the library on Cloudflare? (Before the saved copy is shown, so the right one is shown.)
  async function cloudDetect() {
    if (offlineMode()) return false;
    const c = cloudSaved();
    if (desk()) { if (!c) return false; S.cloud = { ...c }; }
    else {
      if (!/^https?:$/.test(location.protocol)) return false;
      const site = location.origin, mine = c && c.site === site ? c : null;
      let h = null;
      try { h = await withLimit(CMDrive.cloudHello(site, mine && mine.token), 6000); } catch (e) { h = null; }
      if (h && h.app === 'WorshipLink' && h.db && (mine || !cloudUnused(h))) { S.cloud = { site, token: mine ? mine.token : '', device: mine ? mine.device : '' }; S.cloudHello = h; }
      else if (!h && mine) S.cloud = { ...mine };   // no answer now: it was on Cloudflare before (its saved copy is used)
      else {
        if (mine) cloudKeep(null);
        if (!googleSet()) S.cloudMissing = { site, server: !!(h && h.app === 'WorshipLink' && h.version) };
        return false;
      }
      S.cloud.web = true;
    }
    CMDrive.setCloud(S.cloud);
    S.folder = { kind: 'cloud', status: 'connected', name: cloudHost(S.cloud.site), offline: !navigator.onLine, readonly: !S.cloud.token };
    return true;
  }
  // The library's state from Cloudflare's answer (h; null: no connection)
  function cloudState(h) {
    const c = S.cloud, f = S.folder && S.folder.kind === 'cloud' ? S.folder : { kind: 'cloud', status: 'connected' };
    f.name = cloudHost(c.site); f.gone = ''; f.noConn = false;
    if (!h) f.offline = true;
    else {
      S.cloudHello = h;
      f.offline = false; f.notReady = !h.ready; f.mode = h.mode; f.used = h.used || 0; f.files = h.files || 0; f.defaultPw = !!h.defaultPw;
      if (c.token && !h.signedIn) cloudLost(true);
      f.status = !h.ready || (!c.token && h.mode === 'closed') ? 'signedout' : 'connected';
    }
    f.readonly = !c.token;
    S.folder = f;
  }
  async function cloudConnect(quiet, ask) {
    let h = null;
    try { h = await CMDrive.cloudHello(S.cloud.site, S.cloud.token); }
    catch (e) { if (e.name !== 'OfflineError' && !quiet) toast(`Cloudflare: ${e.message}`, 'warn', 'cloud', 8000); }
    cloudState(h); renderFolderStatus();
    if (S.folder.notReady) {
      if (!quiet || ask) toast(desk() ? 'The library on Cloudflare has no password yet: Settings → Library → Set up syncing…' : 'This website’s library isn’t set up yet: on the church computer, WorshipLink desktop app → Settings → Library → Set up syncing… → Cloudflare.', 'warn', 'cloud', 12000);
      return;
    }
    if (S.folder.status === 'signedout') { if (ask || !quiet) openCloudPassword(); return; }
    if (S.folder.defaultPw && S.cloud.token && !S.told1234) { S.told1234 = true; toast('The church password is still 1234: anyone who finds the website address can change the library. Change it in Settings → Library → Change password…', 'warn', 'cloud1234', 15000); }
    if (!S.folder.offline) await folderLoad(quiet);
  }
  // This device's key was turned down (removed in Settings, or a new password): read-only until the password is entered
  function cloudLost(fromHello) {
    if (!S.cloud || !S.cloud.token) return;
    S.cloud.token = ''; cloudKeep({ ...S.cloud, remember: true }); CMDrive.setCloud(S.cloud);
    if (S.folder) { S.folder.readonly = true; if (S.folder.mode === 'closed') S.folder.status = 'signedout'; }
    S.cloudDevices = null;
    if (!fromHello) { renderFolderStatus(); }
    toast('This device needs the church password again (it was removed in Settings, or the password changed). Read-only until then: click Enter password at the top.', 'warn', 'cloudout', 12000);
  }
  function cloudKeyIn(r, remember) {
    S.cloud.token = r.token; S.cloud.device = r.device; S.cloud.remember = S.cloud.web ? true : remember !== false;
    cloudKeep(S.cloud); CMDrive.setCloud(S.cloud); S.cloudDevices = null;
    if (S.folder) { S.folder.readonly = false; S.folder.status = 'connected'; }
  }
  async function cloudSignOut() {
    if (!S.cloud) return;
    await CMDrive.cloudLogout();
    S.cloud.token = ''; cloudKeep({ ...S.cloud, remember: true }); CMDrive.setCloud(S.cloud); S.cloudDevices = null;
    if (S.folder) { S.folder.readonly = true; if (S.folder.mode === 'closed') S.folder.status = 'signedout'; }
    renderFolderStatus();
    toast('Signed out of this device: the library is read-only here until the password is entered again.', '', 'cloud', 7000);
  }
  // Leave Cloudflare on this computer (desktop: Set up syncing… → Google Drive). The saved copy is cleared.
  async function cloudLeave() {
    await CMDrive.cloudLogout();
    S.cloud = null; cloudKeep(null); CMDrive.setCloud(null); S.cloudDevices = null; S.cloudHello = null;
    await clearCaches(); applyLibraryData([], []); renderSongs(); renderBibleSelect(); setPreview(null);
    S.folder = { kind: 'drive', status: 'signedout', name: '', offline: !navigator.onLine };
    S.folderSig = ''; S.settingsMtime = 0; S.backup = null; S.pcFilled = false;
    renderFolderStatus();
  }

  /* The top bar's button and Settings → Library */
  function renderCloudFolder() {
    const btn = $('#btnLibrary'), f = S.folder || { status: 'connected' }, c = S.cloud;
    const ro = !!f.readonly && !f.offline, closed = f.status === 'signedout' && !f.notReady;
    btn.classList.toggle('attention', !!f.notReady || closed);
    btn.classList.toggle('linked', !f.offline && !f.readonly && !f.notReady);
    btn.classList.toggle('offline', !!f.offline || (ro && !closed && !f.notReady));
    btn.classList.remove('offmode');
    const at = S.lastSync ? new Date(S.lastSync).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    $('#btnLibraryText').textContent = f.notReady ? 'Library not set up yet' : f.offline ? 'No connection · read-only' : closed ? 'Enter the church password' : ro ? 'Read-only · Enter password' : 'Cloudflare';
    btn.title = f.notReady ? 'The library on Cloudflare has no password yet: set it up on the desktop app (Settings → Library → Set up syncing…).'
      : f.offline ? 'No connection to Cloudflare: the saved copy is used, read-only, until the internet is back.'
      : closed ? 'The library is closed without the church password. Click to enter it.'
      : ro ? 'Read-only: search, preview and present everything. Click to enter the church password and make changes.'
      : `Cloudflare (${cloudHost(c.site)})${at ? ' — last synced ' + at : ''} — click to sync now`;
    renderReadOnly(); renderSchedHead(); renderSchedule();
    const box = $('#folderBox');
    if (!box) return;
    const nB = [...S.bibles.values()].filter(x => x.file).length;
    const counts = `${S.songs.length} ${S.songs.length === 1 ? 'song' : 'songs'} · ${nB} ${nB === 1 ? 'Bible' : 'Bibles'} · ${S.backgrounds.size} ${S.backgrounds.size === 1 ? 'background' : 'backgrounds'}`;
    const state = f.notReady ? '<span class="warn">● Not set up yet</span>' : f.offline ? '<span class="warn">● Offline — read-only</span>'
      : closed ? '<span class="warn">● Closed without the password</span>' : ro ? '<span class="warn">● Read-only</span>' : '<span class="ok">● Connected — changes allowed</span>';
    const used = f.used ? `<p class="hint cloud-used"><span class="cloud-meter"><i style="width:${Math.min(100, Math.max(1, f.used / 5e6)).toFixed(1)}%"></i></span>${mbText(f.used)} of the free 500 MB used</p>` : '';
    const signed = !!c.token;
    const pwRow = signed ? (desk() ? '' : '<button type="button" class="btn sm ghost" data-folder="cloudout">Sign out of this device</button>')
      : '<button type="button" class="btn sm primary" data-folder="cloudpw">Enter password</button>';
    let html = `<div class="folder-line"><b>☁ Cloudflare · ${esc(cloudHost(c.site))}</b>${state}</div>
      <p class="hint" style="margin-top:4px">${counts} on this device${S.lastSync ? ', last synced ' + esc(fmtDate(S.lastSync)) : ''}.
        ${f.notReady ? 'The library has no password yet: the first computer sets it up (desktop app, Settings → Library → Set up syncing…).'
          : f.offline ? 'Presenting works from the saved copy; it syncs again when the internet is back.'
          : closed ? 'Enter the church password to open the library.'
          : ro ? 'Read-only: search, preview and present everything, but change nothing. Enter the church password to make changes.'
          : 'Changes go straight to Cloudflare; other devices pick them up within about a minute.'}</p>
      ${used}
      ${signed && f.defaultPw && !f.offline ? `<div class="lib-option mode-box cloud-1234" id="cloud1234"><b>The church password is still 1234</b>
        <span class="hint">Anyone who finds the website address can change the library. Choose the church’s own password (at least 10 characters) and write it in the church’s password list.</span>
        <div class="btn-row"><button type="button" class="btn sm primary" data-folder="cloudnewpw">Change password…</button></div></div>` : ''}
      <div class="btn-row">${f.notReady || closed ? '' : '<button type="button" class="btn sm" data-folder="refresh">Sync now</button>'}${signed && !f.offline ? '<button type="button" class="btn sm" data-folder="libimport" title="Songs, Bibles and Backgrounds folders into the library in one go">Import a library folder…</button>' : ''}${pwRow}</div>`;
    // 0.0.1: the devices, Change password… and Read-only/Closed on the website too (a church without the desktop app)
    if (signed && !f.offline) {
      const d = S.cloudDevices;
      const ago = t => { if (!t) return ''; const m = (Date.now() - t) / 60000; return m < 60 ? 'now' : m < 1440 ? 'today' : m < 2880 ? 'yesterday' : fmtDate(t); };
      const rows = !d ? '<p class="hint">Loading…</p>' : d.devices.map(x => `<div class="cloud-dev"><span><span><b>${esc(x.name || 'A device')}</b>${x.id === d.me ? ' <span class="muted">(this one)</span>' : ''}</span><span class="hint">${esc([x.kind, ago(x.seen)].filter(Boolean).join(' · '))}</span></span>
          ${x.id === d.me ? '' : `<button type="button" class="btn sm ghost" data-folder="clouddev" data-id="${esc(x.id)}" data-name="${esc(x.name || 'this device')}">Remove</button>`}</div>`).join('');
      html += `<div class="lib-option mode-box" id="cloudDevices"><b>Computers and devices</b>
          <span class="hint">These entered the church password. Remove a lost or old one: it can’t change the library again without the password.</span>${rows}
          <div class="btn-row"><button type="button" class="btn sm" data-folder="cloudnewpw">Change password…</button></div>
          <span class="hint">When someone leaves the team: every other device then asks for the new password, once.</span></div>
        <div class="lib-option mode-box" id="cloudMode"><b>Without the password</b>
          <label class="cloud-radio"><input type="radio" name="cloudMode" value="readonly"${f.mode !== 'closed' ? ' checked' : ''}><span><b>Read-only</b><span class="hint">Anyone with the website address can search, preview and present, but change nothing.</span></span></label>
          <label class="cloud-radio"><input type="radio" name="cloudMode" value="closed"${f.mode === 'closed' ? ' checked' : ''}><span><b>Closed</b><span class="hint">The password is needed to open the library at all. Choose this if the song words, schedules or notes shouldn’t be seen by anyone who finds the website address.</span></span></label></div>`;
      if (!d) cloudDevicesLoad();
    }
    if (!desk()) html += `<p class="hint">Where the library is kept is chosen on the WorshipLink desktop app (Settings → Library). Phones used as remotes and TVs join with Connect, without the password.</p>`;
    else {
      html += `<div class="lib-option mode-box"><b>Where the library is kept</b>
          <span class="hint">Set up syncing… chooses between Cloudflare and Google Drive. Cloudflare can also take the library back to any moment in the last 7 days, from your Cloudflare account (D1 → worshiplink → Time Travel).</span>
          <div class="btn-row"><button type="button" class="btn sm" data-folder="wizard">Set up syncing…</button>${signed ? '<button type="button" class="btn sm ghost" data-folder="cloudout">Sign out of this computer</button>' : ''}</div></div>
        <div class="lib-option mode-box x-expert"><b>Mode: Online</b>
          <span class="hint">Offline mode lets this computer change its own copy of the library without Cloudflare (in the library folder on this computer). Changes made in Offline mode stay on this computer, and are wiped when it switches back to Online.</span>
          <div class="btn-row"><button type="button" class="btn sm" data-folder="offline">Switch to Offline…</button></div></div>`;
    }
    if (signed && !f.notReady) { html += backupBox(); backupInfoOnce(); }   // (the backups need the password)
    box.innerHTML = html;
  }
  async function cloudDevicesLoad() {
    if (S.cloudDevLoading) return;
    S.cloudDevLoading = true;
    try { S.cloudDevices = await CMDrive.cloudDevices(); }
    catch (e) { S.cloudDevices = { devices: [], me: '' }; if (e.name === 'AuthError') cloudLost(); }
    finally { S.cloudDevLoading = false; }
    if (S.cloud && !offlineMode()) renderFolderStatus();
  }
  // Settings → Library's buttons for Cloudflare (true: done here)
  function cloudAction(a, b) {
    if (a === 'cloudpw') { openCloudPassword(); return true; }
    if (a === 'cloudout') { cloudSignOut(); return true; }
    if (a === 'cloudnewpw') { openCloud('newpw'); return true; }
    if (a === 'cloudmove') { openCloud('site', { move: true }); return true; }
    if (a === 'clouddev') {
      if (!confirm(`Remove ${b.dataset.name}? It can’t change the library again until the church password is entered on it.`)) return true;
      CMDrive.cloudRemoveDevice(b.dataset.id).then(() => { toast(`Removed: ${b.dataset.name}`, '', 'cloud', 5000); S.cloudDevices = null; renderFolderStatus(); },
        e => toast('Could not remove it: ' + jobWhy(e), 'warn', 'cloud', 8000));
      return true;
    }
    if (a === 'wizard' && desk()) { openCloud('choose'); return true; }
    if (a === 'refresh' && S.cloud && !offlineMode()) { cloudConnect(false); return true; }
    return false;
  }
  function cloudModeChange(mode) {
    CMDrive.cloudMode(mode).then(() => { if (S.folder) S.folder.mode = mode; renderFolderStatus();
      toast(mode === 'closed' ? 'Closed: the library needs the church password to open at all.' : 'Read-only without the password: anyone with the website address can search, preview and present.', '', 'cloud', 7000); },
    e => { toast('Not changed: ' + jobWhy(e), 'warn', 'cloud', 8000); renderFolderStatus(); });
  }

  /* The dialog: Set up syncing's choice (desktop app), setting up or joining the library on Cloudflare, the password */
  const CL = { view: 'choose', pick: 'cloud', site: '', hello: null, msg: null, busy: false, move: false, how: '' };
  // 0.0.1: how the church website goes online — 'git' (a Worker from GitHub: Cloudflare makes and links the database by
  // itself, from the website's wrangler.jsonc) or 'upload' (the zip to a Pages project, then the D1 steps by hand)
  const cloudHow = () => CL.how || (lsGet('cm-cloud-how') === 'upload' ? 'upload' : 'git');
  function openCloud(view, opts) {
    Object.assign(CL, { view, msg: null, busy: false, move: !!(opts && opts.move), hello: view === 'password' ? CL.hello : null });
    if (view === 'site' && !CL.site) CL.site = siteShown(S.cloud ? S.cloud.site : lsGet('cm-cloud-site') || (S.deskCfg && S.deskCfg.siteUrl) || '');
    if (view === 'choose') CL.pick = S.cloud || !googleReady() ? 'cloud' : 'google';
    const sd = $('#settingsDialog'); if (view !== 'password' && view !== 'newpw' && sd.open) sd.close();
    renderCloud();
    const d = $('#cloudDialog'); if (!d.open) d.showModal();
    if (view === 'site' && CL.site && !CL.hello) cloudCheck();
    setTimeout(() => { const i = $('#cloudDialog input:not([type=radio]):not([type=checkbox])'); if (i && view !== 'choose') i.focus(); }, 30);
  }
  function openCloudPassword() {
    if (!S.cloud) return;
    if ($('#cloudDialog').open && CL.view === 'password') return;
    CL.site = cloudHost(S.cloud.site); CL.hello = S.cloudHello; openCloud('password');
  }
  function pwStrength(p) {
    let n = 0; if (p.length >= 10) n++; if (p.length >= 14) n++; if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n++; if (/\d/.test(p)) n++; if (/[^\w\s]|\s/.test(p)) n++;
    return p.length < 10 ? { n: 0, t: 'Too short' } : n <= 2 ? { n: 1, t: 'Fair' } : n <= 3 ? { n: 2, t: 'Good' } : { n: 3, t: 'Strong' };
  }
  function renderCloud() {
    const v = CL.view, h = CL.hello, body = $('#cloudBody'), foot = $('#cloudFoot');
    const msg = CL.msg ? `<p class="cloud-msg ${CL.msg.ok ? 'ok' : 'warn'}" role="status">${CL.msg.html}</p>` : '';
    const btn = (a, t, cls, dis) => `<button type="button" class="btn ${cls || ''}" data-cl="${a}"${dis || CL.busy ? ' disabled' : ''}>${CL.busy === a ? 'One moment…' : t}</button>`;
    const nLocal = S.songs.length;
    let title = 'Set up syncing', html = '', f = '';
    if (v === 'choose') {
      html = `<p class="cloud-lead">Share one library between the church’s computers and its website. Choose where the library is kept: <span class="tag">Desktop app only</span></p>
        <label class="cloud-pick${CL.pick === 'cloud' ? ' on' : ''}"><input type="radio" name="clPick" value="cloud"${CL.pick === 'cloud' ? ' checked' : ''}><span><span class="cloud-pick-t"><b>Cloudflare</b> <span class="tag ok">Recommended</span></span>
          <span class="hint">Your church website on Cloudflare keeps the library. No Google account: computers join with the <b>website name</b>, and the <b>church password</b> lets them make changes. Without it, the library is read-only.</span>
          <span class="hint cloud-fine">Free for a library up to 500 MB · Nobody signs in to Google</span></span></label>
        <label class="cloud-pick${CL.pick === 'google' ? ' on' : ''}"><input type="radio" name="clPick" value="google"${CL.pick === 'google' ? ' checked' : ''}><span><b>Google Drive</b>
          <span class="hint">The church’s Google Drive keeps the library. The one-time Google setup comes first, then each computer signs in to the church’s Google account.</span>
          <span class="hint cloud-fine">For a church already set up with Google Drive</span></span></label>
        ${S.folder && S.folder.kind !== 'cloud' && !offlineMode() && S.folder.status === 'connected' ? '<p class="hint">Already on Google Drive? Cloudflare → Next copies the whole library across once (Move to Cloudflare). Then every computer joins with the website name and password.</p>' : ''}`;
      f = `${offlineMode() ? '' : btn('offline', 'Keep this computer on its own (Offline mode)', 'ghost sm cloud-off')}<div class="spacer"></div>${btn('close', 'Cancel', 'ghost')}${btn('next', 'Next', 'primary')}`;
    } else if (v === 'site') {
      title = CL.move ? 'Move to Cloudflare' : 'Set up syncing with Cloudflare';
      // (0.0.1: a new library opens with 1234: the first computer may choose the church's own password here, or later)
      const site = esc(CL.site || ''), first = h && h.db && (!h.ready || h.defaultPw), ready = h && h.db && h.ready && !first;
      const tick = (on, n, t, sub, cls) => `<li class="${on ? 'done' : cls || ''}"><span class="cloud-n">${on ? '✓' : n}</span><span><b>${t}</b><span class="hint">${sub}</span></span></li>`;
      const git = cloudHow() === 'git';
      const copyBtn = t => `<button type="button" class="btn sm ghost" data-cl="copy" data-v="${t}">Copy</button>`;
      html = `<label>Website name<span class="cloud-site"><input id="clSite" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="worshiplink.hillside.workers.dev" value="${site}">${btn('check', 'Check', 'sm')}</span></label>`;
      if (!ready) {
        html += `${h && h.db ? '' : `<div class="ref-mode cloud-how" role="group" aria-label="How the website goes online">${[['git', 'From GitHub (easiest)'], ['upload', 'Upload the files']].map(([k, t]) => `<button type="button" data-cl="how" data-v="${k}" class="${git === (k === 'git') ? 'on' : ''}" aria-pressed="${git === (k === 'git')}">${t}</button>`).join('')}</div>`}
          <ol class="cloud-steps${h && h.db ? ' all-done' : ''}">
          ${tick(h && h.app, 1, 'Put the website online', h && h.app ? `${site} · the WorshipLink website is there` : git
            ? `Your own copy of the WorshipLink repository on GitHub (<b>Fork</b> github.com/cncilnim-rgb/WorshipLink, or the website’s files with its <b>wrangler.jsonc</b> and <b>.assetsignore</b>), then Cloudflare → Workers &amp; Pages → Create application → <b>From Git repository</b> → the repository → <b>Save and Deploy</b>.`
            : `<button type="button" class="btn sm ghost" data-cl="zip">Save the website zip</button> then Cloudflare → Workers &amp; Pages → Create application → the link to <b>Pages</b> (Get started) → <b>Drag and drop your files</b> → the zip. Not <i>Upload your static files</i>: that can’t hold the library.`)}
          ${git ? tick(h && h.db, 2, 'Make the library’s database', 'Cloudflare does this by itself (the website’s wrangler.jsonc)', 'auto') : tick(h && h.db, 2, 'Make the library’s database', `Cloudflare → Storage & databases → D1 → Create, named <b>worshiplink</b> ${copyBtn('worshiplink')}`)}
          ${git ? tick(h && h.db, 3, 'Link it to the website', 'Cloudflare does this by itself', 'auto') : tick(h && h.db, 3, 'Link it to the website', `Your website → Settings → Bindings → D1 database: <b>LIBRARY</b> ${copyBtn('LIBRARY')} → worshiplink, then upload the website again`)}
          ${tick(false, 4, 'Choose the church password', 'It is needed to make changes. Without it, computers and the website open the library read-only.')}</ol>
          ${h && h.db ? '' : `<div class="btn-row">${btn('dash', 'Open Cloudflare', 'sm')}</div>`}`;
      }
      if (first) {
        const p = ($('#clPw') && $('#clPw').value) || '', s = pwStrength(p);
        const empty = !h.files;
        html += `<p class="cloud-msg ok">Found: the library is ready${empty ? '' : ` (${h.files} files, ${mbText(h.used)})`}. Its password is still the first one, <b>1234</b>.</p>
          <p class="hint">Choose the church’s own password now (recommended), or leave these empty to use 1234 for now and change it later (Settings → Library → Change password…).</p>
          <label>The church’s own password<input id="clPw" type="password" autocomplete="new-password"></label>
          <label>The same again<input id="clPw2" type="password" autocomplete="new-password"></label>
          <p class="hint cloud-strength s${s.n}"><span class="cloud-meter"><i></i></span><b>${p ? s.t : ''}</b> · at least 10 characters</p>
          ${empty && nLocal ? `<label class="type-box"><input type="checkbox" id="clCopy" checked><span><b>Copy this computer’s library into Cloudflare</b><span class="hint">${esc(cloudLibCounts())}</span></span></label>`
            : nLocal ? '<p class="hint warn">This computer’s library is replaced by the church’s library in Cloudflare.</p>' : ''}
          <p class="hint">Write the password in the church’s password list.</p>`;
      }
      if (ready) {
        const empty = !h.files;
        html += `<p class="cloud-msg ok">Found: the church’s library${h.name ? ' (' + esc(h.name) + ')' : ''}, ${empty ? 'still empty' : `${h.files} files, ${mbText(h.used)}`}.</p>
          <label>Church password<input id="clPw" type="password" autocomplete="current-password"><span class="hint">${h.mode === 'closed' ? 'Needed: the library is closed without it.' : 'Leave it empty to open the library read-only.'}</span></label>
          <label class="type-box"><input type="checkbox" id="clRemember" checked><span><b>Remember on this computer</b><span class="hint">Stays connected, even after a restart, until it is removed in Settings or the password changes.</span></span></label>
          ${empty && nLocal ? `<label class="type-box"><input type="checkbox" id="clCopy" checked><span><b>Copy this computer’s library into Cloudflare</b><span class="hint">${esc(cloudLibCounts())}</span></span></label>`
            : nLocal ? `<p class="hint warn">This computer’s library is replaced by the church’s library in Cloudflare${offlineMode() && CMLocal.offlineCount && CMLocal.offlineCount() ? '. What was made here in Offline mode is saved to Downloads first, as a zip' : ''}.</p>` : ''}`;
      }
      f = `${btn('back', 'Back', 'ghost')}<div class="spacer"></div>${btn('close', 'Cancel', 'ghost')}${first ? btn('setup', 'Finish', 'primary') : ready ? btn('join', 'Connect', 'primary') : btn('check', 'Check again', 'primary')}`;
    } else if (v === 'password') {
      title = 'Enter the church password';
      html = `<p class="hint">The church’s library at <b>${esc(CL.site)}</b>. ${S.folder && S.folder.mode === 'closed' ? 'It is closed without the password.' : 'Without it you can still search, preview and present everything.'}</p>
        <label>Church password<input id="clPw" type="password" autocomplete="current-password"></label>
        <label class="type-box"><input type="checkbox" id="clRemember" checked><span><b>Remember on this device</b><span class="hint">Until it is removed in Settings or the password changes.</span></span></label>`;
      f = `<div class="spacer"></div>${btn('close', 'Cancel', 'ghost')}${btn('unlock', 'Unlock', 'primary')}`;
    } else if (v === 'newpw') {
      title = 'Change the church password';
      const p = ($('#clPw') && $('#clPw').value) || '', s = pwStrength(p);
      html = `<p class="hint">Every other computer and device then asks for the new password, once. This one stays connected.</p>
        <label>New password<input id="clPw" type="password" autocomplete="new-password"></label>
        <label>The same again<input id="clPw2" type="password" autocomplete="new-password"></label>
        <p class="hint cloud-strength s${s.n}"><span class="cloud-meter"><i></i></span><b>${p ? s.t : ''}</b> · at least 10 characters</p>`;
      f = `<div class="spacer"></div>${btn('close', 'Cancel', 'ghost')}${btn('newpw', 'Change password', 'primary')}`;
    }
    $('#cloudTitle').textContent = title;
    const focus = document.activeElement && document.activeElement.id, at = focus && document.activeElement.selectionStart;
    const keep = {}; ['clPw', 'clPw2', 'clRemember', 'clCopy'].forEach(id => { const el = $('#' + id); if (el) keep[id] = el.type === 'checkbox' ? el.checked : el.value; });
    body.innerHTML = html + msg; foot.innerHTML = f;
    Object.keys(keep).forEach(id => { const el = $('#' + id); if (el) { if (el.type === 'checkbox') el.checked = keep[id]; else el.value = keep[id]; } });
    if (focus && $('#' + focus)) { const el = $('#' + focus); el.focus(); try { el.setSelectionRange(at, at); } catch (e) { /* not text */ } }
  }
  function cloudLibCounts() {
    const nB = [...S.bibles.values()].filter(x => x.file).length;
    return `${S.songs.length} songs, ${nB} ${nB === 1 ? 'Bible' : 'Bibles'} and ${S.backgrounds.size} ${S.backgrounds.size === 1 ? 'picture' : 'pictures'}, with the schedules, presentations, videos and slide style`;
  }
  async function cloudCheck() {
    const i = $('#clSite'); if (i) CL.site = siteShown(i.value);
    if (!CL.site) { CL.msg = { html: 'Type the website’s name, for example hillside-worship.pages.dev' }; renderCloud(); return; }
    CL.busy = 'check'; CL.msg = null; renderCloud();
    try { CL.hello = await CMDrive.cloudHello(CL.site); lsSet('cm-cloud-site', CMDrive.siteUrl(CL.site)); }
    catch (e) {
      CL.hello = null;
      const none = e.status === 404 || /No WorshipLink/.test(e.message) || (e.name === 'OfflineError' && navigator.onLine);
      // A WorshipLink website without the library server (a Worker made from static files, another host, or one from before
      // 1.5.0) doesn't answer here; the desktop app asks it for its version itself (from the main process: no CORS)
      let plain = '';
      if (none && desk() && desk().checkSite) { try { plain = ((await desk().checkSite(CMDrive.siteUrl(CL.site))) || {}).version || ''; } catch (x) { /* nothing there */ } }
      CL.msg = { html: plain ? `WorshipLink ${esc(plain)} answers at ${esc(CL.site)}, but without the library server, so a database can’t be linked to it: ${plain !== window.CM_VERSION ? 'it is a WorshipLink website from before the library on Cloudflare (or another version)' : 'it was made with <i>Upload your static files</i>, a <b>Worker</b> from the website’s files alone (or it is on another host)'}. ${workerFix()}`
        : none ? `No WorshipLink website answers at ${esc(CL.site)} yet. Check the name, and that Cloudflare has finished (its Deployments). It must be the WorshipLink ${esc(window.CM_VERSION)} website: a <b>Worker</b> from GitHub, or a <b>Pages</b> project.` : esc(jobWhy(e)) };
    }
    // (no version: the plain file api/hello answered — the website has no library server: a Worker made from static files, or another host)
    if (CL.hello && CL.hello.app === 'WorshipLink' && !CL.hello.db) CL.msg = { html: CL.hello.version ? (cloudHow() === 'git' ? 'The website is there, but its library database isn’t linked yet. From GitHub, Cloudflare links it by itself once the repository has WorshipLink’s <b>wrangler.jsonc</b>: let its build finish (the Worker’s Deployments), then Check again. Uploaded to Pages instead? Choose <b>Upload the files</b> above for steps 2 and 3.' : 'The website is there, but its library database isn’t linked yet: steps 2 and 3, then Check again.')
      : `This website has no library server, so a database can’t be linked to it: it was made with <i>Upload your static files</i>, a <b>Worker</b> from the website’s files alone (or it is on another host), or it is an older WorshipLink. ${workerFix()}` };
    CL.busy = false; renderCloud();
  }
  // 0.0.1: what to do about a website without the library server
  const workerFix = () => `From GitHub (Create application → From Git repository): put the WorshipLink ${esc(window.CM_VERSION)} website in the repository, with its <b>wrangler.jsonc</b> and <b>.assetsignore</b>, and Cloudflare runs the library server and links the database by itself. Or upload it to a <b>Pages</b> project (Workers &amp; Pages → Create application → the link to Pages, Get started), then steps 2 and 3.`;
  function cloudErr(e) {
    const j = e || {};
    if (e.status === 429) return `Too many wrong tries: wait ${j.wait || 10} minute${j.wait === 1 ? '' : 's'}, then try again.`;
    if (e.status === 403 && j.left !== undefined) return j.left ? `That password isn’t right. ${j.left} more ${j.left === 1 ? 'try' : 'tries'}, then wait 10 minutes. Ask whoever set up WorshipLink for it.` : 'That password isn’t right. Wait 10 minutes, then try again.';
    return esc(jobWhy(e));
  }
  async function cloudDialogAction(a, el) {
    if (CL.busy) return;
    const d = $('#cloudDialog');
    if (a === 'close') { d.close(); return; }
    if (a === 'copy') { navigator.clipboard.writeText(el.dataset.v).then(() => toast('Copied: ' + el.dataset.v, '', 'clcopy', 3000), () => {}); return; }
    if (a === 'dash') { window.open('https://dash.cloudflare.com/', '_blank', 'noopener'); return; }
    if (a === 'how') { CL.how = el.dataset.v === 'upload' ? 'upload' : 'git'; lsSet('cm-cloud-how', CL.how); CL.msg = null; renderCloud(); return; }
    if (a === 'zip') { try { const p = await desk().siteZip(null); if (p) toast(`Saved: ${p}`, '', 'clzip', 12000); } catch (e) { toast('Not saved: ' + jobWhy(e), 'warn'); } return; }
    if (a === 'back') { openCloud('choose'); return; }
    if (a === 'offline') { d.close(); goOffline(); return; }
    if (a === 'check') { cloudCheck(); return; }
    if (a === 'next') {
      if (CL.pick === 'cloud') { openCloud('site', { move: S.folder && S.folder.kind !== 'cloud' && !offlineMode() && S.folder.status === 'connected' }); return; }
      d.close();
      if (S.cloud) {
        if (!(await confirmTyped('Use Google Drive', `This computer stops using the library on Cloudflare (${esc(cloudHost(S.cloud.site))}) and is set up with the church’s Google Drive instead. The library on Cloudflare stays as it is.`, 'Google', 'Use Google Drive', { html: true }))) return;
        await cloudLeave();
        if (googleReady()) libSignIn(); else openSyncWizard();
      } else openSyncWizard();
      return;
    }
    const pw = $('#clPw') ? $('#clPw').value : '', pw2 = $('#clPw2') ? $('#clPw2').value : '';
    const remember = $('#clRemember') ? $('#clRemember').checked : true, copy = !!($('#clCopy') && $('#clCopy').checked);
    const keep1234 = a === 'setup' && !pw && !pw2 && CL.hello && CL.hello.defaultPw;   // 0.0.1: the first password for now
    if ((a === 'setup' || a === 'newpw') && !keep1234 && (pw.length < 10 || pw !== pw2)) { CL.msg = { html: pw.length < 10 ? 'The password needs at least 10 characters.' : 'The two passwords aren’t the same.' }; renderCloud(); return; }
    if (a === 'unlock' && !pw) { CL.msg = { html: 'Type the church password.' }; renderCloud(); return; }
    if (a === 'join' && !pw && CL.hello.mode === 'closed') { CL.msg = { html: 'The library is closed without the password: type it.' }; renderCloud(); return; }
    CL.busy = a; CL.msg = null; renderCloud();
    try {
      if (a === 'unlock') {
        cloudKeyIn(await CMDrive.cloudJoin(S.cloud.site, pw, cloudDevice(), false), remember);
        d.close(); renderFolderStatus();
        if (S.folder && S.folder.defaultPw) { S.told1234 = true; toast('Unlocked. The church password is still 1234: anyone who finds the website address can change the library. Change it in Settings → Library → Change password…', 'warn', 'cloud1234', 15000); }
        else toast('Unlocked: changes can be made on this device.', '', 'cloud', 5000);
        folderLoad(true);
      } else if (a === 'newpw') {
        await CMDrive.cloudPassword(pw);
        if (S.folder) S.folder.defaultPw = false; if (S.cloudHello) S.cloudHello.defaultPw = false;
        d.close(); S.cloudDevices = null; renderFolderStatus();
        toast('Password changed. Every other device asks for the new one, once.', '', 'cloud', 8000);
      } else if (a === 'setup' || a === 'join') {
        const r = a === 'join' && !pw ? { site: CMDrive.siteUrl(CL.site), token: '', device: '' }
          : keep1234 ? await CMDrive.cloudJoin(CL.site, '1234', cloudDevice(), false) : await CMDrive.cloudJoin(CL.site, pw, cloudDevice(), a === 'setup');
        d.close();
        await cloudSwitch({ ...r, remember }, { copy, first: a === 'setup' });
      }
    } catch (e) {
      CL.msg = { html: e.name === 'AuthError' ? 'That password isn’t right.' : cloudErr(e) };
    }
    CL.busy = false; if (d.open) renderCloud();
  }
  function bindCloud() {
    const d = $('#cloudDialog');
    d.addEventListener('click', e => { const b = e.target.closest('[data-cl]'); if (b && !b.disabled) cloudDialogAction(b.dataset.cl, b); });
    d.addEventListener('change', e => {
      if (e.target.name === 'clPick') { CL.pick = e.target.value; renderCloud(); }
    });
    d.addEventListener('input', e => { if (e.target.id === 'clPw' && (CL.view === 'newpw' || (CL.hello && CL.hello.db && !CL.hello.ready))) { const s = pwStrength(e.target.value), m = $('.cloud-strength', d); if (m) { m.className = `hint cloud-strength s${s.n}`; m.querySelector('b').textContent = e.target.value ? s.t : ''; } } });
    d.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'checkbox' || e.target.type === 'radio') return;
      e.preventDefault();
      const p = $('#cloudFoot .btn.primary'); if (e.target.id === 'clSite') cloudCheck(); else if (p && !p.disabled) p.click();
    });
    $('#folderBox').addEventListener('change', e => { if (e.target.name === 'cloudMode') cloudModeChange(e.target.value); });
  }

  // Onto Cloudflare: from Google Drive (Move to Cloudflare), from Offline mode, or a new computer joining. cfg: the
  // address and this device's key. opts.copy: this computer's library is copied in first (an empty library).
  async function cloudSwitch(cfg, opts) {
    const nOff = offlineMode() && CMLocal.offlineCount ? CMLocal.offlineCount() : 0, save = nOff && !opts.copy && desk().saveDownloadOpen;
    const fill = CMLocal.connected;
    const job = startJob({ title: 'Switching to Cloudflare', label: 'Cloudflare',
      note: 'Keep WorshipLink open until it’s done. Each step ticks itself off; the bar is for the step that’s running.',
      steps: [save ? { key: 'save', title: 'Save a copy of what was made here', sub: `${nOff} ${nOff === 1 ? 'file' : 'files'}, into Downloads` } : null,
        opts.copy ? { key: 'copy', title: 'Copy this computer’s library into Cloudflare', sub: cloudLibCounts() } : null,
        { key: 'open', title: 'Open the library from Cloudflare', sub: 'Every change syncs with the other computers' },
        fill ? { key: 'fill', title: 'Download it onto this computer', sub: 'Into the library folder, for Sunday without internet' } : null].filter(Boolean) });
    const at = key => job.steps.findIndex(x => x.key === key);
    if (save) {
      job.step(at('save'));
      try { const p = await saveOfflineCopy(job); if (p) job.stepNote(at('save'), `In ${p}`); }
      catch (e) { job.fail(`The copy could not be saved (${jobWhy(e)}). Nothing was changed.`, { title: 'Not switched to Cloudflare' }); return; }
    }
    S.switching = true; renderReadOnly(); clearTimeout(S.schedTimer);
    await libraryIdle();
    let bigLeft = [];
    if (opts.copy) {
      job.step(at('copy'));
      job.set({ detail: 'Listing the library’s files…' });
      try {
        const r = await CMDrive.copyToCloud(cfg, p => job.set({ ...p, detail: '' }));
        bigLeft = r.big || [];
        job.stepNote(at('copy'), `${jobNum(r.copied)} files copied${bigLeft.length ? `, ${bigLeft.length} ${bigLeft.length === 1 ? 'video' : 'videos'} over ${CLOUD_MAX_TEXT} left out` : ''}`);
      }
      catch (e) {
        S.switching = false; renderReadOnly();
        job.fail(`${jobWhy(e)}. Nothing was changed on this computer; files copied so far stay in Cloudflare and are simply replaced next time.`, { title: 'Not switched to Cloudflare', retry: () => cloudSwitch(cfg, opts), retryLabel: 'Try again' });
        return;
      }
    }
    job.step(at('open'));
    if (fill) S.fillHeld = true;
    try {
      if (offlineMode()) { try { await CMLocal.wipeOffline(); } catch (e) { toast('Library folder: ' + e.message, 'warn'); } }
      S.libMode = ''; lsSet(MODE_KEY, ''); CMDrive.setOffline(false);
      S.cloud = { site: cfg.site, token: cfg.token || '', device: cfg.device || '', remember: cfg.remember !== false };
      cloudKeep(S.cloud); CMDrive.setCloud(S.cloud); S.cloudDevices = null;
      await clearCaches();
      S.schedAutoOpened = true;
      applyLibraryData([], []); renderSongs(); renderBibleSelect(); setPreview(null);
      S.folder = { kind: 'cloud', status: 'connected', name: cloudHost(cfg.site), offline: false, readonly: !cfg.token };
      S.folderSig = ''; S.pcFilled = false; S.settingsMtime = 0; S.backup = null;
    } finally { S.switching = false; }
    if (String(S.schedMeta.id || '').startsWith('offline:')) { S.schedMeta = blankMeta(); persistSchedule(); }
    renderFolderStatus(); renderPcFolder();
    let broke = null;
    try {
      let h = null; try { h = await CMDrive.cloudHello(cfg.site, cfg.token); } catch (e) { /* the sync says */ }
      cloudState(h); renderFolderStatus();
      job.set({ detail: 'Reading the songs, Bibles and schedules…' });
      await folderLoad(true);
      if (cfg.token && !(await LIB().settingsMtime().catch(() => 1))) { S.settingsLoaded = true; saveSettings(); }   // the first computer's slide style
      try {
        const list = await LIB().listSchedules();
        const entry = list[0];
        if (entry && !S.scheduleName) await openScheduleEntry(entry);
      } catch (e) { S.schedAutoOpened = false; }
    } catch (e) { broke = e; } finally { S.fillHeld = false; }
    if (broke) { job.fail(`${jobWhy(broke)}. The library loads with the next sync (or click Cloudflare at the top).`, { title: 'On Cloudflare, with a problem' }); return; }
    if (fill && !S.folder.offline) {
      job.step(at('fill'));
      job.set({ detail: 'Working out what this computer doesn’t have yet…' });
      try { await fillPcFolder(job); } catch (e) { /* said by fillPcFolder; tried again later */ }
    }
    const left = bigLeft.length ? ` Left out, being over ${CLOUD_MAX_TEXT} (the most a video can be on Cloudflare): ${bigLeft.map(n => videoLabel(n)).join(', ')}. ${bigLeft.length === 1 ? 'Make it smaller and add it again.' : 'Make them smaller and add them again.'}` : '';
    const say = [`${S.songs.length} ${S.songs.length === 1 ? 'song' : 'songs'} from ${cloudHost(cfg.site)}.${left}${cfg.token && S.folder && S.folder.defaultPw ? ' The church password is still 1234: change it in Settings → Library → Change password…' : ''}${cfg.token ? ' Other computers join with the website name and the church password.' : ' Read-only: enter the church password to make changes.'}`,
      { title: opts.first ? 'Syncing with Cloudflare is set up' : 'On Cloudflare', ms: left ? 30000 : 12000 }];
    if (left) { job.set({ frac: 1, detail: '' }); job.fail(...say); } else job.done(...say);
  }
  // Switch to Online, when this computer was on Cloudflare before Offline mode
  async function cloudOnline() {
    const c = cloudSaved();
    if (!c.token) { CL.site = siteShown(c.site); openCloud('site'); return; }
    const nOff = CMLocal.offlineCount ? CMLocal.offlineCount() : 0;
    if (!(await confirmTyped('Switch to Online', `This computer’s library goes back to the one in Cloudflare (${esc(cloudHost(c.site))}). <b>What was changed here in Offline mode is wiped</b>${nOff ? ', after a copy of it is saved to Downloads' : ''}.`, 'Online', 'Switch to Online', { html: true }))) return;
    await cloudSwitch({ ...c }, { copy: false });
  }

  // 0.0.1: the website keeps its library on Cloudflare (no Google sign-in in js/config.js), but its database isn't linked
  // yet: no Google sign-in anywhere; the top button and Settings → Library say what to do
  function renderCloudMissing() {
    const btn = $('#btnLibrary'), m = S.cloudMissing;
    btn.classList.add('attention'); btn.classList.remove('linked', 'offline', 'offmode');
    $('#btnLibraryText').textContent = 'Library not set up yet';
    btn.title = 'This website keeps the library on Cloudflare, but its database isn’t linked yet. Click for what to do.';
    renderReadOnly(); renderSchedHead(); renderSchedule();
    const box = $('#folderBox');
    if (!box) return;
    box.innerHTML = `<div class="folder-line"><b>☁ The library on Cloudflare</b><span class="warn">● Not set up yet</span></div>
      <p class="hint" style="margin-top:4px">${m.server ? 'This website runs WorshipLink’s library server, but its database isn’t linked yet.' : 'This website doesn’t run WorshipLink’s library server, so it has no library yet.'} It doesn’t use Google Drive: nobody signs in to Google.</p>
      <ul class="hint cloud-missing">
        <li><b>From GitHub</b> (Create application → From Git repository): the repository needs WorshipLink’s <b>wrangler.jsonc</b> and <b>.assetsignore</b> beside index.html. Cloudflare then makes and links the database by itself, at its next build.</li>
        <li><b>Uploaded to Pages</b>: the project → Settings → Bindings → D1 database <b>LIBRARY</b> → worshiplink, then upload the website again. (<i>Upload your static files</i> can’t hold the library.)</li>
      </ul>
      <p class="hint">Then click Check again. The library opens with the password 1234 until the church chooses its own. A church on Google Drive instead: the desktop app’s Set up syncing fills in Google’s sign-in in js/config.js.</p>
      <div class="btn-row"><button type="button" class="btn sm primary" data-folder="cfreload">Check again</button></div>`;
  }
  function renderFolderStatus() {
    if (S.cloud && !offlineMode()) { renderCloudFolder(); return; }   // 1.5.0: the library on Cloudflare
    if (cloudMissing()) { renderCloudMissing(); return; }   // 0.0.1: the website, before its database is linked
    const btn = $('#btnLibrary'), f = S.folder, off = offlineMode();
    const noConn = !off && !!f && f.status !== 'connected' && !!f.noConn;   // 1.0.0: desktop, Google couldn't be reached at start
    const signedOut = !off && !noConn && (!f || f.status !== 'connected');
    btn.classList.toggle('attention', signedOut);
    btn.classList.toggle('linked', !off && !signedOut && !noConn && !f.offline);
    btn.classList.toggle('offline', !off && !signedOut && (noConn || !!f.offline));
    btn.classList.toggle('offmode', off);
    $('#btnLibraryText').textContent = off ? 'Offline mode' : signedOut ? 'Sign in to Google' : noConn ? 'No connection · read-only' : f.offline ? (f.gone ? 'Library in the Drive bin · read-only' : 'No connection · read-only') : 'Google Drive';
    btn.title = off ? 'Offline mode: the library folder on this computer is used and changed here only; nothing is synced. Click for Settings → Library (switch back to Online there).'
      : !f ? 'The library is kept in Google Drive — click to sign in with the church’s Google account'
      : signedOut ? 'Signed out: the saved copy is shown, read-only. Click to sign in to Google and sync.'
      : noConn ? 'No connection to Google: the copy on this computer is used, read-only. It syncs by itself when the connection is back (click to try now).'
      : f.gone ? f.gone + '. Restore it in Google Drive (Bin → Restore); until then the saved copy is used, read-only.'
      : f.offline ? 'No connection to Google Drive: the saved copy is used and the library is read-only until the internet is back.'
      : `Google Drive (${f.name})${S.lastSync ? ' — last synced ' + new Date(S.lastSync).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''} — click to sync now`;
    renderReadOnly(); renderSchedHead(); renderSchedule();
    const box = $('#folderBox');
    if (!box) return;
    const nB = [...S.bibles.values()].filter(x => x.file).length, nBg = S.backgrounds.size;
    const counts = `${S.songs.length} ${S.songs.length === 1 ? 'song' : 'songs'} · ${nB} ${nB === 1 ? 'Bible' : 'Bibles'} · ${nBg} ${nBg === 1 ? 'background' : 'backgrounds'}`;
    const dc = S.deskCfg || {};
    const deskForm = (title, hint, extra) => `<div class="lib-option" id="deskSetup"><b>${title}</b>
        <span class="hint">${hint}</span>
        <label>Website address<input id="gDeskSite" type="url" placeholder="https://worshiplink.pages.dev" autocomplete="off" value="${esc(dc.siteLocal ? dc.siteUrl || '' : '')}"></label>
        <span class="hint">Or, without a website, the <b>Desktop app</b> client from Google Cloud:</span>
        <label>Client ID<input id="gDeskId" placeholder="1234567890-abc….apps.googleusercontent.com" autocomplete="off" value="${esc(dc.source === 'local' ? dc.clientId || '' : '')}"></label>
        <label>Client secret<input id="gDeskSecret" type="password" placeholder="GOCSPX-…" autocomplete="off"></label>
        <div class="btn-row"><button type="button" class="btn sm primary" data-folder="desksave">Save</button>${extra || ''}</div></div>`;
    // 1.5.0 (second round): the desktop app's Set up syncing… (seven steps, js below); the form stays, in Expert mode
    const wizBtn = desk() && !googleReady() ? `<div class="lib-option mode-box" id="syncBox"><b>Set up syncing</b>
          <span class="hint">One library on several computers, phones and tablets: through the church website on Cloudflare (recommended), or the church’s Google Drive. Done once; each step ticks itself off. Done on another computer already? Its first step takes the website’s address.</span>
          <div class="btn-row"><button type="button" class="btn sm primary" data-folder="wizard">Set up syncing…</button></div></div>` : '';
    const deskSetupForm = desk() && !googleReady() ? '<div class="x-expert">' + deskForm('Or paste the Google setting yourself',
          'Paste your WorshipLink website’s address: the desktop app reads the Google setting from it. Without a website, paste the client ID and secret of the <b>Desktop app</b> client from Google Cloud instead (Setup Guide → Google). Saved on this computer.') + '</div>' : '';
    const setup = !desk() ? (googleReady() ? '' : '<p class="hint warn">Google isn’t set up for this website yet: in the WorshipLink desktop app, <b>Settings → Library → Set up syncing…</b> fills in js/config.js for you (or the WorshipLink Setup Guide, step 4).</p>')
      : !googleReady() ? wizBtn + deskSetupForm
      : `<details class="lib-details x-expert"><summary>Google client for this desktop app: ${dc.source === 'local' ? 'set on this computer' : dc.source === 'site' ? 'from the website' : 'built in'}</summary>
          ${deskForm('Change the desktop Google client', 'Only needed if the website moved or the church made a new Google Cloud project: paste the website’s new address, or the <b>Desktop app</b> client ID and secret. Saved on this computer.',
            dc.source === 'local' ? '<button type="button" class="btn sm ghost" data-folder="deskclear">Use the website’s setting</button>' : '')}</details>`;
    if (off) {
      const there = CMLocal.connected;
      box.innerHTML = `<div class="folder-line"><b>💻 This computer · Offline mode</b>${there ? '<span class="warn">● Changes stay on this computer</span>' : '<span class="warn">● Library folder not found — read-only</span>'}</div>
        <p class="hint" style="margin-top:4px">${counts}. The library is read from and saved to the library folder on this computer${there ? ` (${esc(CMLocal.label)})` : ''}. Nothing is synced, so other devices don’t see changes made here.</p>
        ${cloudSaved() ? `<div class="lib-option mode-box"><b>Switch back to Online</b>
          <span class="hint">Everything changed in Offline mode on this computer is then wiped and replaced by the library in Cloudflare (${esc(cloudHost(cloudSaved().site))}). A copy of it is saved to Downloads first.</span>
          <div class="btn-row"><button type="button" class="btn sm primary" data-folder="online">Switch to Online…</button><button type="button" class="btn sm" data-folder="wizard">Set up syncing…</button></div></div>`
        : googleReady() ? `<div class="lib-option mode-box"><b>Switch back to Online</b>
          <span class="hint">Everything changed in Offline mode on this computer is then wiped and replaced by the library in Google Drive (this needs the internet and the Google sign-in). If the library in Google Drive is still empty (a new setup), this computer’s library is copied into it instead.</span>
          <div class="btn-row"><button type="button" class="btn sm primary" data-folder="online">Switch to Online…</button></div></div>`
        : `<div class="lib-option mode-box" id="onlineBox"><b>Switch to Online</b>
          <span class="hint">Online mode shares the library with your other computers, phones and tablets, through the church website on Cloudflare or the church’s Google Drive. <b>Set up syncing…</b> takes you through it, step by step.</span>
          <div class="btn-row"><button type="button" class="btn sm primary" data-folder="wizard">Set up syncing…</button><button type="button" class="btn sm x-expert" data-folder="online">Switch to Online…</button></div></div>${deskSetupForm}`}${backupBox()}`;   // 1.2.1: shown before the setup too
      backupInfoOnce(); return;
    }
    if (!f) {
      box.innerHTML = `<div class="folder-line"><b>☁ Google Drive</b><span class="warn">● Not signed in</span></div>
        <p class="hint" style="margin-top:4px">Songs, Bibles, backgrounds, saved schedules and the slide style are kept in a <b>WorshipLink</b> folder in the church’s Google Drive.
          Every device signs in with the same Google account and keeps a copy for offline use. Changes can only be made while online, so devices never get out of step.</p>
        ${googleReady() ? '' : setup}<div class="btn-row"><button type="button" class="btn sm primary" data-folder="signin">Sign in with Google</button></div>${googleReady() ? setup : ''}
        ${desk() && !googleReady() ? `<div class="lib-option mode-box"><b>Or use WorshipLink on this computer only</b>
          <span class="hint">Offline mode keeps the library in the library folder on this computer, without Google Drive.</span>
          <div class="btn-row"><button type="button" class="btn sm" data-folder="offline">Switch to Offline…</button></div></div>` : ''}`;
      return;
    }
    const state = signedOut ? '<span class="warn">● Signed out — read-only</span>'
      : (noConn || f.offline) ? '<span class="warn">● Offline — read-only</span>' : '<span class="ok">● Connected — changes allowed</span>';
    box.innerHTML = `<div class="folder-line"><b>☁ Google Drive${f.name ? ' · ' + esc(f.name) : ''}</b>${state}</div>
      <p class="hint" style="margin-top:4px">${counts} on this device${S.lastSync ? ', last synced ' + esc(fmtDate(S.lastSync)) : ''}.
        ${signedOut ? 'Presenting works from the saved copy; sign in to sync and to make changes.'
          : (noConn || f.offline) ? 'Presenting works from the saved copy; changes are possible again when the internet is back.'
          : 'Changes go straight to Google Drive; other devices pick them up within about a minute.'}</p>
      ${googleReady() ? '' : setup}
      <div class="btn-row">
        ${signedOut ? '<button type="button" class="btn sm primary" data-folder="signin">Sign in with Google</button>' : '<button type="button" class="btn sm" data-folder="refresh">Sync now</button>'}
        ${signedOut ? '' : '<button type="button" class="btn sm" data-folder="libimport" title="Songs, Bibles and Backgrounds folders into Google Drive in one go">Import a library folder…</button>'}
        ${signedOut ? '' : '<button type="button" class="btn sm ghost" data-folder="signout">Sign out</button>'}
      </div>${googleReady() ? setup : ''}
      ${S.siteLib && S.siteLib.songs && (!S.songs.length || S.migrating) && editable() ? `<div class="lib-option"><b>${S.migrating ? 'Finish copying the old library into Google Drive' : 'Copy the old library into Google Drive'}</b>
        <span class="hint">${S.migrating ? 'The last copy was interrupted. Click below to carry on; files that were already copied are simply replaced. '
          : ''}The web app’s library folder has ${S.siteLib.songs} songs, ${S.siteLib.bibles} Bibles and ${S.siteLib.backgrounds} backgrounds. Copy them into Google Drive once; after that, the library folder can be left out of the Cloudflare upload.</span>
        <div class="btn-row"><button type="button" class="btn sm primary" data-folder="migrate">Copy into Google Drive</button></div></div>` : ''}
      ${desk() && !signedOut ? `<div class="lib-option mode-box" id="moveCloudBox"><b>Move to Cloudflare</b>
        <span class="hint">Keep the library on the church website on Cloudflare instead: nobody signs in to Google. The whole library is copied across once; then every computer joins with the website name and the church password.</span>
        <div class="btn-row"><button type="button" class="btn sm" data-folder="cloudmove">Move to Cloudflare…</button></div></div>` : ''}
      ${desk() ? `<div class="lib-option mode-box x-expert"><b>Mode: Online</b>
        <span class="hint">Offline mode lets this computer change its own copy of the library without Google Drive (in the library folder on this computer). Changes made in Offline mode stay on this computer, and are wiped when it switches back to Online.</span>
        <div class="btn-row"><button type="button" class="btn sm" data-folder="offline">Switch to Offline…</button></div></div>` : ''}
      ${signedOut ? '' : backupBox()}`;
    if (!signedOut) backupInfoOnce();
  }

  function applyLibraryData(songs, bibles) {
    S.songs = songs.map(indexSong); sortSongs();
    S.songMap = new Map(S.songs.map(x => [x.id, x]));
    for (const [id, b] of [...S.bibles]) if (!b.builtin) S.bibles.delete(id);
    for (const b of bibles) {
      const base = (b.file || '').replace(/\.xml(\.gz)?$/i, '');
      if (/^[A-Za-z0-9-]{1,10}$/.test(base)) b.abbr = base.toUpperCase();
      assignBibleId(b, null);
      let id = b.id, n = 2;
      while (S.bibles.has(id)) id = b.id + '-' + n++;
      b.id = id;
      S.bibles.set(id, b);
    }
    if (S.wantBibleId && S.bibles.has(S.wantBibleId)) { S.bibleId = S.wantBibleId; S.wantBibleId = null; }
    if (!S.bibles.has(S.bibleId)) S.bibleId = 'kjv';
  }

  // Show the saved copy straight away (works with no internet and before signing in).
  async function loadFromCaches() {
    const sc = await CMStore.getKV('songcache', []);
    S.songCache = new Map((sc || []).map(e => [e[0], e[1]]));
    S.bibleCache = new Map((await CMStore.all('biblecache')).map(e => [e.id, e]));
    applyLibraryData([...S.songCache.values()].map(e => e.song), [...S.bibleCache.values()].map(e => { e.bible.file = e.id; return e.bible; }));   // 1.4.0: the same objects (no second copy)
    parkSoon();
    S.lastSync = await CMStore.getKV('lastsync', 0);
  }
  async function clearCaches() {
    await CMStore.setKV('songcache', []);
    await CMStore.clear('biblecache');
    await CMStore.clear('backgrounds'); S.backgrounds = new Map();
    await CMStore.setKV('schedcache', {}); S.schedCache = {};
    await CMStore.setKV('customcache', {}); S.customCache = {};
    for (const n of await CMStore.getKV('videoindex', [])) await forgetVideo(n);
    applyCustoms(true);
    S.schedTarget = null; S.schedKnown = null; S.schedAutoOpened = false; detachSchedule([]);
    S.songCache = new Map(); S.bibleCache = new Map(); S.folderSig = ''; S.settingsMtime = 0;
  }

  // Songs, Bibles and the shared settings from the library (Google Drive, or the folder on this computer).
  async function readLibrary(quiet) {
      if (!S.songCache) {
        const sc = await CMStore.getKV('songcache', []);
        S.songCache = new Map((sc || []).map(e => [e[0], e[1]]));
      }
      if (!S.bibleCache) S.bibleCache = new Map((await CMStore.all('biblecache')).map(e => [e.id, e]));
      const sr = await LIB().readSongs(S.songCache);
      const br = await LIB().readBibles(S.bibleCache);
      const sig = sr.songs.map(x => x.file + x.mtime).sort().join('|') + '#' + [...br.cache.entries()].map(([n, e]) => n + e.mtime).sort().join('|');
      const changed = sig !== S.folderSig;
      for (const [name, e] of br.cache) {
        const old = S.bibleCache.get(name);
        if (!old || old.mtime !== e.mtime || old.size !== e.size) await CMStore.put('biblecache', { id: name, ...e });
      }
      for (const name of S.bibleCache.keys()) if (!br.cache.has(name)) await CMStore.del('biblecache', name);
      S.bibleCache = new Map([...br.cache].map(([n, e]) => [n, { id: n, ...e }]));
      S.songCache = sr.cache;
      if (changed) {
        CMStore.setKV('songcache', [...sr.cache].map(([n, e]) => { const { _t, _l, ...song } = e.song; return [n, { ...e, song }]; }));
        applyLibraryData(sr.songs, br.bibles);
        if (S.folderSig && quiet && !offlineMode()) toast(`Library updated from ${libWord()}`);
        S.folderSig = sig;
        renderSongs(); renderBibleSelect(); renderSchedule();
        if (S.tab === 'bible') renderScripture();
        parkSoon();
        if (S.preview) { S.preview.slides = buildSlides(S.preview.item); renderPreview(); }
      }
      br.errors.forEach(err => toast('Bible file problem — ' + err, 'warn'));
      const m = await LIB().settingsMtime();
      if (m && m !== S.settingsMtime) {
        const shared = await LIB().readSettings();
        S.settingsMtime = m;
        const pend = bgPendingGet();   // 1.4.2: chosen here while read-only: it stays, and is written to the library below
        if (shared) { SHARED.forEach(k => { if (k in shared) S.settings[k] = shared[k]; }); if (pend) S.settings.bgName = pend.name; CMStore.setKV('settings', { ...S.settings, bgVideo: '' }); applySettings(); fillSettings(); renderBibleSelect(); }
      }
      S.settingsLoaded = true;
      flushBgPending();
  }

  // Cloud → this device. Never the other way: changes are written to Google Drive straight away (online only).
  // 17.7.6: the Google sign-in ran out or was withdrawn, noticed by a save or a check of the open schedule: say so at
  // once (before, the button changed only at the next library check, up to 70 s later)
  function signInLost() {
    if (S.cloud) { cloudLost(); return; }   // 1.5.0
    if (!S.folder || S.folder.status !== 'connected') return;
    S.folder.status = 'signedout'; renderFolderStatus();
    toast('Sign in to Google again to sync. The saved copy is used meanwhile (read-only).', 'warn', 'signin', 9000);
  }
  async function folderLoad(quiet) {
    if (!S.folder || S.folder.status !== 'connected' || S.folderBusy) return;
    S.folderBusy = true;
    let synced = false, vids = null;
    if (!quiet || !S.syncedOnce) syncStart();   // 1.0.0: the status shows for the first sync and one asked for
    try {
      await readLibrary(quiet);
      await syncBackgrounds();
      await syncSchedules();
      await syncCustom();
      vids = syncVideos();   // in the background: videos can be large (the status shows them until they are in)
      synced = true; S.syncedOnce = true;
      setTimeout(() => backupCheck(false), 8000);   // 1.2.0: the weekly backup (made if a week old)
      if (!S.backupTimer) S.backupTimer = setInterval(() => backupCheck(false), 6 * 3600e3);
      if (!S.songs.length || S.migrating) await checkSiteLib();
      if (S.folder.gone && !offlineMode()) toast('The library folder is back in Google Drive: syncing again.', '', 'libgone', 6000);
      S.folder.offline = false; S.folder.gone = '';
      if (!offlineMode()) { S.lastSync = Date.now(); CMStore.setKV('lastsync', S.lastSync); }
      setTimeout(() => pollSchedules(true), 0);   // the open schedule: changes from other devices, or open the latest
      if (!quiet) toast(offlineMode() ? `Library loaded from this computer: ${S.songs.length} songs` : `Library synced from ${libWord()}: ${S.songs.length} songs`);
      if (CMLocal.connected && !offlineMode()) { CMLocal.setAccount(S.folder.name); if (!S.pcFilled) setTimeout(fillPcFolder, 1500); }
    } catch (e) {
      if (offlineMode()) toast('Could not read the library on this computer: ' + e.message, 'warn');   // nothing to do with Google
      else if (e.name === 'AuthError' && S.cloud) cloudLost(e);   // 1.5.0
      else if (e.name === 'AuthError') { S.folder.status = 'signedout'; if (!quiet) toast('Sign in to Google again to sync. The saved copy is used meanwhile (read-only).', 'warn'); }
      // 17.7.6: the folder is in the Drive bin (or gone): keep this device's copy, read-only, and say so once
      else if (e.name === 'LibraryGoneError') {
        if (S.folder.gone !== e.message) toast(`${e.message}. Restore it in Google Drive (drive.google.com → Bin → Restore). Meanwhile every device keeps its own copy, read-only — presenting carries on.`, 'warn', 'libgone', 30000);
        S.folder.offline = true; S.folder.gone = e.message;
      }
      else if (e.name === 'OfflineError' || /connection|network|fetch/i.test(e.message)) { S.folder.offline = true; if (!quiet) toast(`No connection to ${libWord()} — read-only, using the saved copy.`, 'warn'); }
      else toast('Could not read the library: ' + e.message, 'warn');
    } finally {
      S.folderBusy = false;
      renderFolderStatus();
      if (!S.songs.length) renderSongs();
      Promise.resolve(vids).then(() => syncFinished(synced && !S.folder.offline));
    }
  }

  /* ================= The library folder on this computer (js/localdir.js) =================
     A copy of the Drive library in an ordinary folder, updated one way (Drive → folder). The desktop app and the
     website (Chrome / Edge) share it: this computer downloads each file once, also after the browser's data is cleared. */
  const pcSignedIn = () => !offlineMode() && !!(S.folder && S.folder.status === 'connected' && !S.folder.offline && navigator.onLine);

  // The library from the folder, without Google: when this device has no copy yet (for example after the browser's
  // data was cleared, or the first start of the desktop app). Read-only until someone signs in, like the saved copy.
  async function localLoad() {
    if (!CMLocal.connected || !CMLocal.count || S.folderBusy) return false;
    S.folderBusy = true; S.localLoading = true;
    if (!S.folder) S.folder = { kind: 'drive', status: 'signedout', name: CMLocal.account, offline: !navigator.onLine };
    if (CMLocal.account && !(await CMStore.getKV('driveLink', null))) await CMStore.setKV('driveLink', { email: CMLocal.account });
    CMDrive.setLocalOnly(true);
    let ok = false;
    const job = startJob({ title: 'Loading the library from the folder on this computer', label: 'Loading the library' });   // 1.5.0: a card if it takes a while
    try {
      job.set({ detail: 'Songs and Bibles' }); await readLibrary(true);
      job.set({ detail: 'Backgrounds', done: 1, total: 5, unit: false }); await syncBackgrounds();
      job.set({ detail: 'Presentations', done: 2 }); await syncCustom();
      job.set({ detail: 'Schedules', done: 3 });
      try { await syncSchedules(); } catch (e) { /* schedules come with the next sign-in */ }
      job.set({ detail: 'Videos', done: 4 }); await syncVideos(true);
      while (S.bgVideoBusy) await sleep(100);   // moving backgrounds are read from the folder too
      ok = true;
      const said = `Library loaded from the folder on this computer: ${S.songs.length} songs${S.folder.status === 'connected' ? '' : ' (read-only until you sign in)'}.`;
      job.done(`${S.songs.length} songs${S.folder.status === 'connected' ? '' : ' (read-only until you sign in)'}.`, { title: 'Library loaded from the folder on this computer', plain: said, ms: 6000 });
    } catch (e) { job.fail(jobWhy(e) + '.', { title: 'Could not read the library folder', plain: 'Could not read the library folder: ' + e.message }); }
    finally {
      CMDrive.setLocalOnly(false);
      S.localLoading = false; S.folderBusy = false;
      renderFolderStatus(); renderSongs(); renderPcFolder();
    }
    if (S.folder.status === 'connected') folderLoad(true);   // signed in meanwhile: now check Google Drive (reads through the folder)
    return ok;
  }

  // Copying Drive files into the folder: videos and moving backgrounds this device already has are copied, not
  // downloaded again; the progress is shown in a toast (key).
  const fillOptions = (key, job) => ({
    localCopy: async (dir, name, e) => {
      if (dir === 'videos') { const v = await CMStore.getKV('video:' + name, null); return v && v.blob && v.mtime === e.mtime ? v.blob : null; }
      if (dir === 'backgrounds') { const b = S.backgrounds.get(name); return b && b.video && b.blob && b.mtime === e.mtime ? b.blob : null; }
      return null;
    },
    progress: (n, total, bytes, totalBytes) => {   // 1.5.0: into the progress card (job, or a function that makes it)
      S.pcFill = { n, total };
      const j = typeof job === 'function' ? job() : job;
      if (j) j.set({ done: n, total, bytes, totalBytes, detail: '' });
      else if (n === 1 || n % 25 === 0 || n === total) toast(`Copying the library into the folder on this computer… ${n}/${total}`, '', key, 60000);
      if (n <= 1 || n % 25 === 0 || n === total) renderPcFolder();
    }
  });
  // Put every Drive file the folder doesn't have yet into it, in the background (once per session; afterwards each
  // download goes into the folder as it happens). Videos this device already has are copied, not downloaded.
  // 1.5.0: job: Switch to Online's card, whose last step this is; otherwise the copy shows (if there is anything to
  // copy) in the top bar's button for hidden jobs, with a message when the folder is complete.
  async function fillPcFolder(job) {
    if (!CMLocal.connected || S.pcFilling || !pcSignedIn() || (!job && S.fillHeld)) return;
    const mine = CMLocal.account, now = S.folder.name;
    if (mine && now && mine.toLowerCase() !== now.toLowerCase() && CMLocal.count &&
        !confirm(`The library folder on this computer (${CMLocal.label}) holds the library of ${mine}. Replace it with the library of ${now}?`)) {
      await CMLocal.stop(); toast('This device no longer uses that library folder.', 'warn'); return;
    }
    CMLocal.setAccount(now);
    S.pcFilling = true; S.pcFill = null; renderPcFolder();
    let own = null;
    const getJob = () => job || own || (own = startJob({ title: 'Copying the library onto this computer', label: 'Copy onto this computer', hidden: true,
      sub: `Into ${CMLocal.label}, so the library works without the internet too` }));
    try {
      const r = await CMDrive.fillLocal(fillOptions('pcfill', getJob));
      S.pcFilled = true;
      localBackupCheck(false).then(renderFolderStatus);   // 1.2.0: the weekly copy on this computer, once the folder is complete
      if (own) { if (r.total) own.done(`${r.added} files copied.`, { title: 'The library folder on this computer is complete', plain: `The library folder on this computer is complete (${r.added} files copied).` }); else own.end(); }
      else if (!job && r.total) toast(`The library folder on this computer is complete (${r.added} files copied).`, '', 'pcfill', 5000);
      return r;
    } catch (e) {
      if (own) own.end();
      if (e.name !== 'AuthError' && e.name !== 'OfflineError') toast('Library folder: ' + e.message, 'warn', 'pcfill');
      if (job) throw e;
    } finally { S.pcFilling = false; S.pcFill = null; renderPcFolder(); }
  }
  // Settings → Data and the empty library: use a folder, give the browser's OK again, another folder, stop.
  async function usePcFolder(how) {
    try {
      let ok;
      if (how === 'allow') ok = await CMLocal.reconnect();
      else if (how === 'start') ok = await CMLocal.start();
      else ok = await CMLocal.choose(name => confirm(`“${name}” may be a Google Drive folder, or already has other files in it. The library copy should be in its own folder, not inside a Google Drive folder on this computer (it would be uploaded again). Use “${name}” anyway?`));
      if (!ok) { renderPcFolder(); return; }
    } catch (e) { toast(e.message, 'warn'); renderPcFolder(); return; }
    S.pcFilled = false;
    renderPcFolder(); renderSongs();
    toast(`The library folder on this computer: ${CMLocal.label}`);
    if (!S.songs.length && !pcSignedIn()) { await localLoad(); return; }
    if (pcSignedIn()) { if (!S.songs.length) await folderLoad(true); fillPcFolder(); }
  }
  async function stopPcFolder() {
    if (!confirm('Stop using the library folder on this computer? The folder and its files stay where they are; this device keeps its own copy as before.')) return;
    await CMLocal.stop(); S.pcFilled = false; renderPcFolder(); renderSongs();
  }
  /* ================= 1.0.0: Online / Offline mode (desktop app only) =================
     Online (as always): the library is in Google Drive; this computer keeps a copy, read-only without the internet.
     Offline: the library folder on this computer IS the library — read from it and saved to it, never to Google Drive,
     and other devices don't see the changes. Switching back to Online wipes everything changed in Offline mode and
     loads the library from Google Drive again, so changes made apart from the other devices can't slip into the
     church's library by accident. Both switches ask for the word (Offline / Online) to be typed. The mode is kept on
     this computer (localStorage) and in the library folder's index (which also keeps the website off the folder). */
  const MODE_KEY = 'cm-libmode';
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  function openSettingsAt(sel) {
    fillSettings(); renderStorageStatus(); renderPcFolder(); renderFolderStatus();
    if (!$('#settingsDialog').open) $('#settingsDialog').showModal();
    setTimeout(() => {
      const el = $(sel);
      if (el && !expert() && el.closest('.x-expert')) {   // 1.5.0 (second round): not shown in Standard mode
        scrollInSettings($('#setModeSec'));
        toast('That setting is in Expert mode: choose Expert under Mode on this computer.', 'warn', 'uimode', 8000);
      } else if (el) scrollInSettings(el);
    }, 60);
  }
  // 1.4.2: Settings is one column, so its parts are further down: only its body scrolls (scrollIntoView also moved the
  // dialog itself, half under its title), and a part shows from its heading (the Library from "Library")
  function scrollInSettings(el, center) {
    const body = el.closest('.dlg-body'), sec = el.closest('.set-sec');
    if (!body) { el.scrollIntoView({ block: 'center' }); return; }
    const b = body.getBoundingClientRect(), r = (center || !sec ? el : sec).getBoundingClientRect();
    body.scrollTop += center || !sec ? r.top - b.top - (body.clientHeight - r.height) / 2 : r.top - b.top - 6;
    const dlg = el.closest('dialog'); if (dlg) dlg.scrollTop = 0;
  }
  // Wait for a library read, a save or a background copy that is running (at most about two minutes).
  async function libraryIdle() {
    for (let k = 0; k < 1200 && (S.folderBusy || S.schedSaving || S.pcFilling); k++) await sleep(100);
  }
  // 1.0.2: the library read again after something was put into it or taken out. folderLoad() does nothing while a read is
  // running, and that one may be past the part that changed: a Bible just added or removed, a folder just imported or a
  // backup just restored showed only at the next check, up to a minute later. So a read that is running ends first.
  async function libraryReload(style) {
    for (let k = 0; k < 1200 && S.folderBusy; k++) await sleep(100);
    S.folderSig = ''; if (style) S.settingsMtime = 0;
    await folderLoad(true);
  }
  // At start in Offline mode: the library from the folder; Google isn't used at all.
  async function offlineStart() {
    CMDrive.setOffline(true);
    S.folder = { kind: 'drive', status: 'connected', name: (S.folder && S.folder.name) || CMLocal.account || '', offline: false, gone: '' };
    renderFolderStatus(); renderPcFolder();
    if (!CMLocal.connected) {   // shown from this device's saved copy, read-only (nothing to save into)
      toast('Offline mode, but the library folder on this computer can’t be found: the saved copy is shown, read-only. Switch back to Online in Settings → Library.', 'warn', 'mode', 15000);
      return;
    }
    if (CMLocal.mode !== 'offline') CMLocal.setMode('offline').catch(() => {});
    await folderLoad(true);
  }
  async function goOffline(opts) {
    const auto = !!(opts && opts.auto);   // 1.0.0 (public): first start with no Google set up — nothing to confirm
    if (!desk() || offlineMode() || S.switching) return;
    if (!auto && !(await confirmTyped('Switch to Offline mode',
      `This computer stops using ${libWord()}: the library is read from and saved to the library folder on this computer, and other devices don’t see changes made here. When you switch back to Online, everything changed in Offline mode is wiped and replaced by the library ${libIn()}.`,
      'Offline', 'Switch to Offline'))) return;
    const online = editable();   // signed in and connected: the folder is brought up to date first
    S.switching = true; renderReadOnly();
    let note = '';
    // 1.5.0: a progress card with its steps (no Cancel: a switch isn't stopped halfway)
    const job = startJob({ title: 'Switching to Offline', label: 'Switch to Offline', note: 'Keep WorshipLink open until it’s done.',
      steps: online ? ['Copy the library onto this computer', { title: 'Open the library on this computer', sub: 'Offline mode: changes stay on this computer' }] : [] });
    try {
      if (!CMLocal.connected && !(await CMLocal.start())) throw new Error('the library folder on this computer could not be set up (Settings → Data)');
      renderPcFolder();
      if (online) {
        job.set({ detail: `Saving the open schedule ${libTo()} first…` });
        S.switching = false; await settleSchedule(); S.switching = true;   // the open schedule is saved to Google Drive (or Cloudflare) first
        clearTimeout(S.schedTimer);
        await libraryIdle();
        CMLocal.setAccount(S.folder.name);
        S.pcFilling = true;
        job.set({ detail: 'Working out what this computer doesn’t have yet…' });
        try { await CMDrive.fillLocal(fillOptions('mode', job)); } finally { S.pcFilling = false; S.pcFill = null; }
        S.pcFilled = true;
        job.step(1);
      } else if (!CMLocal.count && !googleReady()) {
        note = ' (a new library on this computer)';   // 1.0.0 (public): no Google set up — WorshipLink on its own
      } else if (!CMLocal.count) {
        throw new Error('there is no copy of the library on this computer yet. Connect to the internet and sign in to Google first, so it can be copied');
      } else note = noNet() || !S.cloud ? ` (the copy already on this computer is used: ${libWord()} can’t be reached now)` : ' (the copy already on this computer is used)';   // 1.0.2: read-only, but reached
      await libraryIdle();
      await CMLocal.setMode('offline');
    } catch (e) {
      S.switching = false; renderReadOnly(); renderPcFolder();
      job.fail(jobWhy(e) + '.', { title: 'Still in Online mode', plain: 'Still in Online mode: ' + e.message });
      return;
    }
    S.libMode = 'offline'; lsSet(MODE_KEY, 'offline'); keepNow();
    if (S.cloud) { S.cloud = null; CMDrive.setCloud(null); }   // 1.5.0: (kept on this computer, for Switch to Online)
    CMDrive.setOffline(true);
    S.folder = { kind: 'drive', status: 'connected', name: (S.folder && S.folder.name) || CMLocal.account || '', offline: false, gone: '' };
    S.folderSig = ''; S.settingsMtime = 0; S.switching = false;
    renderFolderStatus(); renderPcFolder();
    try { await folderLoad(true); } catch (e) { job.fail(jobWhy(e) + '.', { title: 'Offline mode, but the library could not be read', plain: 'Offline mode, but the library could not be read: ' + e.message }); return; }
    if (auto) job.done('WorshipLink is working on this computer only. To share the library with other computers and phones: Settings → Library → Set up syncing…',
      { title: 'Offline mode', plain: 'WorshipLink is working on this computer only (Offline mode). To share the library with other computers and phones: Settings → Library → Set up syncing…', ms: 12000 });
    else job.done(`The library folder on this computer is used${note}, and changes stay on this computer. Switching back to Online replaces them with the library ${cloudSaved() ? 'in Cloudflare' : 'in Google Drive (or copies them into it, if it is still empty)'}.`,
      { title: 'Offline mode', plain: `Offline mode${note}: the library folder on this computer is used, and changes stay on this computer. Switching back to Online replaces them with the library ${cloudSaved() ? 'in Cloudflare' : 'in Google Drive (or copies them into it, if it is still empty)'}.`, ms: 10000 });
  }
  async function goOnline() {
    if (!offlineMode() || S.switching) return;
    if (desk() && cloudSaved()) { cloudOnline(); return; }   // 1.5.0: this computer was on Cloudflare: back onto it
    if (!googleReady()) {   // 1.2.1: Google isn't set up on this computer yet: the one-time setup comes first
      if (!expert() || !$('#deskSetup')) { openCloud('choose'); return; }   // 1.5.0 (second round): Set up syncing
      toast('First the one-time Google setup: Set up syncing…, or paste your WorshipLink website’s address (or the client ID and secret) and click Save. Then Switch to Online.', 'warn', 'mode', 9000);
      const form = $('#deskSetup'), site = $('#gDeskSite');
      if (form) { scrollInSettings(form, true); form.classList.remove('attention'); void form.offsetWidth; form.classList.add('attention'); }
      if (site) site.focus({ preventScroll: true });
      return;
    }
    // 1.5.0 (second round): a copy of what was made or changed here goes to Downloads first (ticked at first)
    const nOff = CMLocal.offlineCount ? CMLocal.offlineCount() : 0;
    const ask = { html: true, note: 'Needs the internet and the Google sign-in. If Google Drive can’t be reached, nothing is wiped and the computer stays in Offline mode.',
      box: nOff && desk().saveDownloadOpen ? { title: 'First save a copy of this computer’s library', checked: true, okLabel: 'Save the copy and switch',
        hint: `Recommended. A zip of what was made or changed here (${nOff} ${nOff === 1 ? 'file' : 'files'}) goes to Downloads, for example <b>WorshipLink offline library ${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}.zip</b>. Unzip it and use <b>Import a library folder…</b> to bring back what you need.` } : null };
    if (!(await confirmTyped('Switch to Online',
      'This computer’s library goes back to the one in Google Drive. <b>What was changed here in Offline mode is wiped</b>: songs, schedules, presentations, Bibles, backgrounds and the slide style. (If the library in Google Drive is still empty — a new setup — this computer’s library is copied into it instead.)',
      'Online', 'Switch to Online', ask))) return;
    // 1.5.0: a progress card with the steps (no Cancel: a switch isn't stopped halfway). The library opens before it
    // is downloaded onto this computer, so it can be used meanwhile; the card stays until the download is done.
    const job = startJob({ title: 'Switching to Online', label: 'Switch to Online',
      note: 'Keep WorshipLink open until it’s done. Each step ticks itself off; the bar is for the step that’s running.',
      steps: [ask.checked ? { key: 'copy', title: 'Save a copy of what was made here', sub: `${nOff} ${nOff === 1 ? 'file' : 'files'}, into Downloads` } : null,
        { key: 'check', title: 'Check Google Drive' },
        { key: 'open', title: 'Open the library from Google Drive', sub: 'Online mode: every change syncs with the other computers' },
        CMLocal.connected ? { key: 'fill', title: 'Download the library onto this computer', sub: 'So it works without the internet too' } : null] });
    const at = key => job.steps.findIndex(x => x.key === key);
    if (ask.checked) {
      try {
        const path = await saveOfflineCopy(job);
        if (path) { job.stepNote(at('copy'), `${nOff} ${nOff === 1 ? 'file' : 'files'}, in ${path}`); toast(`Copy saved: ${path}`, '', 'offcopy', 15000); }
      } catch (e) {
        job.fail(`The copy could not be saved (${jobWhy(e)}). Nothing was changed: still in Offline mode.`, { title: 'Still in Offline mode',
          plain: 'The copy could not be saved (' + String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') + '). Nothing was changed: still in Offline mode.' });
        return;
      }
    }
    S.switching = true; renderReadOnly();
    let carry = null;
    clearTimeout(S.schedTimer);
    job.step(at('check'));
    job.set({ detail: 'Waiting for a save that is running…' });
    await libraryIdle();   // a save in Offline mode that is running finishes first (into the folder)
    job.set({ detail: '' });
    CMDrive.setOffline(false);
    try {
      if (!navigator.onLine) throw new Error('no internet connection');
      const r = await desk().googleToken().catch(() => null);
      if (r && r.token) await CMDrive.trySilent();   // takes the sign-in in (the desktop app has it now: no request)
      else if (r && r.offline) throw new Error('no connection to Google');
      else {   // not signed in on this computer (any more): sign in now, in the browser
        if (!googleReady()) throw new Error('Google isn’t set up for the desktop app yet');
        job.set({ detail: 'Sign in to Google in the browser window that opened.' });
        const mail = await Promise.race([CMDrive.signIn(S.folder && S.folder.name),
          new Promise((_, rej) => setTimeout(() => rej(new Error('the Google sign-in did not finish')), 180000))]);
        if (mail && S.folder) S.folder.name = mail;
        job.set({ detail: '' });
      }
      await CMDrive.check();
      // 1.0.0 (public): Google Drive has no library yet: this computer's is copied into it (read now, before the wipe)
      if (CMLocal.offlineCount() && await CMDrive.isEmpty()) {
        job.stepNote(at('check'), 'Google Drive has no library yet: this computer’s is copied into it');
        const style = {}; SHARED.forEach(k => { style[k] = S.settings[k]; });
        carry = { files: await CMLocal.offlineFiles(), style };
        // a safety copy first, in the library folder (if the internet drops while copying, nothing is lost)
        job.set({ detail: 'A safety copy first, in the library folder on this computer…' });
        try { carry.copy = await CMLocal.saveCopy(carry.files, 'Before Google Drive ' + new Date().toISOString().slice(0, 10)); }
        catch (e) { throw new Error('a safety copy of this computer’s library could not be saved first: ' + e.message); }
        const o = job.steps[at('open')]; o.title = 'Copy this computer’s library into Google Drive'; o.sub = 'Then it is the library of every computer and phone';
      } else job.stepNote(at('check'), `The library is there${CMDrive.email ? ' (' + CMDrive.email + ')' : ''}`);
    } catch (e) {
      carry = null;
      CMDrive.setOffline(true);
      S.switching = false; renderReadOnly();
      job.fail(`Google Drive can’t be reached (${jobWhy(e)}). Nothing was changed.`, { title: 'Still in Offline mode', plain: `Still in Offline mode — Google Drive can’t be reached (${e.message}). Nothing was changed.`, ms: 12000 });
      return;
    }
    job.step(at('open'));
    // Wiped: the files saved in Offline mode, and this device's copies made from them. Kept: which schedule was open.
    const reopen = S.schedMeta && S.schedMeta.id && !String(S.schedMeta.id).startsWith('offline:') ? S.schedMeta.id : '';
    const fill = at('fill') >= 0;
    if (fill) S.fillHeld = true;   // the download onto this computer is the last step, below (not by itself meanwhile)
    try {
      try { await CMLocal.wipeOffline(); } catch (e) { toast('Library folder: ' + e.message, 'warn'); }
      S.libMode = ''; lsSet(MODE_KEY, ''); keepNow();
      await clearCaches();
      S.schedAutoOpened = true;   // opened below
      applyLibraryData([], []); renderSongs(); renderBibleSelect(); setPreview(null);
      S.folder = { kind: 'drive', status: 'connected', name: CMDrive.email || (S.folder && S.folder.name) || '', offline: false };
      await CMStore.setKV('driveLink', { email: S.folder.name });
      S.folderSig = ''; S.pcFilled = false;
    } finally { S.libMode = ''; S.switching = false; }
    // 1.0.0 (public): the open schedule is being copied into Google Drive: it is found again there by its name (a check
    // for changes meanwhile would otherwise say it was deleted on another device)
    if (carry && String(S.schedMeta.id || '').startsWith('offline:')) { S.schedMeta = blankMeta(); persistSchedule(); }
    renderFolderStatus(); renderPcFolder();
    let problems = 0, broke = null;
    try {
      if (carry) {
        try { S.settingsMtime = await LIB().writeSettings(carry.style); } catch (e) { toast('The slide style could not be copied: ' + e.message, 'warn'); problems++; }
      }
      job.set({ detail: 'Reading the songs, Bibles and schedules…' });
      await folderLoad(true);
      if (carry && carry.files.length) {
        try { problems += ((await importLibraryFolder(carry.files, { quiet: true, job })) || {}).problems || 0; }
        catch (e) { problems++; toast(`Copying into Google Drive stopped: ${e.message}`, 'warn'); }
      }
      if (!S.songs.length && S.folder.offline) await localLoad();   // the connection dropped meanwhile: the folder's Drive copies
      try {
        const list = await LIB().listSchedules();
        const entry = list.find(x => x.id === reopen) || list[0];
        if (entry && !S.scheduleName) await openScheduleEntry(entry);
      } catch (e) { /* opened with the next check */ S.schedAutoOpened = false; }
    } catch (e) { broke = e; } finally { S.fillHeld = false; }
    if (broke) { job.fail(`${jobWhy(broke)}. Online mode: the library loads again with the next sync (or click Google Drive at the top).`, { title: 'Online mode, with a problem', plain: 'Online mode, but the library could not be loaded: ' + broke.message }); return; }
    const done = carry && problems ? `Online mode, but not everything could be copied into Google Drive (${problems} ${problems === 1 ? 'item' : 'items'}: see the messages above). Everything is still in “${carry.copy}” in the library folder on this computer: when Google Drive works again, add it with Import a library folder… (in Settings → Library).`
      : carry ? `Online mode: this computer’s library is now in Google Drive (${S.songs.length} songs). Other devices get it when they sign in. A copy from before is kept in the library folder on this computer, in “${carry.copy}”.`
      : `Online mode: the library was loaded again from Google Drive (${S.songs.length} songs).`;
    usageResend();   // 1.4.3: the songs this computer showed while in Offline mode stay in the CCLI report
    if (fill && !S.folder.offline) {
      job.step(at('fill'));
      job.set({ detail: 'Working out what this computer doesn’t have yet…' });
      try { await fillPcFolder(job); } catch (e) { /* said by fillPcFolder; it is tried again later */ }
    }
    const text = done.replace(/^Online mode(: |, but )/, ''), first = text.charAt(0).toUpperCase() + text.slice(1);
    if (carry && problems) job.fail(first, { title: 'Online mode, with a problem', plain: done, ms: 30000 });
    else job.done(first, { title: 'Online mode', plain: done, ms: 10000 });
  }

  // The desktop app's suggested folder: Documents/WorshipLink Library. Asked once, then shown on the button.
  function pcDefaultName() {
    if (S.pcDefault === undefined && desk() && desk().library) {
      S.pcDefault = null;
      desk().library.info().then(i => { S.pcDefault = (i && i.path) || ''; renderPcFolder(); }).catch(() => { S.pcDefault = ''; });
    }
    return (S.pcDefault && S.pcDefault.split(/[\\/]/).filter(Boolean).pop()) || 'WorshipLink Library';
  }
  function renderPcFolder() {
    const st = $('#pcFolderStatus'), bt = $('#pcFolderBtns');
    if (!st || !bt) return;
    const box = st.closest('.pc-folder');
    if (box) box.hidden = CMLocal.handheld;   // phones and tablets: not offered (they keep their copy in the browser)
    let btns = '';
    if (!CMLocal.available) {
      st.innerHTML = '<span class="muted">This browser can’t keep the library in a folder: use Chrome or Edge on a computer, or the desktop app.</span>';
    } else if (offlineMode()) {   // 1.0.0: the folder is the library while in Offline mode: not changed from here
      const c = CMLocal.counts();
      st.innerHTML = CMLocal.connected
        ? `<span class="ok">✓ ${esc(CMLocal.label)}</span><span class="muted">— Offline mode: the library is read from and saved to this folder (${c.songs} songs).</span>`
        : '<span class="warn">Offline mode, but the library folder can’t be found.</span><span class="muted"> Switch back to Online in Settings → Library.</span>';
      btns = CMLocal.connected ? '<button type="button" class="btn sm" data-pc="open">Open folder</button>' : '';
    } else if (CMLocal.heldBack) {   // website: the desktop app on this computer is in Offline mode and uses the folder
      st.innerHTML = '<span class="muted">The desktop app on this computer is in Offline mode and is using the library folder, so this browser keeps its own copy meanwhile. Reload this page after the desktop app is back in Online mode.</span>';
    } else if (CMLocal.connected) {
      const c = CMLocal.counts();
      const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
      const what = [n(c.songs, 'song', 'songs'), n(c.bibles, 'Bible', 'Bibles'), n(c.backgrounds, 'background', 'backgrounds')]
        .concat(c.custom ? [n(c.custom, 'presentation', 'presentations')] : [], c.videos ? [n(c.videos, 'video', 'videos')] : []).join(', ');
      st.innerHTML = `<span class="ok">✓ ${esc(CMLocal.label)}</span><span class="muted">— ${what}${S.pcFilling ? (S.pcFill ? ` · copying ${S.pcFill.n}/${S.pcFill.total}…` : ' · checking…') : ''}</span>`;
      btns = (CMLocal.isDesktop ? '<button type="button" class="btn sm" data-pc="open">Open folder</button>' : '') +
        '<button type="button" class="btn sm" data-pc="choose">Choose another folder…</button><button type="button" class="btn sm ghost" data-pc="stop">Stop using it</button>';
    } else if (CMLocal.needsPermission) {
      st.innerHTML = `<span class="warn">The browser needs your OK to use “${esc(CMLocal.label)}” again.</span>`;
      btns = '<button type="button" class="btn sm primary" data-pc="allow">Allow</button><button type="button" class="btn sm" data-pc="choose">Choose another folder…</button><button type="button" class="btn sm ghost" data-pc="stop">Stop using it</button>';
    } else {
      st.innerHTML = '<span class="muted">Not used on this device.</span>';
      btns = CMLocal.isDesktop
        ? `<button type="button" class="btn sm primary" data-pc="start" title="${esc(S.pcDefault || '')}">Use Documents ▸ ${esc(pcDefaultName())}</button><button type="button" class="btn sm" data-pc="choose">Choose a folder…</button>`
        : '<button type="button" class="btn sm primary" data-pc="choose">Choose the folder…</button>';
    }
    bt.innerHTML = btns;
  }

  // Is there an old library folder on the website that could be copied into Google Drive? (web version only)
  async function checkSiteLib() {
    if (!/^https?:$/.test(location.protocol) || !window.CMSite) return;
    try {
      const ix = await CMSite.refreshIndex();
      S.siteLib = ix && !ix.missing ? { songs: ix.songs.length, bibles: ix.bibles.length, backgrounds: ix.backgrounds.length, schedules: ix.schedules.length } : null;
    } catch (e) { S.siteLib = null; }
  }

  // One-time copy of the web app's old library folder (church-app/library) into Google Drive, file by file.
  async function migrateFromSite() {
    if (!canEdit()) return;
    let ix;
    try { ix = await CMSite.refreshIndex(); } catch (e) { toast('Could not read the old library: ' + e.message, 'warn'); return; }
    if (!ix || ix.missing) { toast('There is no old library folder on this website.', 'warn'); return; }
    if (!confirm(`Copy ${ix.songs.length} songs, ${ix.bibles.length} Bibles, ${ix.backgrounds.length} backgrounds and ${ix.schedules.length} saved schedules from the web app’s library folder ${libInto()}?`)) return;
    const total = ix.songs.length + ix.bibles.length + ix.backgrounds.length + ix.schedules.length + (ix.settings ? 1 : 0);
    let done = 0;
    const failed = [];
    const card = startJob({ title: `Copying the old library ${libInto()}`, sub: 'From the web app’s library folder', label: `Copy ${libInto()}`,
      note: 'Keep WorshipLink open until it’s done. If it stops, the same button goes on where it was.' });   // 1.5.0: a progress card
    const step = () => card.set({ done, total });
    S.migrating = true; await CMStore.setKV('migrateIncomplete', true);   // until every file is through (see renderFolderStatus)
    const pool = async (items, n, fn) => { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); })); };
    const job = (key, mime) => async e => {
      try {
        const bytes = await CMSite.readRaw(key, e.name);
        if (key === 'bibles') await LIB().writeBible(e.name, bytes); else await LIB().writeRaw(key, e.name, bytes, mime(e.name));
      } catch (err) { if (err.name === 'AuthError' || err.name === 'OfflineError') throw err; failed.push(`${e.name}: ${err.message}`); }
      done++; step();
    };
    step();
    try {
      await pool(ix.songs, 4, job('songs', () => 'text/plain'));
      await pool(ix.bibles, 1, job('bibles', () => 'application/gzip'));
      await pool(ix.backgrounds, 3, job('backgrounds', n => /\.png$/i.test(n) ? 'image/png' : 'image/jpeg'));
      await pool(ix.schedules, 3, job('schedules', () => 'application/json'));
      if (ix.settings && !(await LIB().settingsMtime())) { await LIB().writeRaw('root', 'settings.json', await CMSite.readRaw('', 'settings.json'), 'application/json'); done++; step(); }
    } catch (err) {
      card.fail(`${jobWhy(err)}. To finish, click Copy again: files already copied are simply replaced.`, { title: 'Copying stopped', retry: migrateFromSite, retryLabel: `Copy ${libInto()}`,
        plain: `Copying stopped: ${err.message}. To finish, copy again (Settings → Library, or the Songs list) — files already copied are simply replaced.`, ms: 12000 });
      await libraryReload(); return;
    }
    S.migrating = false; await CMStore.setKV('migrateIncomplete', false);
    if (failed.length) console.warn('Not copied:\n' + failed.join('\n'));
    const said = `Copied ${done - failed.length} files ${libInto()}${failed.length ? ` — ${failed.length} could not be copied (first: ${failed[0]})` : ''}.`;
    if (failed.length) card.fail(`${failed.length} could not be copied (first: ${failed[0]}).`, { title: `Copied ${done - failed.length} files ${libInto()}`, plain: said, ms: 10000 });
    else card.done(`The library is ${libIn()} now.`, { title: `Copied ${done} files ${libInto()}`, plain: said, ms: 10000 });
    S.siteLib = null;
    await libraryReload();
  }

  // After signing in (pop-up, return from Google, or the desktop app).
  async function afterSignIn(mail) {
    const link = await CMStore.getKV('driveLink', null);
    if (link && link.email && mail && link.email.toLowerCase() !== mail.toLowerCase()) {
      if (!confirm(`You signed in as ${mail}, but this device’s library came from ${link.email}. Use ${mail}’s library instead?`)) {
        await CMDrive.signOut(); if (S.folder) S.folder.status = 'signedout'; renderFolderStatus(); return;
      }
      await clearCaches(); applyLibraryData([], []); renderSongs(); renderBibleSelect();
    }
    await CMStore.setKV('driveLink', { email: mail || (link && link.email) || '' });
    S.folder = { kind: 'drive', status: 'connected', name: mail || (link && link.email) || '', offline: false };
    S.folderSig = '';
    renderFolderStatus();
    await folderLoad(false);
    if (!(await LIB().settingsMtime().catch(() => 1))) { S.settingsLoaded = true; saveSettings(); }   // the first device publishes its slide style
  }

  async function libSignIn() {
    if (S.cloud) { openCloudPassword(); return; }   // 1.5.0
    if (!googleReady() && desk()) {   // the website's js/config.js may have been filled in since the app started
      try { S.deskCfg = await desk().googleConfig(); } catch (e) { /* keep */ }
      if (googleReady()) { renderFolderStatus(); renderSongs(); }
    }
    if (!googleReady()) {
      if (desk()) {
        fillSettings(); renderStorageStatus(); renderFolderStatus();
        if (!$('#settingsDialog').open) $('#settingsDialog').showModal();
        setTimeout(() => { const i = $('#gDeskId'); if (i) { scrollInSettings(i, true); i.focus({ preventScroll: true }); } }, 60);
        toast('Google isn’t set up for the desktop app yet: paste the client ID and secret here, or put them in the website’s js/config.js and try again.', 'warn', 'gcid', 9000);
        return;
      }
      toast('The Google client ID is not set yet: put it in js/config.js (USER-GUIDE.md → Google Drive).', 'warn', 'gcid', 9000); return;
    }
    try {
      const mail = await CMDrive.signIn(S.folder && S.folder.name);
      if (!S.folder) S.folder = { kind: 'drive', status: 'signedout', name: '' };
      await afterSignIn(mail);
    } catch (e) { toast('Google sign-in: ' + e.message, 'warn', 'signin', 9000); }
  }

  async function libSignOut() {
    if (S.cloud) { cloudSignOut(); return; }   // 1.5.0
    if (!confirm('Sign out of Google on this device? Only this device: other computers and phones stay signed in. The saved copy of the library stays here for presenting (read-only) until you sign in again.')) return;
    await CMDrive.signOut();
    if (S.folder) S.folder.status = 'signedout';
    renderFolderStatus();
  }

  async function onLibraryButton() {
    if (offlineMode() || cloudMissing()) { openSettingsAt('#folderBox'); return; }
    if (S.cloud) { if (S.folder && (S.folder.readonly || S.folder.status !== 'connected') && !S.folder.offline) openCloudPassword(); else folderLoad(false); return; }   // 1.5.0
    if (S.folder && S.folder.status !== 'connected' && S.folder.noConn) {   // 1.0.0: Google couldn't be reached (desktop)
      await autoRefresh();
      if (S.folder.noConn) toast('Still no connection to Google Drive. The copy on this computer is used meanwhile (read-only); it syncs by itself when the connection is back.', 'warn', 'noconn', 7000);
      return;
    }
    if (!S.folder || S.folder.status !== 'connected') { libSignIn(); return; }
    folderLoad(false);
  }

  async function autoRefresh() {
    if (!S.folder || offlineMode() || document.hidden || document.querySelector('dialog[open]')) return;
    if (S.cloud) { if (S.folder.status !== 'connected' || S.folder.notReady) await cloudConnect(true); else folderLoad(true); return; }   // 1.5.0
    if (S.folder.status !== 'connected') {
      if (!(await CMDrive.trySilent())) {   // the desktop app signs in again by itself; a browser waits for a click
        const nc = !!desk() && CMDrive.silentFail === 'offline';
        if (nc !== !!S.folder.noConn) { S.folder.noConn = nc; renderFolderStatus(); }
        return;
      }
      S.folder.status = 'connected'; S.folder.noConn = false; renderFolderStatus();
    }
    folderLoad(true);
  }

  /* ================= Backgrounds library ================= */
  // Images are resized to at most 1920×1080 so they sync quickly and cast smoothly.
  async function prepareImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Not an image')); i.src = url; });
      const k = Math.min(1, 1920 / img.naturalWidth, 1080 / img.naturalHeight);
      const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.86));
      return new Uint8Array(await blob.arrayBuffer());
    } finally { URL.revokeObjectURL(url); }
  }
  const bytesToDataURL = (bytes, name) => new Promise(res => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.readAsDataURL(new Blob([bytes], { type: /\.png$/i.test(name) ? 'image/png' : /\.webp$/i.test(name) ? 'image/webp' : /\.gif$/i.test(name) ? 'image/gif' : 'image/jpeg' }));
  });

  /* Moving backgrounds are short looping videos (MP4 / WebM) kept with the pictures in Backgrounds/. Every device
     keeps its own copy (IndexedDB, as a Blob) and plays it silently behind the slides; its first frame is the picture
     used until then, and on TVs. */
  const isVideoName = n => /\.(mp4|m4v|webm|mov)$/i.test(n);
  const bgVideoRec = rec => { if (rec.blob && !rec.url) rec.url = URL.createObjectURL(rec.blob); return rec; };
  const storeBg = rec => CMStore.put('backgrounds', rec.video ? { id: rec.id, video: true, blob: rec.blob, poster: rec.poster || '', mtime: rec.mtime } : rec);
  /* 17.7.1: a background picture is kept as a file (a Blob in IndexedDB, read from the disk only when it is used) with a
     small thumbnail for the Backgrounds tab. Before, every picture sat in memory as a data URL from the start: 200 MB
     of pictures took 310 MB of memory and the tab froze for seconds. Records from before ({ id, data, mtime }) are
     converted once (loadBackgrounds). */
  const imgMime = name => (/\.png$/i.test(name) ? 'image/png' : /\.webp$/i.test(name) ? 'image/webp' : /\.gif$/i.test(name) ? 'image/gif' : 'image/jpeg');
  function dataURLToBlob(v) {
    const comma = v.indexOf(','), bin = atob(v.slice(comma + 1)), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: v.slice(5, v.indexOf(';')) || 'image/jpeg' });
  }
  async function makeThumb(blob) {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Not an image')); i.src = url; });
      const k = Math.min(1, Math.max(320 / img.naturalWidth, 180 / img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.72);
    } catch (e) { return ''; } finally { URL.revokeObjectURL(url); }
  }
  const bgRecord = async (id, blob, mtime) => ({ id, mtime, blob, thumb: await makeThumb(blob) });
  // the small picture for the Backgrounds tab
  const bgPicture = rec => (!rec ? '' : rec.video ? rec.poster || '' : rec.thumb || (rec.blob ? rec.purl || (rec.purl = URL.createObjectURL(rec.blob)) : rec.data || ''));
  // the whole picture, for the screens (read when it is chosen)
  const bgFull = async rec => (!rec ? '' : rec.video ? rec.poster || '' : rec.blob ? readDataURL(rec.blob) : rec.data || '');
  const bgStamp = rec => (rec ? `${rec.id}|${rec.mtime}|${rec.video ? 'v' : 'p'}` : '');
  async function loadBackgrounds() {
    let recs;
    if (await CMStore.getKV('bg-v2', false)) recs = await CMStore.all('backgrounds');
    else {   // once: one picture at a time, so the old data URLs are never all in memory together
      recs = [];
      for (const k of await CMStore.keys('backgrounds')) {
        let b = await CMStore.get('backgrounds', k);
        if (b && !b.video && b.data && !b.blob) {
          try { b = await bgRecord(b.id, dataURLToBlob(b.data), b.mtime); await CMStore.put('backgrounds', b); } catch (e) { /* stays as it was */ }
        }
        if (b) recs.push(b);
      }
      await CMStore.setKV('bg-v2', true);
    }
    recs.forEach(b => S.backgrounds.set(b.id, b.video ? bgVideoRec(b) : b));
  }
  async function addBackgroundVideo(f, opts) {
    if (f.size > 300 * 1048576) { toast(`${f.name}: a moving background should be a short loop — this file is over 300 MB.`, 'warn', 'bgup', 8000); return null; }
    if (cloudBig(f.size)) { toast(cloudBigMsg(f.name, f.size), 'warn', 'bgup', 12000); return null; }   // 1.5.0
    const ext = ((f.name.match(/\.[^.]+$/) || ['.mp4'])[0]).toLowerCase();
    const base = cleanName(f.name.replace(/\.[^.]+$/, '')) || 'Moving background';
    if (opts && opts.skipExisting && S.backgrounds.has(base + ext)) return null;   // folder import: already there
    toast(`Checking “${f.name}”…`, '', 'bgup', 30000);
    let info;
    try { info = await readVideoFile(f); } catch (e) { toast(`${f.name}: ${e.message}`, 'warn', 'bgup', 9000); return null; }
    let name = base + ext, k = 2;
    while (S.backgrounds.has(name)) name = `${base} (${k++})${ext}`;
    let mtime = Date.now();
    // 1.5.0: a progress card with Cancel while it uploads
    const job = inFolder() ? startJob({ title: `${offlineMode() ? 'Saving' : 'Uploading'} the moving background “${name.replace(/\.[^.]+$/, '')}”`, sub: `Saving ${libTo()}`, label: 'Moving background', cancel: true }) : null;
    try {
      if (inFolder()) mtime = (await LIB().writeVideo(name, f, done => { job.set({ bytes: done, totalBytes: f.size }); job.check(); }, 'backgrounds')).mtime;
    } catch (e) {
      URL.revokeObjectURL(info.url);
      if (isCancel(e) || (job && job.cancelled)) { job.end(); toast(`“${f.name}” was not added (cancelled).`, '', 'bgup', 5000); }
      else if (job) job.fail(jobWhy(e) + '.', { title: `Could not add “${f.name}”`, plain: `${f.name}: ${e.message}`, ms: 9000 });
      else toast(`${f.name}: ${e.message}`, 'warn', 'bgup', 9000);
      return null;
    }
    const rec = { id: name, video: true, blob: f, poster: info.poster, mtime, url: info.url };
    await storeBg(rec);
    S.backgrounds.set(name, rec);
    const said = `Added the moving background “${name.replace(/\.[^.]+$/, '')}”`;
    if (job) job.done(fmtSize(f.size) + '.', { title: said, plain: said, ms: 3000 }); else toast(said, '', 'bgup', 3000);
    return name;
  }
  // Downloads, one at a time in the background, the moving backgrounds this device doesn't have yet.
  async function syncBackgroundVideos(list) {
    if (S.bgVideoBusy || !list.length) return;
    S.bgVideoBusy = true;
    let i = 0, got = 0, bytes = 0;
    // 1.5.0: made by itself in the background: only the top bar's button for hidden jobs shows it (with Cancel)
    const totalBytes = list.reduce((a, it) => a + (it.size || 0), 0);
    const job = startJob({ title: `Downloading ${list.length === 1 ? 'a moving background' : list.length + ' moving backgrounds'}`, label: 'Moving backgrounds', hidden: true, cancel: true });
    try {
      for (const it of list) {
        if (job.cancelled) break;
        job.set({ detail: `${it.name.replace(/\.[^.]+$/, '')}`, done: i++, total: list.length, unit: list.length === 1 ? 'background' : 'backgrounds', bytes, totalBytes });
        try {
          const blob = await LIB().readVideo(it.name, 'backgrounds');
          const info = await readVideoFile(blob);
          const old = S.backgrounds.get(it.name);
          if (old && old.url) setTimeout(() => URL.revokeObjectURL(old.url), 60000);
          const rec = { id: it.name, video: true, blob, poster: info.poster, mtime: it.mtime, url: info.url };
          await storeBg(rec);
          S.backgrounds.set(it.name, rec); got++;
          if (await resolveBackground()) applySettings();
          renderBackgrounds();
        } catch (e) {
          if (e.name === 'OfflineError' || e.name === 'AuthError') break;
          toast(`A moving background could not be downloaded (${e.message})`, 'warn', 'bgdlerr', 7000);
        }
        bytes += it.size || 0;
      }
      if (job.cancelled) { job.end(); toast(`Moving backgrounds: ${got} of ${list.length} downloaded (cancelled). The rest come with the next sync.`, '', 'bgdl', 6000); }
      else if (got) job.done('', { title: `Moving background${got === 1 ? '' : 's'} downloaded`, plain: `Moving background${got === 1 ? '' : 's'} downloaded`, ms: 2500 });
      else job.end();
    } finally { S.bgVideoBusy = false; if (job.state === 'run') job.end(); }
  }

  async function importBackgrounds(files, selectLast, opts) {
    if (!canEdit()) return;
    let last = null, n = 0;
    for (const f of files) {
      try {
        if ((f.type || '').startsWith('video/') || isVideoName(f.name)) {
          const name = await addBackgroundVideo(f, opts);
          if (name) { last = name; n++; }
          continue;
        }
        let base = f.name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'Background';
        if (opts && opts.skipExisting && S.backgrounds.has(base + '.jpg')) continue;   // folder import: already there
        const bytes = await prepareImage(f);
        let name = base + '.jpg', k = 2;
        while (S.backgrounds.has(name)) name = `${base} (${k++}).jpg`;
        let mtime = Date.now();
        if (inFolder()) mtime = await LIB().writeBackground(name, bytes);
        const rec = await bgRecord(name, new Blob([bytes], { type: 'image/jpeg' }), mtime);
        await CMStore.put('backgrounds', rec);
        S.backgrounds.set(name, rec);
        last = name; n++;
      } catch (e) { toast(`${f.name}: ${e.message}`, 'warn'); if (opts && opts.report) opts.report.problems++; }
    }
    renderBackgrounds();
    if (n) toast(`Added ${n} background${n === 1 ? '' : 's'} to ${libWord()}`);
    if (selectLast && last) selectBackground(last);
  }

  // 1.4.2: a background chosen while the library is read-only (no internet, signed out) is used here at once and kept on
  // this device; it is written to the library when the library can be changed again (flushBgPending), so the other
  // devices get it then — and the screens don't jump back to the old background when the connection returns.
  const BG_PENDING = 'cm-bg-pending';
  function bgPendingGet() { try { const v = JSON.parse(localStorage.getItem(BG_PENDING) || 'null'); return v && typeof v.name === 'string' ? v : null; } catch (e) { return null; } }
  function flushBgPending() {
    const p = bgPendingGet();
    if (!p || !editable() || !S.settingsLoaded) return;
    try { localStorage.removeItem(BG_PENDING); } catch (e) { /* ignore */ }
    if (S.settings.bgName === p.name) saveSettings();   // (chosen again since, online: that was written already)
  }
  async function selectBackground(name) {
    const rec = name ? S.backgrounds.get(name) : null, tok = S.bgTok = (S.bgTok || 0) + 1;
    S.settings.bgName = rec ? name : '';
    try { if (editable()) localStorage.removeItem(BG_PENDING); else localStorage.setItem(BG_PENDING, JSON.stringify({ name: S.settings.bgName })); } catch (e) { /* ignore */ }
    markBackground();                       // the tab shows the choice at once; only the two items change
    let img = '';
    try { img = await bgFull(rec); } catch (e) { /* unreadable: no picture */ }
    if (tok !== S.bgTok) return;            // another one was chosen meanwhile
    S.settings.bgImage = img; S.bgStamp = bgStamp(rec);
    S.settings.bgVideo = rec && rec.video ? rec.url || '' : '';
    saveSettings(); applySettings();
  }
  function markBackground() {
    for (const it of $$('#bgGrid .bg-item')) {
      const on = it.dataset.name === S.settings.bgName, chk = it.querySelector('.chk');
      it.classList.toggle('on', on);
      if (on && !chk) it.insertAdjacentHTML('afterbegin', '<span class="chk">In use</span>');
      else if (!on && chk) chk.remove();
    }
  }

  async function deleteBackgroundItem(name) {
    if (!canEdit()) return;
    if (!(await confirmDelete({ kind: 'background', name: `the background “${name}”` }))) return;
    try { if (inFolder()) await LIB().deleteBackground(name); } catch (e) { toast('Could not delete: ' + e.message, 'warn'); return; }
    await CMStore.del('backgrounds', name);
    const rec = S.backgrounds.get(name);
    S.backgrounds.delete(name);
    if (rec && rec.url) setTimeout(() => URL.revokeObjectURL(rec.url), 60000);
    if (rec && rec.purl) URL.revokeObjectURL(rec.purl);
    renderBackgrounds();
    if (S.settings.bgName === name) selectBackground(null);
  }

  // Library: load new/changed images, drop removed ones.
  async function syncBackgrounds() {
    await S.bgLoaded;   // what this device already has (17.7.1: read in the background at start)
    const list = await LIB().listBackgrounds();
    const names = new Set(list.map(x => x.name));
    let changed = false, got = 0;
    const videos = [];   // moving backgrounds: downloaded afterwards, in the background
    const toGet = list.filter(it => !it.video && !(S.backgrounds.get(it.name) && S.backgrounds.get(it.name).mtime === it.mtime)).length;
    for (const it of list) {
      const have = S.backgrounds.get(it.name);
      if (have && have.mtime === it.mtime) continue;
      if (it.video) { videos.push(it); continue; }
      syncProgress('backgrounds', got++, toGet);
      const bytes = await LIB().readBackground(it.name);
      const rec = await bgRecord(it.name, new Blob([bytes], { type: imgMime(it.name) }), it.mtime);
      if (have && have.purl) URL.revokeObjectURL(have.purl);
      await CMStore.put('backgrounds', rec);
      S.backgrounds.set(it.name, rec); changed = true;
    }
    for (const name of [...S.backgrounds.keys()]) {
      if (names.has(name)) continue;
      const rec = S.backgrounds.get(name);
      if (rec.url) setTimeout(() => URL.revokeObjectURL(rec.url), 60000);
      if (rec.purl) URL.revokeObjectURL(rec.purl);
      await CMStore.del('backgrounds', name); S.backgrounds.delete(name); changed = true;
    }
    if (toGet) syncProgress('backgrounds', toGet, toGet);
    const resolved = await resolveBackground();
    if (changed || resolved) { renderBackgrounds(); applySettings(); }
    syncBackgroundVideos(videos);
  }
  // Turns the chosen background name into the image data. Returns true if it changed.
  async function resolveBackground() {
    const st = S.settings, name = st.bgName;
    if (!name) { if (!st.bgVideo) return false; st.bgVideo = ''; return true; }
    const rec = S.backgrounds.get(name);
    if (!rec && S.folder) return false;   // not downloaded yet
    const vid = rec && rec.video ? rec.url || '' : '', stamp = bgStamp(rec);
    let img = st.bgImage;
    if (stamp !== S.bgStamp || !rec) {    // the picture is read only when the chosen background (or its file) changed
      try { img = await bgFull(rec); } catch (e) { return false; }
      if (st.bgName !== name) return false;   // changed meanwhile
      S.bgStamp = stamp;
    }
    if (img === st.bgImage && vid === (st.bgVideo || '')) return false;
    st.bgImage = img; st.bgVideo = vid;
    CMStore.setKV('settings', { ...st, bgVideo: '' });
    return true;
  }

  function renderBackgrounds() {
    const grid = $('#bgGrid');
    const list = [...S.backgrounds.values()].sort((a, b) => a.id.localeCompare(b.id));
    $('#bgCount').textContent = list.length || '';
    const ro = !editable();   // 1.4.2: read-only: a background can still be chosen; adding and deleting wait
    $('#bgInfo').textContent = list.length ? (ro ? 'Read-only (no connection to the library): click a picture to use it — adding or deleting backgrounds waits until the library can be changed again.'
      : `Click a picture or a moving background (▶) to use it behind all slides.${onSite() ? ' To add one, put the image in church-app/library/Backgrounds and upload the web app.' : ''}`) : '';
    grid.innerHTML = list.length ? list.map(b => `<button class="bg-item ${b.id === S.settings.bgName ? 'on' : ''} ${b.video ? 'is-video' : ''}" data-name="${esc(b.id)}" title="${b.video ? 'Moving background (video)' : ''}">
        ${b.id === S.settings.bgName ? '<span class="chk">In use</span>' : ''}${bgPicture(b) ? `<img src="${bgPicture(b)}" alt="" loading="lazy" decoding="async">` : '<span class="bg-wait">downloading…</span>'}
        ${b.video ? '<span class="bg-mv">▶ Moving</span>' : ''}
        <span class="nm">${esc(b.id.replace(/\.[^.]+$/, ''))}</span>
        ${ro ? '' : '<span class="del" data-del title="Delete">✕</span>'}</button>`).join('')
      : onSite() ? `<div class="empty big">No background images yet.<br><span class="muted">Put JPG or PNG images (1920×1080 is ideal) in <b>church-app/library/Backgrounds</b> and upload the web app again.</span></div>`
      : ro ? '<div class="empty big">No backgrounds yet.<br><span class="muted">They can be added when the library can be changed (' + (S.cloud ? 'with the church password, and online' : cloudMissing() ? 'this website has no library yet' : 'signed in and online') + ').</span></div>'
      : `<div class="empty big">No backgrounds yet.<br><button class="btn primary" data-act="bg-import">Add pictures or videos</button>
         <span class="muted">Pictures: JPG or PNG (large photos are resized to 1920×1080). Moving backgrounds: short MP4 loops, 1080p.</span></div>`;
  }

  /* ================= TV (1.4.2) =================
     Connect (the TV window before) and the screens showing the output are in js/remote-host.js (they use the phone remote's link). */
  // Keep this phone's or tablet's screen on while screens show its output (and in mirror mode), so they keep getting slides.
  async function keepAwake(on) {
    try {
      if (on && !S.wakeLock && 'wakeLock' in navigator && document.visibilityState === 'visible') {
        S.wakeLock = await navigator.wakeLock.request('screen');
        S.wakeLock.addEventListener('release', () => { S.wakeLock = null; });
      } else if (!on && S.wakeLock) { await S.wakeLock.release(); S.wakeLock = null; }
    } catch (e) { /* not allowed; ignore */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (CMRemoteHost.tvCount > 0 || S.mirror || !$('#localOut').hidden)) keepAwake(true); });

  /* ================= Phone remote (host side API) ================= */
  function slidePreview(sl) {
    const c = sl.custom;
    const text = sl.verses ? sl.verses.map(v => v.n + ' ' + v.t).join(' ')
      : c ? (c.layout === 'video' ? '(video)' : (c.layout === 'image' ? '' : [c.heading, c.text].filter(Boolean).join('\n')) || (c.image ? '(picture)' : ''))
      : sl.lines.join('\n');
    return { label: sl.label, part: sl.part || '', text };
  }
  // The slide on the screen now, for a tablet's live monitor (17.5.1). Words only: no pictures or videos travel to the
  // tablet (it shows the slide on black, like the stage window), so a picture or video slide carries just its layout.
  function remoteSlide(sl) {
    if (!sl || !sl.custom) return sl || null;
    const c = sl.custom;
    return { label: sl.label, title: sl.title || '', footer: '', custom: { layout: c.layout || 'text', heading: c.heading || '', text: c.text || '', image: '', poster: '', video: '', videoUrl: '' } };
  }
  // How slides look, for the same monitor: the text settings only (never the background or logo pictures).
  function remoteLook() {
    const s = S.settings;
    return { font: s.font, maxFont: s.maxFont, align: s.align, bibleAlign: s.bibleAlign, songValign: s.songValign, uppercase: !!s.uppercase,
      verseNumbers: s.verseNumbers !== false, showFooter: s.showFooter !== false, churchName: churchLabel(s),
      logo: s.logoImage === 'none' ? 'none' : s.logoImage ? 'own' : '', tithes: hasTithes(), compress: bibleCompress.on };
  }
  const remoteApi = {
    churchName: () => churchLabel(S.settings) || 'WorshipLink',
    openStreamHelp: () => openStreamHelp(),   // 1.5.0 (second round): Connect → Stream → Set up streaming…
    toast,
    onClients: () => {},
    // 1.4.2: screens showing this device's output: a phone or tablet presenting must stay awake for them
    onScreens: n => keepAwake(n > 0 || S.mirror || !$('#localOut').hidden),
    // 1.4.2: the output now, for a screen that joins before anything has changed since the start
    outputNow: () => ({ st: outputState(), th: look() }),
    // For the lower-third link (OBS): the live slide without pictures, and the slide style without images.
    lowerThird() {
      const st = noNotes(outputState());
      let slide = st.slide;
      if (slide && slide.custom) {   // pictures stay out — except for a slide shown whole on the stream (17.5): its picture (a video's first frame)
        const c = slide.custom, whole = c.stream === 'slide';
        const pic = whole ? (c.layout === 'video' ? c.poster : c.layout !== 'text' ? c.image : '') : '';
        slide = { ...slide, custom: { ...c, layout: whole && c.layout === 'video' ? 'image' : c.layout, image: pic || '', poster: '', videoUrl: '' } };
      }
      const { bgImage, logoImage, bgVideo, ...theme } = S.settings;
      if (S.streamTest) return { state: S.streamTest, theme, hidden: false };   // 1.5.0 (second round): Set up streaming's test
      return { state: { slide, mode: st.mode }, theme, hidden: !!S.streamHidden };
    },
    snapshot() {
      const L = S.live;
      return {
        mode: L ? S.mode : (S.mode === 'live' ? 'clear' : S.mode),
        live: L ? { ...itemInfo(L.item), type: L.item.type, index: L.index, schedIndex: L.schedIndex, slides: L.slides.map(slidePreview) } : null,
        schedule: S.schedule.map((it, i) => ({ ...itemInfo(it), type: it.type, live: !!(L && L.schedIndex === i) })),
        bibleId: S.bibleId,
        // 17.5: the Function tab, for tablets (the timer's time left as it is now; the tablet counts on from there)
        fn: { msg: { text: S.fn.msg.text, on: S.fn.msg.on }, stageMsg: { text: S.fn.stageMsg.text, on: S.fn.stageMsg.on }, timer: { run: S.fn.timer.run, left: timerOn(S.fn.timer) ? Math.round(timerLeft(S.fn.timer)) : 0, dur: S.fn.timer.dur } },
        // 17.5.1, for a tablet's live monitor: the slide on the screen now, and the text settings (no pictures)
        slide: L ? remoteSlide(L.slides[L.index]) : null,
        look: remoteLook()
      };
    },
    command(op, a) {
      // 1.4.3: a phone's item is checked before it is used (a song, a passage or a presentation, well formed), and so is
      // the mode it asks for: anything else is refused, and the phone is told
      if (!a || typeof a !== 'object') a = {};
      const phoneItem = it => (validItem(it) && ['song', 'bible', 'custom'].includes(it.type) ? it : null);
      if ((op === 'add' || (op === 'goLive' && !(a.schedIndex >= 0))) && !phoneItem(a.item)) throw new Error('That can’t be shown — open it again on the phone');
      if (op === 'next') liveStep(1);
      else if (op === 'prev') liveStep(-1);
      else if (op === 'mode') { if (['black', 'logo', 'clear', 'live'].includes(a.m)) setMode(a.m); }
      else if (op === 'compress') setCompress(!!a.on, 'remote');   // 1.0.0: the phone's Compress button
      else if (op === 'goto' && S.live) {
        // 17.4.2 phones say which item they tapped a slide of: if the screen moved on to something else meanwhile, don't jump
        if (a.title != null && itemInfo(S.live.item).title !== a.title) throw new Error('The screen has changed — tap the slide again');
        showLiveIndex(Math.trunc(+a.index) || 0);
      } else if (op === 'goLive') {
        const item = a.schedIndex >= 0 ? S.schedule[a.schedIndex] : a.item;
        if (!item || isSection(item)) return;
        setPreview(item, a.schedIndex >= 0 ? a.schedIndex : -1);
        goLive(item, Math.trunc(+a.index) || 0, a.schedIndex >= 0 ? a.schedIndex : -1);
      } else if (op === 'add' && a.item) {
        // 17.5.1: the phone or tablet hears when it could not be added (read-only: offline or signed out)
        if (addToSchedule(a.item) < 0) throw new Error('Not added — the schedule can’t be changed on the computer now (' + roWhy() + ')');
      }
      // 17.5: the Function tab and the Background button from a tablet or phone
      else if (op === 'msg') {
        const stage = a.to === 'stage';   // 1.4.2: the Stage's own message
        if (a.on) {
          const t = String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
          if (!t) throw new Error('Type the message first');
          if (stage) showStageMessage(t); else showMessage(t);
        } else if (stage) hideStageMessage(); else hideMessage();
      } else if (op === 'timer') {
        if (a.op === 'start') timerStart(Math.max(1000, Math.min(36e6, +a.ms || 0)));
        else if (a.op === 'pause') timerPause();
        else if (a.op === 'reset') timerReset();
        else if (a.op === 'add') timerAdd(Math.max(-36e5, Math.min(36e5, +a.ms || 0)));
      } else if (op === 'bgRandom') {
        if (!randomBackground()) throw new Error('There aren’t two backgrounds in the library to change between');
      }
    },
    async request(op, a) {
      // first: the song's first line, for the tablet's song list (17.5.1)
      if (op === 'songs') return searchSongs(a.q).slice(0, 80).map(x => ({ id: x.id, title: x.title, artist: x.artist || '', first: ((x.sections[0] && x.sections[0].lines[0]) || '').slice(0, 90) }));
      // 17.5.1: the Scripture history of this computer (newest first), for the tablet's Scripture tab
      if (op === 'history') {
        // (100 entries: the text is cut to 90 characters, so the answer stays one small message — the tablet shows two lines)
        return bibleHistory().map(h => { const t = histText(h); return { item: histItem(h), label: t.label, abbr: t.abbr, text: t.text.slice(0, 90), at: h.at }; });
      }
      if (op === 'item') {
        if (!(a.schedIndex >= 0) && !validItem(a.item)) throw new Error('Item not found');   // 1.4.3
        const item = a.schedIndex >= 0 ? S.schedule[a.schedIndex] : (a.item.type === 'song' && a.item.songId ? songItem(a.item.songId) : a.item);
        if (!item) throw new Error('Item not found');
        return { item, ...itemInfo(item), slides: buildSlides(item).map(slidePreview) };
      }
      // pair: can be shown beside another translation (17.5.1 tablets offer the second translation like the computer)
      if (op === 'bibles') return [...S.bibles.values()].filter(b => bibleInUse(b.id)).map(b => ({ id: b.id, abbr: b.abbr, name: b.name, pair: pairable(b), lang: bibleLang(b.id) })).sort(byAbbr);   // 1.4.2: the ones in use, with their language
      const bible = S.bibles.get(a.bibleId) || currentBible();
      if (!bible) throw new Error('No Bible loaded');
      if (bible._parked) await wakeBible(bible);   // 1.4.0
      if (op === 'books') return bible.books.map(b => ({ n: b.n, name: b.name, chapters: b.chapters.map(c => c.n) }));
      if (op === 'chapter') {
        const book = bible.books.find(b => b.n === +a.book) || bible.books[0];
        const ch = book.chapters.find(c => c.n === +a.chapter) || book.chapters[0];
        return { bibleId: bible.id, abbr: bible.abbr, book: book.n, bookName: book.name, chapter: ch.n, verses: ch.verses };
      }
      if (op === 'ref') {
        const r = CMBible.parseReference(bible, a.q);
        if (r && r.chapter) return { book: r.book.n, chapter: r.chapter.n, from: r.from, to: r.to };
        if (r && r.error) throw new Error(r.error);
        const res = CMBible.search(bible, a.q, 'all', 60);
        return { results: res.results.map(x => ({ book: x.book.n, bookName: x.book.name, chapter: x.chapter.n, verse: x.verse.n, text: x.verse.t })), total: res.total };
      }
      throw new Error('Unknown request ' + op);
    }
  };

  /* ================= Phone / small-tablet layout ================= */
  const isNarrow = () => window.matchMedia('(max-width: 900px)').matches;
  function mobileView(v, force) {
    if (!force && !isNarrow()) return;
    document.body.dataset.mview = v;
    $$('#mNav [data-mview]').forEach(b => b.classList.toggle('on', b.dataset.mview === v));
    if (v === 'live') setTimeout(() => monitor.scale(), 30);
  }
  function bindMobile() {
    document.body.dataset.mview = 'library';
    $$('[data-mview]').forEach(b => b.addEventListener('click', () => mobileView(b.dataset.mview, true)));
    $('#mPrev').onclick = () => liveStep(-1);
    $('#mNext').onclick = () => liveStep(1);
    $('#mBlack').onclick = () => setMode('black');
    window.matchMedia('(max-width: 900px)').addEventListener('change', () => { monitor.scale(); });
  }

  /* ================= Startup ================= */
  // 17.7.4: the version, in the top bar and in Settings (the desktop app also names itself and its system)
  async function showVersion() {
    const v = window.CM_VERSION || '?';
    let where = 'website', title = `WorshipLink ${v} (website)`;
    const d = desk();
    $('#btnDesktop').hidden = !!d;   // 1.0.0: the Desktop app button is for the website only
    if (d) {
      let info = null;
      try { info = await d.info(); } catch (e) { /* older desktop app */ }
      const os = { win32: 'Windows', darwin: 'Mac', linux: 'Linux' }[(info && info.platform) || d.platform] || '';
      where = 'desktop app' + (os ? ' · ' + os : '');
      if (info && info.version && info.version !== v) where += ` ${info.version}`;   // should not happen: both come from one build
      title = `WorshipLink ${v} (${where})`;
    }
    $('#brandVer').textContent = v; $('#brandVer').title = title;
    $('#appVer').textContent = `WorshipLink ${v} · ${where}`;
    if (d && d.siteVersion) { checkDesktopUpdate(); setInterval(checkDesktopUpdate, 3 * 3600 * 1000); }
  }
  // 17.7.5: the desktop app asks the website which version it has (the website is updated first). When the website is
  // newer, a bar under the top bar says so (OK hides it until a still newer version appears), the version at the top
  // left turns orange, and Settings names both. Nothing is installed: the new desktop app is copied in by hand.
  const verNum = s => String(s || '').split('.').map(n => parseInt(n, 10) || 0);
  const newerThan = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  async function checkDesktopUpdate() {
    const gh = !!desk().update && await checkGitHubUpdate(false);   // 0.0.1: from GitHub (the website's version without a repository)
    if (!gh) await checkSiteNewer();
    await checkSiteOlder();
  }
  async function checkSiteNewer() {
    let site = '';
    try { site = await desk().siteVersion(); } catch (e) { return; }   // no internet, or an older website: no message
    const v = window.CM_VERSION, old = !!site && newerThan(site, v);
    $('#brandVer').classList.toggle('old', old);
    if (!old) return;
    const msg = `This desktop app is version ${v}; the website has ${site}.`;
    $('#brandVer').title = `WorshipLink ${v} (desktop app) — ${site} is on the website: update this computer`;
    $('#appVer').textContent += ` — the website has ${site}: update this app`;
    let seen = ''; try { seen = localStorage.getItem('cm-update-ok') || ''; } catch (e) { /* ignore */ }
    if (seen === site) return;
    $('#updateText').innerHTML = `<b>A newer version is available.</b> ${esc(msg)} Install the new desktop app on this computer when convenient (the website’s <b>Desktop app</b> button, or wherever you downloaded WorshipLink) — your library and settings stay.`;
    $('#updateNow').hidden = true; $('#updateOk').textContent = 'OK';
    $('#updateBar').hidden = false;
    $('#updateOk').onclick = () => { $('#updateBar').hidden = true; try { localStorage.setItem('cm-update-ok', site); } catch (e) { /* ignore */ } };
  }
  // 0.0.1: the other way round — this desktop app (updated from GitHub) is newer than the church's own website, which
  // doesn't update itself: a bar with Save the website zip (to upload to Cloudflare; a website from GitHub: Sync fork)
  async function churchSiteVersion() {
    const d = desk();
    try {
      if (S.cloud && S.cloud.site && d.checkSite) return ((await d.checkSite(S.cloud.site)) || {}).version || '';
      return (await d.siteVersion()) || '';
    } catch (e) { return ''; }
  }
  async function checkSiteOlder() {
    const site = await churchSiteVersion(), v = window.CM_VERSION;
    S.siteVer = site; renderUpdateBox();
    if (!site || !newerThan(v, site)) return;
    const key = site + '>' + v;
    if (!$('#updateBar').hidden || lsGet('cm-site-older-later') === key) return;   // (the app's own update comes first)
    $('#updateText').innerHTML = `<b>Your church website has WorshipLink ${esc(site)}</b>; this computer has ${esc(v)}. Update the website too: save its zip and upload it to Cloudflare (a website from GitHub: <b>Sync fork</b> there).`;
    $('#updateNow').hidden = false; $('#updateNow').textContent = 'Save the website zip';
    $('#updateNow').onclick = async () => { try { const p = await desk().siteZip(null); if (p) toast(`Saved: ${p}. Upload it to your Cloudflare Pages project (Create deployment), or update the GitHub repository.`, '', 'sitezip', 15000); } catch (e) { toast('Not saved: ' + jobWhy(e), 'warn'); } };
    $('#updateOk').textContent = 'Later';
    $('#updateOk').onclick = () => { $('#updateBar').hidden = true; lsSet('cm-site-older-later', key); keepNow(); };
    $('#updateBar').hidden = false;
  }

  /* 0.0.1: updates from GitHub (desktop app). The main process asks the latest release of the WorshipLink repository
     (its tag is the version, its notes What's new) and finds this computer's file in it. A newer one: a bar under the
     top bar (Update now… / Later — Later until a still newer one), and Settings → Updates. Update now… says what's new
     and downloads the Windows installer with a progress card (Cancel removes the part made); then WorshipLink closes
     and the installer opens. Mac and Linux: the file opens in the browser. Nothing is installed without a click. */
  const UPD_LATER = 'cm-update-later', UPD_AUTO = 'cm-update-auto';
  // the release notes' lines, without their headings (## What's new) and Markdown marks
  // 1.0.1: a list mark is only one when a space follows it. A line that began in bold kept a star ("*1.0.0 is the first…" in the
  // update bar), and one that began with a version lost its first number ("1.0.1 is…" became "0.1 is…").
  const updLines = t => String(t || '').split(/\r?\n/).filter(l => !/^\s*#/.test(l)).map(l => l.replace(/^\s*([-*•]|\d+\.)\s+/, '').replace(/\*\*|__|`/g, '').trim()).filter(Boolean);
  async function checkGitHubUpdate(manual) {
    const d = desk();
    if (!d || !d.update) return false;
    if (!S.updRepo) { try { S.updRepo = await d.update.repo(); } catch (e) { S.updRepo = { repo: '' }; } }
    if (!manual && lsGet(UPD_AUTO) === 'off') { renderUpdateBox(); return !!S.updRepo.repo; }
    S.updBusy = true; renderUpdateBox();
    let r; try { r = await d.update.check(); } catch (e) { r = { repo: S.updRepo.repo, error: 'GitHub can’t be reached' }; }
    S.updBusy = false; S.update = r; S.updAt = Date.now();
    renderUpdateBox();
    if (!r.repo) return false;
    const newer = !!r.version && newerThan(r.version, window.CM_VERSION);
    $('#brandVer').classList.toggle('old', newer);
    if (newer && (manual || lsGet(UPD_LATER) !== r.version)) showUpdateBar(r);
    else if (!newer) $('#updateBar').hidden = true;
    if (manual && !newer) toast(r.error ? `Updates: ${r.error}.` : `WorshipLink ${window.CM_VERSION} is the newest version.`, r.error ? 'warn' : '', 'upd', 6000);
    return true;
  }
  function showUpdateBar(r) {
    const first = updLines(r.notes)[0] || '';
    $('#updateText').innerHTML = `<b>WorshipLink ${esc(r.version)} is ready.</b> ${esc(first.length > 120 ? first.slice(0, 117) + '…' : first)}`;
    $('#updateNow').hidden = false; $('#updateNow').textContent = 'Update now…'; $('#updateNow').onclick = () => openUpdateDialog(r);
    $('#updateOk').textContent = 'Later';
    $('#updateOk').onclick = () => { $('#updateBar').hidden = true; lsSet(UPD_LATER, r.version); keepNow(); };
    $('#updateBar').hidden = false;
  }
  function renderUpdateBox() {
    const sec = $('#setUpdSec'), box = $('#updBox'), d = desk();
    if (!sec || !d || !d.update) return;
    sec.hidden = false;
    const r = S.update || {}, repo = (S.updRepo && S.updRepo.repo) || r.repo || '', v = window.CM_VERSION;
    const newer = !!r.version && newerThan(r.version, v);
    const os = { win32: 'Windows', darwin: 'Mac', linux: 'Linux' }[d.platform] || '';
    const there = S.updBusy ? 'checking…' : r.error ? esc(r.error) : r.version ? `${esc(r.version)}${r.date ? ' · ' + esc(fmtDate(Date.parse(r.date))) : ''}` : repo ? 'not checked yet' : '—';
    const sv = S.siteVer, svOld = !!sv && newerThan(v, sv);
    box.innerHTML = `<div class="upd-row"><span><b>This computer</b>WorshipLink ${esc(v)}${os ? ' · ' + os : ''}</span><span style="text-align:right"><b>On GitHub</b>${there}</span></div>
      ${sv ? `<p class="hint${svOld ? ' warn' : ''}">The church website has WorshipLink ${esc(sv)}${svOld ? ': older than this computer. Update it: <button type="button" class="fr-link" data-upd="sitezip">Save the website zip</button> and upload it to Cloudflare (or Sync fork on GitHub).' : '.'}</p>` : ''}
      <div class="btn-row">${newer ? '<button type="button" class="btn sm primary" data-upd="now">Update now…</button>' : ''}<button type="button" class="btn sm" data-upd="check"${repo && !S.updBusy ? '' : ' disabled'}>Check now</button></div>
      <label class="check"><input type="checkbox" id="updAuto"${lsGet(UPD_AUTO) === 'off' ? '' : ' checked'}> Check for updates when WorshipLink opens</label>
      ${repo ? `<p class="hint">From <b>github.com/${esc(repo)}</b> → Releases: the latest release, named after the version (for example 1.0.1 or v1.0.1), with this computer's installer in it.</p>`
        : '<p class="hint">No GitHub repository is set for updates yet. Paste the address of the WorshipLink repository (its releases hold the installers):</p>'}
      <div class="upd-repo${repo ? ' x-expert' : ''}"><input id="updRepo" type="text" placeholder="github.com/yourname/worshiplink" autocomplete="off" spellcheck="false" value="${esc(repo)}"><button type="button" class="btn sm" data-upd="repo">Save</button></div>`;
  }
  function openUpdateDialog(r) {
    if (!r || !r.version) return;
    const d = desk(), mb = r.asset && r.asset.size ? ` (${fmtSize(r.asset.size)})` : '';   // (1.0.0: as the download's card counts it)
    const lines = updLines(r.notes).slice(0, 8), on = typeof OUTS !== 'undefined' && OUTS.some(isOpenFor);
    $('#updTitle').textContent = `Update to WorshipLink ${r.version}`;
    $('#updBody').innerHTML = (r.canInstall ? `<p>WorshipLink downloads the Windows installer from GitHub${mb}, closes, and the installer opens. <b>The library, settings and screens stay as they are.</b></p>`
        : r.asset ? `<p>The installer for this computer opens in the browser, from GitHub${mb}: install it as the first time. <b>The library, settings and screens stay as they are.</b></p>`
        : '<p>This release has no installer for this computer yet: its page opens in the browser.</p>')
      + (lines.length ? `<div class="upd-notes"><b>What’s new in ${esc(r.version)}</b><ul>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>` : '')
      + (r.canInstall ? '<p class="warn">Windows may say <i>Windows protected your PC</i>: click <b>More info → Run anyway</b> (the installer isn’t signed).</p>' : '')
      + (on ? '<p class="warn"><b>The screens are on.</b> They close while it installs (about a minute): better after the service.</p>' : '<p class="hint">Not during a service: the screens close while it installs (about a minute).</p>');
    $('#updGo').textContent = r.canInstall ? 'Download and install' : 'Open the download';
    S.updPick = r;
    const dl = $('#updDialog'); if ($('#settingsDialog').open) $('#settingsDialog').close(); if (!dl.open) dl.showModal();
  }
  async function runUpdate(r) {
    const d = desk(); $('#updDialog').close();
    if (!r.canInstall) { window.open(r.asset ? r.asset.url : r.page, '_blank', 'noopener'); return; }
    const job = startJob({ title: `Downloading WorshipLink ${r.version}`, label: 'Update', note: 'WorshipLink keeps working meanwhile.', cancel: () => d.update.cancel() });
    job.set({ bytes: 0, totalBytes: (r.asset && r.asset.size) || 0, detail: '' });
    const off = d.update.onProgress(p => job.set({ bytes: p.bytes, totalBytes: p.total }));
    try {
      const file = await d.update.download(r.asset);
      job.done('WorshipLink closes now and the installer opens. Finish the installer, and WorshipLink opens again.', { title: `Downloaded WorshipLink ${r.version}`, plain: `WorshipLink ${r.version} downloaded: WorshipLink closes now and the installer opens.`, ms: 8000 });
      setTimeout(() => { d.update.install(file).catch(e => toast('The installer could not be opened: ' + jobWhy(e), 'warn', 'upd', 9000)); }, 2500);
    } catch (e) {
      if (isCancel(e) || job.cancelled || /Cancelled/.test(String(e && e.message))) { job.end(); toast('Update cancelled: nothing was changed.', '', 'upd', 5000); }
      else job.fail(`${jobWhy(e)}. Nothing was changed.`, { title: 'The update didn’t download', retry: () => runUpdate(r), retryLabel: 'Try again' });
    } finally { off(); }
  }
  function bindUpdates() {
    const box = $('#updBox'), dl = $('#updDialog');
    if (box) {
      box.addEventListener('click', async e => {
        const b = e.target.closest('[data-upd]'); if (!b || b.disabled) return;
        const a = b.dataset.upd;
        if (a === 'now') openUpdateDialog(S.update);
        else if (a === 'check') { checkGitHubUpdate(true); checkSiteOlder(); }
        else if (a === 'sitezip') { try { const p = await desk().siteZip(null); if (p) toast(`Saved: ${p}`, '', 'sitezip', 12000); } catch (x) { toast('Not saved: ' + jobWhy(x), 'warn'); } }
        else if (a === 'repo') {
          const v = $('#updRepo').value.trim();
          try { S.updRepo = await desk().update.repo(v); } catch (x) { return; }
          if (v && !S.updRepo.repo) { toast('That isn’t a GitHub repository address: for example github.com/yourname/worshiplink', 'warn', 'upd', 8000); renderUpdateBox(); return; }
          renderUpdateBox(); if (S.updRepo.repo) checkGitHubUpdate(true);
        }
      });
      box.addEventListener('change', e => { if (e.target.id === 'updAuto') lsSet(UPD_AUTO, e.target.checked ? '' : 'off'); });
    }
    if (dl) dl.addEventListener('click', e => { const b = e.target.closest('[data-upd]'); if (!b) return; if (b.dataset.upd === 'close') dl.close(); else if (b.dataset.upd === 'go' && S.updPick) runUpdate(S.updPick); });
  }
  // 1.0.0: the website's Desktop app button (computers only: the desktop app never shows it, and CSS hides it on
  // phones and tablets). The dialog names the file for this computer and how to open it the first time, and opens
  // the church's download link (Settings → Church, shared through settings.json, so it is pasted once).
  // 1.1.0: installers — one file for each kind of computer, named with this website's version (the desktop app to
  // install is the same version as the website)
  const deskFiles = () => {
    const v = window.CM_VERSION || '';
    return { windows: `WorshipLink-Setup-${v}.exe`, apple: `WorshipLink-${v}-Mac-Apple-chip.dmg`, intel: `WorshipLink-${v}-Mac-Intel.dmg`, linux: `worshiplink_${v}_amd64.deb` };
  };
  // A web link, or '' for none; null = not a link (only http and https are opened)
  const cleanLink = s => {
    s = String(s || '').trim();
    if (!s) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;   // pasted without https://
    let u;
    try { u = new URL(s); } catch (e) { return null; }
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || u.href.length > 2000) return null;
    return u.href;
  };
  async function thisComputer() {
    const ua = navigator.userAgent || '', uad = navigator.userAgentData, p = String((uad && uad.platform) || '');
    let os = '';
    if (/Android|iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) os = 'mobile';   // an iPad asks for the Mac website
    else if (/chrom(e|ium) ?os/i.test(p) || /CrOS/.test(ua)) os = 'chromeos';
    else if (/^win/i.test(p) || /Windows/.test(ua)) os = 'windows';
    else if (/^mac/i.test(p) || /Macintosh|Mac OS X/.test(ua)) os = 'mac';
    else if (/linux/i.test(p) || /Linux/.test(ua)) os = 'linux';
    let chip = '';
    if (os === 'mac' && uad && uad.getHighEntropyValues) {   // Chrome and Edge tell an Apple chip ('arm') from Intel ('x86')
      try { const h = await uad.getHighEntropyValues(['architecture']); chip = h.architecture === 'arm' ? 'apple' : h.architecture === 'x86' ? 'intel' : ''; } catch (e) { /* not told */ }
    }
    return { os, chip };
  }
  // 1.4.2: `url` (GitHub) gives a file's own download link: its name is then a link, and the button downloads it
  function deskSteps({ os, chip }, label, url) {
    const F = deskFiles();
    const nm = f => { const u = url && url(f); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${f}</a>` : `<b>${f}</b>`; };
    const get = f => (url && url(f) ? (label ? `Click <b>${label}</b> below: it downloads ${nm(f)}.` : `Download ${nm(f)}.`)
      : label ? `Click <b>${label}</b> below and download <b>${f}</b>.` : `Download <b>${f}</b>.`);
    const both = url && url(F.apple) && url(F.intel);
    const macFile = chip === 'apple' ? `${get(F.apple)} This Mac has an Apple chip (an Intel Mac takes ${nm(F.intel)}).`
      : chip === 'intel' ? `${get(F.intel)} This Mac has an Intel processor (a Mac with an Apple chip takes ${nm(F.apple)}).`
      : `${both ? 'Download' : label ? `Click <b>${label}</b> below and download` : 'Download'} ${nm(F.apple)} for a Mac with an Apple chip (M1 or later), or ${nm(F.intel)} for an Intel Mac. Apple menu → About This Mac shows which.`;
    // 1.1.0: installers (before: an unpacked folder or a single file to keep somewhere)
    const win = `<ol><li>${get(F.windows)} If the browser says it isn’t commonly downloaded, choose <b>Keep</b>.</li>
      <li>Open it. If Windows says “Windows protected your PC”, click <b>More info</b> → <b>Run anyway</b>.</li>
      <li>Choose <b>Only for me</b> (or <b>Anyone who uses this computer</b>: it asks for an administrator), click <b>Next</b>, then <b>Install</b>. <b>WorshipLink Desktop</b> is added to the Start menu and the desktop.</li></ol>
      <p class="hint">A newer version later: open its setup the same way — it replaces this one; the library and settings stay. To remove it: Settings → Apps → WorshipLink Desktop → Uninstall.</p>`;
    const mac = `<ol><li>${macFile}</li><li>Open it, and in the window that opens drag <b>WorshipLink</b> onto <b>Applications</b>. Then eject the WorshipLink disk (in Finder’s sidebar).</li>
      <li>The first time, open WorshipLink from Applications and click <b>Done</b>, then System Settings → Privacy &amp; Security → <b>Open Anyway</b> (macOS 15 and later). On macOS 14 and earlier, Control-click the app → <b>Open</b>.</li></ol>
      <p class="hint">Needs macOS 13 Ventura or later. A newer version later: drag it onto Applications the same way and choose <b>Replace</b>.</p>`;
    const linux = `<ol><li>${get(F.linux)}</li><li>Install it: open it with the software installer (Ubuntu: right-click → <b>Open With</b> → <b>App Center</b>, then <b>Install</b>), or in a terminal in the download folder: <code>sudo apt install ./${F.linux}</code></li>
      <li>Open <b>WorshipLink Desktop</b> from the applications menu.</li></ol>
      <p class="hint">For Ubuntu, Linux Mint, Debian and the other Linux systems that install .deb packages.</p>`;
    if (os === 'windows') return { head: 'For this computer (Windows)', html: win };
    if (os === 'mac') return { head: 'For this Mac', html: mac };
    if (os === 'linux') return { head: 'For this computer (Linux)', html: linux };
    const fl = f => (url && url(f) ? nm(f) : f);
    const other = `<ul><li><b>Windows:</b> ${fl(F.windows)}. Open it and click Install; the first time, “Windows protected your PC” → More info → Run anyway.</li>
      <li><b>Mac:</b> ${fl(F.apple)} (M1 or later) or ${fl(F.intel)}. Open it and drag WorshipLink onto Applications; the first time, System Settings → Privacy &amp; Security → Open Anyway.</li>
      <li><b>Linux:</b> ${fl(F.linux)} (Ubuntu, Linux Mint, Debian…). Install it with the software installer, or <code>sudo apt install ./${F.linux}</code>.</li></ul>`;
    if (os === 'chromeos' || os === 'mobile') {
      const what = os === 'chromeos' ? 'A Chromebook' : 'A phone or tablet';
      return { head: 'This device', html: `<p>${what} uses this website: the desktop app is for Windows, Mac and Linux computers.</p>${other}` };
    }
    return { head: 'Which file', html: other };
  }
  // 1.3.0: the download link is set once in the website's js/config.js (desktopLink); a link saved in Settings by an
  // earlier version (settings.json) still counts when config.js has none
  // 0.0.1: without one, WorshipLink's own releases on GitHub (where the desktop apps take their updates: main.js UPDATE_REPO)
  const DESKTOP_REPO = 'https://github.com/cncilnim-rgb/WorshipLink';
  const deskLink = () => cleanLink((window.CM_CONFIG || {}).desktopLink) || cleanLink(S.settings.desktopLink) || DESKTOP_REPO;
  /* 1.4.2: desktopLink can be a GitHub repository (github.com/owner/name): each computer then downloads its own file
     straight from the release named after this website's version (tag v1.0.1 or, since 1.0.1, 1.0.1 without the v) — the desktop app of the same version.
     GitHub is asked once which files that release has; when it has no such release (or not this computer's file),
     the button opens the releases page instead. If GitHub can't be asked (offline, or its limit of 60 questions an
     hour for one network), the files' usual links are used. */
  const ghRepo = link => { const m = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(link || ''); return m && !/^(orgs|settings|marketplace|topics|features)$/i.test(m[1]) ? { owner: m[1], repo: m[2] } : null; };
  const ghReleases = new Map();
  function ghRelease(gh, tag) {
    const key = `${gh.owner}/${gh.repo}@${tag}`.toLowerCase();
    if (ghReleases.has(key)) return ghReleases.get(key);
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 6000);
    const ask = fetch(`https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/releases/tags/${encodeURIComponent(tag)}`, { signal: ctrl.signal, cache: 'no-store' })
      .then(async res => (res.ok ? { found: true, assets: ((await res.json()).assets || []).map(a => ({ name: a.name, url: a.browser_download_url })) }
        : res.status === 404 ? { found: false } : null))
      .catch(() => null)
      .then(r => { clearTimeout(timer); if (!r) ghReleases.delete(key); return r; });   // not known: asked again next time
    ghReleases.set(key, ask);
    return ask;
  }
  let deskTarget = '';   // what the dialog's button opens (a file's own link, a releases page or the download link)
  async function openDesktopDialog() {
    const link = deskLink(), gh = ghRepo(link), comp = await thisComputer(), v = window.CM_VERSION || '', F = deskFiles();
    let host = '';
    try { host = link ? new URL(link).hostname : ''; } catch (e) { /* none */ }
    let label = !link ? '' : /\/folders\//.test(link) ? 'Open download folder' : 'Open download link', url = null, note = '';
    deskTarget = link;
    if (gh) {
      const base = `https://github.com/${gh.owner}/${gh.repo}/releases`;
      // 1.0.1: a release named 1.0.1 is found as well as v1.0.1 (the desktop app's own update check always took either;
      // this window only looked for the "v", and told a church whose release had no "v" that it wasn't on GitHub yet)
      let tag = 'v' + v, rel = await ghRelease(gh, tag), unsure = false;
      if (rel && !rel.found && v) {
        const plain = await ghRelease(gh, v);
        if (plain && plain.found) { rel = plain; tag = v; } else if (!plain) unsure = true;
      }
      const mine = comp.os === 'windows' ? F.windows : comp.os === 'linux' ? F.linux : comp.os === 'mac' && comp.chip ? F[comp.chip] : '';
      if (rel && !rel.found) {
        label = 'Open GitHub releases'; deskTarget = base;
        note = unsure ? `GitHub couldn’t be asked about version ${esc(v)} just now: the button opens the releases page. `
          : `Version ${esc(v)} isn’t on GitHub yet (no release named <b>${esc(v)}</b> or <b>v${esc(v)}</b> in ${esc(gh.owner + '/' + gh.repo)}): the button opens the releases page. `;
      } else {
        // the release's own list (GitHub said), or the newest release's link of each file (GitHub couldn't be asked:
        // 1.0.1, that link works whatever the release is named; it was the "v" name's link)
        url = rel ? f => (rel.assets.find(a => a.name === f) || {}).url || '' : f => `${base}/latest/download/${f}`;
        if (!rel) tag = '';
        const mineUrl = mine && url(mine);
        label = mineUrl ? (comp.os === 'windows' ? 'Download for Windows' : comp.os === 'linux' ? 'Download for Linux' : comp.chip === 'apple' ? 'Download for Mac (Apple chip)' : 'Download for Mac (Intel)')
          : 'Open the download page';
        deskTarget = mineUrl || (tag ? `${base}/tag/${tag}` : `${base}/latest`);
        note = `From GitHub: <b>${esc(gh.owner + '/' + gh.repo)}</b>, ${tag ? 'release ' + esc(tag) : 'the newest release'}. `;
      }
    }
    const steps = deskSteps(comp, label, url);
    $('#deskForHead').textContent = steps.head;
    $('#deskFor').innerHTML = steps.html;
    $('#deskNoLink').hidden = !!link;
    $('#deskOpen').hidden = !link;
    $('#deskOpenText').textContent = label || 'Open download folder';
    $('#deskOpen').title = link ? `Opens ${gh ? 'github.com' : host} in a new tab` : '';
    $('#deskNote').innerHTML = note + (/(^|\.)(drive|docs)\.google\.com$/.test(host) ? 'Google Drive may say the file is too large to scan for viruses: click <b>Download anyway</b>. ' : '') +
      `This website is version ${esc(v)}: use the desktop app of the same version. It tells you itself when there is a newer one.`;
    if (!$('#desktopDialog').open) $('#desktopDialog').showModal();
  }
  /* ================= 1.5.0 (second round): Standard and Expert mode =================
     Chosen per computer (Settings → Mode on this computer). Standard leaves out what most weeks don't need: the parts
     marked x-expert in index.html (Fullscreen here, Share screen, Desktop app, Export all, CCLI report, the schedule's
     Export and Import, the Activate screen panel's More settings, Settings' Keyboard shortcuts, Slide style, Bible,
     Tithes and Data) and, in Settings → Library, Switch to Offline and the Google setup form (the sync wizard stays).
     A new computer starts in Standard; one that used WorshipLink before 1.5.0 starts in Expert, so nothing it had goes
     missing. Switching changes nothing else. */
  const UI_KEY = 'cm-ui-mode';
  const uiMode = () => (lsGet(UI_KEY) === 'expert' ? 'expert' : 'standard');
  const expert = () => uiMode() === 'expert';
  function applyUiMode() {
    const ex = expert();
    document.body.classList.toggle('ui-standard', !ex);
    document.body.classList.toggle('ui-expert', ex);
    $$('[data-ui-mode]').forEach(b => { const on = b.dataset.uiMode === uiMode(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }
  function setUiMode(m) {
    lsSet(UI_KEY, m === 'expert' ? 'expert' : 'standard');
    applyUiMode();
    renderFolderStatus();
    if (!$('#screenPop').hidden) { placePop(); renderPop(true); }
    if (!S.preview) renderPreview();   // the first steps list says how to reach the screens
    toast(expert() ? 'Expert mode on this computer: every tool shows.' : 'Standard mode on this computer: what most weeks need.', '', 'uimode', 4000);
  }
  // The first start of 1.5.0 on this computer: Standard for a new one, Expert where WorshipLink was used before (and
  // there the first steps list isn't needed either). The desktop app may be given one (CP_UI_MODE, for a computer set
  // up by someone else).
  function decideUiMode(usedBefore, given) {
    if (!lsGet(UI_KEY)) {
      lsSet(UI_KEY, given === 'expert' || given === 'standard' ? given : usedBefore ? 'expert' : 'standard');
      if (usedBefore && !lsGet(FR_KEY)) lsSet(FR_KEY, 'done');
    }
    applyUiMode();
  }
  // Standard mode has no Fullscreen here button: with only this computer's screen, Activate screen shows the slides full
  // screen here instead (Esc leaves). The website knows at once (screen.isExtended, Chrome and Edge); the desktop app asks.
  async function singleScreen() {
    if (desk()) { try { const r = await desk().displays(); S.nScreens = (r.displays || []).length; } catch (e) { return false; } return S.nScreens === 1; }
    return window.screen && window.screen.isExtended === false;
  }

  /* ================= 1.5.0 (second round): the first steps list =================
     In the empty Preview, on computers, until it is hidden or done: 1 Songs and Bibles, 2 Your screens, 3 Phones and
     TVs (optional). Each ticks itself off: the first when the library has songs and Bibles, the second once one of the
     screens has been on (or Fullscreen here), the third once Connect has been opened. Hide this list hides it on this
     computer; Help → First steps shows it again (the storage event below). */
  const FR_KEY = 'cm-firstrun';   // '' shown · 'hidden' · 'done'
  const frStep = k => lsGet('cm-fr-' + k) === '1';
  function frMark(k) {
    if (frStep(k)) return;
    lsSet('cm-fr-' + k, '1');
    if (!S.preview && $('#slideGrid')) renderPreview();
  }
  const frWanted = () => !lsGet(FR_KEY) && !CMLocal.handheld && !matchMedia('(max-width: 900px), (pointer: coarse)').matches;
  function firstRunHTML() {
    if (!frWanted()) return '';
    const nS = S.songs.length, nB = S.bibles.size;
    const s1 = nS > 0 && nB > 0, s2 = frStep('screens') || OUTS.some(isOpenFor), s3 = frStep('connect');
    const signIn = !desk() && !s1 && googleReady() && !(S.folder && S.folder.status === 'connected');   // the website: the library comes with the sign-in
    const all = s1 && s2 && s3, now = !s1 ? 1 : !s2 ? 2 : !s3 ? 3 : 0;
    if (all) lsSet(FR_KEY, 'done');   // shown ticked this once
    const step = (n, done, title, text, btn) => `<div class="fr-step${done ? ' done' : n === now ? ' now' : ''}" data-fr-step="${n}">
        <span class="fr-num" aria-hidden="true">${done ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>' : n}</span>
        <div class="fr-text"><b>${title}</b><p>${text}</p>${btn ? `<div class="btn-row">${btn}</div>` : ''}</div></div>`;
    const b = (act, label, primary) => `<button type="button" class="btn sm${primary ? ' primary' : ''}" data-fr="${act}">${label}</button>`;
    const one = !expert() ? ' No projector yet? Then Activate screen shows the slides full screen on this screen (Esc leaves).' : '';
    const sync = !desk() || (S.cloud && !offlineMode()) ? ''   // 1.5.0: (on Cloudflare: synced already)
      : offlineMode() && (cloudSaved() || googleReady()) ? `Back to the church’s library in ${cloudSaved() ? 'Cloudflare' : 'Google Drive'}? <button type="button" class="fr-link" data-fr="online">Switch to Online…</button>`
      : !googleReady() ? 'One library on several computers? <button type="button" class="fr-link" data-fr="sync">Set up syncing…</button>' : '';
    return `<div class="first-run${all ? ' all' : ''}" id="firstRun" role="region" aria-labelledby="frTitle">
      <h3 id="frTitle">Welcome to WorshipLink</h3>
      <p class="fr-lead">${all ? 'All three are done. This list won’t show again; Help → First steps has it.' : 'Three steps to your first Sunday. Each one ticks itself off when it’s done.'}</p>
      ${step(1, s1, 'Songs and Bibles', s1 ? `<span class="ok">Done: ${nS} ${nS === 1 ? 'song' : 'songs'} and ${nB} ${nB === 1 ? 'Bible' : 'Bibles'}.</span>`
        : signIn ? (S.cloud ? 'Enter the church password: the library comes down to this computer.' : 'Sign in with the church’s Google account: the library comes down to this computer.')   // 1.0.2: a closed library on Cloudflare
        : 'Bring in the songs you have (CCLI SongSelect, EasyWorship, ProPresenter, OpenLP, plain text…), or type one in with <b>New song</b>.', signIn ? b('signin', S.cloud ? 'Enter password' : 'Sign in to Google', true) : s1 ? '' : b('import', 'Import songs…', now === 1))}
      ${step(2, s2, 'Your screens', s2 ? '<span class="ok">Done.</span> <b>Activate screen ▾</b> chooses which screen shows what.'
        : 'Plug in the projector, then click <b>Activate screen</b>. The slides go full screen on it.' + one, s2 ? '' : b('screens', 'Activate screen', now === 2))}
      ${step(3, s3, 'Phones and TVs <span class="fr-opt">(optional)</span>', s3 ? '<span class="ok">Done.</span> Connect’s one QR code joins every phone, tablet and TV.'
        : 'Scan one QR code with a phone for the remote, or open it on a TV.', s3 ? '' : b('connect', 'Open Connect', now === 3))}
      <div class="fr-foot"><span>${sync}</span><span class="fr-hide">${all ? b('close', 'Close') : '<button type="button" class="fr-link" data-fr="hide" title="Help → First steps shows it again">Hide this list</button>'}</span></div>
    </div>`;
  }
  function firstRunAction(a) {
    if (a === 'import') { $('#songImport').click(); }
    else if (a === 'signin') { libSignIn(); }
    else if (a === 'screens') { activateScreens(); }
    else if (a === 'connect') { $('#btnConnect').click(); }
    else if (a === 'sync') { if (desk()) openCloud('choose'); else openSyncWizard(); }
    else if (a === 'online') { openSettingsAt('#folderBox'); }
    else if (a === 'hide' || a === 'close') {
      lsSet(FR_KEY, a === 'hide' ? 'hidden' : 'done');
      renderPreview();
      if (a === 'hide') toast('Hidden. Help → First steps shows it again.', '', 'firstrun', 5000);
    }
  }
  // Help → First steps → Show the list again (help.html, another window of this app on this device)
  function firstRunAgain() {
    lsSet(FR_KEY, '');
    if (S.preview) setPreview(null); else renderPreview();
    try { window.focus(); } catch (e) { /* ignore */ }
  }

  /* ================= 1.5.0 (second round): Set up syncing (desktop app) =================
     The one-time Google setup as seven steps, each ticking itself off: what you need; the website on Cloudflare
     (WorshipLink saves it as a zip, and checks its address); the Google project and Drive; the consent screen; the two
     sign-in clients (the addresses to copy, the three values to paste, each checked as it is pasted); the website again,
     with js/config.js filled in (and checked); then Online. Progress is kept on this computer — not the secret, which
     is saved with the desktop client at step 5 (worshiplink-config.json, as the Google setup form does). A computer
     whose church already has the website only pastes its address (step 1). */
  const WIZ_KEY = 'cm-sync-wizard';
  const WIZ_STEPS = ['What you need', 'Put the website online', 'Google project and Drive', 'Consent screen', 'Sign-in clients', 'Update the website', 'Sign in and sync'];
  const GURL = {
    cloudflare: 'https://dash.cloudflare.com/?to=/:account/workers-and-pages',
    project: 'https://console.cloud.google.com/projectcreate',
    drive: 'https://console.cloud.google.com/apis/library/drive.googleapis.com',
    consent: 'https://console.cloud.google.com/auth/overview',
    scopes: 'https://console.cloud.google.com/auth/scopes',
    audience: 'https://console.cloud.google.com/auth/audience',
    clients: 'https://console.cloud.google.com/auth/clients/create'
  };
  const wiz = { step: 1, done: {}, site: '', siteOk: '', webId: '', deskId: '', cfgOk: '', zip: '', zip2: '', busy: '', msg: {} };
  const isClientId = v => /^[\w.-]+\.apps\.googleusercontent\.com$/.test(String(v || '').trim());
  const secretOk = v => /^[\w-]{20,200}$/.test(String(v || '').trim());
  function siteBase(u) {
    let s = String(u || '').trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    try { const x = new URL(s); return x.origin + x.pathname.replace(/[^/]*$/, '').replace(/\/?$/, '/'); } catch (e) { return ''; }
  }
  function wizLoad() {
    try { const v = JSON.parse(lsGet(WIZ_KEY) || '{}'); ['step', 'done', 'site', 'siteOk', 'webId', 'deskId', 'cfgOk'].forEach(k => { if (v[k] !== undefined) wiz[k] = v[k]; }); } catch (e) { /* a new start */ }
    if (!(wiz.step >= 1 && wiz.step <= 7)) wiz.step = 1;
    if (!wiz.done || typeof wiz.done !== 'object') wiz.done = {};
    wiz.busy = ''; wiz.msg = {};
  }
  function wizSave() {
    const { step, done, site, siteOk, webId, deskId, cfgOk } = wiz;
    lsSet(WIZ_KEY, JSON.stringify({ step, done, site, siteOk, webId, deskId, cfgOk }));
  }
  const wizOnline = () => !offlineMode() && !!(S.folder && S.folder.status === 'connected' && !S.folder.offline);
  function wizDone(n) {
    if (n === 2) return !!wiz.siteOk && wiz.siteOk === siteBase(wiz.site);
    if (n === 5) return !!wiz.done[5] && isClientId(wiz.webId) && isClientId(wiz.deskId);
    if (n === 6) return !!wiz.cfgOk && wiz.cfgOk === wiz.webId;
    if (n === 7) return wizOnline() && googleReady();
    return !!wiz.done[n];
  }
  function openSyncWizard() {
    if (!desk()) { openHelp('google-setup'); return; }
    wizLoad();
    const sd = $('#settingsDialog'); if (sd.open) sd.close();
    renderWizard();
    const d = $('#wizDialog'); if (!d.open) d.showModal();
  }
  function wizSide() {
    const host = u => { try { return new URL(u).host; } catch (e) { return u; } };
    const sub = [
      'The church’s Google account', wizDone(2) ? host(wiz.siteOk) + ' · checked' : 'Cloudflare, free', wizDone(3) ? 'Done' : 'Google Cloud, free', wizDone(4) ? 'Published' : 'What the sign-in says',
      wizDone(5) ? 'Done' : 'Paste three values', wizDone(6) ? 'The website has it' : 'WorshipLink fills in config.js for you', wizDone(7) ? 'Online' : 'This computer’s library goes up'];
    return WIZ_STEPS.map((t, i) => {
      const n = i + 1, done = wizDone(n), now = n === wiz.step;
      return `<button type="button" class="wiz-step${done ? ' done' : ''}${now ? ' now' : ''}" data-w="go" data-n="${n}"${now ? ' aria-current="step"' : ''}>
        <span class="wiz-dot" aria-hidden="true">${done && !now ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>' : n}</span>
        <span><b>${t}</b><small>${esc(sub[i])}</small></span></button>`;
    }).join('');
  }
  const wLink = (u, label) => `<button type="button" class="btn sm" data-w="open" data-u="${esc(u)}">${label || 'Open Google’s page'} <span aria-hidden="true">↗</span></button>`;
  const wMsg = k => (wiz.msg[k] ? `<p class="wiz-msg ${wiz.msg[k].ok ? 'ok' : 'bad'}">${wiz.msg[k].html}</p>` : '');
  function wizBody() {
    const n = wiz.step, base = siteBase(wiz.site), origin = base ? new URL(base).origin : '';
    const tick = (k, label) => `<label class="check wiz-tick"><input type="checkbox" data-w="tick" data-n="${k}"${wiz.done[k] ? ' checked' : ''}> ${label}</label>`;
    if (n === 1) return `<h3>1 · What you need</h3>
      <p class="wiz-lead">Syncing shares one library between several computers, phones and tablets through the church’s Google Drive. It is free, it’s done once, and it takes about 30 minutes. Each step ticks itself off, and your progress is kept: close this and come back any time.</p>
      <div class="wiz-card"><ul class="wiz-list">
        <li><b>The church’s Google account</b>: a Gmail or Google Workspace account that will hold the library. Use it for every Google step.</li>
        <li><b>A free Cloudflare account</b> (cloudflare.com), for the church’s WorshipLink website: phones, tablets and other computers use it.</li>
        <li>This computer, with the internet.</li></ul></div>
      <div class="wiz-card"><b>Already done on another computer?</b>
        <p class="hint">Paste the church’s WorshipLink website address: this computer reads the Google setting from it, and goes straight to the last step.</p>
        <div class="wiz-row"><input type="url" id="wizUseSite" placeholder="https://worshiplink.pages.dev" autocomplete="off" spellcheck="false" value="${esc(wiz.done[1] ? '' : wiz.site)}"><button type="button" class="btn sm" data-w="use"${wiz.busy ? ' disabled' : ''}>Use it</button></div>${wMsg('use')}</div>`;
    if (n === 2) return `<h3>2 · Put the website online</h3>
      <p class="wiz-lead">The website lets phones, tablets and other computers use the library, and gives Google an address to sign in to. WorshipLink saves it as a zip; Cloudflare Pages puts it online for free.</p>
      <ol class="wiz-ol">
        <li><button type="button" class="btn sm primary" data-w="zip"${wiz.busy ? ' disabled' : ''}>Save the website zip</button> <span class="hint">“WorshipLink website.zip” goes to Downloads.</span>${wiz.zip ? `<p class="wiz-msg ok">✓ Saved: ${esc(wiz.zip)} <button type="button" class="fr-link" data-w="show" data-p="${esc(wiz.zip)}">Show in folder</button></p>` : ''}${wMsg('zip')}</li>
        <li>Sign in to Cloudflare: <b>Workers &amp; Pages → Create application</b>, then the link to <b>Pages</b> (Get started), and upload your files (drag and drop). Name the project (for example <b>worshiplink</b>), drop the zip in, and deploy it. Make it a <b>Pages</b> project: a Worker made from static files works for Google Drive, but can't keep the library on Cloudflare later. ${wLink(GURL.cloudflare, 'Open Cloudflare')}</li>
        <li>Paste the address Cloudflare gives it:
          <div class="wiz-row"><input type="url" id="wizSite" placeholder="https://worshiplink.pages.dev" autocomplete="off" spellcheck="false" value="${esc(wiz.site)}"><button type="button" class="btn sm" data-w="check"${wiz.busy ? ' disabled' : ''}>Check</button></div>${wMsg('check')}${wizDone(2) && !wiz.msg.check ? `<p class="wiz-msg ok">✓ WorshipLink answers at ${esc(wiz.siteOk)}</p>` : ''}</li></ol>`;
    if (n === 3) return `<h3>3 · Google project and Drive</h3>
      <p class="wiz-lead">In Google Cloud, make a project for WorshipLink and turn on Google Drive. Sign in with the church’s Google account.</p>
      <ol class="wiz-ol">
        <li>New project: name it <b>WorshipLink</b> → <b>Create</b>, and make sure it is the one chosen at the top of the page. ${wLink(GURL.project, 'Open Google Cloud')}</li>
        <li>Google Drive API: <b>Enable</b>. ${wLink(GURL.drive, 'Turn on Google Drive')}</li></ol>
      ${tick(3, 'Done: the WorshipLink project is made and Google Drive is on')}`;
    if (n === 4) return `<h3>4 · Consent screen</h3>
      <p class="wiz-lead">What Google shows when someone signs in, and the one permission WorshipLink asks for.</p>
      <ol class="wiz-ol">
        <li><b>Get started</b> → App name <b>WorshipLink</b>, support email: the church account → <b>Next</b> → Audience: <b>External</b> → <b>Next</b> → Contact: the church account → <b>Next</b> → tick the agreement → <b>Create</b>. ${wLink(GURL.consent)}</li>
        <li><b>Data Access → Add or remove scopes</b> → tick <b>…/auth/drive.file</b> → <b>Update</b> → <b>Save</b>. WorshipLink then sees only the files it made itself, nothing else in your Drive. ${wLink(GURL.scopes, 'Open Data Access')}</li>
        <li><b>Audience → Publish app → Confirm</b>. It should say <b>In production</b>: while it says Testing, the desktop apps are signed out every 7 days. ${wLink(GURL.audience, 'Open Audience')}</li></ol>
      ${tick(4, 'Done: the consent screen says In production')}`;
    if (n === 5) {
      const row = (label, v) => `<span class="wiz-k">${label}</span><code class="wiz-v">${esc(v || '— the website address, step 2 —')}</code><button type="button" class="btn sm" data-w="copy" data-v="${esc(v)}"${v ? '' : ' disabled'}>Copy</button>`;
      const field = (id, label, v, type) => `<label class="wiz-k" for="${id}">${label}</label><input id="${id}" type="${type || 'text'}" class="mono" autocomplete="off" spellcheck="false" value="${esc(v || '')}"><span class="wiz-chk" id="${id}Chk"></span>`;
      return `<h3>5 · Sign-in clients</h3>
      <p class="wiz-lead">In Google Cloud, make two clients with the church’s account, then paste what Google shows.</p>
      <div class="wiz-card"><div class="wiz-card-h"><b>Website client</b><span class="hint">Web application · name: WorshipLink website</span>${wLink(GURL.clients)}</div>
        <div class="wiz-grid">${row('JavaScript origin', origin)}${row('Redirect URI 1', base)}${row('Redirect URI 2', base ? base + 'index.html' : '')}</div></div>
      <div class="wiz-card"><div class="wiz-card-h"><b>Desktop client</b><span class="hint">Desktop app · name: WorshipLink desktop</span></div>
        <p class="hint">Google shows the secret only once: also click <b>Download JSON</b> there, and keep that file somewhere safe.</p></div>
      <div class="wiz-grid wiz-fields">${field('wizWebId', 'Website client ID', wiz.webId)}${field('wizDeskId', 'Desktop client ID', wiz.deskId)}${field('wizSecret', 'Desktop client secret', '', 'password')}</div>
      <p class="hint">Each value is checked as you paste it: a client ID ends with .apps.googleusercontent.com, a secret starts with GOCSPX-.${wiz.done[5] ? ' The secret is saved on this computer already: paste it again only to change it.' : ''}</p>${wMsg('save')}`;
    }
    if (n === 6) return `<h3>6 · Update the website</h3>
      <p class="wiz-lead">The website needs the two client IDs and the secret in its <b>js/config.js</b>. WorshipLink fills them in for you and saves the website again.</p>
      <ol class="wiz-ol">
        <li><button type="button" class="btn sm primary" data-w="zip2"${wiz.busy ? ' disabled' : ''}>Save the website zip</button> <span class="hint">with your Google setting, to Downloads.</span>${wiz.zip2 ? `<p class="wiz-msg ok">✓ Saved: ${esc(wiz.zip2)} <button type="button" class="fr-link" data-w="show" data-p="${esc(wiz.zip2)}">Show in folder</button></p>` : ''}${wMsg('zip2')}</li>
        <li>In Cloudflare: your project → <b>Create a new deployment</b> → <b>Production</b> → drop the new zip in → <b>Save and Deploy</b>. ${wLink(GURL.cloudflare, 'Open Cloudflare')}</li>
        <li><button type="button" class="btn sm" data-w="check2"${wiz.busy ? ' disabled' : ''}>Check the website</button>${wMsg('check2')}${wizDone(6) && !wiz.msg.check2 ? '<p class="wiz-msg ok">✓ The website has your Google setting.</p>' : ''}</li></ol>
      <p class="hint">Google says new clients can take from 5 minutes to a few hours to work.</p>`;
    const on = wizDone(7);
    return `<h3>7 · Sign in and sync</h3>
      <p class="wiz-lead">${on ? '✓ Online: the library is in Google Drive, and this computer syncs by itself.' : 'This computer goes Online: sign in with the church’s Google account in the browser window that opens. If Google says “Google hasn’t verified this app”, click <b>Continue</b>: it is your church’s own app.'}</p>
      ${on ? '' : `<div class="wiz-card"><p class="hint" style="margin:0">When the library in Google Drive is still empty, this computer’s library goes into it (a safety copy is kept in the library folder first). Other computers get the library from Google Drive: what they changed in Offline mode is replaced.</p>
        <div class="btn-row"><button type="button" class="btn primary" data-w="online"${wiz.busy || !googleReady() ? ' disabled' : ''}>${offlineMode() ? 'Switch to Online…' : 'Sign in with Google'}</button></div>${googleReady() ? '' : '<p class="wiz-msg bad">Step 5 isn’t done yet: this computer has no desktop client.</p>'}</div>`}
      <div class="wiz-card"><b>The other computers, phones and tablets</b><ul class="wiz-list">
        <li>Other computers: install WorshipLink, open <b>Set up syncing…</b> and paste the website address under <b>Already done on another computer?</b></li>
        <li>Phones, tablets and other browsers: open ${wiz.siteOk ? `<b>${esc(wiz.siteOk)}</b>` : 'the website'} and click <b>Sign in to Google</b> (the church account).</li></ul></div>`;
  }
  function renderWizard() {
    const d = $('#wizDialog'); if (!d) return;
    $('#wizSide').innerHTML = wizSide();
    $('#wizBody').innerHTML = wizBody();
    $('#wizCount').textContent = `Step ${wiz.step} of 7`;
    $('#wizBack').hidden = wiz.step === 1;
    const next = $('#wizNext');
    next.textContent = wiz.step === 7 ? 'Close' : 'Next: ' + ['put the website online', 'Google project and Drive', 'the consent screen', 'the sign-in clients', 'update the website', 'sign in and sync'][wiz.step - 1];
    next.disabled = wiz.step < 7 && !wizCanGo();
    if (wiz.step === 5) wizCheckFields();
  }
  function wizCanGo() {
    const n = wiz.step;
    if (n === 1) return true;
    if (n === 5) return wizFieldsOk();   // (a setup saved before, left as it is, passes: the secret needn't be pasted again)
    return wizDone(n);
  }
  function wizFieldsOk() {
    const w = $('#wizWebId'), dk = $('#wizDeskId'), sc = $('#wizSecret');
    if (!w) return false;
    const secret = sc.value.trim();
    return isClientId(w.value) && isClientId(dk.value) && w.value.trim() !== dk.value.trim() && (secretOk(secret) || (!secret && wiz.done[5] && dk.value.trim() === wiz.deskId));
  }
  function wizCheckFields() {
    const mark = (id, okText, bad) => { const el = $('#' + id + 'Chk'), v = $('#' + id).value.trim(); el.className = 'wiz-chk' + (v ? (bad ? ' bad' : ' ok') : ''); el.textContent = !v ? '' : bad ? bad : okText; };
    const w = $('#wizWebId').value.trim(), dk = $('#wizDeskId').value.trim(), sc = $('#wizSecret').value.trim();
    mark('wizWebId', '✓ Looks right', w && !isClientId(w) ? 'Ends with .apps.googleusercontent.com' : '');
    mark('wizDeskId', '✓ Looks right', dk && !isClientId(dk) ? 'Ends with .apps.googleusercontent.com' : dk && dk === w ? 'This is the website client’s ID' : '');
    mark('wizSecret', /^GOCSPX-/.test(sc) ? '✓ Looks right' : '✓ Check it', sc && !secretOk(sc) ? 'Starts with GOCSPX-' : '');
    $('#wizNext').disabled = !wizFieldsOk();
  }
  const wizErr = e => String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  async function wizAction(a, el) {
    const n = wiz.step;
    if (a === 'go') { wiz.step = +el.dataset.n; wiz.msg = {}; wizSave(); renderWizard(); return; }
    if (a === 'open') { window.open(el.dataset.u, '_blank', 'noopener'); return; }
    if (a === 'copy') { navigator.clipboard.writeText(el.dataset.v).then(() => toast('Copied: ' + el.dataset.v, '', 'wizcopy', 3000), () => toast('Copy failed: ' + el.dataset.v, 'warn')); return; }
    if (a === 'show') { desk().showFile(el.dataset.p); return; }
    if (a === 'tick') { wiz.done[+el.dataset.n] = el.checked; wizSave(); renderWizard(); return; }
    if (wiz.busy) return;
    const typed = { site: $('#wizSite') ? $('#wizSite').value : '', use: $('#wizUseSite') ? $('#wizUseSite').value : '' };   // (before it is drawn again)
    wiz.busy = a; wiz.msg = {}; renderWizard();
    try {
      if (a === 'zip' || a === 'zip2') {
        const p = await desk().siteZip(a === 'zip2' ? { googleClientId: wiz.webId, googleDesktopClientId: wiz.deskId, secretFromConfig: true } : null);
        wiz[a] = p;
      } else if (a === 'check') {
        const site = siteBase(typed.site);
        if (!site) throw new Error('Paste the website’s address, for example https://worshiplink.pages.dev');
        wiz.site = site;
        const r = await desk().checkSite(site);
        if (!r.version) throw new Error(`No WorshipLink website answers at ${site}${r.error ? ' (' + r.error + ')' : ''}. Check the address, and that the deployment has finished.`);
        wiz.siteOk = site; wiz.msg.check = { ok: true, html: `✓ WorshipLink ${esc(r.version)} answers at ${esc(site)}` };
      } else if (a === 'check2') {
        const r = await desk().checkSite(wiz.siteOk || siteBase(wiz.site));
        if (!r.version) throw new Error('The website doesn’t answer: check the internet, then try again.');
        if (r.webId !== wiz.webId || r.deskId !== wiz.deskId) throw new Error('The website still has the old js/config.js: upload the new zip (step 2 above), wait a minute, and check again.');
        wiz.cfgOk = wiz.webId; wiz.msg.check2 = { ok: true, html: '✓ The website has your Google setting.' };
      } else if (a === 'use') {
        const site = siteBase(typed.use);
        if (!site) throw new Error('Paste the website’s address, for example https://worshiplink.pages.dev');
        const r = await desk().saveGoogleConfig('', '', site);
        S.deskCfg = r; window.CM_CONFIG = window.CM_CONFIG || {}; if (r.siteUrl) window.CM_CONFIG.siteUrl = r.siteUrl;
        if (!r.hasClient) throw new Error(`The website at ${site} has no Google setting yet. Finish the steps on the computer that started them, or go through them here.`);
        wiz.site = wiz.siteOk = site; [1, 2, 3, 4, 5].forEach(k => { wiz.done[k] = true; });
        const c = await desk().checkSite(site).catch(() => ({}));
        if (c.webId) { wiz.webId = c.webId; wiz.deskId = c.deskId || ''; wiz.cfgOk = c.webId; }
        wiz.step = 7; renderFolderStatus(); renderSongs();
      } else if (a === 'online') {
        wiz.busy = ''; renderWizard();
        $('#wizDialog').close();
        if (offlineMode()) await goOnline(); else await libSignIn();   // (each says how it went)
        return;
      }
      wizSave();
    } catch (e) { wiz.msg[a === 'zip2' ? 'zip2' : a] = { ok: false, html: esc(wizErr(e)) }; }
    finally { wiz.busy = ''; if ($('#wizDialog').open) renderWizard(); }
  }
  function bindWizard() {
    const d = $('#wizDialog');
    d.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b && b.dataset.w !== 'tick') wizAction(b.dataset.w, b); });
    d.addEventListener('change', e => { const b = e.target.closest('[data-w="tick"]'); if (b) wizAction('tick', b); });
    d.addEventListener('input', e => { if (wiz.step === 5 && /^wiz(WebId|DeskId|Secret)$/.test(e.target.id)) wizCheckFields(); });
    d.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'wizSite') { e.preventDefault(); wizAction('check', e.target); } else if (e.key === 'Enter' && e.target.id === 'wizUseSite') { e.preventDefault(); wizAction('use', e.target); } });
    $('#wizNext').onclick = wizNext;
    $('#wizBack').onclick = () => { wiz.step = Math.max(1, wiz.step - 1); wiz.msg = {}; wizSave(); renderWizard(); };
  }
  async function wizNext() {
    const n = wiz.step;
    if (n === 7) { $('#wizDialog').close(); return; }
    if (n === 1) wiz.done[1] = true;
    if (n === 5) {   // the desktop client is saved on this computer now (as Settings → Library's form does)
      const w = $('#wizWebId').value.trim(), dk = $('#wizDeskId').value.trim(), sc = $('#wizSecret').value.trim();
      if (sc || dk !== wiz.deskId) {
        try {
          const r = await desk().saveGoogleConfig(dk, sc, wiz.siteOk || siteBase(wiz.site) || undefined);
          S.deskCfg = r; renderFolderStatus(); renderSongs();
          if (r.siteUrl) { window.CM_CONFIG = window.CM_CONFIG || {}; window.CM_CONFIG.siteUrl = r.siteUrl; }
        } catch (e) { wiz.msg.save = { ok: false, html: esc(wizErr(e)) }; renderWizard(); return; }
      }
      if (w !== wiz.webId) wiz.cfgOk = '';
      wiz.webId = w; wiz.deskId = dk; wiz.done[5] = true;
    }
    wiz.step = Math.min(7, n + 1); wiz.msg = {};
    wizSave(); renderWizard();
  }

  /* ================= 1.5.0 (second round): Set up streaming =================
     Where the stream goes (four choices), then the steps for that choice, each ticking itself off: the camera chosen
     and its picture coming in; the Zoom/OBS window open, or the camera link opened by OBS (a viewer of the stream
     picture: this computer's own, or another one's), or the Stream Screen on (a TV cabled to this computer) or a TV
     through Connect; then a test of the words (8 seconds on the stream only: the projector keeps what it shows). */
  const SH_KEY = 'cm-stream-help';
  const SH_CHOICES = [
    ['zoom', 'Zoom, Teams or Google Meet', 'On this computer'],
    ['obs', 'YouTube or Facebook', 'With OBS on this computer'],
    ['obs2', 'OBS on another computer', 'On the church Wi-Fi or anywhere'],
    ['tv', 'A TV in another room', 'The kids room, the foyer']
  ];
  const sh = { tested: false, timer: 0, copied: '' };
  const shChoice = () => { const v = lsGet(SH_KEY); return SH_CHOICES.some(x => x[0] === v) ? v : 'obs'; };
  function openStreamHelp() {
    if (!$('#screenPop').hidden) closePop();
    if ($('#connectDialog').open) $('#connectDialog').close();
    sh.tested = false; sh.copied = '';
    renderSoundList();
    renderStreamHelp(true);
    const d = $('#streamHelpDialog');
    if (!d.open) d.showModal();
    clearInterval(sh.timer);
    sh.timer = setInterval(() => { if (!d.open) { clearInterval(sh.timer); return; } renderStreamHelp(); }, 1000);
  }
  function streamTest() {
    S.streamTest = { slide: { lines: ['Testing the words on the stream', 'WorshipLink · this goes away in 8 seconds'], title: 'Test' }, mode: 'live' };
    clearTimeout(S.streamTestT);
    S.streamTestT = setTimeout(() => { S.streamTest = null; updateOutputs(); }, 8000);
    updateOutputs();
    sh.tested = true;
  }
  function shSteps() {
    const ch = shChoice(), bg = streamPref.bg, cams = CMCameras.list(), m = /^slot:(\d)$/.exec(streamPref.cam);
    const cur = bg === 'camera' && m ? +m[1] : 0, cam = cur ? cams[cur - 1] : null;
    const viewers = CMCameras.streamViewers ? CMCameras.streamViewers(true) : [];
    const here = viewers.filter(v => v.local), away = viewers.filter(v => !v.local);
    const step = (n, done, title, body) => `<div class="sh-step${done ? ' done' : ''}"><span class="fr-num" aria-hidden="true">${done ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>' : n}</span><div class="sh-text"><b>${title}</b>${body}</div></div>`;
    // 1: the camera (or no camera: green or black, for keying)
    const opts = cams.filter(c => c.type !== 'off' || c.n === cur).map(c => `<option value="slot:${c.n}"${c.n === cur ? ' selected' : ''}>${esc(c.label)} (${esc(c.typeName)})${c.live ? ' · live' : ''}</option>`).join('')
      + `<option value="green"${bg === 'green' ? ' selected' : ''}>No camera: green, for keying in OBS</option><option value="black"${bg === 'black' ? ' selected' : ''}>No camera: black</option>`;
    const camDone = bg !== 'camera' || !!(cam && cam.live);
    const camNote = bg !== 'camera' ? 'No camera: the words go over ' + (bg === 'green' ? 'green' : 'black') + '.'
      : cam && cam.live ? 'The picture is coming in.'
      : cam && cam.type === 'phone' ? 'Waiting for the phone: scan Connect’s code with it and choose <b>Camera</b>.'
      : 'It starts when the stream shows it (the next step).';
    const s1 = step(1, camDone, 'Choose the camera', `<select id="shCam" aria-label="Camera on the stream">${opts}</select><p class="sh-note${camDone ? ' ok' : ''}">${camNote}</p>`);
    const test = n => step(n, sh.tested, 'Check the words', `<p>Shows a test line for 8 seconds, on the stream only: ${ch === 'zoom' ? 'it should appear at the bottom of the Zoom/OBS window' : ch === 'tv' ? 'it should appear on the TV' : 'the lower third should appear in OBS'}.</p><div class="btn-row"><button type="button" class="btn sm" data-sh="test">Show a test slide</button></div>`);
    const copyRow = (kind, label, wait) => `<div class="btn-row"><button type="button" class="btn sm primary" data-sh="copy" data-k="${kind}">${label}</button><span class="sh-wait">${wait}</span></div>`;
    if (ch === 'zoom') {
      const open = CMStream.isOpen();
      return s1 + step(2, open, 'Open the Zoom/OBS window', open ? '<p class="sh-note ok">It is open. Keep it open and not minimised.</p>'
          : '<p>The stream, the camera with the words, in a window of its own. It is silent: Zoom takes the sound from the microphone or your mixer, as usual.</p><div class="btn-row"><button type="button" class="btn sm primary" data-sh="window">Open Zoom/OBS window</button></div>')
        + step(3, false, 'Share it in the meeting', '<p><b>Zoom:</b> Share Screen → the window <b>Zoom/OBS — WorshipLink</b> → Share. <b>Teams:</b> Share → Window. <b>Google Meet:</b> Present now → A window.</p>')
        + test(4);
    }
    if (ch === 'obs' || ch === 'obs2') {
      const local = ch === 'obs', got = local ? here.length > 0 || away.length > 0 : away.length > 0;
      const wait = got ? `<span class="ok">✓ ${local ? 'OBS has it' : 'Connected: ' + esc(away.map(v => v.dev).join(', '))}</span>` : sh.copied ? 'Waiting for OBS to open it…' : '';
      const how = local ? '<p>In OBS: <b>Sources → + → Browser</b>. Paste the link; Width <b>1920</b>, Height <b>1080</b>.</p>'
        : '<p>Send the link to that computer (it holds the PIN, so keep it in the team). There, in OBS: <b>Sources → + → Browser</b>. Paste the link; Width <b>1920</b>, Height <b>1080</b>.</p>';
      const btns = local ? copyRow(desk() ? 'local' : 'internet', 'Copy the camera link', wait)
        : desk() ? copyRow('wifi', 'Copy the link for this network', wait) + `<p class="hint">Not on this computer’s network? <button type="button" class="fr-link" data-sh="copy" data-k="internet">Copy the link for the internet</button> (needs the website).</p>`
        : copyRow('internet', 'Copy the camera link', wait);
      return s1 + step(2, got, local ? 'Add it to OBS' : 'Add it to OBS on that computer', how + btns)
        + test(3)
        + step(4, false, 'Go live in OBS', '<p>Click <b>Start Streaming</b> in OBS. WorshipLink follows your slides from then on; <b>Hide lower third</b> (Activate screen ▾) takes the words off.</p>');
    }
    // a TV in another room: cabled to this computer (the Stream Screen), or a TV or tablet through Connect
    const scr = CMStream.isScreenOpen(), tvOk = scr || away.length > 0;
    const sound = canSinkSound() ? `<label class="sh-sound">Sound on that TV <select id="shSound">${$('#streamSound').innerHTML}</select></label><p class="hint">The camera’s sound (Sound ticked for it in Connect → Cameras), on the Stream Screen only. Off at first: not the church speakers, which would echo.</p>` : '';
    return s1 + step(2, tvOk, 'Put it on the TV', `<p><b>A TV cabled to this computer:</b> give its screen the <b>Stream Screen</b>.</p><div class="btn-row"><button type="button" class="btn sm${scr ? '' : ' primary'}" data-sh="assign">Assign the screen…</button>${scr ? '<span class="ok">✓ The Stream Screen is on</span>' : ''}</div>
        <p><b>A TV with a web browser, or a tablet:</b> scan Connect’s code with it (or open the link) and choose <b>Stream picture</b>.</p><div class="btn-row"><button type="button" class="btn sm" data-sh="connect">Open Connect</button>${away.length ? `<span class="ok">✓ Connected: ${esc(away.map(v => v.dev).join(', '))}</span>` : ''}</div>`)
      + (sound ? step(3, !!streamPref.sound, 'Sound in that room <span class="fr-opt">(optional)</span>', sound) : '')
      + test(sound ? 4 : 3);
  }
  function renderStreamHelp(force) {
    const d = $('#streamHelpDialog');
    if (!d) return;
    const ch = shChoice();
    const left = SH_CHOICES.map(([k, t, s]) => `<label class="sh-choice${k === ch ? ' on' : ''}"><input type="radio" name="shWhere" value="${k}"${k === ch ? ' checked' : ''}><span><b>${t}</b><small>${s}</small></span></label>`).join('');
    const c = SH_CHOICES.find(x => x[0] === ch);
    const lead = { zoom: 'The meeting shares a window: WorshipLink gives it the camera with the words on it.', obs: 'OBS sends the stream; WorshipLink gives it the camera with the words on it.',
      obs2: 'OBS on the other computer sends the stream; WorshipLink gives it the camera with the words on it, over the network.', tv: 'The camera with the words, full screen on a TV in another room.' }[ch];
    const right = `<h3>${c[1]}${ch === 'obs' ? ', with OBS' : ''}</h3><p class="wiz-lead">${lead} Each step ticks itself off.</p>${shSteps()}`;
    const lb = $('#shChoices');
    if (force || lb._h !== left) { lb.innerHTML = left; lb._h = left; }
    const rb = $('#shSteps'), a = document.activeElement;
    if ((force || rb._h !== right) && !(a && a.tagName === 'SELECT' && rb.contains(a))) { rb.innerHTML = right; rb._h = right; }
    $('#shFootNote').textContent = ch === 'tv' ? 'Hide lower third (Activate screen ▾) takes the words off; the camera stays.' : 'The sound comes from your mixer into ' + (ch === 'zoom' ? 'the meeting' : 'OBS') + ', as usual.';
  }
  async function shCopy(kind) {
    const u = CMCameras.streamLink ? await CMCameras.streamLink(kind) : '';
    if (!u) {
      toast(kind === 'internet' ? 'The internet link needs your WorshipLink website: Settings → Library (Set up syncing…).'
        : kind === 'wifi' ? 'This computer isn’t on a network (or its link couldn’t start). Use the link for the internet.' : 'The link for this computer couldn’t start. Try again in a moment.', 'warn', 'shcopy', 9000);
      return;
    }
    sh.copied = kind;
    navigator.clipboard.writeText(u).then(() => toast('Camera link copied (the PIN is in it). In OBS: Sources → + → Browser → paste it, Width 1920, Height 1080.', '', 'shcopy', 9000),
      () => toast('Copy failed. The link: ' + u, 'warn', 'shcopy', 20000));
    renderStreamHelp(true);
  }
  function bindStreamHelp() {
    const d = $('#streamHelpDialog');
    d.addEventListener('change', e => {
      const t = e.target;
      if (t.name === 'shWhere') { lsSet(SH_KEY, t.value); sh.tested = false; sh.copied = ''; renderStreamHelp(true); return; }
      if (t.id === 'shCam') {
        const v = t.value, m = /^slot:(\d)$/.exec(v);
        if (m) showCameraOnStream(+m[1]);
        else { streamPref.bg = v; CMCameras.reconcile(); applyStreamSource(); if (!$('#screenPop').hidden) renderStreamSection(); }
        t.blur(); renderStreamHelp(true);
      }
      if (t.id === 'shSound') { streamPref.sound = t.value; t.blur(); applyStreamSound(); renderSoundList().then(() => renderStreamHelp(true)); }
    });
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-sh]'); if (!b) return;
      const a = b.dataset.sh;
      if (a === 'test') { streamTest(); renderStreamHelp(true); }
      else if (a === 'window') { openStream(); setTimeout(() => renderStreamHelp(true), 400); }
      else if (a === 'copy') shCopy(b.dataset.k);
      else if (a === 'assign') { d.close(); openPop(); try { $('#screenPop').focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
      else if (a === 'connect') { d.close(); $('#btnConnect').click(); }
    });
    d.addEventListener('close', () => clearInterval(sh.timer));
  }

  /* ================= 1.5.0 (second round): before switching back to Online =================
     What was made or changed in Offline mode on this computer, as a zip in Downloads ("WorshipLink offline library
     2026-12-16.zip"), laid out like an exported library folder: unzipped, Import a library folder… brings it back. */
  // 1.5.0: job: Switch to Online's progress card (its first step): how many files and MB are in the zip so far
  async function saveOfflineCopy(job) {
    const list = CMLocal.offlineEntries();
    if (!list.length) return '';
    const n = list.length, d = desk(), totalBytes = list.reduce((a, e) => a + (e.size || 0), 0);
    const before = []; let sum = 0;
    for (const e of list) { before.push(sum); sum += e.size || 0; }
    const say = k => job ? job.set({ done: k, total: n, bytes: k < n ? before[k] : totalBytes, totalBytes, detail: '' })
      : toast(`Saving a copy of ${n} ${n === 1 ? 'file' : 'files'} first…${k ? ` (${k} of ${n})` : ''}`, '', 'mode', 600000);
    say(0); say.t = Date.now();
    const now = new Date(), ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    // written to Downloads a piece at a time, one file after another: a library with videos is never in memory whole
    const id = await d.saveDownloadOpen(`WorshipLink offline library ${ymd}.zip`);
    try {
      let shown = 0;
      const count = await CMZip.streamZip(list, bytes => d.saveDownloadWrite(id, bytes), k => { if (job || k - shown >= 10 || (k && Date.now() - say.t > 1500)) { shown = k; say.t = Date.now(); say(k); } });
      if (!count) { await d.saveDownloadAbort(id); return ''; }
      return await d.saveDownloadClose(id);
    } catch (e) { await d.saveDownloadAbort(id).catch(() => {}); throw e; }
  }

  // 1.0.0: Help → the user's manual (help.html, part of the app, so it opens without internet too): the desktop app
  // shows it in a window of its own, the website in another tab (the same tab each time).
  function openHelp(section) {
    if (desk() && desk().openHelp) { desk().openHelp(section || ''); return; }
    const w = window.open('help.html' + (section ? '#' + section : ''), 'cm-help');
    if (!w) { toast('The browser blocked the manual: allow pop-ups for this site, then click ? again.', 'warn'); return; }
    try { w.focus(); } catch (e) { /* ignore */ }
  }
  async function init() {
    applyUiMode();   // 1.5.0 (second round): Standard or Expert, before anything is drawn
    showVersion();
    initJobs();   // 1.5.0: the progress cards and the top bar's button for hidden jobs
    monitor = new CMOutput.Display($('#liveMonitor'), { animate: true, muted: true });   // a video's sound comes from the projector output
    updateMonitorShape();   // 1.4.2: the Main Screen's shape
    (window.CM_BUNDLED_BIBLES || []).forEach(c => S.bibles.set(c.id, CMBible.fromCompact(c)));
    try {
      const [settings, ui, schedule, link, schedCache, migrating, schedMeta, customCache] = await Promise.all([
        CMStore.getKV('settings', null), CMStore.getKV('ui', null), CMStore.getKV('schedule', []), CMStore.getKV('driveLink', null), CMStore.getKV('schedcache', {}),
        CMStore.getKV('migrateIncomplete', false), CMStore.getKV('schedmeta', null), CMStore.getKV('customcache', {})
      ]);
      S.migrating = !!migrating;   // a copy of the old library that was interrupted on this device
      S.settings = { ...DEFAULTS, ...(settings || {}), bgVideo: '' };   // the moving background's address is made again below
      S.schedule = normalizeItems(schedule);
      S.schedCache = schedCache || {};
      if (schedMeta) {
        S.scheduleName = schedMeta.name || '';
        S.schedMeta = { ...blankMeta(), ...schedMeta };
        delete S.schedMeta.name; delete S.schedMeta.dirty;
        S.schedDirty = !!schedMeta.dirty;
      }
      S.customCache = customCache || {}; applyCustoms();
      // 1.5.0 (second round): the first start of 1.5.0 on this computer: Standard, or Expert where WorshipLink was used before
      const given = desk() && !lsGet(UI_KEY) ? ((await desk().info().catch(() => null)) || {}).uiMode : '';
      decideUiMode(!!(settings || link || (schedule && schedule.length) || lsGet(MODE_KEY) || lsGet('cm-standalone')), given);
      await loadCachedVideos();
      CMLocal.onWarn = msg => toast(msg, 'warn', 'pcwarn', 9000);
      CMLocal.onChange(() => renderPcFolder());
      await CMLocal.init();   // the library folder on this computer, if this device uses one
      // Notes (17.6): on computers only
      CMNotes.init({
        handheld: CMLocal.handheld, store: CMStore, toast,
        schedule: () => ({ name: S.scheduleName || '', id: (S.schedMeta && S.schedMeta.id) || '' }),
        live: () => (S.live ? { item: S.live.item, slides: S.live.slides, index: S.live.index, mode: S.mode } : null),
        show: (item, index) => goLive(item, index, -1),
        loopChanged: () => { S.loopPaused = false; loopTick(); },
        // the passage open in the Scripture tab, for Insert verse
        verse: () => {
          const it = bibleItemFromNav(); if (!it) return null;
          const plainIt = { type: 'bible', bibleId: it.bibleId, book: it.book, chapter: it.chapter, from: it.from, to: it.to };
          const sl = buildSlides(plainIt); if (!sl.length) return null;
          const info = itemInfo(plainIt);
          return { text: sl.map(x => x.verses.map(v => v.t).join(' ')).join(' '), ref: `${info.title} (${info.sub})` };
        }
      });
      S.redirected = CMDrive.handleRedirect();   // just back from Google's sign-in page (installed phone apps)
      // 1.0.0: Offline mode (desktop app) — remembered on this computer and in the library folder's index
      if (desk() && (lsGet(MODE_KEY) === 'offline' || CMLocal.mode === 'offline')) { S.libMode = 'offline'; CMDrive.setOffline(true); }
      if (!S.redirected && await cloudDetect()) {   // 1.5.0: the library on Cloudflare (its saved copy first)
        // 0.0.1: what was read through the first library server on Cloudflare came back scrambled (D1 gives a stored file
        // back as an Array of numbers, which that server sent on as text): such a device reads the whole library again, once
        // 1.0.0: only a device that really holds such copies (a song whose words are a row of numbers). Before, every
        // device did this at its second start: one that then had no internet opened with an empty library.
        if (lsGet('cm-cloud-read') !== '2') {
          let scrambled = false;
          try { scrambled = /"\d{1,3}(,\d{1,3}){12,}/.test(JSON.stringify(await CMStore.getKV('songcache', []))); } catch (e) { /* keep the copy */ }
          if (scrambled) await clearCaches();
          lsSet('cm-cloud-read', '2'); keepNow();
        }
        await loadFromCaches();
      }
      else if (link || S.redirected || offlineMode()) {
        // Show the saved copy at once; it syncs from Google Drive in the background.
        S.folder = { kind: 'drive', status: 'signedout', name: link ? link.email : '', offline: !navigator.onLine };
        await loadFromCaches();
      }
      if (ui) {
        S.wantBibleId = ui.bibleId;
        if (ui.bibleId && S.bibles.has(ui.bibleId)) S.bibleId = ui.bibleId;
        S.bibleId2 = ui.bibleId2 || '';
        if (ui.nav) S.nav = ui.nav;
        if (ui.tab) S.tab = ui.tab;
      }
    } catch (e) { toast('Storage unavailable — changes will not be saved: ' + e.message, 'warn'); }
    S.bgLoaded = loadBackgrounds().catch(() => {}).then(async () => {
      $('#bgCount').textContent = S.backgrounds.size || '';
      if (S.tab === 'bg') renderBackgrounds();
      if (await resolveBackground()) applySettings();
    });
    bindEvents(); bindSettings(); bindMobile();
    loadFn(); CMStage.setTimer(S.fn.timer); CMRemoteHost.sendTimer(S.fn.timer); renderFn();
    setupShare();   // 1.4.0
    renderBibleSelect(); renderSongs(); renderSchedule(); renderPreview(); renderLive();
    switchTab(S.songs.length ? S.tab : 'songs');
    $('#customCount').textContent = S.customs.size || ''; $('#bgCount').textContent = S.backgrounds.size || '';   // tab counts before the tabs are opened (17.4.1)
    applySettings();
    registerOffline();
    if (fromFile && !sessionStorage.getItem('cm-file-hint')) {
      sessionStorage.setItem('cm-file-hint', '1');
      setTimeout(() => toast('Opened from a file: Google Drive, casting, the phone remote and screen placement need the app’s web address (Cloudflare) or the desktop app.', 'warn'), 1500);
    }
    CMDrive.onProgress(msg => toast(msg, '', 'progress'));
    CMDrive.onStatus(syncProgress);   // 1.0.0: songs and Bibles being downloaded, for the sync status
    CMRemoteHost.init(remoteApi);
    // 1.4.0: cameras for the live stream
    CMCameras.init({ churchName: remoteApi.churchName, toast, cameraErrorText, showOnStream: showCameraOnStream, streamSlot: () => CMStream.slot,
      chosenSlot: () => { const m = /^slot:(\d)$/.exec(streamPref.cam); return streamPref.bg === 'camera' && m ? +m[1] : 0; },
      streamBg: () => streamPref.bg,   // 1.4.2: the stream window's background, for its viewers elsewhere (Connect → Stream → Window)
      lowerThird: () => remoteApi.lowerThird(),
      camerasChanged: () => { if (!$('#screenPop').hidden && streamPref.bg === 'camera') refreshCameras(); } });
    // The stream's camera is one of the five: one chosen before 1.4.0 (a camera of this computer) becomes Camera 1
    if (!/^slot:\d$/.test(streamPref.cam)) streamPref.cam = 'slot:' + CMCameras.adoptDevice(streamPref.cam);
    CMCameras.onChange(n => { CMStream.slotChanged(n); if (!$('#screenPop').hidden && streamPref.bg === 'camera') refreshCameras(false); });
    requestPersist().then(renderStorageStatus);
    if (desk()) { try { S.deskCfg = await desk().googleConfig(); } catch (e) { S.deskCfg = { hasClient: false }; } renderSongs(); }
    renderFolderStatus();
    window.addEventListener('online', () => { if (S.folder && !offlineMode()) { S.folder.offline = !!S.folder.gone; renderFolderStatus(); autoRefresh(); } });
    window.addEventListener('offline', () => { if (S.folder && !offlineMode()) { S.folder.offline = true; renderFolderStatus(); } });
    // 1.0.0: the desktop app's loading screen — the library on this computer first (the backgrounds are read in the
    // background: waited for a moment, so their number is right), then the sync, then how the start ended
    if (splashOpen) { await Promise.race([S.bgLoaded, sleep(1500)]); deskLoading({ step: 'local', ...libraryCounts() }); }
    // 1.0.0 (public): no Google set up, never signed in, nothing on this computer yet: WorshipLink on its own
    const standalone = desk() && !offlineMode() && !googleReady() && !S.folder && !S.songs.length && !lsGet('cm-standalone');
    if (standalone) { lsSet('cm-standalone', '1'); await goOffline({ auto: true }); }
    else if (offlineMode()) await offlineStart();
    else if (S.cloud) await cloudConnect(true, true);   // 1.5.0
    else if (S.redirected) { try { await afterSignIn(await CMDrive.whoAmI()); } catch (e) { toast('Google sign-in: ' + e.message, 'warn'); } }
    else if (S.folder && await CMDrive.trySilent()) { S.folder.status = 'connected'; S.folder.noConn = false; renderFolderStatus(); await folderLoad(true); }
    else if (S.folder && desk()) { S.folder.noConn = CMDrive.silentFail === 'offline'; renderFolderStatus(); }   // 1.0.0: say "No connection", not "Sign in"
    // No copy on this device yet, but the library folder on this computer has the library: use it straight away.
    if (!offlineMode() && !S.songs.length && CMLocal.connected && CMLocal.count && !pcSignedIn()) await localLoad();
    deskLoading({ step: 'done', ...startResult() });
    // Website: the folder chosen before needs the browser's OK again (Chrome asks once per visit unless allowed for good).
    if (CMLocal.needsPermission && S.songs.length) setTimeout(() => toast('To keep the library folder on this computer up to date, open Settings → Data and click “Allow”.', '', 'pcperm', 9000), 2500);
    // Check for changes every 40–70 s; the random spread stops many computers polling at the same moment.
    (function poll() { setTimeout(() => { autoRefresh(); poll(); }, 40000 + Math.random() * 30000); })();
    window.addEventListener('focus', autoRefresh);
    // The open schedule: changes from other devices about every 15 s (more often than the rest of the library).
    (function schedPoll() { setTimeout(() => { pollSchedules(); schedPoll(); }, SCHED_POLL_MS + Math.random() * 4000); })();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pollSchedules(); });
    renderSchedHead();
  }
  init();
})();
