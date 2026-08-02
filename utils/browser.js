/* ============ utils/browser.js — shared Chromium instance ============ */
'use strict';
const puppeteer = require('puppeteer');

let browser = null;
let launching = null;

const LAUNCH_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--font-render-hinting=none',
  '--disable-gpu',
  '--hide-scrollbars'
];

/** Launch (once) and return a shared browser; auto-relaunch after a crash. */
async function getBrowser() {
  if (browser && browser.isConnected()) return browser;
  if (launching) return launching;

  launching = puppeteer
    .launch({ headless: 'new', args: LAUNCH_ARGS })
    .then(b => {
      browser = b;
      launching = null;
      b.on('disconnected', () => { browser = null; });
      return b;
    })
    .catch(e => { launching = null; throw new Error('Chromium launch failed: ' + e.message); });

  return launching;
}

async function closeBrowser() {
  try { if (browser) await browser.close(); } catch (_) {}
  browser = null;
}

module.exports = { getBrowser, closeBrowser };
