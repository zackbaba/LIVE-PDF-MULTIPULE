/* ============================================================
 * routes/generate.js
 * POST /generate  → renders every job with Puppeteer and streams
 *                   back ONE application/zip archive.
 *
 * Body A (batch mode, used by the frontend):
 *   { settings:{...}, jobs:[{ name:"pdf1.pdf", html:"<p>…</p>" }, …] }
 *
 * Body B (classic mode):
 *   { contents:[{title,html}], keywords:[...], settings:{...} }
 * ============================================================ */
'use strict';

const express = require('express');
const archiver = require('archiver');
const { renderPdf } = require('../utils/pdf');
const { buildDocument, safeName } = require('../utils/template');

const router = express.Router();

/* ---------- helpers ---------- */
const escapeRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Content 1 → pdf1, Content 2 → pdf01, Content 3 → pdf001 … */
function fileName(prefix, contentIndex, itemIndex) {
  return `${prefix || 'pdf'}${String(itemIndex + 1).padStart(contentIndex + 1, '0')}.pdf`;
}

/** Expand contents × keywords into flat jobs. */
function expand(contents, keywords, settings) {
  const ph = settings.placeholder || '{keyword}';
  const re = new RegExp(escapeRe(ph), 'g');
  const jobs = [];
  contents.forEach((c, ci) => {
    keywords.forEach((k, ki) => {
      jobs.push({
        name: fileName(settings.prefix, ci, ki),
        html: String(c.html || '').replace(re, k)
      });
    });
  });
  return jobs;
}

/** Run tasks with bounded concurrency, preserving input order. */
async function runQueue(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      try { results[i] = { ok: true, value: await worker(items[i], i) }; }
      catch (e) { results[i] = { ok: false, error: e.message, item: items[i] }; }
    }
  });
  await Promise.all(runners);
  return results;
}

/* ---------- route ---------- */
router.post('/', async (req, res) => {
  const body = req.body || {};
  const settings = body.settings || {};
  let jobs = Array.isArray(body.jobs) ? body.jobs : null;

  try {
    if (!jobs) {
      const contents = Array.isArray(body.contents) ? body.contents : [];
      const keywords = (Array.isArray(body.keywords) ? body.keywords : [])
        .map(k => String(k).trim()).filter((k, i, a) => k && a.indexOf(k) === i);
      if (!contents.length) return res.status(400).json({ error: 'No content provided.' });
      if (!keywords.length) return res.status(400).json({ error: 'No keywords provided.' });
      jobs = expand(contents, keywords, settings);
    }
    if (!jobs.length) return res.status(400).json({ error: 'Nothing to generate.' });
    if (jobs.some(j => !j || typeof j.html !== 'string'))
      return res.status(400).json({ error: 'Invalid job payload — html string required.' });

    const concurrency = Math.max(1, Math.min(Number(settings.concurrency) || 4, 8));
    const t0 = Date.now();

    // Render everything first so a failure can still return a valid archive.
    const results = await runQueue(jobs, concurrency, async (job, i) => ({
      name: safeName(job.name, `document-${i + 1}.pdf`),
      buffer: await renderPdf(buildDocument(job.html, settings), settings)
    }));

    const ok = results.filter(r => r.ok);
    const failed = results.filter(r => !r.ok);
    failed.forEach(f => console.error('  render failed:', f.item && f.item.name, '→', f.error));

    if (!ok.length) {
      return res.status(500).json({ error: 'All PDF renders failed: ' + (failed[0] && failed[0].error) });
    }

    const zipName = (settings.zipName || 'Output').replace(/\.zip$/i, '') + '.zip';
    res.status(200);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);
    res.setHeader('X-Generated-Count', String(ok.length));
    res.setHeader('X-Failed-Count', String(failed.length));

    const archive = archiver('zip', {
      zlib: { level: settings.compression === 'STORE' ? 0 : 6 },
      store: settings.compression === 'STORE'
    });
    archive.on('warning', e => console.warn('  archive warning:', e.message));
    archive.on('error', e => { console.error('  archive error:', e); res.destroy(e); });
    archive.pipe(res);

    const used = new Set();
    ok.forEach(r => {
      let n = r.value.name, c = 1;
      while (used.has(n)) n = r.value.name.replace(/\.pdf$/i, `-${c++}.pdf`);
      used.add(n);
      archive.append(r.value.buffer, { name: n });          // flat — no folders
    });

    await archive.finalize();
    console.log(`  /generate → ${ok.length} PDFs (${failed.length} failed) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  } catch (err) {
    console.error('[generate]', err);
    if (!res.headersSent) res.status(500).json({ error: err.message || 'PDF generation failed.' });
    else res.destroy(err);
  }
});

module.exports = router;
