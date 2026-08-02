/* ============ script.js — application controller (classic script) ============ */
(function (global) {
  'use strict';
  const APP = global.APP = global.APP || {};
  const U = APP.utils;
  const $  = U.$;
  const $$ = U.$$;
  const PDF = APP.PDF;

  const LS_KEY = 'dynamic-pdf-maker.v1';

  const state = {
    running: false, paused: false, cancelled: false,
    done: 0, total: 0, started: 0, lastZip: null,
    history: [], abort: null, serverMode: false
  };

  /* ---------- toasts & logs ---------- */
  function toast(msg, type, ms) {
    type = type || 'info';
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      t.style.transform = 'translateY(10px)';
      setTimeout(() => t.remove(), 300);
    }, ms || 3800);
  }
  global.__toast = toast;

  function log(msg, kind) {
    kind = kind || 'info';
    const box = $('#logs'); if (!box) return;
    const d = document.createElement('div');
    d.className = 'log-line l-' + kind;
    d.innerHTML = '<span class="log-time">' + new Date().toLocaleTimeString() + '</span>' + U.escapeHtml(msg);
    box.appendChild(d);
    while (box.children.length > 600) box.firstChild.remove();
    if ($('#autoscroll').checked) box.scrollTop = box.scrollHeight;
  }

  /* ---------- settings ---------- */
  function getSettings() {
    return {
      prefix: ($('#s-prefix').value || '').trim() || 'pdf',
      placeholder: ($('#s-placeholder').value || '').trim() || '{keyword}',
      pageSize: $('#s-size').value,
      orientation: $('#s-orient').value,
      margins: {
        top: +$('#s-mt').value || 0, right: +$('#s-mr').value || 0,
        bottom: +$('#s-mb').value || 0, left: +$('#s-ml').value || 0
      },
      compression: $('#s-compress').value,
      zipName: (($('#s-zip').value || '').trim() || 'Output').replace(/\.zip$/i, '') + '.zip',
      header: ($('#s-header').value || '').trim(),
      footer: ($('#s-footer').value || '').trim(),
      baseFontSize: +$('#s-fs').value || 14,
      lineHeight: +$('#s-lh').value || 1.6,
      batchSize: Math.max(1, +$('#s-batch').value || 20),
      theme: document.documentElement.dataset.theme || 'dark'
    };
  }

  function applySettings(s) {
    if (!s) return;
    const set = (id, v) => { if (v !== undefined && v !== null && $(id)) $(id).value = v; };
    set('#s-prefix', s.prefix); set('#s-placeholder', s.placeholder);
    set('#s-size', s.pageSize); set('#s-orient', s.orientation);
    set('#s-mt', s.margins && s.margins.top);
    set('#s-mr', s.margins && s.margins.right);
    set('#s-mb', s.margins && s.margins.bottom);
    set('#s-ml', s.margins && s.margins.left);
    set('#s-compress', s.compression);
    set('#s-zip', (s.zipName || 'Output.zip').replace(/\.zip$/i, ''));
    set('#s-header', s.header); set('#s-footer', s.footer);
    set('#s-fs', s.baseFontSize); set('#s-lh', s.lineHeight); set('#s-batch', s.batchSize);
    if (s.theme) document.documentElement.dataset.theme = s.theme;
  }

  /* ---------- editors ---------- */
  const editors = new APP.EditorManager(
    $('#editors'),
    U.debounce(() => { save(); refreshStats(); preview(); }, 350)
  );

  /* ---------- persistence ---------- */
  const save = U.debounce(function () {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        contents: editors.serialize(),
        keywords: $('#keywords').value,
        settings: getSettings(),
        history: state.history.slice(0, 12)
      }));
      $('#save-state').textContent = 'Saved ' + new Date().toLocaleTimeString();
    } catch (e) {
      $('#save-state').textContent = 'Autosave failed (storage full)';
    }
  }, 600);

  function restore() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) {}
    applySettings(d && d.settings);
    global.__placeholder = getSettings().placeholder;
    editors.load(d && d.contents);
    if (d && d.keywords) $('#keywords').value = d.keywords;
    state.history = (d && d.history) || [];
    renderHistory();
    log('Workspace restored from local storage.', 'ok');
  }

  /* ---------- stats & preview ---------- */
  function refreshStats() {
    const c = editors.items.length;
    const k = U.parseKeywords($('#keywords').value).length;
    const total = c * k;
    $('#st-content').textContent = c;
    $('#st-keywords').textContent = k;
    $('#st-total').textContent = total.toLocaleString();
    $('#st-eta').textContent = total ? U.fmtTime(total * (state.serverMode ? 420 : 900)) : '—';
    $('#st-mem').textContent = U.memoryUsage();
  }

  function preview() {
    const s = getSettings();
    global.__placeholder = s.placeholder;
    const idx = +$('#pv-content').value || 0;
    const c = editors.items[idx] || editors.items[0];
    const kws = U.parseKeywords($('#keywords').value);
    const k = kws[0] || 'Sample Keyword';
    $('#pv-keyword').textContent = k;
    const html = U.sanitize(c ? c.html : '').split(s.placeholder).join(k);
    $('#preview').innerHTML = html;

    const sel = $('#pv-content');
    if (sel.options.length !== editors.items.length) {
      const cur = sel.value;
      sel.innerHTML = editors.items.map((it, i) =>
        '<option value="' + i + '">' + U.escapeHtml(it.title) + '</option>').join('');
      sel.value = String(Math.min(+cur || 0, editors.items.length - 1));
    }
  }

  /* ---------- progress ---------- */
  function setProgress(info) {
    info = info || {};
    const pct = state.total ? (state.done / state.total) * 100 : 0;
    $('#bar > i').style.width = pct.toFixed(2) + '%';
    $('#p-pct').textContent = pct.toFixed(1) + '%';
    $('#p-done').textContent = state.done.toLocaleString();
    $('#p-left').textContent = Math.max(0, state.total - state.done).toLocaleString();
    const el = performance.now() - state.started;
    const speed = state.done ? state.done / (el / 1000) : 0;
    $('#p-speed').textContent = speed ? speed.toFixed(2) + ' pdf/s' : '—';
    $('#p-eta').textContent = speed ? U.fmtTime(((state.total - state.done) / speed) * 1000) : '—';
    if (info.name) $('#p-current').textContent = info.name;
    if (info.content) $('#p-content').textContent = info.content;
    if (info.keyword) $('#p-keyword').textContent = info.keyword;
    $('#st-generated').textContent = state.done.toLocaleString();
    $('#st-mem').textContent = U.memoryUsage();
  }

  /* ---------- generation ---------- */
  async function generate() {
    if (state.running) return;
    const s = getSettings();
    const contents = editors.serialize().filter(c => {
      const text = (c.html || '').replace(/<[^>]*>/g, '').trim();
      return text.length || /<img/i.test(c.html);
    });
    const keywords = U.parseKeywords($('#keywords').value);

    if (!contents.length) return toast('Add at least one content editor with text.', 'err');
    if (!keywords.length) return toast('Keyword list is empty. Add one keyword per line.', 'err');

    const hasPh = contents.some(c => c.html.indexOf(s.placeholder) !== -1);
    if (!hasPh)
      toast('No "' + s.placeholder + '" placeholder found — every PDF will be identical.', 'warn', 5000);

    const jobs = PDF.buildJobs(contents, keywords, s);
    state.running = true; state.paused = false; state.cancelled = false;
    state.done = 0; state.total = jobs.length; state.started = performance.now();
    state.abort = new AbortController();
    toggleControls(true);
    $('#skeleton').classList.remove('hidden');
    log('Generation started — ' + contents.length + ' contents × ' + keywords.length +
        ' keywords = ' + jobs.length + ' PDFs.', 'info');
    setProgress();

    const zip = new APP.ZipBuilder();
    let failures = 0;

    try {
      state.serverMode = await PDF.detectServer();
      log(state.serverMode
        ? 'Engine: Node.js + Puppeteer (true Chrome PDF).'
        : 'Engine: offline browser fallback (jsPDF). Start the Node server for Chrome-perfect PDFs.',
        state.serverMode ? 'ok' : 'warn');

      let i = 0;
      while (i < jobs.length) {
        await waitIfPaused();
        if (state.cancelled) break;

        if (state.serverMode) {
          const batch = jobs.slice(i, i + s.batchSize);
          setProgress({ name: batch[0].name, content: batch[0].contentTitle, keyword: batch[0].keyword });
          try {
            const blob = await PDF.generateBatchOnServer(batch, s, state.abort.signal);
            const bz = await global.JSZip.loadAsync(blob);
            const names = Object.keys(bz.files).filter(n => !bz.files[n].dir);
            for (const n of names) zip.add(n, await bz.files[n].async('uint8array'));
            state.done += names.length;
            failures += batch.length - names.length;
            log('Batch ' + (Math.floor(i / s.batchSize) + 1) + ': ' +
                names.length + '/' + batch.length + ' PDFs rendered.', 'ok');
          } catch (err) {
            if (err.name === 'AbortError') break;
            failures += batch.length;
            log('Batch failed: ' + err.message, 'err');
          }
          i += batch.length;
        } else {
          const j = jobs[i];
          setProgress({ name: j.name, content: j.contentTitle, keyword: j.keyword });
          try {
            zip.add(j.name, await PDF.generateLocalPdf(j, s));
            state.done++;
          } catch (err) {
            failures++;
            log('Failed ' + j.name + ': ' + err.message, 'err');
          }
          i++;
        }
        setProgress();
        if (i % 5 === 0 || !state.serverMode) await U.yieldToUI();
      }

      if (state.cancelled) {
        log('Generation cancelled by user.', 'warn');
        toast('Generation cancelled.', 'warn');
        return;
      }

      log('Compressing archive…', 'info');
      const blob = await zip.build(s.compression, s.compression === 'STORE' ? 0 : 6,
        p => { $('#p-current').textContent = 'Zipping ' + p.toFixed(0) + '%'; });

      state.lastZip = { blob: blob, name: s.zipName };
      $('#st-zip').textContent = U.fmtBytes(blob.size);
      $('#btn-download').disabled = false;
      U.download(blob, s.zipName);
      addHistory({ name: s.zipName, size: blob.size, files: zip.count, at: Date.now() });
      log('Done: ' + zip.count + ' PDFs in ' + s.zipName + ' (' + U.fmtBytes(blob.size) + ')' +
          (failures ? ', ' + failures + ' failed' : '') + '.', 'ok');
      toast('✅ ' + zip.count + ' PDFs generated & downloaded.', 'ok', 5200);
    } catch (err) {
      log('Fatal error: ' + err.message, 'err');
      toast('Generation failed: ' + err.message, 'err', 6000);
    } finally {
      state.running = false;
      toggleControls(false);
      $('#skeleton').classList.add('hidden');
      $('#p-current').textContent = 'Idle';
      setProgress();
    }
  }

  function waitIfPaused() {
    if (!state.paused) return Promise.resolve();
    return new Promise(res => {
      const t = setInterval(() => {
        if (!state.paused || state.cancelled) { clearInterval(t); res(); }
      }, 200);
    });
  }

  function toggleControls(run) {
    $('#btn-generate').disabled = run;
    $('#btn-pause').disabled = !run;
    $('#btn-resume').disabled = true;
    $('#btn-cancel').disabled = !run;
    $('#gen-status').textContent = run ? 'Running' : 'Idle';
    $('#gen-status').className = 'badge ' + (run ? 'on' : 'off');
  }

  /* ---------- history ---------- */
  function addHistory(h) {
    state.history.unshift(h);
    state.history = state.history.slice(0, 12);
    renderHistory(); save();
  }
  function renderHistory() {
    const box = $('#history');
    if (!state.history.length) {
      box.innerHTML = '<div style="color:var(--muted);font-size:12.5px">No downloads yet.</div>';
      return;
    }
    box.innerHTML = state.history.map(h =>
      '<div class="hist-item"><div><b>' + U.escapeHtml(h.name) + '</b>' +
      '<small>' + h.files + ' PDFs • ' + U.fmtBytes(h.size) + ' • ' +
      new Date(h.at).toLocaleString() + '</small></div></div>').join('');
  }

  /* ---------- import / export ---------- */
  function exportProject() {
    const data = {
      contents: editors.serialize(),
      keywords: $('#keywords').value,
      settings: getSettings(), v: 1
    };
    U.download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
               'dynamic-pdf-project.json');
    toast('Project exported.', 'ok');
  }
  function importProject(file) {
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const d = JSON.parse(fr.result);
        applySettings(d.settings);
        editors.load(d.contents);
        $('#keywords').value = d.keywords || '';
        refreshStats(); preview(); save();
        toast('Project imported.', 'ok');
        log('Project imported from file.', 'ok');
      } catch (e) { toast('Invalid project file.', 'err'); }
    };
    fr.readAsText(file);
  }

  /* ---------- wiring ---------- */
  function init() {
    restore();

    $('#btn-add').onclick = () => {
      editors.add(); refreshStats(); preview();
      toast('Content editor added.', 'info', 1800);
    };
    $('#btn-add-5').onclick = () => {
      for (let i = 0; i < 5; i++) editors.add();
      refreshStats(); preview();
    };
    $('#btn-generate').onclick = generate;
    $('#btn-pause').onclick = () => {
      state.paused = true;
      $('#btn-pause').disabled = true;
      $('#btn-resume').disabled = false;
      log('Paused.', 'warn'); $('#gen-status').textContent = 'Paused';
    };
    $('#btn-resume').onclick = () => {
      state.paused = false;
      $('#btn-pause').disabled = false;
      $('#btn-resume').disabled = true;
      log('Resumed.', 'ok'); $('#gen-status').textContent = 'Running';
    };
    $('#btn-cancel').onclick = () => {
      state.cancelled = true; state.paused = false;
      state.abort && state.abort.abort();
    };
    $('#btn-download').onclick = () => state.lastZip
      ? U.download(state.lastZip.blob, state.lastZip.name)
      : toast('Nothing generated yet.', 'warn');
    $('#btn-reset').onclick = () => {
      if (!confirm('Reset editors, keywords and settings?')) return;
      localStorage.removeItem(LS_KEY); location.reload();
    };
    $('#btn-clear-logs').onclick = () => { $('#logs').innerHTML = ''; };
    $('#btn-clear-all').onclick = () => {
      if (!confirm('Clear all content and keywords?')) return;
      editors.load([]); $('#keywords').value = '';
      refreshStats(); preview(); save();
      toast('Workspace cleared.', 'info');
    };
    $('#btn-export').onclick = exportProject;
    $('#btn-import').onclick = () => $('#file-import').click();
    $('#file-import').onchange = e => e.target.files[0] && importProject(e.target.files[0]);
    $('#btn-theme').onclick = () => {
      const d = document.documentElement;
      d.dataset.theme = d.dataset.theme === 'light' ? 'dark' : 'light';
      save();
    };

    $('#keywords').addEventListener('input',
      U.debounce(() => { refreshStats(); preview(); save(); }, 250));

    $$('#settings input, #settings select, #settings textarea').forEach(el =>
      el.addEventListener('input', U.debounce(() => {
        global.__placeholder = getSettings().placeholder;
        refreshStats(); preview(); save();
      }, 250)));

    $('#pv-content').addEventListener('change', preview);
    $('#btn-pv-refresh').onclick = preview;

    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === 'Enter') { e.preventDefault(); generate(); }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); editors.add(); }
      if (mod && e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); save(); toast('Saved.', 'ok', 1400); }
      if (e.key === 'Escape' && state.running) {
        state.cancelled = true;
        state.abort && state.abort.abort();
      }
    });

    global.addEventListener('beforeunload', e => {
      if (state.running) { e.preventDefault(); e.returnValue = ''; }
    });

    PDF.detectServer().then(ok => {
      state.serverMode = ok;
      const b = $('#engine');
      b.textContent = ok ? 'Engine: Puppeteer (Chrome)' : 'Engine: Offline fallback';
      b.className = 'badge ' + (ok ? 'on' : 'off');
      log(ok ? 'Backend detected at /generate.' : 'No backend detected — using browser fallback.',
          ok ? 'ok' : 'warn');
    });

    setInterval(() => { $('#st-mem').textContent = U.memoryUsage(); }, 4000);
    refreshStats(); preview(); toggleControls(false);
    log('Dynamic PDF Maker ready.', 'ok');
  }

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init);
  else
    init();

})(window);
