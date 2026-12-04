/* Leitor do mesmo projeto que o editor sincroniza. Nenhuma escrita no Firebase. */
(function () {
  'use strict';
  var root = 'https://regras-de-seguranca-default-rtdb.firebaseio.com/regras_de_seguranca/projeto/';
  var screen = document.getElementById('screen'), status = document.getElementById('status');
  var order = [], revision = null, cursor = 0, lastId = '', db, polling = false;
  var playing = false, timer, pollTimer, skipped = 0, failed = 0, openingDue = false;
  var openingClips = ['seguranca/abertura-1.mp4', 'seguranca/abertura-2.mp4', 'seguranca/abertura-3.mp4',
    'seguranca/abertura-4.mp4', 'seguranca/abertura-5.mp4'];
  var media = document.createElement('video'), mediaRun = 0;
  var enableSound = document.createElement('button');
  enableSound.type = 'button';
  enableSound.id = 'enableSound';
  enableSound.textContent = 'Ativar som · pressione OK';
  enableSound.hidden = true;
  enableSound.style.cssText = 'position:absolute;z-index:10;right:24px;bottom:24px;padding:16px 24px;border:2px solid white;border-radius:8px;background:#123a70;color:white;font:20px Arial,sans-serif;cursor:pointer';
  document.body.appendChild(enableSound);
  var resumeSound = null;
  enableSound.onclick = function () { if (resumeSound) resumeSound(); };
  var retryOpening = document.getElementById('retryOpening');
  var openingActive = false, waitingText = 'Carregando a apresentação…';
  var fonts = {}, manifestKey = 'comunicacao.tv.manifest.v1';
  var match = /[?&]tempo=(\d+)/.exec(location.search);
  var seconds = match ? Math.max(5, Math.min(600, Number(match[1]))) : 10;

  function message(text) {
    status.textContent = text;
    status.style.display = text ? 'block' : 'none';
  }
  function read(path, callback) {
    var xhr = new XMLHttpRequest();
    var finished = false;
    function finish(error, value) {
      if (finished) return;
      finished = true;
      callback(error, value);
    }
    xhr.open('GET', root + path + '.json?tv=' + Date.now(), true);
    xhr.timeout = 12000;
    xhr.onload = function () {
      if (xhr.status !== 200) return finish(new Error('Conexão ' + xhr.status));
      var value;
      try { value = JSON.parse(xhr.responseText); } catch (e) { return finish(e); }
      finish(null, value);
    };
    xhr.onerror = xhr.ontimeout = function () { finish(new Error('Sem conexão')); };
    try { xhr.send(); } catch (e) { finish(e); }
  }
  function cached(id, callback) {
    if (!db) return callback(null);
    var req;
    try { req = db.transaction('pages').objectStore('pages').get(id); }
    catch (e) { return callback(null); }
    req.onsuccess = function () { callback(req.result); };
    req.onerror = function () { callback(null); };
  }
  function storePage(id, record) {
    if (!db) return;
    try {
      var store = db.transaction('pages', 'readwrite').objectStore('pages');
      if (record) store.put(record, id); else store.delete(id);
    } catch (e) { /* Reprodução disponível mesmo com armazenamento desativado. */ }
  }
  function getPage(id, callback) {
    var version = revision;
    cached(id, function (record) {
      if (record && record.version === version) return callback(null, record.page);
      read('pages/' + encodeURIComponent(id), function (error, page) {
        if (error) return callback(record ? null : error, record && record.page);
        storePage(id, page ? {version:version, page:page} : null);
        callback(null, page);
      });
    });
  }
  function setOrder(ids, version) {
    var previous = order;
    order = ids;
    revision = version;
    cursor = lastId && order.indexOf(lastId) >= 0 ? order.indexOf(lastId) + 1 : 0;
    previous.forEach(function (id) { if (ids.indexOf(id) < 0) storePage(id, null); });
    try { localStorage.setItem(manifestKey, JSON.stringify({order:ids, version:version})); } catch (e) {}
    if (!ids.length) waitingText = 'Nenhuma página disponível. Aguardando o editor.';
    if (openingActive) return;
    if (!ids.length) {
      clearTimeout(timer);
      clearScreen();
      playing = false;
      message(waitingText);
    } else if (!playing) advance();
  }
  function poll() {
    if (polling) return;
    polling = true;
    clearTimeout(pollTimer);
    function done(error) {
      polling = false;
      if (error && !order.length) {
        waitingText = 'Sem acesso ao projeto. Tentando conectar novamente…';
        if (!openingActive) message(waitingText);
      }
      pollTimer = setTimeout(poll, error || !order.length ? 5000 : 30000);
    }
    read('updatedAt', function (error, version) {
      if (error) return done(error);
      if (version !== null && revision === version && order.length) return done();
      read('order', function (err, ids) {
        if (err) return done(err);
        if (ids !== null && typeof ids !== 'object') return done(true);
        var list = Object.keys(ids || {}).sort(function(a,b){return a-b;}).map(function(k){return ids[k];});
        list = list.filter(function(id){return typeof id === 'string' && /^[\w-]+$/.test(id);});
        setOrder(list, version == null ? 'initial' : version);
        done();
      });
    });
  }
  function clearScreen() {
    mediaRun++;
    resumeSound = null;
    enableSound.hidden = true;
    var old = screen.firstChild;
    if (!old) return;
    if (old.tagName === 'VIDEO') {
      old.onended = old.onerror = old.onplaying = null;
      old.pause();
      old.removeAttribute('src');
      old.load();
    }
    screen.removeChild(old);
  }
  function show(node) {
    clearScreen();
    screen.appendChild(node);
    message('');
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(advance, ms); }
  function playVideo(src, poster, duration, complete) {
    var video = media, finished = false, run;
    var lastTime = -1, stalled = 0;
    function finish(error) {
      if (finished || screen.firstChild !== video || run !== mediaRun) return;
      finished = true;
      resumeSound = null;
      enableSound.hidden = true;
      clearTimeout(timer);
      video.onended = video.onerror = video.onplaying = null;
      complete(error);
    }
    function watch() {
      if (finished || video !== screen.firstChild || run !== mediaRun) return;
      stalled = video.currentTime === lastTime ? stalled + 1 : 0;
      lastTime = video.currentTime;
      if (openingActive && stalled === 4) message('Carregando o vídeo de segurança…');
      if (stalled >= (openingActive ? 30 : 8)) return finish(true);
      if (video.ended || (duration > 0 && lastTime > duration + 2)) return finish(false);
      timer = setTimeout(watch, 1000);
    }
    // Reutiliza o elemento para manter a permissão de áudio entre os vídeos.
    show(video);
    run = mediaRun;
    video.muted = false;
    video.defaultMuted = false;
    video.volume = 1;
    video.autoplay = false;
    video.preload = 'auto';
    video.playsInline = true;
    video.removeAttribute('muted');
    video.setAttribute('playsinline','');
    video.poster = poster || '';
    video.onplaying = function () { message(''); };
    video.onended = function () { finish(false); };
    video.onerror = function () { finish(true); };
    video.src = src;
    timer = setTimeout(watch, 1000);
    function active() { return !finished && run === mediaRun && screen.firstChild === video; }
    function promptSound() {
      enableSound.hidden = false;
      enableSound.focus();
    }
    function play(withSound) {
      if (!active()) return;
      video.muted = !withSound;
      function blocked(error) {
        if (!active()) return;
        if (withSound && error && error.name === 'NotAllowedError') {
          promptSound();
          play(false);
        } else {
          finish(error || true);
        }
      }
      try {
        var attempt = video.play();
        if (attempt && attempt.then) attempt.then(function () {
          if (active() && withSound) enableSound.hidden = true;
        }, blocked);
        else if (withSound) enableSound.hidden = true;
      } catch (error) { blocked(error); }
    }
    resumeSound = function () { play(true); };
    play(true);
  }
  function playOpening() {
    openingActive = true;
    var index = 0;
    function playClip() {
      clearTimeout(timer);
      retryOpening.hidden = true;
      retryOpening.onclick = null;
      playVideo(openingClips[index], '', 0, function (error) {
        if (error) {
          var label = 'Vídeo de segurança ' + (index + 1) + ' de ' + openingClips.length;
          retryOpening.hidden = false;
          retryOpening.onclick = playClip;
          retryOpening.focus();
          if (error.name === 'NotAllowedError') {
            message(label + '. Pressione OK para iniciar.');
          } else {
            message(label + '. Falha na reprodução. Tentando novamente…');
            timer = setTimeout(playClip, 8000);
          }
          return;
        }
        index++;
        if (index < openingClips.length) return playClip();
        openingActive = false;
        if (order.length) {
          advance();
        } else {
          playing = false;
          clearScreen();
          message(waitingText);
        }
      });
    }
    playClip();
  }
  function loadFonts(page, done) {
    if (!window.FontFace || !document.fonts) return done();
    var waits = [], finished = false;
    function ready() { if (!finished) { finished = true; done(); } }
    Object.keys(page.fonts || {}).forEach(function(key) {
      try {
        var data = JSON.parse(page.fonts[key]);
        (data.faces || []).forEach(function(face){
          if (!/^data:(font\/|application\/)/i.test(face.src)) return;
          var id = data.name + ':' + face.w;
          if (!fonts[id]) {
            var item = new FontFace(data.name, 'url(' + face.src + ')', {weight:String(face.w || 400)});
            document.fonts.add(item);
            fonts[id] = item.load().catch(function(){});
          }
          waits.push(fonts[id]);
        });
      } catch(e) {}
    });
    if (!fonts.base) fonts.base = document.fonts.load('800 36px Montserrat').catch(function(){});
    waits.push(fonts.base);
    var timeout = setTimeout(ready, 2000);
    Promise.all(waits).then(function(){clearTimeout(timeout);ready();},ready);
  }
  function skip(error) {
    if (!order.length) return;
    if (error) failed++;
    if (++skipped >= order.length) {
      if (!failed) clearScreen();
      if (!screen.firstChild) message(failed ? 'Falha ao carregar as páginas. Tentando novamente…' : 'Todas as páginas estão ocultas. Aguardando o editor.');
      skipped = failed = 0;
      schedule(5000);
    } else schedule(0);
  }
  function advance() {
    clearTimeout(timer);
    if (!order.length) { playing = false; return; }
    playing = true;
    if (cursor >= order.length) {
      cursor = 0;
      if (openingDue) {
        openingDue = false;
        playOpening();
        return;
      }
    }
    var id = order[cursor++];
    getPage(id, function (error, page) {
      if (order.indexOf(id) < 0 || !page || page.hidden) return skip(error);
      function shown() {
        lastId = id;
        cursor = order.indexOf(id) + 1;
        skipped = failed = 0;
        openingDue = true;
      }
      if (window.tvRenderer.isVideo(page)) {
        shown();
        return playVideo(page.videoData, page.videoPoster, Number(page.videoDuration), function (error) {
          if (!error || !page.videoPoster) return schedule(0);
          window.tvRenderer.prepare(page, function (err, poster) {
            if (err || !poster || order.indexOf(id) < 0) return schedule(0);
            poster.setAttribute('aria-label', page.title || 'Capa do vídeo');
            show(poster);
            schedule(seconds * 1000);
          });
        });
      }
      loadFonts(page, function () {
        window.tvRenderer.prepare(page, function (err, canvas) {
          if (order.indexOf(id) < 0 || err || !canvas) return skip(err);
          shown();
          canvas.setAttribute('aria-label', page.title || 'Página ' + cursor);
          show(canvas);
          schedule(seconds * 1000);
        });
      });
    });
  }
  function start() {
    try {
      var saved = JSON.parse(localStorage.getItem(manifestKey));
      if (saved && Array.isArray(saved.order)) {
        order = saved.order; revision = saved.version;
      }
    } catch (e) {}
    playOpening();
    poll();
    window.addEventListener('online', poll);
    function keepScreenOn() {
      if (document.visibilityState === 'visible' && window.navigator && navigator.wakeLock) {
        navigator.wakeLock.request('screen').catch(function () {});
      }
    }
    keepScreenOn();
    if (document.addEventListener) document.addEventListener('visibilitychange', keepScreenOn);
  }
  if (!window.tvRenderer) { message('O navegador não carregou o reprodutor. Tentando novamente…'); setTimeout(function(){location.reload();},15000); return; }
  var started = false;
  function startOnce() { if (!started) { started = true; start(); } }
  try {
    var opening = indexedDB.open('comunicacao-tv-v1', 1);
    opening.onupgradeneeded = function(){opening.result.createObjectStore('pages');};
    opening.onsuccess = function(){db = opening.result; startOnce();};
    opening.onerror = opening.onblocked = startOnce;
    setTimeout(startOnce, 1200);
  } catch (e) { startOnce(); }
})();
