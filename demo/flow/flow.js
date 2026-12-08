'use strict';
/* EdgeFHE data-flow view. Live sources (through flow_server.py):
 *   /api/owner/events  board gateway, public events only (form.accepted, client.spawned, progress.irq, progress.io,
 *                      client.exited, irq.delta, error, wiped)
 *   /api/cloud/state, /api/cloud/events  evidence console (sessions with TLS records, decode, server log; probe)
 * The board and the cloud reach this page with different delays (the board through the serial console), so the
 * animation follows a fixed script of 12 steps; each step waits until its evidence has arrived, then plays for at
 * least STEP_MS so that a person can follow it. ?demo=1 plays a scripted run with simulated values. */

const NS = 'http://www.w3.org/2000/svg';
const STEP_MS = 2600;
const DEMO = new URLSearchParams(location.search).has('demo');
const $ = (id) => document.getElementById(id);
const fmtB = (n) => n == null ? '' : n.toLocaleString('en-US') + ' B';
const fmtMs = (ns) => ns == null ? null : (ns / 1e6 >= 100 ? (ns / 1e6).toFixed(0) : (ns / 1e6).toFixed(1)) + ' ms';
const fmtMsNum = (ms) => ms == null ? '' : (ms >= 100 ? ms.toFixed(0) : ms >= 10 ? ms.toFixed(1) : ms.toFixed(2)) + ' ms';
// one size per direction on the surface (the ciphertext frames; console.js uses the same numbers)
const UP_TEXT = '≈ 393 KB', DOWN_TEXT = '≈ 99 KB';

/* ------------------------------------------------------------------ layout */
// Node titles are 30 px bold and subtitles 26 px inside boxes of the given width: keep each label short.
const NODES = {
  owner: { x: 150, y: 330, w: 236, h: 124, title: 'Owner screen', sub: 'monitor + keyboard' },
  arm: { x: 470, y: 230, w: 300, h: 124, title: 'KV260 CPU', sub: 'encode · decrypt' },
  fpga: { x: 470, y: 500, w: 300, h: 124, title: 'KV260 FPGA', sub: 'encryption hardware' },
  nic: { x: 760, y: 365, w: 190, h: 112, title: 'Ethernet', sub: 'TLS 1.3 link' },
  router: { x: 1015, y: 365, w: 190, h: 112, title: 'Router', sub: 'ciphertext only' },
  server: { x: 1385, y: 365, w: 270, h: 140, title: 'Cloud server', sub: 'works on ciphertext' },
  shark: { x: 1180, y: 690, w: 350, h: 112, title: 'Wireshark', sub: 'third-party capture' },
  probe: { x: 560, y: 760, w: 390, h: 104, title: '', sub: '' },
};
const EDGES = {
  ownerArm: [[230, 312], [335, 222]],
  armOwner: [[335, 252], [230, 342]],
  armFpga: [[455, 292], [455, 438]],
  fpgaArm: [[488, 438], [488, 292]],
  armNic: [[605, 250], [675, 340]],
  nicArm: [[675, 372], [605, 282]],
  nicRouter: [[845, 352], [930, 352]],
  routerNic: [[930, 380], [845, 380]],
  routerServer: [[1100, 352], [1250, 352]],
  serverRouter: [[1250, 380], [1100, 380]],
};
const svg = $('canvas');   // drawn in the paper palette of console.css (--plain, --cipher, --public)
const el = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  (parent || svg).appendChild(e);
  return e;
};
const txt = (s, attrs, parent) => { const t = el('text', attrs, parent); t.textContent = s; return t; };
const textW = (t, s) => t.getComputedTextLength() || [...(s || '')].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e7f ? 26 : 14.5), 0);

function drawScene() {
  const defs = el('defs', {});
  const f = el('filter', { id: 'glow', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
  el('feGaussianBlur', { stdDeviation: '5', result: 'b' }, f);
  const m = el('feMerge', {}, f);
  el('feMergeNode', { in: 'b' }, m); el('feMergeNode', { in: 'SourceGraphic' }, m);
  // groups
  // the owner screen (the KV260's monitor) shows the answers and the level, so it sits inside the KV260 box with the private key
  el('rect', { x: 20, y: 92, width: 845, height: 570, rx: 4, class: 'grp' });
  txt('KV260', { x: 845, y: 128, class: 'grp-label', 'text-anchor': 'end' });   // right: tags rise above ARM
  txt('Secret key and plaintext stay here', { x: 40, y: 645, class: 'grp-note' });
  el('rect', { x: 1212, y: 190, width: 352, height: 360, rx: 4, class: 'grp cloud' });
  txt('Cloud PC', { x: 1230, y: 228, class: 'grp-label' });
  txt('Holds no CKKS key', { x: 1230, y: 532, class: 'grp-note cloud' });
  // edges
  for (const k in EDGES) {
    const [[x1, y1], [x2, y2]] = EDGES[k];
    el('line', { x1, y1, x2, y2, class: 'edge', id: 'e-' + k });
  }
  // wireshark tap and probe line
  el('path', { d: 'M1180 634 L1180 470 L1175 372', class: 'tap', id: 'tap' });
  el('path', { d: 'M560 708 L560 662', class: 'tap', id: 'probe-tap' });
  // nodes
  for (const k in NODES) {
    if (k === 'probe') continue;
    const n = NODES[k];
    const g = el('g', { class: 'node', id: 'n-' + k, transform: `translate(${n.x - n.w / 2},${n.y - n.h / 2})` });
    el('rect', { width: n.w, height: n.h, rx: 3 }, g);
    txt(n.title, { x: n.w / 2, y: n.h / 2 - 6, 'text-anchor': 'middle', class: 'title' }, g);
    txt(n.sub, { x: n.w / 2, y: n.h / 2 + 28, 'text-anchor': 'middle', class: 'subt' }, g);
  }
  // probe card
  const p = NODES.probe;
  const g = el('g', { class: 'node', id: 'n-probe', transform: `translate(${p.x - p.w / 2},${p.y - p.h / 2})` });
  el('rect', { width: p.w, height: p.h, rx: 3 }, g);
  txt('Probe: KV260 board power', { x: 18, y: 34, class: 'subt' }, g);
  txt('— W', { x: 18, y: 84, class: 'power', id: 'power' }, g);
  el('polyline', { points: '', class: 'spark', id: 'spark', transform: 'translate(200,46)' }, g);
  // packets layer last, above every node and the probe card: the moving data block is never hidden behind a box
  el('g', { id: 'pkts' });
}

/* ------------------------------------------------------------------ the script */
const S = (o) => o;
const STEPS = [
  S({ id: 'form', title: 'Fill in the form', kind: 'plain', route: [['ownerArm', 'Answers (4 values)']], nodes: ['owner', 'arm'],
      desc: 'The respondent fills in the form on the device screen. The answers go straight into the KV260, never over the network.',
      need: (f) => f.accepted }),
  S({ id: 'keys', title: 'Key generation', kind: 'plain', nodes: ['arm'], pulse: 'arm', tag: ['arm', 'Secret key: stays here'],
      desc: 'Every form gets a fresh CKKS key pair. The secret key, which unlocks the result, stays in the KV260 and never leaves.',
      need: (f) => f.spawned }),
  S({ id: 'load', title: 'Public key to FPGA', kind: 'public', route: [['armFpga', 'Public key 98,304 B']], nodes: ['arm', 'fpga'],
      desc: 'The public key goes to the FPGA encryption hardware. It can only lock, never unlock, so it may be public.',
      need: (f) => f.load, meta: (f) => f.loadT != null ? `Measured: loaded ${(f.loadT / 1e9).toFixed(2)} s after the client started` : '' }),
  S({ id: 'tls', title: 'TLS 1.3 handshake', kind: 'public',
      route: [['armNic', 'Certificate'], ['nicRouter', ''], ['routerServer', ''], ['serverRouter', 'Reply + certificate'], ['routerNic', ''], ['nicArm', '']],
      nodes: ['arm', 'nic', 'router', 'server'],
      desc: 'The KV260 and the cloud verify each other and open a TLS 1.3 channel: the outer lock for the journey.',
      need: (f) => f.cloud.open || f.enc,
      dur: (f) => f.cloud.hsMs,
      meta: (f) => f.cloud.hsMs != null ? `Measured: handshake ${fmtMsNum(f.cloud.hsMs)}` : '' }),
  S({ id: 'encode', title: 'CKKS encoding', kind: 'plain', nodes: ['arm'], pulse: 'arm', tag: ['arm', 'Answers → CKKS plaintext'],
      desc: 'The 4 answers are put into a form that can be encrypted (CKKS encoding). The data are still on the device.',
      need: (f) => f.enc }),
  S({ id: 'enc', title: 'FPGA public-key encryption', kind: 'plain', route: [['armFpga', 'Encoded answers'], ['fpgaArm', 'Ciphertexts (4)', 'cipher']],
      nodes: ['arm', 'fpga'],
      desc: 'The FPGA locks the answers into ciphertexts. From here on, only ciphertext leaves the device.',
      need: (f) => f.enc, dur: (f) => f.prepare != null ? f.prepare / 1e6 : null,
      meta: (f) => f.prepare != null ? `Measured: encoding + FPGA encryption ${fmtMs(f.prepare)}` : '' }),
  S({ id: 'up', title: 'Upload ciphertexts', kind: 'cipher', route: [['armNic', ''], ['nicRouter', ''], ['routerServer', 'Ciphertext ' + UP_TEXT]],
      nodes: ['nic', 'router', 'server'], tap: true,
      desc: 'The ciphertexts travel to the cloud. Anyone on the wire sees only encrypted packets.',
      need: (f) => f.cloud.requestDone || f.exited, dur: (f) => f.cloud.upMs,
      meta: (f) => f.cloud.requestDone ? `Wireshark captured these ${UP_TEXT} of ciphertext` : '' }),
  S({ id: 'compute', title: 'Cloud weighted sum (affine)', kind: 'cipher', nodes: ['server'], pulse: 'server', tag: ['server', 'score = Σ w × ciphertext + b'],
      desc: 'The cloud does not decrypt: it computes the score on the ciphertexts with the public model. It holds no CKKS key and cannot see the answers.',
      need: (f) => f.cloud.responseStart || f.exited, dur: (f) => f.cloud.cloudMs,
      meta: (f) => f.cloud.cloudMs != null ? `Measured: cloud compute ${fmtMsNum(f.cloud.cloudMs)}` : '' }),
  S({ id: 'down', title: 'Return result ciphertext', kind: 'cipher', route: [['serverRouter', 'Result ciphertext ' + DOWN_TEXT], ['routerNic', ''], ['nicArm', '']],
      nodes: ['server', 'router', 'nic', 'arm'], tap: true,
      desc: 'The result is still ciphertext and returns to the KV260 the same way.',
      need: (f) => f.cloud.responseDone || f.exited, dur: (f) => f.cloud.downMs,
      meta: (f) => [f.cloud.responseDone && `Wireshark captured these ${DOWN_TEXT} of ciphertext`,
                    f.roundtrip != null && `upload + compute + return ${fmtMs(f.roundtrip)}`].filter(Boolean).join(' · ') }),
  S({ id: 'dec', title: 'Decryption', kind: 'plain', nodes: ['arm'], pulse: 'arm', tag: ['arm', 'Unlock with the secret key'],
      desc: 'Only the KV260’s secret key can open the result. The network and the cloud never saw the answers.',
      need: (f) => f.exited, dur: (f) => f.decrypt != null ? f.decrypt / 1e6 : null,
      meta: (f) => f.decrypt != null ? `Measured: decryption ${fmtMs(f.decrypt)}` : '' }),
  S({ id: 'show', title: 'Show the risk level', kind: 'plain', route: [['armOwner', 'Risk level']], nodes: ['arm', 'owner'],
      desc: 'The risk level appears only on the respondent’s screen; the temporary data are wiped right away.',
      need: (f) => f.wiped, meta: (f) => f.wall != null ? `Measured: whole form ${fmtMs(f.wall)}` : '' }),
  S({ id: 'proof', title: 'Third-party check', kind: 'cipher', nodes: ['shark'], pulse: 'shark', tap: true, tag: ['shark', 'Outer lock off: still ciphertext'],
      desc: 'A third party removes the TLS outer lock with Wireshark: inside is still CKKS ciphertext, so the cloud cannot see the answers.',
      need: (f) => f.cloud.decoded, optional: true,
      meta: (f) => f.cloud.decodeNote || '' }),
];

/* ------------------------------------------------------------------ runs and facts */
const runs = [];                     // in arrival order
let current = null;                  // run being played
let lastDone = null;
const sessions = new Map();          // cloud session id -> {firstSeen, run}

function newFacts() {
  return { accepted: false, spawned: false, load: false, enc: false, exited: false, wiped: false, error: null,
           cloud: {} };
}
function runById(id) { return runs.find((r) => r.id === id); }
function addRun(id, live) {
  let r = runById(id);
  if (!r) { r = { id, f: newFacts(), arrived: Date.now(), live, step: 0, status: STEPS.map(() => 'pending') }; runs.push(r); }
  return r;
}

function onBoard(ev) {
  if (ev.type === 'flow.live') { boardLive = true; return; }
  if (!ev.run || !ev.type) return;
  if (ev.type === 'form.accepted' && ev.data && ev.data.kind !== 'form') return;
  let r = runById(ev.run);
  if (!r) {
    if (ev.type !== 'form.accepted') return;    // gate and throughput windows are not animated
    r = addRun(ev.run, boardLive);
  }
  const f = r.f, d = ev.data || {};
  switch (ev.type) {
    case 'form.accepted': f.accepted = true; f.backend = d.backend; break;
    case 'client.spawned': f.spawned = true; break;
    case 'progress.irq': if (d.label === 'LOAD') { f.load = true; f.loadT = d.t_ns; } else if (d.label === 'ENC') { f.enc = true; f.load = true; } break;
    case 'client.exited': {
      f.exited = true; f.load = true; f.enc = true; f.spawned = true;
      f.wall = d.wall_ns;
      const rep = d.report || {}, t0 = (rep.trace || [])[0] || {};
      f.cold = rep.cold_context_and_TLS_ns; f.prepare = t0.prepare_ns; f.roundtrip = t0.TLS_roundtrip_and_validate_ns;
      f.decrypt = t0.decrypt_ns;
      break;
    }
    case 'error': if (d.fatal) f.error = d; break;
    case 'wiped': f.wiped = true; f.ended = Date.now(); break;
  }
  claimSessions();
  if (r.live && !current) pump();
}

function onCloudSession(s) {
  let rec = sessions.get(s.id);
  if (!rec) { rec = { firstSeen: Date.now(), run: null, old: !cloudReady }; sessions.set(s.id, rec); }
  rec.s = s;
  claimSessions();
  if (rec.run) applySession(rec.run, s);
  addWire(s);
}
function claimSessions() {
  for (const [, rec] of sessions) {
    if (rec.run || rec.old) continue;
    const r = runs.find((x) => !x.sid && x.live && x.arrived <= rec.firstSeen + 30000 && rec.firstSeen >= x.arrived - 30000);
    if (r) { rec.run = r; r.sid = rec.s.id; applySession(r, rec.s); }
  }
}
function applySession(r, s) {
  const c = r.f.cloud, ph = s.phases || {}, cnt = s.counts || {};
  c.open = true;
  c.suite = (s.tls && s.tls.suite_name) || c.suite;
  c.requestDone = !!ph.request_last && (cnt.up && cnt.up.limbs >= 24);
  c.responseStart = !!ph.response_first || !!s.server_log;
  c.responseDone = !!ph.response_last && (cnt.down && cnt.down.limbs >= 6);
  c.upBytes = cnt.up && cnt.up.record_bytes;
  c.downBytes = cnt.down && cnt.down.record_bytes;
  // durations in ms from the capture clock (one clock for all of them) and the server's own computation time
  const span = (a, b) => (ph[a] != null && ph[b] != null && ph[b] >= ph[a]) ? (ph[b] - ph[a]) * 1000 : null;
  c.hsMs = span('syn', 'client_finished');
  c.upMs = span('request_first', 'request_last');
  c.downMs = span('response_first', 'response_last');
  const ns = (s.server_log || {}).cloud_ns;
  c.cloudMs = ns != null ? ns / 1e6 : null;
  const dec = s.decode || {};
  if (dec.result && (dec.result.frames || []).length) { c.decoded = true; c.decodeNote = 'With the outer lock off, both the upload and the return are CKKS ciphertext'; }
  else if (dec.state === 'deferred' || dec.state === 'pending') c.decodeNote = 'Decoded after sealing';
}

/* ------------------------------------------------------------------ player */
let speed = 1, paused = false, boardLive = false, cloudReady = false;
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
async function waitFor(fn) { while (!fn()) await sleep(120); }
async function waitUnpaused() { while (paused) await sleep(150); }

async function pump() {
  if (current) return;
  const r = runs.find((x) => x.live && !x.played);
  if (!r) return;
  current = r;
  document.dispatchEvent(new CustomEvent('flow:run', { detail: { id: r.id } }));
  await play(r, false);
  r.played = true; lastDone = r; current = null;
  $('btn-replay').disabled = false;
  pump();
}

async function play(r, replay) {
  $('run-id').textContent = (r.recorded ? 'Recorded form' : 'Form ' + (runs.indexOf(r) + 1)) + (replay ? ' · replay' : '');
  $('run-id').title = r.id;
  r.status = STEPS.map(() => 'pending');
  renderSteps(r);
  for (let i = 0; i < STEPS.length; i++) {
    const st = STEPS[i];
    r.status[i] = 'active'; renderSteps(r);
    setCaption(i, st, r, 'Waiting for the live event of this step…');
    const ok = await waitStep(r, st);
    if (r.f.error && !ok) { failRun(r, i); return; }
    if (!ok) { r.status[i] = 'skip'; renderSteps(r); continue; }
    await waitUnpaused();
    setCaption(i, st, r);
    await animate(st, r);
    r.status[i] = 'done'; renderSteps(r);
  }
  setCaption(null, { title: 'Done: the answers never left the KV260', desc: 'The network and the cloud saw only ciphertext; the risk level appeared only on the respondent’s screen.' }, r);
  clearHot();
}

async function waitStep(r, st) {
  const t0 = Date.now();
  while (true) {
    if (st.need(r.f)) return true;
    if (r.f.error) return false;
    // the board finished long ago and the cloud evidence never came (console not connected, or decode deferred)
    if (r.f.ended && Date.now() - r.f.ended > (st.optional ? 15000 : 8000)) return false;
    if (!r.f.ended && Date.now() - t0 > 120000) return false;
    await sleep(150);
  }
}

function failRun(r, i) {
  r.status[i] = 'fail'; renderSteps(r);
  const e = r.f.error || {};
  // The gateway's message is zh-TW (it is also the command line's); the page names the code in English.
  setCaption(i, { title: 'Stopped: ' + (e.code || 'error'), desc: 'The run did not complete. The system never retries automatically and never interrupts the encryption client.' }, r);
  clearHot();
}

function setCaption(i, st, r, waiting) {
  $('cap-step').textContent = i == null ? '' : `Step ${i + 1} of ${STEPS.length}`;
  $('cap-title').textContent = st.title;
  $('cap-desc').textContent = waiting || st.desc || '';
  $('cap-meta').textContent = (!waiting && st.meta && r) ? st.meta(r.f) : '';
}

function renderSteps(r) {
  const ol = $('steps');
  ol.textContent = '';
  STEPS.forEach((st, i) => {
    const li = document.createElement('li');
    li.className = r ? r.status[i] : 'pending';
    const n = document.createElement('span'); n.className = 'n';
    n.textContent = r && r.status[i] === 'done' ? '✓' : String(i + 1);
    const t = document.createElement('span'); t.textContent = st.title + (r && r.status[i] === 'skip' ? ' (not observed)' : '');
    const m = document.createElement('span'); m.className = 't';
    const d = r && r.status[i] === 'done' && st.dur ? st.dur(r.f) : null;   // durations only, all in ms
    m.textContent = d != null && isFinite(d) ? fmtMsNum(d) : '';
    li.append(n, t, m); ol.appendChild(li);
  });
}

function clearHot() {
  document.querySelectorAll('.node').forEach((n) => n.classList.remove('hot', 'plain', 'public', 'cipher', 'pulse'));
  document.querySelectorAll('.edge').forEach((e) => e.setAttribute('class', 'edge'));
  $('tap').setAttribute('class', 'tap');
  $('pkts').textContent = '';
}
function hot(st) {
  clearHot();
  for (const k of st.nodes || []) $('n-' + k).classList.add('hot', st.kind);
  if (st.pulse) $('n-' + st.pulse).classList.add('pulse');
  if (st.tap) $('tap').setAttribute('class', 'tap on edge-dash');
}

async function animate(st, r) {
  hot(st);
  const dur = STEP_MS / speed;
  if (!st.route) {
    if (st.tag) {
      const n = NODES[st.tag[0]];
      tagAt(n.x, n.y - n.h / 2 - 26, st.tag[1], st.kind);
    }
    await sleep(dur);
    return;
  }
  const legs = st.route.map(([k, label, kind]) => ({ k, label, kind: kind || st.kind, pts: EDGES[k] }));
  const total = legs.reduce((a, l) => a + dist(l.pts), 0);
  for (const leg of legs) {
    const e = $('e-' + leg.k);
    e.setAttribute('class', 'edge on edge-dash ' + leg.kind);
    const ms = Math.max(500, dur * dist(leg.pts) / total);
    await movePacket(leg, ms);
    await waitUnpaused();
  }
  await sleep(450 / speed);
}
const dist = ([[x1, y1], [x2, y2]]) => Math.hypot(x2 - x1, y2 - y1);
let tagLabel = '';
function movePacket(leg, ms) {
  if (leg.label) tagLabel = leg.label;
  const color = getComputedStyle(document.documentElement).getPropertyValue('--' + leg.kind).trim();
  const g = el('g', { class: 'pkt' }, $('pkts'));
  el('circle', { r: 12, fill: color }, g);
  const tag = el('g', { class: 'tag' }, g);
  const rect = el('rect', { rx: 3, ry: 3, height: 40, stroke: color }, tag);
  const t = txt(tagLabel, { x: 12, y: 29 }, tag);
  const w = Math.max(60, textW(t, tagLabel) + 24);
  rect.setAttribute('width', w);
  const [[x1, y1], [x2, y2]] = leg.pts;
  return new Promise((res) => {
    const t0 = performance.now();
    const frame = (now) => {
      if (paused) { requestAnimationFrame(frame); return; }
      const k = Math.min(1, (now - t0) / ms);
      const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const x = x1 + (x2 - x1) * e, y = y1 + (y2 - y1) * e;
      g.setAttribute('transform', `translate(${x},${y})`);
      tag.setAttribute('transform', `translate(${-w / 2},-62)`);
      if (k < 1) requestAnimationFrame(frame); else { g.remove(); res(); }
    };
    requestAnimationFrame(frame);
  });
}
function tagAt(x, y, label, kind) {
  const color = getComputedStyle(document.documentElement).getPropertyValue('--' + kind).trim();
  const g = el('g', { class: 'pkt' }, $('pkts'));
  const tag = el('g', { class: 'tag' }, g);
  const rect = el('rect', { rx: 3, height: 40, stroke: color }, tag);
  const t = txt(label, { x: 12, y: 29 }, tag);
  const w = textW(t, label) + 24;
  rect.setAttribute('width', w);
  g.setAttribute('transform', `translate(${x - w / 2},${y - 24})`);
}

/* ------------------------------------------------------------------ Wireshark list and probe */
const seenRecords = new Map();
function addWire(s) {
  const ul = $('wire-list');
  if (!ul) return;                    // the merged page shows the records in its packet figure
  const recs = s.records || [];
  const n0 = seenRecords.get(s.id) || 0;
  if (recs.length <= n0 && !(s.decode && s.decode.result && !seenRecords.get(s.id + ':d'))) return;
  if (ul.querySelector('.empty')) ul.textContent = '';
  for (const r of recs.slice(n0)) {
    const li = document.createElement('li');
    li.className = (r.dir === 'up' ? 'up' : 'down') + ' fresh';
    li.innerHTML = '';
    const a = document.createElement('b'); a.textContent = r.dir === 'up' ? '↑' : '↓';
    const b = document.createElement('span'); b.textContent = `${s.id} ${r.short || r.label || 'TLS record'}${r.enc ? ' (encrypted)' : ''}`;
    const c = document.createElement('span'); c.textContent = fmtB(r.len);
    li.append(a, b, c); ul.prepend(li);
  }
  seenRecords.set(s.id, recs.length);
  const res = s.decode && s.decode.result;
  if (res && !seenRecords.get(s.id + ':d')) {
    seenRecords.set(s.id + ':d', 1);
    for (const fr of res.frames || []) {
      const li = document.createElement('li');
      li.className = 'dec fresh';
      const a = document.createElement('b'); a.textContent = '🔓';
      const b = document.createElement('span');
      b.textContent = `${s.id} after TLS removal: ${fr.magic || 'EFHEW001'} ${fr.kind === 'request' ? 'request' : 'response'} (CKKS ciphertext)`;
      const c = document.createElement('span'); c.textContent = fmtB(fr.bytes || fr.length);
      li.append(a, b, c); ul.prepend(li);
    }
  }
  while (ul.children.length > 60) ul.lastChild.remove();
}
const probe = [];
function onProbe(samples) {
  for (const row of samples || []) probe.push(row);
  while (probe.length && probe[probe.length - 1][0] - probe[0][0] > 60) probe.shift();
  if (!probe.length) return;
  $('power').textContent = (probe[probe.length - 1][1] / 1000).toFixed(2) + ' W';
  const ps = probe.map((r) => r[1]);
  const lo = Math.min(...ps), hi = Math.max(...ps, lo + 1), t0 = probe[0][0], t1 = probe[probe.length - 1][0] || t0 + 1;
  $('spark').setAttribute('points', probe.map((r) =>
    `${((r[0] - t0) / Math.max(1, t1 - t0) * 170).toFixed(1)},${(46 - (r[1] - lo) / (hi - lo) * 42).toFixed(1)}`).join(' '));
}

/* ------------------------------------------------------------------ sources */
function setLink(id, state) { $(id).className = 'link ' + state; }
async function connect() {
  const cfg = await fetch('/api/config').then((r) => r.json()).catch(() => ({}));
  if (cfg.owner) {
    const es = new EventSource('/api/owner/events');
    es.onopen = () => setLink('link-owner', 'up');
    es.onerror = () => setLink('link-owner', 'down');
    es.onmessage = (m) => { try { onBoard(JSON.parse(m.data)); } catch (e) { /* ignore */ } };
  } else setLink('link-owner', 'down');
  if (cfg.cloud) {
    let seq = 0;
    try {
      const st = await fetch('/api/cloud/state').then((r) => r.json());
      seq = st.seq || 0;
      for (const s of st.sessions || []) { sessions.set(s.id, { firstSeen: Date.now(), run: null, old: true, s }); addWire(s); }
      onProbe(st.probe && st.probe.samples);
      setLink('link-cloud', 'up');
      if (st.mode === 'replay') replayRecorded(st.sessions || []);
    } catch (e) { setLink('link-cloud', 'down'); }
    cloudReady = true;
    const es = new EventSource('/api/cloud/events?since=' + seq);
    es.onopen = () => setLink('link-cloud', 'up');
    es.onerror = () => setLink('link-cloud', 'down');
    es.onmessage = (m) => {
      let ev; try { ev = JSON.parse(m.data); } catch (e) { return; }
      if (ev.type === 'session') onCloudSession(ev.data);
      else if (ev.type === 'probe') onProbe(ev.data && ev.data.samples);
    };
  } else setLink('link-cloud', 'down');
}

// The console replays a recorded evidence folder: there are no board events, so play the latest recorded form once
// from its cloud evidence (the board steps are known to have happened: the cloud received and answered the form).
// The board's own timings are not in the folder, so those steps show no duration. The connection dots are hidden:
// nothing is live.
function replayRecorded(list) {
  const src = document.querySelector('.flow-src');
  if (src) src.hidden = true;
  const s = list.filter((x) => (x.signature || {}).classification === 'form').pop();
  if (!s) return;
  const r = addRun('replay-' + s.id, true);
  r.recorded = true;
  Object.assign(r.f, { accepted: true, spawned: true, load: true, enc: true, exited: true, wiped: true, ended: Date.now() });
  const rec = sessions.get(s.id);
  if (rec) { rec.run = r; rec.old = false; }
  r.sid = s.id;
  applySession(r, s);
  boardLive = true;
  // play it when the presenter opens the flow tab (not at page load, which would pull the page away from the overview)
  if (document.body.dataset.tab === 'flow') pump();
  document.addEventListener('tab:shown', (e) => { if (e.detail === 'flow') pump(); });
}

/* ------------------------------------------------------------------ demo (simulated values) */
async function demoLoop() {
  $('badge-demo').hidden = false;
  setLink('link-owner', 'up'); setLink('link-cloud', 'up');
  boardLive = true; cloudReady = true;
  let n = 0, t = 0;
  setInterval(() => { t += 0.1; onProbe([[t, 8920 + (current ? 900 : 0) + Math.random() * 90, 0]]); }, 100);
  while (true) {
    const run = 'rdemo' + String(++n).padStart(8, '0');
    const sid = 'd' + String(n).padStart(2, '0');
    const B = (type, data) => onBoard({ run, type, class: 'public', data });
    // capture-clock phases of a typical form (seconds), so the durations look like a real run
    const sess = { id: sid, tls: { suite_name: 'TLS_AES_256_GCM_SHA384' }, phases: { syn: 100.0, client_finished: 100.087 },
      counts: { up: { limbs: 0, record_bytes: 0 }, down: { limbs: 0, record_bytes: 0 } }, records: [], decode: { state: 'waiting' } };
    const C = () => onCloudSession(JSON.parse(JSON.stringify(sess)));
    B('form.accepted', { kind: 'form', backend: 'pl' }); await sleep(300);
    B('client.spawned', {}); await sleep(400);
    B('progress.irq', { label: 'LOAD', t_ns: 1.5e9 }); await sleep(200);
    sess.records.push({ dir: 'up', len: 517, short: 'ClientHello', enc: false }, { dir: 'down', len: 1480, short: 'ServerHello · certificate', enc: true });
    C(); await sleep(200);
    B('progress.irq', { label: 'ENC', t_ns: 1.6e9 }); await sleep(200);
    sess.records.push({ dir: 'up', len: 273, short: 'Application Data', enc: true });
    for (let i = 0; i < 24; i++) sess.records.push({ dir: 'up', len: 16401, short: 'Application Data', enc: true });
    Object.assign(sess.phases, { request_first: 100.088, request_last: 100.181 }); Object.assign(sess.counts.up, { limbs: 24, record_bytes: 273 + 24 * 16401 });
    sess.server_log = { cloud_ns: 859000 };
    C(); await sleep(250);
    sess.records.push({ dir: 'down', len: 273, short: 'Application Data', enc: true });
    for (let i = 0; i < 6; i++) sess.records.push({ dir: 'down', len: 16401, short: 'Application Data', enc: true });
    Object.assign(sess.phases, { response_first: 100.185, response_last: 100.192 }); Object.assign(sess.counts.down, { limbs: 6, record_bytes: 273 + 6 * 16401 });
    C(); await sleep(200);
    B('client.exited', { wall_ns: 1.83e9, report: { cold_context_and_TLS_ns: 1.52e9, trace: [{ prepare_ns: 2.1e6, TLS_roundtrip_and_validate_ns: 58e6, decrypt_ns: 4.3e6 }] } });
    B('wiped', {}); await sleep(1500);
    sess.decode = { state: 'done', result: { frames: [{ kind: 'request', magic: 'EFHEW001', bytes: 393472 }, { kind: 'response', magic: 'EFHEW001', bytes: 98560 }] } };
    C();
    await waitFor(() => runById(run) && runById(run).played);
    await sleep(6000);
  }
}

/* ------------------------------------------------------------------ controls */
document.querySelectorAll('#speed button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('#speed button').forEach((x) => x.classList.toggle('on', x === b));
  speed = parseFloat(b.dataset.speed);
}));
$('btn-pause').addEventListener('click', () => { paused = !paused; $('btn-pause').textContent = paused ? 'Resume' : 'Pause'; });
$('btn-replay').addEventListener('click', async () => {
  if (current || !lastDone) return;
  current = lastDone; await play(lastDone, true); current = null; pump();
});

drawScene();
renderSteps(null);
// start after every deferred script (page.js listens for 'flow:run'): the demo loop sends its first form at once
const start = () => (DEMO ? demoLoop() : connect());
if (document.readyState === 'complete') start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
