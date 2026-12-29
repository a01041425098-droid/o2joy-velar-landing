/* O2JOY — 360° gallery (real photos).
   - Finger / mouse drag scrubs frame by frame 1:1 with a light 3D turn.
   - Arrow buttons, dots, ←/→ keys, horizontal wheel.
   - Frame counter "01 / 06" + caption.
   - Slow auto-rotate (3600ms, loops) only while the gallery is on screen;
     pausable with the toggle button, and stops when the visitor takes over. */
(function () {
  'use strict';
  var gallery = document.getElementById('gallery');
  if (!gallery) return;
  var stage = document.getElementById('gallery-stage');
  if (!stage) return;
  var slides = Array.prototype.slice.call(stage.querySelectorAll('.slide'));
  var n = slides.length;
  if (!n) return;

  var dotsWrap = document.getElementById('gallery-dots');
  var countEl = document.getElementById('gallery-count');
  var totalEl = document.getElementById('gallery-total');
  var capEl = document.getElementById('gallery-cap');
  var toggle = document.getElementById('gallery-toggle');
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var AUTO_MS = 3600;
  var ANIM_MS = 460;
  var index = 0;            // settled frame
  var pos = 0;              // continuous frame position (can be fractional)
  var animating = false, animFrom = 0, animTo = 0, animStart = 0, rafId = 0;
  var dragging = false, lock = null;   // lock: null | 'h' | 'v'
  var startX = null, startY = null, startPos = 0, lastX = 0, lastT = 0, vel = 0;
  var auto = !reduce;
  var autoTimer = setInterval(tickAuto, 250);
  var lastAuto = 0;
  var inView = false;
  var shown = -1;

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function pad2(k) { return (k < 9 ? '0' : '') + (k + 1); }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  /* ---------- dots ---------- */
  if (dotsWrap) {
    slides.forEach(function (s, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'dot';
      b.setAttribute('aria-label', (i + 1) + '번째 사진 — ' + (s.getAttribute('data-cap') || ''));
      b.addEventListener('click', function () { userGo(i); });
      dotsWrap.appendChild(b);
    });
  }
  var dots = dotsWrap ? Array.prototype.slice.call(dotsWrap.children) : [];
  if (totalEl) totalEl.textContent = pad2(n - 1);

  /* ---------- paint ---------- */
  function render() {
    for (var i = 0; i < n; i++) {
      var off = i - pos;                 // <0 left of centre, >0 right of centre
      var a = Math.abs(off);
      var s = slides[i];
      if (a >= 1) {
        if (s.style.visibility !== 'hidden') {
          s.style.visibility = 'hidden';
          s.style.opacity = '0';
        }
        continue;
      }
      s.style.visibility = 'visible';
      s.style.opacity = Math.max(0, 1 - a * a * 0.92).toFixed(3);
      s.style.transform = 'translate3d(' + (off * 74).toFixed(2) + '%,0,0) rotateY(' + (off * -22).toFixed(2) + 'deg) scale(' + (1 - 0.06 * a).toFixed(4) + ')';
      s.style.zIndex = String(30 - Math.round(a * 20));
    }
    var k = clamp(Math.round(pos), 0, n - 1);
    if (k !== shown) {
      shown = k;
      if (countEl) countEl.textContent = pad2(k);
      if (capEl) capEl.textContent = slides[k].getAttribute('data-cap') || '';
      for (var d = 0; d < dots.length; d++) {
        dots[d].setAttribute('aria-current', d === k ? 'true' : 'false');
      }
    }
  }

  /* ---------- motion ---------- */
  function step(ts) {
    rafId = 0;
    if (!animating) return;
    var t = (now() - animStart) / ANIM_MS;
    if (t >= 1) {
      pos = animTo;
      animating = false;
      render();
      return;
    }
    pos = animFrom + (animTo - animFrom) * easeOut(t);
    render();
    rafId = requestAnimationFrame(step);
  }
  function startAnim() {
    animating = true;
    animFrom = pos;
    animTo = index;
    animStart = now();
    if (!rafId) rafId = requestAnimationFrame(step);
  }
  function goTo(target) {
    target = clamp(target, 0, n - 1);
    index = target;
    if (Math.abs(pos - target) < 0.0005 && !animating) { pos = target; render(); return; }
    startAnim();
  }
  function stopAuto() {
    if (!auto) return;
    auto = false;
    syncToggle();
  }
  function userGo(target) {
    stopAuto();
    goTo(target);
  }

  /* ---------- auto rotate ---------- */
  function tickAuto() {
    if (!auto || dragging || animating || !inView || document.hidden) return;
    var t = now();
    if (!lastAuto) { lastAuto = t; return; }
    if (t - lastAuto < AUTO_MS) return;
    lastAuto = t;
    goTo(index + 1 >= n ? 0 : index + 1);
  }
  function syncToggle() {
    if (!toggle) return;
    toggle.setAttribute('aria-pressed', auto ? 'true' : 'false');
    toggle.setAttribute('aria-label', auto ? '자동 회전 일시정지' : '자동 회전 시작');
    var ico = toggle.querySelector('.ico');
    var lab = toggle.querySelector('.label');
    if (ico) ico.textContent = auto ? '❚❚' : '▶';
    if (lab) lab.textContent = auto ? '일시정지' : '자동 회전';
  }
  if (toggle) {
    toggle.addEventListener('click', function () {
      auto = !auto;
      if (auto) lastAuto = now();
      syncToggle();
    });
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var was = inView;
        inView = e.isIntersecting && e.intersectionRatio >= 0.3;
        if (inView && !was) lastAuto = now();
      });
    }, { threshold: [0, 0.3, 0.6] }).observe(stage);
  } else {
    inView = true;
  }

  /* ---------- drag / swipe ---------- */
  function pointerDown(x, y) {
    if (animating) {
      animating = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      index = clamp(Math.round(pos), 0, n - 1);
    }
    lock = null;
    dragging = false;
    startX = x; startY = y; startPos = pos;
    lastX = x; lastT = now(); vel = 0;
  }
  function pointerMove(x, y, ev) {
    if (startX === null) return;
    var dx = x - startX, dy = y - startY;
    if (lock === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) { lock = 'v'; return; }   // gesture is vertical: let the page scroll
      lock = 'h';
      dragging = true;
      stage.classList.add('is-dragging');
      stopAuto();
    }
    if (lock !== 'h') return;
    if (ev && ev.cancelable) ev.preventDefault();
    var w = stage.clientWidth || 360;
    var stepPx = Math.min(Math.max(w * 0.45, 160), 460);
    var np = startPos - dx / stepPx;
    if (np < 0) np = np * 0.32;
    if (np > n - 1) np = (n - 1) + (np - (n - 1)) * 0.32;
    var t = now();
    if (t > lastT) vel = (x - lastX) / (t - lastT);   // px per ms
    lastX = x; lastT = t;
    pos = np;
    render();
  }
  function pointerUp() {
    if (startX === null && lock === null) return;
    if (lock === 'h' && dragging) {
      var w = stage.clientWidth || 360;
      var stepPx = Math.min(Math.max(w * 0.45, 160), 460);
      var leadF = clamp(vel * 16, -stepPx, stepPx) / stepPx;   // gentle fling, -1..1 frame
      var p = pos + leadF * 0.5;
      var base = Math.floor(p);
      var frac = p - base;
      var moved = pos - startPos;
      var forward = moved > 0 || (moved === 0 && leadF > 0);
      var target = frac >= 0.66 ? base + 1 : (frac <= 0.34 ? base : (forward ? base + 1 : base));
      target = clamp(target, 0, n - 1);
      index = target;
      if (Math.abs(pos - target) < 0.02) { pos = target; render(); }
      else { startAnim(); }
      lastAuto = now();
    } else if (!dragging && Math.abs(pos - index) > 0.0005) {
      startAnim();                                            // tap during a snap: settle it
    }
    dragging = false;
    lock = null;
    startX = null; startY = null;
    stage.classList.remove('is-dragging');
  }

  var hasPointer = !!window.PointerEvent;
  if (hasPointer) {
    stage.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.closest && e.target.closest('button')) return;   // arrows keep their own click
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointerDown(e.clientX, e.clientY);
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    });
    stage.addEventListener('pointermove', function (e) {
      if (startX === null) return;
      pointerMove(e.clientX, e.clientY, e);
    }, { passive: false });
    stage.addEventListener('pointerup', pointerUp);
    stage.addEventListener('pointercancel', pointerUp);
    stage.addEventListener('lostpointercapture', function () { if (startX !== null) pointerUp(); });
  } else {
    stage.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      pointerDown(t.clientX, t.clientY);
    }, { passive: true });
    stage.addEventListener('touchmove', function (e) {
      var t = e.touches[0];
      pointerMove(t.clientX, t.clientY, e);
    }, { passive: false });
    stage.addEventListener('touchend', pointerUp);
    stage.addEventListener('touchcancel', pointerUp);
    stage.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      pointerDown(e.clientX, e.clientY);
      e.preventDefault();
    });
    document.addEventListener('mousemove', function (e) {
      if (startX !== null && lock !== 'v') pointerMove(e.clientX, e.clientY, null);
    });
    document.addEventListener('mouseup', function () { if (startX !== null) pointerUp(); });
  }

  /* ---------- buttons / keys / wheel ---------- */
  Array.prototype.forEach.call(gallery.querySelectorAll('.gallery-arrow'), function (b) {
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      userGo(index + (b.classList.contains('next') ? 1 : -1));
    });
  });
  stage.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { userGo(index + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { userGo(index - 1); e.preventDefault(); }
    else if (e.key === 'Home') { userGo(0); e.preventDefault(); }
    else if (e.key === 'End') { userGo(n - 1); e.preventDefault(); }
  });
  var wheelAt = 0;
  stage.addEventListener('wheel', function (e) {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 6) {
      e.preventDefault();
      var t = now();
      if (t - wheelAt < 320) return;
      wheelAt = t;
      userGo(index + (e.deltaX > 0 ? 1 : -1));
    }
  }, { passive: false });

  /* ---------- image readiness (all frames loaded, none broken) ---------- */
  slides.forEach(function (s) {
    var im = s.querySelector('img');
    if (!im) return;
    im.loading = 'eager';
    im.decoding = 'async';
  });
  window.__galleryState = function () {
    return {
      index: index, pos: pos, auto: auto,
      frames: slides.map(function (s) {
        var im = s.querySelector('img');
        return { src: im.getAttribute('src'), complete: im.complete, w: im.naturalWidth, h: im.naturalHeight };
      })
    };
  };

  render();
  syncToggle();
})();
