# Dynamic PDF Maker — Bulk Dynamic PDF Generator

Frontend: HTML5 + CSS3 + Vanilla ES6 modules (no frameworks, no build tools).
Backend: Node.js + Express + Puppeteer + Archiver (true Chrome PDFs, selectable text).

## Run

```bash
npm install
npm start
# open http://localhost:3000
```

`npm install` downloads Chromium for Puppeteer automatically.

## How it works

1. Add unlimited **Content editors** (rich text: bold/italic/colors/fonts/tables/images/links/emoji, Word & Google Docs paste, drag-drop images, undo/redo, drag reorder, rename, collapse, duplicate).
2. Paste **keywords**, one per line (trimmed, deduped, empties ignored).
3. Set the **placeholder** (default `{keyword}`) — every occurrence is replaced.
4. Click **Generate PDFs** (Ctrl+Enter). The frontend sends batches to `POST /generate`;
   Puppeteer renders each HTML page exactly like Chrome Print-to-PDF
   (`printBackground: true`, `preferCSSPageSize`, waits for fonts + images).
5. All PDFs are merged into **one flat ZIP** (`Output.zip`) and downloaded automatically.

## File naming

Content 1 → `pdf1.pdf`, Content 2 → `pdf01.pdf`, Content 3 → `pdf001.pdf`, Content 4 → `pdf0001.pdf` … (unlimited).

## API

`POST /generate`

```json
{ "settings": { "pageSize":"A4","orientation":"portrait","margins":{"top":18,"right":16,"bottom":18,"left":16},
                "prefix":"pdf","placeholder":"{keyword}","zipName":"Output.zip","compression":"DEFLATE" },
  "contents": [{ "title":"Content 1", "html":"<p>Hello {keyword}</p>" }],
  "keywords": ["Apple","Samsung"] }
```

Batch form used by the UI: `{ settings, jobs:[{name, html}] }` → returns `application/zip`.

`GET /api/health` → `{ status:"ok", puppeteer:true }`

## Offline / static hosting

Opening `index.html` directly (or hosting on GitHub Pages / Netlify without Node) still works —
the app detects no backend and falls back to an in-browser jsPDF engine.
For Chrome-perfect PDFs run the Node server.

## Structure

```
index.html  style.css  script.js  editor.js  pdf-generator.js  zip.js  utils.js
server.js   package.json
routes/generate.js
utils/browser.js  utils/pdf.js  utils/template.js
generated/  fonts/  libs/  assets/  public/
```
