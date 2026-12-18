"""Render EdgeFHE_demo_script.html to PDF and report scenes that do not fit on one A4 page.
usage: python render.py OUT.pdf"""
import pathlib
import sys
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
html = HERE / 'EdgeFHE_demo_script.html'
out = pathlib.Path(sys.argv[1]).resolve()
MM = 96 / 25.4
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='C:/Program Files/Google/Chrome/Application/chrome.exe')
    pg = b.new_page(viewport={'width': round(188 * MM), 'height': 1000})
    pg.goto(html.as_uri()); pg.wait_for_load_state('load'); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(500)
    pg.emulate_media(media='print')
    for name, h in pg.evaluate("""[...document.querySelectorAll('section')].map(s =>
            [s.querySelector('h2').textContent.slice(0, 24), s.getBoundingClientRect().height])"""):
        print('%-26s %5.1f mm%s' % (name, h / MM, '  OVER' if h / MM > 277 else ''))
    pg.pdf(path=str(out), format='A4', print_background=True, prefer_css_page_size=True)
    from pypdf import PdfReader
    print('PAGES', len(PdfReader(str(out)).pages))
    b.close()
print('PDF', out)
