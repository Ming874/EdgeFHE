"""Annotated screenshots for the demo talk script (EdgeFHE_demo_script.html).

Needs three local servers (see the script's appendix):
  python -B demo/console/evidence_console.py --replay <evidence dir> --probe-csv <evidence dir>/probe.csv
  python -B demo/flow/flow_server.py --owner "" --cloud http://127.0.0.1:8765
  python -B demo/ui/dev_server.py --port 8781
Writes shots/<name>.png: numbered red boxes drawn over the live pages, placed from the DOM (element boxes, or
SVG viewBox coordinates), so the boxes follow the pages when they change.
"""
import os
import sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'shots')
OWNER, AUD = 'http://127.0.0.1:8781/', 'http://127.0.0.1:8790/'
CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'

# Each box: n (badge text), dark (black dashed box: a fallback), parts (CSS selectors, or ('svg', selector, x, y, w, h) in viewBox units), pos (badge corner)
ANNOTATE = r"""
(items) => {
  const old = document.getElementById('__annot'); if (old) old.remove();
  const layer = document.createElement('div'); layer.id = '__annot';
  layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:99999;pointer-events:none';
  document.body.appendChild(layer);
  const sx = window.scrollX, sy = window.scrollY;
  const rectOf = (p) => {
    if (typeof p === 'string') {
      const els = [...document.querySelectorAll(p)].filter((e) => e.getClientRects().length);
      if (!els.length) throw new Error('no element: ' + p);
      return els.map((e) => e.getBoundingClientRect());
    }
    const [, sel, x, y, w, h] = p;
    const svg = document.querySelector(sel), m = svg.getScreenCTM();
    const a = new DOMPoint(x, y).matrixTransform(m), b = new DOMPoint(x + w, y + h).matrixTransform(m);
    return [{ left: a.x, top: a.y, right: b.x, bottom: b.y }];
  };
  for (const it of items) {
    const rs = it.parts.flatMap(rectOf);
    const pad = it.pad ?? 5;
    const L = Math.min(...rs.map((r) => r.left)) - pad + sx, T = Math.min(...rs.map((r) => r.top)) - pad + sy;
    const R = Math.max(...rs.map((r) => r.right)) + pad + sx, B = Math.max(...rs.map((r) => r.bottom)) + pad + sy;
    const box = document.createElement('div');
    box.style.cssText = `position:absolute;left:${L}px;top:${T}px;width:${R - L}px;height:${B - T}px;` +
      `border:3.5px ${it.dark ? 'dashed #161616' : 'solid #d7192e'};border-radius:7px;box-shadow:0 0 0 2px rgba(255,255,255,.85)`;
    layer.appendChild(box);
    // badge: tl tr bl br on a corner, tc top centre, lo / ro outside the box at mid-height (clear of the text)
    const d = 34, pos = it.pos || 'tl';
    const bx = pos === 'lo' ? L - d - 6 : pos === 'ro' ? R + 6 : pos === 'tc' ? (L + R) / 2 - d / 2
      : pos.includes('r') ? R - d / 2 - 2 : L - d / 2 + 2;
    const by = (pos === 'lo' || pos === 'ro') ? (T + B) / 2 - d / 2 : pos.includes('b') ? B - d / 2 : T - d / 2;
    const badge = document.createElement('div');
    badge.textContent = it.n;
    badge.style.cssText = `position:absolute;left:${bx}px;top:${by}px;width:${d}px;height:${d}px;border-radius:50%;` +
      `background:${it.dark ? '#161616' : '#d7192e'};color:#fff;font:700 20px/34px Arial,sans-serif;text-align:center;` +
      'box-shadow:0 0 0 2.5px #fff';
    layer.appendChild(badge);
  }
}
"""


def shot(pg, name, items, bottom_sel=None, clip=None, bottom_pad=24):
    pg.evaluate(ANNOTATE, items)
    pg.wait_for_timeout(150)
    path = os.path.join(OUT, name + '.png')
    if clip is None and bottom_sel:
        # from the step or tab bar down (the page title above it is the same on every page), to the last content
        bottom = pg.evaluate("(s) => Math.max(...[...document.querySelectorAll(s)].filter(e => e.getClientRects().length)"
                             ".map(e => e.getBoundingClientRect().bottom + window.scrollY))", bottom_sel)
        top = pg.evaluate("() => { const e = document.querySelector('nav.steps, nav.tabbar');"
                          " return e ? e.getBoundingClientRect().top + window.scrollY : 0; }")
        clip = {'x': 0, 'y': top, 'width': 1600, 'height': bottom + bottom_pad - top}
    pg.screenshot(path=path, full_page=True, clip=clip)
    print('SHOT', name)


def main():
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME)
        ctx = b.new_context(viewport={'width': 1600, 'height': 1000}, device_scale_factor=2)

        # ---------------------------------------------------------------- owner screen (KV260 monitor)
        o = ctx.new_page()
        o.goto(OWNER); o.wait_for_timeout(2500)
        o.click('#tab-1'); o.wait_for_timeout(500)
        o.evaluate("document.querySelectorAll('#presets button').forEach(b => { if (b.textContent.trim().startsWith('M')) b.id = '__m'; })")
        # a volunteer fills in the four fields; M is the fallback when nobody volunteers (dark, dashed)
        shot(o, 'o1_input', [
            {'n': 'M', 'parts': ['#__m'], 'dark': True},
            {'n': 1, 'parts': ['#form .field:not(.field-backend)'], 'pos': 'tl'},
            {'n': 2, 'parts': ['#bmi-helper summary'], 'pos': 'ro', 'pad': 4},
            {'n': 3, 'parts': ['#submit']},
        ], bottom_sel='#nav-next')
        o.click('#tab-2'); o.wait_for_timeout(600)
        shot(o, 'o2_encryption', [
            {'n': 1, 'parts': ['#stage-body tr.phase-setup', '#stage-body tr.in-setup'], 'pad': 2},
            {'n': 2, 'parts': ['#stage-body tr.phase-encrypt', '#stage-body tr.in-encrypt'], 'pad': 2},
            {'n': 3, 'parts': ['#stage-body tr.phase-cloud', '#stage-body tr.in-cloud'], 'pad': 2},
            {'n': 4, 'parts': ['#stage-body tr.phase-decrypt', '#stage-body tr.in-decrypt'], 'pad': 2},
            {'n': 5, 'parts': ['#stage-body tr.sum-total'], 'pad': 2},
        ], bottom_sel='#nav-next')
        o.click('#tab-3'); o.wait_for_timeout(600)
        shot(o, 'o3_result', [
            {'n': 1, 'parts': ['#level-kicker', '#level-main', '#level-sub'], 'pos': 'lo', 'pad': 8},
            {'n': 2, 'parts': ['#level-answers'], 'pos': 'lo', 'pad': 6},
        ], bottom_sel='#nav-next')
        o.click('#tab-4'); o.wait_for_timeout(600)
        shot(o, 'o4_evidence', [
            {'n': 1, 'parts': ['#step-4 .page-note'], 'pos': 'lo', 'pad': 8},
            {'n': 2, 'parts': ['.ev-hashes > div:nth-child(2)', '.ev-hashes > div:nth-child(3)'], 'pos': 'lo', 'pad': 6},
        ], bottom_sel='.evidence-body')

        # ---------------------------------------------------------------- audience screen (8790, projected)
        a = ctx.new_page()
        a.goto(AUD + '#overview'); a.wait_for_timeout(3000)
        shot(a, 'a1_overview', [
            {'n': 1, 'parts': [('svg', '#ov-arch', 10, 20, 440, 270)], 'pad': 3},
            {'n': 2, 'parts': [('svg', '#ov-arch', 462, 30, 478, 254)], 'pad': 0, 'pos': 'tc'},
            {'n': 3, 'parts': [('svg', '#ov-arch', 950, 20, 440, 270)], 'pad': 3},
            {'n': 4, 'parts': ['#ov-analogy']},
            {'n': 5, 'parts': ['.tbl:has(#kpi-row) .tcap', 'table.kpis'], 'pos': 'tr', 'pad': 8},
        ], bottom_sel='#panel-overview')
        # the live-results table alone, for the closing scene
        a.evaluate("document.getElementById('__annot').remove()")
        # (no boxes: the columns sit side by side, so the script names them instead)
        r = a.evaluate("(() => { const c = document.querySelector('.tbl:has(#kpi-row) .tcap').getBoundingClientRect(),"
                       " t = document.querySelector('table.kpis').getBoundingClientRect();"
                       " return {x: c.left - 16, y: c.top + scrollY - 12, width: c.width + 32, height: t.bottom - c.top + 24}; })()")
        shot(a, 'a1_table', [], clip=r)

        a.click('#tab-network'); a.wait_for_timeout(1200)
        shot(a, 'a3_network', [
            {'n': 1, 'parts': ['#fig-locks']},
            {'n': 2, 'parts': ['#fig-wire']},
            {'n': 3, 'parts': ['#fig-frame']},
        ], bottom_sel='#panel-network')
        a.click('#tab-cloud'); a.wait_for_timeout(1200)
        shot(a, 'a4_cloud', [
            {'n': 1, 'parts': [('svg', '#fig-cloud', 0, 34, 444, 208)], 'pos': 'lo', 'pad': 4},
            {'n': 2, 'parts': [('svg', '#fig-cloud', 4, 252, 330, 50)], 'pos': 'lo', 'pad': 3},
            {'n': 3, 'parts': [('svg', '#fig-cloud', 458, 2, 226, 286)], 'pos': 'ro', 'pad': 3},
        ], bottom_sel='#panel-cloud')
        a.click('#tab-energy'); a.wait_for_timeout(1200)
        shot(a, 'a5_energy', [
            {'n': 1, 'parts': [('svg', '#fig-rpj', 90, 30, 1215, 52)], 'pad': 2, 'pos': 'lo'},
            {'n': 2, 'parts': [('svg', '#fig-rpj', 90, 100, 522, 52)], 'pad': 2, 'pos': 'lo'},
            {'n': 3, 'parts': [('svg', '#fig-rpj', 650, 108, 540, 40)], 'pad': 2, 'pos': 'ro'},
            {'n': 4, 'parts': ['#panel-energy figure:not(.is-extra) figcaption'], 'pos': 'lo', 'pad': 4},
        ], bottom_sel='#panel-energy')
        a.click('#tab-proof'); a.wait_for_timeout(1200)
        shot(a, 'a6_proof', [
            {'n': 3, 'parts': ['#tbl-hash'], 'pos': 'lo'},
            {'n': 4, 'parts': ['#tbl-gates'], 'pos': 'tr'},
        ], bottom_sel='#panel-proof')

        # data flow: the recorded form plays when the tab opens; pause while the ciphertext crosses the network
        f = ctx.new_page()
        f.goto(AUD + '#overview'); f.wait_for_timeout(2500)
        f.click('#tab-flow')
        f.wait_for_selector('#steps li:nth-child(7).active', timeout=90000)
        f.wait_for_timeout(int(sys.argv[1]) if len(sys.argv) > 1 else 1900)
        f.click('#btn-pause'); f.wait_for_timeout(300)
        f.evaluate("document.getElementById('pkts').style.display = 'none'")   # the moving tag would sit under the boxes
        shot(f, 'a2_flow', [
            {'n': 1, 'parts': ['#n-owner']},
            {'n': 2, 'parts': ['#n-arm']},
            {'n': 3, 'parts': ['#n-fpga']},
            {'n': 4, 'parts': ['#n-nic', '#n-router'], 'pos': 'bl'},
            {'n': 5, 'parts': ['#n-server'], 'pos': 'tr'},
            {'n': 6, 'parts': ['#n-shark'], 'pos': 'tr'},
            {'n': 7, 'parts': ['#n-probe']},
            {'n': 8, 'parts': ['.flow-side .steps', '.flow-ctl'], 'pos': 'lo'},
        ], bottom_sel='#canvas, .flow-side', bottom_pad=4)
        b.close()


if __name__ == '__main__':
    main()
