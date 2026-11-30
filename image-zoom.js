/* Arakyal — product gallery and full-size photo view.
   On a product page, the main photo gets ‹ › arrows (and the keyboard arrow keys)
   to step through the thumbnails, and clicking it opens the photo full size, where
   the same arrows keep working. Photos marked data-zoom (e.g. on the lookbook) open
   full size too, and can be stepped through the same way. If the gallery box only
   has a placeholder graphic (no photo yet), clicking simply scales it up in place. */
(function () {
  var ARROWS = { prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7' };

  function arrowButton(dir, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'photo-arrow ' + dir;
    b.setAttribute('aria-label', dir === 'prev' ? 'Previous photo' : 'Next photo');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ARROWS[dir] + '"/></svg>';
    b.addEventListener('click', function (e) { e.stopPropagation(); onClick(); });
    return b;
  }

  // Full-size view of photos[index]; onStep(i) is told when the viewer moves to another photo
  function openOverlay(photos, index, onStep) {
    var overlay = document.createElement('div');
    overlay.className = 'img-zoom-overlay';
    var img = document.createElement('img');
    overlay.appendChild(img);

    function show(i) {
      index = (i + photos.length) % photos.length;
      img.src = photos[index].src;
      img.alt = photos[index].alt || '';
      if (onStep) onStep(index);
    }
    if (photos.length > 1) {
      overlay.appendChild(arrowButton('prev', function () { show(index - 1); }));
      overlay.appendChild(arrowButton('next', function () { show(index + 1); }));
    }
    show(index);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('open'); });

    function close() {
      overlay.classList.remove('open');
      document.removeEventListener('keydown', onKey);
      setTimeout(function () { overlay.remove(); }, 200);
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft' && photos.length > 1) { e.preventDefault(); show(index - 1); }
      else if (e.key === 'ArrowRight' && photos.length > 1) { e.preventDefault(); show(index + 1); }
    }
    overlay.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
  }

  document.addEventListener('DOMContentLoaded', function () {
    // Any photo marked data-zoom (e.g. on the lookbook) opens full size, stepping through the others
    var zoomable = Array.prototype.slice.call(document.querySelectorAll('img[data-zoom]'));
    zoomable.forEach(function (img, i) {
      img.addEventListener('click', function () { openOverlay(zoomable, i); });
    });

    var container = document.querySelector('.gallery-main');
    if (!container) return;

    var main = container.querySelector('img');
    if (!main) {
      var svg = container.querySelector('svg');
      if (svg) {
        container.classList.add('zoomable');
        container.addEventListener('click', function () { container.classList.toggle('zoomed-in'); });
      }
      return;
    }

    var thumbs = Array.prototype.slice.call(document.querySelectorAll('.gallery-thumbs img'));
    function current() {
      for (var i = 0; i < thumbs.length; i++) if (thumbs[i].classList.contains('active')) return i;
      return 0;
    }
    function show(i) {
      i = (i + thumbs.length) % thumbs.length;
      main.src = thumbs[i].src;
      main.alt = thumbs[i].alt;
      thumbs.forEach(function (t) { t.classList.remove('active'); });
      thumbs[i].classList.add('active');
      // Keep the chosen thumbnail visible in its strip, without moving the page
      var strip = thumbs[i].parentNode, t = thumbs[i];
      if (t.offsetTop < strip.scrollTop) strip.scrollTop = t.offsetTop - 3;
      else if (t.offsetTop + t.offsetHeight > strip.scrollTop + strip.clientHeight) strip.scrollTop = t.offsetTop + t.offsetHeight - strip.clientHeight + 3;
    }

    container.classList.add('zoomable');
    container.addEventListener('click', function () {
      if (thumbs.length > 1) openOverlay(thumbs, current(), show);
      else openOverlay([main], 0);
    });
    if (thumbs.length < 2) return;

    container.appendChild(arrowButton('prev', function () { show(current() - 1); }));
    container.appendChild(arrowButton('next', function () { show(current() + 1); }));
    document.addEventListener('keydown', function (e) {
      if (document.querySelector('.img-zoom-overlay') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'ArrowLeft') show(current() - 1);
      else if (e.key === 'ArrowRight') show(current() + 1);
    });
    // Swipe on touch screens
    var startX = null;
    container.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
    container.addEventListener('touchend', function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 40) show(current() + (dx < 0 ? 1 : -1));
    });
  });
})();
