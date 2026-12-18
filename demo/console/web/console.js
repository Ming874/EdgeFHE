'use strict';
/* EdgeFHE cloud console client (cloud view), loaded by the demo page of demo/flow (http://127.0.0.1:8790/). Vanilla JavaScript, no external resources. Every text is set with
   textContent; the data come from GET /api/v1/state and the Server-Sent Events of GET /api/v1/events. State is kept
   in memory only.
   The page is in English. The console server, efhe_verify.py and live_feed.py keep their zh-TW copy (the command line
   and report.html use it); this client shows English text keyed by code: the gate titles and status words, the POST
   error codes, the TLS record groups (from the ASCII `short` label), and a generic English line for any other server
   sentence that is not in English. */
(function () {
  const API = '/api/v1';
  const S = {
    seq: 0, mode: '', run: {}, config: {}, status: {}, sessions: new Map(), order: [], probe: [], idleMw: null,
    packets: [], serverLog: [], model: null, titles: {}, statusText: {}, seal: {}, verify: {}, board: {},
    selected: null, follow: true, detail: null, notice: null, connected: false, loaded: false,
  };
  const QUICK = ['G2', 'G3', 'G4', 'G5', 'G6', 'G8'];
  const ALL_GATES = ['G0', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'G11'];
  const ICON = { PASS: '✓', FAIL: '✗', 'FAIL-PENDING': '…', INCOMPLETE: '…', BLOCKED: '⏸', SKIP: '–' };
  const SUITES = { '0x1301': 'TLS_AES_128_GCM_SHA256', '0x1302': 'TLS_AES_256_GCM_SHA384',
    '0x1303': 'TLS_CHACHA20_POLY1305_SHA256' };
  const FEATURE_EN = { GenHlth: 'Self-rated health', HighBP: 'High blood pressure', BMI: 'BMI', Age: 'Age group' };
  const FEATURE_SHORT = { GenHlth: 'Health', HighBP: 'High BP', BMI: 'BMI', Age: 'Age' };
  // Table 3 in plain words for the audience; the gate codes and the verifier's titles stay in the tooltips and details
  const PLAIN_GATE = {
    G2: 'Both ends showed valid certificates (mutual TLS)',
    G3: 'Everything uploaded is in this system’s ciphertext format',
    G4: 'The cloud received exactly what the KV260 sent',
    G5: 'Anyone can recompute the cloud result from the public model',
    G6: 'The ciphertexts look random; every form uses a fresh CKKS key',
    G8: 'After the result, the KV260 sent no more data',
  };
  // The verifier's gate titles (efhe_verify.TITLES) in English
  const GATE_TITLE = {
    G0: 'Capture integrity: sealed hash and order, no dropped packets, no TCP gaps',
    G1: 'Flow list and record-size signature (keyless)',
    G2: 'TLS 1.3 handshake, mutual certificate check and pinning',
    G3: 'All application data are EFHEW001 frames',
    G4: 'Request hash bound to the TLS channel',
    G5: 'Cloud computation recomputed bit-exactly from the public model',
    G6: 'Ciphertext statistics: canonical, uniform, no repeated blocks, fresh CKKS key and generation',
    G7: 'No form plaintext in any captured byte',
    G8: 'No client application data after the response',
    G9: 'Capture, cloud log and board public record agree',
    G10: 'CKKS result matches the plaintext reference; same risk level',
    G11: 'Independent observer capture agrees (optional)',
  };
  const STATUS_EN = { PASS: 'Pass', FAIL: 'Fail', 'FAIL-PENDING': 'Awaiting resend check', INCOMPLETE: 'Insufficient data',
    BLOCKED: 'Cannot check', SKIP: 'Skipped' };
  const CLASS_EN = { form: 'form connection', handshake_only: 'handshake only', other: 'other connection' };
  const CLOSE_EN = { FIN: 'FIN', RST: 'RST (reset)', close_notify: '2 s after close_notify', inactive: 'no packets (timeout)',
    capture_end: 'capture ended', port_reused: 'port reused' };
  // TLS record groups of live_feed.py (the zh-TW record text stays on the console; the page builds an English label)
  const GROUP_EN = { limb: 'ciphertext RNS limb', hdr: 'EFHE header (public metadata)', hs: 'handshake',
    fin: 'handshake Finished', close: 'close notify', nst: 'session ticket', ccs: 'ChangeCipherSpec', alert: 'alert',
    app: 'application data', other: 'other record' };
  // POST /seal and /verify refusals of evidence_console.py, by code
  const POST_EN = {
    REPLAY: 'A replay neither seals nor verifies; use efhe_seal.py on the evidence folder.',
    SEAL_STATE: 'This capture is already sealed or being sealed.',
    SESSION_OPEN: 'A connection is still open; seal after it ends.',
    NOT_SEALED: 'Seal this capture before verifying.',
    VERIFY_RUNNING: 'Verification is already running.',
    CONSOLE_HEADER: 'The request lacks the console header.',
    CONTENT_TYPE: 'The request must be application/json.',
    BODY: 'The request body is missing or too long.',
    BODY_JSON: 'The request body must be a JSON object.',
    FORBIDDEN: 'The console refused this request.',
  };
  const HAN = /[\u3400-\u9fff]/;
  const PROBE_WINDOW_S = 120;                       // live view: the last 120 s up to the newest sample
  const VIEW_MARGIN_S = 10;                         // replay and sealed view: 10 s before and after the sessions
  const AXIS_STEPS_S = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400];
  const $ = (id) => document.getElementById(id);
  const nf = new Intl.NumberFormat('en-US');

  // ------------------------------------------------------------------ DOM helpers
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, text) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v !== null && v !== undefined) el.setAttribute(k, String(v));
    }
    if (text !== undefined) el.textContent = text;
    return el;
  }

  // ------------------------------------------------------------------ formatting
  const fmtInt = (n) => (n === null || n === undefined || !isFinite(n)) ? '—' : nf.format(n);
  const fmtB = (n) => fmtInt(n) + ' B';
  function fmtDur(s) {
    if (s === null || s === undefined || !isFinite(s)) return '—';
    const ms = s * 1000;
    if (Math.abs(ms) < 1) return ms.toFixed(3) + ' ms';
    if (Math.abs(ms) < 100) return ms.toFixed(1) + ' ms';
    if (Math.abs(ms) < 10000) return Math.round(ms) + ' ms';
    return s.toFixed(1) + ' s';
  }
  const hex16 = (x) => (typeof x === 'string' && x.length >= 16) ? x.slice(0, 16) : '—';
  function groupDigits(s) {                          // '-666458326697820288' -> '−666,458,326,697,820,288'
    const neg = s.startsWith('-');
    const d = neg ? s.slice(1) : s;
    return (neg ? '−' : '') + d.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function clock(t) {
    if (!t) return '—';
    const d = new Date(t * 1000);
    const p = (n, w) => String(n).padStart(w, '0');
    return p(d.getHours(), 2) + ':' + p(d.getMinutes(), 2) + ':' + p(d.getSeconds(), 2) + '.' + p(d.getMilliseconds(), 3);
  }
  function hms(t) {
    if (!t || !isFinite(t)) return '—';
    const d = new Date(t * 1000);
    const p = (n) => String(n).padStart(2, '0');
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  // a server sentence only when it is already in English (codes, exception names, paths); '' otherwise
  const en = (text) => (typeof text === 'string' && text && !HAN.test(text)) ? text : '';
  const suiteName = (code) => SUITES[code] || code || '—';
  const statusWord = (st) => STATUS_EN[st] || st || 'Not run';
  const gateTitle = (g, d) => GATE_TITLE[g] || en(d && d.title) || g;
  function gateBadge(st) {
    const cls = 'gate g-' + String(st || 'none').toLowerCase();
    return h('span', { class: cls }, (ICON[st] || '·') + ' ' + statusWord(st));
  }
  function cmp(v, waitText) {
    if (v === true) return h('span', { class: 'cmp ok' }, '✓ same');    // the same as the hash from the capture
    if (v === false) return h('span', { class: 'cmp bad' }, '✗ different');
    return h('span', { class: 'cmp wait' }, waitText || '… pending');
  }
  function badge(kind, text) { return h('span', { class: 'badge b-' + kind }, text); }
  function src(text) { return h('span', { class: 'src' }, text); }
  // one TLS record in English: '≈ ct0 c1 L2 — ciphertext RNS limb'
  function recLabel(r) {
    const group = GROUP_EN[r.group] || '';
    const label = en(r.label);
    if (label) return label;
    return (r.approx ? '≈ ' : '') + (r.short || '') + (group ? ' — ' + group : '');
  }
  // one problem of a gate's facts: a code object or a sentence
  function problemText(p) {
    if (p && typeof p === 'object') return p.code || p.problem || JSON.stringify(p);
    return en(String(p)) || 'see the verification report';
  }

  // ------------------------------------------------------------------ state
  function applyState(st) {
    S.seq = st.seq || 0;
    S.rehearsal = !!st.rehearsal;
    S.port = st.port;                                // the port of the sessions shown (replay: from server.log)
    S.mode = st.mode; S.run = st.run || {}; S.config = st.config || {}; S.status = st.status || {};
    S.sessions = new Map(); S.order = [];
    for (const s of st.sessions || []) { S.sessions.set(s.id, s); S.order.push(s.id); }
    S.probe = (st.probe && st.probe.samples) || [];
    S.idleMw = st.probe ? st.probe.idle_mw : null;
    S.packets = st.packets || []; S.serverLog = st.server_log || [];
    S.model = st.model; S.titles = st.gate_titles || {}; S.statusText = st.status_text || {};
    S.seal = st.seal || {}; S.verify = st.verify || {}; S.board = st.board || {};
    S.loaded = true;
  }

  function handle(env) {
    if (env.seq) S.seq = Math.max(S.seq, env.seq);
    const d = env.data || {};
    switch (env.type) {
      case 'session':
        if (!S.sessions.has(d.id)) S.order.push(d.id);
        S.sessions.set(d.id, d);
        break;
      case 'status':
        for (const [k, v] of Object.entries(d)) S.status[k] = v;
        break;
      case 'probe': {                               // live samples (the last 180 s are kept)
        for (const row of d.samples || []) S.probe.push(row);
        const cut = (S.probe.length ? S.probe[S.probe.length - 1][0] : 0) - 180;
        while (S.probe.length && S.probe[0][0] < cut) S.probe.shift();
        S.idleMw = d.idle_mw;
        break;
      }
      case 'packet':
        S.packets.push(d);
        if (S.packets.length > 300) S.packets.splice(0, S.packets.length - 300);
        break;
      case 'server_log':
        S.serverLog.push(d);
        if (S.serverLog.length > 300) S.serverLog.splice(0, S.serverLog.length - 300);
        break;
      case 'seal': {
        const was = S.seal.state;
        S.seal = d;
        // after the seal the energy chart covers every session: reload the state, which then carries the probe
        // samples of the whole session span instead of the last 180 s
        if (d.state === 'sealed' && was !== 'sealed') { load(); return; }
        break;
      }
      case 'verify': S.verify = d; break;
      case 'board': S.board = d; break;
      case 'notice': showNotice(d.level, noticeText(d.text)); break;
      case 'resync': load(); return;
      default: break;
    }
    schedule();
  }

  // the console's live notices in English (the console itself writes zh-TW)
  function noticeText(text) {
    if (!text) return '';
    if (en(text)) return text;
    if (/dumpcap/.test(text)) return 'dumpcap stopped unexpectedly; this capture may be incomplete.';
    return 'The console reported a problem; see its log.';
  }

  let timer = null;
  function schedule() {
    if (timer) return;
    timer = setTimeout(() => { timer = null; render(); }, 150);
  }

  function showNotice(level, text) {
    const el = $('notice');
    el.textContent = text;
    el.className = 'notice' + (level === 'error' ? ' error' : '');
    el.hidden = !text;
  }

  async function load() {
    try {
      const r = await fetch(API + '/state', { cache: 'no-store' });
      applyState(await r.json());
      render();
      connect();
    } catch (e) {
      showNotice('error', 'This page cannot reach the console state; check that evidence_console.py is still running.');
      setTimeout(load, 3000);
    }
  }

  let es = null;
  function connect() {
    if (es) es.close();
    es = new EventSource(API + '/events?since=' + S.seq);
    es.onopen = () => { S.connected = true; schedule(); };
    es.onmessage = (ev) => {
      try { handle(JSON.parse(ev.data)); } catch (e) { /* a malformed event is skipped */ }
    };
    es.onerror = () => { S.connected = false; schedule(); };
  }

  async function post(path, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      const r = await fetch(API + path, {
        method: 'POST', cache: 'no-store', body: '{}',
        headers: { 'Content-Type': 'application/json', 'X-EdgeFHE-Console': '1' },
      });
      let body = {};
      try { body = await r.json(); } catch (e) { body = {}; }
      if (r.status >= 400) {
        showNotice('error', POST_EN[body.code] || en(body.message) ||
          ('The console answered HTTP ' + r.status + (body.code ? ' (' + body.code + ')' : '') + '.'));
      } else showNotice('', '');
    } catch (e) {
      showNotice('error', 'This page cannot reach the console.');
    }
  }

  function current() {
    if (!S.order.length) return null;
    if (S.follow || !S.selected || !S.sessions.has(S.selected)) S.selected = S.order[S.order.length - 1];
    if (S.detailFor !== S.selected) { S.detail = null; S.detailFor = S.selected; }
    return S.sessions.get(S.selected);
  }

  function sessState(s) {
    const d = s.decode || {};
    if (s.state === 'open') return ['in progress', 'open'];
    switch (d.state) {
      case 'waiting': case 'queued': case 'pending': return [d.after_seal ? 'waiting to decode after the seal' : 'waiting to decode', 'wait'];
      case 'running': return [(d.after_seal ? 'decoding after the seal' : 'decoding') + ' (attempt ' + (d.attempts || 1) + ')', 'wait'];
      case 'done': return [d.ok ? 'decoded' : 'decoded · some checks failed', d.ok ? 'ok' : 'bad'];
      case 'deferred': return ['decode after the seal', 'wait'];
      case 'notls': return ['no TLS records', 'wait'];
      case 'nokeys': return ['key log not enabled', 'wait'];
      default: return ['—', 'wait'];
    }
  }

  // ------------------------------------------------------------------ top bar and session list
  // one status light: the label and a short value; the full text is in the tooltip
  function chip(k, v, cls, tip) {
    return h('li', { class: cls || null, title: tip || null }, h('span', { class: 'k' }, k), v);
  }

  function renderChips() {
    const st = S.status || {};
    const cap = st.capture || {}, srv = st.server || {}, feed = st.feed || {}, pr = st.probe || {};
    const list = $('chips');
    list.replaceChildren();
    list.append(chip('Mode', S.mode === 'replay' ? 'replay' : 'live'));
    if (S.rehearsal) list.append(chip('Data', 'PC rehearsal', 'warn', 'PC rehearsal: times are PC rehearsal values, not KV260 measurements'));
    const capText = { capturing: 'capturing', stopped: 'stopped', file: 'capture file', failed: 'interrupted', idle: 'not started' }[cap.state] ||
      cap.state || '—';
    const dropped = cap.dropped === null || cap.dropped === undefined ? '—' : fmtInt(cap.dropped);
    list.append(chip('Packet capture', capText + ' ' + fmtInt(cap.packets),
      cap.state === 'failed' || cap.dropped > 0 ? 'bad' : null,
      'dumpcap ' + capText + ' · packets ' + fmtInt(cap.packets) + ' · dropped ' + dropped));
    const srvText = { starting: 'starting', ready: 'ready', serving: 'serving', idle: 'ready', stopped: 'stopped',
      exited: 'exited', external: 'started by the operator', file: 'server.log' }[srv.state] || srv.state || '—';
    list.append(chip('Cloud server', srvText,
      srv.state === 'exited' && S.mode === 'live' && S.seal.state !== 'sealed' ? 'bad' : null,
      'Cloud server ' + srvText + (srv.keylog_warning ? ' · demo-only TLS key log enabled' : '') +
      (srv.idle_deadlines ? ' · idle waits for a new connection: ' + fmtInt(srv.idle_deadlines) + ' (normal, not an error)' : '')));
    const feedText = { running: 'running', stopped: 'stopped', failed: 'interrupted', ended: 'ended', file: 'capture file' }[feed.state] ||
      feed.state || '—';
    list.append(chip('Live parsing', feedText, feed.state === 'failed' ? 'bad' : null,
      'Keyless live packet parsing ' + feedText + ' · packets ' + fmtInt(feed.packets)));
    let prText = 'not configured';
    if (pr.state === 'streaming') prText = (pr.port || '') + ' · ' + (pr.rate_hz || 0).toFixed(1) + ' Hz';
    else if (pr.state === 'file') prText = 'log file ' + (pr.port || '');
    else if (pr.state && pr.state !== 'off') prText = ({ open: 'open', silent: 'no data', unavailable: 'unavailable',
      lost: 'disconnected', stopped: 'stopped', idle: 'not started' }[pr.state] || pr.state) + (pr.port ? ' (' + pr.port + ')' : '');
    list.append(chip('Energy probe', prText, ['silent', 'unavailable', 'lost'].includes(pr.state) ? 'warn' : null));
    list.append(chip('Event stream', S.connected ? 'connected' : 'reconnecting', S.connected ? null : 'warn'));
    $('foot-run').textContent = 'Evidence folder: ' + (S.run.dir || '—') + '   Cloud port: ' + (S.port || S.config.port || '—') +
      '   Capture filter: ' + (S.config.capture_filter || '—');
  }

  function renderSessions() {
    const ol = $('session-list');
    ol.replaceChildren();
    let k = 0;
    for (const id of S.order) {
      const s = S.sessions.get(id);
      let [text, cls] = sessState(s);
      const sig = (s.signature || {}).classification;
      if (cls === 'ok' && (s.decode || {}).state === 'done') text = '✓ TLS opened';
      const name = sig === 'form' ? 'Form ' + (++k) : (CLASS_EN[sig] || id);
      const b = h('button', { type: 'button', 'aria-current': id === S.selected ? 'true' : 'false', title: id,
        onclick: () => { S.selected = id; S.follow = false; render(); } },
      name, h('span', { class: 'st ' + cls }, text));
      ol.append(h('li', null, b));
    }
    const nav = ol.closest('nav');
    if (nav) nav.hidden = S.order.length <= 1;          // one connection: nothing to choose
    const f = $('follow');
    f.setAttribute('aria-pressed', S.follow ? 'true' : 'false');
    const feed = (S.status || {}).feed || {};
    $('other-traffic').textContent = 'Unrelated packets in the same period: ' + fmtInt(feed.other_packets) + ' (excluded)' +
      (feed.foreign ? ' · from an address other than the configured KV260: ' + fmtInt(feed.foreign) : '');
  }

  // ------------------------------------------------------------------ packets on the wire (keyless)
  function recTip(r, t0) { return recLabel(r) + ' · ' + fmtB(r.len) + ' · +' + fmtDur(r.t - t0); }

  function renderWire(s) {
    const box = $('wire-body');
    box.replaceChildren();
    if (!s) {
      box.append(h('p', { class: 'empty' }, 'No connection yet. When the KV260 sends a form, this panel shows the length and inferred content of every TLS record live.'));
      return;
    }
    const t0 = s.t_syn || s.t_first;
    const recs = s.records || [];
    for (const dir of ['up', 'down']) {
      const tiles = h('div', { class: 'tiles ' + dir, role: 'list',
        'aria-label': dir === 'up' ? 'Upload records' : 'Download records' });
      for (const r of recs.filter((x) => x.dir === dir)) {
        const tip = recTip(r, t0);
        const end = dir === 'up' && r.group === 'limb' && r.k % 6 === 5;
        const tile = h('span', { class: 'rec g-' + r.group + (r.approx ? ' approx' : ' exact') + (end ? ' ct-end' : ''),
          role: 'listitem', tabindex: '0', title: tip, 'aria-label': tip });
        tile.addEventListener('mouseenter', () => { S.detail = tip; renderDetail(); });
        tile.addEventListener('focus', () => { S.detail = tip; renderDetail(); });
        tiles.append(tile);
      }
      box.append(h('div', { class: 'strip-row' },
        h('div', { class: 'strip-label' }, dir === 'up' ? 'Upload (KV260 → cloud)' : 'Download (cloud → KV260)'), tiles));
    }
    box.append(h('p', { class: 'detail', id: 'wire-detail', 'aria-live': 'off' }));
    const sig = s.signature || {};
    const c = s.counts || { up: {}, down: {} };
    const exact = s.records_source === 'capture';
    box.append(h('p', { class: 'sig' },
      'Upload: ' + (sig.up_text && sig.up_text.length ? sig.up_text.join(', ') : '—') + ' B, of which ' + fmtInt(c.up.limbs) +
      ' RNS limbs (4 ciphertexts × c0, c1 × 3 limbs)', ' ', badge('cipher', 'Ciphertext + TLS 1.3')));
    box.append(h('p', { class: 'sig' },
      'Download: ' + (sig.down_text && sig.down_text.length ? sig.down_text.join(', ') : '—') + ' B, of which ' + fmtInt(c.down.limbs) +
      ' RNS limbs (1 result ciphertext)', ' ', badge('cipher', 'Ciphertext + TLS 1.3')));
    box.append(h('p', { class: 'sig' }, 'Record-size signature: ' + (CLASS_EN[sig.classification] || '—') +
      (exact ? ' (confirmed by decryption; labels no longer carry "≈")' : ' (inferred from lengths)')));
    box.append(h('div', { class: 'legend' },
      h('span', null, h('span', { class: 'rec g-hs exact' }), 'Handshake'),
      h('span', null, h('span', { class: 'rec g-hdr exact' }), 'EFHE header 256 B (public metadata)'),
      h('span', null, h('span', { class: 'rec g-limb exact' }), 'RNS limb 16,384 B (ciphertext)'),
      h('span', null, h('span', { class: 'rec g-close exact' }), 'close_notify'),
      h('span', null, 'Dashed outline = inferred from length (≈); solid = confirmed by decryption')));
    const tbl = h('table', { class: 'packets' },
      h('thead', null, h('tr', null, h('th', null, 'Time'), h('th', null, 'Direction'), h('th', { class: 'num' }, 'TCP'),
        h('th', null, 'Flags'), h('th', null, 'TLS records'))));
    const body = h('tbody');
    const pk = S.packets.filter((p) => p.s === s.id).slice(-8).reverse();
    for (const p of pk) {
      body.append(h('tr', null, h('td', null, '+' + fmtDur(p.t - t0)), h('td', null, p.dir === 'up' ? '↑ up' : '↓ down'),
        h('td', { class: 'num' }, fmtInt(p.tcp_len)), h('td', null, p.flags || ''),
        h('td', null, (p.recs || []).map((r) => fmtInt(r[0]) + (r[2] ? ' ≈' : ' ') + r[1]).join('; '))));
    }
    tbl.append(body);
    box.append(tbl);
    const last = recs.length ? recs[recs.length - 1] : null;
    if (!S.detail && last) S.detail = recTip(last, t0);
    renderDetail();
  }

  function renderDetail() {
    const el = $('wire-detail');
    if (el) el.textContent = S.detail || '';
  }

  // ------------------------------------------------------------------ after opening TLS
  // The model of a request frame in words, as on the owner screen ('CDC diabetes model'): model_id is the SHA-256 of
  // the model file, so the demo model is recognised by that hash; any other model keeps the catalogue name.
  function modelName(frame) {
    const m = S.model || {};
    if (frame.model_id && m.sha256 && frame.model_id === m.sha256) return 'CDC diabetes model';
    if (!frame.model || frame.model === 'unknown') return 'a model not in the catalogue';
    return frame.model;
  }

  function decodeLine(s) {
    const d = s.decode || {};
    if (s.state === 'open') return 'Connection in progress; the console opens it after the connection ends.';
    switch (d.state) {
      case 'waiting': case 'queued': case 'pending':
        return d.after_seal ? 'Waiting to decode after the seal: the console will open the sealed capture copy.'
          : 'Waiting to decode: the connection has ended and the console is copying the capture.';
      case 'running': return (d.after_seal ? 'Decoding after the seal' : 'Decoding') + ' (attempt ' + (d.attempts || 1) + ').';
      case 'done':
        if (d.after_seal) return 'The console opened this connection after the seal (from the sealed full capture copy).';
        return 'Decoded' + (d.after_close_s !== null && d.after_close_s !== undefined ? ' (' +
          d.after_close_s.toFixed(1) + ' s after the connection ended)' : '') + '.';
      case 'deferred': return 'Decode after the seal: the console could not open this connection in time (' +
        (en(d.reason) || 'reason not recorded') + '). The full verification after the seal is not affected.';
      case 'nokeys': return 'This run did not enable the demo key log, so TLS is not opened.';
      case 'notls': return 'This connection has no TLS records (for example one refused before the server listened), so there is nothing to open.';
      default: return '—';
    }
  }

  function renderTls(s) {
    const box = $('tls-body');
    box.replaceChildren();
    if (!s) { box.append(h('p', { class: 'empty' }, 'No connection yet.')); return; }
    box.append(h('p', null, decodeLine(s)));
    const res = (s.decode || {}).result;
    if (!res) return;
    const req = (res.frames || []).find((f) => f.kind === 'request');
    const resp = (res.frames || []).find((f) => f.kind === 'response');
    if (req) {
      box.append(h('h3', null, 'Request frame ', badge('public', 'Header: public metadata'), ' ', badge('cipher', 'Payload: ciphertext')));
      box.append(h('dl', { class: 'kv' },
        h('dt', null, 'Frame'), h('dd', null, 'EFHEW001 · kind 1 (request) · sequence ' + req.sequence),
        h('dt', null, 'Model'), h('dd', { title: 'model_id: SHA-256 of the model file' }, modelName(req) + ' (SHA-256 ',
          h('code', null, hex16(req.model_id)), '…)'),
        h('dt', null, 'Shape'), h('dd', null, 'features ' + req.features + ' · rows ' + req.rows),
        h('dt', null, 'Payload'), h('dd', null, fmtB(req.bytes - 256) + ' = ' + req.features + ' CKKS ciphertexts × c0, c1 × 3 RNS limbs × 4096 uint32'),
        h('dt', null, 'Public-key hash'), h('dd', null, h('code', null, hex16(req.key_id)), '… (a fresh key pair the KV260 made for this form; only the public-key hash appears here)'),
        h('dt', null, 'Generation'), h('dd', null, h('code', null, req.generation || '—'))));
    }
    if (resp) {
      box.append(h('h3', null, 'Response frame ', badge('cipher', 'Payload: ciphertext')));
      box.append(h('dl', { class: 'kv' },
        h('dt', null, 'Frame'), h('dd', null, 'EFHEW001 · kind 2 (response) · sequence ' + resp.sequence),
        h('dt', null, 'Payload'), h('dd', null, fmtB(resp.bytes - 256) + ' = 1 result ciphertext'),
        h('dt', null, 'Binding'), h('dd', null, 'Same header as the request except kind and length')));
    }
    const tls = res.tls || {};
    const g2 = ((res.gates || {}).G2 || {}).facts || {};
    box.append(h('h3', null, 'TLS channel'));
    box.append(h('dl', { class: 'kv' },
      h('dt', null, 'Protocol'), h('dd', null, tls.version === '0x0304' ? 'TLS 1.3 (0x0304)' : (tls.version || '—')),
      h('dt', null, 'Cipher suite'), h('dd', null, suiteName(tls.suite) + ' (' + (tls.suite || '—') + ')'),
      h('dt', null, 'Server name'), h('dd', null, tls.sni || '—'),
      h('dt', null, 'Mutual authentication'), h('dd', null, 'server certificate ', h('code', null, hex16(g2.server_leaf_sha256)), '…, client certificate ',
        h('code', null, hex16(g2.client_leaf_sha256)), '… ', gateBadge(((res.gates || {}).G2 || {}).status)),
      h('dt', null, 'Session tickets'), h('dd', null, fmtInt(tls.tickets) + ' (not used by the server)')));
    const g6 = ((res.gates || {}).G6 || {}).facts || {};
    if (g6.histogram && g6.histogram.length) {
      box.append(h('h3', null, 'Residue distribution of the request ciphertexts'));
      const max = Math.max(...g6.histogram, 1);
      const hist = h('div', { class: 'hist', role: 'img',
        'aria-label': 'Histogram of all request ciphertext residues divided by q, in 32 bins; similar heights mean a uniform distribution' });
      for (const v of g6.histogram) hist.append(h('span', { 'data-v': v }));
      box.append(hist);
      Array.from(hist.children).forEach((el, i) => { el.style.height = Math.max(3, Math.round(g6.histogram[i] / max * 100)) + '%'; });
      box.append(h('p', null, fmtInt(g6.uniform_limbs) + ' / ' + fmtInt(g6.limbs) +
        ' RNS limbs pass the uniformity tests (chi-square, KS, mean and small residues); non-canonical residues: ' + fmtInt(g6.noncanonical_words) + '. ',
      gateBadge(((res.gates || {}).G6 || {}).status)));
    }
    box.append(h('p', { class: 'note' }, 'Inside TLS the data are still CKKS ciphertexts: the cloud holds no CKKS key, so it cannot decrypt or learn the form answers or the risk level.'));
  }

  // ------------------------------------------------------------------ three-way hashes
  // One row per source and one column per hash, so that the table fits one third of a 1920 px screen; each
  // comparison mark sits below its hash.
  function renderHash(s) {
    const box = $('hash-body');
    box.replaceChildren();
    if (!s) { box.append(h('p', { class: 'empty' }, 'No connection yet.')); return; }
    const hs = s.hashes || {};
    const cap = hs.capture || {}, log = hs.server_log || {}, bd = hs.board || {};
    const cs = hs.capture_server || {}, cb = hs.capture_board || {};
    const sealed = S.seal.state === 'sealed';
    const boardMark = (same) => {
      if (bd.found === false) return h('span', { class: 'cmp bad' }, '✗ no such request in the board public record');
      return cmp(same, sealed ? '… compared after fetching' : '… compared after the seal');
    };
    const cell = (v, mark) => h('td', null, h('code', { class: 'hash' }, hex16(v)), mark || null);
    // the source name, with its file or method on a second line (a one-line label would break inside a word)
    const source = (name, detail) => h('th', null, name, h('span', { class: 'src-detail' }, detail));
    box.append(h('div', { class: 'scroll-x' }, h('table', { class: 'hash3' },
      h('colgroup', null, h('col', { class: 'c-src' }), h('col', { class: 'c-hash' }), h('col', { class: 'c-hash' })),
      h('thead', null, h('tr', null, h('th', null, 'Source'), h('th', null, 'Request hash'), h('th', null, 'Response hash'))),
      h('tbody', null,
        h('tr', null, source('Capture', 'computed after opening TLS'), cell(cap.request), cell(cap.response)),
        h('tr', null, source('Cloud log', 'server.log'),
          cell(log.request, cmp(cs.request, log.request ? null : '… not logged yet')),
          cell(log.response, cmp(cs.response, log.response ? null : '… not logged yet'))),
        h('tr', null, source('Board public record', sealed ? 'board_public.jsonl' : 'fetched after the seal'),
          cell(bd.request, boardMark(cb.request)), cell(bd.response, boardMark(cb.response)))))));
    box.append(h('p', { class: 'note' }, 'The request hash is request_sha256 and the response hash is response_payload_sha256; ' +
      'the table shows the first 16 hexadecimal digits. "✓ same" means equal to the hash computed from the capture.' +
      (sealed ? '' : ' The board public record is fetched and compared after the seal; before that, compare with the ' +
      'hashes on the owner screen.')));
    const big = cap.request || log.request;
    if (big) {
      box.append(h('p', { class: 'note' }, 'Compare with the first 16 hexadecimal digits on the owner screen:'));
      box.append(h('p', { class: 'big-hash' }, 'request ' + hex16(big)));
      const r2 = cap.response || log.response;
      if (r2) box.append(h('p', { class: 'big-hash' }, 'response ' + hex16(r2)));
    }
    const how = log.match === 'hash' ? 'The console matches server.log entries by request_sha256.' :
      (log.match === 'time' ? 'The console matches server.log entries by time for now (≈) and confirms by hash after decoding.' : '');
    if (how) box.append(h('p', { class: 'note' }, how));
    if (s.connection_stop) {
      box.append(h('p', { class: 'note' }, 'The cloud server ended this connection: ' + s.connection_stop.code));
    }
  }

  // ------------------------------------------------------------------ cloud computation
  function renderCloud(s) {
    const box = $('cloud-body');
    box.replaceChildren();
    const m = S.model || {};
    box.append(h('p', null, 'The cloud PC computes directly on the ciphertexts with the public model weights (coefficient-wise mod q in every RNS limb; B is added only to the constant term of c0):'));
    box.append(h('p', { class: 'formula', 'aria-label': 'The result ciphertext is the sum over features f of W f times ciphertext f, plus B' },
      'result ct = Σ', h('sub', null, 'f'), ' W', h('sub', null, 'f'), ' · ct', h('sub', null, 'f'), ' + B'));
    box.append(h('p', null, 'The cloud holds no CKKS key, so it cannot decrypt or learn the form answers or the risk level.'));
    const tb = h('tbody');
    (m.features || []).forEach((f, i) => {
      const name = FEATURE_EN[f] || f;
      tb.append(h('tr', null, h('td', null, name === f ? f : name + ' (' + f + ')'),
        h('td', { class: 'num mono' }, fmtInt((m.weights_int || [])[i]))));
    });
    // bias_int_text: the exact integer (about -6.7e17 does not fit a JavaScript number)
    tb.append(h('tr', null, h('td', null, 'Bias B (× 2^60)'), h('td', { class: 'num mono' },
      typeof m.bias_int_text === 'string' && /^-?\d+$/.test(m.bias_int_text) ? groupDigits(m.bias_int_text) : '—')));
    box.append(h('table', null, h('thead', null, h('tr', null, h('th', null, 'Public weight W (× 2^30)'),
      h('th', { class: 'num' }, 'Integer value'))), tb));
    if (!s) { renderServerLog(box); return; }
    const sl = s.server_log || {};
    const res = (s.decode || {}).result || {};
    const g5 = (res.gates || {}).G5 || {};
    box.append(h('dl', { class: 'kv' },
      h('dt', null, 'Cloud compute time'), h('dd', null, sl.cloud_ns !== undefined && sl.cloud_ns !== null ?
        fmtDur(sl.cloud_ns / 1e9) + ' ' : '— ', src('cloud_ns in server.log')),
      h('dt', null, 'Bit-exact recomputation'), h('dd', null, g5.status ? gateBadge(g5.status) : '—', ' ',
        g5.facts && g5.facts.bit_exact ? 'The console recomputed the response from the captured ciphertexts and the public W and B: all ' +
          fmtInt(g5.facts.words) + ' 32-bit words are identical.' : (g5.status === 'FAIL' ? 'The recomputation differs from the cloud response.' : 'Recomputed after decoding.'))));
    renderServerLog(box);
  }

  // server.log lines as the cloud server wrote them (newest first)
  function logText(e, stops) {
    const d = e.data || {};
    const srv = (S.status || {}).server || {};
    const timeoutMs = Number((srv.launcher || {}).timeout_ms) || 30000;
    switch (e.kind) {
      case 'response':
        return 'Response written: sequence ' + d.sequence + ' · request ' + hex16(d.request_sha256) + '… · response ' +
          hex16(d.response_payload_sha256) + '… · cloud compute ' +
          (d.cloud_ns !== undefined && d.cloud_ns !== null ? fmtDur(d.cloud_ns / 1e9) : '—');
      case 'connection_stop': {
        const st = stops.get(e.n) || {};
        if (st.idle) {
          return 'Idle: no new connection within ' + Math.round(timeoutMs / 1000) + ' s; waiting again (' + d.code + ', not an error)';
        }
        return 'Server ended the connection' + (st.session ? ' ' + st.session : '') + ': ' + (d.code || '');
      }
      case 'ready': return 'Server ready: port ' + d.port;
      case 'keylog_warning': return 'Demo-only TLS key log enabled (' + (d.path || 'tls_keys.log') + ')';
      case 'launcher_start':
        return 'Launcher: connection limit ' + (d.connections || '—') + ' · timeout ' + (d.timeout_ms ? d.timeout_ms + ' ms' : '—') +
          ' · key log ' + (d.keylog === 'on' ? 'on' : 'off');
      case 'launcher_exit': return 'Server exited (rc=' + (d.rc || '—') + ')';
      case 'stopped':
        return 'Server stopped: evaluated ' + fmtInt(d.evaluated) + ', wrote ' + fmtInt(d.responses_written) + ' responses, refused ' +
          fmtInt(d.rejected_connections) + ' connections';
      default: return en(e.text) || (e.kind || 'log line');
    }
  }

  function renderServerLog(box) {
    box.append(h('h3', null, 'Cloud log server.log ', src('output of the cloud server; times from the cloud clock')));
    if (!S.serverLog.length) {
      box.append(h('p', { class: 'empty' }, 'The cloud server has not written any log yet.'));
      return;
    }
    const stops = new Map((((S.status || {}).server || {}).stops || []).map((x) => [x.n, x]));
    // an idle wait: marked idle by the console, or (older lines the console no longer tracks) a TLS_DEADLINE stop that
    // belongs to no session
    const isIdle = (e) => {
      if (e.kind !== 'connection_stop') return false;
      const st = stops.get(e.n);
      return st ? !!st.idle : ((e.data || {}).code === 'TLS_DEADLINE');
    };
    // the idle waits (one line every 30 s while no board connects) are counted, not listed
    const idle = S.serverLog.filter(isIdle);
    const lines = S.serverLog.filter((e) => !isIdle(e)).slice(-8).reverse();
    const ul = h('ul', { class: 'loglines' });
    for (const e of lines) {
      ul.append(h('li', null, h('span', { class: 'mono t' }, clock(e.epoch)), ' ', logText(e, stops)));
    }
    if (idle.length) {
      const last = idle[idle.length - 1];
      ul.append(h('li', { class: 'idle-sum' }, 'Server idle, waiting for a new connection: ' + fmtInt(idle.length) +
        ' times (every 30 s; normal, not an error; latest ' + hms(last.epoch) + ')'));
    }
    box.append(ul);
    box.append(h('p', { class: 'note' }, 'The cloud log holds only hashes, compute times and connection states; the cloud server has no form answers, no CKKS key and no risk level, so it cannot write them.'));
  }

  // ------------------------------------------------------------------ timing
  function renderTiming(s) {
    const box = $('time-body');
    box.replaceChildren();
    if (!s) { box.append(h('p', { class: 'empty' }, 'No connection yet.')); return; }
    const p = s.phases || {};
    const end = p.fin || p.close || s.t_last;
    const sl = s.server_log || {};
    const phases = [
      ['hs', 'Handshake (TCP and TLS 1.3)', p.syn || s.t_first, p.client_finished],
      ['board', S.rehearsal ? 'Board encoding and encryption (PC rehearsal values; the cloud only sees a wait)'
        : 'Board encoding and PL encryption (the cloud only sees a wait)', p.client_finished, p.request_first],
      ['up', 'Upload request 393,472 B', p.request_first, p.request_last],
      ['cloud', 'Cloud compute and response', p.request_last, p.response_first],
      ['down', 'Download response 98,560 B', p.response_first, p.response_last],
      ['close', 'Close connection', p.response_last, end],
    ].filter((x) => x[2] && x[3] && x[3] >= x[2]);
    const t0 = p.syn || s.t_first;
    const total = end && t0 ? end - t0 : null;
    box.append(h('p', null, 'Connection ' + s.id + ': started ' + clock(t0) + ', total ' + fmtDur(total) + ' · ended by: ' +
      (CLOSE_EN[s.close_reason] || (s.state === 'open' ? 'in progress' : '—')), ' ', src('capture time stamps')));
    if (phases.length && total > 0) {
      const W = 640, H = 40;
      const g = sv('svg', { class: 'chart', viewBox: '0 0 ' + W + ' ' + H, role: 'img',
        'aria-label': 'Share of each connection phase on the wire' });
      for (const [cls, , a, b] of phases) {
        const x = (a - t0) / total * W;
        const w = Math.max((b - a) / total * W, 1.5);
        g.append(sv('rect', { class: 'ph ph-' + cls, x: x.toFixed(1), y: 4, width: w.toFixed(1), height: H - 8 }));
      }
      box.append(g);
    }
    const tb = h('tbody');
    for (const [cls, name, a, b] of phases) {
      tb.append(h('tr', null, h('td', null, h('span', { class: 'swatch sw-' + cls }), name),
        h('td', { class: 'num' }, fmtDur(b - a))));
    }
    if (sl.cloud_ns !== undefined && sl.cloud_ns !== null) {
      tb.append(h('tr', null, h('td', null, h('span', { class: 'swatch sw-cloud' }), 'of which cloud compute Σ W·ct + B ', src('server.log')),
        h('td', { class: 'num' }, fmtDur(sl.cloud_ns / 1e9))));
    }
    box.append(h('table', null, h('thead', null, h('tr', null, h('th', null, 'Phase'), h('th', { class: 'num' }, 'Time'))), tb));
    box.append(h('p', { class: 'note' }, 'Times come from the capture time stamps of the cloud PC; the exact board times of key generation, PL load, encoding and encryption appear only on the owner screen.'));
  }

  // ------------------------------------------------------------------ energy
  // The chart range follows the run, not the wall clock: while a live run is not sealed, the last 120 s up to the
  // newest sample; in a replay and after the seal, every session with 10 s on each side, or the selected session
  // (after the operator picks one) with 10 s on each side.
  function energyView(s) {
    const first = S.probe[0][0], last = S.probe[S.probe.length - 1][0];
    if (S.mode === 'live' && S.seal.state !== 'sealed') {
      return { lo: last - PROBE_WINDOW_S, hi: last, live: true, text: 'the last 120 s (live)' };
    }
    if (!S.follow && s && (s.t_syn || s.t_first)) {
      const a = s.t_syn || s.t_first, b = s.t_end || s.t_last || a;
      return { lo: a - VIEW_MARGIN_S, hi: b + VIEW_MARGIN_S, live: false, text: 'connection ' + s.id + ' and ' + VIEW_MARGIN_S + ' s around it' };
    }
    const spans = S.order.map((id) => S.sessions.get(id)).map((x) => [x.t_syn || x.t_first, x.t_end || x.t_last])
      .filter((p) => p[0] && p[1]);
    if (spans.length) {
      return { lo: Math.min(...spans.map((p) => p[0])) - VIEW_MARGIN_S,
        hi: Math.max(...spans.map((p) => p[1])) + VIEW_MARGIN_S, live: false,
        text: 'all connections, from ' + VIEW_MARGIN_S + ' s before the first to ' + VIEW_MARGIN_S + ' s after the last' };
    }
    return { lo: first, hi: Math.max(last, first + 1), live: false, text: 'the whole probe record' };
  }

  function renderEnergy(s) {
    const box = $('energy-body');
    box.replaceChildren();
    const pr = (S.status || {}).probe || {};
    if (!S.probe.length) {
      box.append(h('p', { class: 'empty' }, pr.state === 'off' || !pr.state ? 'No energy probe is configured for this run.' :
        'The energy probe has no data (' + (en(pr.message) || pr.state) + ').'));
      return;
    }
    const view = energyView(s);
    const lo = view.lo, hi = view.hi, span = Math.max(hi - lo, 1);
    const pts = S.probe.filter((r) => r[0] >= lo && r[0] <= hi);
    const ps = pts.map((r) => r[1]).concat(S.idleMw ? [S.idleMw] : []);
    let pmin = ps.length ? Math.min(...ps) : 0, pmax = ps.length ? Math.max(...ps) : 1000;
    const pad = Math.max((pmax - pmin) * 0.1, 50);
    pmin -= pad; pmax += pad;
    // one SVG unit = one CSS pixel, so that the 18 px chart labels are drawn at 18 px
    const W = Math.max(320, Math.floor(box.clientWidth || 640)), H = 250, L = 84, R = 10, B = 34, T = 26;
    const X = (t) => L + (t - lo) / span * (W - L - R);
    const Y = (p) => T + (1 - (p - pmin) / (pmax - pmin)) * (H - T - B);
    const g = sv('svg', { class: 'chart', width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img',
      'aria-label': 'KV260 12 V input power, ' + view.text + ' (' + hms(lo) + ' to ' + hms(hi) +
        '); connections marked by SYN and FIN' });
    g.append(sv('line', { class: 'axis', x1: L, y1: H - B, x2: W - R, y2: H - B }));
    g.append(sv('line', { class: 'axis', x1: L, y1: T, x2: L, y2: H - B }));
    // clock-time ticks (host clock of the cloud PC, the same clock as the capture time stamps)
    const tick = AXIS_STEPS_S.find((x) => span / x <= Math.max(2, Math.floor((W - L - R) / 120))) ||
      AXIS_STEPS_S[AXIS_STEPS_S.length - 1];
    for (let t = Math.ceil(lo / tick) * tick; t <= hi; t += tick) {
      const x = X(t);
      g.append(sv('line', { class: 'tick', x1: x.toFixed(1), y1: H - B, x2: x.toFixed(1), y2: H - B + 5 }));
      if (x - L > 30 && W - R - x > 30) g.append(sv('text', { x: x.toFixed(1), y: H - 8, 'text-anchor': 'middle' }, hms(t)));
    }
    // session labels above the plot: the selected session always, the others only where they do not crowd a label
    const selSess = S.sessions.get(S.selected);
    const selX = selSess && (selSess.t_syn || selSess.t_first) ? X(Math.max(selSess.t_syn || selSess.t_first, lo)) : null;
    let lastLabel = -Infinity;
    for (const id of S.order) {
      const x = S.sessions.get(id);
      const a = (x.t_syn || x.t_first);
      const open = !x.t_end;
      const b = x.t_end || (S.probe.length ? S.probe[S.probe.length - 1][0] : a);   // open: up to the newest sample
      if (!a || b < lo || a > hi) continue;
      const sel = x.id === S.selected;
      const win = (x.energy && x.energy.window) || [a - 2, b + 0.5];
      const wa = Math.max(win[0], lo), wb = Math.min(win[1], hi);
      g.append(sv('rect', { class: 'win' + (sel ? ' sel' : ''), x: X(wa).toFixed(1), y: T,
        width: Math.max(X(wb) - X(wa), 1).toFixed(1), height: H - T - B }));
      if (a >= lo) g.append(sv('line', { class: 'syn' + (sel ? ' sel' : ''), x1: X(a).toFixed(1), y1: T, x2: X(a).toFixed(1), y2: H - B }));
      if (!open && b <= hi) g.append(sv('line', { class: 'fin', x1: X(b).toFixed(1), y1: T, x2: X(b).toFixed(1), y2: H - B }));
      const lx = X(Math.max(a, lo));
      if (sel || (lx - lastLabel >= 44 && (selX === null || Math.abs(lx - selX) >= 44))) {
        g.append(sv('text', { x: (lx + 3).toFixed(1), y: T - 6, class: sel ? 'sel' : null }, id));
        if (!sel) lastLabel = lx;
      }
    }
    if (S.idleMw) g.append(sv('line', { class: 'idle', x1: L, y1: Y(S.idleMw).toFixed(1), x2: W - R, y2: Y(S.idleMw).toFixed(1) }));
    const step = Math.max(1, Math.floor(pts.length / 900));
    if (pts.length) {
      g.append(sv('polyline', { class: 'power', points: pts.filter((_, i) => i % step === 0).map((r) =>
        X(r[0]).toFixed(1) + ',' + Y(r[1]).toFixed(1)).join(' ') }));
    }
    g.append(sv('text', { x: 4, y: T + 14 }, (pmax / 1000).toFixed(2) + ' W'));
    g.append(sv('text', { x: 4, y: H - B }, (pmin / 1000).toFixed(2) + ' W'));
    box.append(g);
    box.append(h('p', null, 'Chart range: ' + view.text + ', ' + hms(lo) + ' to ' + hms(hi) + ' (cloud PC clock)' +
      (pts.length ? '' : '; the probe record does not cover this range')));
    const lastRow = S.probe[S.probe.length - 1];
    box.append(h('p', null, (view.live ? 'Current power ' : 'Last sample ') + (lastRow ? (lastRow[1] / 1000).toFixed(2) + ' W' : '—') +
      (view.live || !lastRow ? '' : ' (' + hms(lastRow[0]) + ')') + ' · idle median ' +
      (S.idleMw ? (S.idleMw / 1000).toFixed(2) + ' W' : '—') + ' ', src('INA228 probe, host time stamps')));
    const shift = Number(pr.shift_s) || 0;
    if (shift) {
      box.append(h('p', { class: 'note' }, 'The probe record of this replay comes from another measurement, shifted by ' +
        fmtInt(Math.round(shift)) + ' s to line up with the capture. It only exercises the screen; it is not the measured energy of these connections.'));
    }
    // live: the latest sessions; replay and sealed: the sessions inside the chart range
    const rows = S.order.map((id) => S.sessions.get(id)).filter((x) => x.energy && (view.live ||
      ((x.t_syn || x.t_first) <= hi && (x.t_end || hi) >= lo))).slice(-6);
    if (rows.length) {
      const tb = h('tbody');
      for (const x of rows) {
        const e = x.energy;
        tb.append(h('tr', null, h('td', null, x.id), h('td', { class: 'num' },
          e.duration_s === null || e.duration_s === undefined ? '—' : e.duration_s.toFixed(1) + ' s'),
          h('td', { class: 'num' }, e.delta_j === null || e.delta_j === undefined ? '—' : '≈ ' + e.delta_j.toFixed(2) + ' J'),
          h('td', null, e.covered ? '' : 'probe data incomplete')));
      }
      box.append(h('table', null, h('thead', null, h('tr', null, h('th', null, 'Connection'), h('th', { class: 'num' }, 'Window'),
        h('th', { class: 'num' }, 'ΔE'), h('th', null, ''))), tb));
    }
    box.append(h('p', { class: 'note' }, 'ΔE ≈ the change in INA228 accumulated energy over [SYN − 2 s, FIN + 0.5 s], minus the idle median power. The probe gives about 10 samples per second and one form is close to the measurement noise, so every value is marked "≈".'));
  }

  // ------------------------------------------------------------------ checks
  function factText(name, f) {
    if (!f) return '';
    switch (name) {
      case 'G2': return (f.version === '0x0304' ? 'TLS 1.3' : (f.version || '')) + ' · ' + suiteName(f.suite) + ' · SNI ' +
        (f.sni || '—') + (f.native_crosscheck ? ' · independent decryptor cross-check ' + f.native_crosscheck : '');
      case 'G3': return 'application data ' + fmtB((f.app_bytes_up || 0) + (f.app_bytes_down || 0)) + ', of which EFHEW001 frames ' +
        fmtB(f.accounted_bytes);
      case 'G4': return ['request_id', 'request_hash', 'session_binding', 'response_binding'].map((k) =>
        k + (f[k + '_ok'] === true ? ' ✓' : (f[k + '_ok'] === false ? ' ✗' : ' —'))).join(' · ');
      case 'G5': return f.bit_exact ? fmtInt(f.words) + ' words bit-identical' : (f.bit_exact === false ? fmtInt(f.mismatched_words) +
        ' words differ' : '');
      case 'G6': return fmtInt(f.uniform_limbs) + ' / ' + fmtInt(f.limbs) + ' limbs uniform · non-canonical residues ' +
        fmtInt(f.noncanonical_words);
      case 'G8': return f.client_close_notify ? 'after the response the client sent only close_notify' : '';
      default: return '';
    }
  }

  function renderGates(s) {
    const box = $('gates-body');
    box.replaceChildren();
    const res = s && (s.decode || {}).result;
    if (res) {
      const cls = res.classification;
      const tb = h('tbody');
      for (const g of QUICK) {
        const d = (res.gates || {})[g];
        if (!d) continue;
        const na = cls === 'handshake_only' && g !== 'G2';
        const probs = ((d.facts || {}).problems || []).concat((d.facts || {}).incomplete || []).map(problemText);
        tb.append(h('tr', null, h('td', null, g), h('td', null, gateTitle(g, d)),
          h('td', null, na ? h('span', { class: 'gate' }, '– not applicable (handshake only)') : gateBadge(d.status)),
          h('td', null, na ? '' : factText(g, d.facts), probs.length ? h('div', { class: 'muted' }, probs.join('; ')) : null)));
      }
      box.append(h('p', null, 'Live checks of connection ' + s.id + ' (run by the console on the capture copy and the key log):'));
      box.append(h('table', { class: 'gates' }, h('thead', null, h('tr', null, h('th', null, 'Gate'), h('th', null, 'Check'),
        h('th', null, 'Result'), h('th', null, 'Basis'))), tb));
    } else if (s && (s.decode || {}).state === 'notls') {
      box.append(h('p', { class: 'empty' }, 'This connection has no TLS records, so there is nothing to check.'));
    } else {
      box.append(h('p', { class: 'empty' }, s ? 'After this connection is decoded, this panel lists the results of G2 to G8.' : 'No connection yet.'));
    }
    const v = S.verify || {};
    if (v.gates && Object.keys(v.gates).length) {
      box.append(h('h3', null, 'Full verification after the seal (efhe_verify.py)'));
      const tb = h('tbody');
      for (const g of ALL_GATES) {
        const d = v.gates[g];
        if (!d) continue;
        tb.append(h('tr', null, h('td', null, g), h('td', null, gateTitle(g, d)), h('td', null, gateBadge(d.status))));
      }
      box.append(h('table', { class: 'gates' }, tb));
      box.append(h('p', null, 'Overall verdict: ' + (v.verdict || '—') + (v.evidence_pass ? ' (G0 to G10 all pass)' : '')));
    }
  }

  // ------------------------------------------------------------------ seal
  function renderSeal() {
    const box = $('seal-body');
    box.replaceChildren();
    const st = S.seal || {};
    const v = S.verify || {};
    const openNow = S.order.map((id) => S.sessions.get(id)).filter((x) => x.state === 'open');
    const btnSeal = $('btn-seal'), btnVerify = $('btn-verify');
    const sec = $('seal-section');
    if (sec) sec.hidden = S.mode === 'replay';         // a replay neither seals nor verifies: no dead buttons on stage
    if (S.mode === 'replay') {
      box.append(h('p', null, 'Replay mode: this page shows an existing evidence folder; it neither seals nor verifies.'));
    } else {
      box.append(h('p', null, 'Sealing stops the live parser, dumpcap, the cloud server and the energy probe in turn, then efhe_seal.py computes the SHA-256 of capture.pcapng. The seal record must come before any third party uses the key log.'));
    }
    const stateText = { none: 'not sealed', running: 'sealing…', sealed: 'sealed', failed: 'seal failed', unreadable: 'seal record unreadable' };
    const msg = en(st.message);
    box.append(h('p', null, 'State: ' + (stateText[st.state] || st.state || '—') + (msg ? ' (' + msg + ')' : '')));
    if (st.capture) {
      box.append(h('p', null, 'Capture stopped: packets ' + fmtInt(st.capture.received) + ' · dropped ' +
        (st.capture.dropped === null || st.capture.dropped === undefined ? '—' : fmtInt(st.capture.dropped))));
    }
    if (st.sha256) {
      box.append(h('p', null, 'EFHE_CAPTURE_SEALED sha256 ='));
      box.append(h('p', { class: 'seal-hash' }, st.sha256));
      box.append(h('p', { class: 'note' }, 'Photograph or copy this hash: with it, anyone can later confirm that the capture file is unchanged.'));
    }
    if (st.state === 'sealed') {
      const b = S.board || {};
      box.append(h('p', null, b.state === 'joined' ? 'Board public record fetched: ' + fmtInt(b.rows) + ' rows, ' +
        fmtInt(b.disclosures) + ' fictional disclosures.' : 'Next: fetch the board public record and the fictional disclosures with board_files.py fetch-public, then press "Verify".'));
    }
    if (v.state && v.state !== 'none') {
      const vt = { running: 'verifying…', done: 'done', failed: 'failed' }[v.state] || v.state;
      box.append(h('p', null, 'Verification: ' + vt + (v.verdict ? ' · verdict ' + v.verdict : '') +
        (v.evidence_pass === true ? ' · EFHE_EVIDENCE_PASS' : (v.evidence_pass === false ? ' · not all passed' : ''))));
      if (v.report_html) box.append(h('p', null, h('a', { href: '/evidence/report.html', target: '_blank', rel: 'noopener' }, 'Open report.html')));
    }
    const lines = (st.lines || []).concat(v.lines || []).filter((x) => /^EFHE_/.test(x));
    if (lines.length) box.append(h('div', { class: 'lines' }, lines.join('\n')));
    btnSeal.disabled = S.mode !== 'live' || st.state === 'running' || st.state === 'sealed' || openNow.length > 0;
    btnSeal.title = openNow.length ? 'A connection is still open; seal after it ends.' : '';
    btnVerify.disabled = S.mode !== 'live' || st.state !== 'sealed' || v.state === 'running';
  }

  // ------------------------------------------------------------------ render
  // ------------------------------------------------------------------ paper figures
  const kB = (n) => (n === null || n === undefined || !isFinite(n)) ? '—' : fmtInt(n) + ' B';
  function clear(id) { const g = $(id); if (g) g.replaceChildren(); return g; }
  function T(g, x, y, text, cls, anchor) {
    const t = sv('text', { x, y, class: cls || null, 'text-anchor': anchor || 'start' }, text);
    g.append(t); return t;
  }
  function R(g, x, y, w, hh, cls, tip) {
    const r = sv('rect', { x, y, width: Math.max(0, w), height: hh, class: cls });
    if (tip) r.append(sv('title', {}, tip));
    g.append(r); return r;
  }
  function L(g, x1, y1, x2, y2, cls) { const l = sv('line', { x1, y1, x2, y2, class: cls }); g.append(l); return l; }
  function arrowHead(g, x, y, dir, cls) {               // dir 1 = right, -1 = left
    g.append(sv('path', { d: `M${x} ${y} l${-12 * dir} -6 l0 12 z`, class: cls || 'c-cipher' }));
  }
  function forms() { return S.order.map((id) => S.sessions.get(id)).filter((x) => x && (x.signature || {}).classification === 'form'); }
  // one size per direction on the surface: the ciphertext frames (decoded when available, else the protocol's sizes);
  // the exact TLS byte counts stay in the technical details
  const FRAME_UP = 393472, FRAME_DOWN = 98560;
  function frameSizes(s) {
    const fr = ((s && (s.decode || {}).result) || {}).frames || [];
    const get = (kind, dflt) => { const f = fr.find((x) => x.kind === kind); return f ? (f.bytes || f.length || dflt) : dflt; };
    return { up: get('request', FRAME_UP), down: get('response', FRAME_DOWN) };
  }
  const approxKB = (n) => 'about ' + Math.round(n / 1000) + ' KB';
  // rough text width in SVG units (wide characters full width, others about half), to keep labels inside a figure
  const textW = (t, px) => [...String(t)].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e7f ? px : px * 0.55), 0);

  // summary: one sentence and a booktabs row of key figures
  function renderSummary(s) {
    const head = $('kpi-head'), row = $('kpi-row');
    head.replaceChildren(); row.replaceChildren();
    const add = (k, v, cap, cls) => {
      head.append(h('th', null, k));
      row.append(h('td', { class: cls || null }, v, h('small', null, cap)));
    };
    const all = S.order.map((id) => S.sessions.get(id)).filter(Boolean);
    add('Forms received', fmtInt(forms().length), 'of ' + fmtInt(all.length) + ' connections', null);
    if (!s) {
      $('hero-sub').textContent = 'Waiting for the first form. This updates live when a form is sent from the KV260 screen.';
      add('Inside TLS', '—', 'no form yet', 'v-wait'); add('Fingerprints', '—', 'no form yet', 'v-wait');
      add('Automatic checks', '—', 'no form yet', 'v-wait');
    } else {
      const fs = frameSizes(s);
      $('hero-sub').textContent = 'Latest form: the network carried only ' + approxKB(fs.up) + ' up and ' + approxKB(fs.down) +
        ' back, all ciphertext; the cloud holds no CKKS key and cannot see the answers.';
      const res = (s.decode || {}).result;
      const frames = (res && res.frames) || [];
      if (frames.length) add('Inside TLS', 'still ciphertext', 'the cloud cannot open it either', 'v-ok');
      else add('Inside TLS', 'checking', sessState(s)[0], 'v-wait');
      const cs = (s.hashes || {}).capture_server || {};
      if (cs.request === true && cs.response === true) add('Fingerprints', '✓ identical', 'capture = cloud log', 'v-ok');
      else if (cs.request === false || cs.response === false) add('Fingerprints', '✗ mismatch', 'capture ≠ cloud log', 'v-bad');
      else add('Fingerprints', 'comparing', 'after opening TLS', 'v-wait');
      const gates = (res && res.gates) || {};
      const run = QUICK.filter((g) => gates[g]);
      const pass = run.filter((g) => gates[g].status === 'PASS').length;
      if (run.length) add('Automatic checks', pass + ' / ' + run.length, pass === run.length ? 'all passed' : 'some failed',
        pass === run.length ? 'v-ok' : 'v-bad');
      else add('Automatic checks', '—', 'after opening TLS', 'v-wait');
    }
    // board power is not repeated here: the data-flow tab shows it live next to the drawing of the board
  }

  // live numbers of the overview figure (only the fields the page has)
  function renderOverview(s) {
    const set = (id, t) => { const e = $(id); if (e) e.textContent = t; };
    const fs = frameSizes(s);
    set('ov-up', s ? approxKB(fs.up) : '—');
    set('ov-down', s ? approxKB(fs.down) : '—');
    const sl = (s && s.server_log) || {};
    set('ov-cloud', sl.cloud_ns !== undefined && sl.cloud_ns !== null ? fmtDur(sl.cloud_ns / 1e9) : '—');
  }

  // the TLS records an eavesdropper sees
  function renderWireFig(s) {
    const g = clear('fig-wire'); if (!g) return;          // not on this page
    const W = 680, X0 = 150, X1 = W - 10;
    if (!s || !(s.records || []).length) { T(g, W / 2, 150, 'No demo connection captured yet', 't-muted', 'middle'); return; }
    const rows = [['up', 'Upload', 'KV260 → cloud', 60], ['down', 'Return', 'cloud → KV260', 170]];
    const n = Math.max(...rows.map(([d]) => s.records.filter((r) => r.dir === d).length), 1);
    const cw = Math.min(18, (X1 - X0) / n);
    const grp = (r) => r.group === 'limb' ? 'limb' : r.group === 'hdr' ? 'hdr' : r.group === 'close' ? 'close' : 'hs';
    for (const [d, a, b, y] of rows) {
      T(g, 0, y + 20, a, 't-bold'); T(g, 0, y + 44, b, 'small');
      const recs = s.records.filter((r) => r.dir === d);
      const spans = [];
      recs.forEach((r, i) => {
        const k = grp(r), x = X0 + i * cw, hgt = k === 'close' ? 14 : (k === 'hs' ? 30 : 46);
        R(g, x, y + 46 - hgt + 4, cw - 1.5, hgt, k === 'limb' ? 'c-cipher' : 'c-' + k, recLabel(r) + ' · ' + fmtB(r.len));
        const last = spans[spans.length - 1];
        if (last && last.k === k) { last.n++; last.b += r.len; last.x1 = x + cw; } else spans.push({ k, n: 1, b: r.len, x0: x, x1: x + cw, len: r.len });
      });
      for (const sp of spans) {                         // brace under each run of records of one kind
        if (sp.x1 - sp.x0 < 8) continue;
        const yb = y + 58;
        g.append(sv('path', { d: `M${sp.x0} ${yb} q0 6 6 6 L${sp.x1 - 7} ${yb + 6} q6 0 6 -6`, class: 'brace' }));
        const label = sp.k === 'limb' ? sp.n + ' ciphertext records' : sp.k === 'hdr' ? '' : sp.k === 'close' ? '' : 'handshake';
        if (label && sp.x1 - sp.x0 > 30) T(g, (sp.x0 + sp.x1) / 2, yb + 30, label, 'small', 'middle');
      }
    }
    const lg = [['c-hs', 'Handshake'], ['c-hdr', 'Public header'], ['c-cipher', 'CKKS ciphertext'], ['c-close', 'Close notify']];
    lg.forEach(([c, t], i) => { R(g, 10 + i * 168, 272, 16, 16, c); T(g, 32 + i * 168, 287, t, 'small'); });
  }

  // frame composition after the key log opens TLS
  function renderFrameFig(s) {
    const g = clear('fig-frame'); if (!g) return;          // not on this page
    const W = 680, X0 = 130, X1 = W - 12, SPAN = X1 - X0;
    const res = s && (s.decode || {}).result;
    const frames = (res && res.frames) || [];
    if (!frames.length) { T(g, W / 2, 150, s ? 'Waiting to decode: ' + sessState(s)[0] : 'No connection yet', 't-muted', 'middle'); return; }
    const LIMB = 16384, HDR = 256, CT = 6 * LIMB;
    const total = HDR + 4 * CT;
    const scale = SPAN / total;
    const feats = ((S.model || {}).features || ['GenHlth', 'HighBP', 'BMI', 'Age']).map((f) => FEATURE_SHORT[f] || f);
    const fs = frameSizes(s);
    const bar = (y, cts, label, sub) => {
      T(g, 0, y + 24, label, 't-bold'); T(g, 0, y + 48, sub, 'small');
      let x = X0;
      R(g, x, y, Math.max(6, HDR * scale), 40, 'c-hdr', 'Public header 256 B (format and model id; no answers)');
      x += Math.max(6, HDR * scale);
      for (let c = 0; c < cts; c++) {
        const name = cts > 1 ? (feats[c] || 'Ciphertext ' + (c + 1)) : 'Result';
        R(g, x, y, CT * scale - 3, 40, 'c-cipher', name + ': CKKS ciphertext 98,304 B');
        for (let k = 1; k < 6; k++) L(g, x + k * LIMB * scale, y + 2, x + k * LIMB * scale, y + 38, 'sep');
        T(g, x + CT * scale / 2, y - 8, name, 'small', 'middle');
        x += CT * scale;
      }
      return x;
    };
    bar(40, 4, 'Upload', approxKB(fs.up));
    T(g, X0, 104, '= public header 256 B + 4 answer ciphertexts (98,304 B each)', 'small');
    bar(150, 1, 'Return', approxKB(fs.down));
    T(g, X0, 214, '= public header 256 B + 1 result ciphertext (98,304 B)', 'small');
    T(g, X0, 262, '✓ Both directions: CKKS ciphertext only.', 't-ok t-bold');
    const lg = [['c-hdr', 'Public header'], ['c-cipher', 'CKKS ciphertext']];
    lg.forEach(([c, t], i) => { R(g, X0 + i * 200, 278, 16, 16, c); T(g, X0 + 22 + i * 200, 293, t, 'small'); });
  }

  // (a) the affine function on ciphertexts, (b) residue uniformity
  function renderCloudFig(s) {
    const g = clear('fig-cloud'); if (!g) return;          // not on this page
    const m = S.model || {};
    const feats = (m.features || ['GenHlth', 'HighBP', 'BMI', 'Age']).map((f) => FEATURE_SHORT[f] || f);
    T(g, 0, 22, '(a)', 't-bold');
    feats.forEach((f, i) => {
      const y = 44 + i * 52;
      R(g, 0, y, 186, 38, 'box'); T(g, 93, y + 26, 'Encrypted ' + f, 'small', 'middle');
      L(g, 186, y + 19, 244, 140, 'arrow');
    });
    T(g, 290, 100, '× weight', 'small t-cipher', 'middle');
    g.append(sv('circle', { cx: 268, cy: 140, r: 24, class: 'box' })); T(g, 268, 148, 'Σ', 't-bold', 'middle');
    L(g, 292, 140, 340, 140, 'arrow'); arrowHead(g, 344, 140, 1); T(g, 316, 124, '+ B', 'small t-cipher', 'middle');
    // the output is still a ciphertext: say so in the box, so it is not read as the plaintext result
    R(g, 346, 110, 98, 60, 'box'); T(g, 395, 136, 'Encrypted', 'small', 'middle'); T(g, 395, 160, 'result', 'small', 'middle');
    const sl = (s && s.server_log) || {};
    T(g, 10, 270, 'Cloud compute ' + (sl.cloud_ns !== undefined && sl.cloud_ns !== null ? fmtDur(sl.cloud_ns / 1e9) : '—'), 'small');
    T(g, 10, 294, 'The cloud holds no CKKS key', 't-cipher t-bold');
    // (b)
    T(g, 456, 22, '(b)', 't-bold');
    const g6 = s && ((((s.decode || {}).result || {}).gates || {}).G6 || {}).facts || {};
    const hist = g6.histogram || [];
    const bx = 476, by = 192, bw = 196, bh = 146;
    L(g, bx, by, bx + bw, by, 'axis'); L(g, bx, by, bx, by - bh, 'axis');
    if (hist.length) {
      const mx = Math.max(...hist, 1), w = bw / hist.length;
      hist.forEach((v, i) => R(g, bx + i * w + 0.5, by - v / mx * (bh - 10), w - 1, v / mx * (bh - 10), 'c-cipher'));
      T(g, bx + 4, by - bh - 6, 'count', 'small');
      T(g, bx, by + 20, 'low', 'small', 'middle'); T(g, bx + bw, by + 20, 'high', 'small', 'end');
      T(g, bx + bw / 2, by + 20, 'value (' + hist.length + ' bins)', 'small', 'middle');
      // plain words for the audience: the 24 RNS limbs are "blocks", passing the uniformity tests is "look random"
      T(g, bx + bw / 2, by + 56, g6.uniform_limbs === g6.limbs ? '✓ all ' + fmtInt(g6.limbs) + ' look random'
        : fmtInt(g6.uniform_limbs) + ' / ' + fmtInt(g6.limbs) + ' look random',
        g6.uniform_limbs === g6.limbs ? 't-ok t-bold' : 'small', 'middle');
      T(g, bx + bw / 2, by + 82, 'no trace of the answers', 'small', 'middle');
    } else {
      T(g, bx + bw / 2, by - bh / 2, 'shown after decoding', 't-muted', 'middle');
    }
  }

  // phase timeline on the wire
  function renderTimeFig(s) {
    const g = clear('fig-time'); if (!g) return;          // not on this page
    const W = 680, X0 = 200, X1 = W - 90;
    if (!s) { T(g, W / 2, 150, 'No connection yet', 't-muted', 'middle'); return; }
    const p = s.phases || {}, end = p.fin || p.close || s.t_last, t0 = p.syn || s.t_first;
    const CLOUD = 'Cloud processing';
    const ph = [['c-hs', 'Handshake', t0, p.client_finished], ['c-plain', 'KV260 encrypting', p.client_finished, p.request_first],
      ['c-cipher', 'Upload ciphertext', p.request_first, p.request_last], ['c-cloud', CLOUD, p.request_last, p.response_first],
      ['c-down', 'Return result', p.response_first, p.response_last], ['c-close', 'Close', p.response_last, end]]
      .filter((x) => x[2] && x[3] && x[3] >= x[2]);
    const cloudNs = (s.server_log || {}).cloud_ns;
    if (!ph.length || !end || !t0) { T(g, W / 2, 150, 'Connection in progress', 't-muted', 'middle'); return; }
    const total = end - t0, sc = (X1 - X0) / total;
    const rowH = 34, y0 = 16;
    // axis with ticks in ms
    const ms = total * 1000, steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
    const step = steps.find((x) => ms / x <= 6) || 10000;
    const ya = y0 + ph.length * rowH + 6;
    L(g, X0, ya, X1, ya, 'axis');
    for (let v = 0; v <= ms + 1e-9; v += step) {
      const x = X0 + v / 1000 * sc; L(g, x, ya, x, ya + 6, 'axis'); L(g, x, y0 - 6, x, ya, 'grid');
      T(g, x, ya + 26, fmtInt(v), 'small', 'middle');
    }
    T(g, (X0 + X1) / 2, ya + 50, 'Time (ms from connection start)', 'small', 'middle');
    ph.forEach(([c, name, a, b], i) => {
      const y = y0 + i * rowH;
      T(g, X0 - 12, y + 24, name, 'small', 'end');
      const xa = X0 + (a - t0) * sc, xb = X0 + (b - t0) * sc;
      R(g, xa, y + 6, Math.max(2, xb - xa), rowH - 14, c);
      const label = fmtDur(b - a) + (name === CLOUD && cloudNs !== undefined && cloudNs !== null ?
        ' (compute ' + fmtDur(cloudNs / 1e9) + ')' : '');
      if (xb + 8 + textW(label, 18) <= W - 2) T(g, xb + 8, y + 24, label, 'small');
      else T(g, xa - 8, y + 24, label, 'small', 'end');     // no room on the right: in front of the bar
    });
  }

  // whole-board power
  function renderEnergyFig(s) {
    const g = clear('fig-energy'); if (!g) return;          // not on this page
    const W = 1400, H = 300, X0 = 80, X1 = W - 20, Y0 = 20, Y1 = H - 56;
    if (!S.probe.length) { T(g, W / 2, H / 2, 'No energy probe data yet', 't-muted', 'middle'); return; }
    const v = energyView(s);
    const pts = S.probe.filter((r) => r[0] >= v.lo && r[0] <= v.hi && isFinite(r[1]));
    if (!pts.length) { T(g, W / 2, H / 2, 'No probe data in this period', 't-muted', 'middle'); return; }
    const ws = pts.map((r) => r[1] / 1000);
    let lo = Math.min(...ws), hi = Math.max(...ws);
    const pad = Math.max(0.05, (hi - lo) * 0.15); lo -= pad; hi += pad;
    const x = (t) => X0 + (t - v.lo) / Math.max(1e-6, v.hi - v.lo) * (X1 - X0);
    const y = (w) => Y1 - (w - lo) / (hi - lo) * (Y1 - Y0);
    for (const f of forms()) {                        // form connection windows: a shade, a line and a label
      const a = f.t_syn || f.t_first, b = f.t_end || f.t_last;
      if (a && b && b >= v.lo && a <= v.hi) {
        const xa = x(Math.max(a, v.lo));
        R(g, xa, Y0, Math.max(3, x(Math.min(b, v.hi)) - xa), Y1 - Y0, 'win');
        L(g, xa, Y0 + 26, xa, Y1, 'mark');
        T(g, xa + 6, Y0 + 44, 'Form transfer', 'small t-cipher');
      }
    }
    const ystep = [0.05, 0.1, 0.2, 0.25, 0.5, 1].find((st) => (hi - lo) / st <= 6) || 1;
    for (let w = Math.ceil(lo / ystep) * ystep; w <= hi; w += ystep) {
      L(g, X0, y(w), X1, y(w), 'grid'); T(g, X0 - 10, y(w) + 6, w.toFixed(2), 'small', 'end');
    }
    const span = v.hi - v.lo, xs = AXIS_STEPS_S.find((st) => span / st <= 8) || 3600;
    for (let t = Math.ceil(v.lo / xs) * xs; t <= v.hi; t += xs) {
      L(g, x(t), Y1, x(t), Y1 + 6, 'axis'); T(g, x(t), Y1 + 28, hms(t), 'small', 'middle');
    }
    L(g, X0, Y1, X1, Y1, 'axis'); L(g, X0, Y0, X0, Y1, 'axis');
    T(g, 18, (Y0 + Y1) / 2, 'Power (W)', 'small', 'middle').setAttribute('transform', `rotate(-90 18 ${(Y0 + Y1) / 2})`);
    if (S.idleMw) L(g, X0, y(S.idleMw / 1000), X1, y(S.idleMw / 1000), 'idle');
    g.append(sv('polyline', { class: 'line', points: pts.map((r) => x(r[0]).toFixed(1) + ',' + y(r[1] / 1000).toFixed(1)).join(' ') }));
    const last = pts[pts.length - 1];
    T(g, X1, Y0 + 4, (v.live ? 'Now ' : 'Last sample ') + (last[1] / 1000).toFixed(2) + ' W' +
      (S.idleMw ? ' · idle ' + (S.idleMw / 1000).toFixed(2) + ' W (dashed)' : ''), 'small', 'end');
  }

  // three-way hashes
  function renderHashTable(s) {
    const t = $('tbl-hash');
    t.replaceChildren();
    t.append(h('thead', null, h('tr', null, h('th', null, 'Source'), h('th', null, 'Upload fingerprint'), h('th', null, 'Return fingerprint'),
      h('th', { class: 'nw' }, 'vs. capture'))));
    const tb = h('tbody');
    if (!s) { tb.append(h('tr', null, h('td', { colspan: 4, class: 'muted' }, 'No connection yet'))); t.append(tb); return; }
    const hs = s.hashes || {}, cap = hs.capture || {}, log = hs.server_log || {}, bd = hs.board || {};
    const cs = hs.capture_server || {}, cb = hs.capture_board || {};
    const mark = (a, b) => (a === true && b === true) ? h('span', { class: 'v-ok nw' }, '✓ same') :
      (a === false || b === false) ? h('span', { class: 'v-bad nw' }, '✗ different') : h('span', { class: 'v-wait nw' }, '… pending');
    tb.append(h('tr', null, h('td', { class: 'nw' }, 'Wireshark capture'), h('td', { class: 'mono' }, hex16(cap.request)),
      h('td', { class: 'mono' }, hex16(cap.response)), h('td', { class: 'nw' }, '(reference)')));
    tb.append(h('tr', null, h('td', null, 'Cloud log'), h('td', { class: 'mono' }, hex16(log.request)),
      h('td', { class: 'mono' }, hex16(log.response)), h('td', { class: 'nw' }, mark(cs.request, cs.response))));
    tb.append(h('tr', null, h('td', null, 'KV260 public record'), h('td', { class: 'mono' }, hex16(bd.request)),
      h('td', { class: 'mono' }, hex16(bd.response)),
      h('td', { class: 'nw' }, S.seal.state === 'sealed' ? mark(cb.request, cb.response) : h('span', { class: 'v-wait nw' }, 'after the seal'))));
    t.append(tb);
  }

  // live gates (and the full verification after the seal)
  function renderGatesTable(s) {
    const t = $('tbl-gates');
    t.replaceChildren();
    t.append(h('thead', null, h('tr', null, h('th', { class: 'nw' }, '#'), h('th', null, 'Check'), h('th', { class: 'nw' }, 'Result'))));
    const tb = h('tbody');
    const v = S.verify || {};
    const full = v.gates && Object.keys(v.gates).length;
    const res = s && (s.decode || {}).result;
    const src = full ? v.gates : ((res && res.gates) || {});
    const list = (full ? ALL_GATES : QUICK).filter((g) => src[g]);
    if (!list.length) tb.append(h('tr', null, h('td', { colspan: 3, class: 'muted' }, s ? 'Runs after TLS is opened' : 'No form yet')));
    list.forEach((g, i) => {
      const st = src[g].status;
      const cls = st === 'PASS' ? 'v-ok' : (st === 'FAIL' ? 'v-bad' : 'v-wait');
      tb.append(h('tr', null, h('td', { class: 'nw', title: g }, String(i + 1)),
        h('td', { title: g + ': ' + gateTitle(g, src[g]) }, PLAIN_GATE[g] || gateTitle(g, src[g])),
        h('td', { class: cls + ' nw' }, (ICON[st] || '·') + ' ' + statusWord(st))));
    });
    t.append(tb);
    if (full) t.append(h('tfoot', null, h('tr', null, h('td', { colspan: 3 }, 'Full verification after the seal: ' + (v.verdict || '—') +
      (v.evidence_pass ? ' (G0 to G10 all pass)' : '')))));
  }

  function render() {
    if (!S.loaded) return;
    const s = current();
    renderSummary(s); renderOverview(s);
    renderWireFig(s); renderFrameFig(s); renderCloudFig(s); renderTimeFig(s); renderEnergyFig(s);
    renderHashTable(s); renderGatesTable(s);
    renderChips();
    renderSessions();
    renderWire(s);
    renderTls(s);
    renderHash(s);
    renderCloud(s);
    renderTiming(s);
    renderEnergy(s);
    renderGates(s);
    renderSeal();
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('follow').addEventListener('click', () => { S.follow = true; S.detail = null; render(); });
    $('btn-seal').addEventListener('click', () => post('/seal',
      'Sealing stops the capture, the cloud server and the energy probe, and computes the SHA-256 of the capture file. This run then accepts no new connections. Continue?'));
    $('btn-verify').addEventListener('click', () => post('/verify'));
    document.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', schedule));   // draw the detail charts at their real width
    window.addEventListener('resize', schedule);       // the energy chart is drawn at the panel's pixel width
    load();
  });
})();
