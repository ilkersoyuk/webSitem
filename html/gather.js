// Kenarlardaki kartlar kaydırdıkça ortaya toplanır; arkada 3D cisimler (three.js, CDN) süzülür.
(() => {
  const section = document.querySelector('.gather');
  if (!section) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const scroll = () => {
    const p = reduce ? 1 : (innerHeight - section.getBoundingClientRect().top) / (innerHeight * .7);
    section.style.setProperty('--p', Math.min(1, Math.max(0, p)).toFixed(3));
  };
  addEventListener('scroll', scroll, { passive: true });
  addEventListener('resize', scroll);
  scroll();

  // WebGL yoksa three.js hiç indirilmez; bölümün düz arka planı kalır.
  const webglSupported = () => {
    try {
      const context = document.createElement('canvas').getContext('webgl2');
      context?.getExtension('WEBGL_lose_context')?.loseContext();
      return Boolean(context);
    } catch {
      return false;
    }
  };
  if (!webglSupported()) return;

  const start = async () => {
    const cdn = 'https://cdn.jsdelivr.net/npm/three@0.170.0';
    const [THREE, { RoomEnvironment }] = await Promise.all([
      import(`${cdn}/+esm`),
      import(`${cdn}/examples/jsm/environments/RoomEnvironment.js/+esm`),
    ]);
    const canvas = section.querySelector('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
    const camera = new THREE.PerspectiveCamera(35, 1, .1, 100);
    camera.position.z = 18;

    const bar = new THREE.CapsuleGeometry(.36, 1.6, 6, 16);
    const colors = [0x2f7a60, 0xebcc8d, 0xfaf7e9, 0x0c1f19];
    const total = innerWidth < 700 ? 10 : 20;
    const items = Array.from({ length: total }, (_, i) => {
      const material = new THREE.MeshPhysicalMaterial({ color: colors[i % 4], roughness: .2, metalness: i % 4 === 1 ? .7 : .1, clearcoat: 1 });
      const jack = new THREE.Group();
      for (const [x, z] of [[0, 0], [0, Math.PI / 2], [Math.PI / 2, 0]]) {
        const mesh = new THREE.Mesh(bar, material);
        mesh.rotation.set(x, 0, z);
        jack.add(mesh);
      }
      jack.position.set((Math.random() - .5) * 26, (Math.random() - .5) * 16, (Math.random() - .5) * 6);
      jack.rotation.set(Math.random() * 6, Math.random() * 6, 0);
      scene.add(jack);
      return { jack, speed: new THREE.Vector3() };
    });

    const pointer = new THREE.Vector3(99, 99, 0);
    section.addEventListener('pointermove', (e) => {
      const box = canvas.getBoundingClientRect();
      const h = Math.tan(camera.fov * Math.PI / 360) * camera.position.z;
      pointer.set(((e.clientX - box.left) / box.width * 2 - 1) * h * camera.aspect, (1 - (e.clientY - box.top) / box.height * 2) * h, 0);
    });
    section.addEventListener('pointerleave', () => pointer.set(99, 99, 0));

    const push = new THREE.Vector3();
    const step = () => {
      for (const a of items) {
        a.speed.addScaledVector(a.jack.position, -.0007); // merkeze çekim
        for (const b of items) {
          if (a === b) continue;
          const d = push.subVectors(a.jack.position, b.jack.position).length();
          if (d < 2.5) a.speed.addScaledVector(push.normalize(), (2.5 - d) * .005);
        }
        const d = push.subVectors(a.jack.position, pointer).setZ(0).length();
        if (d < 4.5) a.speed.addScaledVector(push.normalize(), (4.5 - d) * .01);
        a.speed.multiplyScalar(.93);
        a.jack.position.add(a.speed);
        a.jack.rotation.x += .002 + a.speed.length() * .2;
        a.jack.rotation.y += .003;
      }
    };

    // Fizik 60 adım/sn sabit: 120 Hz ekranda da aynı hız.
    let previous = 0, pending = 0;
    const frame = (now) => {
      pending = Math.min(pending + (previous ? now - previous : 16.7), 100);
      previous = now;
      while (pending >= 16.6) { step(); pending -= 16.667; }
      renderer.render(scene, camera);
    };
    let visible = false;
    const stopped = () => reduce || document.body.classList.contains('motion-paused');
    const sync = () => {
      previous = 0;
      const run = visible && !stopped();
      renderer.setAnimationLoop(run ? frame : null);
      if (visible && !run) renderer.render(scene, camera);
    };
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = section;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    if (stopped()) for (let i = 0; i < 200; i++) step();
    new ResizeObserver(resize).observe(section);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(section);
    document.addEventListener('motionchange', sync);
  };

  // 3D yalnız bölüme yaklaşınca yüklenir.
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    start().catch((error) => console.warn('3D yüklenemedi:', error));
  }, { rootMargin: '600px' });
  near.observe(section);
})();
