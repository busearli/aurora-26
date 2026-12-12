// Aurora-26 · 3D sahne: Noel Baba'lı roket, oyuncaklı uzay, tamir sinematiği ve hediye ateşi.
import * as THREE from 'three';
import earthUrl from './assets/earth.jpg';

const C = {
  navy: 0x121f63, swirl: 0x8fa7e8, blue: 0x2346c9, blueDark: 0x17309a, red: 0xe2312b,
  pink: 0xf5a3bd, yellow: 0xf6d83d, green: 0x2f9e44, white: 0xffffff, skin: 0xffd9c2,
};
const GIFT_COLORS = [[C.red, C.green], [C.yellow, C.blue], [C.green, C.red], [C.pink, C.yellow], [C.blue, C.yellow], [C.white, C.red]];
const BOT_COLOR = { spark: C.yellow, patch: C.red, scout: C.green };

// modül → roket üzerindeki etiketli tamir kapağı (gövde ekseni boyunca x)
const PROFILE = [[0.0, -2.25], [0.62, -2.25], [0.82, -1.9], [0.95, -1.2], [1.0, -0.2], [0.95, 0.7], [0.8, 1.5], [0.55, 2.15], [0.25, 2.55], [0.0, 2.7]];
function radiusAt(x) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [r0, h0] = PROFILE[i - 1];
    const [r1, h1] = PROFILE[i];
    if (x >= h0 && x <= h1 && h1 > h0) return r0 + ((x - h0) / (h1 - h0)) * (r1 - r0);
  }
  return 0.8;
}
const HATCH_DEF = { power: [-0.7, 'GÜÇ'], life: [-0.12, 'HAVA'], attitude: [0.46, 'YÖN'], dock: [1.04, 'KİLİT'], comms: [1.6, 'TELSİZ'] };
const HATCH_Y = 0.42;
const ANCHORS = {};
const NORMALS = {};
const TANGENTS = {};
for (const [id, [x]] of Object.entries(HATCH_DEF)) {
  // gövde yüzeyine tam oturması için eğimi de hesaba katan normal
  const r = radiusAt(x);
  const slope = (radiusAt(x + 0.05) - radiusAt(x - 0.05)) / 0.1;
  const z = Math.sqrt(Math.max(0.01, r * r - HATCH_Y * HATCH_Y));
  const cy = HATCH_Y / r, cz = z / r;
  const n = new THREE.Vector3(-slope, cy, cz).normalize();
  NORMALS[id] = n;
  TANGENTS[id] = new THREE.Vector3(1, slope * cy, slope * cz).normalize();
  ANCHORS[id] = new THREE.Vector3(x, HATCH_Y, z).addScaledVector(n, 0.07);
}

// konuşma balonu (başlangıç filmi için)
function makeBubble(name, text, color) {
  const W = 1024, H = 330;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#121f63';
  g.beginPath(); g.roundRect(6, 6, W - 12, H - 70, 48); g.fill();
  g.beginPath(); g.moveTo(W / 2 - 40, H - 66); g.lineTo(W / 2, H - 6); g.lineTo(W / 2 + 40, H - 66); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.roundRect(16, 16, W - 32, H - 90, 40); g.fill();
  g.beginPath(); g.moveTo(W / 2 - 28, H - 76); g.lineTo(W / 2, H - 22); g.lineTo(W / 2 + 28, H - 76); g.fill();
  g.textAlign = 'left'; g.textBaseline = 'top';
  g.fillStyle = color;
  g.font = '700 48px Fredoka, Arial, sans-serif';
  g.fillText(name, 52, 36);
  g.fillStyle = '#121f63';
  g.font = '600 56px Fredoka, Arial, sans-serif';
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > W - 110 && line) { lines.push(line); line = w; } else line = t;
  }
  lines.push(line);
  lines.slice(0, 2).forEach((l, i) => g.fillText(l, 52, 100 + i * 66));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.renderOrder = 20;
  sp.userData.aspect = W / H;
  return sp;
}

function makeLabel(text) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 96;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(0.9, 0.34, 1);
  sp.renderOrder = 10;
  sp.userData.draw = (state) => {
    const g = cv.getContext('2d');
    g.clearRect(0, 0, 256, 96);
    const bg = state === 'done' ? '#2f9e44' : state === 'half' ? '#f6d83d' : '#e2312b';
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.roundRect(4, 8, 248, 80, 40);
    g.fill();
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(12, 16, 232, 64, 32);
    g.fill();
    g.fillStyle = state === 'half' ? '#121f63' : '#ffffff';
    g.font = '700 40px Fredoka, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText((state === 'done' ? '✓ ' : '') + text, 128, 50);
    tex.needsUpdate = true;
  };
  sp.userData.draw('broken');
  return sp;
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

function toonGradient() {
  const data = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

export class World {
  constructor(container) {
    this.container = container;
    // "hareketi azalt" tercihi açıksa uzun sinematikler kendiliğinden atlanır
    this.reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.crewMsgs = [];
    this.timeScale = 1;
    this.tweens = [];
    this.particles = [];
    this.modules = null;
    this.flying = false;
    this.cinematic = false;
    this.clock = new THREE.Clock();
    this.grad = toonGradient();
    // Dünya dokusu baştan yüklenir: inişte bir an siyah görünmesin
    this.earthTex = new THREE.TextureLoader().load(earthUrl);
    this.earthTex.colorSpace = THREE.SRGBColorSpace;
    this.earthTex.anisotropy = 4;

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(C.navy);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 300);
    this.camTarget = new THREE.Vector3();
    this.camPos = new THREE.Vector3();

    this.scene.add(new THREE.HemisphereLight(0xdfe7ff, 0x223377, 1.6));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(4, 7, 8);
    this.scene.add(sun);

    this.buildSky();
    this.buildRocket();
    this.buildBots();
    this.buildGiftPool();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    this.setIdleCamera(true);
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  mat(color, opts = {}) {
    return new THREE.MeshToonMaterial({ color, gradientMap: this.grad, ...opts });
  }

  // ---------- gökyüzü ----------
  buildSky() {
    const s = this.scene;
    // yıldızlar
    const g = new THREE.BufferGeometry();
    const pts = [];
    for (let i = 0; i < 900; i++) {
      pts.push((Math.random() - 0.5) * 140, (Math.random() - 0.5) * 80, -20 - Math.random() * 40);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    s.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18 })));

    // oyuncaklı kıvrımlar (resimdeki açık mavi bantlar)
    const swirl = (points, w) => {
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, w, 12, false), this.mat(C.swirl, { transparent: true, opacity: 0.85 }));
      s.add(m);
      return curve;
    };
    const c1 = swirl([[-30, 16, -24], [-17, 12, -23], [-13, 3, -23], [-18, -5, -23], [-12, -13, -23], [-3, -19, -24]], 3.4);
    const c2 = swirl([[33, 17, -24], [21, 12, -23], [24, 3, -23], [30, -4, -23], [22, -12, -23], [16, -20, -24]], 3.2);

    // kıvrımlardaki hediyeler ve oyuncaklar
    this.decor = [];
    [c1, c2].forEach((curve, ci) => {
      for (let i = 0; i < 9; i++) {
        const p = curve.getPoint((i + 0.5) / 9);
        const obj = i % 3 === 2 ? this.makeBall() : this.makeGift(GIFT_COLORS[(i + ci) % 6], 0.9);
        obj.position.set(p.x + (Math.random() - 0.5) * 1.5, p.y + (Math.random() - 0.5) * 1.5, p.z + 4.4); // bandın önünde dursun, içine gömülmesin
        obj.scale.setScalar(1.6);
        obj.userData.spin = (Math.random() - 0.5) * 0.8;
        s.add(obj);
        this.decor.push(obj);
      }
    });

    // ay (hilal)
    const moon = new THREE.Group();
    const m1 = new THREE.Mesh(new THREE.SphereGeometry(2.6, 40, 30), this.mat(C.yellow));
    const m2 = new THREE.Mesh(new THREE.SphereGeometry(2.4, 40, 30), new THREE.MeshBasicMaterial({ color: C.navy }));
    m2.position.set(1.3, 0.9, 1.2);
    moon.add(m1, m2);
    moon.position.set(13, 9, -22);
    s.add(moon);

    // gezegen
    const planet = new THREE.Group();
    planet.add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 30, 20), this.mat(C.pink)));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.12, 8, 50), this.mat(C.blue));
    ring.rotation.x = 1.25;
    planet.add(ring);
    planet.position.set(-9, -7, -14);
    planet.rotation.z = -0.3;
    s.add(planet);

    // UFO'lar
    this.ufos = [];
    [[-6, 7, -12], [11, -5.5, -11], [4, -8.5, -14]].forEach((p, i) => {
      const u = new THREE.Group();
      u.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), this.mat(0xd9e4ff)));
      const disc = new THREE.Mesh(new THREE.SphereGeometry(1.4, 30, 12), this.mat(C.red));
      disc.scale.y = 0.28;
      u.add(disc);
      for (let k = 0; k < 6; k++) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        l.position.set(Math.cos((k / 6) * Math.PI * 2) * 1.05, -0.08, Math.sin((k / 6) * Math.PI * 2) * 1.05);
        u.add(l);
      }
      u.position.set(...p);
      u.rotation.x = 0.25;
      u.userData.base = p[1];
      u.userData.phase = i * 1.7;
      s.add(u);
      this.ufos.push(u);
    });

    // yıldız şekilleri
    const starShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i + Math.PI / 2;
      const rr = i % 2 ? 0.22 : 0.55;
      i ? starShape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : starShape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    this.starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.15, bevelEnabled: false });
    this.bigStars = [];
    [[-2, 8, -14, C.pink], [7, 5, -15, C.yellow], [-11, -1, -15, C.yellow], [8, -8, -14, C.pink], [16, 1, -16, C.pink], [-4, -10, -14, C.yellow]].forEach(([x, y, z, col]) => {
      const st = new THREE.Mesh(this.starGeo, this.mat(col));
      st.position.set(x, y, z);
      st.scale.setScalar(1.3);
      s.add(st);
      this.bigStars.push(st);
    });
  }

  makeGift([box, ribbon], size = 0.5) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.85, size), this.mat(box));
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(size * 1.02, size * 0.87, size * 0.2), this.mat(ribbon));
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(size * 0.2, size * 0.87, size * 1.02), this.mat(ribbon));
    const bow1 = new THREE.Mesh(new THREE.TorusGeometry(size * 0.16, size * 0.05, 6, 12), this.mat(ribbon));
    bow1.position.set(-size * 0.14, size * 0.52, 0);
    bow1.rotation.y = Math.PI / 2;
    const bow2 = bow1.clone();
    bow2.position.x = size * 0.14;
    g.add(b, r1, r2, bow1, bow2);
    return g;
  }

  makeBall() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 16), this.mat(C.red)));
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.08, 8, 30), this.mat(C.yellow));
    g.add(band);
    return g;
  }

  // ---------- roket ve Noel Baba ----------
  buildRocket() {
    const rocket = (this.rocket = new THREE.Group());
    this.ship = new THREE.Group(); // sallantı için iç grup
    rocket.add(this.ship);

    // gövde profili (lathe), +X yönüne bakar
    const prof = [
      [0.0, -2.25], [0.62, -2.25], [0.82, -1.9], [0.95, -1.2], [1.0, -0.2], [0.95, 0.7], [0.8, 1.5], [0.55, 2.15], [0.25, 2.55], [0.0, 2.7],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const bodyGeo = new THREE.LatheGeometry(prof, 48);
    bodyGeo.rotateZ(-Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, this.mat(C.blue));
    this.ship.add(body);


    // egzoz
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.4, 24), this.mat(C.blueDark));
    noz.rotation.z = Math.PI / 2;
    noz.position.x = -2.4;
    this.ship.add(noz);
    this.tailPoint = new THREE.Vector3(-2.65, 0, 0);

    // kanatlar
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(-1.1, -1.25);
    finShape.lineTo(-1.5, -1.2);
    finShape.lineTo(-1.1, 0);
    finShape.lineTo(0, 0);
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04 });
    finGeo.translate(0, 0, -0.07);
    this.fins = [];
    [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].forEach((a) => {
      const holder = new THREE.Group();
      const f = new THREE.Mesh(finGeo, this.mat(C.blueDark));
      f.position.set(-0.85, -0.75, 0);
      holder.add(f);
      holder.rotation.x = a + Math.PI / 6;
      this.ship.add(holder);
      this.fins.push(f);
    });

    // lombozlar (güç, hava, yön, kilit)
    this.ports = {};
    ['power', 'life', 'attitude', 'dock'].forEach((id, i) => {
      const x = -1.45 + i * 0.62;
      const g = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 10, 24), this.mat(C.white));
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), new THREE.MeshBasicMaterial({ color: 0xfff3a0 }));
      glass.position.z = 0.02;
      g.add(rim, glass);
      g.position.set(x, -0.3, 1.0);
      g.rotation.x = -0.25;
      // eski lombozlar kaldırıldı (durum artık kapaklarda)
      this.ports[id] = glass;
    });

    // kubbe
    const dome = (this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 32, 24),
      new THREE.MeshPhysicalMaterial({ color: 0xcfe3ff, transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false })
    ));
    dome.position.set(0.25, 0.85, 0);
    this.ship.add(dome);

    // kubbedeki 4 astronot (mahsur kalan mürettebat)
    this.crew = [];
    // [x, şerit rengi, ten, saç]
    [[-0.32, 0x2f9e44, 0xf2c7a5, 0x3b2314], [0.08, C.yellow, 0xc98b62, 0x1b1b1b], [0.48, C.pink, 0xffd9c2, 0xd9822b], [0.88, 0x5aa9ff, 0x8d5a3b, 0x2b1a10]].forEach(([x, col, skin, hairC], i) => {
      const a = new THREE.Group();
      // beyaz uzay giysisi: gövde, omuzlar, kollar
      const suit = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.1, 6, 14), this.mat(C.white));
      suit.position.y = -0.22;
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.03), this.mat(col));
      chest.position.set(0, -0.2, 0.1);
      const armG = new THREE.CapsuleGeometry(0.035, 0.1, 4, 8);
      const armA = new THREE.Mesh(armG, this.mat(C.white));
      armA.position.set(-0.12, -0.22, 0.02);
      armA.rotation.z = 0.35;
      const armB = armA.clone();
      armB.position.x = 0.12;
      armB.rotation.z = -0.35;
      // insan yüzü
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 16), this.mat(skin));
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), this.mat(hairC));
      hair.position.y = 0.012;
      hair.rotation.x = -0.25;
      const eM = new THREE.MeshBasicMaterial({ color: 0x1b1b1b });
      const ea = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), eM);
      ea.position.set(-0.033, 0.012, 0.088);
      const eb = ea.clone(); eb.position.x = 0.033;
      const smile = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 6, 12, Math.PI), new THREE.MeshBasicMaterial({ color: 0x9b1612 }));
      smile.position.set(0, -0.025, 0.088);
      smile.rotation.z = Math.PI;
      const cheekM = new THREE.MeshBasicMaterial({ color: 0xff9a9a, transparent: true, opacity: 0.6 });
      const ca = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), cheekM);
      ca.position.set(-0.055, -0.015, 0.075);
      const cb = ca.clone(); cb.position.x = 0.055;
      // şeffaf cam kask ve renkli yaka
      const glass = new THREE.Mesh(new THREE.SphereGeometry(0.145, 22, 16), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 8, 20), this.mat(col));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.11;
      const legG = new THREE.CapsuleGeometry(0.035, 0.12, 4, 8);
      const legA = new THREE.Mesh(legG, this.mat(C.white));
      legA.position.set(-0.045, -0.4, 0);
      const legB = legA.clone();
      legB.position.x = 0.045;
      a.add(suit, chest, armA, armB, legA, legB, head, hair, ea, eb, smile, ca, cb, ring, glass);
      a.userData.arms = [armA, armB];
      a.userData.legs = [legA, legB];
      a.position.set(x, 1.24, 0.3);
      a.userData.phase = i * 1.3;
      a.userData.home = new THREE.Vector3(x, 1.24, 0.3);
      a.scale.setScalar(1.15);
      this.ship.add(a);
      this.crew.push(a);
    });

    // Noel Baba
    const santa = (this.santa = new THREE.Group());
    const sBody = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 18), this.mat(C.red));
    sBody.scale.set(1, 1.1, 0.9);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 8, 30), this.mat(0x1b1b1b));
    belt.rotation.x = Math.PI / 2;
    belt.position.y = -0.05;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 24, 18), this.mat(C.skin));
    head.position.y = 0.55;
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 14), this.mat(C.white));
    beard.scale.set(1.1, 1.05, 0.8);
    beard.position.set(0, 0.4, 0.14);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), this.mat(0xf08a8a));
    nose.position.set(0, 0.55, 0.27);
    const eyeG = new THREE.SphereGeometry(0.035, 8, 8);
    const eyeM = new THREE.MeshBasicMaterial({ color: C.navy });
    const e1 = new THREE.Mesh(eyeG, eyeM);
    e1.position.set(-0.09, 0.62, 0.24);
    const e2 = e1.clone();
    e2.position.x = 0.09;
    this.santaEye = e2;
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.5, 20), this.mat(C.red));
    hat.position.set(0.03, 0.92, -0.02);
    hat.rotation.z = -0.35;
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.07, 8, 24), this.mat(C.white));
    brim.rotation.x = Math.PI / 2;
    brim.position.y = 0.72;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), this.mat(C.white));
    pom.position.set(0.15, 1.13, -0.02);
    // kollar (biri çekiçli)
    const armG = new THREE.CapsuleGeometry(0.08, 0.3, 4, 8);
    this.armL = new THREE.Mesh(armG, this.mat(C.red));
    this.armL.position.set(-0.42, 0.05, 0);
    this.armL.rotation.z = 0.6;
    this.armR = new THREE.Group();
    const armRm = new THREE.Mesh(armG, this.mat(C.red));
    armRm.position.y = -0.2;
    const wrench = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.4, 0.08), this.mat(0xb8c2d8));
    wrench.position.set(0, -0.5, 0.05);
    const wHead = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.035, 6, 12, Math.PI * 1.5), this.mat(0xb8c2d8));
    wHead.position.set(0, -0.72, 0.05);
    this.mendil = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), new THREE.MeshToonMaterial({ color: C.white, side: THREE.DoubleSide }));
    this.mendil.position.set(0.12, -0.55, 0.05);
    this.mendil.visible = false;
    this.armR.add(armRm, wrench, wHead, this.mendil);
    this.armR.position.set(0.4, 0.22, 0);
    this.armR.rotation.z = -0.5;
    this.wrench = [wrench, wHead];
    wrench.visible = wHead.visible = false;
    // şapka ayrı grup: kafaya hediye düşünce uçar
    this.hatGroup = new THREE.Group();
    this.hatGroup.add(hat, brim, pom);
    // popo (dans için)
    // dans için kırmızı popo + beyaz kürk şeridi (sadece dansta görünür)
    this.bum = new THREE.Group();
    const bumM = this.mat(C.red);
    [-0.13, 0.13].forEach((x) => {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), bumM);
      cheek.position.set(x, 0, 0);
      this.bum.add(cheek);
    });
    const fur = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 8, 24, Math.PI), this.mat(C.white));
    fur.rotation.x = Math.PI / 2;
    fur.position.set(0, 0.12, 0.02);
    this.bum.add(fur);
    this.bum.position.set(0, -0.3, -0.2);
    this.bum.visible = false;
    // bacaklar ve çizmeler (kalçadan döner)
    this.legs = [-0.16, 0.16].map((x) => {
      const hip = new THREE.Group();
      hip.position.set(x, -0.35, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.32, 12), this.mat(C.red));
      leg.position.y = -0.16;
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.04, 8, 16), this.mat(C.white));
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.3;
      const boot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), this.mat(0x1b1b1b));
      boot.scale.set(1, 0.7, 1.5);
      boot.position.set(0, -0.38, 0.06);
      hip.add(leg, cuff, boot);
      return hip;
    });
    santa.add(sBody, belt, head, beard, nose, e1, e2, this.hatGroup, this.bum, this.armL, this.armR, ...this.legs);
    // düşen hediye ve BONK yazısı
    this.bonkGift = this.makeGift([C.yellow, C.red], 0.55);
    this.bonkGift.visible = false;
    this.ship.add(this.bonkGift);
    this.bonkTag = (() => {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 128;
      const g = cv.getContext('2d');
      g.font = '900 72px Fredoka, Arial, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 12; g.strokeStyle = '#121f63'; g.strokeText('BONK!', 128, 64);
      g.fillStyle = '#f6d83d'; g.fillText('BONK!', 128, 64);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      sp.renderOrder = 12;
      sp.visible = false;
      return sp;
    })();
    this.ship.add(this.bonkTag);
    this.hohoTag = (() => {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 128;
      const g = cv.getContext('2d');
      g.font = '900 76px Fredoka, Arial, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 12; g.strokeStyle = '#9b1612'; g.strokeText('HO HO HO!', 256, 64);
      g.fillStyle = '#ffffff'; g.fillText('HO HO HO!', 256, 64);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      sp.renderOrder = 12;
      sp.visible = false;
      return sp;
    })();
    this.ship.add(this.hohoTag);
    // Noel Baba'nın kızağı: roketin üstünde bekler
    this.sleighHome = new THREE.Vector3(2.2, 2.6, 0.4);
    this.sleighSeat = new THREE.Vector3(0.12, 0.42, 0);
    this.sleigh = this.buildSleigh();
    this.sleigh.position.copy(this.sleighHome);
    this.ship.add(this.sleigh);
    this.santaHome = this.sleighHome.clone().add(this.sleighSeat);
    this.santaScale = 0.85;
    santa.position.copy(this.santaHome);
    santa.scale.setScalar(this.santaScale);
    this.ship.add(santa);

    // anten (telsiz)
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8), this.mat(C.white));
    ant.position.set(0.95, 1.35, 0);
    ant.rotation.z = -0.5;
    this.antBall = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), new THREE.MeshBasicMaterial({ color: 0x7f8bc4 }));
    this.antBall.position.set(1.15, 1.7, 0);
    this.ship.add(ant, this.antBall);

    // tamir kapakları
    this.hatches = {};
    for (const [id, [, label]] of Object.entries(HATCH_DEF)) {
      const g = new THREE.Group();
      const n = NORMALS[id];
      g.position.copy(ANCHORS[id]);
      const tx = TANGENTS[id];
      const ty = new THREE.Vector3().crossVectors(n, tx).normalize();
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tx, ty, n));
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.06), this.mat(0xdfe6fb));
      const hole = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.02), new THREE.MeshBasicMaterial({ color: 0x0c1650 }));
      hole.position.z = 0.035;
      const wires = new THREE.Mesh(new THREE.TorusKnotGeometry(0.06, 0.015, 40, 6), this.mat(C.yellow));
      wires.position.z = 0.06;
      const hinge = new THREE.Group();
      hinge.position.set(0, 0.2, 0.05);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.04), this.mat(C.red));
      door.position.y = -0.16;
      hinge.add(door);
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), new THREE.MeshBasicMaterial({ color: C.red }));
      light.position.set(0.3, 0.16, 0.05);
      const tag = makeLabel(label);
      tag.position.set(0, 0.48, 0.15);
      g.add(plate, hole, wires, hinge, light, tag);
      this.ship.add(g);
      this.hatches[id] = { g, hinge, door, light, tag, state: null, open: 1 };
    }

    // kilit (istasyon bağlantısı)
    const lock = (this.lock = new THREE.Group());
    this.lockBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.32, 0.18), this.mat(C.red));
    this.lockShackle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.04, 8, 16, Math.PI), this.mat(C.white));
    this.lockShackle.position.y = 0.16;
    lock.add(this.lockBody, this.lockShackle);
    lock.visible = false;

    // duman
    this.smoke = [];
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), this.mat(0xaab2d6, { transparent: true, opacity: 0.7 }));
      p.userData.t = i / 6;
      this.ship.add(p);
      this.smoke.push(p);
    }

    // tamir kıvılcımları için yıldız havuzu
    this.sparks = [];
    for (let i = 0; i < 24; i++) {
      const sp = new THREE.Mesh(this.starGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? C.yellow : C.white }));
      sp.scale.setScalar(0.25);
      sp.visible = false;
      this.ship.add(sp);
      this.sparks.push(sp);
    }

    // kalkış alevi
    this.flame = new THREE.Group();
    const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 20), new THREE.MeshBasicMaterial({ color: C.red }));
    const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.4, 20), new THREE.MeshBasicMaterial({ color: C.yellow }));
    f1.rotation.z = f2.rotation.z = Math.PI / 2;
    f1.position.x = -3.6;
    f2.position.x = -3.25;
    this.flame.add(f1, f2);
    this.flame.visible = false;
    this.ship.add(this.flame);

    rocket.rotation.z = 0.22;
    this.scene.add(rocket);
  }

  buildSleigh() {
    const g = new THREE.Group();
    const red = this.mat(C.red);
    const gold = this.mat(C.yellow);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.42, 0.72), red);
    const front = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 16), red);
    front.rotation.x = Math.PI / 2;
    front.position.set(0.6, 0.12, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.7, 0.72), red);
    back.position.set(-0.55, 0.18, 0);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 0.76), gold);
    trim.position.y = 0.22;
    g.add(body, front, back, trim);
    [-0.3, 0.3].forEach((z) => {
      const run = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.06), gold);
      run.position.set(0, -0.36, z);
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 6, 14, Math.PI), gold);
      curl.position.set(0.7, -0.2, z);
      curl.rotation.z = -Math.PI / 2;
      g.add(run, curl);
      [-0.4, 0.4].forEach((x) => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 6), gold);
        strut.position.set(x, -0.27, z);
        g.add(strut);
      });
    });
    // hediye çuvalı (robotlar buradan çıkar)
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), this.mat(0x9b6a3c));
    sack.scale.set(1, 1.15, 1);
    sack.position.set(-0.32, 0.45, 0);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 12), gold);
    tie.rotation.x = Math.PI / 2;
    tie.position.set(-0.32, 0.82, 0);
    g.add(sack, tie);
    const gift = this.makeGift([C.green, C.red], 0.26);
    gift.position.set(-0.05, 0.38, 0.22);
    g.add(gift);
    this.sackPoint = new THREE.Vector3(-0.32, 0.9, 0);
    return g;
  }

  buildBots() {
    this.bots = {};
    Object.entries(BOT_COLOR).forEach(([id, col]) => {
      const g = new THREE.Group();
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.55), this.mat(col));
      const face = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.05), this.mat(C.white));
      face.position.z = 0.29;
      const eyeM = new THREE.MeshBasicMaterial({ color: C.navy });
      const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeM);
      e1.position.set(-0.12, 0, 0.33);
      const e2 = e1.clone();
      e2.position.x = 0.12;
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.25, 6), this.mat(C.navy));
      ant.position.y = 0.42;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), this.mat(col));
      bulb.position.y = 0.57;
      const prop = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.03, 6, 16), this.mat(C.white));
      prop.rotation.x = Math.PI / 2;
      prop.position.y = -0.4;
      g.add(head, face, e1, e2, ant, bulb, prop);
      g.visible = false;
      g.scale.setScalar(0.7);
      this.ship.add(g);
      this.bots[id] = g;
    });
  }

  buildGiftPool() {
    this.giftPool = [];
    for (let i = 0; i < 70; i++) {
      const g = i % 5 === 4 ? new THREE.Mesh(this.starGeo, this.mat(i % 2 ? C.yellow : C.pink)) : this.makeGift(GIFT_COLORS[i % 6], 0.6);
      g.visible = false;
      this.scene.add(g);
      this.giftPool.push({ obj: g, life: 0, vel: new THREE.Vector3(), spin: new THREE.Vector3() });
    }
  }

  // ---------- durum ----------
  setModules(mods, stages) {
    this.modules = mods;
    if (stages) this.stages = stages;
    const st = this.stages || {};
    Object.entries(this.hatches).forEach(([id, h]) => {
      const state = mods[id].status === 'nominal' ? 'done' : st[id] || 'broken';
      if (h.state !== state) { h.tag.userData.draw(state); h.state = state; }
      h.door.material.color.set(state === 'done' ? C.green : state === 'half' ? C.yellow : C.red);
      h.target = state === 'done' ? 0 : 1;
    });
    const on = (id) => mods[id].status === 'nominal';
    this.antBall.material.color.set(on('comms') ? C.yellow : 0x7f8bc4);
    this.dome.material.color.set(on('life') ? 0xcfe3ff : 0xff9a9a);
    this.smoke.forEach((p) => (p.visible = !on('power') && !this.flying));
  }

  resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.cinematic) this.setIdleCamera(true);
  }

  // Masaüstünde karar kartı sağda: roketi solda tut. Dar ekranda ortala.
  idlePose() {
    const a = this.camera.aspect;
    if (a < 1.1) return { pos: new THREE.Vector3(0, 0.3, 17), look: new THREE.Vector3(0, 0.1, 0) };
    const shift = Math.min(6, (a - 0.9) * 6.5);
    return { pos: new THREE.Vector3(shift, 0.6, 18), look: new THREE.Vector3(shift, 1.4, 0) };
  }
  closePose(anchor) {
    const w = anchor ? this.rocket.localToWorld(anchor.clone()) : new THREE.Vector3();
    const z = this.camera.aspect < 1.1 ? 16 : 14.5;
    // bakış biraz yukarıda: panel, Noel Baba ve kızak birlikte kadraja girer
    return { pos: new THREE.Vector3(w.x * 0.3, w.y * 0.3 + 1.6, z), look: new THREE.Vector3(w.x * 0.3, w.y * 0.3 + 0.9, 0) };
  }
  setIdleCamera(snap) {
    const p = this.idlePose();
    if (snap) {
      this.camPos.copy(p.pos);
      this.camTarget.copy(p.look);
    }
    return p;
  }
  moveCamera(pose, dur) {
    const p0 = this.camPos.clone();
    const t0 = this.camTarget.clone();
    return this.tween(dur, (t) => {
      const k = ease(t);
      this.camPos.lerpVectors(p0, pose.pos, k);
      this.camTarget.lerpVectors(t0, pose.look, k);
    });
  }

  tween(dur, fn) {
    return new Promise((resolve) => this.tweens.push({ t: 0, dur, fn, resolve }));
  }
  wait(dur) {
    return this.tween(dur, () => {});
  }

  // ---------- sinematikler ----------
  skipRepair() {
    if (this.cinematic && !this.introRunning && !this.flying) this.skipping = true;
  }
  async playRepair({ moduleId, botId, newModules, newStages, big, botName, job, finale }) {
    this.cinematic = true;
    this.skipping = !!this.reduced;
    this.bubbles = this.bubbles || [];
    const anchor = ANCHORS[moduleId] || ANCHORS.power;
    const santa = this.santa;
    const bot = this.bots[botId];
    const nrm = NORMALS[moduleId] || NORMALS.power;
    const out = anchor.clone().addScaledVector(nrm, 0.55).add(new THREE.Vector3(0.55, -0.05, 0));

    await this.moveCamera(this.closePose(anchor), 0.9);
    Object.entries(this.hatches).forEach(([id, h]) => (h.tag.visible = false));

    // Noel Baba kubbeden zıplar, robot uçarak gelir
    const s0 = santa.position.clone();
    const up = new THREE.Vector3(this.santaHome.x, 2.6, 0.5);
    bot.visible = true;
    const b0 = new THREE.Vector3(anchor.x + 3.5, anchor.y + 2.5, 2.5);
    const b1 = anchor.clone().addScaledVector(nrm, 0.45).add(new THREE.Vector3(-0.45, 0.15, 0));
    await this.tween(1.0, (t) => {
      const k = ease(t);
      // yay şeklinde zıplama
      const a = s0.clone().lerp(up, Math.min(1, k * 2));
      const b = up.clone().lerp(out, Math.max(0, k * 2 - 1));
      santa.position.copy(k < 0.5 ? a : b);
      santa.position.y += Math.sin(k * Math.PI) * 0.4;
      santa.rotation.y = k * Math.PI * 2;
      santa.scale.setScalar(lerp(this.santaScale, 0.95, k));
      bot.position.lerpVectors(b0, b1, k);
      bot.rotation.y = -0.5 + k * 0.5;
    });
    santa.rotation.y = -Math.PI / 2.4;

    // tamir: işi robot yapar (panele dalar, kıvılcımlar robotun önünden çıkar),
    // Noel Baba anahtarı uzatır ve tezahürat eder
    this.wrench.forEach((w) => (w.visible = true));
    const tag = botName ? this.showBubble(`🤖 ${botName}`, job || 'Tamir ediyorum!', '#1d5fd1', this.ship.localToWorld(b1.clone().add(new THREE.Vector3(0, 0.95, 0.3))), 3.4) : null;
    let sparkI = 0;
    await this.tween(1.6, (t) => {
      this.armR.rotation.z = -0.9 + Math.sin(t * 9) * 0.25;
      santa.position.y = out.y + Math.abs(Math.sin(t * 7)) * 0.06;
      const dive = Math.abs(Math.sin(t * 16));
      bot.position.copy(b1).addScaledVector(nrm, -0.18 * dive);
      bot.rotation.z = Math.sin(t * 22) * 0.18;
      if (Math.random() < 0.6) {
        const sp = this.sparks[sparkI++ % this.sparks.length];
        sp.visible = true;
        sp.position.copy(bot.position.clone().lerp(anchor, 0.7)).add(new THREE.Vector3(0, 0, 0.2));
        sp.userData.v = new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3, Math.random() * 2);
        sp.userData.life = 0.6;
      }
    });
    this.wrench.forEach((w) => (w.visible = false));
    this.armR.rotation.z = -0.5;
    bot.rotation.z = 0;
    if (tag) this.clearBubbles();
    this.setModules(newModules, newStages);

    // popo dansı + kafaya hediye düşmesi
    // dans sırasında kameraya doğru öne çıkar ve büyür
    const base0 = santa.position.clone();
    const base = base0.clone().add(new THREE.Vector3(0.1, 0.2, 1.0));
    const sc0 = santa.scale.x;
    const sc1 = sc0 * 1.3;
    const r0 = santa.rotation.y;
    const head = base.clone().add(new THREE.Vector3(0, 1.0 * 1.3, 0));
    const giftTop = head.clone().add(new THREE.Vector3(0.1, 3.2, 0));
    let bonked = false;
    const hat0 = this.hatGroup.position.clone();
    // 1) kahkaha: kameraya döner, eller havada zıplar
    const armL0 = this.armL.position.clone();
    const armLr = this.armL.rotation.z;
    const armRr = this.armR.rotation.z;
    if (this.hatches[moduleId]) this.hatches[moduleId].tag.visible = false;
    this.onLaugh && this.onLaugh();
    this.hohoTag.visible = true;
    await this.tween(1.0, (t) => {
      const T = t * 1.0;
      const up = Math.min(1, T / 0.2);
      santa.rotation.y = lerp(r0, 0, up);
      const fw = ease(Math.min(1, T / 0.3));
      santa.position.x = lerp(base0.x, base.x, fw);
      santa.position.z = lerp(base0.z, base.z, fw);
      santa.scale.setScalar(lerp(sc0, sc1, fw));
      this.armL.position.set(lerp(armL0.x, -0.52, up), lerp(armL0.y, 0.45, up), armL0.z);
      this.armL.rotation.z = lerp(armLr, 0.4, up) + Math.sin(T * 30) * 0.15 * up;
      this.armR.rotation.z = lerp(armRr, Math.PI - 0.4, up) - Math.sin(T * 30) * 0.15 * up;
      santa.position.y = lerp(base0.y, base.y, fw) + Math.abs(Math.sin(T * Math.PI * 3)) * 0.5;
      santa.scale.y = santa.scale.x * (1 + Math.sin(T * Math.PI * 5) * 0.06);
      this.legs[0].rotation.x = Math.sin(T * Math.PI * 6) * 0.6;
      this.legs[1].rotation.x = -Math.sin(T * Math.PI * 6) * 0.6;
      this.hohoTag.position.copy(head).add(new THREE.Vector3(0, 0.9 + T * 0.3, 0.4));
      const k = Math.min(1, T * 6) * (T > 0.8 ? Math.max(0, 1 - (T - 0.8) / 0.2) : 1);
      this.hohoTag.scale.set(2.4 * k, 0.6 * k, 1);
    });
    this.hohoTag.visible = false;
    this.legs.forEach((l) => (l.rotation.x = 0));
    santa.scale.y = santa.scale.x;
    santa.position.y = base.y;
    this.armL.position.copy(armL0);
    this.armL.rotation.z = armLr;
    this.armR.rotation.z = armRr;

    // 2) dönüp twerk + kafaya hediye: sadece son tamirden sonra
    const BT = 1.2; // hediyenin kafaya çarptığı an
    this.bum.visible = !!finale;
    if (finale) await this.tween(2.2, (t) => {
      const T = t * 2.2;
      // arkasını dönüp öne eğilir, popo kocaman olur ve sallanır
      const turn = Math.min(1, T / 0.25);
      santa.rotation.y = lerp(0, Math.PI, turn);
      santa.rotation.x = -0.35 * turn;
      this.bum.scale.setScalar(0.5 + 0.5 * turn);
      // twerk: popo hızlı hızlı aşağı yukarı, gövde çömelir
      const on = T > 0.25 ? 1 : 0;
      const tw = Math.sin(T * 26) * on;
      const sway = Math.sin(T * 6.5) * on;
      this.bum.position.y = -0.3 + tw * 0.09;
      this.bum.rotation.x = tw * 0.35;
      this.bum.rotation.z = sway * 0.3;
      this.bum.position.x = sway * 0.08;
      santa.rotation.z = sway * 0.12;
      santa.position.x = base.x + sway * 0.08;
      santa.position.y = base.y - 0.08 * on + Math.abs(tw) * 0.05;
      // hediye düşer
      if (T > BT - 0.5 && T < BT) {
        this.bonkGift.visible = true;
        const k = (T - (BT - 0.5)) / 0.5;
        this.bonkGift.position.lerpVectors(giftTop, head, k * k);
        this.bonkGift.rotation.z = k * 3;
      }
      if (T >= BT && !bonked) {
        bonked = true;
        this.onBonk && this.onBonk();
        this.bonkTag.visible = true;
        this.bonkTag.position.copy(head).add(new THREE.Vector3(0.6, 0.6, 0.4));
      }
      if (bonked) {
        const k = T - BT;
        // hediye sekip uzaklaşır, şapka uçar
        this.bonkGift.position.set(head.x + k * 1.6, head.y + k * 2.2 - k * k * 3, head.z + k * 0.8);
        this.bonkGift.rotation.x = k * 8;
        this.hatGroup.position.set(hat0.x - k * 0.4, hat0.y + k * 2.2 - k * k * 1.6, hat0.z);
        this.hatGroup.rotation.z = k * 9;
        this.bonkTag.scale.setScalar(Math.min(1.4, k * 6) * (1 + Math.sin(k * 20) * 0.05));
        santa.rotation.x = -0.35 + Math.sin(k * 25) * 0.15 * Math.max(0, 1 - k);
      }
    });
    santa.rotation.z = 0;
    santa.rotation.x = 0;
    this.bum.visible = false;
    this.bum.rotation.set(0, 0, 0);
    this.bum.position.set(0, -0.3, -0.2);
    santa.rotation.y = -Math.PI / 2.4;
    santa.position.copy(base);
    this.bonkGift.visible = false;
    this.bonkTag.visible = false;

    // geri dönüş (şapka da yerine konar)
    const hatFrom = this.hatGroup.position.clone();
    const hatRot = this.hatGroup.rotation.z;
    const s1 = santa.position.clone();
    const bb = bot.position.clone();
    const scR = santa.scale.x;
    await this.tween(0.9, (t) => {
      const k = ease(t);
      santa.position.lerpVectors(s1, this.santaHome, k);
      santa.position.y += Math.sin(k * Math.PI) * 0.8;
      santa.scale.setScalar(lerp(scR, this.santaScale, k));
      santa.rotation.y = lerp(-Math.PI / 2.4, 0, k);
      bot.position.lerpVectors(bb, b0, k);
      this.hatGroup.position.lerpVectors(hatFrom, hat0, k);
      this.hatGroup.rotation.z = lerp(hatRot, 0, k);
    });
    this.hatGroup.position.copy(hat0);
    this.hatGroup.rotation.z = 0;
    bot.visible = false;

    // hediye ateşi: roketin arkasından hediyeler fışkırır, kamera aynı anda geri çekilir
    this.emitGifts(big ? 55 : 32, 1.3);
    Object.values(this.hatches).forEach((h) => (h.tag.visible = true));
    await Promise.all([
      this.tween(1.3, (t) => {
        this.ship.position.x = Math.sin(t * 40) * 0.04 + Math.sin(t * Math.PI) * 0.35;
      }),
      this.moveCamera(this.idlePose(), 1.0),
    ]);
    this.ship.position.x = 0;
    this.clearBubbles();
    this.cinematic = false;
    this.skipping = false;
  }

  emitGifts(count, duration) {
    this.emitter = { left: count, rate: count / duration, acc: 0 };
  }

  spawnGift() {
    const p = this.giftPool.find((g) => g.life <= 0);
    if (!p) return;
    const tail = this.ship.localToWorld(this.tailPoint.clone());
    const dir = this.ship.localToWorld(new THREE.Vector3(-1, 0, 0)).sub(this.ship.localToWorld(new THREE.Vector3(0, 0, 0))).normalize();
    p.obj.position.copy(tail);
    p.vel.copy(dir).multiplyScalar(5 + Math.random() * 4);
    p.vel.y += (Math.random() - 0.5) * 3;
    p.vel.z += (Math.random() - 0.3) * 3;
    p.spin.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    p.life = 2.4;
    p.obj.scale.setScalar(0.1);
    p.obj.visible = true;
  }

  // ---------- başlangıç filmi ----------
  skipIntro() {
    if (this.introRunning) this.skipping = true;
  }
  showBubble(name, text, color, worldPos, width = 5.2) {
    const b = makeBubble(name, text, color);
    b.position.copy(worldPos);
    b.scale.set(0.01, 0.01, 1);
    this.scene.add(b);
    this.bubbles.push(b);
    this.tween(0.25, (t) => b.scale.set(width * ease(t), (width / b.userData.aspect) * ease(t), 1));
    return b;
  }
  clearBubbles() {
    (this.bubbles || []).forEach((b) => { this.scene.remove(b); b.material.map.dispose(); b.material.dispose(); });
    this.bubbles = [];
  }
  async playIntro() {
    if (this.introRunning) return;
    this.introRunning = true;
    this.skipping = !!this.reduced;
    this.cinematic = true;
    this.bubbles = [];
    const santa = this.santa;
    const sleigh = this.sleigh;
    const idle = this.idlePose();
    const narrow = this.camera.aspect < 1.1;
    const wide = narrow ? 5.6 : 5.2;
    const r0 = santa.rotation.y;
    const armR0 = this.armR.rotation.z;
    Object.values(this.hatches).forEach((h) => { h.tag.visible = false; h.open = 0; h.target = 0; });
    // kızak ve Noel Baba henüz uzakta
    const far = new THREE.Vector3(16, 9, -8);
    sleigh.position.copy(far);
    santa.position.copy(far).add(this.sleighSeat);

    // Sahne 1: kamera uzaydan uçar, kapsül arızalanır, mürettebat mahsur
    this.camPos.set(idle.pos.x + 14, idle.pos.y + 9, idle.pos.z + 40);
    this.camTarget.copy(idle.look);
    const mid = { pos: new THREE.Vector3(narrow ? 0 : 1.5, 0.6, narrow ? 24 : 15), look: new THREE.Vector3(narrow ? 0 : 1.5, 0, 0) };
    await this.moveCamera(mid, 2.2);
    this.shake = 0.12;
    let si = 0;
    const spark = (pos) => {
      const sp = this.sparks[si++ % this.sparks.length];
      sp.visible = true;
      sp.position.copy(pos).add(new THREE.Vector3(0, 0, 0.2));
      sp.userData.v = new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3, Math.random() * 2);
      sp.userData.life = 0.6;
    };
    this.showBubble('👩‍🚀 Deniz (Komutan)', "Panel bozuldu! Noel'e eve yetişemeyeceğiz!", '#1d5fd1', this.rocket.localToWorld(new THREE.Vector3(0.3, 3.3, 0)), wide);
    const hatchIds = Object.keys(this.hatches);
    await this.tween(2.4, (t) => {
      if (Math.random() < 0.6) spark(ANCHORS[hatchIds[si % hatchIds.length]]);
      this.shake = 0.12 * (1 - t * 0.6);
      this.crew.forEach((c, i) => (c.position.y = 1.24 + Math.abs(Math.sin(t * 14 + i)) * 0.05));
    });
    this.shake = 0;
    this.clearBubbles();

    // Sahne 2: Noel Baba kızağıyla uçarak gelir, robotlar çuvaldan çıkar
    await this.tween(2.0, (t) => {
      const k = ease(t);
      const p = far.clone().lerp(this.sleighHome, k);
      p.y += Math.sin(k * Math.PI) * 2.5;
      sleigh.position.copy(p);
      sleigh.rotation.z = (1 - k) * -0.35;
      santa.position.copy(p).add(this.sleighSeat);
      if (Math.random() < 0.7) spark(p.clone().add(new THREE.Vector3(-0.8, -0.2, 0)));
    });
    sleigh.rotation.z = 0;
    this.showBubble('🎅 Noel Baba', "Ho ho ho! Korkmayın, sizi Noel'e eve götüreceğim!", '#e2312b', this.rocket.localToWorld(this.santaHome.clone().add(narrow ? new THREE.Vector3(0, 1.1, 0) : new THREE.Vector3(3.2, -0.9, 0))), wide);
    await this.wait(2.2);
    this.clearBubbles();

    // Sahne 3: NOVA uyarır, Noel Baba göz kırpıp başparmak kaldırır
    this.showBubble('🤖 NOVA', 'Oksijen azalıyor! 6 saat içinde kalkmalıyız.', '#2f9e44', this.rocket.localToWorld(new THREE.Vector3(0, -2.6, 1.6)), wide);
    await this.tween(2.2, (t) => {
      const k = ease(Math.min(1, t * 3));
      santa.rotation.y = lerp(r0, 0, k);
      this.armR.rotation.z = lerp(armR0, Math.PI - 0.3, k);
      this.santaEye.scale.y = t > 0.55 && t < 0.7 ? 0.15 : 1;
    });
    this.clearBubbles();

    // toparlan: robotlar gider, kamera oyuna döner
    await Promise.all([
      this.moveCamera(this.idlePose(), 1.0),
      this.tween(1.0, (t) => {
        const k = ease(t);
        santa.rotation.y = lerp(0, r0, k);
        this.armR.rotation.z = lerp(Math.PI - 0.3, armR0, k);
      }),
    ]);
    this.finishIntro(null, r0, armR0);
  }
  finishIntro(s0, r0, armR0) {
    this.skipping = false;
    this.shake = 0;
    this.clearBubbles();
    Object.values(this.bots).forEach((b) => { b.visible = false; b.scale.setScalar(0.7); b.rotation.set(0, 0, 0); });
    this.sleigh.position.copy(this.sleighHome);
    this.sleigh.rotation.set(0, 0, 0);
    this.crew.forEach((c) => (c.position.y = 1.24));
    this.santa.position.copy(this.santaHome);
    this.santa.rotation.set(0, 0, 0);
    this.santaEye.scale.y = 1;
    if (armR0 != null) this.armR.rotation.z = armR0;
    if (this.modules) this.setModules(this.modules);
    Object.values(this.hatches).forEach((h) => (h.tag.visible = true));
    this.setIdleCamera(true);
    this.cinematic = false;
    this.introRunning = false;
  }

  // Görev başarısız: roket ve kızak düşer
  async crash(msg) {
    this.timeScale = 1;
    this.cinematic = true;
    this.clearBubbles();
    await this.moveCamera(this.closePose(), 0.5);
    this.showBubble('🎅 Noel Baba', msg || 'Ho ho... hoppala! Sıkı tutunun!', '#e2312b', this.rocket.localToWorld(this.santaHome.clone().add(new THREE.Vector3(0, 1.1, 0))), 4.6);
    this.santaEye.scale.y = 0.15;
    this.onBonk?.();
    await this.tween(1.0, (t) => (this.ship.position.x = Math.sin(t * 50) * 0.08));
    this.ship.position.x = 0;
    this.clearBubbles();
    this.flying = true; // boşta süzülme konumu ezmesin
    const r0 = this.rocket.position.clone(), z0 = this.rocket.rotation.z;
    await this.tween(2.4, (t) => {
      // ters dönmeden, sallanarak dümdüz aşağı düşer
      this.rocket.position.set(r0.x + Math.sin(t * 14) * 0.25, r0.y - t * t * 24, r0.z);
      this.rocket.rotation.z = z0 + Math.sin(t * 22) * 0.08;
    });
    this.santaEye.scale.y = 1;
  }
  recover() {
    this.clearBubbles();
    this.flying = false;
    this.rocket.position.set(0, 0, 0);
    this.rocket.rotation.set(0, 0, 0.22);
    this.ship.position.set(0, 0, 0);
    this.cinematic = false;
    this.setIdleCamera?.(true);
  }

  async launch(comment) {
    this.timeScale = 1;
    // Dünya kalkıştan önce hazırlanır, doku GPU'ya baştan yüklenir
    if (!this.earth) { this.earth = this.buildEarth(); this.earth.visible = false; }
    this.renderer?.initTexture?.(this.earthTex);
    this.cinematic = true;
    this.flying = true;
    this.setModules(this.modules);
    await this.moveCamera(this.closePose(), 0.8);
    if (comment) {
      // kalkıştan önce Noel Baba oyuncunun planı hakkında kısa bir yorum yapar
      this.bubbles = this.bubbles || [];
      const narrow = this.camera.aspect < 1.1;
      Object.values(this.hatches).forEach((h) => (h.tag.visible = false));
      this.showBubble('🎅 Noel Baba', comment, '#e2312b', this.rocket.localToWorld(this.santaHome.clone().add(narrow ? new THREE.Vector3(0, 1.1, 0) : new THREE.Vector3(2.6, -1.3, 0))), narrow ? 4.6 : 4.8);
      this.santaEye.scale.y = 0.15;
      await this.tween(2.6, () => {});
      this.santaEye.scale.y = 1;
      this.clearBubbles();
    }
    this.flame.visible = true;
    this.emitGifts(70, 3);
    const r0 = this.rocket.position.clone();
    await this.tween(3.0, (t) => {
      const k = t * t;
      this.rocket.position.set(r0.x + k * 26, r0.y + k * 12, r0.z);
      this.ship.position.y = Math.sin(t * 60) * 0.03;
    });
    await this.arriveHome();
  }

  // Dünya'ya iniş ve halay
  surfaceY(x, z) {
    const R = this.globeR, cy = this.globeY;
    return cy + Math.sqrt(Math.max(0, R * R - x * x - z * z));
  }
  buildEarth() {
    const g = new THREE.Group();
    this.globeR = 6;
    this.globeY = -7.05;
    const globe = (this.globe = new THREE.Group());
    globe.position.y = this.globeY;
    // Natural Earth (kamu malı) kıyı çizgilerinden çizilmiş çizgi film Dünya dokusu
    const tex = this.earthTex;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(6, 96, 64), new THREE.MeshToonMaterial({ map: tex, gradientMap: this.grad }));
    // Türkiye (39°K, 35°D) en üstte: halay orada çekilir
    const la = THREE.MathUtils.degToRad(39), lo = THREE.MathUtils.degToRad(35);
    const tr = new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
    ball.quaternion.setFromUnitVectors(tr, new THREE.Vector3(0, 1, 0));
    globe.add(ball);
    const air = new THREE.Mesh(new THREE.SphereGeometry(6.35, 48, 32), new THREE.MeshBasicMaterial({ color: 0x9fd3ff, transparent: true, opacity: 0.18, side: THREE.BackSide, depthWrite: false }));
    globe.add(air);
    g.add(globe);
    // çam ağacı ve hediyeler karın üstünde
    const tree = new THREE.Group();
    [[1.2, 1.3, 0], [0.92, 1.05, 0.8], [0.64, 0.8, 1.45]].forEach(([r, h, y]) => {
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), this.mat(0x2f9e44));
      c.position.y = y;
      tree.add(c);
    });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 10), this.mat(0x7a4a2a));
    trunk.position.y = -0.75;
    const star = new THREE.Mesh(this.starGeo, this.mat(C.yellow));
    star.scale.setScalar(0.5);
    star.position.y = 2.1;
    tree.add(trunk, star);
    [[0.7, 0.3, C.red], [-0.55, 0.95, C.yellow], [0.4, 1.5, C.pink], [-0.8, 0.05, 0x5aa9ff]].forEach(([x, y, col]) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: col }));
      b.position.set(x * 0.8, y, 0.62 + (1.5 - y) * 0.2);
      tree.add(b);
    });
    tree.position.set(-3.3, this.surfaceY(-3.3, -1.4) + 0.9, -1.4);
    tree.rotation.z = 0.58;
    tree.rotation.x = -0.23;
    g.add(tree);
    [[2.5, C.red, C.green], [3.0, C.yellow, C.blue]].forEach(([x, a, b]) => {
      const gift = this.makeGift([a, b], 0.55);
      gift.position.set(x, this.surfaceY(x, 0.2) + 0.2, 0.2);
      gift.rotation.z = -0.42;
      g.add(gift);
    });
    // halaycıların ayak gölgeleri
    this.feetShadows = [];
    for (let i = 0; i < 5; i++) {
      const sh = new THREE.Mesh(new THREE.CircleGeometry(i === 4 ? 0.42 : 0.3, 24), new THREE.MeshBasicMaterial({ color: 0x0b1440, transparent: true, opacity: 0.35, depthWrite: false }));
      sh.visible = false;
      g.add(sh);
      this.feetShadows.push(sh);
    }
    g.visible = false;
    this.scene.add(g);
    return g;
  }
  placeShadow(i, x, z) {
    const sh = this.feetShadows[i];
    const y = this.surfaceY(x, z);
    const n = new THREE.Vector3(x, y - this.globeY, z).normalize();
    sh.position.set(x, y, z).addScaledVector(n, 0.02);
    sh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    sh.visible = true;
  }
  async arriveHome() {
    if (!this.earth) this.earth = this.buildEarth();
    this.flame.visible = false;
    this.earth.visible = true;
    this.ship.rotation.set(0, 0, 0);
    this.ship.position.set(0, 0, 0);
    // roketin süs eğimi halayda sahneyi yan yatırıyordu: Dünya'da düz dursun
    this.rocket.rotation.set(0, 0, 0);
    const RZ = -2.4;
    const RY = this.surfaceY(0, RZ) + 0.95;
    this.rocket.position.set(0, 9, RZ);
    const narrow = this.camera.aspect < 1.1;
    this.camPos.set(0, 3.5, narrow ? 26 : 19);
    this.camTarget.set(0, -2.2, 0);
    Object.values(this.hatches).forEach((h) => (h.tag.visible = false));
    // Dünya'ya yumuşak iniş
    await this.tween(1.6, (t) => (this.rocket.position.y = lerp(9, RY, ease(t))));
    await this.tween(0.4, (t) => (this.rocket.position.y = RY + Math.sin(t * Math.PI) * 0.25));
    this.rocket.position.y = RY;
    this.emitGifts(25, 1);
    this.onHalay && this.onHalay();
    await Promise.all([
      this.moveCamera({ pos: new THREE.Vector3(-0.2, 1.1, narrow ? 18 : 12), look: new THREE.Vector3(-0.2, -0.3, 0) }, 1.0),
      this.halayGround(),
    ]);
  }
  // Gerçek halay: omuz omuza sık sıra, herkes aynı adımı atar, Noel Baba başta mendil sallar
  async halayGround() {
    const santa = this.santa;
    // Konumlar dünya koordinatında küre yüzeyinden hesaplanır, sonra roketin iç koordinatına çevrilir.
    // Her halaycı yüzey normaline göre yatırılır, ayakları tam yüzeye basar.
    const R = this.rocket.position;
    const C0 = new THREE.Vector3(0, this.globeY, 0);
    const WZ = 0.5;
    const xs = [-1.4, -0.85, -0.3, 0.25];
    const leadX = 0.95;
    const CS = 1.35; // halayda astronot boyu
    const FOOT_C = 0.5 * CS; // astronot merkezinden ayak tabanına
    const FOOT_S = 0.7; // Noel Baba merkezinden çizme tabanına
    const UP = new THREE.Vector3(0, 1, 0);
    const ground = (x) => {
      const p = new THREE.Vector3(x, this.surfaceY(x, WZ), WZ);
      return { p, n: p.clone().sub(C0).normalize() };
    };
    const local = (x, foot, hop) => {
      const g = ground(x);
      return g.p.addScaledVector(g.n, foot + hop).sub(R);
    };
    const yaw = new THREE.Quaternion().setFromAxisAngle(UP, 0.25);
    const orient = (obj, x, shimmy) => {
      const tilt = new THREE.Quaternion().setFromUnitVectors(UP, ground(x).n);
      const sh = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), shimmy);
      obj.quaternion.copy(tilt).multiply(yaw).multiply(sh);
    };
    const c0 = this.crew.map((c) => c.position.clone());
    const cs0 = this.crew[0].scale.x;
    const s0 = santa.position.clone();
    this.wrench.forEach((w) => (w.visible = false));
    this.mendil.visible = true;
    // sıraya geçiş
    await this.tween(1.0, (t) => {
      const k = ease(t);
      this.dome.scale.setScalar(1 - k);
      this.crew.forEach((c, i) => {
        c.position.lerpVectors(c0[i], local(xs[i], FOOT_C, 0), k);
        c.position.y += Math.sin(k * Math.PI) * 0.8;
        c.scale.setScalar(lerp(cs0, CS, k));
        orient(c, xs[i], 0);
        c.userData.arms[0].rotation.z = lerp(0.35, 0.95, k);
        c.userData.arms[1].rotation.z = lerp(-0.35, -0.95, k);
      });
      santa.position.lerpVectors(s0, local(leadX, FOOT_S, 0), k);
      santa.position.y += Math.sin(k * Math.PI) * 1.0;
      orient(santa, leadX, 0);
      this.armL.position.set(-0.46, 0.0, 0);
      this.armL.rotation.z = lerp(0.6, 0.95, k);
      this.armR.rotation.z = lerp(-0.5, Math.PI - 0.25, k);
    });
    // senkron adımlar: sağa sola sway, her vuruşta hafif zıplama, 4. vuruşta ayak atma
    // bu sırada astronotlar sırayla ailelerine mesaj verir (veri setindeki family_message)
    const P = 1.5;
    this.bubbles = this.bubbles || [];
    let said = -1;
    const narrow = this.camera.aspect < 1.1;
    await this.tween(6.0, (t) => {
      const T = t * 6.0;
      const who = Math.min(3, Math.floor(T / 1.5));
      if (who !== said && this.crewMsgs[who]) {
        said = who;
        this.clearBubbles();
        const m = this.crewMsgs[who];
        const at = this.rocket.localToWorld(this.crew[who].position.clone()).add(new THREE.Vector3(narrow ? 0.4 : 0.9, narrow ? 1.9 : 1.6, 0.6));
        this.showBubble(`👩‍🚀 ${m.name}`, m.msg, '#1d5fd1', at, narrow ? 3.6 : 3.4);
      }
      const ph = (T % P) / P;
      const sway = Math.sin(T * Math.PI * 2 / P) * 0.09;
      const hop = Math.abs(Math.sin(T * Math.PI * 4 / P)) * 0.06;
      const kick = ph > 0.72 && ph < 0.98 ? Math.sin((ph - 0.72) / 0.26 * Math.PI) : 0;
      const shimmy = Math.sin(T * Math.PI * 4 / P) * 0.05;
      this.crew.forEach((c, i) => {
        const x = xs[i] + sway;
        this.placeShadow(i, x, WZ);
        c.position.copy(local(x, FOOT_C, hop));
        orient(c, x, shimmy);
        c.userData.legs[1].rotation.x = -kick * 0.9;
        c.userData.legs[0].rotation.x = 0;
      });
      const sx = leadX + sway;
      this.placeShadow(4, sx, WZ);
      santa.position.copy(local(sx, FOOT_S, hop * 0.8));
      orient(santa, sx, shimmy);
      this.legs[1].rotation.x = -kick * 0.9;
      this.armR.rotation.z = Math.PI - 0.25 + Math.sin(T * 8) * 0.25;
      this.mendil.rotation.z = T * 9;
    });
    this.clearBubbles();
  }


  reset() {
    this.clearBubbles();
    this.flying = false;
    this.cinematic = false;
    this.tweens.forEach((tw) => tw.resolve());
    this.tweens = [];
    this.flame.visible = false;
    this.rocket.position.set(0, 0, 0);
    this.rocket.rotation.set(0, 0, 0.22);
    this.ship.position.set(0, 0, 0);
    this.santa.position.copy(this.santaHome);
    this.santa.scale.setScalar(this.santaScale);
    this.santa.rotation.set(0, 0, 0);
    this.hatGroup.position.set(0, 0, 0);
    this.hatGroup.rotation.set(0, 0, 0);
    this.bonkGift.visible = false;
    this.bum.visible = false;
    this.bonkTag.visible = false;
    this.hohoTag.visible = false;
    if (this.mendil) this.mendil.visible = false;
    this.dome.scale.setScalar(1);
    if (this.crew) this.crew.forEach((c) => {
      c.rotation.set(0, 0, 0);
      c.scale.setScalar(1.15);
      c.position.copy(c.userData.home);
      c.userData.arms[0].rotation.z = 0.35;
      c.userData.arms[1].rotation.z = -0.35;
      c.userData.legs.forEach((l) => (l.rotation.x = 0));
    });
    if (this.earth) { this.earth.visible = false; this.feetShadows.forEach((f) => (f.visible = false)); }
    this.ship.rotation.set(0, 0, 0);
    this.armL.position.set(-0.42, 0.05, 0);
    this.armL.rotation.z = 0.6;
    this.armR.rotation.z = -0.5;
    this.legs.forEach((l) => (l.rotation.x = 0));
    this.wrench.forEach((w) => (w.visible = true));
    Object.values(this.bots).forEach((b) => (b.visible = false));
    Object.values(this.hatches).forEach((h) => (h.tag.visible = true));
    this.giftPool.forEach((g) => { g.life = 0; g.obj.visible = false; });
    this.emitter = null;
    this.setIdleCamera(true);
  }

  // ---------- döngü ----------
  loop() {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta()) * this.timeScale;
    const time = this.clock.elapsedTime;

    // tween'ler
    for (const tw of [...this.tweens]) {
      tw.t += this.skipping ? 1e9 : dt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.fn(k);
      if (k >= 1) {
        this.tweens.splice(this.tweens.indexOf(tw), 1);
        tw.resolve();
      }
    }

    // roket süzülme ve yön arızası sallantısı
    const broken = this.modules && this.modules.attitude.status !== 'nominal';
    if (!this.flying) {
      this.rocket.position.y = Math.sin(time * 1.2) * 0.12 + (this.shake ? Math.sin(time * 47) * this.shake : 0);
      this.rocket.position.x = this.shake ? Math.sin(time * 39) * this.shake : 0;
      this.ship.rotation.x = broken ? Math.sin(time * 1.7) * 0.18 : Math.sin(time * 0.8) * 0.04;
      this.ship.rotation.z = broken ? 0.2 + Math.sin(time * 1.3) * 0.08 : 0;
    }

    // kapaklar: açık kapak sallanır, ışık yanıp söner
    Object.values(this.hatches).forEach((h) => {
      h.open += ((h.target ?? 1) - h.open) * Math.min(1, dt * 4);
      h.hinge.rotation.x = -h.open * (1.9 + Math.sin(time * 3) * 0.08);
      const blink = h.state === 'done' ? true : Math.sin(time * 8) > 0;
      h.light.material.color.set(h.state === 'done' ? C.green : blink ? (h.state === 'half' ? C.yellow : C.red) : 0x3a0a0a);
    });

    // duman
    this.smoke.forEach((p) => {
      p.userData.t = (p.userData.t + dt * 0.5) % 1;
      const t = p.userData.t;
      p.position.set(-2.6 - t * 1.6, Math.sin(t * 6) * 0.2 + t * 0.6, 0);
      p.scale.setScalar(0.4 + t * 1.2);
      p.material.opacity = 0.7 * (1 - t);
    });

    // kıvılcımlar
    this.sparks.forEach((sp) => {
      if (!sp.visible) return;
      sp.userData.life -= dt;
      sp.position.addScaledVector(sp.userData.v, dt);
      sp.rotation.z += dt * 8;
      if (sp.userData.life <= 0) sp.visible = false;
    });

    // hediye ateşi
    if (this.emitter) {
      this.emitter.acc += this.emitter.rate * dt;
      while (this.emitter.acc >= 1 && this.emitter.left > 0) {
        this.spawnGift();
        this.emitter.acc -= 1;
        this.emitter.left--;
      }
      if (this.emitter.left <= 0) this.emitter = null;
    }
    this.giftPool.forEach((g) => {
      if (g.life <= 0) return;
      g.life -= dt;
      g.vel.y -= 2.2 * dt;
      g.vel.multiplyScalar(1 - 0.4 * dt);
      g.obj.position.addScaledVector(g.vel, dt);
      g.obj.rotation.x += g.spin.x * dt;
      g.obj.rotation.y += g.spin.y * dt;
      const age = 2.4 - g.life;
      g.obj.scale.setScalar(Math.min(1.2, 0.1 + age * 4) * (g.life < 0.4 ? g.life / 0.4 : 1));
      if (g.life <= 0) g.obj.visible = false;
    });

    // dekor
    this.decor.forEach((d) => (d.rotation.y += d.userData.spin * dt));
    this.ufos.forEach((u) => (u.position.y = u.userData.base + Math.sin(time * 1.1 + u.userData.phase) * 0.3));
    this.bigStars.forEach((s, i) => (s.rotation.z = Math.sin(time * 0.6 + i) * 0.3));
    if (this.crew && !this.flying) this.crew.forEach((a) => (a.rotation.z = Math.sin(time * 1.5 + a.userData.phase) * 0.12));
    if (this.globe && this.earth.visible) this.globe.rotation.y += dt * 0.08;

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
