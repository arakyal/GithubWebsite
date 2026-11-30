// Arakyal — shared behaviour for every page: photo reuse, scroll reveal,
// light/dark toggle and the mobile menu. Load at the end of <body>.
(function () {
  // Large images are embedded once per page and reused by id, to keep file sizes down
  var logo = document.querySelector('.logo img');
  if (logo) logo.id = 'logo-src';
  document.querySelectorAll('[data-same-as]').forEach(function (img) {
    var src = document.getElementById(img.dataset.sameAs);
    if (src) img.src = src.src;
  });

  // ---- Announcement bar ----
  // The track slides by half its width, so each half must be at least as wide as
  // the screen or a gap shows. Repeat the messages to fit, keeping the same speed.
  var track = document.querySelector('.announce-track');
  if (track) {
    var messages = Array.prototype.slice.call(track.children, 0, track.children.length / 2);
    var setWidth = track.scrollWidth / 2;
    var setsPerHalf = 1;
    var fillTrack = function () {
      var needed = Math.ceil(Math.max(window.innerWidth, window.screen.width) / setWidth) + 1;
      for (; setsPerHalf < needed; setsPerHalf++) {
        // Add one set to each half, so the halves stay identical
        for (var copies = 0; copies < 2; copies++) {
          messages.forEach(function (m) { track.appendChild(m.cloneNode(true)); });
        }
      }
      track.style.animationDuration = (38 * setsPerHalf) + 's';
    };
    if (setWidth > 0) {
      fillTrack();
      window.addEventListener('resize', fillTrack);
    }
  }

  // ---- "Enter Church" link: split into letters so they can wave ----
  document.querySelectorAll('a[href="church.html"]').forEach(function (link) {
    var text = link.textContent;
    link.classList.add('church-link');
    link.setAttribute('aria-label', text);
    link.textContent = '';
    text.split('').forEach(function (ch, i) {
      var s = document.createElement('span');
      s.setAttribute('aria-hidden', 'true');
      if (ch === ' ') s.className = 'wave-gap';
      else { s.className = 'wave'; s.textContent = ch; s.style.setProperty('--i', i); }
      link.appendChild(s);
    });
  });

  // ---- Reveal on scroll ----
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) e.target.classList.add('in-view');
    });
  }, { threshold: 0.15 });
  document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });

  // ---- Light / dark toggle ----
  var themeToggle = document.getElementById('theme-toggle');

  function syncThemeToggle() {
    var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    themeToggle.querySelector('.theme-label').textContent = next === 'light' ? 'Light' : 'Dark';
    themeToggle.setAttribute('aria-label', 'Switch to ' + next + ' mode');
  }

  if (themeToggle) {
    themeToggle.addEventListener('click', function () {
      var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('arakyal-theme', next); } catch (e) {}
      syncThemeToggle();
    });
    syncThemeToggle();
  }

  // ---- Drop-list sign-up ----
  // Posts to the mailing-list service in the form's action (Formspree format).
  // Until a real form ID replaces REPLACE_FORM_ID, it opens a pre-filled email instead.
  var CONTACT_EMAIL = 'arakyalclothing@gmail.com';

  // ---- Email chooser ----
  // A mailto link does nothing useful on a computer with no mail app set up (Windows just
  // offers to open a browser), so every email link offers Gmail and Outlook in the browser,
  // the visitor's own email app, or copying the address. Use openEmail(subject, body) from code.
  function openEmail(subject, body, to) {
    to = to || CONTACT_EMAIL;
    var q = function (pairs) {
      return pairs.filter(function (p) { return p[1]; }).map(function (p) { return p[0] + '=' + encodeURIComponent(p[1]); }).join('&');
    };
    var options = [
      ['Gmail', 'https://mail.google.com/mail/?' + q([['view', 'cm'], ['fs', '1'], ['to', to], ['su', subject], ['body', body]]), true],
      ['Outlook', 'https://outlook.live.com/mail/0/deeplink/compose?' + q([['to', to], ['subject', subject], ['body', body]]), true],
      ['Your email app', 'mailto:' + to + (subject || body ? '?' + q([['subject', subject], ['body', body]]) : ''), false]
    ];
    var back = document.createElement('div');
    back.className = 'email-chooser';
    var box = document.createElement('div');
    box.className = 'email-chooser-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Choose how to email us');
    box.innerHTML = '<p class="caps email-chooser-title">Email us with</p><p class="email-chooser-to"></p>';
    box.querySelector('.email-chooser-to').textContent = to;
    var close = function () { back.remove(); document.removeEventListener('keydown', onKey); };
    var onKey = function (e) { if (e.key === 'Escape') close(); };
    options.forEach(function (o) {
      var a = document.createElement('a');
      a.className = 'pay-btn';
      a.href = o[1];
      a.textContent = o[0];
      if (o[2]) { a.target = '_blank'; a.rel = 'noopener'; }
      a.addEventListener('click', function () { setTimeout(close, 100); });
      box.appendChild(a);
    });
    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'pay-btn';
    copy.textContent = 'Copy email address';
    copy.addEventListener('click', function () {
      var done = function () { copy.textContent = 'Copied: ' + to; };
      if (navigator.clipboard) navigator.clipboard.writeText(to).then(done, function () { copy.textContent = to; });
      else copy.textContent = to;
    });
    box.appendChild(copy);
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'email-chooser-close caps';
    x.textContent = 'Cancel';
    x.addEventListener('click', close);
    box.appendChild(x);
    back.appendChild(box);
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(back);
    box.querySelector('a').focus();
  }
  window.openEmail = openEmail;

  // Every mailto link on the page opens the chooser instead, keeping its subject and message
  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a[href^="mailto:"]');
    if (!link || e.defaultPrevented || link.closest('.email-chooser')) return;
    e.preventDefault();
    var href = link.getAttribute('href'), cut = href.indexOf('?');
    var params = new URLSearchParams(cut === -1 ? '' : href.slice(cut + 1));
    openEmail(params.get('subject') || '', params.get('body') || '', decodeURIComponent(href.slice(7, cut === -1 ? undefined : cut)));
  });
  document.querySelectorAll('form.signup').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = form.querySelector('input[type="email"]').value.trim();
      var status = form.querySelector('.signup-status');

      if (form.getAttribute('action').indexOf('REPLACE_') !== -1) {
        openEmail('Add me to the drop list', 'Please add ' + email + ' to the Arakyal drop list.');
        status.textContent = "Send the email that opens and you're on the list.";
        return;
      }

      status.textContent = 'Signing you up…';
      fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } })
        .then(function (res) {
          if (!res.ok) throw new Error('sign-up failed');
          form.reset();
          status.textContent = "You're on the list. We'll email you when the next drop opens.";
        })
        .catch(function () {
          status.textContent = 'Something went wrong. Email ' + CONTACT_EMAIL + " and we'll add you.";
        });
    });
  });

  // ---- Mobile drawer nav ----
  var navToggle = document.getElementById('nav-toggle');
  var drawer    = document.getElementById('drawer');
  var backdrop  = document.getElementById('backdrop');
  if (!navToggle || !drawer || !backdrop) return;

  function setNav(open) {
    navToggle.classList.toggle('open', open);
    drawer.classList.toggle('open', open);
    backdrop.classList.toggle('open', open);
    navToggle.setAttribute('aria-expanded', String(open));
  }

  navToggle.addEventListener('click', function () { setNav(!drawer.classList.contains('open')); });
  document.getElementById('drawer-close').addEventListener('click', function () { setNav(false); });
  backdrop.addEventListener('click', function () { setNav(false); });
  drawer.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { setNav(false); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setNav(false); });
})();
