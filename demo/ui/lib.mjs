// EdgeFHE owner screen: pure logic shared by the browser (app.js) and the node tests (tests/lib.test.mjs).
// No DOM access. Envelopes and event data follow demo/edge/EVENTS.md (sections 2 and 3): the gateway emits
// form.accepted twice (public, then owner), client.spawned, progress.irq / progress.io from the 25 ms sampler,
// client.exited (with the client JSON as `report`), irq.delta, result (owner) or a fatal error, and wiped.
// Exact stage durations come from the client JSON and the gateway timestamps; live markers come from the board's
// kernel counters. The screen shows a risk level; it never reads or shows the sigmoid of the class-balanced fit that
// the result event also carries.
//
// The screen is in English. The gateway and demo/model/form_cdc.json keep their zh-TW copy (the public record, the
// command line and the cloud screen use it); this module carries the English text for every field, option, preset
// role, refusal code, level and error family, keyed by the codes and values of the form, so no server text is shown.

export const STAGE_COUNT = 13;
export const SAMPLE_MS = 25;
export const DEFAULT_SIZES = Object.freeze({
  request_frame_bytes: 393472, response_frame_bytes: 98560, public_key_bytes: 98304,
});
const HEADER_BYTES = 256;            // wire.hpp:5
const RING_N = 4096;                 // CKKS ring dimension
const TLS_RECORD_MAX = 16384;        // tls.hpp:120 writes at most 16,384 B per record
const TLS13_EXPANSION = 17;          // inner content type (1 B) + AEAD tag (16 B)
const TLS_RECORD_HEADER = 5;
const UPLOAD_STARTED_BYTES = 32768;  // more than any handshake flight of the client
const MAX_ENC_K = 4;                 // ciphertexts per ENC call (owner_v5_core.hpp:8)

export const BACKEND_LABELS = Object.freeze({ pl: 'FPGA (PL)', spec: 'PL bit-exact software model', cpu: 'ARM CPU' });
export const BACKEND_SHORT = Object.freeze({ pl: 'FPGA (PL)', spec: 'PL software model', cpu: 'ARM CPU' });

// Data-state badges: every badge has a text label and an icon shape, never colour alone.
export const BADGES = Object.freeze({
  plain: { label: 'Plaintext', icon: 'unlock' },
  chip: { label: 'Plaintext (on-chip DMA)', icon: 'chip' },
  cipher: { label: 'Ciphertext', icon: 'lock' },
  tls: { label: 'Ciphertext + TLS', icon: 'shield' },
  public: { label: 'Public metadata', icon: 'tag' },
  owner: { label: 'Result (owner only)', icon: 'person' },
  key: { label: 'Secret key', icon: 'key' },
  pubkey: { label: 'Public key', icon: 'pubkey' },
});

// Where a stage runs, in words a first-time reader knows.
export const PLACES = Object.freeze({
  ARM: 'KV260 CPU', 'ARM→PL': 'CPU → FPGA', PL: 'KV260 FPGA', Network: 'Network', Cloud: 'Cloud PC',
});

export const SOURCES = Object.freeze({
  ui: 'this screen', client: 'client JSON', kernel: 'board kernel counters', gateway: 'gateway', cloud: 'cloud screen',
});

// In the PC rehearsal the kernel counters belong to the rehearsal container, not to the board.
export function sourceLabel(source, rehearsal = false) {
  return rehearsal && source === 'kernel' ? 'rehearsal-container kernel counters' : SOURCES[source] || source;
}

// The labels that name a measurement: board figures, or PC rehearsal values (status.rehearsal).
export function timeLabels(rehearsal = false) {
  const tail = 'sampled every 25 ms from client start';
  return rehearsal
    ? { header: 'PC rehearsal time', fact: 'PC rehearsal time',
      legend: `Live markers from the rehearsal container's kernel counters (PC rehearsal values, ${tail}).` }
    : { header: 'Time', fact: 'Measured time', legend: `Live markers from the board's kernel counters (${tail}).` };
}

// The one fixed line under every error or STOP message: the gateway never retries and never signals the client.
export const NO_RETRY_LINE = 'The system never retries automatically and never interrupts the encryption client.';
// Shown instead of board figures when the gateway runs the PC rehearsal (status.rehearsal).
export const REHEARSAL_LABEL = 'PC rehearsal (PL bit-exact software model) · not measured on the board';
// The plain model name for the audience; the model identifier stays in the technical details.
export const MODEL_NAME = 'CDC diabetes model';

// Joins copy fragments with one space wherever a Han character meets a Latin letter or digit. The English copy does
// not need it; it stays for the zh-TW fragments of the form file that a fallback may still show.
export function joinMixed(...parts) {
  const han = /[㐀-鿿]/;
  const latin = /[A-Za-z0-9]/;
  let out = '';
  for (const part of parts) {
    const s = String(part);
    if (!s) continue;
    const a = out.slice(-1);
    const b = s[0];
    out += ((han.test(a) && latin.test(b)) || (latin.test(a) && han.test(b)) ? ' ' : '') + s;
  }
  return out;
}

// Where the gateway keeps a retained private record: the board, or the container of the PC rehearsal.
export function privateHost(rehearsal) {
  return rehearsal ? 'the rehearsal container' : 'the KV260';
}

export function keptText(rehearsal = false) {
  return `kept in the memory of ${privateHost(rehearsal)} (tmpfs) until public disclosure or reboot`;
}

// The stage 13 marker of a run whose private record is kept.
export function keptMarker(rehearsal = false) {
  return `Private record kept on ${privateHost(rehearsal)}`;
}

// What happens to the private files of a form (the wiped event's retained_private, or the status before a run).
export function wipeText(retained, pl, rehearsal = false) {
  const files = pl ? 'in.csv and score.txt, and deleted the permit' : 'in.csv and score.txt';
  return retained
    ? `Temporary files overwritten with zeros and deleted; this run's private record (answers and score) is ${keptText(rehearsal)}.`
    : `The gateway overwrote with zeros and deleted ${files}.`;
}

// Stage groups that share one measured duration (client.cpp:306-318, EVENTS.md section 3).
export const TIME_GROUPS = Object.freeze([
  { id: 'submit', stages: [1, 2], source: 'ui' },
  { id: 'setup', stages: [3], source: 'gateway' },
  { id: 'cold', stages: [4, 5], source: 'client' },
  { id: 'prepare', stages: [6, 7, 8], source: 'client' },
  { id: 'roundtrip', stages: [9, 10, 11], source: 'client' },
  { id: 'decrypt', stages: [12], source: 'client' },
  { id: 'finish', stages: [13], source: 'gateway' },
]);

// The four phases of the stage table, each opened by a sub-heading row.
export const PHASES = Object.freeze([
  { id: 'setup', first: 1, last: 5, title: 'Set-up on the KV260' },
  { id: 'encrypt', first: 6, last: 8, title: 'Encryption on the KV260' },
  { id: 'cloud', first: 9, last: 11, title: 'Off the device — ciphertext only' },
  { id: 'decrypt', first: 12, last: 13, title: 'Decryption on the KV260' },
]);

export function groupOfStage(n) {
  return TIME_GROUPS.find((g) => g.stages.includes(n)) || null;
}

export function groupLabel(group) {
  const s = group.stages;
  return s.length > 1 ? `stages ${s[0]}–${s[s.length - 1]}` : `stage ${s[0]}`;
}

// ------------------------------------------------------------------------------------------------ formatting
export function fmtInt(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  const sign = n < 0 ? '-' : '';
  return sign + String(Math.trunc(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function fmtBytes(n) {
  return typeof n === 'number' && Number.isFinite(n) ? `${fmtInt(n)} B` : '—';
}

function sig3(v) {
  if (v >= 100) return String(Math.round(v));
  if (v >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

// Three significant digits in ns, µs, ms or s.
export function fmtDuration(ns) {
  if (typeof ns !== 'number' || !Number.isFinite(ns) || ns < 0) return '—';
  if (ns < 1000) return `${Math.round(ns)} ns`;
  const units = [[1e3, 'µs'], [1e6, 'ms'], [1e9, 's']];
  for (let i = 0; i < units.length; i++) {
    const [scale, unit] = units[i];
    const text = sig3(ns / scale);
    if (i < units.length - 1 && Number(text) >= 1000) continue;
    return `${text} ${unit}`;
  }
  return `${sig3(ns / 1e9)} s`;
}

const SUPERSCRIPT = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

export function superscript(n) {
  return String(n).split('').map((c) => SUPERSCRIPT[c] || c).join('');
}

// Scientific notation for small errors: 0.002 -> '2×10⁻³', 3.14e-6 -> '3.1×10⁻⁶'.
export function fmtSci(x, digits = 2) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return '—';
  if (x === 0) return '0';
  let e = Math.floor(Math.log10(Math.abs(x)));
  let m = Number((x / 10 ** e).toPrecision(digits));
  if (Math.abs(m) >= 10) { m /= 10; e += 1; }
  if (Math.abs(m) < 1) { m *= 10; e -= 1; }
  return `${Number(m.toPrecision(digits))}×10${superscript(e)}`;
}

export function fmtPercent(rate, decimals = 1) {
  return typeof rate === 'number' && Number.isFinite(rate) ? `${(rate * 100).toFixed(decimals)}%` : '—';
}

export function fmtMHz(hz) {
  return typeof hz === 'number' && Number.isFinite(hz) && hz > 0 ? `${(hz / 1e6).toFixed(6)} MHz` : '—';
}

export function fmtSigned(x, decimals = 6) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return '—';
  const text = Math.abs(x).toFixed(decimals);
  return (x < 0 ? '−' : '+') + text;
}

export function hexPrefix(hex, n = 16) {
  return typeof hex === 'string' && /^[0-9a-f]{16,}$/.test(hex) ? hex.slice(0, n) : '—';
}

// {'61': 2, '62': 2} -> '+2 / +2' in interrupt-number order.
export function fmtIrqDelta(delta) {
  if (!delta || typeof delta !== 'object') return '—';
  const keys = Object.keys(delta).sort((a, b) => Number(a) - Number(b) || (a < b ? -1 : 1));
  if (!keys.length) return '—';
  return keys.map((k) => (delta[k] >= 0 ? '+' : '') + fmtInt(delta[k])).join(' / ');
}

export function fmtClock(date) {
  const p = (v) => String(v).padStart(2, '0');
  return `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}

// ---------------------------------------------------------------------------------------------- byte counts
export function tlsRecords(frameBytes) {
  const lengths = [HEADER_BYTES + TLS13_EXPANSION];
  for (let left = frameBytes - HEADER_BYTES; left > 0; left -= TLS_RECORD_MAX) {
    lengths.push(Math.min(left, TLS_RECORD_MAX) + TLS13_EXPANSION);
  }
  return lengths;
}

export function tlsWireBytes(frameBytes) {
  return tlsRecords(frameBytes).reduce((sum, n) => sum + n + TLS_RECORD_HEADER, 0);
}

// [273, 16401 x 24] -> '1 × 273 B + 24 × 16,401 B'
export function recordsText(lengths) {
  const runs = [];
  for (const n of lengths) {
    const last = runs[runs.length - 1];
    if (last && last.n === n) last.count += 1; else runs.push({ n, count: 1 });
  }
  return runs.map((r) => `${r.count} × ${fmtInt(r.n)} B`).join(' + ');
}

export function csvText(values, form) {
  const fields = (form && form.fields) || [];
  const row = fields.map((f) => {
    const v = values ? values[f.name] : undefined;
    if (typeof v !== 'number') return '';
    return f.kind === 'number' ? v.toFixed(f.decimals || 0) : String(Math.trunc(v));
  });
  const header = (form && form.model && form.model.csv_header) || fields.map((f) => f.name).join(',');
  return `${header}\n${row.join(',')}\n`;
}

export function frameSizes(status, run) {
  const sizes = { ...DEFAULT_SIZES, ...((status && status.sizes) || {}) };
  const ev = run && run.result && run.result.evidence;
  if (ev && ev.request_frame_bytes) sizes.request_frame_bytes = ev.request_frame_bytes;
  if (ev && ev.response_frame_bytes) sizes.response_frame_bytes = ev.response_frame_bytes;
  return sizes;
}

// ------------------------------------------------------------------------------------------- English copy
export const FIELD_TEXT = Object.freeze({
  GenHlth: { label: 'Self-rated health', short: 'Health' },
  HighBP: { label: 'High blood pressure', short: 'High BP' },
  BMI: { label: 'BMI', short: 'BMI' },
  Age: { label: 'Age group', short: 'Age' },
});
const GENHLTH_TEXT = { 1: 'Excellent', 2: 'Very good', 3: 'Good', 4: 'Fair', 5: 'Poor' };
const YES_NO = { 0: 'No', 1: 'Yes' };

export function fieldText(field) {
  const name = field && field.name;
  return FIELD_TEXT[name] || { label: name || '—', short: name || '—' };
}

// One option of a choice field in English: the health scale, no/yes, or the age band from its years.
export function optionText(field, option) {
  if (!field || !option) return '—';
  const v = option.value;
  if (field.name === 'GenHlth' && GENHLTH_TEXT[v]) return GENHLTH_TEXT[v];
  if (field.name === 'HighBP' && YES_NO[v]) return YES_NO[v];
  if (field.name === 'Age') {
    const lo = option.years_min;
    const hi = option.years_max;
    if (typeof lo === 'number' && typeof hi === 'number') return `${lo}–${hi}`;
    if (typeof lo === 'number') return `${lo} or older`;
    if (typeof hi === 'number') return `Under ${hi + 1}`;
  }
  return String(v);
}

// The answer to one field in English ('Good', '60–64', '31.2').
export function valueText(field, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (field.kind === 'choice') {
    const o = [...(field.options || []), ...(field.refused_options || [])].find((x) => x.value === value);
    return o ? optionText(field, o) : String(value);
  }
  return typeof value === 'number' ? value.toFixed(field.decimals || 0) : String(value);
}

// The four answers of one run: 'Health: Good · High BP: Yes · BMI: 31.2 · Age: 60–64'.
export function answersText(values, form) {
  if (!values || typeof values !== 'object') return '';
  const fields = (form && form.fields) || [];
  return fields.map((f) => `${fieldText(f).short}: ${valueText(f, values[f.name])}`).join(' · ');
}

export const REFUSAL_TEXT = Object.freeze({
  FORM_FIELDS: 'The form must contain exactly the four fields.',
  GENHLTH_VALUE: 'Choose one of the five health ratings.',
  HIGHBP_VALUE: 'Choose No or Yes.',
  BMI_FORMAT: 'Enter BMI as a number with at most one decimal.',
  BMI_BELOW_MIN: 'BMI below 12.0 is outside the accepted range.',
  BMI_ABOVE_MAX: 'BMI above 81.0 is outside the model’s range.',
  AGE_UNDER_18: 'The model covers adults aged 18 or older only.',
  AGE_VALUE: 'Choose one of the 13 age groups.',
});

export function refusalText(code) {
  return REFUSAL_TEXT[code] || `Input refused (${code || 'unknown'}).`;
}

export const LEVEL_TEXT = Object.freeze({ 1: 'Low', 2: 'Low–moderate', 3: 'Moderate–high', 4: 'High' });

// Error families of the gateway's fatal codes (EVENTS.md section 4); the code itself is always shown as well.
const ERROR_TEXT = [
  [/^TLS_DEADLINE$/, 'Communication with the cloud server timed out.'],
  [/^(TLS_PEER_|TLS_CA)/, 'The cloud server’s certificate did not match the pinned certificate.'],
  [/^(SOCKET_CONNECT|LITERAL_IPV4)/, 'The KV260 could not connect to the cloud server.'],
  [/^(TLS_|SOCKET_)/, 'The TLS 1.3 connection to the cloud server failed.'],
  [/^(WIRE_|RESPONSE_)/, 'The cloud response did not match the request.'],
  [/^VERIFICATION_FAILED$/, 'The CKKS result differs from the plaintext reference beyond the tolerance.'],
  [/^NORMALIZATION_REFUSED$/, 'A standardized value exceeded |z| = 8; the client refused the input.'],
  [/^PL_LOCK_/, 'Another process holds the gateway’s run lock.'],
  [/^PL_DEVICE_BUSY$/, 'Another process has the FPGA device open.'],
  [/^(PL_|CPU_SPEC_)/, 'The FPGA backend is not ready for this run.'],
  [/^OWNER_/, 'The encryption client stopped during key generation, encoding, encryption or decryption.'],
  [/^IRQ_/, 'The FPGA interrupt counts did not match the expected calls.'],
  [/^(CLIENT_|RUN_SETUP|WORKDIR_|SCORE_FILE|MODEL_)/, 'The gateway could not run or read the encryption client.'],
];

export function errorText(code) {
  if (typeof code === 'string') for (const [re, text] of ERROR_TEXT) if (re.test(code)) return text;
  return 'The run did not complete.';
}

// The roles of the example respondents (form_cdc.json presets[].role).
export const PRESET_TAGS = Object.freeze({ main: 'main', boundary: 'boundary', refused: 'refused', near_bound: 'limit' });

export function presetText(preset) {
  if (!preset) return '';
  switch (preset.role) {
    case 'main': return 'Main example.';
    case 'near_bound': return 'BMI at the form’s upper limit (81.0).';
    case 'boundary': return 'The score falls on a level boundary, so no level is assigned.';
    case 'refused': return 'Out of the model’s range: refused on the device, nothing is sent.';
    default: return 'Example respondent.';
  }
}

// --------------------------------------------------------------------------------------- stage definitions
// The 13 stages for one backend. opts: {sizes, features, csvBytes, wipedFiles, retainPrivate, rehearsal, noScore}.
// Each stage has a title, a short strip label, a one-sentence plain explanation for the audience (the stage panel)
// and the full technical explanation (the stage screenshot). `bytes` is a protocol or computed size; `bytesText`
// marks a cell that is a count or a description rather than a byte number. noScore: the run ended without a model
// score (a STOP or another fatal error before the result), so stage 13 only wipes the files.
export function stageDefs(backend, opts = {}) {
  const sizes = { ...DEFAULT_SIZES, ...(opts.sizes || {}) };
  const features = opts.features || 4;
  const csvBytes = typeof opts.csvBytes === 'number' ? opts.csvBytes : null;
  const wiped = Array.isArray(opts.wipedFiles) ? opts.wipedFiles : null;
  const retained = opts.retainPrivate === true;
  const noScore = opts.noScore === true;
  const pl = backend === 'pl';
  const spec = backend === 'spec';
  const ct = sizes.public_key_bytes || DEFAULT_SIZES.public_key_bytes;
  const req = sizes.request_frame_bytes || HEADER_BYTES + features * ct;
  const res = sizes.response_frame_bytes || HEADER_BYTES + ct;
  const upRecords = tlsRecords(req);
  const downRecords = tlsRecords(res);
  const encCalls = Math.ceil(features / MAX_ENC_K);
  const encodeBytes = features * RING_N * 8;
  const cts = features * ct;
  const encWhere = pl ? 'FPGA' : spec ? 'PL bit-exact software model' : 'ARM';
  const wipeFiles = pl ? 'in.csv and score.txt, and deletes the permit' : 'in.csv and score.txt';
  const permit = pl ? ', and deletes the permit' : '';
  const rehearsal = opts.rehearsal === true;
  const keep = retained ? `; this run's private record is ${keptText(rehearsal)}` : '';
  return [
    {
      n: 1, title: 'Form input', short: 'Form', place: 'ARM', where: 'owner screen', badges: ['plain'],
      bytes: `${features} values`, bytesText: true, bytesNote: 'self-rated health, high blood pressure, BMI and age group',
      plain: 'The operator picks or enters four fictional answers on this screen.',
      explain: 'The operator picks or enters four fictional answers on the KV260 screen, or on the owner laptop that '
        + 'reaches the KV260 over the serial console. The screen talks to the gateway over loopback (127.0.0.1) only; '
        + 'the answers never cross a network.',
    },
    {
      n: 2, title: 'Validate and commit', short: 'Commit', place: 'ARM', where: 'gateway', badges: ['plain', 'public'],
      bytes: '32 B', bytesNote: 'SHA-256 commitment (32 B); the 32 B salt stays on the device',
      plain: 'The gateway checks the answers and publishes only a salted SHA-256 commitment.',
      explain: 'The gateway checks that the four fields are within the model’s range, then computes a SHA-256 '
        + 'commitment with a 32-byte random salt. The public record keeps the commitment, never the answers.',
    },
    {
      n: 3, title: pl ? 'CSV file and FPGA permit' : 'CSV file', short: pl ? 'CSV/permit' : 'CSV', place: 'ARM',
      where: 'gateway', badges: ['plain'], bytes: csvBytes === null ? 'CSV, 1 row' : `CSV ${fmtBytes(csvBytes)}`,
      bytesText: true,
      bytesNote: pl ? 'header plus one row of four fields; the FPGA permit covers this run only'
        : 'header plus one row of four fields',
      plain: pl ? 'The answers go to a root-only temporary file, and a one-run FPGA permit is issued.'
        : 'The answers go to a root-only temporary file, and the encryption client starts.',
      explain: 'The gateway writes one CSV row to a root-only tmpfs directory (directory 0700, file 0600), '
        + (pl ? 'issues an FPGA permit valid for this run only, and starts the encryption client.'
          : 'and starts the encryption client; this backend needs no FPGA permit.'),
    },
    {
      n: 4, title: pl ? 'Key generation; public key to FPGA' : spec ? 'Key generation; public key to model'
        : 'Key generation', short: 'Keys',
      place: pl ? 'ARM→PL' : 'ARM', where: 'encryption client', badges: ['key', 'pubkey'],
      bytes: fmtBytes(ct), bytesPrefix: 'public key',
      bytesNote: pl ? `public key ${fmtBytes(ct)} loaded into the PL over on-board DMA; the secret key never leaves ARM memory`
        : `public key ${fmtBytes(ct)}; the secret key never leaves ARM memory`,
      plain: pl ? 'A fresh CKKS key pair is generated: the secret key stays in CPU memory, the public key goes to the FPGA.'
        : spec ? 'A fresh CKKS key pair is generated: the secret key stays in CPU memory, the public key goes to the software model.'
          : 'A fresh CKKS key pair is generated; the secret key stays in CPU memory.',
      explain: pl
        ? `The client generates a CKKS key pair for this run in ARM memory. The secret key never leaves ARM memory; the `
          + `public key (${fmtBytes(ct)}) is loaded into the FPGA over on-board DMA, which raises one DMA interrupt (LOAD).`
        : spec
          ? 'The client generates a CKKS key pair for this run in ARM memory and hands the public key to the PL '
            + 'bit-exact software model; the secret key never leaves ARM memory.'
          : 'The client generates a CKKS key pair for this run in ARM memory; the secret key never leaves ARM memory.',
    },
    {
      n: 5, title: 'TLS 1.3 handshake', short: 'Handshake', place: 'Network', where: 'KV260 ↔ cloud', badges: ['public'],
      bytes: '~3 KB', bytesText: true, bytesNote: 'certificates, signatures and key exchange',
      plain: 'The KV260 and the cloud PC authenticate each other and open a TLS 1.3 channel.',
      explain: 'The client opens a TLS 1.3 connection to the cloud PC with mutual certificate authentication; each '
        + 'side also checks the pinned certificate SHA-256. Any mismatch stops the client.',
    },
    {
      n: 6, title: 'Standardization', short: 'Scale', place: 'ARM', where: 'encryption client', badges: ['plain'],
      bytes: fmtBytes(features * 8), bytesNote: `${features} doubles: z = (x − μ) / σ`,
      plain: 'The four answers are standardized with the model’s mean and standard deviation.',
      explain: 'The client computes z = (x − μ) / σ on the ARM with the model’s mean μ and standard deviation σ; '
        + 'an input with any |z| above 8 is refused.',
    },
    {
      n: 7, title: 'CKKS encoding', short: 'Encode', place: pl ? 'ARM→PL' : 'ARM', where: 'encryption client',
      badges: [pl ? 'chip' : 'plain'],
      bytes: fmtBytes(encodeBytes), bytesNote: `${features} × ${fmtInt(RING_N)} int64 plus a 32 B seed; Δ = 2³⁰`,
      plain: pl ? 'The values are encoded as CKKS plaintext polynomials and passed to the FPGA over on-board DMA.'
        : 'The values are encoded as CKKS plaintext polynomials.',
      explain: `The client encodes the ${features} standardized values as plaintext polynomials with scale Δ = 2³⁰ `
        + `(${features} × ${fmtInt(RING_N)} int64, ${fmtBytes(encodeBytes)})`
        + (pl ? ' and passes them, with a 32 B seed, to the FPGA over on-board DMA. The plaintext polynomials exist '
          + 'only on the KV260 board (ARM memory, DMA buffers and the FPGA) and never cross the network.'
          : '. The plaintext polynomials exist only in the ARM memory of the KV260 and never cross the network.'),
    },
    {
      n: 8, title: pl ? 'FPGA public-key encryption' : spec ? 'Public-key encryption (software model)'
        : 'Public-key encryption (ARM)', short: 'Encrypt',
      place: pl ? 'PL' : 'ARM', where: encWhere, badges: ['cipher'],
      bytes: fmtBytes(cts),
      bytesNote: `${features} ciphertexts of ${fmtBytes(ct)} each (2 polynomials × 3 RNS limbs × 4096 words)`,
      plain: pl ? `The FPGA encrypts them into ${features} ciphertexts with the public key.`
        : spec ? `The PL bit-exact software model encrypts them into ${features} ciphertexts on the ARM.`
          : `The ARM encrypts them into ${features} ciphertexts with the public key.`,
      explain: pl
        ? `The FPGA encrypts the ${features} plaintext polynomials with the public key in ${encCalls} `
          + `call${encCalls > 1 ? 's' : ''} and outputs ${features} ciphertexts (${fmtBytes(cts)}), raising one DMA `
          + 'interrupt (ENC).'
        : spec
          ? `The PL bit-exact software model encrypts the ${features} plaintext polynomials on the ARM and outputs `
            + `${features} ciphertexts bit-identical to the FPGA (${fmtBytes(cts)}).`
          : `The ARM encrypts the ${features} plaintext polynomials with the public key and outputs ${features} `
            + `ciphertexts (${fmtBytes(cts)}).`,
    },
    {
      n: 9, title: 'Upload ciphertexts', short: 'Upload', place: 'Network', where: 'KV260 → cloud', badges: ['tls'],
      bytes: fmtBytes(req), bytesWire: `on the wire ${fmtBytes(tlsWireBytes(req))}`,
      bytesNote: `${HEADER_BYTES} B public header + ${fmtBytes(cts)} ciphertexts; TLS records `
        + `${recordsText(upRecords)}; wire bytes computed from the protocol`,
      plain: `The ${features} ciphertexts are uploaded to the cloud PC over TLS 1.3.`,
      explain: `The client sends one EFHEW001 frame: a ${HEADER_BYTES} B public header and ${features} ciphertexts. `
        + `TLS 1.3 splits it into records of ${recordsText(upRecords)}; computed from the protocol, `
        + `${fmtBytes(tlsWireBytes(req))} cross the wire.`,
    },
    {
      n: 10, title: 'Cloud weighted sum (affine)', short: 'Cloud', place: 'Cloud', where: 'cloud PC', badges: ['cipher'],
      bytes: `${features} in, 1 out`, bytesText: true, bytesNote: `${features} input ciphertexts, 1 output ciphertext`,
      plain: 'The cloud PC computes a weighted sum directly on the ciphertexts; it holds no CKKS key and cannot decrypt.',
      explain: 'With the public model weights W and bias B, the cloud PC computes Σ W_f · ct_f + B in every RNS limb '
        + 'and outputs one ciphertext. The cloud PC holds no CKKS key, so it cannot decrypt or learn the answers or '
        + 'the score; its TLS server key only protects the transport and cannot open CKKS ciphertexts. The cloud '
        + 'compute time is logged in the server.log of the cloud PC.',
    },
    {
      n: 11, title: 'Return result ciphertext', short: 'Return', place: 'Network', where: 'cloud → KV260', badges: ['tls'],
      bytes: fmtBytes(res), bytesWire: `on the wire ${fmtBytes(tlsWireBytes(res))}`,
      bytesNote: `${HEADER_BYTES} B header + ${fmtBytes(ct)} ciphertext; TLS records ${recordsText(downRecords)}; `
        + 'wire bytes computed from the protocol',
      plain: 'The cloud PC returns one result ciphertext to the KV260.',
      explain: `The cloud PC returns a ${HEADER_BYTES} B header and one ciphertext (${fmtBytes(ct)}). TLS 1.3 splits it `
        + `into records of ${recordsText(downRecords)}; computed from the protocol, ${fmtBytes(tlsWireBytes(res))} `
        + 'cross the wire. The client checks that the response is bound to the request.',
    },
    {
      n: 12, title: 'Decryption', short: 'Decrypt', place: 'ARM', where: 'encryption client', badges: ['owner'],
      bytes: '8 B', bytesNote: 'one double, the model score: c0 + c1 · s',
      plain: 'The KV260 decrypts the result with its secret key and obtains the model score.',
      explain: 'The client computes c0 + c1 · s with the secret key on the ARM and decodes one 8 B model score into a '
        + 'root-only temporary file; on exit it clears the secret key from memory.',
    },
    {
      n: 13, title: 'Verify, grade and wipe', short: 'Grade', place: 'ARM', where: 'gateway', badges: ['owner'],
      bytes: `wipe ${wiped ? wiped.length : pl ? 3 : 2} files`, bytesText: true,
      bytesNote: (wiped ? `overwritten with zeros and deleted: ${wiped.join(', ') || 'none'}`
        : `overwrites with zeros and deletes ${wipeFiles}`) + keep,
      plain: noScore
        ? (retained ? `The gateway got no score, so no level is assigned; it wipes the temporary files. ${keptMarker(rehearsal)} until disclosure or reboot.`
          : 'The gateway got no score, so no level is assigned; it only wipes the temporary files.')
        : retained ? `The gateway checks the score, assigns the risk level and wipes the temporary files. ${keptMarker(rehearsal)} until disclosure or reboot.`
          : 'The gateway checks the score against the plaintext model, assigns the risk level and wipes the temporary files.',
      explain: noScore
        ? 'The gateway got no model score, so it neither recomputes the reference score nor assigns a level; it only '
          + `overwrites with zeros and deletes the CSV and score files${permit}${keep}.`
        : 'The gateway recomputes the reference score with the plaintext model, checks that the CKKS result is within '
          + '2 × 10⁻³ of it, assigns the risk level from the level edges, then overwrites with zeros and deletes the '
          + `CSV and score files${permit}${keep}.`,
    },
  ];
}

// The caption of the stage panel: one stage, or a measured group of stages in the replay.
export function stageCaption(defs, stages) {
  const list = (stages || []).map((n) => defs[n - 1]).filter(Boolean);
  if (!list.length) return null;
  const first = list[0].n;
  const last = list[list.length - 1].n;
  const head = list.length > 1 ? `Stages ${first}–${last}` : `Stage ${first} · ${list[0].title}`;
  return { head, text: list.map((d) => d.plain).join(' ') };
}

// ------------------------------------------------------------------------------------------- event reducer
export function createStore() {
  return { runs: new Map(), order: [], lastSeq: 0 };
}

function newRun(id) {
  return {
    id, kind: null, backend: null, model: null, model_sha256: null, commitment: null,
    accepted: false, owner: null, refused: null, spawned: null, exited: null, irq: null, result: null,
    wiped: null, fatal: null, errors: [], progressIrq: [], progressIo: [],
    t: {}, arrival: {}, firstSeq: null, lastSeq: null,
  };
}

// Applies one envelope; returns the run it touched (or null for an unusable envelope or an old seq).
export function applyEvent(store, env, localMs = null) {
  if (!env || typeof env !== 'object' || typeof env.seq !== 'number' || typeof env.run !== 'string') return null;
  if (env.seq <= store.lastSeq) return null;
  store.lastSeq = env.seq;
  let run = store.runs.get(env.run);
  if (!run) {
    run = newRun(env.run);
    store.runs.set(env.run, run);
    store.order.push(env.run);
    run.firstSeq = env.seq;
    run.arrival.first = localMs;
  }
  run.lastSeq = env.seq;
  const d = env.data && typeof env.data === 'object' ? env.data : {};
  const t = env.t_mono_ns;
  if (run.t.first === undefined) run.t.first = t;
  run.t.last = t;
  switch (env.type) {
    case 'form.accepted':
      if (env.class === 'public') {
        run.kind = d.kind || 'form';
        run.backend = d.backend || run.backend;
        run.model = d.model || run.model;
        run.model_sha256 = d.model_sha256 || run.model_sha256;
        run.commitment = d.commitment || run.commitment;
        run.accepted = true;
        if (run.t.accepted === undefined) run.t.accepted = t;
        if (run.arrival.accepted === undefined) run.arrival.accepted = localMs;
      } else {
        run.owner = { features: d.features, values: d.values, x: d.x, z: d.z, contributions: d.contributions, bias: d.bias };
        run.commitment = run.commitment || d.commitment || null;
        run.kind = run.kind || 'form';
        run.accepted = true;
        if (run.t.accepted === undefined) run.t.accepted = t;
        if (run.arrival.accepted === undefined) run.arrival.accepted = localMs;
      }
      break;
    case 'form.refused':
      run.kind = 'form';
      run.refused = { code: d.code, message: d.message, field: d.field, note: d.note };
      run.t.refused = t;
      break;
    case 'client.spawned':
      run.kind = run.kind || d.kind || null;
      run.backend = run.backend || d.backend || null;
      run.spawned = d;
      run.t.spawned = t;
      run.arrival.spawned = localMs;
      break;
    case 'progress.irq':
      run.progressIrq.push(d);
      break;
    case 'progress.io':
      run.progressIo.push(d);
      break;
    case 'client.exited':
      run.exited = d;
      run.t.exited = t;
      break;
    case 'irq.delta':
      run.irq = d;
      break;
    case 'result':
      run.result = d;
      run.t.result = t;
      break;
    case 'error':
      run.errors.push(d);
      if (d.fatal) { run.fatal = d; run.t.fatal = t; }
      break;
    case 'wiped':
      run.wiped = d;
      run.t.wiped = t;
      break;
    default:
      break;
  }
  return run;
}

export function isFormRun(run) {
  return !!run && (run.kind === 'form' || (run.kind === null && (run.accepted || !!run.refused)));
}

export function runFinished(run) {
  return !!run && (!!run.wiped || !!run.refused || (!!run.fatal && !run.spawned));
}

export function latestFormRun(store, { finishedOnly = false } = {}) {
  for (let i = store.order.length - 1; i >= 0; i--) {
    const run = store.runs.get(store.order[i]);
    if (isFormRun(run) && (!finishedOnly || runFinished(run))) return run;
  }
  return null;
}

function reportOf(run) {
  const r = run && run.exited && run.exited.report;
  return r && typeof r === 'object' ? r : null;
}

function trace0(run) {
  const r = reportOf(run);
  return r && Array.isArray(r.trace) && r.trace.length ? r.trace[0] : null;
}

// ------------------------------------------------------------------------------------------- live markers
// Markers from the progress sampler (board kernel counters, sampled every 25 ms): times since client.spawned.
export function liveMarks(run, sizes = DEFAULT_SIZES) {
  const m = {
    load: null, enc: null, firstWrite: null, uploadStarted: null, uploadDone: null, downloadStarted: null,
    downloadDone: null, wchar: null, rchar: null, downloaded: null, sampled: false, irqLines: {},
  };
  if (!run) return m;
  for (const e of run.progressIrq) {
    m.sampled = true;
    const delta = typeof e.delta === 'number' ? e.delta : typeof e.index === 'number' ? e.index : 0;
    const line = String(e.irq);
    m.irqLines[line] = Math.max(m.irqLines[line] || 0, delta);
    if (delta >= 1 && m.load === null) m.load = e.t_ns;
    if (delta >= 2 && m.enc === null) m.enc = e.t_ns;
  }
  let baseR = 0;
  for (const e of run.progressIo) {
    m.sampled = true;
    const w = e.wchar;
    const r = e.rchar;
    m.wchar = w;
    m.rchar = r;
    if (w > 0 && m.firstWrite === null) m.firstWrite = e.t_ns;
    if (w < UPLOAD_STARTED_BYTES) baseR = r;
    if (w >= UPLOAD_STARTED_BYTES && m.uploadStarted === null) m.uploadStarted = e.t_ns;
    if (w >= sizes.request_frame_bytes && m.uploadDone === null) m.uploadDone = e.t_ns;
    if (m.uploadStarted !== null) {
      const down = Math.max(0, r - baseR);
      m.downloaded = down;
      if (down >= TLS_RECORD_MAX && m.downloadStarted === null) m.downloadStarted = e.t_ns;
      if (down >= sizes.response_frame_bytes && m.downloadDone === null) m.downloadDone = e.t_ns;
    }
  }
  return m;
}

// ----------------------------------------------------------------------------------------- stage states
const FAIL_STAGE = [
  [/^NORMALIZATION_REFUSED$/, 6],
  [/^(OWNER_ENCRYPT|OWNER_ENCODE)/, 8],
  [/^OWNER_DECRYPT/, 12],
  [/^(OWNER_|PL_CAPS|PL_DEVICE|PL_LOAD)/, 4],
  [/^(PL_PERMIT_|PL_REQUIRES_|PL_ROOT_|CPU_SPEC_TAKES_|RUN_SETUP|CLIENT_SPAWN|WORKDIR_UNSAFE)/, 3],
  [/^(TLS_PEER_|TLS_HANDSHAKE|TLS_CA|TLS_LOCAL|LITERAL_IPV4|SOCKET_CONNECT)/, 5],
  [/^(WIRE_|RESPONSE_)/, 11],
  [/^(VERIFICATION_FAILED|PL_CLOCK_RANGE|CPU_SPEC_PL_FRAME_ACCOUNTING|IRQ_|CLIENT_REPORT_MISMATCH|SCORE_FILE|CLIENT_OUTPUT|MODEL_UNKNOWN)/, 13],
];

// The stage a fatal code stops at; `reached` is the number of stages already done.
export function failStage(code, reached) {
  if (typeof code !== 'string') return null;
  for (const [re, stage] of FAIL_STAGE) if (re.test(code)) return stage;
  if (/^(TLS_|SOCKET_)/.test(code)) return reached >= 8 ? Math.min(Math.max(reached + 1, 9), 11) : 5;
  return Math.min(Math.max(reached + 1, 3), 13);
}

// One of 'idle', 'wait', 'active', 'done', 'fail', 'skip' per stage (index 0 = stage 1).
export function stageStates(run, sizes = DEFAULT_SIZES) {
  const states = new Array(STAGE_COUNT).fill(run ? 'wait' : 'idle');
  if (!run) return states;
  if (run.refused) {
    states[0] = 'done';
    states[1] = 'fail';
    for (let i = 2; i < STAGE_COUNT; i++) states[i] = 'skip';
    return states;
  }
  const m = liveMarks(run, sizes);
  const report = reportOf(run);
  const clean = !!(run.exited && run.exited.returncode === 0 && report);
  let reached = 0;
  if (run.accepted) reached = 2;
  if (run.spawned) reached = 3;
  if (m.load !== null || m.firstWrite !== null) reached = Math.max(reached, 4);
  if (m.enc !== null || m.uploadStarted !== null) reached = Math.max(reached, 8);
  if (m.uploadDone !== null) reached = Math.max(reached, 9);
  if (m.downloadStarted !== null) reached = Math.max(reached, 10);
  if (m.downloadDone !== null) reached = Math.max(reached, 11);
  if (clean) reached = Math.max(reached, 12);
  if (run.wiped && run.result && run.result.passed && !run.fatal) reached = 13;
  if (run.fatal) {
    const f = Math.max(failStage(run.fatal.code, reached) || reached + 1, 1);
    for (let i = 0; i < STAGE_COUNT; i++) states[i] = i < f - 1 ? 'done' : i === f - 1 ? 'fail' : 'skip';
    // The gateway still wipes the private files after a STOP: stage 13 is done as far as the wipe goes.
    if (run.wiped && f < STAGE_COUNT) states[STAGE_COUNT - 1] = 'done';
    return states;
  }
  for (let i = 0; i < reached; i++) states[i] = 'done';
  if (reached < STAGE_COUNT) states[reached] = 'active';
  return states;
}

// ------------------------------------------------------------------------------------------------ timings
function positive(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
}

// Measured durations (ns) per time group plus totals. local: {submitToCommitNs} measured by this screen.
export function stageTimes(run, local = null) {
  const out = {};
  for (const g of TIME_GROUPS) out[g.id] = { ns: null, source: g.source, group: g };
  if (!run) return out;
  const t = run.t;
  const report = reportOf(run);
  const tr = trace0(run);
  if (local && positive(local.submitToCommitNs) !== null) {
    out.submit.ns = local.submitToCommitNs;
    if (local.recorded) out.submit.recorded = true;
  }
  if (typeof t.accepted === 'number' && typeof t.spawned === 'number') out.setup.ns = positive(t.spawned - t.accepted);
  if (report) out.cold.ns = positive(report.cold_context_and_TLS_ns);
  if (tr) {
    out.prepare.ns = positive(tr.prepare_ns);
    out.roundtrip.ns = positive(tr.TLS_roundtrip_and_validate_ns);
    out.decrypt.ns = positive(tr.decrypt_ns);
  }
  if (typeof t.exited === 'number' && typeof t.wiped === 'number') out.finish.ns = positive(t.wiped - t.exited);
  const wall = run.exited ? positive(run.exited.wall_ns) : null;
  const input = report ? positive(report.input_read_ns) : null;
  const elapsed = report ? positive(report.elapsed_ns) : null;
  const gatewayTotal = typeof t.accepted === 'number' && typeof t.wiped === 'number' ? positive(t.wiped - t.accepted) : null;
  // The gateway's accepted-to-wiped time is exactly stages 3-13 plus the client time that no stage owns (process
  // start-up, input read, exit): that remainder is a row of its own, so the time column adds up to the total.
  const onBoard = BOARD_GROUPS.map((id) => out[id].ns);
  const other = gatewayTotal !== null && onBoard.every((v) => v !== null)
    ? positive(gatewayTotal - onBoard.reduce((a, b) => a + b, 0)) : null;
  out.extra = {
    wall_ns: wall,
    input_read_ns: input,
    elapsed_ns: elapsed,
    unitemized_ns: wall !== null && input !== null && out.cold.ns !== null && elapsed !== null
      ? positive(wall - input - out.cold.ns - elapsed) : null,
    gateway_total_ns: gatewayTotal,
    other_ns: other,
    // Total = every row of the table: stages 1-2 as measured by this screen (when it sent the form) + the gateway's
    // accepted-to-wiped time. Without stages 1-2 the total is the gateway's alone and says so (total_from: 3).
    total_ns: gatewayTotal === null ? null : gatewayTotal + (out.submit.ns === null ? 0 : out.submit.ns),
    total_from: out.submit.ns === null ? 3 : 1,
  };
  return out;
}

// The time groups the gateway's accepted-to-wiped clock covers (stages 3-13).
const BOARD_GROUPS = Object.freeze(['setup', 'cold', 'prepare', 'roundtrip', 'decrypt', 'finish']);

// ------------------------------------------------------------------------------------------------- replay
export const NICE_FACTORS = Object.freeze([1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000,
  100000, 200000, 500000, 1000000]);
export const REPLAY_RANGES = Object.freeze({
  all: { first: 1, last: 13, targetMs: 20000 },
  detail: { first: 6, last: 12, targetMs: 12000 },
});

// A replay of the measured durations, slowed by one factor N for the whole range; unmeasured groups are left out.
export function replayPlan(times, range = 'all') {
  const spec = REPLAY_RANGES[range] || REPLAY_RANGES.all;
  const segments = [];
  let realNs = 0;
  for (const g of TIME_GROUPS) {
    if (g.stages[0] < spec.first || g.stages[g.stages.length - 1] > spec.last) continue;
    const ns = times && times[g.id] ? times[g.id].ns : null;
    if (!(typeof ns === 'number' && ns > 0)) continue;
    segments.push({ group: g.id, stages: g.stages.slice(), realNs: ns, startMs: 0, durMs: 0 });
    realNs += ns;
  }
  if (!segments.length) return null;
  const maxFactor = (spec.targetMs * 1e6) / realNs;
  let factor = 1;
  for (const f of NICE_FACTORS) if (f <= maxFactor) factor = f;
  let at = 0;
  for (const s of segments) {
    s.startMs = at;
    s.durMs = (s.realNs * factor) / 1e6;
    at += s.durMs;
  }
  // The full replay leaves out the client's start-up and exit, which no stage owns (the table's own row for it).
  const extra = times && times.extra ? times.extra : {};
  const excludedNs = range === 'all' && typeof extra.other_ns === 'number' && extra.other_ns > 0
    ? extra.other_ns : null;
  return {
    range, factor, segments, totalMs: at, realNs, excludedNs, banner: `Replay at measured timing, slowed ×${fmtInt(factor)}`,
    excludedText: excludedNs === null ? '' : ` (excluding client start-up and exit, ${fmtDuration(excludedNs)})`,
  };
}

// The segment active at replay time ms (null after the end).
export function replayAt(plan, ms) {
  if (!plan) return null;
  for (const s of plan.segments) if (ms >= s.startMs && ms < s.startMs + s.durMs) return s;
  return null;
}

// --------------------------------------------------------------------------------------------- level view
function levelItems(form) {
  return (form && form.levels && Array.isArray(form.levels.items)) ? form.levels.items : [];
}

export function levelView(run, form) {
  const levels = (form && form.levels) || {};
  const band = typeof levels.band_abs_logit === 'number' ? levels.band_abs_logit : 0.002;
  if (!run) return { state: 'idle' };
  if (run.refused) {
    return { state: 'refused', code: run.refused.code, message: refusalText(run.refused.code) };
  }
  const r = run.result;
  if (r) {
    const errorText = `CKKS result vs. plaintext model: |Δ| = ${fmtSci(r.abs_error)} (tolerance ${fmtSci(r.max_abs_error)})`;
    if (!r.passed) {
      return {
        state: 'unverified', errorText,
        message: 'The CKKS result differs from the plaintext reference beyond the tolerance, so no level is shown.',
      };
    }
    if (Array.isArray(r.boundary)) {
      return {
        state: 'boundary', title: `Between L${r.boundary[0]} and L${r.boundary[1]}`,
        boundary: r.boundary.slice(), errorText,
        explain: `The score is within ${fmtSci(band)} of a level boundary, so no level is assigned.`,
      };
    }
    const item = levelItems(form).find((i) => i.level === r.level) || null;
    let observed = '';
    if (typeof r.observed_rate === 'number') {
      observed = `Test-data share of this level with prediabetes or diabetes: ${fmtPercent(r.observed_rate)}`;
      if (item && typeof item.observed_rows === 'number' && typeof item.observed_positives === 'number') {
        observed += ` (${fmtInt(item.observed_positives)} of ${fmtInt(item.observed_rows)})`;
      }
    }
    return {
      state: 'level', level: r.level, code: `L${r.level}`, name: `Level ${r.level}`,
      label: LEVEL_TEXT[r.level] || '', observed, errorText,
    };
  }
  if (run.fatal) {
    return {
      state: 'error', code: run.fatal.code, message: errorText(run.fatal.code), stop: !!run.fatal.stop, line: NO_RETRY_LINE,
    };
  }
  return { state: 'running' };
}

export function levelScale(form) {
  return levelItems(form).map((i) => ({
    level: i.level, code: `L${i.level}`, name: `Level ${i.level}`, label: LEVEL_TEXT[i.level] || '',
  }));
}

// The level scale only where a level applies or may still apply.
export function showsScale(state) {
  return !['refused', 'error', 'unverified'].includes(state);
}

// ------------------------------------------------------------------------------------------ evidence view
export function evidenceView(run, status) {
  const out = {
    commitment: '—', request: '—', response: '—', deviceCalls: '—', irq: '—', irqPassed: null, plHz: '—',
    frames: '—', complete: false,
  };
  if (!run) return out;
  const sizes = frameSizes(status, run);
  const ev = run.result && run.result.evidence ? run.result.evidence : null;
  const report = reportOf(run);
  const tr = trace0(run);
  out.commitment = hexPrefix((ev && ev.commitment) || run.commitment);
  out.request = hexPrefix((ev && ev.request_sha256) || (tr && tr.request_sha256));
  out.response = hexPrefix((ev && ev.response_payload_sha256) || (tr && tr.response_payload_sha256));
  const calls = ev ? ev.device_calls : report ? report.device_calls : null;
  out.deviceCalls = typeof calls === 'number' ? fmtInt(calls) : '—';
  const delta = (ev && ev.irq_delta) || (run.irq && run.irq.delta);
  if (run.backend === 'pl') {
    out.irq = fmtIrqDelta(delta);
    out.irqPassed = run.irq ? run.irq.passed : null;
  } else if (run.irq || ev) {
    out.irq = 'n/a';
  }
  const hz = ev ? ev.PL_hz : report ? report.PL_hz : null;
  out.plHz = run.backend === 'pl' ? fmtMHz(hz) : (run.irq || ev) ? 'n/a' : '—';
  out.complete = out.request !== '—' && out.response !== '—';
  // Frame sizes only for a run whose request and response crossed the network.
  out.frames = out.complete ? `${fmtBytes(sizes.request_frame_bytes)} / ${fmtBytes(sizes.response_frame_bytes)}` : '—';
  return out;
}

// ------------------------------------------------------------------------------------------ form checking
// Mirrors demo/edge/efgw/model.py Inference.refusal for the values the screen is about to send.
export function checkForm(values, form) {
  const fields = (form && form.fields) || [];
  const result = (code, field) => ({ code, field, message: refusalText(code) });
  const names = fields.map((f) => f.name).sort();
  const keys = values && typeof values === 'object' ? Object.keys(values).sort() : [];
  if (names.join(',') !== keys.join(',')) return result(form ? form.refuse_fields : 'FORM_FIELDS', null);
  for (const f of fields) {
    const v = values[f.name];
    if (f.kind === 'choice') {
      if (!Number.isInteger(v)) return result(f.refuse_invalid, f.name);
      const refused = (f.refused_options || []).find((o) => o.value === v);
      if (refused) return result(refused.code, f.name);
      if (!(f.options || []).some((o) => o.value === v)) return result(f.refuse_invalid, f.name);
    } else {
      if (typeof v !== 'number' || !Number.isFinite(v)) return result(f.refuse_invalid, f.name);
      if (Number(v.toFixed(f.decimals || 0)) !== v) return result(f.refuse_invalid, f.name);
      if (v < f.minimum) return result(f.refuse_below, f.name);
      if (v > f.maximum) return result(f.refuse_above, f.name);
    }
  }
  return null;
}

// The BMI text as the screen sends it: a number when the text is one, else the text (the gateway refuses it).
export function parseBmiText(text) {
  const s = String(text == null ? '' : text).trim().replace(/，/g, '.').replace(/．/g, '.');
  if (/^[0-9]+(\.[0-9]+)?$/.test(s)) return Number(s);
  return s;
}

// BMI from height (cm) and weight (kg), rounded half up to one decimal; null when the inputs are not plausible.
export function bmiFromMetric(heightCm, weightKg) {
  const h = Number(heightCm);
  const w = Number(weightKg);
  if (!Number.isFinite(h) || !Number.isFinite(w) || h < 50 || h > 250 || w < 10 || w > 400) return null;
  const bmi = w / ((h / 100) ** 2);
  return Math.round(bmi * 10 + 1e-9) / 10;
}

export function presetFor(values, presets) {
  if (!values || !Array.isArray(presets)) return null;
  for (const p of presets) {
    const f = p.form || {};
    const keys = Object.keys(f);
    if (keys.length && keys.every((k) => values[k] === f[k]) && Object.keys(values).length === keys.length) return p;
  }
  return null;
}

// ------------------------------------------------------------------------------------------ screenshot mode
// ?shot=all, ?shot=stage=N, ?shot=stage&stage=N, ?shot=N or ?stage=N; ?run=<id> picks a run.
export function parseShot(search) {
  const p = new URLSearchParams(search || '');
  const runParam = p.get('run');
  const run = runParam && /^r[0-9a-f]{12}$/.test(runParam) ? runParam : null;
  const shot = p.get('shot');
  let stage = p.get('stage');
  if (shot === null && stage === null) return { mode: null, stage: null, run };
  if (shot !== null) {
    const m = /^(?:stage[=:\-]?)?(\d{1,2})$/.exec(shot);
    if (m) stage = m[1];
  }
  if (stage !== null && /^\d{1,2}$/.test(stage)) {
    const n = Number(stage);
    if (n >= 1 && n <= STAGE_COUNT) return { mode: 'stage', stage: n, run };
  }
  return { mode: 'all', stage: null, run };
}

// --------------------------------------------------------------------------------------------- history row
// local: what this page itself sent for the run ({values, backend}), used when the events do not carry them
// (a refused form has no owner values and no backend).
export function runSummary(run, form, local = null) {
  const presets = (form && form.presets) || [];
  const values = run && run.owner && run.owner.values ? run.owner.values : local && local.values ? local.values : null;
  const preset = presetFor(values, presets);
  const backend = run && run.backend ? run.backend : local && local.backend ? local.backend : null;
  const view = levelView(run, form);
  let outcome = 'running';
  if (view.state === 'level') outcome = `${view.name} (${view.label})`;
  else if (view.state === 'boundary') outcome = `${view.title}, not graded`;
  else if (view.state === 'refused') outcome = `refused (${view.code})`;
  else if (view.state === 'unverified') outcome = 'verification failed';
  else if (view.state === 'error') outcome = `not completed (${view.code})`;
  const tr = trace0(run);
  return {
    run: run ? run.id : null,
    preset: preset ? preset.id : null,
    known: !!values,
    backend: backend ? (BACKEND_SHORT[backend] || backend) : '—',
    outcome,
    request: hexPrefix(tr && tr.request_sha256, 12),
    state: view.state,
  };
}
