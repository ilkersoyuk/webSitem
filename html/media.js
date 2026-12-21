// Videolar yalnız ekrandayken yüklenip oynar; tek düğmeyle durur, tercih hatırlanır.
(() => {
  const videos = document.querySelectorAll('video[data-loop]');
  const toggle = document.querySelector('.video-toggle');
  if (!videos.length || !toggle) return;
  let stored = null;
  try { stored = localStorage.getItem('motionPaused'); } catch { /* depolama kapalı olabilir */ }
  let paused = stored === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : stored === 'true';
  const visible = new Set();
  const update = () => {
    for (const v of videos) {
      if (!paused && visible.has(v)) v.play().catch(() => {});
      else v.pause();
    }
    document.body.classList.toggle('motion-paused', paused);
    toggle.textContent = paused ? 'Videoları başlat' : 'Videoları durdur';
  };
  const observer = new IntersectionObserver((entries) => {
    for (const e of entries) visible[e.isIntersecting ? 'add' : 'delete'](e.target);
    update();
  });
  videos.forEach((v) => observer.observe(v));
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('motionPaused', String(paused)); } catch { /* yoksay */ }
    update();
  });
  update();
})();
