/* ============ editor.js — unlimited rich text editors (classic script) ============ */
(function (global) {
  'use strict';
  const APP = global.APP = global.APP || {};
  const U = APP.utils;

  const EMOJIS = ['😀','😁','😂','🤣','😊','😍','😎','🤩','🥳','🤔','😴','🙌','👍','👎','👏','🙏','💪','🔥','✨','⭐','🎉','🎯','🚀','💡','📌','📎','📁','📄','📊','📈','✅','❌','⚠️','❤️','🧡','💛','💚','💙','💜','🖤','🌍','🌟','☀️','🌈','🍎','☕','🏆','💎','🔔','📞','✉️','🔒','🕒','🇮🇳','🇺🇸','🇯🇵','中','日','अ','ع','é'];
  const FONTS = ['Noto Sans','Inter','Arial','Helvetica','Georgia','Times New Roman','Courier New','Verdana','Tahoma','Trebuchet MS','Roboto','Noto Serif','Noto Sans Devanagari','Noto Sans Arabic','Noto Sans JP','Noto Sans SC'];
  const SIZES = [10,11,12,13,14,16,18,20,24,28,32,40,48];

  function EditorManager(host, onChange) {
    this.host = host;
    this.onChange = onChange || function () {};
    this.items = [];
    this.dragId = null;
  }

  EditorManager.prototype.serialize = function () {
    this.syncFromDom();
    return this.items.map(i => ({ id: i.id, title: i.title, html: i.html, collapsed: !!i.collapsed }));
  };

  EditorManager.prototype.load = function (arr) {
    const src = (arr && arr.length) ? arr : [this.blank(1)];
    this.items = src.map(i => ({
      id: i.id || U.uid(),
      title: i.title || 'Content',
      html: i.html || '',
      collapsed: !!i.collapsed
    }));
    this.render();
  };

  EditorManager.prototype.blank = function (n) {
    return {
      id: U.uid(), title: 'Content ' + n,
      html: '<p>Write your content here. Use the placeholder e.g. {keyword}.</p>',
      collapsed: false
    };
  };

  EditorManager.prototype.syncFromDom = function () {
    const self = this;
    this.items.forEach(it => {
      const card = self.host.querySelector('[data-id="' + it.id + '"]');
      if (!card) return;
      it.html = card.querySelector('.rte').innerHTML;
      it.title = card.querySelector('.ed-title').textContent.trim() || 'Content';
      it.collapsed = card.classList.contains('collapsed');
    });
  };

  EditorManager.prototype.add = function (html, title) {
    this.syncFromDom();
    const it = this.blank(this.items.length + 1);
    if (html != null) it.html = html;
    if (title) it.title = title;
    this.items.push(it);
    this.render();
    const card = this.host.querySelector('[data-id="' + it.id + '"]');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    this.changed();
    return it;
  };

  EditorManager.prototype.remove = function (id) {
    this.syncFromDom();
    if (this.items.length === 1) this.items = [this.blank(1)];
    else this.items = this.items.filter(i => i.id !== id);
    this.render(); this.changed();
  };

  EditorManager.prototype.duplicate = function (id) {
    this.syncFromDom();
    const i = this.items.findIndex(x => x.id === id);
    if (i < 0) return;
    const src = this.items[i];
    const c = { id: U.uid(), title: src.title + ' Copy', html: src.html, collapsed: src.collapsed };
    this.items.splice(i + 1, 0, c);
    this.render(); this.changed();
  };

  EditorManager.prototype.move = function (fromId, toId) {
    if (fromId === toId) return;
    this.syncFromDom();
    const f = this.items.findIndex(i => i.id === fromId);
    const t = this.items.findIndex(i => i.id === toId);
    if (f < 0 || t < 0) return;
    const it = this.items.splice(f, 1)[0];
    this.items.splice(t, 0, it);
    this.render(); this.changed();
  };

  EditorManager.prototype.changed = function () { this.onChange(this.serialize()); };

  EditorManager.prototype.render = function () {
    this.host.innerHTML = '';
    this.items.forEach((it, i) => this.host.appendChild(this.card(it, i)));
  };

  EditorManager.prototype.card = function (it, idx) {
    const el = document.createElement('div');
    el.className = 'editor-card' + (it.collapsed ? ' collapsed' : '');
    el.dataset.id = it.id;
    el.draggable = false;
    el.innerHTML =
      '<div class="ed-head">' +
        '<span class="handle" title="Drag to reorder">⠿</span>' +
        '<span class="badge">#' + (idx + 1) + '</span>' +
        '<div class="ed-title" contenteditable="true" spellcheck="false" title="Click to rename">' + U.escapeHtml(it.title) + '</div>' +
        '<button class="icon-btn act-collapse" title="Collapse / Expand">' + (it.collapsed ? '▸' : '▾') + '</button>' +
        '<button class="icon-btn act-dup" title="Duplicate">⧉</button>' +
        '<button class="icon-btn act-del btn-err" title="Remove">✕</button>' +
      '</div>' +
      '<div class="ed-body">' + this.toolbarHTML() +
        '<div class="rte" contenteditable="true" spellcheck="false"></div>' +
        '<div class="ed-foot"><span class="stat-w">0 words</span><span class="stat-p">0 placeholders</span></div>' +
      '</div>';
    const rte = el.querySelector('.rte');
    rte.innerHTML = U.sanitize(it.html);
    this.wire(el, it, rte);
    return el;
  };

  EditorManager.prototype.toolbarHTML = function () {
    return '<div class="toolbar">' +
      '<select class="t-font" title="Font family">' + FONTS.map(f => '<option value="' + f + '">' + f + '</option>').join('') + '</select>' +
      '<select class="t-size" title="Font size">' + SIZES.map(s => '<option value="' + s + '"' + (s === 14 ? ' selected' : '') + '>' + s + 'px</option>').join('') + '</select>' +
      '<select class="t-block" title="Format">' +
        '<option value="P">Paragraph</option><option value="H1">Heading 1</option><option value="H2">Heading 2</option>' +
        '<option value="H3">Heading 3</option><option value="BLOCKQUOTE">Quote</option><option value="PRE">Code</option></select>' +
      '<span class="sep"></span>' +
      '<button data-cmd="bold" title="Bold (Ctrl+B)"><b>B</b></button>' +
      '<button data-cmd="italic" title="Italic (Ctrl+I)"><i>I</i></button>' +
      '<button data-cmd="underline" title="Underline (Ctrl+U)"><u>U</u></button>' +
      '<button data-cmd="strikeThrough" title="Strike"><s>S</s></button>' +
      '<button data-cmd="superscript" title="Superscript">x²</button>' +
      '<button data-cmd="subscript" title="Subscript">x₂</button>' +
      '<span class="sep"></span>' +
      '<input type="color" class="t-color" value="#111111" title="Text color">' +
      '<input type="color" class="t-bg" value="#ffff00" title="Highlight color">' +
      '<span class="sep"></span>' +
      '<button data-cmd="justifyLeft" title="Align left">⬅</button>' +
      '<button data-cmd="justifyCenter" title="Center">↔</button>' +
      '<button data-cmd="justifyRight" title="Align right">➡</button>' +
      '<button data-cmd="justifyFull" title="Justify">☰</button>' +
      '<span class="sep"></span>' +
      '<button data-cmd="insertUnorderedList" title="Bullet list">• List</button>' +
      '<button data-cmd="insertOrderedList" title="Numbered list">1. List</button>' +
      '<button data-cmd="outdent" title="Outdent">⇤</button>' +
      '<button data-cmd="indent" title="Indent">⇥</button>' +
      '<span class="sep"></span>' +
      '<button class="t-link" title="Insert link">🔗</button>' +
      '<button class="t-img" title="Insert image">🖼</button>' +
      '<button class="t-table" title="Insert table">▦</button>' +
      '<button class="t-hr" title="Horizontal rule">―</button>' +
      '<button class="t-break" title="Page break">⤓ Page</button>' +
      '<button class="t-emoji" title="Emoji / Unicode">😀</button>' +
      '<span class="sep"></span>' +
      '<button data-cmd="removeFormat" title="Clear formatting">⌫</button>' +
      '<button data-cmd="undo" title="Undo (Ctrl+Z)">↶</button>' +
      '<button data-cmd="redo" title="Redo (Ctrl+Y)">↷</button>' +
    '</div>';
  };

  EditorManager.prototype.wire = function (el, it, rte) {
    const self = this;
    const upd = () => { self.stats(el, rte); it.html = rte.innerHTML; self.changed(); };
    const exec = (c, v) => { rte.focus(); document.execCommand(c, false, v == null ? null : v); upd(); };
    try { document.execCommand('styleWithCSS', false, true); } catch (e) {}

    el.querySelectorAll('.toolbar [data-cmd]').forEach(b => {
      b.addEventListener('click', e => { e.preventDefault(); exec(b.dataset.cmd); });
    });

    el.querySelector('.t-font').onchange = e => exec('fontName', e.target.value);
    el.querySelector('.t-size').onchange = e => this.applySize(rte, e.target.value, upd);
    el.querySelector('.t-block').onchange = e => exec('formatBlock', e.target.value);
    el.querySelector('.t-color').oninput = e => exec('foreColor', e.target.value);
    el.querySelector('.t-bg').oninput = e => exec('hiliteColor', e.target.value);

    el.querySelector('.t-link').onclick = () => {
      const u = prompt('Link URL (https://…)'); if (u) exec('createLink', u);
    };
    el.querySelector('.t-hr').onclick = () => exec('insertHorizontalRule');
    el.querySelector('.t-break').onclick = () =>
      exec('insertHTML', '<div class="page-break" style="page-break-after:always;break-after:page;height:0"></div><p><br></p>');

    el.querySelector('.t-img').onclick = () => {
      const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true });
      inp.onchange = () => [...inp.files].forEach(f => self.insertImageFile(f, rte, upd));
      inp.click();
    };

    el.querySelector('.t-table').onclick = () => {
      const r = parseInt(prompt('Rows', '3'), 10);
      const c = parseInt(prompt('Columns', '3'), 10);
      if (!r || !c) return;
      let h = '<table style="border-collapse:collapse;width:100%"><tbody>';
      for (let i = 0; i < r; i++) {
        h += '<tr>';
        for (let j = 0; j < c; j++)
          h += '<td style="border:1px solid #999;padding:6px 9px">' + (i === 0 ? '<b>Header</b>' : '&nbsp;') + '</td>';
        h += '</tr>';
      }
      exec('insertHTML', h + '</tbody></table><p><br></p>');
    };

    el.querySelector('.t-emoji').onclick = e => self.emojiPicker(e.currentTarget, exec);

    el.querySelector('.act-collapse').onclick = () => {
      el.classList.toggle('collapsed');
      el.querySelector('.act-collapse').textContent = el.classList.contains('collapsed') ? '▸' : '▾';
      self.changed();
    };
    el.querySelector('.act-dup').onclick = () => self.duplicate(it.id);
    el.querySelector('.act-del').onclick = () => {
      if (confirm('Remove "' + it.title + '"?')) self.remove(it.id);
    };
    el.querySelector('.ed-title').addEventListener('input', () => {
      it.title = el.querySelector('.ed-title').textContent.trim();
      self.changed();
    });

    rte.addEventListener('input', upd);
    rte.addEventListener('blur', upd);
    rte.addEventListener('keydown', ev => {
      if (ev.key === 'Tab') { ev.preventDefault(); exec('insertHTML', '&emsp;'); }
    });

    rte.addEventListener('paste', ev => {
      const dt = ev.clipboardData; if (!dt) return;
      const file = [...(dt.files || [])].find(f => f.type.indexOf('image/') === 0);
      if (file) { ev.preventDefault(); self.insertImageFile(file, rte, upd); return; }
      const html = dt.getData('text/html');
      if (html) {
        ev.preventDefault();
        document.execCommand('insertHTML', false, self.cleanPastedHtml(html));
        upd();
      }
    });

    rte.addEventListener('dragover', ev => { ev.preventDefault(); rte.classList.add('drag-over'); });
    rte.addEventListener('dragleave', () => rte.classList.remove('drag-over'));
    rte.addEventListener('drop', ev => {
      const files = [...(ev.dataTransfer.files || [])].filter(f => f.type.indexOf('image/') === 0);
      rte.classList.remove('drag-over');
      if (!files.length) return;
      ev.preventDefault();
      files.forEach(f => self.insertImageFile(f, rte, upd));
    });

    rte.addEventListener('dblclick', ev => {
      if (ev.target.tagName !== 'IMG') return;
      const w = prompt('Image width (px or %, e.g. 320 or 60%)', ev.target.style.width || ev.target.width + 'px');
      if (w) ev.target.style.width = /%|px/.test(w) ? w : w + 'px';
      const a = prompt('Alignment: left | center | right', 'center');
      if (a) {
        ev.target.style.display = 'block';
        ev.target.style.margin = a === 'center' ? '8px auto' : (a === 'right' ? '8px 0 8px auto' : '8px auto 8px 0');
      }
      upd();
    });

    const handle = el.querySelector('.handle');
    handle.addEventListener('mousedown', () => { el.draggable = true; });
    el.addEventListener('dragstart', () => { self.dragId = it.id; el.classList.add('dragging'); });
    el.addEventListener('dragend', () => { el.draggable = false; el.classList.remove('dragging'); });
    el.addEventListener('dragover', ev => { ev.preventDefault(); el.classList.add('drop-target'); });
    el.addEventListener('dragleave', () => el.classList.remove('drop-target'));
    el.addEventListener('drop', ev => {
      el.classList.remove('drop-target');
      if (self.dragId && self.dragId !== it.id && !(ev.dataTransfer.files || []).length) {
        ev.preventDefault(); self.move(self.dragId, it.id); self.dragId = null;
      }
    });

    this.stats(el, rte);
  };

  EditorManager.prototype.applySize = function (rte, px, upd) {
    rte.focus();
    document.execCommand('fontSize', false, '7');
    rte.querySelectorAll('font[size="7"]').forEach(f => {
      const s = document.createElement('span');
      s.style.fontSize = px + 'px';
      s.innerHTML = f.innerHTML;
      f.replaceWith(s);
    });
    upd();
  };

  EditorManager.prototype.insertImageFile = function (file, rte, upd) {
    if (!/^image\/(png|jpe?g|webp|gif|svg\+xml|bmp)$/.test(file.type)) {
      global.__toast && global.__toast('Unsupported image type: ' + (file.type || 'unknown'), 'err'); return;
    }
    if (file.size > 8 * 1024 * 1024) {
      global.__toast && global.__toast('Image too large (max 8 MB)', 'warn'); return;
    }
    const fr = new FileReader();
    fr.onload = () => {
      rte.focus();
      document.execCommand('insertHTML', false,
        '<img src="' + fr.result + '" style="max-width:100%;display:block;margin:8px auto" alt="">');
      upd();
    };
    fr.onerror = () => global.__toast && global.__toast('Failed to read image', 'err');
    fr.readAsDataURL(file);
  };

  EditorManager.prototype.cleanPastedHtml = function (html) {
    html = html.replace(/<!--[\s\S]*?-->/g, '')
               .replace(/<\/?(o:p|w:[^>]+|meta|link|style|script)[^>]*>/gi, '');
    const d = document.createElement('div');
    d.innerHTML = U.sanitize(html);
    d.querySelectorAll('*').forEach(n => {
      [...n.attributes].forEach(a => {
        if (['style','src','href','colspan','rowspan','align','width','height','dir','alt','target'].indexOf(a.name) === -1)
          n.removeAttribute(a.name);
      });
      if (n.style) {
        ['position','left','top','z-index'].forEach(p => {
          [...n.style].forEach(k => { if (k.indexOf(p) === 0 || k.indexOf('mso-') === 0) n.style.removeProperty(k); });
        });
      }
    });
    return d.innerHTML;
  };

  EditorManager.prototype.emojiPicker = function (anchor, exec) {
    document.querySelector('.emoji-pop') && document.querySelector('.emoji-pop').remove();
    const p = document.createElement('div');
    p.className = 'emoji-pop';
    p.innerHTML = EMOJIS.map(e => '<button type="button">' + e + '</button>').join('');
    document.body.appendChild(p);
    const r = anchor.getBoundingClientRect();
    p.style.left = Math.min(r.left, innerWidth - 300) + 'px';
    p.style.top  = (r.bottom + scrollY + 6) + 'px';
    p.addEventListener('click', e => {
      if (e.target.tagName === 'BUTTON') { exec('insertText', e.target.textContent); p.remove(); }
    });
    setTimeout(() => document.addEventListener('mousedown', function h(ev) {
      if (!p.contains(ev.target)) { p.remove(); document.removeEventListener('mousedown', h); }
    }), 0);
  };

  EditorManager.prototype.stats = function (el, rte) {
    const txt = rte.innerText || '';
    el.querySelector('.stat-w').textContent = (txt.trim() ? txt.trim().split(/\s+/).length : 0) + ' words';
    const ph = global.__placeholder || '{keyword}';
    const n = (rte.innerHTML.match(new RegExp(ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
    el.querySelector('.stat-p').textContent = n + ' placeholders';
  };

  APP.EditorManager = EditorManager;
})(window);
