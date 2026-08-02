/* ============ pdf-generator.js — Puppeteer + offline fallback ============ */
(function (global) {
  'use strict';
  const APP = global.APP = global.APP || {};
  const U = APP.utils;

  const API_BASE = (location.protocol === 'file:' ? '' : location.origin);
  let _serverState = null;

  async function detectServer(timeout) {
    if (_serverState !== null) return _serverState;
    if (location.protocol === 'file:' || !API_BASE) return (_serverState = false);
    try {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), timeout || 2500);
      const r = await fetch(API_BASE + '/api/health', { signal: c.signal });
      clearTimeout(t);
      const j = await r.json();
      _serverState = r.ok && j.puppeteer === true;
    } catch (e) { _serverState = false; }
    return _serverState;
  }

  const FONT_LINK =
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;700&family=Noto+Serif&family=Noto+Sans+Devanagari&family=Noto+Sans+Arabic&family=Noto+Sans+JP&family=Noto+Sans+SC&family=Noto+Color+Emoji&display=swap">';

  function buildDocument(bodyHtml, s) {
    s = s || {};
    const m = s.margins || { top: 18, right: 16, bottom: 18, left: 16 };
    const header = s.header ? '<div class="doc-header">' + s.header + '</div>' : '';
    const footer = s.footer ? '<div class="doc-footer">' + s.footer + '</div>' : '';
    return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' + FONT_LINK +
      '<style>' +
      '@page{size:' + (s.pageSize || 'A4') + ' ' + (s.orientation || 'portrait') +
      ';margin:' + m.top + 'mm ' + m.right + 'mm ' + m.bottom + 'mm ' + m.left + 'mm;}' +
      'html,body{margin:0;padding:0}' +
      'body{font-family:"Noto Sans","Noto Sans Devanagari","Noto Sans Arabic","Noto Sans JP","Noto Sans SC","Noto Color Emoji",Arial,sans-serif;' +
      'font-size:' + (s.baseFontSize || 14) + 'px;line-height:' + (s.lineHeight || 1.6) + ';color:#111;' +
      '-webkit-print-color-adjust:exact;print-color-adjust:exact;word-wrap:break-word}' +
      'img{max-width:100%;height:auto;page-break-inside:avoid}' +
      'table{border-collapse:collapse;max-width:100%}' +
      'td,th{border:1px solid #999;padding:6px 9px;vertical-align:top}' +
      'tr,td,th{page-break-inside:avoid}' +
      'h1,h2,h3,h4{page-break-after:avoid;margin:.7em 0 .4em}' +
      'p{margin:.45em 0}a{color:#1a56db;text-decoration:underline}' +
      'blockquote{border-left:4px solid #ccc;margin:.6em 0;padding:.2em .9em;color:#444}' +
      'pre{background:#f4f4f5;padding:10px;border-radius:6px;white-space:pre-wrap}' +
      '.page-break{page-break-after:always;break-after:page;height:0}' +
      '.doc-header{border-bottom:1px solid #ddd;padding-bottom:6px;margin-bottom:12px;font-size:11px;color:#555}' +
      '.doc-footer{border-top:1px solid #ddd;padding-top:6px;margin-top:14px;font-size:11px;color:#555}' +
      '</style></head><body>' + header + '<main>' + bodyHtml + '</main>' + footer + '</body></html>';
  }

  function fileName(prefix, contentIndex, itemIndex) {
    return (prefix || 'pdf') + String(itemIndex + 1).padStart(contentIndex + 1, '0');
  }

  function buildJobs(contents, keywords, settings) {
    const jobs = [];
    contents.forEach((c, ci) => {
      keywords.forEach((k, ki) => {
        jobs.push({
          contentIndex: ci, keywordIndex: ki,
          contentTitle: c.title, keyword: k,
          name: fileName(settings.prefix, ci, ki) + '.pdf',
          html: U.replaceAll(U.sanitize(c.html), settings.placeholder, k)
        });
      });
    });
    return jobs;
  }

  async function generateBatchOnServer(jobs, settings, signal) {
    const res = await fetch(API_BASE + '/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        settings: settings,
        jobs: jobs.map(j => ({ name: j.name, html: j.html }))
      }),
      signal: signal
    });
    if (!res.ok) {
      let msg = 'Backend error ' + res.status;
      try { msg = (await res.json()).error || msg; } catch (e) {}
      throw new Error(msg);
    }
    return res.blob();
  }

  /* Offline fallback — jsPDF */
  let _sandbox = null;
  function sandbox() {
    if (_sandbox && document.body.contains(_sandbox)) return _sandbox;
    _sandbox = document.createElement('iframe');
    Object.assign(_sandbox.style, {
      position: 'fixed', left: '-10000px', top: '0',
      width: '820px', height: '1200px', border: '0'
    });
    document.body.appendChild(_sandbox);
    return _sandbox;
  }

  async function generateLocalPdf(job, settings) {
    const JSPDF = global.jspdf && global.jspdf.jsPDF;
    if (!JSPDF) throw new Error('jsPDF not available for offline generation.');
    const fr = sandbox();
    fr.srcdoc = buildDocument(job.html, settings);
    await new Promise(r => (fr.onload = r));
    await U.yieldToUI();

    const doc = new JSPDF({
      unit: 'mm',
      format: (settings.pageSize || 'a4').toLowerCase(),
      orientation: settings.orientation || 'portrait',
      compress: settings.compression !== 'STORE'
    });
    const m = settings.margins || { top: 18, right: 16, bottom: 18, left: 16 };
    await doc.html(fr.contentDocument.body, {
      x: 0, y: 0,
      margin: [m.top, m.right, m.bottom, m.left],
      autoPaging: 'text',
      width: doc.internal.pageSize.getWidth() - m.left - m.right,
      windowWidth: 820,
      html2canvas: { scale: 1, useCORS: true, logging: false }
    });
    return doc.output('arraybuffer');
  }

  APP.PDF = {
    detectServer, buildDocument, buildJobs, fileName,
    generateBatchOnServer, generateLocalPdf,
    resetServerState: () => { _serverState = null; }
  };
})(window);
