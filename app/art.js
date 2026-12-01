/* Artwork at the size it is shown. The server sends full-size pictures whatever width is asked for (a poster can need 24 MB of the TV's
   picture memory, and a screen of them leaves cases blank), so this loads them a few at a time, keeps a small copy and lets the big one go.
   Put data-art="url" and data-w="width" on an <img>, then call fill(element). Written for Chromium 47. */
window.StarryArt = function () {
  'use strict';
  var small = {}, waiting = [], busy = 0, order = [], AT_ONCE = 3, KEEP = 500, peak = 0;
  function near(img) { var r = img.getBoundingClientRect(); return r.right > -100 && r.left < 2100 && r.bottom > -100 && r.top < 1300; }
  function plain(img, src, url) {
    if (src !== url && !img._artGuard) { img._artGuard = true; img.addEventListener('error', function () { var from = img.getAttribute('data-art'); if (/^(blob|data):/.test(img.src) && from) { for (var k in small) if (small[k] === img.src) delete small[k]; img.style.visibility = ''; img.src = from; } }, false); }
    img.src = src;
  }
  function keep(key, src) { small[key] = src; order.push(key); if (order.length > KEEP) { var old = order.shift(); if (/^blob:/.test(small[old])) URL.revokeObjectURL(small[old]); delete small[old]; } }
  function next() {
    while (busy < AT_ONCE && waiting.length) {
      var at = -1, i; for (i = waiting.length - 1; i >= 0; i--) if (!document.body.contains(waiting[i].img)) waiting.splice(i, 1);
      if (!waiting.length) return; for (i = 0; i < waiting.length; i++) if (near(waiting[i].img)) { at = i; break; } if (at < 0) at = 0;
      load(waiting.splice(at, 1)[0]);
    }
  }
  function load(job) {
    if (small[job.key]) { plain(job.img, small[job.key], job.url); return; }
    busy++; peak = Math.max(peak, busy); var big = new Image(), over = false, timer = setTimeout(function () { finish(false); }, 25000);
    // everyone waiting for this same picture gets it together
    function finish(src) {
      if (over) return; over = true; clearTimeout(timer); big.onload = big.onerror = null; big.src = 'data:,'; busy--;
      if (src) keep(job.key, src); var mine = [job]; waiting = waiting.filter(function (w) { if (w.key !== job.key) return true; mine.push(w); return false; });
      mine.forEach(function (w) { if (w.img.getAttribute('data-art') === w.url) plain(w.img, src || w.url, w.url); }); next();
    }
    big.crossOrigin = 'anonymous'; big.onerror = function () { finish(false); };
    big.onload = function () {
      try {
        var w = big.naturalWidth, hh = big.naturalHeight, to = Math.min(w, job.w), pad = document.createElement('canvas'), pen;
        if (!w || !hh || w <= job.w * 1.25) { finish(job.url); return; }
        pad.width = to; pad.height = Math.max(1, Math.round(hh * to / w)); pen = pad.getContext('2d'); if ('imageSmoothingQuality' in pen) pen.imageSmoothingQuality = 'medium'; pen.drawImage(big, 0, 0, pad.width, pad.height);
        if (pad.toBlob) pad.toBlob(function (b) { pad.width = pad.height = 1; finish(b ? URL.createObjectURL(b) : false); }, 'image/jpeg', 0.84); else { var text = pad.toDataURL('image/jpeg', 0.84); pad.width = pad.height = 1; finish(text); }
      } catch (e) { finish(false); }
    };
    big.src = job.url;
  }
  function set(img, url, w) {
    var key = w + ' ' + url; img.setAttribute('data-art', url); img.setAttribute('data-w', w);
    if (small[key]) { plain(img, small[key], url); return; } waiting.push({ img: img, url: url, w: w, key: key }); setTimeout(next, 0);
  }
  function fill(el) { [].forEach.call(el.querySelectorAll('img[data-art]'), function (img) { if (!img.getAttribute('src')) set(img, img.getAttribute('data-art'), Number(img.getAttribute('data-w')) || 300); }); return el; }
  return { set: set, fill: fill, state: function () { return { waiting: waiting.length, busy: busy, kept: order.length, peak: peak }; } };
};
