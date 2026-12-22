// ---- 星河音浪榜 · 前端共享（主题 / API / toast / 导航 / 封禁检查） ----
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var THEMES = ['classic','yellow','green','tencent','redgold','star','pink','neon','sea','forest','sunset','rose','mint','graphite'];
  function applyTheme(name) {
    if (!name || THEMES.indexOf(name) < 0) name = localStorage.getItem('xh_theme') || 'classic';
    document.body.classList.remove.apply(document.body.classList, THEMES.map(function (t) { return 'th-' + t; }));
    document.body.classList.add('th-' + name);
    localStorage.setItem('xh_theme', name);
    document.documentElement.setAttribute('data-theme', name);
    document.dispatchEvent(new CustomEvent('themechange', { detail: name }));
  }
  function getTheme() { return document.documentElement.getAttribute('data-theme') || localStorage.getItem('xh_theme') || 'classic'; }
  async function api(path, opts) {
    opts = opts || {};
    if (opts.json) { opts.method = opts.method || 'POST'; opts.headers = Object.assign({ 'content-type': 'application/json' }, opts.headers); opts.body = JSON.stringify(opts.json); }
    var r = await fetch(path, opts);
    var j = null; try { j = await r.json(); } catch (e) {}
    return { status: r.status, ok: r.ok, data: j };
  }
  var toastEl = null, toastTimer = null;
  function toast(msg, bad) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.style.borderColor = bad ? 'var(--bad)' : 'var(--accent)';
    toastEl.style.display = 'block'; clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.style.display = 'none'; }, 2600);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { if (n == null) n = 0; return Number(n).toLocaleString('zh-CN'); }
  function nav(to) { if (to) location.href = to; }
  window.XH = { $: $, api: api, toast: toast, esc: esc, fmt: fmt, nav: nav, applyTheme: applyTheme, getTheme: getTheme, THEMES: THEMES };
  applyTheme(localStorage.getItem('xh_theme') || 'classic');
  // 访问统计（非阻塞）
  try { fetch('/api/log', { method: 'POST', keepalive: true }); } catch (e) {}
  // 封禁检查
  (async function () {
    try { var r = await api('/api/ban/check'); if (r.ok && r.data && r.data.banned) { location.replace('/banned.html'); } } catch (e) {}
  })();
})();
