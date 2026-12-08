// EdgeFHE owner screen: DOM wiring, Server-Sent Events, form submission, steps, replay and screenshot mode.
// The page talks only to its own origin: the loopback gateway (127.0.0.1:8080) or the owner-laptop bridge
// (127.0.0.1:8780), with the paths of demo/edge/EVENTS.md section 5. Runs and the screen's own measurements live in
// this page's memory only; nothing is written to browser storage, and a reload starts again from the gateway's
// in-memory event log. All dynamic text is set with textContent.
//
// The screen is four steps, one page each: 1 Input, 2 Encryption (the 13 stages), 3 Result, 4 Evidence. A new form
// run opens step 2; the pager under the page moves between steps.
import * as L from './lib.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';
const API = '/api/v1';
const FIELDS = ['GenHlth', 'HighBP', 'BMI', 'Age'];
const STEPS = [null, 'Input', 'Encryption', 'Result', 'Evidence'];
const RECONNECT_MS = 1500;
const STATUS_RETRY_MS = 2000;
const TIMER_MS = 100;
const REPLAY_TICK_MS = 50;
const REPLAY_HOLD_MS = 1500;
const HISTORY_MAX = 12;
const SHOT_W = 1920;
const SHOT_H = 1080;

const el = {
  chipModel: document.getElementById('chip-model-value'),
  chipCloud: document.getElementById('chip-cloud-value'),
  chipLink: document.getElementById('chip-link'),
  chipLinkText: document.getElementById('chip-link-text'),
  bannerDev: document.getElementById('banner-dev'),
  bannerOffline: document.getElementById('banner-offline'),
  tabs: [document.getElementById('tab-1'), document.getElementById('tab-2'), document.getElementById('tab-3'),
    document.getElementById('tab-4')],
  marks: [document.getElementById('mark-1'), document.getElementById('mark-2'), document.getElementById('mark-3'),
    document.getElementById('mark-4')],
  pages: [document.getElementById('step-1'), document.getElementById('step-2'), document.getElementById('step-3'),
    document.getElementById('step-4')],
  navPrev: document.getElementById('nav-prev'),
  navNext: document.getElementById('nav-next'),
  presets: document.getElementById('presets'),
  presetNote: document.getElementById('preset-note'),
  form: document.getElementById('form'),
  optGenHlth: document.getElementById('opt-GenHlth'),
  optHighBP: document.getElementById('opt-HighBP'),
  lgGenHlth: document.getElementById('lg-GenHlth'),
  lgHighBP: document.getElementById('lg-HighBP'),
  lgBMI: document.getElementById('lg-BMI'),
  lgAge: document.getElementById('lg-Age'),
  inBMI: document.getElementById('in-BMI'),
  unitBMI: document.getElementById('unit-BMI'),
  inAge: document.getElementById('in-Age'),
  msgGenHlth: document.getElementById('msg-GenHlth'),
  msgHighBP: document.getElementById('msg-HighBP'),
  msgBMI: document.getElementById('msg-BMI'),
  msgAge: document.getElementById('msg-Age'),
  bmiHelper: document.getElementById('bmi-helper'),
  bmiHeight: document.getElementById('bmi-height'),
  bmiWeight: document.getElementById('bmi-weight'),
  bmiApply: document.getElementById('bmi-apply'),
  backendOptions: document.getElementById('backend-options'),
  submit: document.getElementById('submit'),
  formMsg: document.getElementById('form-msg'),
  historyList: document.getElementById('history-list'),
  timer: document.getElementById('timer'),
  replayAll: document.getElementById('replay-all'),
  replayDetail: document.getElementById('replay-detail'),
  replayStop: document.getElementById('replay-stop'),
  thTime: document.getElementById('th-time'),
  stageBody: document.getElementById('stage-body'),
  panel: document.getElementById('panel'),
  panelKicker: document.getElementById('panel-kicker'),
  panelHead: document.getElementById('panel-head'),
  panelText: document.getElementById('panel-text'),
  runWarnings: document.getElementById('run-warnings'),
  levelCard: document.getElementById('level-card'),
  levelKicker: document.getElementById('level-kicker'),
  levelMain: document.getElementById('level-main'),
  levelSub: document.getElementById('level-sub'),
  levelScale: document.getElementById('level-scale'),
  levelCheck: document.getElementById('level-check'),
  levelAnswers: document.getElementById('level-answers'),
  custodyPl: document.getElementById('custody-pl'),
  ssCustodyPl: document.getElementById('ss-custody-pl'),
  techLogits: document.getElementById('tech-logits'),
  contribBody: document.getElementById('contrib-body'),
  techNote: document.getElementById('tech-note'),
  evRun: document.getElementById('ev-run'),
  evCommitment: document.getElementById('ev-commitment'),
  evRequest: document.getElementById('ev-request'),
  evResponse: document.getElementById('ev-response'),
  evCalls: document.getElementById('ev-calls'),
  evIrq: document.getElementById('ev-irq'),
  evPlhz: document.getElementById('ev-plhz'),
  evFrames: document.getElementById('ev-frames'),
  shotStage: document.getElementById('shot-stage'),
  ssNum: document.getElementById('ss-num'),
  ssTitle: document.getElementById('ss-title'),
  ssPlace: document.getElementById('ss-place'),
  ssBadges: document.getElementById('ss-badges'),
  ssBytes: document.getElementById('ss-bytes'),
  ssBytesNote: document.getElementById('ss-bytes-note'),
  ssTime: document.getElementById('ss-time'),
  ssTimeLabel: document.getElementById('ss-time-label'),
  ssLive: document.getElementById('ss-live'),
  ssExplain: document.getElementById('ss-explain'),
  ssStrip: document.getElementById('ss-strip'),
  ssRun: document.getElementById('ss-run'),
};

const state = {
  status: null,
  form: null,
  store: L.createStore(),
  follow: true,
  selected: null,
  local: new Map(),
  pending: null,
  source: null,
  initialSeq: 0,
  shot: L.parseShot(window.location.search),
  step: 1,
  replay: null,
  timer: null,
  rows: [],
  ctx: null,
  renderQueued: false,
  presetId: null,
  statusTimer: null,
  formRun: null,
  pickedStage: null,
  linkText: '',
};

// ---------------------------------------------------------------------------------------------- DOM helpers
function h(tag, props, ...children) {
  const node = document.createElement(tag);
  if (props) {
    if (props.className) node.className = props.className;
    if (props.text !== undefined) node.textContent = props.text;
    if (props.attrs) for (const [k, v] of Object.entries(props.attrs)) node.setAttribute(k, v);
    if (props.dataset) for (const [k, v] of Object.entries(props.dataset)) node.dataset[k] = v;
  }
  for (const c of children) {
    if (c === null || c === undefined || c === '') continue;
    node.append(c);
  }
  return node;
}

function svgNode(tag, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, String(v));
  return node;
}

const ICONS = {
  unlock: ['M7 11V8a5 5 0 0 1 9.6-1.9', 'M5 11h14v10H5z'],
  lock: ['M7 11V8a5 5 0 0 1 10 0v3', 'M5 11h14v10H5z'],
  chip: ['M7 7h10v10H7z', 'M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4'],
  shield: ['M12 3l8 3v6c0 4.8-3.4 8-8 9-4.6-1-8-4.2-8-9V6z', 'M9 11.5l2.2 2.2L15.5 9.4'],
  tag: ['M3 12V3h9l9 9-9 9z', 'M7.5 7.5h.01'],
  person: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21a8 8 0 0 1 16 0'],
  key: ['M10 14a4 4 0 1 1 0-8 4 4 0 0 1 0 8z', 'M13.5 11.5L21 19', 'M17.5 15.5l2-2', 'M19.5 17.5l1.5-1.5'],
  pubkey: ['M8 13a3 3 0 1 1 0-6 3 3 0 0 1 0 6z', 'M10.5 11.5L16 17', 'M14 15l1.5-1.5', 'M16 5.5a6 6 0 0 1 3.5 3.5',
    'M15 2.5a9.5 9.5 0 0 1 6.5 6.5'],
  check: ['M4 12.5l5 5L20 6.5'],
  play: ['M7 4l13 8-13 8z'],
  cross: ['M5 5l14 14M19 5L5 19'],
  dash: ['M5 12h14'],
  circle: ['M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z'],
};

function icon(name, cls) {
  const node = svgNode('svg', { class: cls || 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' });
  for (const d of ICONS[name] || []) node.appendChild(svgNode('path', { d }));
  return node;
}

function badge(kind) {
  const b = L.BADGES[kind];
  return h('span', { className: `badge badge-${kind}` }, icon(b.icon), h('span', { text: b.label }));
}

const STATE_ICON = { done: 'check', active: 'play', fail: 'cross', skip: 'dash', wait: 'circle', idle: 'circle' };
const STATE_TEXT = { done: 'done', active: 'in progress', fail: 'failed', skip: 'skipped', wait: 'waiting', idle: 'not started' };

// ------------------------------------------------------------------------------------------------- network
function isDev() {
  return !!(state.status && state.status.dev_fixture);
}

// The PC rehearsal (gateway serve with the rehearsal switches): x86 timings, never board figures.
function isRehearsal() {
  return !!(state.status && state.status.rehearsal === true);
}

function retainPrivate() {
  return !!(state.status && state.status.retain_private === true);
}

function setLink(kind, text) {
  state.linkText = text;
  const open = kind === 'open';
  el.chipLink.dataset.state = kind;
  el.chipLink.dataset.dev = open && (isDev() || isRehearsal()) ? 'true' : 'false';
  el.chipLinkText.textContent = open && isDev() ? 'Simulated gateway · synthetic data'
    : open && isRehearsal() ? 'PC rehearsal · not board data' : text;
  el.chipLink.title = open && isRehearsal() ? L.REHEARSAL_LABEL : '';
}

async function loadStatus() {
  try {
    const res = await fetch(`${API}/status`, { cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const status = await res.json();
    if (!status || !status.form || !Array.isArray(status.form.fields)) throw new Error('status without form');
    const names = status.form.fields.map((f) => f.name).join(',');
    if (names !== FIELDS.join(',')) throw new Error(`unexpected form fields ${names}`);
    el.bannerOffline.hidden = true;
    return status;
  } catch (err) {
    el.bannerOffline.textContent = 'This screen cannot reach the local gateway (/api/v1/status). Retrying every 2 s.';
    el.bannerOffline.hidden = false;
    setLink('closed', 'Gateway disconnected');
    return null;
  }
}

async function start() {
  const status = await loadStatus();
  if (!status) {
    state.statusTimer = setTimeout(start, STATUS_RETRY_MS);
    return;
  }
  state.status = status;
  const first = state.form === null;
  state.form = status.form;
  if (first) setupForm();
  renderStatic();
  state.initialSeq = typeof status.last_seq === 'number' ? status.last_seq : 0;
  connect(0);
  scheduleRender();
}

function connect(since) {
  if (state.source) state.source.close();
  setLink('connecting', 'Connecting to gateway');
  const source = new EventSource(`${API}/events?since=${since}`);
  state.source = source;
  source.onopen = () => setLink('open', 'Gateway connected');
  source.onmessage = (msg) => {
    let env;
    try { env = JSON.parse(msg.data); } catch (err) { return; }
    handleEnvelope(env);
  };
  source.onerror = () => {
    source.close();
    if (state.source !== source) return;
    state.source = null;
    setLink('closed', 'Gateway disconnected, reconnecting');
    setTimeout(reconnect, RECONNECT_MS);
  };
}

async function reconnect() {
  const status = await loadStatus();
  if (!status) {
    setTimeout(reconnect, STATUS_RETRY_MS);
    return;
  }
  state.status = status;
  if (typeof status.last_seq === 'number' && status.last_seq < state.store.lastSeq) {
    // A new gateway process numbers its events from 1 again: start over from its log.
    state.store = L.createStore();
    state.local.clear();
    state.initialSeq = status.last_seq;
    connect(0);
  } else {
    connect(state.store.lastSeq);
  }
  renderStatic();
  scheduleRender();
}

function handleEnvelope(env) {
  const known = env && state.store.runs.has(env.run);
  const run = L.applyEvent(state.store, env, performance.now());
  if (!run) return;
  if (!known && L.isFormRun(run) && run.firstSeq > state.initialSeq) {
    // A new form run (from this screen or from the command line): follow it on the stage page.
    state.follow = true;
    state.pickedStage = null;
    if (state.replay) stopReplay();
    if (!state.shot.mode) setStep(2);
  }
  if (env.type === 'client.spawned' && !L.isFormRun(run)) return;
  scheduleRender();
}

// ----------------------------------------------------------------------------------------------------- steps
function setStep(n) {
  const step = Math.min(4, Math.max(1, Number(n) || 1));
  if (step !== state.step) {
    state.step = step;
    window.scrollTo(0, 0);
  }
  renderSteps();
}

function renderSteps() {
  el.tabs.forEach((tab, i) => {
    const on = i + 1 === state.step;
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
    tab.tabIndex = on ? 0 : -1;
  });
  el.pages.forEach((page, i) => { page.hidden = i + 1 !== state.step; });
  const s = state.step;
  el.navPrev.hidden = s === 1;
  el.navPrev.textContent = s > 1 ? `← ${STEPS[s - 1]}` : '';
  el.navNext.textContent = s < 4 ? `${STEPS[s + 1]} →` : `New input ↺`;
}

// The small state next to each step name: the run's progress, its level, its evidence.
function renderMarks(run, view) {
  const mark = ['', '', '', ''];
  if (run) {
    if (!L.runFinished(run)) mark[1] = 'running';
    else if (run.refused) mark[1] = 'refused';
    else if (run.fatal) mark[1] = 'stopped';
    else {
      const total = L.stageTimes(run, localMeasure(run)).extra.total_ns;
      mark[1] = typeof total === 'number' ? `total ${L.fmtDuration(total)}` : 'done';
    }
    if (view.state === 'level') mark[2] = view.code;
    else if (view.state === 'boundary') mark[2] = `L${view.boundary[0]}/L${view.boundary[1]}`;
    else if (view.state === 'running') mark[2] = '…';
    else mark[2] = '—';
  }
  el.marks.forEach((m, i) => { m.textContent = mark[i]; });
  // The next step is the primary action once the stages of the displayed run are over.
  const finished = !!run && L.runFinished(run);
  el.navNext.classList.toggle('btn-primary', state.step === 2 && finished);
  el.navNext.classList.toggle('btn-ghost', !(state.step === 2 && finished));
}

// ---------------------------------------------------------------------------------------------------- form
function fieldSchema(name) {
  return state.form.fields.find((f) => f.name === name);
}

function selectedBackend() {
  const c = el.backendOptions.querySelector('input[name="backend"]:checked');
  return c ? c.value : (state.status && state.status.default_backend) || 'pl';
}

function radioGroup(container, name, options) {
  const nodes = options.map((o) => {
    const input = h('input', { attrs: { type: 'radio', name, value: String(o.value) } });
    return h('label', o.title ? { attrs: { title: o.title } } : {}, input, h('span', { text: o.label }));
  });
  container.replaceChildren(...nodes);
}

function setRadio(name, value) {
  for (const input of el.form.querySelectorAll(`input[name="${name}"]`)) input.checked = input.value === String(value);
}

function setupForm() {
  const g = fieldSchema('GenHlth');
  const b = fieldSchema('HighBP');
  const bmi = fieldSchema('BMI');
  const age = fieldSchema('Age');
  el.lgGenHlth.textContent = L.fieldText(g).label;
  el.lgHighBP.textContent = L.fieldText(b).label;
  el.lgBMI.textContent = L.fieldText(bmi).label;
  el.lgAge.textContent = L.fieldText(age).label;
  el.unitBMI.textContent = bmi.unit || 'kg/m²';
  radioGroup(el.optGenHlth, 'GenHlth', g.options.map((o) => ({ value: o.value, label: L.optionText(g, o) })));
  radioGroup(el.optHighBP, 'HighBP', b.options.map((o) => ({ value: o.value, label: L.optionText(b, o) })));
  el.inBMI.setAttribute('placeholder', `${bmi.minimum.toFixed(bmi.decimals)}–${bmi.maximum.toFixed(bmi.decimals)}`);
  const ageOptions = [h('option', { text: 'Select…', attrs: { value: '' } })];
  for (const o of age.options) ageOptions.push(h('option', { text: L.optionText(age, o), attrs: { value: String(o.value) } }));
  for (const o of age.refused_options || []) {
    ageOptions.push(h('option', { text: `${L.optionText(age, o)} (not evaluated)`, attrs: { value: String(o.value) } }));
  }
  el.inAge.replaceChildren(...ageOptions);
  const backends = (state.status.backends || ['pl']).map((name) => ({
    value: name, label: L.BACKEND_SHORT[name] || name, title: L.BACKEND_LABELS[name] || name,
  }));
  radioGroup(el.backendOptions, 'backend', backends);
  setRadio('backend', state.status.default_backend || backends[0].value);
  const presets = state.form.presets || [];
  el.presets.replaceChildren(...presets.map((p) => {
    const tag = L.PRESET_TAGS[p.role] || '';
    const button = h('button', { className: tag ? 'preset has-tag' : 'preset', attrs: { type: 'button', 'aria-pressed': 'false' } },
      h('b', { text: p.id }), tag ? h('span', { text: tag }) : null);
    button.dataset.preset = p.id;
    button.addEventListener('click', () => applyPreset(p));
    return button;
  }));
  const main = presets.find((p) => p.role === 'main');
  if (main) applyPreset(main);
}

function applyValues(values) {
  setRadio('GenHlth', values.GenHlth);
  setRadio('HighBP', values.HighBP);
  el.inBMI.value = typeof values.BMI === 'number' ? values.BMI.toFixed(fieldSchema('BMI').decimals || 1)
    : String(values.BMI == null ? '' : values.BMI);
  el.inAge.value = values.Age == null ? '' : String(values.Age);
}

function applyPreset(p) {
  applyValues(p.form);
  onFormInput();
}

// The answers of a run as far as this page knows them: the owner event, or what this page itself sent.
function runValues(run) {
  if (!run) return null;
  if (run.owner && run.owner.values) return run.owner.values;
  const mine = state.local.get(run.id);
  return mine && mine.values ? mine.values : null;
}

function runBackend(run) {
  if (!run) return null;
  if (run.backend) return run.backend;
  const mine = state.local.get(run.id);
  return mine && mine.backend ? mine.backend : null;
}

// Whenever the displayed run changes (page load, a new run, a history entry, screenshot mode), the form shows that
// run's own answers when this page knows them. When it does not (a run from before a reload, or from the command
// line), the form keeps what it has: the result page names the answers it belongs to, or says they are unknown.
// Edits after that stay until the displayed run changes again.
function syncForm(run) {
  if (!run) return;
  if (state.formRun === run.id) return;
  const values = runValues(run);
  // The event stream can bring this run before the POST reply that carries its answers: wait for the reply.
  if (!values && state.pending) return;
  state.formRun = run.id;
  if (!values) return;
  applyValues(values);
  const backend = runBackend(run);
  if (backend) setRadio('backend', backend);
  onFormInput();
}

function readForm() {
  const radio = (name) => {
    const c = el.form.querySelector(`input[name="${name}"]:checked`);
    return c ? Number(c.value) : null;
  };
  return {
    GenHlth: radio('GenHlth'),
    HighBP: radio('HighBP'),
    BMI: L.parseBmiText(el.inBMI.value),
    Age: el.inAge.value === '' ? null : Number(el.inAge.value),
  };
}

const FIELD_MSG = () => ({ GenHlth: el.msgGenHlth, HighBP: el.msgHighBP, BMI: el.msgBMI, Age: el.msgAge });

function onFormInput(quiet) {
  if (!state.form) return;
  const values = readForm();
  const preset = L.presetFor(values, state.form.presets);
  state.presetId = preset ? preset.id : null;
  for (const button of el.presets.querySelectorAll('button.preset')) {
    button.setAttribute('aria-pressed', button.dataset.preset === state.presetId ? 'true' : 'false');
  }
  const empty = FIELDS.every((name) => values[name] === null || values[name] === '');
  el.presetNote.replaceChildren(...(preset ? [h('b', { text: preset.id }), ` ${L.presetText(preset)}`]
    : [empty ? 'Pick an example, or fill in the four fields.' : 'Custom answers (fictional only).']));
  const check = L.checkForm(values, state.form);
  const msgs = FIELD_MSG();
  for (const name of FIELDS) {
    const show = quiet !== true && check && check.field === name && !(name === 'BMI' && values.BMI === '');
    msgs[name].textContent = show ? check.message : '';
    msgs[name].closest('.field').dataset.invalid = show ? 'true' : 'false';
  }
}

function applyBmiHelper() {
  const bmi = L.bmiFromMetric(el.bmiHeight.value, el.bmiWeight.value);
  if (bmi === null) {
    el.msgBMI.textContent = 'Enter a plausible height (cm) and weight (kg).';
    return;
  }
  el.inBMI.value = bmi.toFixed(1);
  el.bmiHelper.open = false;
  onFormInput();
}

// The message under the submit button; `line` is the fixed no-retry line under a gateway error.
function setFormMessage(text, line) {
  el.formMsg.replaceChildren(...[text, line].filter(Boolean).map((t) => h('span', { text: t })));
}

async function submitForm(event) {
  event.preventDefault();
  if (!state.form || state.pending || activeRun()) return;
  const values = readForm();
  onFormInput();
  const backend = selectedBackend();
  const t0 = performance.now();
  state.pending = { t0 };
  state.follow = true;
  setFormMessage('');
  renderControls(displayedRun(), false);
  let res = null;
  let body = {};
  try {
    res = await fetch(`${API}/submit`, {
      method: 'POST', cache: 'no-store', credentials: 'same-origin', redirect: 'error',
      headers: { 'Content-Type': 'application/json', 'X-EdgeFHE-Owner': '1' },
      body: JSON.stringify({ form: values, backend }),
    });
    body = await res.json().catch(() => ({}));
  } catch (err) {
    res = null;
  }
  const t1 = performance.now();
  state.pending = null;
  if (body && typeof body.run === 'string') state.local.set(body.run, { submitAt: t0, postMs: t1 - t0, values, backend });
  if (!res) {
    setFormMessage('This screen cannot reach the local gateway; the form was not sent.');
  } else if (res.status === 202 || (res.status === 400 && body && body.run)) {
    // Accepted, or refused on the device: the stage page shows what happened.
    setFormMessage('');
    setStep(2);
  } else {
    // The gateway did not start a run (busy, lock, configuration): the status and code, then the fixed line.
    const code = body && typeof body.code === 'string' ? `, ${body.code}` : '';
    const text = res.status === 409 ? `The gateway is busy with another run (HTTP 409${code}).`
      : `The gateway did not start a run (HTTP ${res.status}${code}).`;
    setFormMessage(text, res.status === 409 || res.status >= 500 ? L.NO_RETRY_LINE : '');
  }
  scheduleRender();
}

// ------------------------------------------------------------------------------------------------- choosing
function displayedRun() {
  const s = state.store;
  if (state.shot.mode) {
    if (state.shot.run && s.runs.has(state.shot.run)) return s.runs.get(state.shot.run);
    return L.latestFormRun(s, { finishedOnly: true }) || L.latestFormRun(s);
  }
  if (!state.follow && state.selected && s.runs.has(state.selected)) return s.runs.get(state.selected);
  return L.latestFormRun(s);
}

function activeRun() {
  const run = L.latestFormRun(state.store);
  return run && !L.runFinished(run) ? run : null;
}

function localMeasure(run) {
  if (!run) return null;
  const mine = state.local.get(run.id);
  if (mine && typeof run.arrival.accepted === 'number') {
    return { submitToCommitNs: Math.max(0, run.arrival.accepted - mine.submitAt) * 1e6 };
  }
  const dev = state.status && state.status.dev_fixture && state.status.dev_fixture.ui;
  const rec = dev && dev[run.id];
  if (rec && typeof rec.submit_to_commitment_ns === 'number') return { submitToCommitNs: rec.submit_to_commitment_ns, recorded: true };
  return null;
}

// ------------------------------------------------------------------------------------------------- rendering
function scheduleRender() {
  if (state.renderQueued) return;
  state.renderQueued = true;
  window.requestAnimationFrame(() => {
    state.renderQueued = false;
    render();
  });
}

function renderStatic() {
  const st = state.status;
  if (!st) return;
  const m = st.model || {};
  const sha = String(m.sha256 || '');
  el.chipModel.textContent = `Model ${sha.slice(0, 8) || '—'}`;
  el.chipModel.title = sha ? `${L.MODEL_NAME}, SHA-256 ${sha}` : '';
  const c = st.cloud || {};
  const tls = `${c.protocol || 'TLS 1.3'}${c.mutual_authentication ? ', mutual auth' : ''}`;
  el.chipCloud.textContent = `Cloud ${c.host || '—'}:${c.port || '—'} · ${tls}`;
  const dev = st.dev_fixture;
  const lines = [];
  if (dev && isRehearsal()) lines.push('Synthetic data · PC rehearsal · not measured.');
  else if (dev) lines.push('Synthetic development data, not measured on the board.');
  else if (isRehearsal()) lines.push('PC rehearsal values, not measured on the board.');
  el.bannerDev.replaceChildren(...lines.map((t) => h('span', { text: t })));
  el.bannerDev.title = dev ? dev.file || '' : '';
  el.bannerDev.hidden = !lines.length;
  const labels = L.timeLabels(isRehearsal());
  el.thTime.textContent = labels.header;
  el.ssTimeLabel.textContent = labels.fact;
  el.techNote.textContent = 'Score = B + Σ w·z with z = (x − μ) / σ. Model trained on the U.S. CDC BRFSS survey.';
  setLink(el.chipLink.dataset.state || 'connecting', state.linkText || 'Connecting to gateway');
}

function render() {
  if (!state.form) return;
  const run = displayedRun();
  const active = !!run && !L.runFinished(run);
  const anyActive = active || !!activeRun();
  document.documentElement.classList.toggle('run-active', anyActive);
  if (anyActive && state.replay) stopReplay();
  const sizes = L.frameSizes(state.status, run);
  const backend = run && run.backend ? run.backend : selectedBackend();
  const features = ((state.status && state.status.model && state.status.model.features) || FIELDS).length;
  const csvBytes = run && run.owner ? new TextEncoder().encode(L.csvText(run.owner.values, state.form)).length : null;
  const defs = L.stageDefs(backend, {
    sizes, features, csvBytes, wipedFiles: run && run.wiped ? run.wiped.files : null, retainPrivate: retainedFor(run),
    rehearsal: isRehearsal(), noScore: !!(run && run.fatal && !run.result),
  });
  const ctx = {
    run, backend, sizes, defs,
    states: L.stageStates(run, sizes),
    times: L.stageTimes(run, localMeasure(run)),
    marks: L.liveMarks(run, sizes),
  };
  const view = L.levelView(run, state.form);
  syncForm(run);
  renderSteps();
  renderMarks(run, view);
  renderStages(ctx);
  renderPanel(ctx);
  renderWarnings(run);
  renderLevel(run, view);
  renderTech(run);
  renderCustody(backend);
  renderEvidence(run);
  renderHistory(run);
  renderControls(run, anyActive);
  renderTimer(run, active);
  if (state.shot.mode === 'stage') renderShotStage(ctx);
  if (state.replay) tickReplay();
}

// Whether the private record of this run stays on the board: the wiped event says so for a finished run; before
// that, the gateway status gives the setting.
function retainedFor(run) {
  if (run && run.wiped && typeof run.wiped.retained_private === 'boolean') return run.wiped.retained_private;
  return retainPrivate();
}

// Live markers from the board's kernel counters (sampled every 25 ms), for the stage screenshot. Each one is a moment
// measured from the client's start, not a duration; the counters are the client's cumulative read and write bytes.
function liveText(n, ctx, detail = false) {
  const { run, marks: m, states } = ctx;
  if (!run) return '';
  const st = states[n - 1];
  if (st === 'fail') {
    if (run.refused) return `refused: ${run.refused.code}`;
    if (run.fatal) return `stopped: ${run.fatal.code}`;
  }
  if (run.refused) return '';
  const pl = run.backend === 'pl';
  const at = (t) => `${L.fmtDuration(t)} after start`;
  const waiting = (text) => (st === 'active' ? text : '');
  switch (n) {
    case 4:
      if (!pl) return '';
      return m.load !== null ? `LOAD interrupt · ${at(m.load)}` : waiting('waiting for the LOAD interrupt');
    case 5:
      return m.firstWrite !== null ? `first write · ${at(m.firstWrite)}` : waiting('waiting for the TLS handshake');
    case 8:
      if (!pl) return '';
      return m.enc !== null ? `ENC interrupt · ${at(m.enc)}` : waiting('waiting for the ENC interrupt');
    case 9:
      if (m.uploadStarted === null) return waiting('waiting for the upload');
      if (m.uploadDone === null) return `uploading: ${L.fmtBytes(m.wchar)} written (incl. handshake)`;
      return `upload done · ${at(m.uploadDone)}${detail ? ` (${L.fmtBytes(m.wchar)} written, incl. TLS handshake)` : ''}`;
    case 10:
      return run.fatal ? '' : 'compute time: see the cloud screen';
    case 11:
      if (m.downloaded === null || m.downloadStarted === null) return waiting('waiting for the download');
      if (m.downloadDone === null) return `downloading: ${L.fmtBytes(m.downloaded)} read`;
      return `download done · ${at(m.downloadDone)}${detail ? ` (${L.fmtBytes(m.downloaded)} read after the upload began)` : ''}`;
    case 13:
      if (!run.wiped) return '';
      if (run.fatal && !run.result) return 'temporary files wiped, not graded';
      return retainedFor(run) ? L.keptMarker(isRehearsal()) : 'temporary files wiped';
    default:
      return '';
  }
}

// Stages whose markers come from the board's kernel counters (DMA interrupts, wchar/rchar).
function kernelMarker(n, backend) {
  return n === 5 || n === 9 || n === 11 || ((n === 4 || n === 8) && backend === 'pl');
}

function timeCell(group, ctx) {
  const t = ctx.times[group.id];
  const td = h('td', { className: group.stages.length > 1 ? 'st-time st-group' : 'st-time' });
  td.rowSpan = group.stages.length;
  const measured = t && typeof t.ns === 'number';
  td.title = L.sourceLabel(group.source, isRehearsal()) + (t && t.recorded ? ' (recorded)' : '');
  td.append(h('b', { text: measured ? L.fmtDuration(t.ns) : '—' }));
  if (group.stages.length > 1) td.append(h('small', { text: L.groupLabel(group) }));
  if (group.id === 'submit' && !measured && ctx.run && L.runFinished(ctx.run) && !ctx.run.refused) {
    td.append(h('small', { text: 'not sent from this screen' }));
  }
  return td;
}

function renderStages(ctx) {
  const rows = [];
  const letters = 'abcd';
  for (const d of ctx.defs) {
    const phaseIndex = L.PHASES.findIndex((p) => p.first === d.n);
    if (phaseIndex >= 0) {
      const p = L.PHASES[phaseIndex];
      rows.push(h('tr', { className: `phase phase-${p.id}` },
        h('th', { attrs: { colspan: '5', scope: 'colgroup' } }, h('span', { className: 'phase-letter', text: `${letters[phaseIndex]}.` }), p.title)));
    }
    const phase = L.PHASES.find((p) => d.n >= p.first && d.n <= p.last);
    const st = ctx.states[d.n - 1];
    const tr = h('tr', {
      className: `stage in-${phase ? phase.id : 'setup'}`,
      dataset: { stage: String(d.n), state: st },
      attrs: { tabindex: '0', 'aria-selected': state.pickedStage === d.n ? 'true' : 'false' },
    });
    if (state.pickedStage === d.n) tr.classList.add('is-picked');
    tr.append(h('td', { className: 'c-n' }, h('span', { className: 'st-num' }, icon(STATE_ICON[st], 'icon state-icon'),
      h('span', { text: String(d.n) }), h('span', { className: 'sr-only', text: STATE_TEXT[st] }))));
    const fail = st === 'fail' ? liveText(d.n, ctx) : '';
    tr.append(h('td', { className: 'st-title-cell', attrs: { title: `${d.title} · ${d.where}` } },
      h('span', { className: 'st-title', text: d.title }), fail ? h('span', { className: 'st-fail', text: fail }) : null));
    tr.append(h('td', { className: 'st-place', text: L.PLACES[d.place] || d.place }));
    tr.append(h('td', {}, h('span', { className: 'st-badges' }, ...d.badges.map(badge))));
    const g = L.groupOfStage(d.n);
    if (g.stages[0] === d.n) tr.append(timeCell(g, ctx));
    tr.addEventListener('click', () => pickStage(d.n));
    tr.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        pickStage(d.n);
      }
    });
    rows.push(tr);
  }
  rows.push(...sumRows(ctx));
  const focused = document.activeElement && document.activeElement.closest
    ? document.activeElement.closest('#stage-body tr') : null;
  el.stageBody.replaceChildren(...rows);
  state.rows = rows.filter((tr) => tr.dataset.stage);
  state.ctx = ctx;
  if (focused) {
    const again = state.rows.find((tr) => tr.dataset.stage === focused.dataset.stage);
    if (again) again.focus({ preventScroll: true });
  }
}

// Below stage 13: the client time that no stage owns, then the total, so the time column adds up to the total shown
// in the step bar and next to the replay buttons. Shown once the run is over.
function sumRows(ctx) {
  const run = ctx.run;
  if (!run || !L.runFinished(run) || run.refused) return [];
  const x = ctx.times.extra;
  const cell = (ns) => h('td', { className: 'st-time' }, h('b', { text: typeof ns === 'number' ? L.fmtDuration(ns) : '—' }));
  const other = h('tr', { className: 'sum-other' },
    h('td', { className: 'c-n' }),
    h('td', { className: 'st-title-cell' }, h('span', { className: 'st-title', text: 'Client start-up and exit' }),
      h('span', { className: 'st-note', text: 'between stages, no stage of its own' })),
    h('td', { className: 'st-place', text: L.PLACES.ARM }),
    h('td', {}),
    cell(x.other_ns));
  const scope = x.total_from === 1 ? 'stages 1–13' : 'stages 3–13 (form not sent from this screen)';
  const total = h('tr', { className: 'sum-total' },
    h('td', { className: 'c-n' }),
    h('th', { attrs: { colspan: '3', scope: 'row' } }, 'Total', h('span', { className: 'st-note', text: `sum of the rows, ${scope}` })),
    cell(x.total_ns));
  return [other, total];
}

function pickStage(n) {
  state.pickedStage = state.pickedStage === n ? null : n;
  scheduleRender();
}

// The panel beside the stage table says, in one heading and one sentence, what is happening: the replayed group,
// a stage the presenter picked, the active stage of a running form, or how the run ended.
function renderPanel(ctx) {
  const { run, defs, states } = ctx;
  let kicker;
  let head;
  let text;
  let tone;
  const r = state.replay;
  if (r) {
    const seg = L.replayAt(r.plan, performance.now() - r.t0);
    const cap = seg ? L.stageCaption(defs, seg.stages) : null;
    kicker = r.line || r.plan.banner;
    head = cap ? cap.head : 'Replay finished';
    text = cap ? cap.text : '';
    tone = 'replay';
  } else if (state.pickedStage) {
    const cap = L.stageCaption(defs, [state.pickedStage]);
    kicker = 'Stage detail';
    head = cap.head;
    text = cap.text;
    tone = 'pick';
  } else if (!run) {
    kicker = 'Not started';
    head = 'Submit the form in step 1.';
    text = 'Set-up and encryption run on the KV260; the cloud computes on ciphertext; decryption happens back here.';
    tone = 'idle';
  } else if (run.refused) {
    kicker = 'Refused on the device';
    head = L.refusalText(run.refused.code);
    text = 'Nothing was encrypted and nothing was sent: Wireshark shows no new connection.';
    tone = 'bad';
  } else if (run.fatal) {
    const i = states.indexOf('fail');
    kicker = i >= 0 ? `Stopped at stage ${i + 1}` : 'Stopped';
    head = L.errorText(run.fatal.code);
    text = `Code ${run.fatal.code}. ${L.NO_RETRY_LINE}`;
    tone = 'bad';
  } else if (!L.runFinished(run)) {
    const i = states.indexOf('active');
    const cap = i >= 0 ? L.stageCaption(defs, [i + 1]) : null;
    kicker = 'In progress';
    head = cap ? cap.head : 'Starting';
    text = cap ? cap.text : '';
    tone = 'active';
  } else if (run.result && !run.result.passed) {
    kicker = 'Verification failed';
    head = 'No level is shown.';
    text = 'The CKKS result differs from the plaintext reference beyond the tolerance.';
    tone = 'bad';
  } else {
    kicker = 'Completed';
    head = 'All 13 stages done.';
    text = 'The cloud saw only ciphertext. The result was decrypted on this KV260.';
    tone = 'ok';
  }
  el.panel.dataset.tone = tone;
  el.panelKicker.textContent = kicker;
  el.panelHead.textContent = head;
  el.panelText.textContent = text;
}

// Non-fatal error events (a watchdog report, a sampler or record problem): their codes, then the fixed line once.
function renderWarnings(run) {
  const items = [];
  if (run) {
    for (const e of run.errors) {
      if (!e.fatal && e.code) items.push(h('li', { text: `Warning: ${e.code}`, attrs: { title: e.message || '' } }));
    }
    if (items.length && !run.fatal) items.push(h('li', { className: 'warn-line', text: L.NO_RETRY_LINE }));
  }
  el.runWarnings.replaceChildren(...items);
}

function renderLevel(run, v) {
  el.levelCard.dataset.state = v.state;
  const set = (kicker, main, sub, check) => {
    el.levelKicker.textContent = kicker;
    el.levelMain.textContent = main;
    el.levelSub.textContent = sub || '';
    el.levelCheck.textContent = check || '';
  };
  switch (v.state) {
    case 'idle':
      set('No result yet', '—', 'Submit the form in step 1.');
      break;
    case 'running':
      set('In progress', 'Encrypting…', 'The level appears once the KV260 decrypts the result.');
      break;
    case 'level':
      set('Risk level', v.name, v.label, `Verified. ${v.errorText}`);
      break;
    case 'boundary':
      set('Risk level', v.title, v.explain, `Verified. ${v.errorText}`);
      break;
    case 'unverified':
      set('Verification failed', 'No level shown', v.message, v.errorText);
      break;
    case 'refused':
      set('Refused on the device', 'Not evaluated', v.message, 'Nothing was encrypted or sent.');
      break;
    case 'error':
      set('Run not completed', v.message, `${v.stop ? 'Stop' : 'Error'} code: ${v.code || '—'}`, v.line);
      break;
    default:
      set('—', '—', '');
  }
  renderAnswers(run, v.state);
  const nodes = [];
  if (L.showsScale(v.state)) {
    for (const item of L.levelScale(state.form)) {
      const li = h('li', {}, h('b', { text: item.code }), h('span', { text: item.label }));
      if (v.state === 'level' && v.level === item.level) li.classList.add('is-current');
      if (v.state === 'boundary' && v.boundary.includes(item.level)) li.classList.add('is-near');
      nodes.push(li);
    }
  }
  el.levelScale.replaceChildren(...nodes);
}

// Which answers the card belongs to: the run's preset and answers, so a result is never read against other answers.
function renderAnswers(run, viewState) {
  if (!run || viewState === 'idle') {
    el.levelAnswers.textContent = '';
    return;
  }
  const values = runValues(run);
  if (!values) {
    el.levelAnswers.textContent = 'This screen did not receive the answers of this run.';
    return;
  }
  const preset = L.presetFor(values, state.form.presets);
  const who = preset ? `example ${preset.id}` : 'custom';
  el.levelAnswers.textContent = `Answers (${who}): ${L.answersText(values, state.form)}`;
}

function contributionBar(value, scale) {
  const node = svgNode('svg', { viewBox: '0 0 130 22', 'aria-hidden': 'true', focusable: 'false' });
  const mid = 65;
  const len = scale > 0 ? Math.min(1, Math.abs(value) / scale) * 60 : 0;
  node.appendChild(svgNode('rect', {
    class: value >= 0 ? 'bar-pos' : 'bar-neg', x: value >= 0 ? mid : mid - len, y: 4, width: Math.max(len, 0.5), height: 14,
  }));
  node.appendChild(svgNode('line', { class: 'axis', x1: mid, y1: 0, x2: mid, y2: 22 }));
  return node;
}

function renderTech(run) {
  if (!run || !run.result || !run.owner || !Array.isArray(run.owner.contributions)) {
    el.techLogits.replaceChildren();
    el.contribBody.replaceChildren();
    return;
  }
  const r = run.result;
  const o = run.owner;
  const plain = r.plain_boundary ? `between L${r.plain_boundary[0]} and L${r.plain_boundary[1]}`
    : r.plain_level ? `Level ${r.plain_level}` : '—';
  const same = (r.plain_level === r.level) && JSON.stringify(r.plain_boundary) === JSON.stringify(r.boundary);
  const rows = [
    ['Decrypted CKKS score (logit)', L.fmtSigned(r.logit_ckks, 6)],
    ['Plaintext reference score (logit)', L.fmtSigned(r.logit_plain, 6)],
    ['Difference |Δ|', `${L.fmtSci(r.abs_error)} (tolerance ${L.fmtSci(r.max_abs_error)})`],
    ['Level of the plaintext score', `${plain}${r.passed ? (same ? ', same as CKKS' : ', differs from CKKS') : ''}`],
    ['Model', `${L.MODEL_NAME} (SHA-256 ${String(run.model_sha256 || '').slice(0, 8) || '—'}…), ${run.model || '—'}`],
  ];
  el.techLogits.replaceChildren(...rows.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]));
  const values = o.values || {};
  const scale = Math.max(Math.abs(o.bias || 0), ...o.contributions.map((c) => Math.abs(c)));
  const body = (o.features || FIELDS).map((name, i) => {
    const field = fieldSchema(name) || { name, kind: 'number' };
    return h('tr', {}, h('td', { text: L.fieldText(field).label }), h('td', { text: L.valueText(field, values[name]) }),
      h('td', { text: L.fmtSigned(o.z[i], 3) }), h('td', { text: L.fmtSigned(o.contributions[i], 3) }),
      h('td', {}, contributionBar(o.contributions[i], scale)));
  });
  body.push(h('tr', {}, h('td', { text: 'Bias B' }), h('td', { text: '' }), h('td', { text: '' }),
    h('td', { text: L.fmtSigned(o.bias, 3) }), h('td', {}, contributionBar(o.bias, scale))));
  body.push(h('tr', { className: 'total' }, h('td', { text: 'Score' }), h('td', { text: 'plaintext reference' }), h('td', { text: '' }),
    h('td', { text: L.fmtSigned(r.logit_plain, 3) }), h('td', { text: '' })));
  el.contribBody.replaceChildren(...body);
}

// The FPGA row of the custody panels follows the backend of the displayed (or selected) run.
const CUSTODY_PL = {
  pl: 'Public key; plaintext polynomials during encryption',
  spec: 'Not used: this run was encrypted by the PL software model',
  cpu: 'Not used: this run was encrypted on the ARM CPU',
};

function renderCustody(backend) {
  const text = CUSTODY_PL[backend] || CUSTODY_PL.pl;
  el.custodyPl.textContent = text;
  el.ssCustodyPl.textContent = text;
  el.custodyPl.closest('tr').dataset.na = backend === 'pl' ? 'false' : 'true';
}

function renderEvidence(run) {
  const v = L.evidenceView(run, state.status);
  el.evCommitment.textContent = v.commitment;
  el.evRequest.textContent = v.request;
  el.evResponse.textContent = v.response;
  el.evCalls.textContent = v.deviceCalls;
  el.evIrq.textContent = v.irq + (v.irqPassed === true ? ' (as expected)' : v.irqPassed === false ? ' (mismatch)' : '');
  el.evPlhz.textContent = v.plHz;
  el.evFrames.textContent = v.frames;
  el.evRun.textContent = run ? run.id : '—';
}

function runTime(run) {
  if (run.firstSeq <= state.initialSeq || typeof run.arrival.first !== 'number') return 'earlier';
  return L.fmtClock(new Date(performance.timeOrigin + run.arrival.first));
}

function renderHistory(current) {
  const runs = state.store.order.map((id) => state.store.runs.get(id)).filter(L.isFormRun).reverse().slice(0, HISTORY_MAX);
  const items = runs.map((run) => {
    const s = L.runSummary(run, state.form, state.local.get(run.id) || null);
    const text = [runTime(run), s.preset ? `example ${s.preset}` : (s.known ? 'custom' : 'answers unknown'), s.backend, s.outcome].join(' · ');
    const button = h('button', { attrs: { type: 'button' } }, text);
    button.setAttribute('aria-current', current && current.id === run.id ? 'true' : 'false');
    button.addEventListener('click', () => {
      state.follow = false;
      state.selected = run.id;
      stopReplay();
      scheduleRender();
    });
    return h('li', {}, button);
  });
  if (!items.length) items.push(h('li', { className: 'empty', text: 'No runs yet.' }));
  el.historyList.replaceChildren(...items);
}

function renderControls(run, active) {
  const busy = !!state.pending || !!activeRun() || !!(state.status && state.status.busy && !state.store.lastSeq);
  el.submit.disabled = busy || !state.form;
  el.submit.textContent = busy ? 'Running…' : 'Encrypt and send';
  for (const input of el.backendOptions.querySelectorAll('input')) input.disabled = busy;
  const done = !!run && L.runFinished(run) && !run.refused && !active && !!(run.exited && run.exited.report);
  const times = done ? L.stageTimes(run, localMeasure(run)) : null;
  el.replayAll.disabled = !done || !L.replayPlan(times, 'all');
  el.replayDetail.disabled = !done || !L.replayPlan(times, 'detail');
}

function renderTimer(run, active) {
  if (active) {
    if (!state.timer) state.timer = setInterval(updateTimer, TIMER_MS);
    updateTimer();
    return;
  }
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
  if (!run) el.timer.textContent = 'Not started';
  else if (run.refused) el.timer.textContent = 'Refused';
  else {
    const extra = L.stageTimes(run, localMeasure(run)).extra;
    const scope = extra.total_from === 1 ? 'stages 1–13' : 'stages 3–13';
    el.timer.textContent = typeof extra.total_ns === 'number'
      ? `Total ${L.fmtDuration(extra.total_ns)} (${scope}${isRehearsal() ? ', PC rehearsal' : ''})` : 'Finished';
  }
}

function updateTimer() {
  const run = displayedRun();
  if (!run) return;
  const mine = state.local.get(run.id);
  const startAt = mine ? mine.submitAt : run.arrival.first;
  if (typeof startAt !== 'number') return;
  el.timer.textContent = `Elapsed ${((performance.now() - startAt) / 1000).toFixed(1)} s`;
}

function renderShotStage(ctx) {
  const n = state.shot.stage;
  const d = ctx.defs[n - 1];
  const g = L.groupOfStage(n);
  const t = ctx.times[g.id];
  el.ssNum.textContent = `Stage ${n} of ${L.STAGE_COUNT}`;
  el.ssTitle.textContent = d.title;
  el.ssPlace.textContent = `Where: ${L.PLACES[d.place] || d.place} · ${d.where}`;
  el.ssBadges.replaceChildren(...d.badges.map(badge));
  el.ssBytes.textContent = (d.bytesPrefix ? `${d.bytesPrefix} ` : '') + d.bytes + (d.bytesWire ? ` (${d.bytesWire})` : '');
  el.ssBytesNote.textContent = d.bytesNote || '';
  const measured = t && typeof t.ns === 'number';
  const src = L.sourceLabel(g.source, isRehearsal()) + (t && t.recorded ? ', recorded' : '') + (isRehearsal() ? ', PC rehearsal' : '');
  el.ssTime.textContent = `${measured ? L.fmtDuration(t.ns) : '—'} (${src}${g.stages.length > 1 ? `; ${L.groupLabel(g)}` : ''})`;
  const live = liveText(n, ctx, true);
  const fromKernel = live && kernelMarker(n, ctx.backend) && !/^(refused|stopped)/.test(live);
  el.ssLive.textContent = live ? `${fromKernel ? `${L.sourceLabel('kernel', isRehearsal())}: ` : ''}${live}` : '—';
  el.ssExplain.textContent = d.explain;
  el.ssStrip.replaceChildren(...ctx.defs.map((x) => {
    const li = h('li', { attrs: { title: x.title } }, h('b', { text: String(x.n) }), h('span', { text: x.short || x.title }));
    if (x.n === n) li.classList.add('is-current');
    return li;
  }));
  const run = ctx.run;
  el.ssRun.textContent = (run ? `Run ${run.id} · ${L.BACKEND_LABELS[ctx.backend] || ctx.backend}` : 'No finished form yet')
    + (isDev() ? ' · synthetic development data' : '') + (isRehearsal() ? ` · ${L.REHEARSAL_LABEL}` : '');
}

// ---------------------------------------------------------------------------------------------------- replay
function startReplay(range) {
  const run = displayedRun();
  if (!run || !L.runFinished(run) || run.refused || !(run.exited && run.exited.report)) return;
  const plan = L.replayPlan(L.stageTimes(run, localMeasure(run)), range);
  if (!plan) return;
  stopReplay();
  state.pickedStage = null;
  state.replay = { plan, t0: performance.now(), run: run.id, line: plan.banner, timer: setInterval(tickReplay, REPLAY_TICK_MS) };
  el.replayStop.hidden = false;
  tickReplay();
}

function tickReplay() {
  const r = state.replay;
  if (!r) return;
  const ms = performance.now() - r.t0;
  const seg = L.replayAt(r.plan, ms);
  const on = new Set(seg ? seg.stages : []);
  const past = new Set();
  for (const s of r.plan.segments) if (s.startMs + s.durMs <= ms) for (const n of s.stages) past.add(n);
  for (const tr of state.rows) {
    const n = Number(tr.dataset.stage);
    tr.classList.toggle('rp-on', on.has(n));
    tr.classList.toggle('rp-off', !on.has(n) && !past.has(n));
  }
  const realNs = (Math.min(ms, r.plan.totalMs) / r.plan.factor) * 1e6;
  r.line = `${r.plan.banner}: ${L.fmtDuration(realNs)} of ${L.fmtDuration(r.plan.realNs)}${r.plan.excludedText}`;
  if (state.ctx) renderPanel(state.ctx);
  if (ms > r.plan.totalMs + REPLAY_HOLD_MS) stopReplay();
}

function stopReplay() {
  const r = state.replay;
  if (!r) return;
  clearInterval(r.timer);
  state.replay = null;
  for (const tr of state.rows) tr.classList.remove('rp-on', 'rp-off');
  el.replayStop.hidden = true;
  scheduleRender();
}

// ----------------------------------------------------------------------------------------- screenshot mode
function applyShot() {
  const root = document.documentElement;
  root.classList.toggle('shot', !!state.shot.mode);
  root.classList.toggle('shot-stage-mode', state.shot.mode === 'stage');
  el.shotStage.hidden = state.shot.mode !== 'stage';
  if (state.shot.mode === 'all') setStep(2);
  fitShot();
}

function fitShot() {
  const root = document.documentElement;
  if (!state.shot.mode) {
    root.style.removeProperty('--shot-scale');
    return;
  }
  const scale = Math.min(1, window.innerWidth / SHOT_W, window.innerHeight / SHOT_H);
  root.style.setProperty('--shot-scale', String(scale));
}

function setShot(mode, stage) {
  const params = new URLSearchParams(window.location.search);
  params.delete('stage');
  params.delete('shot');
  const rest = params.toString();
  const shot = mode ? `shot=${mode === 'stage' ? `stage=${Number(stage)}` : 'all'}` : '';
  const query = [shot, rest].filter(Boolean).join('&');
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  state.shot = L.parseShot(window.location.search);
  applyShot();
  scheduleRender();
}

function onKey(event) {
  if (event.target && event.target.closest && event.target.closest('input, select, textarea, summary')) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'S' && event.shiftKey) {
    setShot(state.shot.mode ? null : 'all');
    event.preventDefault();
    return;
  }
  if (!state.shot.mode) {
    // A presenter's clicker sends PageDown / PageUp; the arrow keys do the same.
    if (event.key === 'PageDown' || event.key === 'ArrowRight') {
      setStep(state.step < 4 ? state.step + 1 : 1);
      event.preventDefault();
    } else if (event.key === 'PageUp' || event.key === 'ArrowLeft') {
      setStep(state.step - 1);
      event.preventDefault();
    } else if (event.key === 'Escape' && state.pickedStage) {
      state.pickedStage = null;
      scheduleRender();
    }
    return;
  }
  if (event.key === 'Escape') setShot(null);
  else if (event.key === 'ArrowRight') {
    setShot('stage', state.shot.mode === 'stage' ? Math.min(L.STAGE_COUNT, state.shot.stage + 1) : 1);
  } else if (event.key === 'ArrowLeft') {
    if (state.shot.mode === 'stage' && state.shot.stage > 1) setShot('stage', state.shot.stage - 1);
    else setShot('all');
  }
}

// ------------------------------------------------------------------------------------------------------ init
function init() {
  applyShot();
  renderSteps();
  el.tabs.forEach((tab) => tab.addEventListener('click', () => setStep(tab.dataset.step)));
  el.navPrev.addEventListener('click', () => setStep(state.step - 1));
  el.navNext.addEventListener('click', () => setStep(state.step < 4 ? state.step + 1 : 1));
  el.form.addEventListener('submit', submitForm);
  el.form.addEventListener('input', onFormInput);
  el.form.addEventListener('change', (event) => {
    onFormInput();
    if (event.target && event.target.name === 'backend') scheduleRender();
  });
  el.bmiApply.addEventListener('click', applyBmiHelper);
  el.replayAll.addEventListener('click', () => startReplay('all'));
  el.replayDetail.addEventListener('click', () => startReplay('detail'));
  el.replayStop.addEventListener('click', stopReplay);
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', fitShot);
  start();
}

init();
