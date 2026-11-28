// Noctune's scroll story: the album sleeves and the CD in real 3D over the halftone city.
// Six chapters over the #story section; day turns to the blue night half-way.
// Lighter path (phones, reduced motion, no WebGL): flat CSS sleeves driven by the same timeline.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const story = document.getElementById('story');
const stage = document.getElementById('stage3d');

// ---------------------------------------------------------------- shared
const ALBUMS = [
  { t: 'Ember Dragon', a: 'Kowloon Static', bg: '#ece6cf', ink: '#d1352b', mark: 'sun' },
  { t: 'Blue Hour', a: 'Sora Tapes', bg: '#163a8a', ink: '#ece6cf', mark: 'rings' },
  { t: 'Slow Burn', a: 'Moss Diner', bg: '#3b4a24', ink: '#c9d66a', mark: 'bars' },
  { t: 'Red Line', a: 'Overpass', bg: '#141414', ink: '#e8483b', mark: 'line' },
  { t: 'Rust Static', a: 'Halftone Club', bg: '#b4572d', ink: '#141210', mark: 'dots' },
  { t: 'Cream Signal', a: 'Low Battery', bg: '#e3d6b2', ink: '#1f3b6e', mark: 'wave' },
];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mix = (a, b, t) => a + (b - a) * t;

/** A printed sleeve, drawn once into a canvas. */
function coverCanvas(al, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = al.bg;
  g.fillRect(0, 0, size, size);
  g.fillStyle = al.ink;
  g.strokeStyle = al.ink;
  const s = size;
  if (al.mark === 'sun') {
    g.beginPath(); g.arc(s * 0.5, s * 0.46, s * 0.24, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 9; i++) g.fillRect(s * 0.12, s * (0.72 + i * 0.02), s * 0.76, s * 0.008);
  } else if (al.mark === 'rings') {
    g.lineWidth = s * 0.018;
    for (let r = 0.08; r < 0.5; r += 0.06) { g.beginPath(); g.arc(s * 0.62, s * 0.4, s * r, 0, Math.PI * 2); g.stroke(); }
  } else if (al.mark === 'bars') {
    for (let i = 0; i < 7; i++) g.fillRect(s * (0.12 + i * 0.11), s * (0.62 - Math.abs(Math.sin(i * 1.3)) * 0.4), s * 0.07, s * 0.6);
  } else if (al.mark === 'line') {
    g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(s * 0.08, s * 0.78); g.lineTo(s * 0.55, s * 0.3); g.lineTo(s * 0.92, s * 0.3); g.stroke();
  } else if (al.mark === 'dots') {
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) { const r = (Math.sin(x * 0.6) + Math.cos(y * 0.5) + 2) * s * 0.006; g.beginPath(); g.arc(s * (0.08 + x * 0.077), s * (0.08 + y * 0.06), r, 0, Math.PI * 2); g.fill(); }
  } else {
    g.lineWidth = s * 0.02;
    for (let k = 0; k < 5; k++) { g.beginPath(); for (let x = 0; x <= s; x += 8) g.lineTo(x, s * (0.3 + k * 0.08) + Math.sin(x / s * 9 + k) * s * 0.04); g.stroke(); }
  }
  g.font = `600 ${s * 0.1}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  g.textBaseline = 'alphabetic';
  g.fillText(al.t.toUpperCase(), s * 0.07, s * 0.92);
  g.globalAlpha = 0.75;
  g.font = `500 ${s * 0.035}px "IBM Plex Mono", monospace`;
  g.fillText(al.a.toUpperCase(), s * 0.07, s * 0.96);
  g.globalAlpha = 1;
  // printed paper: a fine grain
  const img = g.getImageData(0, 0, s, s);
  for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 18; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return c;
}

/** The pressed side of the CD: silver, rainbow sheen, grooves, a printed label ring. */
function discCanvas(size = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const m = size / 2;
  const base = g.createRadialGradient(m, m, size * 0.05, m, m, m);
  base.addColorStop(0, '#d9dbe0'); base.addColorStop(0.5, '#aeb3bb'); base.addColorStop(1, '#e6e8ec');
  g.fillStyle = base; g.beginPath(); g.arc(m, m, m, 0, Math.PI * 2); g.fill();
  const sheen = g.createConicGradient(0, m, m);
  ['#ff6b6b', '#ffd36b', '#7bff9a', '#6bd8ff', '#b06bff', '#ff6bd5', '#ff6b6b'].forEach((col, i, a) => sheen.addColorStop(i / (a.length - 1), col));
  g.globalAlpha = 0.28; g.fillStyle = sheen; g.beginPath(); g.arc(m, m, m * 0.98, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
  for (let r = m * 0.34; r < m * 0.98; r += 3) { g.beginPath(); g.arc(m, m, r, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = '#ece6cf'; g.beginPath(); g.arc(m, m, m * 0.33, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#0b0d09'; g.font = `600 ${size * 0.05}px "Barlow Condensed", sans-serif`; g.textAlign = 'center';
  g.fillText('NOCTUNE', m, m - m * 0.16);
  g.font = `500 ${size * 0.018}px "IBM Plex Mono", monospace`; g.fillText('SIDE A · 33⅓', m, m + m * 0.22);
  return c;
}

// The timeline: one state per chapter boundary (6 chapters → 6 keyframes at 0, .2 … 1).
const KEYS = [
  // 0 hero: text left, stack right
  { x: 2.2, y: -0.15, z: 0, sz: 1, ry: -0.55, rx: 0.12, pull: 0, out: 0, free: 0, fan: 0, night: 0, cam: 7.6, dx: 0, dy: 0, dz: 0, glow: 0, gather: 0 },
  // 1 the disc slides out: text right, stack left, disc sliding toward the middle
  { x: -2.3, y: -0.1, z: 0, sz: 1, ry: 0.42, rx: 0.08, pull: 0.7, out: 1, free: 0, fan: 0, night: 0, cam: 7.2, dx: 0, dy: 0, dz: 0, glow: 0, gather: 0 },
  // 2 library: text low and centred, the fan high
  { x: 0, y: 1.25, z: -0.6, sz: 0.85, ry: 0, rx: 0.06, pull: 0, out: 1, free: 1, fan: 1, night: 0.05, cam: 9.2, dx: 0, dy: 1.15, dz: 1.2, glow: 0, gather: 0 },
  // 3 night: big lyrics centred, sleeves far back and high, disc at the right edge
  { x: 0, y: 2.3, z: -4, sz: 0.8, ry: 0, rx: 0.15, pull: 0, out: 1, free: 1, fan: 0.9, night: 1, cam: 7, dx: 3.3, dy: 0.2, dz: 0.4, glow: 0.35, gather: 0 },
  // 4 videos: text left, glowing disc right, sleeves above
  { x: 0.8, y: 2.4, z: -3, sz: 0.8, ry: -0.15, rx: 0.12, pull: 0, out: 1, free: 1, fan: 0.55, night: 1, cam: 6.8, dx: 2.15, dy: -0.15, dz: 1.4, glow: 1, gather: 0 },
  // 5 download: words up top, the stack settled below them
  { x: 0, y: -1.75, z: 0, sz: 0.62, ry: -0.3, rx: 0.2, pull: 0.45, out: 0.55, free: 0, fan: 0, night: 1, cam: 7.6, dx: 0, dy: 0, dz: 0, glow: 0.4, gather: 0 },
];
function stateAt(p) {
  const f = clamp(p) * (KEYS.length - 1);
  const i = Math.min(KEYS.length - 2, Math.floor(f));
  const t = ease(f - i);
  const a = KEYS[i], b = KEYS[i + 1];
  const o = {};
  for (const k of Object.keys(a)) o[k] = mix(a[k], b[k], t);
  return o;
}

function progress() {
  const r = story.getBoundingClientRect();
  const total = r.height - innerHeight;
  return total > 0 ? clamp(-r.top / total) : 0;
}

/** Page colours follow the night: CSS variables on the story. */
function paint(night, p) {
  story.style.setProperty('--night', night.toFixed(3));
  story.style.setProperty('--p', p.toFixed(4));
  const ch = Math.min(5, Math.floor(p * 6 + 0.0001));
  story.dataset.chapter = String(ch);
  // karaoke chapter: words light up with scroll
  const words = story.querySelectorAll('[data-karaoke] span');
  const local = clamp((p - 3 / 6) * 6 * 1.25);
  words.forEach((w, i) => w.classList.toggle('on', i / words.length < local));
}

function start() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = matchMedia('(max-width: 720px)').matches;
  const weak = (navigator.deviceMemory && navigator.deviceMemory < 4) || navigator.connection?.saveData;
  let gl = null;
  if (!reduce && !small && !weak) {
    try {
      const probe = document.createElement('canvas');
      gl = probe.getContext('webgl2') || probe.getContext('webgl');
    } catch { gl = null; }
  }
  if (gl) startWebGL();
  else startLite(reduce);
}

// ---------------------------------------------------------------- WebGL
function startWebGL() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  stage.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  let dpr = Math.min(devicePixelRatio, 1.75);
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;

  // halftone city backdrop (screen-space dots over a procedural skyline)
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: { uNight: { value: 0 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uShift: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
      fragmentShader: `
        precision highp float;
        varying vec2 vUv; uniform float uNight, uTime, uShift; uniform vec2 uRes;
        float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
        float skyline(vec2 uv){
          float x = uv.x * 18.0 + uShift * 3.0; float col = floor(x);
          float h = 0.18 + hash(col) * 0.42 + hash(col*3.1) * 0.12;
          float b = step(uv.y, h);
          // windows
          vec2 w = fract(vec2(x * 3.0, uv.y * 40.0));
          float win = step(0.45, w.x) * step(w.x, 0.85) * step(0.35, w.y) * step(w.y, 0.75) * step(0.62, hash(floor(x*3.0) + floor(uv.y*40.0)*17.0));
          return b * (1.0 - win * 0.85);
        }
        void main(){
          vec2 uv = vUv;
          float sky = mix(0.92 - uv.y * 0.25, 0.12 + uv.y * 0.18, uNight);
          float city = skyline(uv * vec2(1.0, 1.1) + vec2(0.0, 0.02));
          float tone = mix(sky, mix(0.18, 0.05, uNight), city);
          // halftone: dot radius from tone
          float cell = 7.0;
          vec2 g = gl_FragCoord.xy / cell;
          vec2 f = fract(g) - 0.5;
          float r = sqrt(clamp(1.0 - tone, 0.0, 1.0)) * 0.62;
          float dotm = 1.0 - smoothstep(r - 0.08, r + 0.08, length(f));
          vec3 paper = mix(vec3(0.925, 0.902, 0.812), vec3(0.03, 0.055, 0.14), uNight);
          vec3 ink = mix(vec3(0.17, 0.19, 0.12), vec3(0.09, 0.2, 0.42), uNight);
          vec3 col = mix(paper, ink, dotm * mix(0.55, 0.9, uNight));
          // at night the buildings go dark and a few windows glow
          float bx = uv.x * 18.0 + uShift * 3.0;
          vec2 wv = fract(vec2(bx * 3.0, uv.y * 1.1 * 40.0));
          float lit = step(uv.y * 1.1 + 0.02, 0.18 + hash(floor(bx)) * 0.42 + hash(floor(bx)*3.1) * 0.12)
                    * step(0.45, wv.x) * step(wv.x, 0.85) * step(0.35, wv.y) * step(wv.y, 0.75)
                    * step(0.8, hash(floor(bx*3.0) + floor(uv.y*1.1*40.0)*17.0));
          col = mix(col, mix(col * 0.55, col, 1.0 - uNight), city);
          col += vec3(1.0, 0.78, 0.4) * lit * uNight * 0.55;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -1;
  scene.add(backdrop);

  // lights: warm key by day, cool cyan rim at night
  const key = new THREE.DirectionalLight(0xfff2d8, 2.2);
  key.position.set(-3, 4, 6);
  const rim = new THREE.DirectionalLight(0x59d8ff, 0);
  rim.position.set(4, 1, -3);
  scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.35));

  // sleeves
  const root = new THREE.Group();
  scene.add(root);
  const edge = new THREE.MeshStandardMaterial({ color: 0x1b1b17, roughness: 0.8 });
  const back = new THREE.MeshStandardMaterial({ color: 0x2a2a24, roughness: 0.9 });
  const sleeves = ALBUMS.map((al, i) => {
    const tex = new THREE.CanvasTexture(coverCanvas(al));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const front = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.035), [edge, edge, edge, edge, front, back]);
    m.userData.i = i;
    root.add(m);
    return m;
  });

  // the disc: printed face (ring with a hole) + thin edge
  const discTex = new THREE.CanvasTexture(discCanvas());
  discTex.colorSpace = THREE.SRGBColorSpace;
  discTex.anisotropy = 8;
  const discMat = new THREE.MeshStandardMaterial({ map: discTex, metalness: 0.45, roughness: 0.32, envMapIntensity: 0.55, side: THREE.DoubleSide, emissive: new THREE.Color(0x46d4ff), emissiveIntensity: 0 });
  const disc = new THREE.Group();
  const face = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.92, 96, 1), discMat);
  // RingGeometry UVs span the full square: map the texture onto it
  const uv = face.geometry.attributes.uv;
  const pos = face.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 1.84 + 0.5, pos.getY(i) / 1.84 + 0.5);
  disc.add(face);
  disc.add(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.012, 96, 1, true).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xcfd3da, metalness: 1, roughness: 0.3 })));
  scene.add(disc);

  // layout
  let w = 0, h = 0;
  const resize = () => {
    w = stage.clientWidth; h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    backdrop.material.uniforms.uRes.value.set(w, h);
  };
  resize();
  addEventListener('resize', resize);

  // mouse tilt
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', (e) => { mouse.tx = (e.clientX / innerWidth - 0.5) * 2; mouse.ty = (e.clientY / innerHeight - 0.5) * 2; });

  // only render while the story is on screen and the tab visible
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }, { rootMargin: '100px' }).observe(story);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });

  let raf = 0, last = performance.now(), slow = 0, spin = 0;
  const n = sleeves.length;
  const tmp = new THREE.Vector3();
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // keep it smooth on weaker GPUs: lower the resolution if frames run long
    if (dt > 0.024) { if (++slow > 40 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); resize(); slow = 0; } } else slow = Math.max(0, slow - 1);

    const p = progress();
    const s = stateAt(p);
    paint(s.night, p);
    mouse.x += (mouse.tx - mouse.x) * 0.06;
    mouse.y += (mouse.ty - mouse.y) * 0.06;

    camera.position.set(mouse.x * 0.35, -mouse.y * 0.2, s.cam);
    camera.lookAt(0, 0, 0);
    // the whole stage slides left on narrow-but-not-phone screens so text keeps room
    const narrow = w < 1000 ? 0.55 : 1;
    root.position.set(s.x * narrow, s.y, s.z);
    root.scale.setScalar(s.sz);
    root.rotation.set(s.rx + mouse.y * 0.05, s.ry + mouse.x * 0.12, 0);

    sleeves.forEach((m, i) => {
      // stacked like the app: each behind a little higher and smaller
      const stackPos = tmp.set(0, i * 0.24, -i * 0.16);
      const stackScale = 1 - i * 0.09;
      const mid = (n - 1) / 2;
      const fx = (i - mid) * 1.75, fy = -Math.abs(i - mid) * 0.18, fz = -Math.abs(i - mid) * 0.45;
      m.position.set(mix(stackPos.x, fx, s.fan), mix(stackPos.y, fy, s.fan) * (1 - s.gather * 0.4), mix(stackPos.z, fz, s.fan) + (i === 0 ? s.pull * 0.6 : 0));
      m.rotation.set(0, mix(0, -(i - mid) * 0.22, s.fan), mix(0, (i - mid) * 0.03, s.fan));
      const sc = mix(stackScale, 0.92, s.fan);
      m.scale.setScalar(sc);
    });

    // disc: attached to the front sleeve (sliding out to the right), or free in the scene
    spin += dt * mix(0.6, 2.6, Math.min(1, s.out + s.free));
    const front = sleeves[0];
    front.updateMatrixWorld();
    const attached = new THREE.Vector3(mix(0, 1.25, s.out), 0, -0.05).applyMatrix4(front.matrixWorld);
    const free = new THREE.Vector3(s.dx * narrow, s.dy, s.dz);
    disc.position.lerpVectors(attached, free, s.free);
    disc.quaternion.copy(new THREE.Quaternion().setFromEuler(new THREE.Euler(root.rotation.x * (1 - s.free) + mix(0, -0.35, s.free), root.rotation.y * (1 - s.free) + mouse.x * 0.2, spin)));
    disc.scale.setScalar(mix(s.sz, 1, s.free));
    discMat.emissiveIntensity = s.glow * 0.55;

    rim.intensity = s.night * 3.2;
    key.intensity = mix(2.2, 0.9, s.night);
    key.color.setHSL(mix(0.1, 0.6, s.night), mix(0.6, 0.4, s.night), 0.85);
    backdrop.material.uniforms.uNight.value = s.night;
    backdrop.material.uniforms.uShift.value = p;
    backdrop.material.uniforms.uTime.value = now / 1000;
    renderer.render(scene, camera);
    loop();
  }
  function loop() { if (!raf) raf = requestAnimationFrame(frame); }
  // wait for the display font so covers print with it
  (document.fonts?.ready ?? Promise.resolve()).then(() => {
    sleeves.forEach((m, i) => { const t = new THREE.CanvasTexture(coverCanvas(ALBUMS[i])); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m.material[4].map = t; m.material[4].needsUpdate = true; });
    const dt2 = new THREE.CanvasTexture(discCanvas()); dt2.colorSpace = THREE.SRGBColorSpace; discMat.map = dt2; discMat.needsUpdate = true;
  });
  stage.classList.add('ready');
  loop();
}

// ---------------------------------------------------------------- lite
function startLite(reduce) {
  stage.classList.add('lite', 'ready');
  const wrap = document.createElement('div');
  wrap.className = 'lite-stack';
  wrap.setAttribute('aria-hidden', 'true');
  const cards = ALBUMS.slice(0, 4).map((al) => {
    const d = document.createElement('div');
    d.className = 'lite-sleeve';
    d.style.backgroundImage = `url(${coverCanvas(al, 320).toDataURL('image/jpeg', 0.85)})`;
    wrap.appendChild(d);
    return d;
  });
  const disc = document.createElement('div');
  disc.className = 'lite-disc';
  disc.style.backgroundImage = `url(${discCanvas(512).toDataURL()})`;
  wrap.prepend(disc);
  stage.appendChild(wrap);
  const draw = () => {
    const p = progress();
    const s = stateAt(p);
    paint(s.night, p);
    const mid = (cards.length - 1) / 2;
    cards.forEach((c, i) => {
      const x = mix(i * 8, (i - mid) * 62, s.fan), y = mix(-i * 18, Math.abs(i - mid) * 8, s.fan);
      c.style.transform = `translate(${x}%, ${y}%) rotate(${mix(0, (i - mid) * 6, s.fan)}deg) scale(${mix(1 - i * 0.08, 0.8, s.fan)})`;
      c.style.zIndex = String(10 - i);
    });
    disc.style.zIndex = s.free > 0.5 ? '20' : '1';
    disc.style.transform = `translate(${mix(mix(0, 45, s.out), s.dx * 30, s.free)}%, ${mix(0, s.dy * 30 + 20, s.free)}%) rotate(${reduce ? 0 : p * 900}deg)`;
    wrap.style.transform = `translateX(${s.x * 9}%)`;
  };
  draw();
  addEventListener('scroll', () => requestAnimationFrame(draw), { passive: true });
  addEventListener('resize', draw);
}

if (story && stage) start();
