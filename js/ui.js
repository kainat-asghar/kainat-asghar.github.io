/* DOM-side motion: reveals, split text, counters, scramble, nav, status bar,
   debug toggle. Works on its own even when WebGL is unavailable. */
(() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- theme: restore scroll after a light/dark switch ---------- */
  try {
    const y = sessionStorage.getItem('kd-theme-swap');
    if (y !== null) {
      sessionStorage.removeItem('kd-theme-swap');
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      document.documentElement.style.scrollBehavior = 'auto';
      scrollTo(0, +y || 0);
      requestAnimationFrame(() => { document.documentElement.style.scrollBehavior = ''; });
    }
  } catch { /* private mode */ }

  /* ---------- split headings into characters ---------- */
  document.querySelectorAll('[data-split]').forEach((el) => {
    const text = el.textContent.trim();
    el.setAttribute('aria-label', text);
    el.textContent = '';
    let i = 0;
    text.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) { el.appendChild(document.createTextNode(' ')); return; }
      const w = document.createElement('span');
      w.className = 'w';
      w.setAttribute('aria-hidden', 'true');
      for (const ch of part) {
        const s = document.createElement('span');
        s.className = 'ch';
        s.style.setProperty('--i', i++);
        s.textContent = ch;
        w.appendChild(s);
      }
      el.appendChild(w);
    });
  });

  /* ---------- counters ---------- */
  function countUp(el) {
    const raw = el.dataset.count;
    const target = parseFloat(raw);
    const dec = (raw.split('.')[1] || '').length;
    const suffix = el.dataset.suffix || '';
    const fmt = (v) => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suffix;
    if (reduced || target === 0) { el.textContent = fmt(target); return; }
    const t0 = performance.now();
    const dur = 1400;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      if (p < 0.85) window.kdSound?.play?.('count', 1 - p);
      el.textContent = fmt(target * (1 - Math.pow(1 - p, 4)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------- scramble / decode ---------- */
  const GLYPHS = '!<>-_\\/[]{}=+*^?#01';
  function scramble(el) {
    const final = el.dataset.text || el.textContent;
    el.dataset.text = final;
    if (reduced) { el.textContent = final; return; }
    let frame = 0;
    const end = final.length * 1.2 + 10;
    const tick = () => {
      let out = '';
      for (let i = 0; i < final.length; i++) {
        const c = final[i];
        out += frame >= i * 1.2 + 6 || c === ' ' ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (frame % 2 === 0) window.kdSound?.play?.('type', 0.8);
      if (++frame <= end) requestAnimationFrame(tick);
      else el.textContent = final;
    };
    tick();
  }

  /* ---------- reveal observer ---------- */
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target;
      el.classList.add('in');
      if (el.matches('.panel, .card, .two-col > div, .components')) window.kdSound?.play?.('reveal', 0.9);
      if (el.hasAttribute('data-count')) countUp(el);
      if (el.hasAttribute('data-scramble')) scramble(el);
      io.unobserve(el);
    }
  }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.reveal, [data-split], [data-count], [data-scramble]').forEach((el) => io.observe(el));

  /* ---------- status bar + nav highlight ---------- */
  const named = [...document.querySelectorAll('[data-name]')];
  const pad = (n) => String(n).padStart(2, '0');
  const idxEl = document.getElementById('status-idx');
  const nameEl = document.getElementById('status-name');
  document.getElementById('status-total').textContent = pad(named.length);
  const navMap = { work: ['work', 'knockdown', 'tower-defence', 'traffic'], research: ['research', 'fourierlearn', 'fl', 'neuroscan'], about: ['about', 'experience', 'offclock'], contact: ['contact'] };
  const navLinks = [...document.querySelectorAll('.nav-links a')];
  const sectionIO = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const i = named.indexOf(e.target);
      idxEl.textContent = pad(i + 1);
      nameEl.textContent = e.target.dataset.name;
      const id = e.target.id;
      navLinks.forEach((a) => {
        const key = a.getAttribute('href').slice(1);
        a.classList.toggle('active', (navMap[key] || []).includes(id));
      });
    }
  }, { rootMargin: '-50% 0px -50% 0px' });
  named.forEach((el) => sectionIO.observe(el));

  /* ---------- scroll progress ---------- */
  const bar = document.getElementById('progress-bar');
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.width = (max > 0 ? (scrollY / max) * 100 : 0) + '%';
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- debug toggle ---------- */
  const dbgBtn = document.getElementById('debug-toggle');
  function setDebug(on) {
    root.classList.toggle('debug', on);
    dbgBtn.setAttribute('aria-pressed', String(on));
    dispatchEvent(new CustomEvent('kd:debug', { detail: on }));
  }
  dbgBtn.addEventListener('click', () => setDebug(!root.classList.contains('debug')));
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(input|textarea|select)$/i.test(e.target.tagName)) return;
    if (e.key === 'd' || e.key === 'D') setDebug(!root.classList.contains('debug'));
  });

  /* ---------- copy email ---------- */
  const copyBtn = document.getElementById('copy-email');
  copyBtn.addEventListener('click', async () => {
    const email = copyBtn.dataset.email;
    const hint = copyBtn.querySelector('.hint');
    try {
      await navigator.clipboard.writeText(email);
      hint.textContent = 'copied ✓';
    } catch {
      location.href = 'mailto:' + email;
      return;
    }
    copyBtn.classList.add('copied');
    setTimeout(() => { hint.textContent = 'click to copy'; copyBtn.classList.remove('copied'); }, 1800);
  });

  /* ---------- sound (ASMR-style, off by default) ---------- */
  const sound = window.kdSound;
  const soundEls = document.querySelectorAll('[data-sound-toggle]');
  function syncSound(on) {
    root.classList.toggle('sound-on', on);
    soundEls.forEach((el) => {
      el.setAttribute('aria-pressed', String(on));
      const label = on ? el.dataset.on : el.dataset.off;
      if (label) (el.querySelector('.snd-lbl') || el).textContent = label;
    });
  }
  if (sound) {
    soundEls.forEach((el) => el.addEventListener('click', () => sound.toggle()));
    sound.onChange(syncSound);
    syncSound(sound.isOn());
    let lastHover = null;
    document.addEventListener('pointerover', (e) => {
      const el = e.target.closest('a, button, .card');
      if (el && el !== lastHover) sound.tick();
      lastHover = el;
    });
    document.addEventListener('click', (e) => { if (e.target.closest('a, button')) sound.pop(); });
  } else {
    soundEls.forEach((el) => { el.hidden = true; });
  }

  /* ---------- light / dark toggle ---------- */
  const themeBtn = document.getElementById('theme-toggle');
  const syncThemeLabel = () => themeBtn.setAttribute('aria-label', root.dataset.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  syncThemeLabel();
  themeBtn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem('kd-theme', next);
      sessionStorage.setItem('kd-theme-swap', String(Math.round(scrollY)));
    } catch { /* private mode: the switch still works, it just won't be remembered */ }
    const veil = document.createElement('div');
    veil.className = 'theme-veil';
    veil.style.background = next === 'dark' ? '#07080b' : '#f2f2ec';
    document.body.appendChild(veil);
    requestAnimationFrame(() => veil.classList.add('on'));
    // the 3D world bakes its colours when it is built, so rebuild it behind the veil
    setTimeout(() => location.reload(), reduced ? 0 : 320);
  });

  document.getElementById('year').textContent = new Date().getFullYear();

  /* ---------- loader ---------- */
  const done = () => root.classList.add('loaded');
  addEventListener('kd:ready', done, { once: true });
  setTimeout(done, 6000); // never trap the visitor behind the loader
})();
