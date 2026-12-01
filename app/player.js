/* Starry TV player: Samsung AVPlay when it exists, an HTML video otherwise. Subtitles are drawn by the app (see tv.js), so they look the same either way. */
(function (root) {
  'use strict';
  function Player(api, callbacks) {
    this.api = api; this.events = callbacks; this.native = root.webapis && root.webapis.avplay;
    this.video = document.getElementById('browser-player'); this.object = document.getElementById('av-player');
    this.generation = 0; this.item = null; this.source = null; this.seconds = 0; this.duration = 0; this.offset = 0; this.paused = false; this.ready = false; this.started = false;
    this.waiting = false; this.rate = 1; this.tickAt = 0; this.audioIndex = null; this.plan = null; this.compatibility = false;
    this.reportQueue = Promise.resolve();
  }
  Player.prototype.screensaver = function (on) { try { if (root.webapis && root.webapis.appcommon) root.webapis.appcommon.setScreenSaver(on ? 'SCREEN_SAVER_ON' : 'SCREEN_SAVER_OFF'); } catch (_) {} };
  Player.prototype.report = function (kind) {
    if (!this.item || !this.started) return;
    var self = this, item = self.item, seconds = self.seconds, paused = self.paused, duration = self.duration;
    // the profile's own place: progress every few seconds, and the title joins its Continue Watching when it starts
    var mine = self.api && self.api.keyOf ? self.api.keyOf(item) : null;
    if (mine) {
      var finished = duration > 0 && seconds / duration >= 0.95;
      if (self.api.saveProgress) self.api.saveProgress(mine.show, mine.key, finished ? 0 : seconds, duration, finished).catch(function () {});
      if (kind === '' && self.api.remember) self.api.remember(item).catch(function () {});
    }
    if (self.api && self.api.report) self.reportQueue = self.reportQueue.then(function () { return self.api.report(kind, item, seconds, paused, duration); }).catch(function () {});
  };
  /* Where playback is right now, smoothed between the TV's own once-a-second updates (subtitles need that). */
  Player.prototype.now = function () {
    if (!this.ready || this.paused || this.waiting) return this.seconds;
    return this.seconds + Math.min(1.5, (Date.now() - this.tickAt) / 1000) * this.rate;
  };
  Player.prototype.open = function (item, seconds, forceCompatibility, options) {
    var self = this; options = options || {};
    var keepAudio = options.audioIndex !== undefined ? options.audioIndex : null;
    self.stop(); var generation = ++self.generation;
    self.item = item; self.seconds = seconds || 0; self.duration = (item.RunTimeTicks || 0) / 10000000; self.audioIndex = keepAudio; self.rate = 1;
    self.compatibility = !!forceCompatibility; self.events.loading(item); self.screensaver(false);
    // each kind of server says how to play a title: straight from its file, or converted for this TV
    var preparation = self.api.stream(item, { seconds: seconds || 0, native: !!self.native, compat: !!forceCompatibility, audioIndex: self.audioIndex });
    preparation.then(function (plan) {
      if (generation !== self.generation || !plan) return;
      if (plan.source) { self.source = plan.source; if (plan.source.RunTimeTicks) self.duration = plan.source.RunTimeTicks / 10000000; if (self.events.source) self.events.source(plan.source, item); if (generation !== self.generation) return; }
      self.offset = plan.start || 0; self.plan = plan;
      var url = plan.url || self.api.mediaUrl(plan.path);
      if (self.native) self.openNative(url, Math.max(0, (seconds || 0) - self.offset), generation);
      else self.openBrowser(url, Math.max(0, (seconds || 0) - self.offset), generation);
    }).catch(function (error) { if (generation === self.generation) self.fail(error); });
  };
  Player.prototype.begin = function () {
    var self = this; clearTimeout(self.prepareTimer); self.ready = true; self.started = true; self.paused = false; self.tickAt = Date.now();
    self.events.ready(); self.report('');
    self.timer = setInterval(function () { self.report('Progress'); }, 10000);
  };
  Player.prototype.tick = function (seconds) {
    this.seconds = Math.max(0, seconds + this.offset); this.tickAt = Date.now(); this.events.time(this.seconds, this.duration, this.paused);
  };
  Player.prototype.setWaiting = function (on) { this.waiting = on; this.events.buffering(on); };
  Player.prototype.openNative = function (url, seek, generation) {
    var self = this, av = self.native;
    try {
      self.prepareTimer = setTimeout(function () { if (generation === self.generation) self.fail(new Error('The TV did not finish preparing this stream. Try compatibility playback.')); }, 35000);
      self.object.style.display = 'block'; av.open(url);
      av.setDisplayRect(0, 0, 1920, 1080); av.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX');
      try { av.setSilentSubtitle(true); } catch (_) {}   // Starry draws subtitles itself
      av.setListener({
        onbufferingstart: function () { if (generation === self.generation) self.setWaiting(true); },
        onbufferingcomplete: function () { if (generation === self.generation) self.setWaiting(false); },
        oncurrentplaytime: function (ms) { if (generation === self.generation) self.tick(ms / 1000); },
        onstreamcompleted: function () { if (generation === self.generation) { self.seconds = self.duration || self.seconds; self.stop(); self.events.ended(); } },
        onerror: function (error) { if (generation === self.generation) self.fail(new Error('TV playback failed: ' + error)); }
      });
      av.prepareAsync(function () {
        if (generation !== self.generation) return;
        try {
          if (!self.duration) self.duration = av.getDuration() / 1000 + self.offset;
          if (seek > 0) av.seekTo(Math.round(seek * 1000));
          av.play(); self.begin();
        } catch (error) { self.fail(error); }
      }, function (error) { if (generation === self.generation) self.fail(new Error('The TV could not prepare this stream: ' + error)); });
    } catch (error) { self.fail(error); }
  };
  Player.prototype.openBrowser = function (url, seek, generation) {
    var self = this, video = self.video;
    video.style.display = 'block';
    video.onloadedmetadata = function () {
      if (generation !== self.generation) return;
      if (!self.duration && isFinite(video.duration)) self.duration = video.duration + self.offset;
      if (seek > 0) video.currentTime = seek;
      video.play().then(function () { if (generation === self.generation) self.begin(); }).catch(function (error) { if (generation === self.generation) self.fail(error); });
    };
    video.ontimeupdate = function () { if (generation === self.generation) self.tick(video.currentTime); };
    video.onwaiting = function () { if (generation === self.generation) self.setWaiting(true); };
    video.onplaying = function () { if (generation === self.generation) self.setWaiting(false); };
    video.onended = function () { if (generation === self.generation) { self.seconds = self.duration || self.seconds; self.stop(); self.events.ended(); } };
    video.onerror = function () { if (generation === self.generation) self.fail(new Error('This stream cannot play in the browser preview. Try compatibility playback on the TV.')); };
    video.src = url; video.load();
  };
  Player.prototype.fail = function (error) { this.stop(); this.events.error(error.message || 'Playback failed.'); };
  Player.prototype.toggle = function () {
    if (!this.ready) return;
    var self = this;
    try {
      if (self.native) { if (self.paused) self.native.play(); else self.native.pause(); }
      else if (self.paused) self.video.play().catch(function (error) { self.fail(error); }); else self.video.pause();
      self.paused = !self.paused; self.tickAt = Date.now(); self.screensaver(self.paused); self.report('Progress'); self.events.time(self.seconds, self.duration, self.paused);
    } catch (error) { self.fail(error); }
  };
  Player.prototype.seekTo = function (target) {
    if (!this.ready) return;
    var self = this, next = Math.max(0, Math.min(target, self.duration ? self.duration - 1 : target));
    // Converted live streams have a new time origin and must be requested again to seek.
    if (self.plan.method === 'Transcode') { self.open(self.item, next, self.compatibility, { audioIndex: self.audioIndex }); return; }
    try { if (self.native) self.native.seekTo(Math.round(next * 1000)); else self.video.currentTime = next; self.seconds = next; self.tickAt = Date.now(); self.events.time(next, self.duration, self.paused); } catch (error) { self.events.notice('This stream could not seek.'); }
  };
  Player.prototype.seek = function (delta) { this.seekTo(this.seconds + delta); };
  /* Another audio track: the server sends only that track, starting from where you are. */
  Player.prototype.setAudio = function (index) {
    if (!this.item) return; this.open(this.item, this.seconds, this.compatibility, { audioIndex: index });
  };
  Player.prototype.setRate = function (rate) {
    if (!this.ready) return false;
    try { if (this.native) this.native.setSpeed(rate); else this.video.playbackRate = rate; this.rate = rate; this.tickAt = Date.now(); return true; } catch (_) { return false; }
  };
  Player.prototype.stop = function () {
    this.report('Stopped'); this.generation++; clearInterval(this.timer); clearTimeout(this.prepareTimer); this.timer = null;
    this.ready = false; this.started = false; this.waiting = false; this.item = null;
    if (this.native) { try { this.native.stop(); } catch (_) {} try { this.native.close(); } catch (_) {} }
    this.object.style.display = 'none';
    this.video.onloadedmetadata = this.video.ontimeupdate = this.video.onended = this.video.onerror = this.video.onwaiting = this.video.onplaying = null;
    this.video.pause(); this.video.removeAttribute('src'); this.video.load(); this.video.style.display = 'none';
    this.events.buffering(false); this.screensaver(true);
  };
  root.StarryPlayer = Player;
}(window));
