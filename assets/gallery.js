/* O2JOY — 360° real-photo gallery: drag / swipe to scrub through angles,
   arrows + dots + keyboard, slow auto-advance until first interaction. */
(function () {
  'use strict';
  var gallery = document.getElementById('gallery');
  if (!gallery) return;
  var stage = document.getElementById('gallery-stage');
  var slides = Array.prototype.slice.call(stage.querySelectorAll('.slide'));
  var n = slides.length;
  if (!n) return;
  var dotsWrap = document.getElementById('gallery-dots');
  var countEl = document.getElementById('gallery-count');
  var capEl = document.getElementById('gallery-cap');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var index = 0, v = 0;
  var dragging = false, startX = 0, startV = 0, velocity = 0;
  var auto = !reduce;
  var lastAuto = 0;

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function pad(k) { return (k < 9 ? '0' : '') + (k + 1); }

  // dots
  slides.forEach(function (s, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'dot';
    b.setAttribute('aria-label', (i + 1) + '번째 사진 — ' + s.getAttribute('data-cap'));
    b.addEventListener('click', function () { stopAuto(); go(i); });
    dotsWrap.appendChild(b);
  });
  var dots = Array.prototype.slice.call(dotsWrap.children);

  function go(i) { index = clamp(i, 0, n - 1); }
  function stopAuto() { auto = false; }

  function render() {
    for (var i = 0; i < n; i++) {
      var d = Math.abs(v - i);
      var op = d >= 1 ? 0 : 1 - d;
      op = op * op * (3 - 2 * op);
      var s = slides[i];
      s.style.opacity = op.toFixed(3);
      s.style.transform = 'translateX(' + ((i - v) * 3.2).toFixed(2) + '%) scale(' + (1 + 0.04 * (1 - op)).toFixed(4) + ')';
      s.style.zIndex = String(10 - Math.round(d * 10));
    }
    var k = clamp(Math.round(v), 0, n - 1);
    if (countEl) countEl.textContent = pad(k);
    if (capEl) capEl.textContent = slides[k].getAttribute('data-cap');
    dots.forEach(function (d, i) { d.setAttribute('aria-current', i === k ? 'true' : 'false'); });
  }

  // pointer drag (mouse + touch)
  stage.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    dragging = true; startX = e.clientX; startV = index; velocity = 0;
    stopAuto();
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
  });
  stage.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - startX;
    var w = stage.clientWidth || 800;
    var unit = clamp(w * 0.5, 220, 460);
    var target = startV - dx / unit;
    if (target < 0) target = target * 0.3;
    if (target > n - 1) target = (n - 1) + (target - (n - 1)) * 0.3;
    velocity = target - v;
    v = target;
    render();
  });
  function endDrag() {
    if (!dragging) return;
    dragging = false;
    index = clamp(Math.round(v + clamp(velocity * 1.0, -0.35, 0.35)), 0, n - 1);
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('lostpointercapture', endDrag);

  // arrows
  Array.prototype.forEach.call(gallery.querySelectorAll('.gallery-arrow'), function (b) {
    b.addEventListener('click', function () {
      stopAuto();
      go(Math.round(v) + (b.classList.contains('next') ? 1 : -1));
    });
  });

  // horizontal wheel / trackpad swipe (vertical page scroll stays untouched)
  stage.addEventListener('wheel', function (e) {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 6) {
      stopAuto();
      go(index + (e.deltaX > 0 ? 1 : -1));
    }
  }, { passive: true });
  stage.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { stopAuto(); go(Math.round(v) + 1); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { stopAuto(); go(Math.round(v) - 1); e.preventDefault(); }
  });

  function loop(now) {
    requestAnimationFrame(loop);
    if (!dragging) {
      v += (index - v) * 0.12;
      if (Math.abs(index - v) < 0.001) v = index;
    }
    if (auto && !dragging && lastAuto && now - lastAuto > 4200) {
      if (index < n - 1) { index = Math.round(v) + 1; lastAuto = now; }
      else { auto = false; }
    }
    render();
  }
  render();
  requestAnimationFrame(function (t) { lastAuto = t || performance.now(); requestAnimationFrame(loop); });
})();
