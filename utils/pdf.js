/* ============ utils/pdf.js — render one HTML document to a PDF buffer ============ */
'use strict';
const { getBrowser } = require('./browser');

const DEFAULTS = {
  pageSize: 'A4',
  orientation: 'portrait',
  margins: { top: 18, right: 16, bottom: 18, left: 16 },
  timeout: 60000
};

/** Normalise settings coming from the frontend. */
function normalise(s = {}) {
  const m = Object.assign({}, DEFAULTS.margins, s.margins || {});
  return {
    format: String(s.pageSize || DEFAULTS.pageSize),
    landscape: (s.orientation || 'portrait') === 'landscape',
    margin: {
      top: m.top + 'mm', right: m.right + 'mm',
      bottom: m.bottom + 'mm', left: m.left + 'mm'
    },
    timeout: Number(s.timeout) || DEFAULTS.timeout,
    header: s.header || '',
    footer: s.footer || ''
  };
}

/**
 * Render an HTML string with Chromium.
 * @param {string} html  complete HTML document
 * @param {object} settings
 * @returns {Promise<Buffer>} selectable-text PDF
 */
async function renderPdf(html, settings = {}) {
  const cfg = normalise(settings);
  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    page.setDefaultNavigationTimeout(cfg.timeout);
    page.setDefaultTimeout(cfg.timeout);

    // Missing remote images / broken fonts must never break a render.
    page.on('requestfailed', r => {
      if (process.env.VERBOSE) console.warn('  asset failed:', r.url().slice(0, 90));
    });
    page.on('pageerror', e => {
      if (process.env.VERBOSE) console.warn('  page error:', e.message);
    });

    await page.setContent(html, { waitUntil: ['load', 'domcontentloaded', 'networkidle0'], timeout: cfg.timeout });

    // Wait for webfonts and every image (resolved or failed) before printing.
    await page.evaluate(async () => {
      if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) {} }
      const imgs = [...document.images].filter(i => !i.complete);
      await Promise.all(imgs.map(i => new Promise(res => {
        i.addEventListener('load', res, { once: true });
        i.addEventListener('error', res, { once: true });
        setTimeout(res, 8000);
      })));
    });

    await page.emulateMediaType('print');

    const buffer = await page.pdf({
      format: cfg.format,
      landscape: cfg.landscape,
      margin: cfg.margin,
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      timeout: cfg.timeout
    });

    return buffer;
  } finally {
    try { await page.close(); } catch (_) {}
  }
}

module.exports = { renderPdf, normalise };
