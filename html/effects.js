// Ana sayfa efektleri: canlı hero, kaydırınca belirme, 3D kart eğimi.
(() => {
  const hero = document.querySelector('.hero');
  const canvas = hero?.querySelector('canvas');
  const toggle = document.querySelector('.motion-toggle');
  if (!canvas || !toggle) return;

  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let stored = null;
  try { stored = localStorage.getItem('motionPaused'); } catch { /* depolama kapalı olabilir */ }
  let paused = stored === null ? reduce : stored === 'true';
  let visible = true, frame = 0, width = 0, height = 0, last = 0;
  const pointer = { x: -999, y: -999 };
  const random = (min, max) => min + Math.random() * (max - min);
  const lights = Array.from({ length: 32 }, () => ({ x: Math.random(), y: Math.random(), r: random(.8, 2.4), speed: random(.005, .016), phase: random(0, 6.28) }));
  const mists = Array.from({ length: 5 }, (_, i) => ({ x: i / 5, y: random(.55, .95), r: random(.18, .34), speed: random(.003, .008) }));

  const resize = () => {
    const dpr = Math.min(devicePixelRatio, 1.5);
    width = hero.clientWidth;
    height = hero.clientHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const draw = (now) => {
    const dt = Math.min((now - last) / 1000, .05) || 0;
    last = now;
    const t = now / 1000;
    ctx.clearRect(0, 0, width, height);

    for (const m of mists) {
      m.x = (m.x + m.speed * dt) % 1.4;
      const x = (m.x - .2) * width, y = m.y * height, r = m.r * width;
      const fog = ctx.createRadialGradient(x, y, 0, x, y, r);
      fog.addColorStop(0, 'rgba(226,240,232,.11)');
      fog.addColorStop(1, 'rgba(226,240,232,0)');
      ctx.fillStyle = fog;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    ctx.shadowColor = '#ffd98a';
    ctx.shadowBlur = 10;
    for (const l of lights) {
      l.y = (l.y - l.speed * dt + 1) % 1;
      const x = l.x * width + Math.sin(t * .4 + l.phase) * 16, y = l.y * height;
      const dx = x - pointer.x, dy = y - pointer.y, d = Math.hypot(dx, dy) || 1;
      const push = Math.max(0, 120 - d) / d * .5; // ışıklar imleçten kaçar
      ctx.globalAlpha = .3 + .5 * Math.abs(Math.sin(t * .9 + l.phase));
      ctx.fillStyle = '#ffe3a3';
      ctx.beginPath();
      ctx.arc(x + dx * push, y + dy * push, l.r, 0, 6.29);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    if (!paused && visible) frame = requestAnimationFrame(draw);
  };

  const update = () => {
    cancelAnimationFrame(frame);
    document.body.classList.toggle('motion-paused', paused);
    toggle.textContent = paused ? 'Hareketi başlat' : 'Hareketi durdur';
    last = performance.now();
    frame = requestAnimationFrame(draw);
    document.dispatchEvent(new CustomEvent('motionchange'));
  };

  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('motionPaused', String(paused)); } catch { /* yoksay */ }
    update();
  });
  new ResizeObserver(() => { resize(); update(); }).observe(hero);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(hero);
  update();

  hero.addEventListener('pointermove', (e) => {
    const box = hero.getBoundingClientRect();
    pointer.x = e.clientX - box.left;
    pointer.y = e.clientY - box.top;
    if (paused) return;
    hero.style.setProperty('--px', (pointer.x / box.width - .5).toFixed(3));
    hero.style.setProperty('--py', (pointer.y / box.height - .5).toFixed(3));
  });
  hero.addEventListener('pointerleave', () => { pointer.x = pointer.y = -999; });

  if (reduce) return;

  const reveal = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-in');
      reveal.unobserve(entry.target);
    }
  }, { threshold: .15 });
  for (const el of document.querySelectorAll('.home-about > *, .section-heading, .project-card, .skill-group')) {
    el.classList.add('reveal');
    reveal.observe(el);
  }

  for (const card of document.querySelectorAll('.project-card')) {
    card.addEventListener('pointermove', (e) => {
      if (paused || e.pointerType !== 'mouse') return;
      const box = card.getBoundingClientRect();
      const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
      card.style.transform = `perspective(900px) rotateX(${(.5 - y) * 5}deg) rotateY(${(x - .5) * 5}deg)`;
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  }
})();
