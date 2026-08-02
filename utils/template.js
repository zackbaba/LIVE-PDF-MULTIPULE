/* ============ utils/template.js — HTML document wrapper (mirrors frontend) ============ */
'use strict';

const FONT_LINK =
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;700&family=Noto+Serif&family=Noto+Sans+Devanagari&family=Noto+Sans+Arabic&family=Noto+Sans+JP&family=Noto+Sans+SC&family=Noto+Color+Emoji&display=swap">';

/**
 * Wrap the editor body HTML into a complete, print-ready document.
 * If the payload is already a full document it is returned untouched.
 */
function buildDocument(bodyHtml, s = {}) {
  if (/^\s*<!DOCTYPE/i.test(bodyHtml || '')) return bodyHtml;

  const m = Object.assign({ top: 18, right: 16, bottom: 18, left: 16 }, s.margins || {});
  const header = s.header ? `<div class="doc-header">${s.header}</div>` : '';
  const footer = s.footer ? `<div class="doc-footer">${s.footer}</div>` : '';

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
${FONT_LINK}
<style>
  @page { size:${s.pageSize || 'A4'} ${s.orientation || 'portrait'};
          margin:${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm; }
  html,body{margin:0;padding:0}
  body{font-family:"Noto Sans","Noto Sans Devanagari","Noto Sans Arabic","Noto Sans JP","Noto Sans SC","Noto Color Emoji",Arial,sans-serif;
       font-size:${s.baseFontSize || 14}px;line-height:${s.lineHeight || 1.6};color:#111;
       -webkit-print-color-adjust:exact;print-color-adjust:exact;word-wrap:break-word}
  img{max-width:100%;height:auto;page-break-inside:avoid}
  table{border-collapse:collapse;max-width:100%}
  td,th{border:1px solid #999;padding:6px 9px;vertical-align:top}
  tr,td,th{page-break-inside:avoid}
  h1,h2,h3,h4{page-break-after:avoid;margin:.7em 0 .4em}
  p{margin:.45em 0}
  a{color:#1a56db;text-decoration:underline}
  blockquote{border-left:4px solid #ccc;margin:.6em 0;padding:.2em .9em;color:#444}
  pre{background:#f4f4f5;padding:10px;border-radius:6px;white-space:pre-wrap}
  .page-break{page-break-after:always;break-after:page;height:0}
  .doc-header{border-bottom:1px solid #ddd;padding-bottom:6px;margin-bottom:12px;font-size:11px;color:#555}
  .doc-footer{border-top:1px solid #ddd;padding-top:6px;margin-top:14px;font-size:11px;color:#555}
</style></head><body>${header}<main>${bodyHtml || ''}</main>${footer}</body></html>`;
}

/** Safe, collision-free archive entry name. */
function safeName(name, fallback) {
  let n = String(name || fallback || 'document.pdf').replace(/[\\/:*?"<>|\r\n]+/g, '_').trim();
  if (!/\.pdf$/i.test(n)) n += '.pdf';
  return n;
}

module.exports = { buildDocument, safeName };
