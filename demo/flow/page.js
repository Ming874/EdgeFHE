'use strict';
/* EdgeFHE demo page: the six tabs. The number keys 1-6 switch tabs (for the presenter), the arrow keys move between
   them, and the URL hash keeps the tab across a reload. When a new live form starts, the page brings the flow tab
   to the front unless the presenter has turned that off (remembered in this browser only). */
(function () {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const auto = document.getElementById('auto-flow');
  const KEY = 'edgefhe.autoFlow';

  function show(name, focus) {
    const t = tabs.find((x) => x.dataset.tab === name) || tabs[0];
    for (const x of tabs) {
      const on = x === t;
      x.setAttribute('aria-selected', on ? 'true' : 'false');
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
    }
    document.body.dataset.tab = t.dataset.tab;
    if (location.hash !== '#' + t.dataset.tab) history.replaceState(null, '', '#' + t.dataset.tab);
    if (focus) t.focus();
    window.dispatchEvent(new Event('resize'));        // charts that read their width draw again
    document.dispatchEvent(new CustomEvent('tab:shown', { detail: t.dataset.tab }));
  }

  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t.dataset.tab));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const j = (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
      show(tabs[j].dataset.tab, true);
      e.preventDefault();
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= tabs.length) show(tabs[n - 1].dataset.tab);
  });
  document.addEventListener('flow:run', () => { if (!auto || auto.checked) show('flow'); });

  if (auto) {
    try { if (localStorage.getItem(KEY) === '0') auto.checked = false; } catch (e) { /* storage blocked */ }
    auto.addEventListener('change', () => {
      try { localStorage.setItem(KEY, auto.checked ? '1' : '0'); } catch (e) { /* storage blocked */ }
    });
  }
  show((location.hash || '').slice(1) || 'overview');
})();
