// Kenarlardaki kartlar kaydırdıkça ortaya toplanır; arkada 3D cisimler (three.js, CDN) süzülür.
(() => {
  const section = document.querySelector('.gather');
  if (!section) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const scroll = () => {
    const p = reduce ? 1 : (innerHeight - section.getBoundingClientRect().top) / (innerHeight * .95);
    section.style.setProperty('--p', Math.min(1, Math.max(0, p)).toFixed(3));
  };
  addEventListener('scroll', scroll, { passive: true });
  addEventListener('resize', scroll);
  scroll();

  const start = async () => {
    const cdn = 'https://cdn.jsdelivr.net/npm/three@0.170.0';
    const [THREE, { RoomEnvironment }] = await Promise.all([
      import(`${cdn}/+esm`),
      import(`${cdn}/examples/jsm/environments/RoomEnvironment.js/+esm`),
    ]);
    const canvas = section.querySelector('canvas');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
    const camera = new THREE.PerspectiveCamera(35, 1, .1, 100);
    camera.position.z = 18;

    const bar = new THREE.CapsuleGeometry(.36, 1.6, 8, 24);
    const colors = [0x2f7a60, 0xebcc8d, 0xfaf7e9, 0x0c1f19];
    const items = Array.from({ length: 22 }, (_, i) => {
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
        a.speed.addScaledVector(a.jack.position, -.0009); // merkeze çekim
        for (const b of items) {
          if (a === b) continue;
          const d = push.subVectors(a.jack.position, b.jack.position).length();
          if (d < 2.5) a.speed.addScaledVector(push.normalize(), (2.5 - d) * .006);
        }
        const d = push.subVectors(a.jack.position, pointer).setZ(0).length();
        if (d < 4.5) a.speed.addScaledVector(push.normalize(), (4.5 - d) * .012);
        a.speed.multiplyScalar(.93);
        a.jack.position.add(a.speed);
        a.jack.rotation.x += .003 + a.speed.length() * .2;
        a.jack.rotation.y += .004;
      }
    };
    let visible = false;
    const frame = () => {
      if (!visible) return;
      if (!reduce && !document.body.classList.contains('motion-paused')) step();
      renderer.render(scene, camera);
    };
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = section;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(section);
    resize();
    if (reduce) for (let i = 0; i < 200; i++) step();
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(section);
    renderer.setAnimationLoop(frame);
  };
  // 3D yalnız bölüme yaklaşınca yüklenir; ağ ya da WebGL yoksa kartlar tek başına kalır.
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    start().catch((error) => console.warn('3D yüklenemedi:', error));
  }, { rootMargin: '600px' });
  near.observe(section);
})();
