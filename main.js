import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const errors = [];
window.addEventListener('error', e => errors.push(String(e.message)));
const rand = (a, b) => a + Math.random() * (b - a);
// deterministic RNG for level layout
let seed = 1337; const srand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------------- renderer / scene ----------------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
scene.background = new THREE.Color(0x67b94a);
scene.fog = new THREE.Fog(0x8fd16a, 38, 70);

const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.5, 200);
const CAM_PITCH = THREE.MathUtils.degToRad(50), CAM_DIST = 19;
const camOffset = new THREE.Vector3(0, Math.sin(CAM_PITCH) * CAM_DIST, Math.cos(CAM_PITCH) * CAM_DIST);

const hemi = new THREE.HemisphereLight(0xcfeaff, 0x5f8a2e, 1.35); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d0, 3.1);
sun.position.set(-9, 20, 7); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
scene.add(sun, sun.target);
const SUN_OFF = sun.position.clone();

// ---------------- procedural textures ----------------
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const radialTex = canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.75)'); gr.addColorStop(.6, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const blobTex = canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(.55, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const ringTex = canvasTex(256, 256, (g) => { const gr = g.createRadialGradient(128, 128, 60, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.72, 'rgba(255,255,255,0)'); gr.addColorStop(.86, 'rgba(255,255,255,1)'); gr.addColorStop(.93, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); });

const TILE = 1.5, N = 22, HALF = N * TILE / 2; // arena 33 x 33 units
const groundTex = canvasTex(2048, 2048, (g, W) => {
  const s = W / N;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const border = i === 0 || j === 0 || i === N - 1 || j === N - 1;
    const path = (Math.abs(i - N / 2 + .5) < 1.1 || Math.abs(j - N / 2 + .5) < 1.1) && !border;
    let base;
    if (border || path) base = ((i + j) & 1) ? '#f1cf8c' : '#e9c27a';
    else base = ((i + j) & 1) ? '#86d34f' : '#7cc847';
    const x = i * s, y = j * s;
    g.fillStyle = base; g.fillRect(x, y, s, s);
    // bevel: light top-left, dark bottom-right
    g.fillStyle = 'rgba(255,255,230,.22)'; g.fillRect(x, y, s, 4); g.fillRect(x, y, 4, s);
    g.fillStyle = 'rgba(40,60,10,.22)'; g.fillRect(x, y + s - 5, s, 5); g.fillRect(x + s - 5, y, 5, s);
    if (!(border || path)) {
      for (let k = 0; k < 9; k++) { // grass tufts
        const gx = x + 8 + srand() * (s - 16), gy = y + 8 + srand() * (s - 16);
        g.strokeStyle = srand() > .5 ? 'rgba(170,240,110,.75)' : 'rgba(60,140,40,.6)'; g.lineWidth = 2.4; g.lineCap = 'round';
        g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx - 3, gy - 7); g.moveTo(gx + 3, gy); g.lineTo(gx + 4, gy - 8); g.moveTo(gx + 6, gy); g.lineTo(gx + 9, gy - 6); g.stroke();
      }
      if (srand() > .86) { const fx = x + 12 + srand() * (s - 24), fy = y + 12 + srand() * (s - 24); const col = srand() > .5 ? '#fff3f8' : '#ffe04a';
        for (let p = 0; p < 5; p++) { g.fillStyle = col; g.beginPath(); g.arc(fx + Math.cos(p * 1.256) * 4, fy + Math.sin(p * 1.256) * 4, 3.2, 0, 7); g.fill(); }
        g.fillStyle = '#ff9a1f'; g.beginPath(); g.arc(fx, fy, 2.6, 0, 7); g.fill(); }
    } else {
      g.strokeStyle = 'rgba(150,100,40,.35)'; g.lineWidth = 2; // stone cracks
      if (srand() > .6) { g.beginPath(); const cx = x + srand() * s, cy = y + srand() * s; g.moveTo(cx, cy); g.lineTo(cx + 12, cy + 6); g.lineTo(cx + 18, cy + 2); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(x + s * .3, y + s * .3, s * .12, 0, 7); g.fill();
    }
  }
});
const outerTex = canvasTex(512, 512, (g, W) => { g.fillStyle = '#5fae3c'; g.fillRect(0, 0, W, W);
  for (let k = 0; k < 900; k++) { g.fillStyle = Math.random() > .5 ? 'rgba(120,200,80,.5)' : 'rgba(40,110,30,.45)'; g.beginPath(); g.arc(Math.random() * W, Math.random() * W, rand(2, 7), 0, 7); g.fill(); } });
outerTex.wrapS = outerTex.wrapT = THREE.RepeatWrapping; outerTex.repeat.set(14, 14);

const crateTex = canvasTex(256, 256, (g) => {
  g.fillStyle = '#c9843f'; g.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 4; p++) { g.fillStyle = p & 1 ? '#c07a38' : '#d4904a'; g.fillRect(24, 24 + p * 52, 208, 52); g.fillStyle = 'rgba(90,40,10,.45)'; g.fillRect(24, 24 + p * 52 + 49, 208, 3);
    g.strokeStyle = 'rgba(120,60,20,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(40 + p * 30, 34 + p * 52); g.bezierCurveTo(90, 40 + p * 52, 140, 30 + p * 52, 220, 44 + p * 52); g.stroke(); }
  g.save(); g.strokeStyle = '#8a4e1c'; g.lineWidth = 26; g.beginPath(); g.moveTo(30, 30); g.lineTo(226, 226); g.stroke(); g.strokeStyle = '#d99a55'; g.lineWidth = 16; g.stroke(); g.restore();
  g.lineWidth = 24; g.strokeStyle = '#7a4214'; g.strokeRect(12, 12, 232, 232); g.lineWidth = 12; g.strokeStyle = '#a7652a'; g.strokeRect(12, 12, 232, 232);
  for (const [cx, cy] of [[0, 0], [206, 0], [0, 206], [206, 206]]) { g.fillStyle = '#8b97a8'; g.fillRect(cx, cy, 50, 50); g.fillStyle = '#c6d1de'; g.fillRect(cx + 4, cy + 4, 42, 10); g.fillStyle = '#4b5668'; g.beginPath(); g.arc(cx + 25, cy + 28, 6, 0, 7); g.fill(); }
});
const stoneTex = canvasTex(256, 256, (g) => { g.fillStyle = '#e3b575'; g.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { const off = (r & 1) * 42; const x = c * 86 - off, y = r * 64;
    g.fillStyle = (r + c) & 1 ? '#eabf80' : '#ddae6c'; g.fillRect(x + 3, y + 3, 80, 58); g.fillStyle = 'rgba(255,245,210,.35)'; g.fillRect(x + 3, y + 3, 80, 6); g.fillStyle = 'rgba(120,70,20,.35)'; g.fillRect(x + 3, y + 55, 80, 6);
    if (x < 0) { g.fillStyle = (r + c) & 1 ? '#eabf80' : '#ddae6c'; g.fillRect(x + 259, y + 3, 80, 58); } } });

// ---------------- level ----------------
const ground = new THREE.Mesh(new THREE.PlaneGeometry(N * TILE, N * TILE), new THREE.MeshStandardMaterial({ map: groundTex, roughness: .92 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const outer = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ map: outerTex, roughness: 1 }));
outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02; outer.receiveShadow = true; scene.add(outer);

const colliders = []; // {x,z,hx,hz, obj, crate}
const wallCapMat = new THREE.MeshStandardMaterial({ color: 0xffe0a8, roughness: .8 });
const wallMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: .85 });
const wallGeo = new RoundedBoxGeometry(TILE, 1.25, TILE, 3, .16), capGeo = new RoundedBoxGeometry(TILE * 1.04, .26, TILE * 1.04, 3, .1);
function wall(i, j, h = 1) {
  const x = -HALF + (i + .5) * TILE, z = -HALF + (j + .5) * TILE;
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const b = new THREE.Mesh(wallGeo, wallMat); b.position.y = .62 * h; b.scale.y = h; b.castShadow = b.receiveShadow = true;
  const c = new THREE.Mesh(capGeo, wallCapMat); c.position.y = 1.25 * h + .05; c.castShadow = true; c.receiveShadow = true;
  g.add(b, c); scene.add(g); colliders.push({ x, z, hx: TILE / 2, hz: TILE / 2, obj: g });
}
// perimeter
for (let i = -1; i <= N; i++) { wallAt(i, -1); wallAt(i, N); }
for (let j = 0; j < N; j++) { wallAt(-1, j); wallAt(N, j); }
function wallAt(i, j) { wall(i, j, 1.15); }
// interior wall clusters (symmetric)
const interior = [[4, 4], [5, 4], [4, 5], [17, 4], [16, 4], [17, 5], [4, 17], [4, 16], [5, 17], [17, 17], [16, 17], [17, 16], [9, 6], [12, 6], [9, 15], [12, 15]];
interior.forEach(([i, j]) => wall(i, j));
// rocks
const rockMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b5, roughness: .7, flatShading: true });
function rock(x, z, s) { const geo = new THREE.IcosahedronGeometry(1, 1); const p = geo.attributes.position;
  for (let k = 0; k < p.count; k++) { const v = new THREE.Vector3().fromBufferAttribute(p, k); v.multiplyScalar(.8 + srand() * .35); v.y *= .7; p.setXYZ(k, v.x, v.y, v.z); }
  geo.computeVertexNormals(); const m = new THREE.Mesh(geo, rockMat); m.position.set(x, s * .35, z); m.scale.setScalar(s); m.rotation.y = srand() * 6; m.castShadow = m.receiveShadow = true; scene.add(m);
  colliders.push({ x, z, hx: s * .8, hz: s * .8, obj: m }); }
rock(-6.5, 3.2, .8); rock(6.8, -3.4, .85); rock(-2.8, -9.8, .6); rock(3.2, 10, .65);
// bushes
const bushes = [];
const bushMats = [0x3aa23a, 0x47b545, 0x2f8f34].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .75 }));
function bush(x, z, w = 3, d = 2) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) for (let k = 0; k < 2; k++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.62 + srand() * .2, 2), bushMats[(a + b + k) % 3]);
    m.position.set((a - (w - 1) / 2) * TILE * .62 + rand(-.2, .2), .48 + k * .3 + srand() * .15, (b - (d - 1) / 2) * TILE * .62 + rand(-.2, .2));
    m.scale.y = .85; m.castShadow = true; m.receiveShadow = true; g.add(m);
  }
  // highlight leaves
  for (let k = 0; k < w * d * 2; k++) { const l = new THREE.Mesh(new THREE.ConeGeometry(.16, .42, 5), bushMats[1]); l.position.set(rand(-w * .45, w * .45), .95 + srand() * .3, rand(-d * .45, d * .45)); l.rotation.set(rand(-.5, .5), 0, rand(-.5, .5)); g.add(l); }
  scene.add(g); bushes.push({ g, x, z, hw: w * .5, hd: d * .5, t: srand() * 6 });
}
bush(-10.5, -1.5, 2, 3); bush(10.5, 1.5, 2, 3); bush(-3.5, 8.6, 3, 1); bush(3.5, -8.6, 3, 1); bush(-11, 11, 2, 2); bush(11, -11, 2, 2);
// crates
const crates = [];
const crateGeo = new RoundedBoxGeometry(1.15, 1.15, 1.15, 2, .06), crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: .8 });
function crate(x, z) { const m = new THREE.Mesh(crateGeo, crateMat.clone()); m.position.set(x, .58, z); m.rotation.y = srand() * .3 - .15; m.castShadow = m.receiveShadow = true; scene.add(m);
  const c = { x, z, hx: .6, hz: .6, obj: m, crate: true, hp: 2, alive: true }; colliders.push(c); crates.push(c); }
crate(-5, -4.6); crate(-3.8, -4.6); crate(5, 4.6); crate(3.8, 4.6); crate(-8.6, 7.4); crate(8.6, -7.4);
// trees outside the arena
function tree(x, z, s) { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.22, .32, 1.6, 7), new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: .9 })); trunk.position.y = .8; trunk.castShadow = true; g.add(trunk);
  [[0, 2.2, 0, 1.25], [.6, 1.8, .3, .9], [-.55, 1.85, -.2, .95], [0, 2.9, 0, .8]].forEach(([a, b, c, r], k) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), bushMats[k % 3]); m.position.set(a, b, c); m.castShadow = true; g.add(m); });
  scene.add(g); }
for (let k = 0; k < 46; k++) { const a = k / 46 * Math.PI * 2; const r = HALF + 3.2 + srand() * 6; tree(Math.cos(a) * r * 1.05, Math.sin(a) * r, .9 + srand() * .6); }

// center evolution crystal fountain
const fountain = new THREE.Group(); scene.add(fountain);
const basinMat = new THREE.MeshStandardMaterial({ color: 0xd9dff0, roughness: .55, map: stoneTex });
const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.25, .55, 10), basinMat); basin.position.y = .27; basin.castShadow = basin.receiveShadow = true;
const rim = new THREE.Mesh(new THREE.TorusGeometry(1.95, .17, 8, 10), new THREE.MeshStandardMaterial({ color: 0xfff1d0, roughness: .5 })); rim.rotation.x = Math.PI / 2; rim.position.y = .56; rim.castShadow = true;
const water = new THREE.Mesh(new THREE.CircleGeometry(1.82, 32), new THREE.MeshStandardMaterial({ color: 0x9a3cff, emissive: 0x7a2ae0, emissiveIntensity: .9, roughness: .15, metalness: .1, transparent: true, opacity: .92 }));
water.rotation.x = -Math.PI / 2; water.position.y = .5;
const pillar = new THREE.Mesh(new THREE.CylinderGeometry(.32, .48, 1.0, 8), basinMat); pillar.position.y = .9; pillar.castShadow = true;
const crystalMat = new THREE.MeshPhysicalMaterial({ color: 0xe58cff, emissive: 0xb03cff, emissiveIntensity: 1.25, roughness: .12, metalness: .05, clearcoat: 1, flatShading: true });
const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.62, 0), crystalMat); crystal.scale.set(1, 1.7, 1); crystal.position.y = 2.35; crystal.castShadow = true;
const crystalGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex, color: 0xd070ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .8 })); crystalGlow.scale.set(3.6, 3.6, 1); crystalGlow.position.y = 2.35;
const miniCrystals = []; for (let k = 0; k < 5; k++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.2, 0), crystalMat); m.scale.y = 1.6; fountain.add(m); miniCrystals.push(m); }
const crystalLight = new THREE.PointLight(0xc060ff, 9, 9, 1.6); crystalLight.position.y = 2.2;
fountain.add(basin, rim, water, pillar, crystal, crystalGlow, crystalLight);
colliders.push({ x: 0, z: 0, hx: 2.1, hz: 2.1, obj: fountain, round: true });

// ---------------- particles ----------------
class Particles {
  constructor(max, blending) {
    this.max = max; this.n = 0; this.items = [];
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({ uniforms: { map: { value: radialTex }, scale: { value: innerHeight * .9 } }, transparent: true, depthWrite: false, blending,
      vertexShader: 'attribute float size; attribute vec4 color; varying vec4 vC; uniform float scale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*scale/-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC.rgb, vC.a*t.a); }' });
    this.mat = m; this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
  }
  emit(p) { if (this.items.length >= this.max) this.items.shift(); p.age = 0; p.vel = p.vel || new THREE.Vector3(); p.drag = p.drag ?? 1; p.grav = p.grav ?? 0; this.items.push(p); }
  update(dt) {
    const it = this.items; let w = 0;
    for (let k = 0; k < it.length; k++) { const p = it[k]; p.age += dt; if (p.age < p.life) it[w++] = p; }
    it.length = w;
    for (let k = 0; k < w; k++) { const p = it[k], t = p.age / p.life;
      p.vel.y -= p.grav * dt; p.vel.multiplyScalar(Math.pow(p.drag, dt)); p.p.addScaledVector(p.vel, dt);
      this.pos[k * 3] = p.p.x; this.pos[k * 3 + 1] = p.p.y; this.pos[k * 3 + 2] = p.p.z;
      const c = p.c0.clone().lerp(p.c1, t); this.col[k * 4] = c.r; this.col[k * 4 + 1] = c.g; this.col[k * 4 + 2] = c.b;
      this.col[k * 4 + 3] = (p.a ?? 1) * (t < .1 ? t / .1 : 1 - (t - .1) / .9);
      this.size[k] = p.s0 + (p.s1 - p.s0) * t; }
    const g = this.points.geometry; g.setDrawRange(0, w);
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = true;
  }
}
const fx = new Particles(2600, THREE.AdditiveBlending);
const smoke = new Particles(500, THREE.NormalBlending);
const C = (h) => new THREE.Color(h);
const FIRE0 = C(0xfff4a8), FIRE1 = C(0xff5a10), RED = C(0xc0200a), GOLD0 = C(0xfff6c0), GOLD1 = C(0xffa012), PURP0 = C(0xffd0ff), PURP1 = C(0x9a30ff);

// expanding ground rings / flashes
const rings = [];
function groundRing(pos, color, r0, r1, life, y = .08, op = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: ringTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: op }));
  m.rotation.x = -Math.PI / 2; m.position.set(pos.x, y, pos.z); scene.add(m); rings.push({ m, r0, r1, life, age: 0, op });
}
function flash(pos, color, s0, s1, life) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  m.position.copy(pos); scene.add(m); rings.push({ m, r0: s0, r1: s1, life, age: 0, op: 1, sprite: true });
}
function updateRings(dt) { for (let k = rings.length - 1; k >= 0; k--) { const r = rings[k]; r.age += dt; const t = r.age / r.life;
  if (t >= 1) { scene.remove(r.m); r.m.material.dispose(); if (!r.sprite) r.m.geometry.dispose(); rings.splice(k, 1); continue; }
  const e = 1 - Math.pow(1 - t, 3), s = r.r0 + (r.r1 - r.r0) * e; r.m.scale.set(s, s, s); r.m.material.opacity = r.op * (1 - t) * (t < .08 ? t / .08 : 1); } }

// pooled point lights for fireballs / explosions (fixed count -> no shader recompiles)
const lightPool = []; for (let k = 0; k < 4; k++) { const l = new THREE.PointLight(0xff8a2a, 0, 6, 1.8); scene.add(l); lightPool.push({ l, busy: false, fade: 0 }); }
function takeLight() { const s = lightPool.find(s => !s.busy) || lightPool[0]; s.busy = true; return s; }

// ---------------- world UI (DOM projected) ----------------
const worldUI = document.getElementById('world-ui');
const tmpV = new THREE.Vector3();
function toScreen(v) { tmpV.copy(v).project(camera); return [(tmpV.x * .5 + .5) * innerWidth, (-tmpV.y * .5 + .5) * innerHeight, tmpV.z]; }
function makeUnitUI(name, enemy, ammo) {
  const d = document.createElement('div'); d.className = 'unit-ui' + (enemy ? ' enemy' : '');
  d.innerHTML = '<div class="name-tag">' + name + '</div><div class="hp-bar"><div class="hp-fill"></div><div class="hp-num"></div></div>' + (ammo ? '<div class="ammo"><i><b></b></i><i><b></b></i><i><b></b></i></div>' : '');
  worldUI.appendChild(d); return { d, fill: d.querySelector('.hp-fill'), num: d.querySelector('.hp-num'), pips: [...d.querySelectorAll('.ammo i')] };
}
const dmgs = [];
function damageNumber(pos, text, cls = '') { const d = document.createElement('div'); d.className = 'dmg ' + cls; d.textContent = text; worldUI.appendChild(d);
  dmgs.push({ d, p: pos.clone().add(new THREE.Vector3(rand(-.3, .3), 0, 0)), age: 0, life: 1.0 }); }
function updateDmgs(dt) { for (let k = dmgs.length - 1; k >= 0; k--) { const n = dmgs[k]; n.age += dt; const t = n.age / n.life;
  if (t >= 1) { n.d.remove(); dmgs.splice(k, 1); continue; }
  const [x, y] = toScreen(n.p); const sc = t < .12 ? .6 + t / .12 * .7 : 1.3 - Math.min(.3, (t - .12) * 1.2);
  n.d.style.transform = 'translate(' + (x) + 'px,' + (y - 30 - t * 38) + 'px) translate(-50%,-50%) scale(' + sc + ')'; n.d.style.opacity = t > .7 ? 1 - (t - .7) / .3 : 1; } }

// ---------------- hero ----------------
const hero = { root: new THREE.Group(), pos: new THREE.Vector3(0, 0, 6), vel: new THREE.Vector3(), facing: Math.PI, targetFacing: Math.PI,
  hp: 3600, maxHp: 3600, ammo: 3, reload: 0, mega: 0, megaT: 0, scale: 1, speed: 5.4, attackT: -1, pendingShot: null, loco: 0, gems: 0, kos: 0, evo: 0 };
scene.add(hero.root);
const heroBlob = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
heroBlob.rotation.x = -Math.PI / 2; heroBlob.position.y = .03; hero.root.add(heroBlob);
// player ground ring + aim lane
const playerRing = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.2, 64), new THREE.MeshBasicMaterial({ color: 0x5fd6ff, transparent: true, opacity: .85, depthWrite: false }));
playerRing.rotation.x = -Math.PI / 2; playerRing.position.y = .05; hero.root.add(playerRing);
const ringInner = new THREE.Mesh(new THREE.CircleGeometry(1.02, 64), new THREE.MeshBasicMaterial({ color: 0x5fd6ff, transparent: true, opacity: .16, depthWrite: false }));
ringInner.rotation.x = -Math.PI / 2; ringInner.position.y = .045; hero.root.add(ringInner);
const RANGE = 9.5;
const laneTex = canvasTex(64, 512, (g) => { const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,.35)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 512); g.clearRect(6, 6, 52, 500); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(6, 6, 52, 500); });
const aimLane = new THREE.Mesh(new THREE.PlaneGeometry(1, RANGE), new THREE.MeshBasicMaterial({ map: laneTex, color: 0xffe0b0, transparent: true, depthWrite: false }));
aimLane.geometry.translate(0, RANGE / 2 + .6, 0); aimLane.rotation.x = Math.PI / 2; aimLane.material.side = THREE.DoubleSide;
const aimPivot = new THREE.Group(); aimPivot.position.y = .06; aimPivot.add(aimLane); aimPivot.visible = false; scene.add(aimPivot);
const heroUI = makeUnitUI('YOU', false, true);

// Mega form visuals
const runeTex = canvasTex(512, 512, (g) => { g.translate(256, 256); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 10;
  g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 236, 0, 7); g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 200, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 120, 0, 7); g.stroke();
  g.lineWidth = 6; for (let k = 0; k < 2; k++) { g.beginPath(); for (let p = 0; p <= 3; p++) { const a = p / 3 * Math.PI * 2 + k * Math.PI / 3 - Math.PI / 2; g.lineTo(Math.cos(a) * 196, Math.sin(a) * 196); } g.stroke(); }
  g.font = 'bold 34px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊ';
  for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; g.save(); g.rotate(a); g.translate(0, -218); g.fillText(runes[k], 0, 0); g.restore(); }
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * 160, Math.sin(a) * 160, 10, 0, 7); g.fill(); } });
const runeMat = new THREE.MeshBasicMaterial({ map: runeTex, color: 0xffa62a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0 });
const runeGround = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 4.0), runeMat); runeGround.rotation.x = -Math.PI / 2; runeGround.position.y = .07; hero.root.add(runeGround);
const runeBack = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), runeMat.clone()); runeBack.position.set(0, 1.45, -.75); hero.root.add(runeBack);
const auraSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex, color: 0xffb030, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); auraSprite.scale.set(3.0, 3.0, 1); auraSprite.position.set(0, 1.3, -.9); hero.root.add(auraSprite);
const megaLight = new THREE.PointLight(0xffaa33, 0, 7, 1.5); megaLight.position.y = 1.4; hero.root.add(megaLight);

let mixer, acts = {}, heroModel, heroHead;
const UPPER = /^(Spine|Spine01|Spine02|neck|Head|head_end|LeftShoulder|LeftArm|LeftForeArm|LeftHand|RightShoulder|RightArm|RightForeArm|RightHand)\./;
function splitClip(clip, upper) { const c = clip.clone(); c.tracks = c.tracks.filter(t => UPPER.test(t.name) === upper); c.name = clip.name + (upper ? '_upper' : '_lower'); return c; }

// ---------------- enemies ----------------
const enemies = [];
function slimeMesh(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(.72, 32, 24), new THREE.MeshPhysicalMaterial({ color, roughness: .22, clearcoat: 1, clearcoatRoughness: .15, sheen: .5, sheenColor: new THREE.Color(0xffffff), emissive: 0x000000 }));
  body.geometry.translate(0, .72, 0); body.scale.set(1, .82, 1); body.castShadow = true; g.add(body);
  const eyeW = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .2 }), eyeB = new THREE.MeshStandardMaterial({ color: 0x14102a, roughness: .1 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.17, 16, 12), eyeW); e.position.set(s * .24, .72, .58); e.scale.z = .6; g.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 10), eyeB); p.position.set(s * .23, .71, .68); g.add(p);
    const h = new THREE.Mesh(new THREE.SphereGeometry(.03, 8, 6), eyeW); h.position.set(s * .2, .76, .76); g.add(h);
    const brow = new THREE.Mesh(new RoundedBoxGeometry(.26, .06, .06, 1, .02), eyeB); brow.position.set(s * .24, .93, .62); brow.rotation.z = s * -.35; g.add(brow); }
  const shine = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 })); shine.position.set(-.32, 1.1, .3); shine.scale.set(1, .6, .6); g.add(shine);
  return { g, body, mats: [body.material] };
}
function golemMesh() {
  const g = new THREE.Group(); const stone = new THREE.MeshStandardMaterial({ color: 0x8c93a8, roughness: .75, flatShading: false });
  const moss = new THREE.MeshStandardMaterial({ color: 0x5fae3c, roughness: .9 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.2, 1.0, .9, 3, .2), stone); body.position.y = 1.0; body.castShadow = true;
  const head = new THREE.Mesh(new RoundedBoxGeometry(.8, .62, .7, 3, .18), stone); head.position.y = 1.78; head.castShadow = true;
  const mossCap = new THREE.Mesh(new RoundedBoxGeometry(.84, .14, .74, 2, .06), moss); mossCap.position.y = 2.06;
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x5ff0ff }); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(.16, .08, .05), eyeM); e.position.set(s * .17, 1.82, .36); g.add(e); }
  const rune = new THREE.Mesh(new THREE.CircleGeometry(.16, 6), eyeM); rune.position.set(0, 1.05, .46); g.add(rune);
  const arms = []; for (const s of [-1, 1]) { const a = new THREE.Mesh(new RoundedBoxGeometry(.42, .9, .42, 2, .14), stone); a.position.set(s * .86, .95, 0); a.castShadow = true; g.add(a); arms.push(a); }
  for (const s of [-1, 1]) { const l = new THREE.Mesh(new RoundedBoxGeometry(.42, .5, .46, 2, .12), stone); l.position.set(s * .3, .25, 0); l.castShadow = true; g.add(l); }
  g.add(body, head, mossCap);
  const eyeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex, color: 0x5ff0ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .7 })); eyeGlow.position.set(0, 1.82, .4); eyeGlow.scale.set(.9, .5, 1); g.add(eyeGlow);
  return { g, body, arms, mats: [stone] };
}
const ENEMY_DEFS = [
  { name: 'SLIMY', kind: 'slime', color: 0x5fe05a, hp: 1500, spawn: [-7, -6] },
  { name: 'GOOBY', kind: 'slime', color: 0xb36bff, hp: 1500, spawn: [7.5, -8] },
  { name: 'BLOOP', kind: 'slime', color: 0x46b8ff, hp: 1500, spawn: [-8, 9] },
  { name: 'ROCKO', kind: 'golem', hp: 2800, spawn: [8, 7.5] },
];
function spawnEnemy(def) {
  const v = def.kind === 'slime' ? slimeMesh(def.color) : golemMesh();
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(def.kind === 'slime' ? 1.9 : 2.2, def.kind === 'slime' ? 1.9 : 2.2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = .03; v.g.add(blob);
  scene.add(v.g);
  const e = { def, v, pos: new THREE.Vector3(def.spawn[0], 0, def.spawn[1]), home: new THREE.Vector3(def.spawn[0], 0, def.spawn[1]), hp: def.hp, alive: true, flash: 0, t: Math.random() * 6,
    wander: new THREE.Vector3(), wanderT: 0, facing: 0, ui: makeUnitUI(def.name, true, false), atkCd: 1, frozen: false, radius: def.kind === 'slime' ? .75 : .85, respawn: 0, squash: 0 };
  enemies.push(e); return e;
}
ENEMY_DEFS.forEach(spawnEnemy);

// gems
const gems = []; const gemGeo = new THREE.OctahedronGeometry(.32, 0);
const gemMat = new THREE.MeshPhysicalMaterial({ color: 0xe070ff, emissive: 0xa020ff, emissiveIntensity: 1.1, roughness: .1, clearcoat: 1, flatShading: true });
function dropGem(pos, vel) { const m = new THREE.Mesh(gemGeo, gemMat); m.scale.y = 1.45; m.castShadow = true; m.position.copy(pos); scene.add(m);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex, color: 0xd060ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .85 })); glow.scale.set(1.5, 1.5, 1); m.add(glow);
  gems.push({ m, vel: vel || new THREE.Vector3(rand(-2, 2), 6, rand(-2, 2)), t: Math.random() * 6, landed: false, age: 0 }); }

// ---------------- projectiles ----------------
const shots = [];
const coreGeo = new THREE.SphereGeometry(.2, 16, 12);
const SHOT = {
  nimble: { core: 0xfff2b0, coreS: 1.0, glow: 0xff5a0a, glowS: 1.7, speed: 14, light: 0xff7a22 },
  twin:   { core: 0xfff8d8, coreS: 1.2, glow: 0xff6a10, glowS: 2.0, speed: 17.5, light: 0xff8a2a, twin: true },
  magma:  { core: 0xffa030, coreS: 1.65, glow: 0xd8300a, glowS: 2.7, speed: 12, light: 0xff5a10 },
  mega:   { core: 0xffd060, coreS: 1.5, glow: 0xff6a00, glowS: 2.1, speed: 15, light: 0xffb040 },
};
const magmaCoreMat = new THREE.MeshStandardMaterial({ color: 0x3a1408, emissive: 0xff4a0a, emissiveIntensity: 1.6, roughness: .6, flatShading: true });
function spawnFireball(origin, dir, type, dmg) {
  const cfg = SHOT[type]; const g = new THREE.Group(); g.position.copy(origin);
  const core = type === 'magma' ? new THREE.Mesh(new THREE.IcosahedronGeometry(.2, 1), magmaCoreMat) : new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color: cfg.core }));
  core.scale.setScalar(cfg.coreS);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex, color: cfg.glow, transparent: true, depthWrite: false, opacity: .95 })); glow.scale.setScalar(cfg.glowS);
  const glow2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex, color: type === 'magma' ? 0xffb050 : 0xffe080, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); glow2.scale.setScalar(cfg.coreS * .85);
  if (type !== 'magma') core.material.transparent = true;
  core.renderOrder = 12; glow.renderOrder = 10; glow2.renderOrder = 11; g.add(glow, glow2, core); scene.add(g);
  let twins = null;
  if (cfg.twin) { twins = [0, 1].map(() => { const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex, color: 0xffd040, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); t.scale.setScalar(.75); t.renderOrder = 13; g.add(t); return t; }); }
  const L = takeLight(); L.l.color.set(cfg.light); L.l.intensity = type === 'mega' ? 7 : 9;
  shots.push({ g, glow, glowS: cfg.glowS, twins, core, dir: dir.clone().normalize(), speed: cfg.speed, dist: 0, range: RANGE, type, mega: type === 'mega', dmg, L, t: 0 });
}
function explode(pos, type) {
  const mega = type === 'mega', magma = type === 'magma', twin = type === 'twin';
  const p = pos.clone(); flash(p, mega ? 0xffb030 : magma ? 0xff5a10 : 0xff8a20, .5, mega ? 2.4 : magma ? 3.4 : twin ? 2.5 : 2.2, magma ? .38 : .28); flash(p, 0xfff0c0, .2, magma ? 1.2 : .8, .12);
  groundRing(new THREE.Vector3(p.x, 0, p.z), mega ? 0xffb030 : magma ? 0xff3a0a : 0xff6a1a, .4, mega ? 3.4 : magma ? 4.6 : twin ? 2.9 : 2.5, magma ? .65 : .5);
  if (magma) groundRing(new THREE.Vector3(p.x, 0, p.z), 0xffa020, .3, 2.6, .45, .1);
  for (let k = 0; k < (mega ? 26 : magma ? 44 : 32); k++) { const v = new THREE.Vector3(rand(-1, 1), rand(.2, 1.3), rand(-1, 1)).normalize().multiplyScalar(rand(3, magma ? 10 : 8));
    fx.emit({ p: p.clone(), vel: v, life: rand(.35, .7), s0: rand(.25, .45), s1: .05, c0: mega ? GOLD0 : FIRE0, c1: mega ? GOLD1 : FIRE1, drag: .05, grav: 9 }); }
  for (let k = 0; k < 12; k++) fx.emit({ p: p.clone().add(new THREE.Vector3(rand(-.3, .3), rand(0, .3), rand(-.3, .3))), vel: new THREE.Vector3(rand(-1.5, 1.5), rand(.5, 2), rand(-1.5, 1.5)), life: rand(.3, .55), s0: rand(.7, 1.1), s1: .2, c0: FIRE1, c1: RED, drag: .1 });
  if (magma) for (let k = 0; k < 18; k++) smoke.emit({ p: p.clone(), vel: new THREE.Vector3(rand(-5, 5), rand(3, 8), rand(-5, 5)), life: rand(.5, .9), s0: .28, s1: .12, c0: C(0x2a0e06), c1: C(0xff5a10), grav: 16, a: 1 });
  for (let k = 0; k < (magma ? 14 : 8); k++) smoke.emit({ p: p.clone(), vel: new THREE.Vector3(rand(-1, 1), rand(1, 2.2), rand(-1, 1)), life: rand(.7, 1.2), s0: .6, s1: magma ? 2.2 : 1.6, c0: C(0x5a4a40), c1: C(0x8a8a8a), a: .45, drag: .3 });
  const L = takeLight(); L.l.position.copy(p); L.l.color.set(0xffa040); L.l.intensity = mega ? 10 : 18; L.fade = mega ? .6 : 1;
  shake = Math.max(shake, mega || magma ? .28 : .16);
}
// evolution pillars
const pillarTex = canvasTex(64, 256, (g) => { const gr = g.createLinearGradient(0, 256, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 256); g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 7; k++) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(k * 9 + 2, 0, 3, 256); } });
pillarTex.wrapS = THREE.RepeatWrapping;
const pillars = [];
function evolutionBurst(big = true) {
  const p = hero.pos.clone();
  for (const [r, col, life, op] of [[1.1, 0xff9a20, .95, .55], [.55, 0xffd870, .8, .45]]) {
    const geo = new THREE.CylinderGeometry(r, r * 1.15, 11, 32, 1, true); geo.translate(0, 5.5, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: pillarTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(p.x, 0, p.z); scene.add(m); pillars.push({ m, age: 0, life, op });
  }
  groundRing(p, 0xffa020, .5, big ? 8 : 6, .85, .1); groundRing(p, 0xfff0a0, .3, 4.5, .6, .12);
  flash(p.clone().setY(1.6), 0xffb040, 1, 4.2, .35);
  for (let k = 0; k < 130; k++) { const a = Math.random() * Math.PI * 2, rr = rand(.2, 1.1);
    fx.emit({ p: p.clone().add(new THREE.Vector3(Math.cos(a) * rr, rand(0, .6), Math.sin(a) * rr)), vel: new THREE.Vector3(Math.cos(a) * rand(.5, 2.5), rand(3, 10), Math.sin(a) * rand(.5, 2.5)), life: rand(.6, 1.3), s0: rand(.25, .5), s1: .04, c0: GOLD0, c1: FIRE1, drag: .45 }); }
  for (let k = 0; k < 50; k++) { const a = Math.random() * Math.PI * 2, sp = rand(5, 9);
    fx.emit({ p: p.clone().setY(.3), vel: new THREE.Vector3(Math.cos(a) * sp, rand(.5, 2), Math.sin(a) * sp), life: rand(.4, .8), s0: .35, s1: .05, c0: FIRE0, c1: FIRE1, drag: .1, grav: 3 }); }
  hero.pop = 0; shake = Math.max(shake, .32);
}
function updatePillars(dt) { for (let k = pillars.length - 1; k >= 0; k--) { const q = pillars[k]; q.age += dt; const t = q.age / q.life;
  if (t >= 1) { scene.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); pillars.splice(k, 1); continue; }
  const w = t < .15 ? .3 + t / .15 * .9 : 1.2 - (t - .15) * .9; q.m.scale.set(w, .4 + Math.min(1, t * 4) * .8, w); q.m.material.opacity = q.op * (t < .1 ? t / .1 : 1 - (t - .1) / .9); q.m.material.map.offset.x += dt * .6; } }
let shake = 0;

// ---------------- input ----------------
const input = { move: new THREE.Vector2(), aim: null, aimActive: false, keys: {}, mouseAim: null, fireQueued: false, demoMove: null, demoAim: null };
// Brawl Stars-style floating joysticks: touch anywhere on the left half to move, right half to aim.
const STICK_R = 70, DEADZONE = .12, TAP_MS = 180, TAP_DRAG = .25;
function floatStick(el) {
  const knob = el.querySelector('.stick-knob'); let rest = null, off = { x: 0, y: 0 };
  const measure = () => { const t = el.style.transform; el.style.transform = 'none'; const r = el.getBoundingClientRect(); el.style.transform = t; rest = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  return {
    get rest() { if (!rest) measure(); return rest; }, measure,
    spawn(x, y) { if (!rest) measure(); el.classList.add('live'); el.style.transition = 'none'; off = { x: x - rest.x, y: y - rest.y }; el.style.transform = 'translate(' + off.x + 'px,' + off.y + 'px)'; },
    knob(dx, dy) { knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; },
    release() { el.classList.remove('live'); el.style.transition = 'transform .22s cubic-bezier(.2,.8,.3,1)'; el.style.transform = 'translate(0px,0px)'; knob.style.transition = 'transform .12s'; knob.style.transform = 'translate(0px,0px)'; setTimeout(() => { knob.style.transition = ''; }, 140); },
    set(x, y) { knob.style.transform = 'translate(' + x * STICK_R + 'px,' + y * STICK_R + 'px)'; },
  };
}
const moveStick = floatStick(document.getElementById('move-stick'));
const aimStick = floatStick(document.getElementById('aim-stick'));
addEventListener('resize', () => { moveStick.measure(); aimStick.measure(); });
const touches = new Map(); // pointerId -> {side, cx, cy, t0, maxD}
function stickVec(tch, e) { let dx = e.clientX - tch.cx, dy = e.clientY - tch.cy; const l = Math.hypot(dx, dy);
  if (l > STICK_R) { // drag the base along so the stick never "runs out" (Brawl Stars feel)
    const k = (l - STICK_R) / l; tch.cx += dx * k; tch.cy += dy * k; (tch.side === 'L' ? moveStick : aimStick).spawn(tch.cx, tch.cy); dx = e.clientX - tch.cx; dy = e.clientY - tch.cy; }
  return { dx, dy, m: Math.min(1, Math.hypot(dx, dy) / STICK_R) }; }
const UI_SEL = 'button,.super-btn,.evolve-btn,.round-btn,.hero-badge,.top-center,.top-right';
addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return; if (e.target.closest && e.target.closest(UI_SEL)) return;
  document.body.classList.add('touch');
  const side = e.clientX < innerWidth / 2 ? 'L' : 'R';
  for (const t of touches.values()) if (t.side === side) return; // one stick per side
  e.preventDefault(); touches.set(e.pointerId, { side, cx: e.clientX, cy: e.clientY, t0: performance.now(), maxD: 0 });
  (side === 'L' ? moveStick : aimStick).spawn(e.clientX, e.clientY);
  if (side === 'R') { input.aim = null; input.aimActive = true; }
}, { passive: false });
addEventListener('pointermove', e => { const t = touches.get(e.pointerId); if (!t) return; e.preventDefault();
  const v = stickVec(t, e); t.maxD = Math.max(t.maxD, v.m); const st = t.side === 'L' ? moveStick : aimStick; st.knob(v.dx, v.dy);
  const n = v.m > 1e-4 ? 1 / (v.m * STICK_R) : 0;
  if (t.side === 'L') { // deadzone + smooth analog response curve
    const a = v.m < DEADZONE ? 0 : Math.pow((v.m - DEADZONE) / (1 - DEADZONE), .8); input.move.set(v.dx * n * a, v.dy * n * a);
  } else { input.aim = v.m > TAP_DRAG ? new THREE.Vector2(v.dx * n * v.m, v.dy * n * v.m) : null; }
}, { passive: false });
function endTouch(e) { const t = touches.get(e.pointerId); if (!t) return; touches.delete(e.pointerId);
  if (t.side === 'L') { input.move.set(0, 0); moveStick.release(); return; }
  const quick = performance.now() - t.t0 < TAP_MS || t.maxD < TAP_DRAG;
  if (!quick && input.aim && input.aim.length() > .15) fireDir(new THREE.Vector3(input.aim.x, 0, input.aim.y)); else autoFire();
  input.aim = null; input.aimActive = false; aimStick.release(); }
addEventListener('pointerup', endTouch); addEventListener('pointercancel', endTouch);
document.getElementById('super-btn').addEventListener('pointerdown', () => activateMega());
addEventListener('keydown', e => { input.keys[e.code] = true; if (e.code === 'Space') { e.preventDefault(); activateMega(); } });
addEventListener('keyup', e => { input.keys[e.code] = false; });
const ray = new THREE.Raycaster(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), mouse = new THREE.Vector2();
canvas.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; mouse.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1); ray.setFromCamera(mouse, camera);
  const p = new THREE.Vector3(); if (ray.ray.intersectPlane(groundPlane, p)) input.mouseAim = p; });
canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0 && input.mouseAim) fireDir(input.mouseAim.clone().sub(hero.pos).setY(0)); });

function autoFire() { let best = null, bd = RANGE * .95; for (const e of enemies) if (e.alive) { const d = e.pos.distanceTo(hero.pos); if (d < bd) { bd = d; best = e; } }
  fireDir(best ? best.pos.clone().sub(hero.pos).setY(0) : new THREE.Vector3(Math.sin(hero.facing), 0, Math.cos(hero.facing))); }
function fireDir(dir) {
  if (hero.ammo < 1 || hero.attackT >= 0 && hero.attackT < .3 || dir.lengthSq() < 1e-4) return false;
  hero.ammo -= 1; dir.normalize(); hero.targetFacing = Math.atan2(dir.x, dir.z); hero.facing = hero.targetFacing;
  const a = acts.attack; a.reset(); a.time = .12; a.setEffectiveWeight(1); a.play();
  hero.attackT = 0; hero.pendingShot = { dir: dir.clone(), at: .2 }; return true;
}
function releaseShot(dir) {
  const st = hero.megaT > 0 ? 3 : hero.stage, type = STAGES[st].shot, dmg = STAGES[st].dmg;
  const origin = hero.pos.clone().add(new THREE.Vector3(0, Math.min(1.9, (hero.modelH || 2.5) * .5), 0)).addScaledVector(dir, .9);
  if (type === 'mega') { for (const ang of [-.22, 0, .22]) spawnFireball(origin, dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang), 'mega', dmg); }
  else spawnFireball(origin, dir, type, dmg);
  for (let k = 0; k < 14; k++) fx.emit({ p: origin.clone(), vel: dir.clone().multiplyScalar(rand(2, 5)).add(new THREE.Vector3(rand(-1.5, 1.5), rand(-.5, 1.5), rand(-1.5, 1.5))), life: rand(.15, .3), s0: .45, s1: .05, c0: FIRE0, c1: FIRE1, drag: .02 });
}
function activateMega() {
  if (hero.mega < 1 || hero.megaT > 0) return false;
  hero.mega = 0; hero.megaT = 9; hero.ammo = 3;
  groundRing(hero.pos, 0xffa020, .5, 9, .9, .1); groundRing(hero.pos, 0xffe080, .3, 6, .7, .12);
  flash(hero.pos.clone().setY(1.2), 0xffc040, 1, 4.5, .4);
  for (let k = 0; k < 120; k++) { const a = Math.random() * Math.PI * 2, s = rand(5, 11);
    fx.emit({ p: hero.pos.clone().setY(.3), vel: new THREE.Vector3(Math.cos(a) * s, rand(.5, 3), Math.sin(a) * s), life: rand(.5, 1), s0: rand(.35, .6), s1: .08, c0: GOLD0, c1: GOLD1, drag: .08, grav: 2 }); }
  for (const e of enemies) if (e.alive) { const d = e.pos.distanceTo(hero.pos); if (d < 5) { hitEnemy(e, 400, false); e.pos.add(e.pos.clone().sub(hero.pos).setY(0).normalize().multiplyScalar(1.4)); } }
  const b = document.getElementById('banner'); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  shake = .45; return true;
}
function hitEnemy(e, dmg, mega) {
  e.hp -= dmg; e.flash = 1; e.squash = 1; damageNumber(e.pos.clone().setY(e.def.kind === 'slime' ? 2.35 : 3.1), String(dmg), mega ? 'big' : '');
  hero.mega = Math.min(1, hero.mega + (hero.megaT > 0 ? 0 : .14));
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  e.alive = false; e.respawn = 6; hero.kos++; e.v.g.visible = false; e.ui.d.style.display = 'none';
  const col = e.def.kind === 'slime' ? new THREE.Color(e.def.color) : C(0x9aa3b5);
  for (let k = 0; k < 40; k++) smoke.emit({ p: e.pos.clone().setY(.8), vel: new THREE.Vector3(rand(-4, 4), rand(2, 7), rand(-4, 4)), life: rand(.5, .9), s0: .45, s1: .15, c0: col, c1: col.clone().multiplyScalar(.6), grav: 14, drag: .3, a: .95 });
  groundRing(e.pos, 0xffffff, .3, 3, .5);
  for (let k = 0; k < 2; k++) dropGem(e.pos.clone().setY(1));
}

// ---------------- collision helpers ----------------
function blocked(x, z, r) { for (const c of colliders) { if (c.crate && !c.alive) continue;
  if (c.round) { if (Math.hypot(x - c.x, z - c.z) < c.hx + r) return c; continue; }
  if (Math.abs(x - c.x) < c.hx + r && Math.abs(z - c.z) < c.hz + r) return c; } return null; }
function moveWithCollide(pos, dx, dz, r) {
  // sub-stepped circle-vs-box / circle-vs-circle resolution: push out along the contact normal so the hero slides around corners
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * .5)));
  for (let s = 0; s < n; s++) { pos.x += dx / n; pos.z += dz / n;
    for (let it = 0; it < 2; it++) for (const c of colliders) { if (c.crate && !c.alive) continue;
      if (c.round) { const ox = pos.x - c.x, oz = pos.z - c.z, d = Math.hypot(ox, oz), R = c.hx + r; if (d < R && d > 1e-5) { pos.x = c.x + ox / d * R; pos.z = c.z + oz / d * R; } continue; }
      const qx = THREE.MathUtils.clamp(pos.x, c.x - c.hx, c.x + c.hx), qz = THREE.MathUtils.clamp(pos.z, c.z - c.hz, c.z + c.hz);
      let ox = pos.x - qx, oz = pos.z - qz, d = Math.hypot(ox, oz);
      if (d < r) { if (d < 1e-5) { const px = c.hx - Math.abs(pos.x - c.x), pz = c.hz - Math.abs(pos.z - c.z);
          if (px < pz) pos.x = c.x + (Math.sign(pos.x - c.x) || 1) * (c.hx + r); else pos.z = c.z + (Math.sign(pos.z - c.z) || 1) * (c.hz + r); continue; }
        const k = (r - d) / d; pos.x += ox * k; pos.z += oz * k; } } }
  const lim = HALF - r; pos.x = THREE.MathUtils.clamp(pos.x, -lim, lim); pos.z = THREE.MathUtils.clamp(pos.z, -lim, lim); }

// ---------------- HUD refs ----------------
const $ = id => document.getElementById(id);
const hud = { gem: $('gem-count'), ko: $('ko-count'), timer: $('timer'), sfill: $('super-fill'), spct: $('super-pct'), sbtn: $('super-btn'), evoFill: $('evo-fill'), evoText: $('evo-text'), stageLabel: $('stage-label'), ribbon: document.querySelector('.stage-ribbon'), pips: [...document.querySelectorAll('.evo-pips i')], lvl: document.querySelector('.lvl-gem'), evoNext: $('evo-next'), evoBtn: $('evolve-btn'), portrait: document.querySelector('.portrait img'), lastStage: -1 };
let matchTime = 150, lastGems = -1;

// ---------------- update ----------------
let time = 0;
function update(dt) {
  time += dt; matchTime = Math.max(0, matchTime - dt);
  // --- input -> movement
  let mv = new THREE.Vector2();
  if (input.demoMove) mv.copy(input.demoMove);
  else { mv.copy(input.move); const k = input.keys; mv.x += (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0); mv.y += (k.KeyS ? 1 : 0) - (k.KeyW ? 1 : 0); }
  if (mv.length() > 1) mv.normalize();
  const target = new THREE.Vector3(mv.x, 0, mv.y).multiplyScalar(hero.speed * (hero.megaT > 0 ? 1.1 : 1));
  const accel = target.lengthSq() > hero.vel.lengthSq() ? 20 : 26; hero.vel.lerp(target, 1 - Math.exp(-accel * dt)); hero.moveMag = mv.length();
  moveWithCollide(hero.pos, hero.vel.x * dt, hero.vel.z * dt, .55);
  const spd = hero.vel.length();
  const aimingNow = input.demoAim || (input.aimActive && input.aim && input.aim.length() > .15);
  if (aimingNow) { const ad = input.demoAim || input.aim; hero.targetFacing = Math.atan2(ad.x, ad.y); }
  else if (spd > .4 && !(hero.attackT >= 0 && hero.attackT < .45)) hero.targetFacing = Math.atan2(hero.vel.x, hero.vel.z);
  let df = hero.targetFacing - hero.facing; df = Math.atan2(Math.sin(df), Math.cos(df)); hero.facing += df * (1 - Math.exp(-(aimingNow ? 28 : 18) * dt));
  hero.root.position.copy(hero.pos); hero.root.rotation.y = 0; if (heroModel) heroModel.rotation.y = hero.facing;
  // bush hiding (translucent while inside)
  let inBush = false; for (const b of bushes) if (Math.abs(hero.pos.x - b.x) < b.hw * 1.0 && Math.abs(hero.pos.z - b.z) < b.hd * 1.0) inBush = true;
  // --- locomotion blend (1D blend tree: idle <-> run by speed) + upper-body attack layer
  if (mixer) {
    const b = THREE.MathUtils.clamp(spd / hero.speed, 0, 1); hero.loco += (b - hero.loco) * (1 - Math.exp(-dt / .12));
    let atkW = 0;
    if (hero.attackT >= 0) { hero.attackT += dt; const t = hero.attackT; atkW = t < .06 ? t / .06 : (t > .5 ? Math.max(0, 1 - (t - .5) / .16) : 1);
      if (hero.pendingShot && t >= hero.pendingShot.at) { releaseShot(hero.pendingShot.dir); hero.pendingShot = null; }
      if (t > .66) { hero.attackT = -1; acts.attack.stop(); } }
    const w = hero.loco;
    acts.idleL.setEffectiveWeight(1 - w); acts.runL.setEffectiveWeight(w);
    acts.idleU.setEffectiveWeight((1 - w) * (1 - atkW)); acts.runU.setEffectiveWeight(w * (1 - atkW));
    acts.attack.setEffectiveWeight(atkW);
    const rs = THREE.MathUtils.lerp(.8, 1.12, THREE.MathUtils.clamp(hero.moveMag || b, 0, 1)); acts.runL.timeScale = acts.runU.timeScale = rs;
    mixer.update(dt);
    // footstep dust puffs on run contact frames (phase 0 and .5 of the run cycle)
    const dur = acts.runL.getClip().duration || 1, ph = (acts.runL.time % dur) / dur;
    if (w > .55 && spd > hero.speed * .5) { const prev = hero.stepPh ?? ph;
      for (const c of [0, .5]) { const crossed = c === 0 ? ph < prev : prev < .5 && ph >= .5; if (!crossed) continue;
        const side = c === 0 ? 1 : -1, f = hero.facing, bk = hero.vel.clone().setY(0).normalize().multiplyScalar(-.35), sx = Math.cos(f) * .22 * side, sz = -Math.sin(f) * .22 * side, s = hero.modelH ? hero.modelH / 2.4 : 1;
        for (let k = 0; k < 7; k++) smoke.emit({ p: new THREE.Vector3(hero.pos.x + sx + bk.x + rand(-.12, .12), .2, hero.pos.z + sz + bk.z + rand(-.12, .12)), vel: new THREE.Vector3(-hero.vel.x * .12 + rand(-.6, .6), rand(.4, 1.1), -hero.vel.z * .12 + rand(-.6, .6)), life: rand(.5, .8), s0: .75 * s, s1: 1.7 * s, c0: C(0xffffff), c1: C(0xeee6d6), a: 1, drag: .9 }); } }
    hero.stepPh = ph;
  }
  // reload
  if (hero.ammo < 3) { hero.reload += dt * (hero.megaT > 0 ? 1.8 : 1); if (hero.reload >= 1.1) { hero.reload = 0; hero.ammo = Math.min(3, hero.ammo + 1); } } else hero.reload = 0;
  // mega form
  if (hero.megaT > 0) hero.megaT = Math.max(0, hero.megaT - dt); const megaOn = hero.megaT > 0 || hero.stage === 3;
  syncModel();
  const targetScale = 1; // real per-stage models carry their own size hero.scale += (targetScale - hero.scale) * (1 - Math.exp(-8 * dt));
  hero.pop = Math.min(1, hero.pop + dt / .5); const pt = hero.pop, popS = pt < .35 ? .55 + .62 * (pt / .35) : 1.17 - .17 * Math.min(1, (pt - .35) / .5);
  if (heroModel) heroModel.scale.setScalar(heroModel.userData.base * hero.scale * popS);
  const ringS = STAGES[Math.max(0, curModelIdx)].ring;
  const mk = (hero.megaT <= 0 && hero.stage === 3) ? 1 : megaOn ? Math.min(1, hero.megaT > 8.6 ? (9 - hero.megaT) / .4 : 1) * (hero.megaT < .5 ? hero.megaT / .5 : 1) : 0;
  runeMat.opacity = mk * .95; runeBack.material.opacity = mk * .8; runeGround.rotation.z = time * 1.2; runeBack.rotation.z = -time * .9;
  runeGround.scale.setScalar(ringS); runeBack.scale.setScalar(ringS); runeBack.position.y = (hero.modelH || 2.5) * .62; runeBack.position.z = -.75 * ringS; auraSprite.position.y = (hero.modelH || 2.5) * .5;
  auraSprite.material.opacity = mk * (.14 + .04 * Math.sin(time * 12)); megaLight.intensity = mk * 3;
  if (megaOn) { for (let k = 0; k < 3; k++) { const a = Math.random() * Math.PI * 2, r = rand(.3, .85) * hero.scale;
      fx.emit({ p: hero.pos.clone().add(new THREE.Vector3(Math.cos(a) * r, rand(0, .4), Math.sin(a) * r)), vel: new THREE.Vector3(0, rand(1.5, 3.2), 0), life: rand(.5, .9), s0: rand(.2, .34), s1: .03, c0: GOLD0, c1: GOLD1, drag: .5 }); }
    if (Math.random() < .5) { const a = Math.random() * Math.PI * 2; fx.emit({ p: hero.pos.clone().add(new THREE.Vector3(Math.cos(a) * 1.7, .1, Math.sin(a) * 1.7)), vel: new THREE.Vector3(0, rand(.8, 1.5), 0), life: .7, s0: .25, s1: .05, c0: GOLD0, c1: FIRE1 }); } }
  // flame crest embers (always, subtle)
  if (heroHead && Math.random() < .35) { const hp = new THREE.Vector3(); heroHead.getWorldPosition(hp); hp.y += .35 * hero.scale;
    fx.emit({ p: hp.add(new THREE.Vector3(rand(-.12, .12), 0, rand(-.12, .12))), vel: new THREE.Vector3(rand(-.2, .2), rand(.6, 1.2), rand(-.2, .2)), life: rand(.4, .7), s0: .14, s1: .02, c0: FIRE0, c1: FIRE1 }); }
  // aim lane
  let aimDir = null;
  if (input.demoAim) aimDir = new THREE.Vector3(input.demoAim.x, 0, input.demoAim.y);
  else if (input.aimActive && input.aim && input.aim.length() > .15) aimDir = new THREE.Vector3(input.aim.x, 0, input.aim.y);
  aimPivot.visible = !!aimDir; if (aimDir) { aimPivot.position.set(hero.pos.x, .06, hero.pos.z); aimPivot.rotation.y = Math.atan2(aimDir.x, aimDir.z); aimLane.material.color.set(megaOn ? 0xffd060 : 0xffe0b0); aimLane.scale.x = megaOn ? 2.6 : 1; }
  playerRing.material.color.set(megaOn ? 0xffc040 : 0x5fd6ff); ringInner.material.color.copy(playerRing.material.color);
  playerRing.scale.setScalar(ringS); ringInner.scale.setScalar(ringS);
  // --- shots
  for (let k = shots.length - 1; k >= 0; k--) { const s = shots[k]; s.t += dt; const step = s.speed * dt; s.g.position.addScaledVector(s.dir, step); s.dist += step;
    s.glow.material.rotation += dt * 8; const fl = 1 + .12 * Math.sin(s.t * 40); s.glow.scale.setScalar(s.glowS * fl);
    if (s.twins) { const side = new THREE.Vector3(s.dir.z, 0, -s.dir.x); s.twins.forEach((tw, ti) => { const a = s.t * 24 + ti * Math.PI; tw.position.copy(side).multiplyScalar(Math.cos(a) * .42).add(new THREE.Vector3(0, Math.sin(a) * .42, 0)); }); }
    if (s.type === 'magma') { s.core.rotation.x += dt * 9; s.core.rotation.y += dt * 6; if (Math.random() < .6) smoke.emit({ p: s.g.position.clone().addScaledVector(s.dir, -.6), vel: new THREE.Vector3(rand(-.3, .3), rand(.6, 1.4), rand(-.3, .3)), life: .7, s0: .5, s1: 1.2, c0: C(0x3a2a24), c1: C(0x7a7470), a: .5, drag: .4 }); }
    s.L.l.position.copy(s.g.position);
    // ember trail
    for (let q = 0; q < 2; q++) smoke.emit({ p: s.g.position.clone().addScaledVector(s.dir, -rand(.35, .8)), vel: new THREE.Vector3(rand(-.4, .4), rand(.2, .8), rand(-.4, .4)), life: rand(.22, .38), s0: s.mega ? .55 : .45, s1: .08, c0: s.mega ? C(0xffc23a) : C(0xff9a1a), c1: C(0xd8300a), a: .9, drag: .2 });
    for (let q = 0; q < (s.mega ? 3 : 4); q++) { fx.emit({ p: s.g.position.clone().addScaledVector(s.dir, -rand(0, step)).add(new THREE.Vector3(rand(-.08, .08), rand(-.08, .08), rand(-.08, .08))),
      vel: new THREE.Vector3(rand(-.6, .6), rand(.2, 1.2), rand(-.6, .6)), life: rand(.25, .5), s0: s.mega ? rand(.4, .55) : rand(.4, .6), s1: .04, c0: s.mega ? GOLD0 : FIRE0, c1: s.mega ? FIRE1 : RED, drag: .2 }); }
    if (!s.mega && Math.random() < .25) smoke.emit({ p: s.g.position.clone().addScaledVector(s.dir, -1.0), vel: new THREE.Vector3(0, .8, 0), life: .6, s0: .3, s1: .8, c0: C(0x6a4a3a), c1: C(0x9a9a9a), a: .25 });
    let hit = null, hitE = null; const sp = s.g.position;
    for (const e of enemies) if (e.alive && Math.hypot(sp.x - e.pos.x, sp.z - e.pos.z) < e.radius + .25) { hitE = e; break; }
    if (!hitE) hit = blocked(sp.x, sp.z, .15);
    if (hitE || hit || s.dist >= s.range) {
      explode(sp, s.type);
      if (hitE) { hitE.pos.addScaledVector(s.dir, .35); hitEnemy(hitE, s.dmg, s.type === 'mega' || s.type === 'magma'); }
      else if (hit && hit.crate) hitCrate(hit);
      scene.remove(s.g); s.L.busy = false; s.L.l.intensity = 0; shots.splice(k, 1); } }
  for (const L of lightPool) if (!L.busy && L.fade > 0) { L.fade -= dt * 4; L.l.intensity = Math.max(0, L.fade) * 18; }
  // --- enemies
  for (const e of enemies) {
    if (!e.alive) { e.respawn -= dt; if (e.respawn <= 0) { e.alive = true; e.hp = e.def.hp; e.pos.copy(e.home); e.v.g.visible = true; e.ui.d.style.display = ''; groundRing(e.pos, 0xffffff, .2, 2, .4); } continue; }
    e.t += dt;
    if (!e.frozen) {
      const toH = hero.pos.clone().sub(e.pos).setY(0), d = toH.length(); let dir = new THREE.Vector3();
      if (d < 7 && !inBush) { if (d > 1.7) dir.copy(toH).normalize(); else { e.atkCd -= dt; if (e.atkCd <= 0) { e.atkCd = 1.4; e.squash = 1; const dmg = e.def.kind === 'golem' ? 420 : 260; hero.hp = Math.max(400, hero.hp - dmg); damageNumber(hero.pos.clone().setY(3.0), String(dmg), ''); } } }
      else { e.wanderT -= dt; if (e.wanderT <= 0) { e.wanderT = rand(1.5, 3); e.wander.set(rand(-3, 3), 0, rand(-3, 3)).add(e.home); } const tw = e.wander.clone().sub(e.pos); if (tw.length() > .3) dir.copy(tw.normalize()).multiplyScalar(.55); }
      const sp = e.def.kind === 'slime' ? 2.6 : 1.9; moveWithCollide(e.pos, dir.x * sp * dt, dir.z * sp * dt, e.radius);
      if (dir.lengthSq() > .01) { const tf = Math.atan2(dir.x, dir.z); let dd = tf - e.facing; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); e.facing += dd * (1 - Math.exp(-8 * dt)); }
    }
    e.flash = Math.max(0, e.flash - dt * 5); e.squash = Math.max(0, e.squash - dt * 3);
    e.v.g.position.copy(e.pos); e.v.g.rotation.y = e.facing;
    if (e.def.kind === 'slime') { const hop = Math.abs(Math.sin(e.t * 5)); e.v.body.position.y = hop * .18; const sq = 1 + .12 * Math.sin(e.t * 10) + e.squash * .25 * Math.sin(e.squash * 18);
      e.v.body.scale.set(1 / Math.sqrt(sq), .82 * sq, 1 / Math.sqrt(sq)); e.v.g.children.forEach((c, i) => { if (i > 0 && c.type === 'Mesh' && c.geometry.type !== 'PlaneGeometry') c.position.y = c.userData.y0 ?? (c.userData.y0 = c.position.y), c.position.y = c.userData.y0 + hop * .18; }); }
    else { e.v.arms.forEach((a, i) => a.rotation.x = Math.sin(e.t * 4 + i * Math.PI) * .5); e.v.g.position.y = Math.abs(Math.sin(e.t * 4)) * .06; }
    for (const m of e.v.mats) { m.emissive.setRGB(e.flash, e.flash, e.flash); }
    e.v.g.scale.setScalar(1 + e.flash * .1);
  }
  // --- crates
  for (const c of crates) if (c.alive && c.shake > 0) { c.shake -= dt; c.obj.position.x = c.x + Math.sin(c.shake * 60) * .05 * c.shake * 4; }
  // --- gems
  for (let k = gems.length - 1; k >= 0; k--) { const g = gems[k]; g.t += dt; g.age += dt;
    if (!g.landed) { g.vel.y -= 18 * dt; g.m.position.addScaledVector(g.vel, dt); if (g.m.position.y <= .7) { g.m.position.y = .7; g.landed = true; } }
    else g.m.position.y = .75 + Math.sin(g.t * 3) * .14;
    g.m.rotation.y += dt * 2.4;
    if (Math.random() < .12) fx.emit({ p: g.m.position.clone().add(new THREE.Vector3(rand(-.3, .3), rand(-.2, .3), rand(-.3, .3))), vel: new THREE.Vector3(0, .6, 0), life: .6, s0: .18, s1: .02, c0: PURP0, c1: PURP1 });
    if (g.age > .5 && g.m.position.distanceTo(hero.pos.clone().setY(.75)) < 1.1) { scene.remove(g.m); gems.splice(k, 1); hero.gems++; hero.evo = Math.min(10, hero.evo + 1);
      hero.mega = Math.min(1, hero.mega + (hero.megaT > 0 ? 0 : .25)); damageNumber(hero.pos.clone().setY(3.0), '+1 GEM', 'gem');
      for (let q = 0; q < 18; q++) fx.emit({ p: hero.pos.clone().setY(1), vel: new THREE.Vector3(rand(-2, 2), rand(1, 3), rand(-2, 2)), life: .5, s0: .3, s1: .03, c0: PURP0, c1: PURP1, drag: .1 }); } }
  // --- fountain
  crystal.rotation.y += dt * .9; crystal.position.y = 2.35 + Math.sin(time * 1.6) * .15; crystalGlow.position.y = crystal.position.y; crystalGlow.material.opacity = .65 + .15 * Math.sin(time * 3);
  miniCrystals.forEach((m, i) => { const a = time * .7 + i / 5 * Math.PI * 2; m.position.set(Math.cos(a) * 1.15, 1.4 + Math.sin(time * 2 + i) * .15, Math.sin(a) * 1.15); m.rotation.y += dt * 2; });
  water.material.emissiveIntensity = .8 + .2 * Math.sin(time * 2);
  if (Math.random() < .4) fx.emit({ p: new THREE.Vector3(rand(-1.5, 1.5), .55, rand(-1.5, 1.5)), vel: new THREE.Vector3(0, rand(.6, 1.6), 0), life: rand(.8, 1.4), s0: .2, s1: .03, c0: PURP0, c1: PURP1 });
  fountainTimer -= dt; if (fountainTimer <= 0 && gems.length < 6) { fountainTimer = 7; const a = Math.random() * Math.PI * 2; dropGem(new THREE.Vector3(0, 2.3, 0), new THREE.Vector3(Math.cos(a) * 2.6, 7, Math.sin(a) * 2.6)); }
  for (const b of bushes) { b.t += dt; b.g.rotation.z = Math.sin(b.t * 1.3) * .015; }
  fx.update(dt); smoke.update(dt); updateRings(dt); updatePillars(dt); updateDmgs(dt);
  // camera follow
  const look = hero.vel.clone().multiplyScalar(.16); if (aimDir) look.addScaledVector(aimDir.clone().normalize(), .7); hero.look = (hero.look || new THREE.Vector3()).lerp(look, 1 - Math.exp(-4 * dt));
  const camT = hero.pos.clone().add(new THREE.Vector3(0, 0, .6)).add(hero.look); camTarget.lerp(camT, 1 - Math.exp(-7 * dt));
  shake = Math.max(0, shake - dt * 1.6);
  camera.position.copy(camTarget).add(camOffset).add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(shake * .35));
  camera.lookAt(camTarget.x, camTarget.y + .6, camTarget.z);
  sun.position.copy(camTarget).add(SUN_OFF); sun.target.position.copy(camTarget);
  if (heroModel) heroModel.traverse(o => { if (o.isMesh) { o.material.transparent = inBush; o.material.opacity = inBush ? .55 : 1; } });
}
let fountainTimer = 3; const camTarget = new THREE.Vector3(0, 0, 6);
function hitCrate(c) { c.hp--; c.shake = .25; c.obj.material.emissive.setRGB(.5, .3, .1); setTimeout(() => c.obj.material.emissive.setRGB(0, 0, 0), 90);
  if (c.hp <= 0) { c.alive = false; scene.remove(c.obj); for (let k = 0; k < 26; k++) smoke.emit({ p: c.obj.position.clone(), vel: new THREE.Vector3(rand(-4, 4), rand(2, 7), rand(-4, 4)), life: rand(.5, 1), s0: .35, s1: .12, c0: C(0xc9843f), c1: C(0x7a4214), grav: 14, a: 1 });
    dropGem(c.obj.position.clone()); } }

// ---------------- HUD sync ----------------
function syncHUD() {
  // hero world UI
  if (heroModel) { const [x, y] = toScreen(hero.pos.clone().setY((hero.modelH || 2.5) * hero.scale + .3));
    heroUI.d.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-100%)';
    heroUI.fill.style.width = 'calc(' + (hero.hp / hero.maxHp * 100) + '% - 4px)'; heroUI.num.textContent = Math.round(hero.hp);
    heroUI.pips.forEach((p, i) => { const f = i < hero.ammo ? 1 : (i === Math.floor(hero.ammo) ? hero.reload / 1.1 : 0); p.firstChild.style.width = (f * 100) + '%'; p.classList.toggle('full', f >= 1); }); }
  for (const e of enemies) if (e.alive) { const [x, y] = toScreen(e.pos.clone().setY(e.def.kind === 'slime' ? 1.75 : 2.55));
    e.ui.d.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-100%)'; e.ui.fill.style.width = 'calc(' + Math.max(0, e.hp / e.def.hp * 100) + '% - 4px)'; e.ui.num.textContent = Math.max(0, Math.round(e.hp)); }
  if (hero.gems !== lastGems) { hud.gem.textContent = hero.gems; if (lastGems >= 0) { hud.gem.parentElement.classList.remove('pop'); void hud.gem.offsetWidth; hud.gem.parentElement.classList.add('pop'); } lastGems = hero.gems; }
  hud.ko.textContent = hero.kos; const mt = Math.ceil(matchTime); hud.timer.textContent = Math.floor(mt / 60) + ':' + String(mt % 60).padStart(2, '0');
  const megaOn = hero.megaT > 0, m = megaOn ? hero.megaT / 9 : hero.mega;
  hud.sfill.style.strokeDashoffset = 339.3 * (1 - m); hud.spct.textContent = megaOn ? Math.ceil(hero.megaT) + 's' : Math.floor(hero.mega * 100) + '%';
  hud.sbtn.classList.toggle('ready', hero.mega >= 1 && !megaOn); hud.sbtn.classList.toggle('active', megaOn);
  const stIdx = hero.megaT > 0 ? 3 : hero.stage;
  if (hud.lastStage !== stIdx) { hud.lastStage = stIdx; const isMega = stIdx === 3;
    hud.stageLabel.textContent = STAGES[stIdx].label; hud.ribbon.classList.toggle('mega', isMega);
    hud.pips.forEach((pp, k) => { pp.classList.toggle('on', isMega || k <= stIdx); pp.classList.toggle('mega', isMega); });
    hud.lvl.textContent = isMega ? 'M' : String(stIdx + 1); hud.evoNext.textContent = '→ ' + STAGES[(hero.stage + 1) % 4].label;
    if (models[stIdx] && models[stIdx].portrait) hud.portrait.src = models[stIdx].portrait; }
  if (models[stIdx] && models[stIdx].portrait && hud.portrait.src !== models[stIdx].portrait && !hud.portrait.src.startsWith('data:')) hud.portrait.src = models[stIdx].portrait;
  hud.evoFill.style.width = (hero.evo * 10) + '%'; hud.evoText.textContent = 'EVOLVE ' + hero.evo + '/10';
  document.body.classList.toggle('ammo-ready', hero.ammo >= 1);
}

// ---------------- hero models: 4 real evolution stages ----------------
const STAGES = [
  { file: 'assets/fire_stage1.glb', label: 'STAGE 1', hp: 3600, dmg: 560, shot: 'nimble', ring: 1.0 },
  { file: 'assets/fire_stage2.glb', label: 'STAGE 2', hp: 4400, dmg: 680, shot: 'twin', ring: 1.1 },
  { file: 'assets/fire_stage3.glb', label: 'STAGE 3', hp: 5300, dmg: 820, shot: 'magma', ring: 1.22 },
  { file: 'assets/fire_mega.glb', label: 'MEGA FORM', hp: 6400, dmg: 820, shot: 'mega', ring: 1.3 },
];
const HERO_UNIT = 2.5; // world height of Stage 1; later stages keep their true relative size from Blender
const loader = new GLTFLoader();
const models = []; let unitScale = 0, curModelIdx = -1;
hero.stage = 0; hero.pop = 1; hero.modelH = 2.5;
// tiny offscreen renderer for HUD portraits (one per stage, rendered from the real model)
let portraitR = null;
function makePortrait(holder, head, h) {
  try {
    if (!portraitR) { portraitR = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); portraitR.setSize(192, 192, false); portraitR.outputColorSpace = THREE.SRGBColorSpace; portraitR.toneMapping = THREE.NeutralToneMapping; }
    const ps = new THREE.Scene(); ps.add(new THREE.HemisphereLight(0xffffff, 0x8a5a3a, 2.2)); const dl = new THREE.DirectionalLight(0xfff0d8, 2.6); dl.position.set(1.5, 2.5, 3); ps.add(dl);
    ps.add(holder); holder.updateMatrixWorld(true);
    const hp = new THREE.Vector3(); head.getWorldPosition(hp);
    const tgt = hp.clone().add(new THREE.Vector3(0, h * .1, 0));
    const cam = new THREE.PerspectiveCamera(28, 1, .05, 50); cam.position.copy(tgt).add(new THREE.Vector3(h * .28, h * .04, h * 1.02)); cam.lookAt(tgt);
    portraitR.render(ps, cam); const url = portraitR.domElement.toDataURL('image/png'); ps.remove(holder); return url;
  } catch (e) { return null; }
}
function buildModel(gltf, i) {
  const scn = gltf.scene; scn.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(scn);
  if (!unitScale) unitScale = HERO_UNIT / (box.max.y - box.min.y);
  const holder = new THREE.Group(); holder.name = 'hero_stage_' + i; holder.add(scn); scn.position.y = -box.min.y; holder.userData.base = unitScale; holder.scale.setScalar(unitScale);
  let head = null;
  scn.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; const m = o.material; if (m.map) m.map.anisotropy = 8; m.envMapIntensity = .9; m.side = THREE.FrontSide; }
    if (o.isBone && o.name === 'Head') head = o; });
  const mixer = new THREE.AnimationMixer(scn), acts = {};
  const clip = n => gltf.animations.find(a => a.name === n);
  const idle = clip('anim_idle'), run = clip('anim_run'), atk = clip('anim_attack');
  acts.idleL = mixer.clipAction(splitClip(idle, false)); acts.runL = mixer.clipAction(splitClip(run, false));
  acts.idleU = mixer.clipAction(splitClip(idle, true)); acts.runU = mixer.clipAction(splitClip(run, true));
  acts.attack = mixer.clipAction(splitClip(atk, true)); acts.attack.setLoop(THREE.LoopOnce, 1); acts.attack.clampWhenFinished = true;
  for (const k of ['idleL', 'runL', 'idleU', 'runU']) acts[k].play();
  const height = (box.max.y - box.min.y) * unitScale;
  const portrait = head ? makePortrait(holder, head, height) : null;
  return { holder, mixer, acts, head, height, portrait, clips: gltf.animations.map(a => a.name), feetY: box.min.y, rawH: box.max.y - box.min.y };
}
function loadStage(i) {
  if (!STAGES[i].promise) STAGES[i].promise = new Promise((res, rej) => loader.load(STAGES[i].file, g => { models[i] = buildModel(g, i); res(models[i]); },
    undefined, e => { errors.push('GLB ' + STAGES[i].file + ': ' + (e && e.message || e)); rej(e); }));
  return STAGES[i].promise;
}
function useModel(i) {
  const m = models[i]; if (!m || curModelIdx === i) return;
  if (heroModel) hero.root.remove(heroModel);
  heroModel = m.holder; mixer = m.mixer; acts = m.acts; heroHead = m.head; curModelIdx = i; hero.modelH = m.height;
  heroModel.rotation.y = hero.facing; hero.attackT = -1; hero.pendingShot = null; acts.attack.stop();
  hero.root.add(heroModel); window.__clips = m.clips;
}
// swap to the wanted model (base stage, or the real Mega model while the Mega timer runs)
function syncModel() {
  const want = hero.megaT > 0 ? 3 : hero.stage;
  if (want !== curModelIdx) {
    if (models[want]) { useModel(want); evolutionBurst(); hud.evoBtn.classList.remove('loading'); }
    else { loadStage(want); hud.evoBtn.classList.add('loading'); }
  } else hud.evoBtn.classList.remove('loading');
}
function evolve(to) {
  hero.stage = to ?? (hero.stage + 1) % 4; hero.megaT = 0;
  const st = STAGES[hero.stage]; hero.maxHp = st.hp; hero.hp = st.hp; hero.ammo = 3;
  hud.lastStage = -1; syncModel(); return hero.stage;
}
const ready = loadStage(0).then(() => useModel(0));
// preload the evolutions in the background right after Stage 1 is on screen (sequential so Stage 1 gets the bandwidth first)
const preloadAll = ready.then(() => new Promise(r => setTimeout(r, 300))).then(() => loadStage(1)).then(() => loadStage(2)).then(() => loadStage(3))
  .then(() => { if (portraitR) { portraitR.dispose(); portraitR.forceContextLoss(); portraitR = null; } }).catch(() => {});
document.getElementById('evolve-btn').addEventListener('pointerdown', e => { e.stopPropagation(); evolve(); });
addEventListener('keydown', e => { if (e.code === 'KeyE' && !e.repeat) evolve(); });
// ---------------- loop ----------------
let manual = false, last = performance.now();
function frame(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; if (!manual && heroModel) update(dt); render(); requestAnimationFrame(frame); }
function render() { syncHUD(); renderer.render(scene, camera); }
requestAnimationFrame(frame);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fx.mat.uniforms.scale.value = smoke.mat.uniforms.scale.value = innerHeight * .9; });
ready.then(() => { document.getElementById('loading').classList.add('hide'); camera.position.copy(camTarget).add(camOffset); camera.lookAt(camTarget); });

// ---------------- demo hook (for deterministic screenshots / testing) ----------------
window.__demo = {
  ready, errors,
  manual(on = true) { manual = on; last = performance.now(); },
  advance(sec, dt = 1 / 60) { const n = Math.round(sec / dt); for (let k = 0; k < n; k++) update(dt); render(); },
  setHero(x, z, facingDeg) { hero.pos.set(x, 0, z); hero.vel.set(0, 0, 0); if (facingDeg != null) hero.facing = hero.targetFacing = THREE.MathUtils.degToRad(facingDeg); camTarget.set(x, 0, z + .6); },
  move(x, z) { input.demoMove = (x || z) ? new THREE.Vector2(x, z) : null; moveStick.set(x * .8, z * .8); },
  tap() { autoFire(); },
  aim(x, z) { input.demoAim = (x || z) ? new THREE.Vector2(x, z).normalize() : null; if (input.demoAim) aimStick.set(input.demoAim.x * .75, input.demoAim.y * .75); else aimStick.set(0, 0); },
  fire(x, z) { hero.ammo = Math.max(hero.ammo, 1); return fireDir(new THREE.Vector3(x, 0, z)); },
  fillMega(v = 1) { hero.mega = v; }, mega() { hero.mega = 1; return activateMega(); },
  enemy(i, x, z, frozen = true, facingDeg = 0) { const e = enemies[i]; e.pos.set(x, 0, z); e.frozen = frozen; e.facing = THREE.MathUtils.degToRad(facingDeg); },
  freezeEnemies(f = true) { enemies.forEach(e => e.frozen = f); },
  set(o) { Object.assign(hero, o); },
  evolve(to) { return evolve(to); }, preloadAll,
  modelInfo() { return models.map((m, i) => m ? { i, h: +m.height.toFixed(3), rawH: +m.rawH.toFixed(3), feetY: +m.feetY.toFixed(3), clips: m.clips.join(','), portrait: !!m.portrait } : null); },
  state() { return { input: { move: [input.move.x, input.move.y], aimActive: input.aimActive, touches: touches.size }, stage: hero.stage, model: curModelIdx, loaded: models.map(m => !!m), maxHp: hero.maxHp, clips: window.__clips, hero: { x: hero.pos.x, z: hero.pos.z, ammo: hero.ammo, mega: hero.mega, megaT: hero.megaT, scale: hero.scale, loco: hero.loco },
    weights: mixer ? Object.fromEntries(Object.entries(acts).map(([k, a]) => [k, +a.getEffectiveWeight().toFixed(2)])) : null,
    enemies: enemies.map(e => ({ n: e.def.name, hp: e.hp, alive: e.alive })), shots: shots.length, particles: fx.items.length, smoke: smoke.items.length, stepPh: hero.stepPh, errors,
    gl: renderer.getContext().getParameter(renderer.getContext().VERSION), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; },
};
