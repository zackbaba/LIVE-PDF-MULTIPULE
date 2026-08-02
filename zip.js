/* ============ zip.js — ZIP builder (flat, single archive) ============ */
(function (global) {
  'use strict';
  const APP = global.APP = global.APP || {};

  function ZipBuilder() { this.reset(); }
  ZipBuilder.prototype.reset = function () {
    if (!global.JSZip) throw new Error('JSZip library not loaded.');
    this.zip = new global.JSZip();
    this.count = 0;
  };
  ZipBuilder.prototype.add = function (name, data) {
    if (!name) throw new Error('ZIP entry requires a name.');
    this.zip.file(name, data, { binary: true });
    this.count++;
  };
  ZipBuilder.prototype.build = function (compression, level, onProgress) {
    if (!this.count) throw new Error('No PDF files were produced — nothing to archive.');
    return this.zip.generateAsync({
      type: 'blob',
      compression: compression === 'STORE' ? 'STORE' : 'DEFLATE',
      compressionOptions: { level: level == null ? 6 : level },
      streamFiles: true
    }, m => onProgress && onProgress(m.percent));
  };

  APP.ZipBuilder = ZipBuilder;
})(window);
