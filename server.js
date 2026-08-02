/* ============================================================
 * Dynamic PDF Maker — Node.js + Express + Puppeteer backend
 * Serves the existing frontend and renders true Chrome PDFs.
 * ============================================================ */
'use strict';

const path = require('path');
const fs = require('fs');
const express = require('express');
const generateRouter = require('./routes/generate');
const { getBrowser, closeBrowser } = require('./utils/browser');

const app = express();
const PORT = process.env.PORT || 3000;

/* ---------- middleware ---------- */
app.use(express.json({ limit: '200mb' }));          // large base64 images
app.use(express.urlencoded({ extended: true, limit: '200mb' }));

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

/* ---------- static frontend (project root + /public) ---------- */
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.use(express.static(__dirname, { extensions: ['html'] }));

/* ---------- output folder ---------- */
const OUT = path.join(__dirname, 'generated');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

/* ---------- API ---------- */
app.get('/api/health', async (req, res) => {
  let ok = false;
  try { await getBrowser(); ok = true; } catch (e) { ok = false; }
  res.json({ status: 'ok', puppeteer: ok, uptime: process.uptime() });
});

app.use('/generate', generateRouter);

/* ---------- error handler ---------- */
app.use((err, req, res, next) => {
  console.error('[error]', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

/* ---------- boot ---------- */
const server = app.listen(PORT, () => {
  console.log(`\n  Dynamic PDF Maker running → http://localhost:${PORT}\n`);
  getBrowser()
    .then(() => console.log('  Puppeteer Chromium ready.'))
    .catch(e => console.error('  Puppeteer failed to launch:', e.message));
});

/* ---------- graceful shutdown ---------- */
['SIGINT', 'SIGTERM'].forEach(sig =>
  process.on(sig, async () => {
    console.log('\n  Shutting down…');
    await closeBrowser();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 4000);
  })
);

process.on('unhandledRejection', e => console.error('[unhandledRejection]', e));
