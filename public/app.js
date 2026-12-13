// Хедер, AOS, анімація цифр, валідація і відправка форми
(function () {
  var lang = document.documentElement.lang === 'en' ? 'en' : 'uk';
  var I18N = {
    uk: {
      name: "Вкажіть ім'я (мінімум 2 символи).",
      contact: 'Вкажіть телефон, email або Telegram @username.',
      message: 'Опишіть задачу трохи детальніше (мінімум 10 символів).',
      captcha: 'Підтвердіть, що ви не робот.',
      sending: 'Надсилаю…',
      err: 'Не вдалося надіслати. Напишіть, будь ласка, у Telegram: @wtirlizPC'
    },
    en: {
      name: 'Please enter your name (at least 2 characters).',
      contact: 'Please enter an email, phone number or Telegram @username.',
      message: 'Please describe your project a bit more (at least 10 characters).',
      captcha: 'Please confirm you are not a robot.',
      sending: 'Sending…',
      err: 'Something went wrong. Please message me on Telegram: @wtirlizPC'
    }
  }[lang];
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- Фіксований хедер зі склом
  var header = document.getElementById('site-header');
  function setHH() { document.documentElement.style.setProperty('--hh', header.offsetHeight + 'px'); }
  function onScroll() { header.classList.toggle('scrolled', window.scrollY > 10); }
  if (header) {
    setHH(); onScroll();
    window.addEventListener('resize', setHH);
    window.addEventListener('scroll', onScroll, { passive: true });
    var burger = header.querySelector('.burger');
    var nav = document.getElementById('site-nav');
    if (burger && nav) {
      burger.addEventListener('click', function () {
        var open = nav.classList.toggle('open');
        burger.setAttribute('aria-expanded', open);
        setHH();
      });
      nav.addEventListener('click', function (e) {
        if (e.target.tagName === 'A' && nav.classList.contains('open')) {
          nav.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); setHH();
        }
      });
    }
  }

  // --- «Матриця» на фоні першого екрана
  (function () {
    var cv = document.getElementById('matrix');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    var chars = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789<>/{}[]=;$#WPphp'.split('');
    var fs, cols, drops, w, h, raf = null, last = 0, visible = true, step = 1000 / 22;
    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fs = w < 600 ? 14 : 16;
      cols = Math.ceil(w / fs);
      drops = Array.from({ length: cols }, function () { return Math.random() * -h / fs; });
      ctx.fillStyle = '#0E0F12'; ctx.fillRect(0, 0, w, h);
    }
    function frame() {
      ctx.fillStyle = 'rgba(14,15,18,0.12)';
      ctx.fillRect(0, 0, w, h);
      ctx.font = fs + 'px monospace';
      for (var i = 0; i < cols; i++) {
        var y = drops[i] * fs;
        if (y > 0) {
          var c = chars[(Math.random() * chars.length) | 0];
          ctx.fillStyle = Math.random() > 0.96 ? '#F2F3F5' : '#C6F432';
          ctx.fillText(c, i * fs, y);
        }
        if (y > h && Math.random() > 0.975) drops[i] = 0;
        drops[i] += 1;
      }
    }
    function loop(t) {
      raf = requestAnimationFrame(loop);
      if (t - last < step) return;
      last = t; frame();
    }
    function start() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop); }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = null; }
    size();
    if (reduce) { for (var k = 0; k < 60; k++) frame(); return; }  // статичний кадр без руху
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(size, 200); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; visible ? start() : stop(); }).observe(cv);
    }
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
    start();
  })();

  // --- AOS (анімації при прокрутці)
  function initAOS() {
    if (!window.AOS) return false;
    document.documentElement.classList.add('aos-ready');
    window.AOS.init({ duration: 700, easing: 'ease-out-cubic', once: true, offset: 60, disable: reduce });
    return true;
  }
  if (!initAOS()) window.addEventListener('load', initAOS);

  // --- Лічильники
  var counters = document.querySelectorAll('.count');
  function run(el) {
    var to = +el.dataset.to, suf = el.dataset.suf || '', start = null, dur = 1800;
    function tick(now) {
      if (!start) start = now;
      var t = Math.min(1, (now - start) / dur);
      el.textContent = Math.round(to * (1 - Math.pow(1 - t, 3))) + suf;
      if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  if (!reduce && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); run(e.target); } });
    }, { threshold: 0.5 });
    counters.forEach(function (el) { el.textContent = '0' + (el.dataset.suf || ''); io.observe(el); });
  }

  // --- Форма
  var form = document.getElementById('lead');
  if (!form) return;
  var status = document.getElementById('lead-status');

  // Приховані поля: з якої послуги і з якої сторінки прийшов відвідувач
  (function () {
    var q = new URLSearchParams(location.search);
    var service = (q.get('service') || '').slice(0, 100);
    var from = q.get('from') || '';
    if (!from && document.referrer) {
      try {
        var r = new URL(document.referrer);
        if (r.origin === location.origin && r.pathname !== location.pathname) from = r.pathname;
      } catch (err) {}
    }
    if (!/^\/[\w\-\/]*$/.test(from)) from = location.pathname;
    function set(name, v) { var el = form.elements[name]; if (el) { el.value = v; el.setAttribute('value', v); } }
    set('service', service);
    set('source_page', from.slice(0, 200));
    // прибираємо ?service=...&from=... з адресного рядка, щоб посилання лишалось чистим
    if (q.has('service') || q.has('from')) {
      history.replaceState(null, '', location.pathname + location.hash);
    }
  })();
  var dialog = document.getElementById('lead-ok');
  var rules = {
    name: function (v) { return v.length >= 2; },
    contact: function (v) {
      var email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
      var phone = /^\+?[\d\s()\-]{9,20}$/.test(v) && v.replace(/\D/g, '').length >= 9;
      var tg = /^@[A-Za-z0-9_]{5,32}$/.test(v);
      return email || phone || tg;
    },
    message: function (v) { return v.length >= 10; }
  };
  var tried = false;
  function check(name) {
    var el = form.elements[name];
    var ok = rules[name](el.value.trim());
    el.classList.toggle('invalid', !ok);
    el.setAttribute('aria-invalid', String(!ok));
    document.getElementById('err-' + name).textContent = ok ? '' : I18N[name];
    return ok;
  }
  function checkAll() {
    var first = null;
    Object.keys(rules).forEach(function (n) { if (!check(n) && !first) first = form.elements[n]; });
    return first;
  }
  Object.keys(rules).forEach(function (n) {
    var el = form.elements[n];
    el.addEventListener('input', function () { if (tried || el.classList.contains('invalid')) check(n); });
    el.addEventListener('blur', function () { if (el.value.trim()) check(n); });
  });

  if (dialog) {
    dialog.querySelector('[data-close]').addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
  }
  function showOk() {
    if (dialog && dialog.showModal) { dialog.showModal(); dialog.querySelector('[data-close]').focus(); }
    else { status.style.color = '#C6F432'; status.textContent = dialog ? dialog.querySelector('p').textContent : 'OK'; }
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    tried = true;
    status.textContent = '';
    var bad = checkAll();
    if (bad) { bad.focus(); return; }
    var data = new FormData(form);
    if (!data.get('cf-turnstile-response')) {
      status.style.color = '#FF8A8A'; status.textContent = I18N.captcha; return;
    }
    var btn = form.querySelector('button[type=submit]');
    var label = btn.textContent;
    btn.disabled = true; btn.style.opacity = '.7'; btn.textContent = I18N.sending;
    data.append('lang', lang);
    fetch('/api/lead', { method: 'POST', body: data })
      .then(function (r) { return r.json().then(function (j) { return r.ok && j.ok; }); })
      .then(function (ok) {
        if (!ok) throw new Error();
        form.reset(); tried = false;
        Object.keys(rules).forEach(function (n) { form.elements[n].classList.remove('invalid'); });
        showOk();
      })
      .catch(function () { status.style.color = '#FF8A8A'; status.textContent = I18N.err; })
      .finally(function () {
        btn.disabled = false; btn.style.opacity = ''; btn.textContent = label;
        if (window.turnstile) window.turnstile.reset();
      });
  });
})();
