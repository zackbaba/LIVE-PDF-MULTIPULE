/* ============ utils.js — shared helpers (classic script, no modules) ============ */
(function (global) {
  'use strict';

  const APP = global.APP = global.APP || {};

  const U = APP.utils = {
    $:  (s, r) => (r || document).querySelector(s),
    $$: (s, r) => [...(r || document).querySelectorAll(s)],
    uid: () => 'e' + Math.random().toString(36).slice(2, 9),
    sleep: (ms) => new Promise(r => setTimeout(r, ms || 0)),
    yieldToUI: () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))),
    clamp: (v, a, b) => Math.min(b, Math.max(a, v)),

    escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); },

    fmtBytes(b) {
      if (b === null || b === undefined) return '—';
      const u = ['B', 'KB', 'MB', 'GB']; let i = 0;
      while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
      return b.toFixed(b < 10 && i ? 1 : 0) + ' ' + u[i];
    },

    fmtTime(ms) {
      if (!isFinite(ms) || ms < 0) return '—';
      const s = Math.round(ms / 1000);
      if (s < 60) return s + 's';
      const m = Math.floor(s / 60), r = s % 60;
      if (m < 60) return m + 'm ' + r + 's';
      return Math.floor(m / 60) + 'h ' + (m % 60) + 'm';
    },

    parseKeywords(raw) {
      const seen = new Set(), out = [];
      String(raw || '').split(/\r?\n/).forEach(l => {
        const k = l.trim();
        if (!k || seen.has(k)) return;
        seen.add(k); out.push(k);
      });
      return out;
    },

    /** Content 1 → pdf1, Content 2 → pdf01, Content 3 → pdf001 … */
    pdfName(prefix, contentIndex, itemIndex) {
      const width = contentIndex + 1;
      return (prefix || 'pdf') + String(itemIndex + 1).padStart(width, '0');
    },

    replaceAll(html, placeholder, value) {
      if (!placeholder) return html;
      return String(html).replace(new RegExp(U.escapeRe(placeholder), 'g'), value);
    },

    debounce(fn, ms) {
      let t; return function () {
        const a = arguments;
        clearTimeout(t);
        t = setTimeout(() => fn.apply(null, a), ms || 400);
      };
    },

    sanitize(html) {
      if (global.DOMPurify) {
        return global.DOMPurify.sanitize(html, {
          USE_PROFILES: { html: true },
          ADD_TAGS: ['style'],
          ADD_ATTR: ['style', 'align', 'colspan', 'rowspan', 'width', 'height', 'target', 'src', 'href', 'dir']
        });
      }
      const d = document.createElement('div');
      d.innerHTML = html;
      d.querySelectorAll('script,iframe,object,embed,link').forEach(n => n.remove());
      d.querySelectorAll('*').forEach(n => {
        [...n.attributes].forEach(a => { if (/^on/i.test(a.name)) n.removeAttribute(a.name); });
      });
      return d.innerHTML;
    },

    memoryUsage() {
      const m = performance.memory;
      return m ? U.fmtBytes(m.usedJSHeapSize) : 'n/a';
    },

    download(blob, name) {
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), { href: url, download: name });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  };
})(window);
