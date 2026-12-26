/* ==========================================================================
   Kainat Asghar — portfolio world
   One continuous Three.js world; the page scroll drives a camera through a
   "station" per section. cannon-es runs the physics for the hero letters and
   the Knockdown tower. Press D for the engine debug view.
   ========================================================================== */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const root = document.documentElement;
const canvas = document.getElementById('world');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let isMobile = matchMedia('(max-width: 820px)').matches;
const tScale = reduced ? 0.3 : 1;

// light = the night-editor theme in daylight (off-white, ink, lime); dark = the original theme
const DARK = root.dataset.theme === 'dark';
const pick = (light, dark) => (DARK ? dark : light);
const C = DARK ? {
  bg: 0x07080b, accent: 0xc6ff3d, ink: 0xe9e9e2, cyan: 0x3de0ff, amber: 0xffb53d,
  red: 0xff4d5e, violet: 0x9b7bff, blue: 0x3d7bff, steel: 0x5a6170, dark: 0x14171e,
  orange: 0xff7a45, pink: 0xff4d8d, yellow: 0xffd23d, sage: 0x7fbf7a, cream: 0xe9e9e2,
} : {
  bg: 0xf2f2ec, accent: 0xc6ff3d, ink: 0x22252b, cyan: 0x2a8ea3, amber: 0xc98a1c,
  red: 0xd64553, violet: 0x8b6cf2, blue: 0x4a6fd8, steel: 0x9a9da4, dark: 0x22252b,
  orange: 0xf08a4b, pink: 0xe5679a, yellow: 0xe8c547, sage: 0x6fa05c, cream: 0xfafaf6,
};
// lime is too pale for thin lines and small marks on a light page, so those use a deeper lime
C.deep = DARK ? C.accent : 0x6f9f00;
const ACCENT = new THREE.Color(C.accent);
const UP = new THREE.Vector3(0, 1, 0);

/* ---------- small math ---------- */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t) => t * t * t;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const easeOutBounce = (t) => {
  const n1 = 7.5625, d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
};
const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

/* ---------- sound hooks (see sound.js; silent unless the visitor turns it on) ---------- */
const _pv = new THREE.Vector3();
// 1 when the sound's source is in the current shot, fading to 0 as you scroll away from it
function proximity(pos) {
  const d = Math.hypot(pos.x - _target.x, pos.y - _target.y, pos.z - _target.z);
  return 1 - smooth(clamp((d - 10) / 22));
}
const _sp = new THREE.Vector3();
/** a named effect from sound.js, placed and faded by where it happens */
function sfx(name, pos, vol = 1, opt) {
  const s = window.kdSound;
  if (!s || !s.isOn() || !s.play) return;
  const v = vol * proximity(pos);
  if (v < 0.02) return;
  _sp.copy(pos).project(camera);
  s.play(name, v, Math.min(1, Math.max(-1, _sp.x)) * 0.7, opt);
}
function clack(pos, v, pitch = 1) {
  const s = window.kdSound;
  if (!s || !s.isOn()) return;
  const vol = Math.min(1, Math.max(0.08, v / 10)) * proximity(pos);
  if (vol < 0.02) return;
  _pv.set(pos.x, pos.y, pos.z).project(camera);
  s.tock(vol, Math.min(1, Math.max(-1, _pv.x)) * 0.8, pitch * (0.9 + Math.random() * 0.22));
}

/* ---------- renderer ---------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  if (!renderer.getContext()) throw new Error('no context');
} catch (err) {
  root.classList.add('no-webgl');
  dispatchEvent(new Event('kd:ready'));
  throw err;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.setClearColor(C.bg, 1);
renderer.shadowMap.enabled = !isMobile;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = pick(0.95, 1.05);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(C.bg, 30, 80);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 500);

const hemi = new THREE.HemisphereLight(pick(0xffffff, 0xcfe0ff), pick(0xc9cbc2, 0x101014), pick(1.0, 1.0));
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, pick(2.7, 2.4));
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const rim = new THREE.PointLight(pick(0xffffff, C.accent), pick(14, 40), 40, 2);
scene.add(rim);

// canvas textures below draw text, so give the web fonts a moment to arrive
await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);

/* ---------- debug registry ---------- */
const debug = { on: false, mats: new Set(), hooks: [] };
const track = (m) => { debug.mats.add(m); return m; };
const std = (color, o = {}) => track(new THREE.MeshStandardMaterial({
  color, roughness: o.rough ?? 0.55, metalness: o.metal ?? 0.05, flatShading: !!o.flat,
  emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 1,
  transparent: !!o.transparent, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide,
}));
function setDebug(on) {
  debug.on = on;
  debug.mats.forEach((m) => { m.wireframe = on; });
  debug.hooks.forEach((f) => f(on));
}
addEventListener('kd:debug', (e) => setDebug(!!e.detail));

const mesh = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; };

/* ---------- textures ---------- */
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const DOT = dotTexture();

function textSprite(text, { size = 44, color = pick('#22252b', '#e9e9e2'), weight = 500, font = 'JetBrains Mono', height = 0.6 } = {}) {
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  const f = `${weight} ${size}px "${font}", monospace`;
  x.font = f;
  c.width = Math.ceil(x.measureText(text).width) + 24;
  c.height = Math.ceil(size * 1.5);
  x.font = f; x.fillStyle = color; x.textBaseline = 'middle';
  x.fillText(text, 12, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  spr.scale.set((c.width / c.height) * height, height, 1);
  return spr;
}

/* ---------- grid platform ---------- */
const platformMats = [];
function makePlatform(radius, cell = 1) {
  const g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uRadius: { value: radius }, uCell: { value: cell }, uDebug: { value: 0 },
      uAccent: { value: new THREE.Color(C.cyan) }, uFogFar: { value: 80 },
    },
    vertexShader: /* glsl */`
      varying vec3 vW; varying vec2 vL;
      void main(){ vL = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uRadius, uCell, uDebug, uFogFar; uniform vec3 uAccent;
      varying vec3 vW; varying vec2 vL;
      float grid(vec2 p){ vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p); return 1.0 - min(min(g.x, g.y), 1.0); }
      void main(){
        float r = length(vL) / uRadius;
        float fade = 1.0 - smoothstep(0.3, 1.0, r);
        float minor = grid(vW.xz / uCell);
        float major = grid(vW.xz / (uCell * 5.0));
        float d = distance(cameraPosition, vW);
        float fog = 1.0 - smoothstep(uFogFar * 0.6, uFogFar, d);
        ${DARK ? `
        vec3 base = vec3(0.04, 0.045, 0.058);
        vec3 lineC = mix(vec3(0.2, 0.22, 0.27), uAccent, uDebug * 0.85);
        vec3 col = base + lineC * (minor * (0.3 + uDebug * 0.3) + major * 0.6);
        gl_FragColor = vec4(col, fade * fog * 0.95);` : `
        vec3 lineC = mix(vec3(0.09, 0.1, 0.11), uAccent, uDebug * 0.9);
        float a = minor * (0.07 + uDebug * 0.1) + major * (0.16 + uDebug * 0.12);
        gl_FragColor = vec4(lineC, a * fade * fog);`}
      }`,
  });
  platformMats.push(mat);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 72), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.renderOrder = -1;
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.8, 48), new THREE.ShadowMaterial({ opacity: pick(0.28, 0.4), depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.003;
  shadow.receiveShadow = true;
  g.add(disc, shadow);
  return g;
}
debug.hooks.push((on) => platformMats.forEach((m) => { m.uniforms.uDebug.value = on ? 1 : 0; }));

/* ==========================================================================
   Physics
   ========================================================================== */
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -22, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;
world.solver.iterations = 24;
world.defaultContactMaterial.friction = 0.45;
world.defaultContactMaterial.restitution = 0.12;

function addGround(P, hx, hz) {
  const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(hx, 0.5, hz)), position: new CANNON.Vec3(P.x, P.y - 0.5, P.z) });
  b.userData = { kind: 'ground' };
  world.addBody(b);
  return b;
}

let T = 0;          // world time (s)
let DT = 0;         // last frame dt
const breakQueue = [];
const blockSets = [];
const _m4 = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);
const _col = new THREE.Color();
const _v = new THREE.Vector3();

/** A set of rigid blocks that rest frozen (static) in a designed shape, break
 *  into dynamic bodies when hit, and fly back home when rebuilt. */
class BlockSet {
  constructor({ geometry, material, half, blocks, baseColor, killY, pitch = 1 }) {
    this.blocks = blocks;
    this.pitch = pitch;
    this.killY = killY;
    this.lastHit = -1e9;
    this.mesh = new THREE.InstancedMesh(geometry, material, blocks.length);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.flash = new Float32Array(blocks.length);
    this.baseColors = [];
    this.groups = new Map();
    blocks.forEach((bk, i) => {
      const body = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(half.x, half.y, half.z)) });
      body.position.set(bk.pos.x, bk.pos.y, bk.pos.z);
      body.quaternion.set(bk.quat.x, bk.quat.y, bk.quat.z, bk.quat.w);
      body.updateAABB(); // static bodies never refresh this on their own, so measure it at the real position now
      body.sleepSpeedLimit = 0.3;
      body.sleepTimeLimit = 0.5;
      body.userData = { kind: 'block', set: this, index: i };
      body.addEventListener('collide', (e) => this.onCollide(i, e));
      world.addBody(body);
      bk.body = body; bk.anim = null; bk.hidden = false;
      if (!this.groups.has(bk.group)) this.groups.set(bk.group, { broken: false, members: [], supports: [] });
      this.groups.get(bk.group).members.push(i);
      const c = new THREE.Color(baseColor(i, bk));
      this.baseColors.push(c);
      this.mesh.setColorAt(i, c);
      _m4.compose(bk.pos, bk.quat, _s);
      this.mesh.setMatrixAt(i, _m4);
    });
    blockSets.push(this);
  }

  get broken() { for (const g of this.groups.values()) if (g.broken) return true; return false; }

  onCollide(i, e) {
    const bk = this.blocks[i];
    const iv = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (iv > 1.2) clack(bk.body.position, iv, this.pitch);
    const g = this.groups.get(bk.group);
    if (g.broken || bk.anim) return;
    const other = e.body;
    const ud = other.userData || {};
    let strong = ud.kind === 'ball';
    if (!strong && ud.kind === 'block' && other.type === CANNON.Body.DYNAMIC) strong = other.velocity.length() > 5.5;
    if (!strong) return;
    const c = e.contact;
    breakQueue.push({
      set: this, group: bk.group,
      point: new THREE.Vector3(c.bi.position.x + c.ri.x, c.bi.position.y + c.ri.y, c.bi.position.z + c.ri.z),
      vel: new THREE.Vector3(other.velocity.x, other.velocity.y, other.velocity.z),
    });
  }

  breakGroup(gid, point, vel, power = 1) {
    const g = this.groups.get(gid);
    if (!g || g.broken) return;
    g.broken = true;
    this.lastHit = T;
    for (const i of g.members) {
      const bk = this.blocks[i];
      const b = bk.body;
      bk.anim = null;
      b.collisionFilterMask = -1;
      b.type = CANNON.Body.DYNAMIC;
      b.mass = 1;
      b.updateMassProperties();
      b.wakeUp();
      b.updateSolveMassProperties();
      b.aabbNeedsUpdate = true;
      const d = Math.hypot(b.position.x - point.x, b.position.y - point.y, b.position.z - point.z);
      const f = Math.max(0, 1 - d / 4.5) * power;
      b.velocity.set(vel.x * 0.3 * f + rand(-1, 1), vel.y * 0.3 * f + rand(0, 2.5) * f, vel.z * 0.3 * f + rand(-1, 1));
      b.angularVelocity.set(rand(-6, 6) * f, rand(-6, 6) * f, rand(-6, 6) * f);
      this.flash[i] = 1;
    }
    for (const s of g.supports) this.breakGroup(s, point, vel.clone().multiplyScalar(0.3), 0.4);
  }

  breakAll(point, vel) { for (const gid of this.groups.keys()) this.breakGroup(gid, point, vel); }

  toStatic(bk) {
    const b = bk.body;
    b.wakeUp();
    b.type = CANNON.Body.STATIC;
    b.mass = 0;
    b.updateMassProperties();
    b.velocity.setZero();
    b.angularVelocity.setZero();
    b.updateSolveMassProperties();
  }

  animate(i, from, fromQ, delay, dur, mode) {
    const bk = this.blocks[i];
    this.toStatic(bk);
    bk.body.collisionFilterMask = 0;
    bk.hidden = false;
    bk.anim = { from: from.clone(), fromQ: fromQ.clone(), t0: T + delay, dur, mode };
  }

  rebuildAll() {
    let k = 0;
    for (const g of this.groups.values()) {
      if (!g.broken) continue;
      g.broken = false;
      for (const i of g.members) {
        const bk = this.blocks[i];
        const b = bk.body;
        const from = bk.hidden ? bk.pos.clone().add(new THREE.Vector3(rand(-2, 2), 14, rand(-2, 2))) : new THREE.Vector3(b.position.x, b.position.y, b.position.z);
        const fromQ = new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        this.animate(i, from, fromQ, k * 0.01 + rand(0, 0.15), 1.1, 'rebuild');
        this.flash[i] = 0.8;
        k++;
      }
    }
    if (k) window.kdSound?.shimmer(proximity(this.blocks[0].pos));
  }

  intro(delay = 0) {
    const order = this.blocks.map((b, i) => i).sort((a, b) => this.blocks[a].pos.x - this.blocks[b].pos.x);
    order.forEach((i, k) => {
      const bk = this.blocks[i];
      const from = bk.pos.clone().add(new THREE.Vector3(rand(-3, 3), rand(12, 20), rand(-3, 3)));
      const fromQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)));
      this.animate(i, from, fromQ, delay + k * 0.012 + rand(0, 0.12), 1.0, 'drop');
    });
  }

  update(dt) {
    const n = this.blocks.length;
    for (let i = 0; i < n; i++) {
      const bk = this.blocks[i];
      const b = bk.body;
      if (bk.anim) {
        const a = bk.anim;
        let t = (T - a.t0) / a.dur;
        if (t < 0) { _p.copy(a.from); _q.copy(a.fromQ); }
        else {
          t = Math.min(1, t);
          if (a.mode === 'drop') {
            const e = easeOutCubic(t);
            _p.set(lerp(a.from.x, bk.pos.x, e), lerp(a.from.y, bk.pos.y, easeOutBounce(t)), lerp(a.from.z, bk.pos.z, e));
            _q.slerpQuaternions(a.fromQ, bk.quat, easeOutCubic(Math.min(1, t * 1.4)));
          } else {
            const e = easeInOutCubic(t);
            _p.lerpVectors(a.from, bk.pos, e);
            _p.y += Math.sin(Math.PI * e) * 2.2;
            _q.slerpQuaternions(a.fromQ, bk.quat, e);
          }
          if (t >= 1) { bk.anim = null; b.collisionFilterMask = -1; _p.copy(bk.pos); _q.copy(bk.quat); }
        }
        b.position.set(_p.x, _p.y, _p.z);
        b.quaternion.set(_q.x, _q.y, _q.z, _q.w);
        b.aabbNeedsUpdate = true;
      } else {
        _p.set(b.position.x, b.position.y, b.position.z);
        _q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        if (!bk.hidden && b.type === CANNON.Body.DYNAMIC && b.position.y < this.killY) {
          bk.hidden = true;
          b.collisionFilterMask = 0;
          b.sleep();
        }
      }
      _s.setScalar(bk.hidden ? 0 : 1);
      _m4.compose(_p, _q, _s);
      this.mesh.setMatrixAt(i, _m4);

      if (debug.on) {
        _col.setHex(b.type === CANNON.Body.STATIC ? C.steel : b.sleepState === CANNON.Body.SLEEPING ? C.blue : C.accent);
      } else {
        if (this.flash[i] > 0) this.flash[i] = Math.max(0, this.flash[i] - dt * 1.4);
        _col.copy(this.baseColors[i]).lerp(ACCENT, this.flash[i]);
      }
      this.mesh.setColorAt(i, _col);
    }
    _s.setScalar(1);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

/* ---------- balls ---------- */
const balls = [];
const ballGeo = new THREE.IcosahedronGeometry(0.45, 2);
const ballMat = std(C.accent, { emissive: C.accent, ei: pick(0.12, 0.55), rough: pick(0.35, 0.3) });
function spawnBall(pos, vel, radius = 0.45, mass = 4) {
  const body = new CANNON.Body({ mass, shape: new CANNON.Sphere(radius), position: new CANNON.Vec3(pos.x, pos.y, pos.z) });
  body.velocity.set(vel.x, vel.y, vel.z);
  body.linearDamping = 0.02;
  body.angularDamping = 0.1;
  body.userData = { kind: 'ball' };
  body.addEventListener('collide', (e) => {
    const iv = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (iv > 2) clack(body.position, iv, 0.55);
  });
  world.addBody(body);
  window.kdSound?.whoosh(proximity(pos));
  const m = mesh(ballGeo, ballMat);
  m.scale.setScalar(radius / 0.45);
  scene.add(m);
  const ball = { body, mesh: m, born: T, killY: pos.y - 25 };
  balls.push(ball);
  if (balls.length > 12) removeBall(balls[0]);
  return ball;
}
function removeBall(b) {
  world.removeBody(b.body);
  scene.remove(b.mesh);
  balls.splice(balls.indexOf(b), 1);
}
function updateBalls() {
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    b.mesh.position.set(b.body.position.x, b.body.position.y, b.body.position.z);
    b.mesh.quaternion.set(b.body.quaternion.x, b.body.quaternion.y, b.body.quaternion.z, b.body.quaternion.w);
    if (T - b.born > 9 || b.body.position.y < b.killY) removeBall(b);
  }
}

/* ---------- contact + broadphase debug visuals ---------- */
const MAXC = 320;
const contactPts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: C.red, depthTest: false, toneMapped: false }), MAXC);
contactPts.frustumCulled = false; contactPts.renderOrder = 10; contactPts.count = 0; contactPts.visible = false;
const normalGeo = new THREE.BufferGeometry();
normalGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXC * 6), 3));
const normalLines = new THREE.LineSegments(normalGeo, new THREE.LineBasicMaterial({ color: C.cyan, depthTest: false, transparent: true, opacity: 0.9, toneMapped: false }));
normalLines.frustumCulled = false; normalLines.renderOrder = 10; normalLines.visible = false;
scene.add(contactPts, normalLines);
debug.hooks.push((on) => { contactPts.visible = on; normalLines.visible = on; });

function updateContactDebug() {
  const cs = world.contacts;
  const arr = normalGeo.attributes.position.array;
  let n = 0;
  for (let k = 0; k < cs.length && n < MAXC; k++) {
    const c = cs[k];
    const px = c.bi.position.x + c.ri.x, py = c.bi.position.y + c.ri.y, pz = c.bi.position.z + c.ri.z;
    _m4.makeTranslation(px, py, pz);
    contactPts.setMatrixAt(n, _m4);
    arr.set([px, py, pz, px + c.ni.x * 0.6, py + c.ni.y * 0.6, pz + c.ni.z * 0.6], n * 6);
    n++;
  }
  contactPts.count = n;
  contactPts.instanceMatrix.needsUpdate = true;
  normalGeo.setDrawRange(0, n * 2);
  normalGeo.attributes.position.needsUpdate = true;
}

function makeBroadphaseViz(parent, cell, nx, nz) {
  const x0 = (-nx * cell) / 2, z0 = (-nz * cell) / 2;
  const pts = [];
  for (let i = 0; i <= nx; i++) pts.push(x0 + i * cell, 0.02, z0, x0 + i * cell, 0.02, z0 + nz * cell);
  for (let j = 0; j <= nz; j++) pts.push(x0, 0.02, z0 + j * cell, x0 + nx * cell, 0.02, z0 + j * cell);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.22, toneMapped: false }));
  const cellGeo = new THREE.PlaneGeometry(cell * 0.9, cell * 0.9).rotateX(-Math.PI / 2);
  const cells = new THREE.InstancedMesh(cellGeo, new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false }), nx * nz);
  cells.frustumCulled = false;
  cells.count = 0;
  const g = new THREE.Group();
  g.add(lines, cells);
  g.visible = false;
  parent.add(g);
  debug.hooks.push((on) => { g.visible = on; });
  const seen = new Set();
  return {
    update(bodies, origin) {
      if (!g.visible) return;
      seen.clear();
      for (const b of bodies) {
        if (b.type !== CANNON.Body.DYNAMIC || b.sleepState === CANNON.Body.SLEEPING) continue;
        const ix = Math.floor((b.position.x - origin.x - x0) / cell);
        const iz = Math.floor((b.position.z - origin.z - z0) / cell);
        if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
        seen.add(ix + iz * nx);
      }
      let n = 0;
      for (const key of seen) {
        const ix = key % nx, iz = (key / nx) | 0;
        _m4.makeTranslation(x0 + (ix + 0.5) * cell, 0.03, z0 + (iz + 0.5) * cell);
        cells.setMatrixAt(n++, _m4);
      }
      cells.count = n;
      cells.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ---------- burst particles ---------- */
class Burst {
  constructor(parent, max = 90, size = 0.12) {
    this.max = max;
    this.i = 0;
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), max);
    this.mesh.frustumCulled = false;
    this.p = [];
    for (let k = 0; k < max; k++) {
      this.p.push({ life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), color: new THREE.Color() });
      _m4.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(k, _m4);
      this.mesh.setColorAt(k, _col.setHex(0xffffff));
    }
    parent.add(this.mesh);
  }
  emit(pos, color, n = 10, speed = 4) {
    for (let k = 0; k < n; k++) {
      const p = this.p[this.i++ % this.max];
      p.life = 1;
      p.pos.copy(pos);
      p.vel.set(rand(-1, 1), rand(0.2, 1.4), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.5, 1));
      p.color.set(color);
    }
  }
  update(dt) {
    for (let k = 0; k < this.max; k++) {
      const p = this.p[k];
      if (p.life > 0) {
        p.life -= dt * 1.8;
        p.vel.y -= 12 * dt;
        p.pos.addScaledVector(p.vel, dt);
        const s = Math.max(p.life, 0);
        _m4.compose(p.pos, _q.identity(), _s.setScalar(s));
        this.mesh.setColorAt(k, p.color);
      } else _m4.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(k, _m4);
    }
    _s.setScalar(1);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

/* ==========================================================================
   Stations
   ========================================================================== */
const STATIONS = {};
let buildingGroups = [];
function station(name, pos, cam, build) {
  const P = new THREE.Vector3(...pos);
  const s = { name, P, cam, near: false, physics: false, update: () => {} };
  buildingGroups = [];
  Object.assign(s, build(P, s) || {});
  s.groups = buildingGroups;
  STATIONS[name] = s;
  return s;
}
function groupAt(P) { const g = new THREE.Group(); g.position.copy(P); scene.add(g); buildingGroups.push(g); return g; }

/* ---------- HERO: physics letters ---------- */
const FONT = {
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
};

let heroSet = null;
let heroDims = { w: 24.5, h: 10.8 };
// where the viewport frame sits on screen, so the sculpture is framed inside it
const heroFrame = { fw: 0.92, fh: 0.58, sy: 0.12 };
function measureHeroFrame() {
  const el = document.querySelector('.viewport');
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (!r.height) return;
  heroFrame.fw = r.width / innerWidth;
  heroFrame.fh = r.height / innerHeight;
  heroFrame.sy = 0.5 - (r.top + scrollY + r.height / 2) / innerHeight;
}
let userThrew = false;
const vpEls = {};

function glowTexture(rgb) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, `rgba(${rgb},0.9)`); g.addColorStop(0.4, `rgba(${rgb},0.25)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/** launch a ball from `from` so that, under gravity, it lands exactly on `target` */
const GRAVITY = 22;
function lobBall(from, target, speed = 34) {
  const d = target.clone().sub(from);
  const t = Math.max(0.3, d.length() / speed); // flight time
  const v = d.divideScalar(t);
  v.y += 0.5 * GRAVITY * t; // aim above the target by exactly what gravity will take away
  return spawnBall(from, v);
}

/** throw a ball from near the camera at a random standing block */
function throwAtLetters() {
  if (!heroSet) return;
  const standing = heroSet.blocks.filter((b) => !b.anim && b.body.type === CANNON.Body.STATIC);
  const pool = standing.length ? standing : heroSet.blocks;
  const target = pool[(Math.random() * pool.length) | 0].pos;
  const from = camera.position.clone().lerp(target, 0.15).add(new THREE.Vector3(rand(-1.5, 1.5), rand(0, 1.5), 0));
  lobBall(from, target).killY = -12;
}

station('hero', [0, 0, 0], { look: [0, 5.4, 0], yaw: -0.2, pitch: 0.2, orbit: 0.12, dist: () => heroDist() }, (P, s) => {
  s.physics = true;
  const g = groupAt(P);
  g.add(makePlatform(30, 1));
  addGround(P, 40, 20);

  // KAINAT / ASGHAR block sculpture: two rows, the lower row holds up the upper
  const S = 0.7, D = S * 1.4;
  const lines = ['KAINAT', 'ASGHAR'];
  const rowH = 7 * S, rowGap = S * 1.5;
  const blocks = [];
  const letters = [];
  let gid = 0, maxW = 0;
  lines.forEach((word, li) => {
    const widths = [...word].map((ch) => FONT[ch][0].length);
    const cols = widths.reduce((a, b) => a + b, 0) + (word.length - 1);
    maxW = Math.max(maxW, cols * S);
    let cx = (-cols * S) / 2;
    const baseY = P.y + (lines.length - 1 - li) * (rowH + rowGap);
    [...word].forEach((ch, k) => {
      const w = widths[k];
      letters.push({ gid, line: li, x0: cx, x1: cx + w * S });
      FONT[ch].forEach((row, r) => [...row].forEach((cell, c) => {
        if (cell !== '#') return;
        blocks.push({ pos: new THREE.Vector3(P.x + cx + (c + 0.5) * S, baseY + (6 - r + 0.5) * S, P.z), quat: new THREE.Quaternion(), group: gid });
      }));
      cx += (w + 1) * S;
      gid++;
    });
  });
  heroDims = { w: maxW, h: lines.length * rowH + rowGap };
  s.cam.look[1] = heroDims.h / 2;

  heroSet = new BlockSet({
    geometry: new RoundedBoxGeometry(S * 0.94, S * 0.94, D * 0.96, 2, 0.09),
    material: std(0xffffff, { rough: pick(0.5, 0.38), metal: pick(0.02, 0.08) }),
    half: new THREE.Vector3(S / 2, S / 2, D / 2), blocks, killY: P.y - 6,
    baseColor: () => {
      const r = Math.random();
      if (DARK) return r < 0.08 ? C.accent : r < 0.12 ? C.violet : new THREE.Color(C.ink).multiplyScalar(rand(0.7, 1));
      return r < 0.09 ? C.accent : r < 0.13 ? C.violet : r < 0.15 ? C.cyan : new THREE.Color(0xe2e4dd).lerp(new THREE.Color(0xb7bab2), rand(0, 0.75));
    },
  });
  for (const lo of letters.filter((l) => l.line === 1)) {
    for (const hi of letters.filter((l) => l.line === 0)) {
      if (hi.x0 < lo.x1 && hi.x1 > lo.x0) heroSet.groups.get(lo.gid).supports.push(hi.gid);
    }
  }
  scene.add(heroSet.mesh);
  buildingGroups.push(heroSet.mesh);

  // rim + fill lights, a glow pool under the sculpture, drifting dust
  const rimL = new THREE.PointLight(C.accent, pick(25, 120), 28, 2); rimL.position.set(-5, 8, -6);
  const fillL = new THREE.PointLight(pick(C.violet, C.cyan), pick(35, 60), 24, 2); fillL.position.set(8, 3, 6);
  rimL.position.add(P); fillL.position.add(P);
  scene.add(rimL, fillL);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshBasicMaterial({ map: glowTexture(pick('170,220,40', '198,255,61')), transparent: true, opacity: pick(0.12, 0.32), depthWrite: false, blending: pick(THREE.NormalBlending, THREE.AdditiveBlending), toneMapped: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.02;
  g.add(glow);
  const ND = isMobile ? 120 : 280;
  const dPos = new Float32Array(ND * 3), dCol = new Float32Array(ND * 3), dSeed = [];
  const dc = DARK ? [new THREE.Color(C.accent), new THREE.Color(C.cyan), new THREE.Color(0xffffff)] : [new THREE.Color(C.deep), new THREE.Color(C.steel), new THREE.Color(C.violet)];
  for (let i = 0; i < ND; i++) {
    dPos.set([rand(-16, 16), rand(0, 16), rand(-12, 10)], i * 3);
    const c = dc[i % 3]; dCol.set([c.r * 0.8, c.g * 0.8, c.b * 0.8], i * 3);
    dSeed.push({ vy: rand(0.15, 0.6), ph: rand(0, 6) });
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
  const dust = new THREE.Points(dGeo, new THREE.PointsMaterial({ size: pick(0.08, 0.1), map: DOT, vertexColors: true, transparent: true, opacity: pick(0.55, 1), depthWrite: false, blending: pick(THREE.NormalBlending, THREE.AdditiveBlending), toneMapped: false }));
  dust.frustumCulled = false;
  g.add(dust);

  const bp = makeBroadphaseViz(g, 1.5, 24, 14);
  const heroBodies = heroSet.blocks.map((b) => b.body);
  let demoDone = reduced, readT = 0;
  ['bodies', 'awake', 'fps'].forEach((k) => { vpEls[k] = document.getElementById('vp-' + k); });
  const gz = ['x', 'y', 'z'].map((a) => document.getElementById('gz-' + a));
  const inv = new THREE.Quaternion(), ax = new THREE.Vector3();

  return {
    update(dt, t) {
      heroSet.update(dt);
      if (heroSet.broken && T - heroSet.lastHit > 6.5) heroSet.rebuildAll();
      if (!demoDone && !userThrew && T > 9 && window.scrollY < 50) { demoDone = true; throwAtLetters(); }
      bp.update(heroBodies.concat(balls.map((b) => b.body)), P);
      for (let i = 0; i < ND; i++) {
        dPos[i * 3 + 1] += dSeed[i].vy * dt;
        if (dPos[i * 3 + 1] > 16) dPos[i * 3 + 1] = 0;
        dPos[i * 3] += Math.sin(t * 0.5 + dSeed[i].ph) * 0.004;
      }
      dGeo.attributes.position.needsUpdate = true;
      glow.material.opacity = pick(0.1, 0.26) + Math.sin(t * 1.3) * pick(0.03, 0.06);
      // axis gizmo follows the camera
      inv.copy(camera.quaternion).invert();
      gz.forEach((el, k) => {
        if (!el) return;
        ax.set(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0).applyQuaternion(inv);
        el.setAttribute('x2', (30 + ax.x * 22).toFixed(1));
        el.setAttribute('y2', (30 - ax.y * 22).toFixed(1));
      });
      readT += dt;
      if (readT > 0.25 && vpEls.bodies) {
        readT = 0;
        let awake = 0;
        for (const b of world.bodies) if (b.type === CANNON.Body.DYNAMIC && b.sleepState !== CANNON.Body.SLEEPING) awake++;
        vpEls.bodies.textContent = world.bodies.length;
        vpEls.awake.textContent = awake;
        vpEls.fps.textContent = fpsNow;
      }
    },
  };
});

function heroDist() {
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const pad = camera.aspect < 0.9 ? 2 : 4;
  return Math.max((heroDims.w + pad) / (2 * tanV * camera.aspect * heroFrame.fw), (heroDims.h + pad + 1) / (2 * tanV * heroFrame.fh), 14);
}

/* ---------- ABOUT: gyroscope of skills ---------- */
station('about', [16, -30, -6], { look: [0, 3.1, 0], yaw: -0.42, pitch: 0.16, dist: 13 }, (P) => {
  const g = groupAt(P);
  g.add(makePlatform(10, 1));
  const core = new THREE.Group();
  core.position.y = 3.1;
  g.add(core);
  const gem = mesh(new THREE.IcosahedronGeometry(0.85, 0), std(C.accent, { emissive: C.accent, ei: pick(0.08, 0.35), flat: true, rough: pick(0.45, 0.3) }));
  core.add(gem);
  const ringMat = std(pick(0xc4c8cf, C.ink), { metal: pick(0.85, 0.6), rough: pick(0.25, 0.3) });
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const holder = new THREE.Group();
    holder.rotation.set(rand(0, Math.PI), rand(0, Math.PI), 0);
    const ring = mesh(new THREE.TorusGeometry(1.7 + i * 0.55, 0.045, 8, 128), ringMat);
    const bead = mesh(new THREE.SphereGeometry(0.11, 12, 8), std(i === 1 ? C.violet : pick(C.sage, C.cyan), { emissive: i === 1 ? C.violet : pick(C.sage, C.cyan), ei: pick(0.15, 0.6) }));
    bead.position.x = 1.7 + i * 0.55;
    ring.add(bead);
    holder.add(ring);
    core.add(holder);
    rings.push({ holder, ring, speed: [0.7, -0.5, 0.4][i] });
  }
  const labels = ['C#', 'Unity', 'Python', 'TypeScript', 'React', 'C++'].map((t, i) => {
    const sp = textSprite(t, { color: i % 2 ? pick('#9a9da4', '#8b909c') : pick('#22252b', '#e9e9e2'), height: 0.42 });
    g.add(sp);
    return { sp, a: (i / 6) * Math.PI * 2, y: 1.2 + (i % 3) * 1.6 };
  });
  return {
    update(dt, t) {
      gem.rotation.y += dt * 0.6;
      gem.rotation.x += dt * 0.25;
      core.position.y = 3.1 + Math.sin(t * 1.2) * 0.15;
      rings.forEach((r) => { r.ring.rotation.z += dt * r.speed; r.holder.rotation.y += dt * r.speed * 0.3; });
      labels.forEach((l, i) => {
        const a = l.a + t * 0.25;
        l.sp.position.set(Math.cos(a) * 4.3, l.y + Math.sin(t + i) * 0.15, Math.sin(a) * 4.3);
      });
    },
  };
});

/* ---------- EXPERIENCE: studio phone ---------- */
station('exp', [-12, -60, -4], { look: [0, 3.4, 0], yaw: 0.38, pitch: 0.1, dist: 13 }, (P) => {
  const g = groupAt(P);
  g.add(makePlatform(10, 1));
  const phone = new THREE.Group();
  phone.position.y = 3.6;
  g.add(phone);
  phone.add(mesh(new RoundedBoxGeometry(3.1, 6.2, 0.32, 4, 0.36), std(pick(0xe4e6e0, 0x16181f), { metal: pick(0.3, 0.5), rough: 0.35 })));
  const W = 320, H = 640;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = track(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 5.6), screenMat);
  screen.position.z = 0.165;
  phone.add(screen);

  // pixels orbiting the phone
  const px = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), std(0xffffff, { rough: 0.4 }), 16);
  px.castShadow = true;
  const pxData = [];
  const pal = [C.accent, C.violet, pick(C.steel, C.ink), C.cyan];
  for (let i = 0; i < 16; i++) { pxData.push({ a: rand(0, 6.28), r: rand(2.6, 3.6), y: rand(-2.6, 2.6), s: rand(0.3, 0.7) }); px.setColorAt(i, _col.setHex(pal[i % 4])); }
  phone.add(px);

  const path = [[40, 150], [280, 150], [280, 290], [60, 290], [60, 430], [260, 430], [260, 600]];
  const segs = []; let total = 0;
  for (let i = 0; i < path.length - 1; i++) { const l = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]); segs.push(l); total += l; }
  const at = (u) => {
    let d = u * total;
    for (let i = 0; i < segs.length; i++) {
      if (d <= segs[i]) { const t = d / segs[i]; return [lerp(path[i][0], path[i + 1][0], t), lerp(path[i][1], path[i + 1][1], t)]; }
      d -= segs[i];
    }
    return path[path.length - 1];
  };
  const feats = ['hero level-up', 'tower progression', 'main menu redesign', 'sign-in screen', 'settings + pause', 'shop popups', 'audio fixes', 'UI polish (Android)', 'hero behaviour', 'EXP curve tuning'];
  let lv = 3, exp = 0.2, frame = 0, kill = 0, lastToast = -1;
  const enemies = [0, 0.18, 0.36, 0.54, 0.72].map((u) => ({ u, hp: 1 }));
  const tower = [170, 360];
  function draw(t) {
    ctx.fillStyle = '#0c0f15'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 80; y < H; y += 24) for (let x = 12; x < W; x += 24) ctx.fillRect(x, y, 2, 2);
    // HUD
    ctx.fillStyle = '#e9e9e2'; ctx.font = '600 24px "Space Grotesk", sans-serif'; ctx.fillText('LV ' + lv, 22, 54);
    ctx.fillStyle = '#1d212b'; ctx.fillRect(100, 38, 196, 12);
    ctx.fillStyle = '#c6ff3d'; ctx.fillRect(100, 38, 196 * exp, 12);
    // path
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = '#232835'; ctx.lineWidth = 36;
    ctx.beginPath(); path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    ctx.strokeStyle = '#363d4d'; ctx.lineWidth = 2; ctx.setLineDash([6, 10]); ctx.stroke(); ctx.setLineDash([]);
    // enemies
    let target = null, best = 1e9;
    enemies.forEach((e) => {
      e.u += 0.0012; if (e.u > 1) e.u -= 1;
      const [x, y] = at(e.u);
      const d = Math.hypot(x - tower[0], y - tower[1]);
      if (d < best) { best = d; target = [x, y, e]; }
      ctx.fillStyle = pick('#a79bd8', '#9b7bff'); ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill();
      ctx.fillStyle = '#0c0f15'; ctx.fillRect(x - 6, y - 4, 4, 3); ctx.fillRect(x + 2, y - 4, 4, 3);
    });
    // tower + shot
    ctx.fillStyle = '#e9e9e2'; ctx.beginPath(); ctx.arc(tower[0], tower[1], 20, 0, 7); ctx.fill();
    if (target) {
      ctx.strokeStyle = '#c6ff3d'; ctx.lineWidth = 3;
      if ((frame >> 3) % 3 === 0) { ctx.beginPath(); ctx.moveTo(tower[0], tower[1]); ctx.lineTo(target[0], target[1]); ctx.stroke(); }
      if (frame % 24 === 0) { kill++; exp += 0.09; if (exp >= 1) { exp = 0; lv++; if (lv > 9) lv = 3; } target[2].u = Math.max(0, target[2].u - 0.25); }
    }
    ctx.fillStyle = '#c6ff3d'; ctx.beginPath(); ctx.arc(tower[0], tower[1], 7, 0, 7); ctx.fill();
    // merged toast
    const fi = Math.floor(t / 1.8);
    if (fi !== lastToast) { lastToast = fi; sfx('ding', P, 0.5); }
    const f = feats[fi % feats.length];
    ctx.fillStyle = 'rgba(198,255,61,0.12)'; ctx.strokeStyle = 'rgba(198,255,61,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(18, 70, 284, 44, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c6ff3d'; ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText('✓ merged: ' + f, 32, 98);
    tex.needsUpdate = true;
    frame++;
  }
  let acc = 0;
  return {
    update(dt, t) {
      phone.rotation.y = Math.sin(t * 0.6) * 0.38;
      phone.rotation.x = -0.06 + Math.sin(t * 0.9) * 0.05;
      phone.position.y = 3.6 + Math.sin(t * 1.1) * 0.12;
      pxData.forEach((d, i) => {
        const a = d.a + t * d.s;
        _m4.compose(_p.set(Math.cos(a) * d.r, d.y + Math.sin(t + i) * 0.2, Math.sin(a) * d.r), _q.setFromEuler(new THREE.Euler(t + i, t * 0.7, 0)), _s.setScalar(1));
        px.setMatrixAt(i, _m4);
      });
      px.instanceMatrix.needsUpdate = true;
      acc += dt;
      if (acc > 1 / 30) { acc = 0; draw(t); }
    },
  };
});

/* ---------- KNOCKDOWN: tower that collapses on cue ---------- */
let knockSets = [];
station('knock', [10, -92, 0], { look: [0, 2.6, 0], yaw: -0.62, pitch: 0.24, dist: 17 }, (P, s) => {
  s.physics = true;
  const g = groupAt(P);
  g.add(makePlatform(14, 1));
  addGround(P, 14, 14);
  const Wd = 0.9, H = 0.55, L = Wd * 3;
  const blocks = [];
  for (let l = 0; l < 10; l++) {
    for (let k = -1; k <= 1; k++) {
      const even = l % 2 === 0;
      blocks.push({
        pos: new THREE.Vector3(P.x + (even ? 0 : k * Wd), P.y + H / 2 + l * H, P.z + (even ? k * Wd : 0)),
        quat: new THREE.Quaternion().setFromAxisAngle(UP, even ? 0 : Math.PI / 2),
        group: 0, layer: l,
      });
    }
  }
  const pal = pick([0xe6e7e1, 0xc9ccd4, 0xe6e7e1, 0xb3b7c2], [C.ink, 0xc9ccd4, C.ink, 0xb3b7c2]);
  const tower = new BlockSet({
    geometry: new RoundedBoxGeometry(L * 0.98, H * 0.94, Wd * 0.94, 2, 0.05),
    material: std(0xffffff, { rough: 0.5 }),
    half: new THREE.Vector3(L / 2, H / 2, Wd / 2), blocks, killY: P.y - 6, pitch: 0.75,
    baseColor: (i, b) => (i === 13 || i === 22 ? C.accent : pal[b.layer % 4]),
  });
  // a small pyramid of cubes behind it, for the chain reaction
  const cs = 0.8, pyr = [];
  for (let row = 0; row < 4; row++) for (let k = 0; k < 4 - row; k++) {
    pyr.push({ pos: new THREE.Vector3(P.x + 3.4 + (k - (3 - row) / 2) * cs, P.y + cs / 2 + row * cs, P.z - 1.4), quat: new THREE.Quaternion(), group: 0 });
  }
  const pyramid = new BlockSet({
    geometry: new RoundedBoxGeometry(cs * 0.96, cs * 0.96, cs * 0.96, 2, 0.07),
    material: std(0xffffff, { rough: 0.45 }),
    half: new THREE.Vector3(cs / 2, cs / 2, cs / 2), blocks: pyr, killY: P.y - 6, pitch: 1.25,
    baseColor: (i) => (i % 3 === 0 ? C.violet : pick(C.sage, 0x7d6bd6)),
  });
  scene.add(tower.mesh, pyramid.mesh);
  buildingGroups.push(tower.mesh, pyramid.mesh);
  knockSets = [tower, pyramid];
  const bp = makeBroadphaseViz(g, 1.4, 14, 14);
  const bodies = tower.blocks.concat(pyramid.blocks).map((b) => b.body);

  let state = 'wait', since = 0;
  function fire() {
    const from = new THREE.Vector3(P.x - 11, P.y + 2.4, P.z + 1.5);
    const target = new THREE.Vector3(P.x, P.y + 2.6, P.z);
    const v = target.clone().sub(from);
    const speed = 30;
    const tFlight = v.length() / speed;
    v.normalize().multiplyScalar(speed);
    v.y += (22 * tFlight) / 2;
    spawnBall(from, v, 0.6, 10).killY = P.y - 10;
  }
  return {
    update(dt, t, active) {
      tower.update(dt);
      pyramid.update(dt);
      bp.update(bodies.concat(balls.map((b) => b.body)), P);
      if (reduced) return;
      if (!active) { state = 'wait'; since = T; return; }
      const el = T - since;
      if (state === 'wait' && el > 1.4) { fire(); state = 'hit'; since = T; }
      else if (state === 'hit' && el > 5.5) { tower.rebuildAll(); pyramid.rebuildAll(); state = 'rebuild'; since = T; }
      else if (state === 'rebuild' && el > 2.4) { state = 'wait'; since = T; }
    },
  };
});

/* ---------- TOWER DEFENCE ---------- */
station('td', [-10, -124, -6], { look: [0, 1.2, 0], yaw: 0.5, pitch: 0.58, dist: 18 }, (P) => {
  const g = groupAt(P);
  g.add(makePlatform(14, 1));
  const island = mesh(new THREE.CylinderGeometry(8.6, 7.6, 0.8, 9), std(pick(0x9fb08f, 0x1b2724), { flat: true, rough: 0.95 }));
  island.position.y = 0.4;
  g.add(island);
  const top = 0.8;
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 5.4 + (i % 2 ? -0.9 : 0.7);
    pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
  const pathMesh = mesh(new THREE.TubeGeometry(curve, 180, 0.6, 8, true), std(pick(0xd8c4a0, 0x3a382c), { rough: 1 }), false);
  pathMesh.scale.y = 0.1;
  pathMesh.position.y = top + 0.02;
  g.add(pathMesh);

  // trees + rocks
  const treeMat = std(pick(0x5e8a5a, 0x2f6b4f), { flat: true }), trunkMat = std(0x5b4636, { flat: true }), rockMat = std(0x6c7280, { flat: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const r = i % 2 ? 7.5 : 2.9;
    const tr = new THREE.Group();
    tr.position.set(Math.cos(a) * r, top, Math.sin(a) * r);
    const h = rand(1.1, 1.8);
    const cone = mesh(new THREE.ConeGeometry(0.55, h, 5), treeMat); cone.position.y = 0.35 + h / 2;
    const trunk = mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.4, 5), trunkMat); trunk.position.y = 0.2;
    tr.add(cone, trunk);
    if (i % 3 === 0) { const rock = mesh(new THREE.DodecahedronGeometry(0.35, 0), rockMat); rock.position.set(0.7, 0.2, 0.3); tr.add(rock); }
    g.add(tr);
  }

  // tower
  const tw = new THREE.Group(); tw.position.y = top; g.add(tw);
  const stone = std(0x8d93a3, { flat: true, rough: 0.8 });
  const b1 = mesh(new THREE.CylinderGeometry(1.25, 1.55, 1.0, 6), stone); b1.position.y = 0.5;
  const b2 = mesh(new THREE.CylinderGeometry(0.95, 1.15, 1.4, 6), stone); b2.position.y = 1.7;
  tw.add(b1, b2);
  const head = new THREE.Group(); head.position.y = 2.75; tw.add(head);
  head.add(mesh(new THREE.BoxGeometry(1.4, 0.7, 1.4), std(C.cream, { flat: true })));
  const barrel = mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.5, 8), std(pick(0x9aa0ad, 0x2a2e38))); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.05, 0.95); head.add(barrel);
  const gem = mesh(new THREE.OctahedronGeometry(0.32), std(C.accent, { emissive: C.accent, ei: pick(0.2, 0.8), flat: true })); gem.position.y = 0.75; head.add(gem);
  const ringMat = std(C.accent, { emissive: C.accent, ei: pick(0.15, 0.7) });
  const crowns = [];
  for (let i = 0; i < 4; i++) { const r = mesh(new THREE.TorusGeometry(1.08 - i * 0.03, 0.05, 6, 32), ringMat, false); r.rotation.x = Math.PI / 2; r.position.y = 1.15 + i * 0.3; r.visible = false; tw.add(r); crowns.push(r); }
  const pulse = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 48), new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false }));
  pulse.rotation.x = -Math.PI / 2; pulse.position.y = top + 0.05; g.add(pulse);

  // enemies
  const eGeo = new THREE.IcosahedronGeometry(0.46, 1);
  const eMats = [std(C.violet, { flat: true }), std(C.orange, { flat: true })];
  const white = std(0xffffff), black = std(0x111111);
  const enemies = [];
  for (let i = 0; i < 7; i++) {
    const e = new THREE.Group();
    const body = mesh(eGeo, eMats[i % 2]);
    e.add(body);
    for (const sx of [-1, 1]) {
      const eye = mesh(new THREE.SphereGeometry(0.1, 8, 6), white, false); eye.position.set(sx * 0.17, 0.1, 0.4); e.add(eye);
      const pup = mesh(new THREE.SphereGeometry(0.05, 6, 4), black, false); pup.position.set(sx * 0.17, 0.1, 0.48); e.add(pup);
      const brow = mesh(new THREE.BoxGeometry(0.22, 0.05, 0.05), black, false); brow.position.set(sx * 0.17, 0.27, 0.43); brow.rotation.z = -sx * 0.45; e.add(brow);
    }
    g.add(e);
    enemies.push({ e, body, u: i / 7, hp: 2, dying: -1, flash: 0 });
  }
  const shots = [];
  const shotGeo = new THREE.SphereGeometry(0.12, 8, 6);
  const shotMat = new THREE.MeshBasicMaterial({ color: C.accent, toneMapped: false });
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(shotGeo, shotMat); m.visible = false; g.add(m); shots.push({ m, t: 0, from: new THREE.Vector3(), target: null }); }
  const burst = new Burst(g, 80, 0.1);
  const elLv = document.getElementById('td-lv'), elExp = document.getElementById('td-exp'), elKills = document.getElementById('td-kills');
  let cd = 0, kills = 0, level = 1, exp = 0, need = 4, pulseT = 1;
  const tmp = new THREE.Vector3(), tan = new THREE.Vector3();

  return {
    update(dt, t) {
      // enemies
      let target = null, best = 1e9;
      enemies.forEach((en, i) => {
        if (en.dying >= 0) {
          en.dying += dt / 0.3;
          const s = en.dying < 0.4 ? 1 + en.dying : Math.max(0, 1.4 - (en.dying - 0.4) * 2.4);
          en.e.scale.setScalar(s);
          if (en.dying >= 1) { en.dying = -1; en.u = 0; en.hp = 2; en.e.scale.setScalar(1); }
          return;
        }
        en.u = (en.u + dt * 0.035) % 1;
        curve.getPointAt(en.u, tmp);
        curve.getTangentAt(en.u, tan);
        en.e.position.set(tmp.x, top + 0.48 + Math.abs(Math.sin(t * 7 + i)) * 0.18, tmp.z);
        en.e.lookAt(en.e.position.x + tan.x, en.e.position.y, en.e.position.z + tan.z);
        en.flash = Math.max(0, en.flash - dt * 4);
        en.e.scale.setScalar(1 + en.flash * 0.25);
        const d = Math.hypot(tmp.x, tmp.z);
        if (d < best) { best = d; target = en; }
      });
      // turret
      if (target) {
        const want = Math.atan2(target.e.position.x, target.e.position.z);
        head.rotation.y = lerpAngle(head.rotation.y, want, 1 - Math.exp(-dt * 10));
        cd -= dt;
        if (cd <= 0) {
          const s = shots.find((x) => !x.m.visible);
          if (s) {
            cd = 0.55;
            sfx('shot', P, 0.6);
            s.m.visible = true; s.t = 0; s.target = target;
            s.from.set(Math.sin(head.rotation.y) * 1.6, top + 2.8, Math.cos(head.rotation.y) * 1.6);
          }
        }
      }
      shots.forEach((s) => {
        if (!s.m.visible) return;
        s.t += dt / 0.22;
        s.m.position.lerpVectors(s.from, s.target.e.position, Math.min(1, s.t));
        if (s.t >= 1) {
          s.m.visible = false;
          const en = s.target;
          if (en.dying >= 0) return;
          en.flash = 1;
          if (--en.hp <= 0) {
            en.dying = 0;
            burst.emit(en.e.position, en.body.material.color, 12, 4.5);
            kills++; exp++;
            sfx('pop', P, 0.8);
            if (exp >= need) {
              exp = 0; level = level >= 9 ? 1 : level + 1; pulseT = 0;
              sfx('levelup', P, 0.9);
              crowns.forEach((c, k) => { c.visible = k < Math.min(level - 1, 4); });
            }
            if (elLv) { elLv.textContent = level; elKills.textContent = kills; }
          }
        }
      });
      if (elExp) elExp.style.width = (exp / need) * 100 + '%';
      pulseT = Math.min(1, pulseT + dt * 0.9);
      pulse.scale.setScalar(1 + pulseT * 7);
      pulse.material.opacity = (1 - pulseT) * 0.8;
      gem.rotation.y += dt * 2;
      burst.update(dt);
    },
  };
});

/* ---------- TRAFFIC OUT ---------- */
station('traffic', [12, -156, 0], { look: [0, 0.2, 0], yaw: -0.5, pitch: 0.85, dist: 19 }, (P) => {
  const g = groupAt(P);
  g.add(makePlatform(11, 1));
  const N = 6, CS = 1.25;
  const board = mesh(new RoundedBoxGeometry(N * CS + 0.7, 0.5, N * CS + 0.7, 2, 0.18), std(pick(0xd9dbd4, 0x171a22), { rough: 0.8 }));
  board.position.y = 0.25;
  g.add(board);
  const tiles = new THREE.InstancedMesh(new RoundedBoxGeometry(CS * 0.9, 0.08, CS * 0.9, 1, 0.03), std(pick(0xc5c8c0, 0x252a35), { rough: 0.9 }), N * N);
  tiles.receiveShadow = true;
  const cellPos = (x, z, out = new THREE.Vector3()) => out.set((x - (N - 1) / 2) * CS, 0.56, (z - (N - 1) / 2) * CS);
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) { cellPos(x, z, _p); _p.y = 0.52; _m4.makeTranslation(_p.x, _p.y, _p.z); tiles.setMatrixAt(x * N + z, _m4); }
  g.add(tiles);

  const palette = [C.accent, pick(C.sage, C.orange), C.cyan, C.violet, C.yellow, C.pink].map((c) => std(c, { rough: pick(0.45, 0.4) }));
  const glass = std(pick(0x9fb6cc, 0x1b2030), { rough: 0.2, metal: 0.3 });
  const arrowMat = std(0xffffff, { emissive: 0xffffff, ei: 0.3 });
  const bodyGeo = new RoundedBoxGeometry(0.92, 0.34, 0.92, 2, 0.12);
  const cabGeo = new RoundedBoxGeometry(0.56, 0.26, 0.5, 2, 0.08);
  const arrowGeo = new THREE.ConeGeometry(0.17, 0.32, 3).rotateX(Math.PI / 2);
  const pool = [];
  for (let i = 0; i < 16; i++) {
    const car = new THREE.Group();
    const b = mesh(bodyGeo, palette[0]); b.position.y = 0.17;
    const cab = mesh(cabGeo, glass); cab.position.set(0, 0.42, -0.08);
    const arr = mesh(arrowGeo, arrowMat, false); arr.position.set(0, 0.36, 0.3);
    car.add(b, cab, arr);
    car.visible = false;
    g.add(car);
    pool.push({ car, b });
  }
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const inside = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
  function pathClear(occ, x, z, dx, dz) {
    let cx = x + dx, cz = z + dz;
    while (inside(cx, cz)) {
      if (occ.has(cx + ',' + cz)) return false;
      // no corner cutting on diagonals
      if (dx && dz && occ.has(cx - dx + ',' + cz) && occ.has(cx + ',' + (cz - dz))) return false;
      cx += dx; cz += dz;
    }
    return true;
  }
  // solvability by construction: every car added has a clear exit at the time
  // it is added, so removing in reverse order always works.
  function generate() {
    const occ = new Set(), cars = [];
    for (let tries = 0; tries < 400 && cars.length < 14; tries++) {
      const x = (Math.random() * N) | 0, z = (Math.random() * N) | 0;
      if (occ.has(x + ',' + z)) continue;
      const [dx, dz] = DIRS[(Math.random() * (Math.random() < 0.75 ? 4 : 8)) | 0];
      if (!pathClear(occ, x, z, dx, dz)) continue;
      occ.add(x + ',' + z);
      cars.push({ x, z, dx, dz });
    }
    return cars;
  }
  const lvEl = document.getElementById('traffic-lv');
  let level = 1, cars = [], phase = 'drop', timer = 0, next = 0;
  function newLevel() {
    const layout = generate();
    pool.forEach((p) => { p.car.visible = false; });
    cars = layout.map((c, i) => {
      const p = pool[i];
      p.b.material = palette[i % palette.length];
      p.car.visible = true;
      p.car.scale.setScalar(1);
      p.car.rotation.y = Math.atan2(c.dx, c.dz);
      const home = cellPos(c.x, c.z);
      p.car.position.copy(home).add(new THREE.Vector3(0, 7, 0));
      return { ...c, p, home, delay: i * 0.05, leave: -1, landed: false };
    });
    phase = 'drop'; timer = 0; next = cars.length - 1;
    if (lvEl) lvEl.textContent = String(level).padStart(2, '0');
  }
  newLevel();
  return {
    update(dt) {
      timer += dt;
      if (phase === 'drop') {
        let done = true;
        cars.forEach((c) => {
          const t = clamp((timer - c.delay) / 0.7);
          if (t < 1) done = false;
          c.p.car.position.set(c.home.x, c.home.y + (1 - easeOutBounce(t)) * 7, c.home.z);
          if (!c.landed && t > 0.36) { c.landed = true; sfx('land', P, 0.45); }
        });
        if (done && timer > 1.2) { phase = 'solve'; timer = 0; }
      } else if (phase === 'solve') {
        if (timer > 0.42 && next >= 0) { cars[next].leave = 0; next--; timer = 0; sfx('tap', P, 0.6); sfx('slide', P, 0.6); }
        let moving = false;
        cars.forEach((c) => {
          if (c.leave < 0) return;
          c.leave += dt;
          const tap = clamp(c.leave / 0.14);
          const go = clamp((c.leave - 0.14) / 0.6);
          if (go < 1) moving = true;
          const len = Math.hypot(c.dx, c.dz);
          const d = easeInCubic(go) * (N + 2) * CS;
          c.p.car.position.set(c.home.x + (c.dx / len) * d, c.home.y, c.home.z + (c.dz / len) * d);
          c.p.car.scale.setScalar((1 + Math.sin(tap * Math.PI) * 0.18) * (go > 0.75 ? 1 - (go - 0.75) * 4 : 1));
          if (go >= 1) c.p.car.visible = false;
        });
        if (next < 0 && !moving) { phase = 'clear'; timer = 0; }
      } else if (phase === 'clear' && timer > 0.6) {
        sfx('clear', P, 0.8);
        level = level >= 65 ? 1 : level + 1;
        newLevel();
      }
    },
  };
});

/* ---------- FOURIERLEARN: epicycles ---------- */
station('fourier', [-8, -188, -4], { look: [0, 3.6, 0], yaw: 0.26, pitch: 0.08, dist: 14 }, (P) => {
  const g = groupAt(P);
  g.add(makePlatform(10, 1));
  const holder = new THREE.Group();
  holder.position.y = 3.7;
  g.add(holder);
  // target path: a five-point star, resampled evenly
  const verts = [];
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5; const r = k % 2 ? 1.25 : 3.0; verts.push([Math.cos(a) * r, -Math.sin(a) * r]); }
  const NS = 160, perim = [];
  let totalL = 0;
  for (let k = 0; k < 10; k++) { const a = verts[k], b = verts[(k + 1) % 10]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); perim.push(l); totalL += l; }
  const samples = [];
  for (let n = 0; n < NS; n++) {
    let d = (n / NS) * totalL, k = 0;
    while (d > perim[k]) { d -= perim[k]; k++; }
    const a = verts[k], b = verts[(k + 1) % 10], t = d / perim[k];
    samples.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
  }
  // DFT
  const coeffs = [];
  for (let k = 0; k < NS; k++) {
    let re = 0, im = 0;
    for (let n = 0; n < NS; n++) {
      const phi = (2 * Math.PI * k * n) / NS;
      const [x, y] = samples[n];
      re += x * Math.cos(phi) + y * Math.sin(phi);
      im += -x * Math.sin(phi) + y * Math.cos(phi);
    }
    re /= NS; im /= NS;
    coeffs.push({ f: k <= NS / 2 ? k : k - NS, amp: Math.hypot(re, im), ph: Math.atan2(im, re) });
  }
  coeffs.sort((a, b) => b.amp - a.amp);
  const epi = coeffs.slice(0, isMobile ? 28 : 48);
  const circGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 65 }, (_, i) => new THREE.Vector3(Math.cos((i / 64) * Math.PI * 2), Math.sin((i / 64) * Math.PI * 2), 0)));
  const circMat = new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.18 });
  const circles = epi.map((e) => { const l = new THREE.Line(circGeo, circMat); l.scale.setScalar(Math.max(e.amp, 0.0001)); holder.add(l); return l; });
  const armGeo = new THREE.BufferGeometry();
  armGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((epi.length + 1) * 3), 3));
  holder.add(new THREE.Line(armGeo, new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.75 })));
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: C.deep, toneMapped: false }));
  holder.add(tip);
  const TR = 420;
  const trPos = new Float32Array(TR * 3), trCol = new Float32Array(TR * 3);
  const trGeo = new THREE.BufferGeometry();
  trGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3));
  trGeo.setAttribute('color', new THREE.BufferAttribute(trCol, 3));
  const trail = new THREE.Line(trGeo, new THREE.LineBasicMaterial({ vertexColors: true, toneMapped: false }));
  holder.add(trail);
  let filled = 0, theta = 0, lastVertex = -1;
  const formula = textSprite('f(t) = Σ cₙ · e^(i·n·ω·t)', { color: pick('#4a7300', '#c6ff3d'), height: 0.38 });
  formula.position.set(0, -3.55, 0);
  holder.add(formula);
  const head = new THREE.Color(C.deep), paper = new THREE.Color(C.bg);
  return {
    update(dt, t) {
      theta += dt * ((Math.PI * 2) / 7);
      const vi = Math.floor((theta / (Math.PI * 2)) * 10);
      if (vi !== lastVertex) { lastVertex = vi; sfx('note', P, 0.6, { i: ((vi % 10) + 10) % 10 % 2 ? 2 + ((vi >> 1) % 3) : 5 + ((vi >> 1) % 5) }); }
      let x = 0, y = 0;
      const arm = armGeo.attributes.position.array;
      arm[0] = 0; arm[1] = 0; arm[2] = 0;
      epi.forEach((e, i) => {
        circles[i].position.set(x, y, 0);
        const a = e.f * theta + e.ph;
        x += e.amp * Math.cos(a);
        y += e.amp * Math.sin(a);
        arm[(i + 1) * 3] = x; arm[(i + 1) * 3 + 1] = y; arm[(i + 1) * 3 + 2] = 0;
      });
      armGeo.attributes.position.needsUpdate = true;
      tip.position.set(x, y, 0);
      trPos.copyWithin(3, 0, (TR - 1) * 3);
      trPos[0] = x; trPos[1] = y; trPos[2] = 0;
      filled = Math.min(TR, filled + 1);
      for (let i = 0; i < TR; i++) {
        const k = 1 - i / TR;
        trCol[i * 3] = lerp(paper.r, head.r, k); trCol[i * 3 + 1] = lerp(paper.g, head.g, k); trCol[i * 3 + 2] = lerp(paper.b, head.b, k);
      }
      trGeo.setDrawRange(0, filled);
      trGeo.attributes.position.needsUpdate = true;
      trGeo.attributes.color.needsUpdate = true;
      holder.rotation.y = Math.sin(t * 0.3) * 0.35;
    },
  };
});

/* ---------- FL AGGREGATION: clients → bandwidth wall → global model ---------- */
station('fl', [12, -220, 0], { look: [0, 1.8, 0], yaw: -0.5, pitch: 0.42, dist: 18 }, (P) => {
  const g = groupAt(P);
  g.add(makePlatform(13, 1));
  const CY = 2.4;
  const core = new THREE.Group(); core.position.y = CY; g.add(core);
  const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), new THREE.MeshBasicMaterial({ color: C.deep, wireframe: true, transparent: true, opacity: 0.6, toneMapped: false }));
  const inner = mesh(new THREE.IcosahedronGeometry(0.7, 0), std(C.accent, { emissive: C.accent, ei: pick(0.12, 0.5), flat: true }));
  core.add(wire, inner);
  const wallMat = new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 4.6, 48, 1, true), wallMat);
  wall.position.y = CY;
  const wallLines = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(2.8, 2.8, 4.6, 24, 4, true), 1), new THREE.LineBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.25, toneMapped: false }));
  wallLines.position.y = CY;
  g.add(wall, wallLines);
  const NC = 8, R = 7.2;
  const clients = [];
  const baseMat = std(pick(0xd8dad3, 0x1d212b), { metal: pick(0.3, 0.4), rough: 0.4 });
  const scrMat = std(pick(0xe6f3f5, 0x0b0e14), { emissive: C.cyan, ei: pick(0.12, 0.35) });
  for (let i = 0; i < NC; i++) {
    const a = (i / NC) * Math.PI * 2;
    const c = new THREE.Group();
    c.position.set(Math.cos(a) * R, 0, Math.sin(a) * R);
    const base = mesh(new RoundedBoxGeometry(1.2, 0.12, 0.85, 1, 0.04), baseMat); base.position.y = 0.06;
    const lid = mesh(new RoundedBoxGeometry(1.2, 0.8, 0.06, 1, 0.03), scrMat); lid.position.set(0, 0.48, -0.42); lid.rotation.x = -0.3;
    c.add(base, lid);
    c.lookAt(0, 0, 0);
    g.add(c);
    clients.push(new THREE.Vector3(c.position.x, 0.9, c.position.z));
  }
  const NIN = isMobile ? 18 : 30, NOUT = isMobile ? 10 : 16;
  const total = NC * (NIN + NOUT);
  const pos = new Float32Array(total * 3), col = new Float32Array(total * 3);
  const parts = [];
  const cIn = new THREE.Color(C.cyan), cOut = new THREE.Color(C.deep);
  for (let c = 0; c < NC; c++) {
    for (let k = 0; k < NIN; k++) parts.push({ c, p: Math.random(), sp: rand(0.25, 0.4), out: false });
    for (let k = 0; k < NOUT; k++) parts.push({ c, p: Math.random(), sp: rand(0.35, 0.5), out: true });
  }
  parts.forEach((pt, i) => { const cc = pt.out ? cOut : cIn; col.set([cc.r, cc.g, cc.b], i * 3); });
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(pg, new THREE.PointsMaterial({ size: pick(0.18, 0.2), map: DOT, vertexColors: true, transparent: true, opacity: pick(0.9, 1), depthWrite: false, blending: pick(THREE.NormalBlending, THREE.AdditiveBlending), toneMapped: false }));
  points.frustumCulled = false;
  g.add(points);
  const center = new THREE.Vector3(0, CY, 0);
  const ctrl = new THREE.Vector3();
  const roundEl = document.getElementById('fl-round');
  let round = 1, roundT = 0, pulse = 0;
  const bez = (a, b, t, out) => {
    ctrl.set((a.x + b.x) / 2, Math.max(a.y, b.y) + 2.6, (a.z + b.z) / 2);
    const u = 1 - t;
    return out.set(u * u * a.x + 2 * u * t * ctrl.x + t * t * b.x, u * u * a.y + 2 * u * t * ctrl.y + t * t * b.y, u * u * a.z + 2 * u * t * ctrl.z + t * t * b.z);
  };
  return {
    update(dt, t) {
      parts.forEach((pt, i) => {
        const from = pt.out ? center : clients[pt.c];
        const to = pt.out ? clients[pt.c] : center;
        bez(from, to, pt.p, _v);
        const r = Math.hypot(_v.x, _v.z);
        const slow = !pt.out && r < 3.1 ? 0.28 : 1; // congestion at the bandwidth wall
        pt.p += dt * pt.sp * slow;
        if (pt.p >= 1) pt.p -= 1;
        pos[i * 3] = _v.x; pos[i * 3 + 1] = _v.y; pos[i * 3 + 2] = _v.z;
      });
      pg.attributes.position.needsUpdate = true;
      roundT += dt;
      if (roundT > 2.6) { roundT = 0; round++; pulse = 1; if (roundEl) roundEl.textContent = round; sfx('round', P, 0.7); }
      pulse = Math.max(0, pulse - dt * 1.8);
      core.scale.setScalar(1 + pulse * 0.35);
      wire.rotation.y += dt * 0.4; wire.rotation.x += dt * 0.15;
      inner.rotation.y -= dt * 0.6;
      wallMat.opacity = 0.06 + Math.sin(t * 2) * 0.02;
    },
  };
});

/* ---------- NEUROSCAN: point-cloud brain with a scan plane + Grad-CAM ---------- */
station('neuro', [-10, -252, -4], { look: [0, 3.3, 0], yaw: 0.62, pitch: 0.16, dist: 12 }, (P) => {
  const g = groupAt(P);
  g.add(makePlatform(10, 1));
  const holder = new THREE.Group();
  holder.position.y = 3.3;
  holder.scale.setScalar(1.05);
  g.add(holder);
  const N = isMobile ? 3800 : 7500;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  const u = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    let x, y, z;
    const kind = Math.random();
    u.set(rand(-1, 1), rand(-1, 1), rand(-1, 1));
    while (u.lengthSq() > 1 || u.lengthSq() < 0.01) u.set(rand(-1, 1), rand(-1, 1), rand(-1, 1));
    u.normalize();
    if (kind < 0.84) {
      const s = Math.random() < 0.5 ? -1 : 1;
      const surf = Math.random() < 0.8;
      const folds = 1 + 0.07 * Math.sin(9 * u.y + 6 * u.z) * Math.sin(8 * u.x + 4 * u.z + 1.3);
      const r = (surf ? rand(0.93, 1) : rand(0.2, 0.9)) * folds;
      x = s * (Math.abs(u.x) * 1.45 * r + 0.1);
      y = u.y * 1.6 * r;
      z = u.z * 2.35 * r;
      if (y < -0.7) y = -0.7 + (y + 0.7) * 0.45;
    } else if (kind < 0.96) {
      const r = rand(0.85, 1);
      x = u.x * 1.25 * r; y = -1.05 + u.y * 0.55 * r; z = -1.65 + u.z * 0.8 * r;
    } else {
      const a = rand(0, Math.PI * 2), h = rand(0, 1.5);
      x = Math.cos(a) * 0.3; y = -0.9 - h; z = -0.6 + Math.sin(a) * 0.3 - h * 0.25;
    }
    pos.set([x, y, z], i * 3);
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const uniforms = {
    uTime: { value: 0 }, uScan: { value: 0 }, uHeat: { value: new THREE.Vector3(0.95, 0.55, 0.7) },
    uSize: { value: renderer.getPixelRatio() * pick(4.4, 3.2) }, uDebug: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: pick(THREE.NormalBlending, THREE.AdditiveBlending),
    vertexShader: /* glsl */`
      attribute float aSeed; uniform float uScan, uSize, uTime; uniform vec3 uHeat;
      varying float vScan, vHeat, vSeed;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vScan = 1.0 - smoothstep(0.0, 0.2, abs(position.z - uScan));
        vHeat = pow(1.0 - smoothstep(0.0, 1.3, distance(position, uHeat)), 1.6);
        vSeed = aSeed;
        gl_PointSize = uSize * (0.7 + vScan * 1.3 + vHeat * 0.9) * (12.0 / -mv.z);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uDebug; varying float vScan, vHeat, vSeed;
      void main(){
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        float a = smoothstep(0.5, 0.05, r);
        float pulse = 0.75 + 0.25 * sin(uTime * 4.0);
        ${DARK ? `
        vec3 base = mix(vec3(0.24, 0.4, 0.62), vec3(0.45, 0.62, 0.85), vSeed);
        vec3 col = base * 1.1 + vec3(0.7, 1.0, 1.0) * vScan;
        vec3 heat = mix(vec3(1.0, 0.78, 0.25), vec3(1.0, 0.22, 0.3), vHeat);
        col = mix(col, heat * 1.6 * pulse, clamp(vHeat * 1.8, 0.0, 1.0));
        col = mix(col, vec3(0.24, 0.88, 1.0), uDebug * 0.5);
        gl_FragColor = vec4(col, a * (0.75 + vScan * 0.25));` : `
        vec3 base = mix(vec3(0.33, 0.38, 0.5), vec3(0.2, 0.24, 0.34), vSeed);
        vec3 col = mix(base, vec3(0.18, 0.52, 0.58), vScan);
        vec3 heat = mix(vec3(0.9, 0.55, 0.2), vec3(0.78, 0.2, 0.16), vHeat);
        col = mix(col, heat * pulse, clamp(vHeat * 1.8, 0.0, 1.0));
        col = mix(col, vec3(0.3, 0.54, 0.58), uDebug * 0.5);
        gl_FragColor = vec4(col, a * (0.85 + vScan * 0.15));`}
      }`,
  });
  debug.hooks.push((on) => { uniforms.uDebug.value = on ? 1 : 0; });
  const cloud = new THREE.Points(geo, mat);
  cloud.frustumCulled = false;
  holder.add(cloud);
  const plane = new THREE.Group();
  plane.add(new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.2), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })));
  plane.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(4.4, 4.2)), new THREE.LineBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.6, toneMapped: false })));
  plane.position.y = -0.4;
  holder.add(plane);
  let lastDir = 0, lastZ = 0;
  const label = textSprite('grad-cam ▸ attention', { color: pick('#c8463d', '#ff4d5e'), height: 0.3 });
  label.position.set(1.9, 1.7, 0.7);
  holder.add(label);
  return {
    update(dt, t) {
      uniforms.uTime.value = t;
      const z = Math.sin(t * 0.7) * 2.5;
      const dir = Math.sign(Math.cos(t * 0.7));
      if (dir !== lastDir) { lastDir = dir; sfx('scan', P, 0.6); }
      if ((lastZ - 0.7) * (z - 0.7) < 0) sfx('beep', P, 0.55);
      lastZ = z;
      uniforms.uScan.value = z;
      plane.position.z = z;
      holder.rotation.y = 0.5 + Math.sin(t * 0.25) * 0.6;
      label.material.opacity = 0.6 + Math.sin(t * 4) * 0.25;
    },
  };
});

/* ---------- FIREWALL FORGE: packets vs a wall of rules ---------- */
station('firewall', [10, -284, 0], { look: [0, 2.6, 0], yaw: -0.75, pitch: 0.18, dist: 16 }, (P) => {
  const g = groupAt(P);
  g.add(makePlatform(13, 1));
  const COLS = 8, ROWS = 5, SZ = 0.95, STEP = 1.05;
  const cellY = (r) => 0.6 + r * STEP + SZ / 2;
  const cellZ = (c) => (c - (COLS - 1) / 2) * STEP;
  const types = [];
  const idx = [...Array(COLS * ROWS).keys()].sort(() => Math.random() - 0.5);
  for (let i = 0; i < COLS * ROWS; i++) types[i] = 'deny';
  idx.slice(0, 9).forEach((i) => { types[i] = 'allow'; });
  idx.slice(9, 12).forEach((i) => { types[i] = 'shadow'; });
  const denyIdx = types.map((t, i) => (t !== 'allow' ? i : -1)).filter((i) => i >= 0);
  const blocks = new THREE.InstancedMesh(new RoundedBoxGeometry(0.35, SZ, SZ, 1, 0.05), std(0xffffff, { rough: 0.6 }), denyIdx.length);
  blocks.castShadow = true;
  const flash = new Float32Array(denyIdx.length);
  const slot = new Map();
  const baseDeny = new THREE.Color(pick(0xeeefea, 0x232733)), baseShadow = new THREE.Color(pick(0xe8c98a, 0x3a3020)), red = new THREE.Color(C.red), amber = new THREE.Color(C.amber);
  denyIdx.forEach((i, k) => {
    const c = i % COLS, r = (i / COLS) | 0;
    _m4.makeTranslation(0, cellY(r), cellZ(c));
    blocks.setMatrixAt(k, _m4);
    blocks.setColorAt(k, types[i] === 'shadow' ? baseShadow : baseDeny);
    slot.set(i, k);
  });
  g.add(blocks);
  // edges per type
  const edgeBox = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.37, SZ, SZ));
  const edgesFor = (filter, color, opacity) => {
    const arr = [];
    const src = edgeBox.attributes.position.array;
    types.forEach((t, i) => {
      if (!filter(t)) return;
      const c = i % COLS, r = (i / COLS) | 0;
      for (let k = 0; k < src.length; k += 3) arr.push(src[k], src[k + 1] + cellY(r), src[k + 2] + cellZ(c));
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity, toneMapped: false }));
    g.add(l);
    return l;
  };
  edgesFor((t) => t === 'deny', pick(0xa0463f, 0x6a2a34), 0.7);
  const allowEdges = edgesFor((t) => t === 'allow', C.deep, pick(0.8, 0.55));
  const shadowEdges = edgesFor((t) => t === 'shadow', C.amber, 0.9);
  // "relatedRuleIds": dashed links from each shadowed rule to the rules hiding it
  const linkPts = [];
  types.forEach((t, i) => {
    if (t !== 'shadow') return;
    const c = i % COLS, r = (i / COLS) | 0;
    const others = denyIdx.filter((j) => types[j] === 'deny').sort((a, b) => Math.abs((a % COLS) - c) + Math.abs(((a / COLS) | 0) - r) - (Math.abs((b % COLS) - c) + Math.abs(((b / COLS) | 0) - r))).slice(0, 2);
    others.forEach((j) => linkPts.push(new THREE.Vector3(-0.3, cellY(r), cellZ(c)), new THREE.Vector3(-0.3, cellY((j / COLS) | 0), cellZ(j % COLS))));
  });
  const linkGeo = new THREE.BufferGeometry().setFromPoints(linkPts);
  const links = new THREE.LineSegments(linkGeo, new THREE.LineDashedMaterial({ color: C.amber, dashSize: 0.12, gapSize: 0.08, transparent: true, opacity: 0.8, toneMapped: false }));
  links.computeLineDistances();
  g.add(links);
  // packets
  const pGeo = new RoundedBoxGeometry(0.24, 0.24, 0.24, 1, 0.05);
  const pMats = { fly: new THREE.MeshBasicMaterial({ color: pick(0x6b7079, 0xffffff), toneMapped: false }), pass: new THREE.MeshBasicMaterial({ color: C.deep, toneMapped: false }), deny: new THREE.MeshBasicMaterial({ color: C.red, toneMapped: false }) };
  const packets = [];
  for (let i = 0; i < 48; i++) { const m = new THREE.Mesh(pGeo, pMats.fly); m.visible = false; g.add(m); packets.push({ m, cell: 0, state: 'off', t: 0, v: 0 }); }
  const burst = new Burst(g, 90, 0.08);
  let spawnT = 0;
  return {
    update(dt, t) {
      spawnT += dt;
      if (spawnT > 0.13) {
        spawnT = 0;
        const p = packets.find((x) => x.state === 'off');
        if (p) {
          p.cell = (Math.random() * COLS * ROWS) | 0;
          const c = p.cell % COLS, r = (p.cell / COLS) | 0;
          p.m.position.set(-12, cellY(r) + rand(-0.2, 0.2), cellZ(c) + rand(-0.2, 0.2));
          p.m.material = pMats.fly; p.m.scale.setScalar(1); p.m.visible = true;
          p.state = 'fly'; p.v = rand(7, 9);
        }
      }
      packets.forEach((p) => {
        if (p.state === 'off') return;
        if (p.state === 'fly') {
          p.m.position.x += p.v * dt;
          p.m.rotation.x += dt * 4;
          if (p.m.position.x > -0.35) {
            if (types[p.cell] === 'allow') { p.state = 'pass'; p.m.material = pMats.pass; }
            else {
              p.state = 'deny'; p.t = 0; p.m.material = pMats.deny;
              const k = slot.get(p.cell); flash[k] = 1;
              sfx('deny', P, 0.45);
              burst.emit(p.m.position.clone().setX(-0.4), C.red, 6, 3);
            }
          }
        } else if (p.state === 'pass') {
          p.m.position.x += p.v * dt;
          if (p.m.position.x > 7) { p.state = 'off'; p.m.visible = false; }
        } else if (p.state === 'deny') {
          p.t += dt / 0.25;
          p.m.position.x -= dt * 3;
          p.m.scale.setScalar(Math.max(0, 1 - p.t));
          if (p.t >= 1) { p.state = 'off'; p.m.visible = false; }
        }
      });
      denyIdx.forEach((i, k) => {
        const shadow = types[i] === 'shadow';
        flash[k] = Math.max(0, flash[k] - dt * 3);
        const blink = shadow ? 0.35 + 0.35 * Math.sin(t * 5 + k) : 0;
        _col.copy(shadow ? baseShadow : baseDeny).lerp(shadow ? amber : red, Math.max(flash[k], blink));
        blocks.setColorAt(k, _col);
      });
      blocks.instanceColor.needsUpdate = true;
      shadowEdges.material.opacity = 0.55 + Math.sin(t * 5) * 0.35;
      allowEdges.material.opacity = 0.4 + Math.sin(t * 2) * 0.15;
      links.material.dashOffset = -t * 0.6;
      burst.update(dt);
    },
  };
});

/* ---------- ALIGNAI: cards orbit, then snap into a week ---------- */
station('align', [-10, -316, -4], { look: [0, 3.3, 0], yaw: 0.3, pitch: 0.1, dist: 14 }, (P) => {
  const g = groupAt(P);
  g.add(makePlatform(11, 1));
  const orb = new THREE.Group(); orb.position.y = 3.2; g.add(orb);
  const orbCore = mesh(new THREE.SphereGeometry(0.75, 32, 16), std(C.accent, { emissive: C.accent, ei: pick(0.1, 0.45), rough: pick(0.35, 0.25) }));
  const orbRing = mesh(new THREE.TorusGeometry(1.15, 0.035, 8, 96), std(pick(0xc4c8cf, C.ink), { metal: pick(0.85, 0.6), rough: pick(0.25, 0.3) }), false);
  orbRing.rotation.x = 1.2;
  orb.add(orbCore, orbRing);
  const data = [
    ['FYP sync', 'Mon 10:00', pick('#6f9f00', '#c6ff3d')], ['AI lab', 'Mon 11:30', pick('#2a8ea3', '#3de0ff')], ['SOFTEC standup', 'Mon 13:00', pick('#c98a1c', '#ffb53d')],
    ['Unity build', 'Tue 15:00', pick('#7b5cf0', '#9b7bff')], ['DB quiz prep', 'Tue 17:00', pick('#e5679a', '#ff4d8d')], ['Code review', 'Tue 18:30', pick('#6f9f00', '#c6ff3d')],
    ['OS reading', 'Wed 20:00', pick('#2a8ea3', '#3de0ff')], ['TD patch', 'Wed 09:00', pick('#7b5cf0', '#9b7bff')], ['Data Sci A3', 'Wed 14:00', pick('#c98a1c', '#ffb53d')],
    ['Gym', 'Thu 19:00', pick('#e5679a', '#ff4d8d')], ['Paper edits', 'Thu 21:00', pick('#6f9f00', '#c6ff3d')], ['Plan next week', 'Thu 22:00', pick('#2a8ea3', '#3de0ff')],
  ];
  const cards = data.map(([title, time, color], i) => {
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180;
    const x = cv.getContext('2d');
    x.fillStyle = pick('#fafaf6', '#12151c'); x.beginPath(); x.roundRect(0, 0, 320, 180, 18); x.fill();
    x.strokeStyle = pick('rgba(30,27,24,0.14)', 'rgba(255,255,255,0.12)'); x.lineWidth = 2; x.stroke();
    x.fillStyle = color; x.beginPath(); x.roundRect(16, 24, 8, 132, 4); x.fill();
    x.fillStyle = pick('#22252b', '#e9e9e2'); x.font = '600 30px "Space Grotesk", sans-serif'; x.fillText(title, 42, 76);
    x.fillStyle = pick('#9a9da4', '#8b909c'); x.font = '500 20px "JetBrains Mono", monospace'; x.fillText(time, 42, 120);
    x.strokeStyle = color; x.lineWidth = 3; x.strokeRect(266, 52, 28, 28);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = mesh(new THREE.PlaneGeometry(1.9, 1.07), std(0xffffff, { rough: 0.6, side: THREE.DoubleSide }), true);
    m.material.map = tex;
    g.add(m);
    const col = i % 4, row = (i / 4) | 0;
    return { m, grid: new THREE.Vector3((col - 1.5) * 2.15, 4.6 - row * 1.3, 1.4), snapped: false, flipped: false };
  });
  const dummy = new THREE.Object3D();
  const qOrbit = new THREE.Quaternion(), qGrid = new THREE.Quaternion(), qFlip = new THREE.Quaternion();
  const pOrbit = new THREE.Vector3();
  const X = new THREE.Vector3(1, 0, 0);
  return {
    update(dt, t) {
      const cyc = t % 10;
      let sum = 0;
      cards.forEach((c, i) => {
        const a = (i / cards.length) * Math.PI * 2 + t * 0.35;
        pOrbit.set(Math.cos(a) * 4.6, 3.1 + Math.sin(a * 2 + t) * 0.4, Math.sin(a) * 4.6);
        dummy.position.copy(pOrbit);
        dummy.lookAt(pOrbit.x * 2, pOrbit.y, pOrbit.z * 2);
        qOrbit.copy(dummy.quaternion);
        const go = easeInOutCubic(clamp((cyc - 3.6 - i * 0.05) / 1.0));
        if (go >= 1 && !c.snapped) { c.snapped = true; sfx('snap', P, 0.55); }
        if (go < 1) c.snapped = false;
        const back = easeInOutCubic(clamp((cyc - 8.3 - i * 0.04) / 1.0));
        const k = go - back;
        sum += k;
        c.m.position.lerpVectors(pOrbit, c.grid, k);
        c.m.quaternion.slerpQuaternions(qOrbit, qGrid, k);
        const flip = easeInOutCubic(clamp((cyc - 5.0 - i * 0.22) / 0.5));
        if (flip > 0 && !c.flipped) { c.flipped = true; sfx('flip', P, 0.5); }
        if (flip === 0) c.flipped = false;
        if (flip > 0 && flip < 1) { qFlip.setFromAxisAngle(X, flip * Math.PI * 2); c.m.quaternion.multiply(qFlip); }
      });
      const k = sum / cards.length;
      orb.scale.setScalar(lerp(1, 0.45, k));
      orb.position.set(0, lerp(3.2, 3.0, k), lerp(0, -1.6, k));
      orbRing.rotation.z += dt * 0.8;
      orbCore.material.emissiveIntensity = pick(0.1, 0.4) + Math.sin(t * 3) * pick(0.05, 0.15);
    },
  };
});

/* ---------- AMBIENT: drifting blocks for the closing sections ---------- */
station('ambient', [0, -352, 0], { look: [0, 3.2, 0], yaw: 0, pitch: 0.12, dist: 18 }, (P) => {
  const g = groupAt(P);
  g.add(makePlatform(22, 1.5));
  const N = pick(isMobile ? 90 : 160, isMobile ? 140 : 260);
  const im = new THREE.InstancedMesh(new RoundedBoxGeometry(0.5, 0.5, 0.5, 1, 0.06), std(0xffffff, { rough: 0.5 }), N);
  im.castShadow = true;
  const d = [];
  for (let i = 0; i < N; i++) {
    d.push({ x: rand(-20, 20), y: rand(0.5, 14), z: rand(-14, 6), s: rand(0.3, 1.1), rs: rand(-1, 1), vy: rand(0.15, 0.5), ph: rand(0, 6) });
    const r = Math.random();
    im.setColorAt(i, _col.setHex(DARK ? (r < 0.1 ? C.accent : r < 0.16 ? C.violet : r < 0.5 ? 0x3a3f4b : 0x22262f) : (r < 0.1 ? C.accent : r < 0.16 ? C.violet : r < 0.24 ? C.cyan : r < 0.6 ? 0xdedfd8 : 0xc6c8c0)));
  }
  g.add(im);
  const e = new THREE.Euler();
  return {
    update(dt, t) {
      d.forEach((b, i) => {
        b.y += b.vy * dt;
        if (b.y > 14) b.y = 0.5;
        e.set(t * b.rs + b.ph, t * b.rs * 0.7, 0);
        _m4.compose(_p.set(b.x + Math.sin(t * 0.3 + b.ph) * 0.5, b.y, b.z), _q.setFromEuler(e), _s.setScalar(b.s));
        im.setMatrixAt(i, _m4);
      });
      _s.setScalar(1);
      im.instanceMatrix.needsUpdate = true;
    },
  };
});

/* ---------- KLAYM: real KLAYM keychains, rebuilt in 3D, swinging on a display rail ---------- */
station('klaym', [0, -398, 0], { look: [0, 4.3, 0], yaw: 0.14, pitch: 0.08, dist: 16.5, fitW: 13.5 }, (P) => {
  const g = groupAt(P);
  g.add(makePlatform(11, 1));
  const RAIL_Y = 6.2;
  const metal = std(0xc9ccd4, { metal: 0.85, rough: 0.28 });
  const clay = (c) => track(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.35 }));

  // stand
  const rail = mesh(new THREE.CylinderGeometry(0.06, 0.06, 12.4, 12), metal);
  rail.rotation.z = Math.PI / 2; rail.position.y = RAIL_Y;
  g.add(rail);
  for (const sx of [-6.2, 6.2]) {
    const post = mesh(new THREE.CylinderGeometry(0.07, 0.07, RAIL_Y, 10), metal); post.position.set(sx, RAIL_Y / 2, 0);
    const foot = mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.12, 24), metal); foot.position.set(sx, 0.06, 0);
    g.add(post, foot);
  }
  // KLAYM sign sitting on the rail
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 168;
  const x = cv.getContext('2d');
  x.fillStyle = pick('#fafaf6', '#efe6d6'); x.beginPath(); x.roundRect(0, 0, 512, 168, 40); x.fill();
  x.fillStyle = pick('#16181c', '#1a1717'); x.font = '700 92px "Space Grotesk", sans-serif'; x.textAlign = 'center'; x.fillText('KLAYM', 256, 98);
  x.fillStyle = pick('#8a8e96', '#8a7f72'); x.font = '500 22px "JetBrains Mono", monospace'; x.fillText('polymer clay studio', 256, 140);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sign = new THREE.Group(); sign.position.set(0, RAIL_Y + 0.72, 0);
  sign.add(mesh(new RoundedBoxGeometry(2.7, 0.9, 0.14, 3, 0.06), clay(pick(0xfafaf6, 0xefe6d6))));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.85), track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 })));
  face.position.z = 0.075; sign.add(face);
  for (const sx of [-0.8, 0.8]) { const peg = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), metal); peg.position.set(sx, -0.55, 0); sign.add(peg); }
  g.add(sign);

  // ---- KLAYM pieces, modelled after real keychains from @kklaym ----
  const black = clay(0x262626);
  // a soft key light over the rail so the dark pieces still read
  const key = new THREE.PointLight(0xfff4e6, 55, 20, 2);
  key.position.copy(P).add(new THREE.Vector3(0, 8, 7));
  scene.add(key);
  const silver = metal;
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  };
  const paintedClay = (tex) => track(new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3 }));
  // extrude a shape and paint its face; the face UVs are the shape's own x/y, mapped into the texture
  const paintedExtrude = (shape, tex, span, depth = 0.1) => {
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1 / span, 1 / span);
    tex.offset.set(0.5, 0.5);
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 4, curveSegments: 28 });
    geo.translate(0, 0, -depth / 2);
    return mesh(geo, paintedClay(tex));
  };
  const hand = (px) => `600 ${px}px "Segoe Print", "Comic Sans MS", "Chalkboard SE", cursive`;

  // F1 car seen from above, like the charms: body colour, accent stripes, wings and tyres
  function f1Car(bodyCol, accentCol, wingCol) {
    const c = new THREE.Group();
    const bodyM = clay(bodyCol), accent = clay(accentCol), wingM = clay(wingCol);
    const sh = new THREE.Shape();
    const half = [[0.05, -0.86], [0.09, -0.3], [0.22, -0.16], [0.24, 0.34], [0.12, 0.62], [0.1, 0.74]];
    sh.moveTo(half[0][0], half[0][1]);
    half.forEach(([x, y]) => sh.lineTo(x, y));
    [...half].reverse().forEach(([x, y]) => sh.lineTo(-x, y));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3 });
    geo.translate(0, 0, -0.06);
    c.add(mesh(geo, bodyM));
    const fw = mesh(new RoundedBoxGeometry(0.78, 0.09, 0.06, 2, 0.02), wingM); fw.position.y = -0.8; c.add(fw);
    const fwStripe = mesh(new RoundedBoxGeometry(0.7, 0.03, 0.07, 1, 0.01), accent); fwStripe.position.set(0, -0.8, 0.01); c.add(fwStripe);
    const rw = mesh(new RoundedBoxGeometry(0.62, 0.16, 0.08, 2, 0.03), wingM); rw.position.y = 0.8; c.add(rw);
    const tyre = clay(0x1c1c1c);
    for (const sx of [-1, 1]) {
      const pod = mesh(new RoundedBoxGeometry(0.08, 0.46, 0.04, 1, 0.02), accent); pod.position.set(sx * 0.17, 0.08, 0.1); c.add(pod);
      for (const [wy, r] of [[-0.5, 0.13], [0.46, 0.15]]) {
        const wheel = mesh(new THREE.CylinderGeometry(r, r, 0.14, 18), tyre); wheel.rotation.z = Math.PI / 2; wheel.position.set(sx * 0.35, wy, 0); c.add(wheel);
      }
    }
    const noseStripe = mesh(new RoundedBoxGeometry(0.05, 0.42, 0.04, 1, 0.015), accent); noseStripe.position.set(0, -0.48, 0.09); c.add(noseStripe);
    const halo = mesh(new THREE.TorusGeometry(0.09, 0.022, 6, 16, Math.PI), tyre); halo.position.set(0, -0.08, 0.12); c.add(halo);
    c.rotation.z = Math.PI; // hangs rear-wing up, nose down
    c.scale.setScalar(0.85);
    return c;
  }

  const pieces = [
    () => { // cassette tape
      const c = new THREE.Group();
      c.add(mesh(new RoundedBoxGeometry(1.5, 0.96, 0.16, 3, 0.06), clay(0xf06a2a)));
      const tex = canvasTex(512, 328, (x, w, h) => {
        x.fillStyle = '#f06a2a'; x.fillRect(0, 0, w, h);
        x.fillStyle = '#f4e6cf'; x.beginPath(); x.roundRect(34, 28, w - 68, 92, 10); x.fill();
        x.strokeStyle = '#1a1a1a'; x.lineWidth = 3; x.strokeRect(34, 128, w - 68, 6);
        x.fillStyle = '#1a1a1a'; x.font = hand(44); x.fillText('This Is Me 63727', 56, 92);
        x.fillStyle = '#121212'; x.beginPath(); x.roundRect(70, 146, w - 140, 74, 30); x.fill();
        for (const cx of [150, w - 150]) {
          x.fillStyle = '#e23b2e'; x.beginPath(); x.arc(cx, 183, 28, 0, 7); x.fill();
          x.fillStyle = '#121212'; for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; x.beginPath(); x.arc(cx + Math.cos(a) * 15, 183 + Math.sin(a) * 15, 5, 0, 7); x.fill(); }
        }
        x.fillStyle = '#e23b2e'; x.fillRect(w / 2 - 40, 172, 80, 22);
        x.fillStyle = '#121212'; x.beginPath(); x.moveTo(120, h); x.lineTo(150, 250); x.lineTo(w - 150, 250); x.lineTo(w - 120, h); x.fill();
        x.fillStyle = '#f4e6cf'; for (const dx of [-110, -40, 40, 110]) { x.beginPath(); x.arc(w / 2 + dx, 290, 7, 0, 7); x.fill(); }
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.92), paintedClay(tex)); face.position.z = 0.081;
      c.add(face);
      c.scale.setScalar(0.78);
      return c;
    },
    () => f1Car(0x262626, 0xff7a1a, 0x262626), // papaya and black
    () => f1Car(0xd7262e, 0xf5f2ea, 0x1a1a1a), // red with white details
    () => { // vinyl record, with an 8-ball on the same chain
      const c = new THREE.Group();
      const tex = canvasTex(256, 256, (x, w) => {
        x.fillStyle = '#1f1f1f'; x.beginPath(); x.arc(128, 128, 128, 0, 7); x.fill();
        x.strokeStyle = 'rgba(255,255,255,0.16)'; x.lineWidth = 1.5;
        for (let r = 60; r < 124; r += 5) { x.beginPath(); x.arc(128, 128, r, 0, 7); x.stroke(); }
        x.fillStyle = '#e02b2b'; x.beginPath(); x.arc(128, 128, 48, 0, 7); x.fill();
        x.fillStyle = '#111'; x.beginPath(); x.arc(128, 128, 9, 0, 7); x.fill();
      });
      const disc = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 48), black); disc.rotation.x = Math.PI / 2; c.add(disc);
      for (const sz of [1, -1]) { const f = new THREE.Mesh(new THREE.CircleGeometry(0.62, 48), paintedClay(tex)); f.position.z = sz * 0.041; if (sz < 0) f.rotation.y = Math.PI; c.add(f); }
      const ball = new THREE.Group(); ball.position.set(-0.34, 0.5, 0.3);
      ball.add(mesh(new THREE.SphereGeometry(0.22, 28, 18), black));
      const eight = canvasTex(128, 128, (x) => { x.fillStyle = '#f5f2ea'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill(); x.fillStyle = '#111'; x.font = '700 82px "Space Grotesk", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('8', 64, 70); });
      const decal = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), paintedClay(eight)); decal.position.z = 0.215; ball.add(decal);
      const spring = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), silver); spring.position.set(0, 0.3, 0); ball.add(spring);
      c.add(ball);
      return c;
    },
    () => { // classic Beetle, side view
      const c = new THREE.Group();
      const green = clay(0x1d4a3b);
      const sh = new THREE.Shape();
      sh.moveTo(-0.8, 0.1);
      sh.bezierCurveTo(-0.82, 0.32, -0.62, 0.38, -0.4, 0.42);
      sh.bezierCurveTo(-0.28, 0.82, 0.32, 0.84, 0.48, 0.44);
      sh.bezierCurveTo(0.7, 0.4, 0.82, 0.3, 0.8, 0.1);
      sh.lineTo(-0.8, 0.1);
      const body = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 6, curveSegments: 32 });
      body.translate(0, -0.42, -0.25);
      c.add(mesh(body, green));
      const glass = clay(0x0e1412);
      const win = new THREE.Shape();
      win.moveTo(-0.26, 0.46); win.bezierCurveTo(-0.16, 0.72, 0.24, 0.74, 0.36, 0.46); win.lineTo(-0.26, 0.46);
      for (const sz of [1, -1]) {
        const wg = new THREE.ExtrudeGeometry(win, { depth: 0.02, bevelEnabled: false, curveSegments: 20 });
        const w = mesh(wg, glass, false); w.position.set(0, -0.42, sz * 0.36 - (sz < 0 ? 0.02 : 0)); c.add(w);
      }
      for (const wx of [-0.5, 0.5]) {
        const wheel = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.78, 24), black); wheel.rotation.x = Math.PI / 2; wheel.position.set(wx, -0.34, 0); c.add(wheel);
        for (const sz of [1, -1]) { const hub = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 16), silver, false); hub.rotation.x = Math.PI / 2; hub.position.set(wx, -0.34, sz * 0.4); c.add(hub); }
      }
      const head = mesh(new THREE.SphereGeometry(0.06, 12, 8), clay(0xffd34d), false); head.position.set(-0.86, -0.18, 0.2); c.add(head);
      const tail = mesh(new THREE.SphereGeometry(0.05, 12, 8), clay(0xd8312b), false); tail.position.set(0.86, -0.16, 0.2); c.add(tail);
      for (const bx of [-0.9, 0.9]) { const bump = mesh(new RoundedBoxGeometry(0.06, 0.06, 0.66, 1, 0.02), silver, false); bump.position.set(bx, -0.3, 0); c.add(bump); }
      c.rotation.y = -0.35;
      c.scale.setScalar(0.78);
      return c;
    },
    () => { // light-blue guitar with stickers
      const c = new THREE.Group();
      const sh = new THREE.Shape();
      sh.moveTo(0, -0.42);
      sh.bezierCurveTo(0.42, -0.45, 0.48, -0.1, 0.3, 0.02);
      sh.bezierCurveTo(0.42, 0.18, 0.42, 0.42, 0.24, 0.4);
      sh.bezierCurveTo(0.16, 0.28, 0.07, 0.25, 0, 0.25);
      sh.bezierCurveTo(-0.07, 0.25, -0.14, 0.32, -0.2, 0.48);
      sh.bezierCurveTo(-0.45, 0.46, -0.45, 0.15, -0.3, 0.02);
      sh.bezierCurveTo(-0.48, -0.12, -0.42, -0.45, 0, -0.42);
      const tex = canvasTex(256, 256, (x) => {
        x.fillStyle = '#8fd0e6'; x.fillRect(0, 0, 256, 256);
        x.fillStyle = '#f7f5ef'; x.beginPath(); x.ellipse(118, 150, 70, 92, -0.3, 0, 7); x.fill();
        const stk = [['#141414', 60, 70, 46, 18], ['#f2c94c', 150, 96, 30, 22], ['#141414', 150, 150, 38, 14], ['#2f80ed', 70, 120, 22, 26], ['#141414', 96, 190, 50, 12], ['#eb5757', 170, 182, 24, 20]];
        stk.forEach(([col, sx, sy, w, h]) => { x.fillStyle = col; x.fillRect(sx, sy, w, h); });
        x.fillStyle = '#b3262e'; x.font = '700 40px "Segoe Print", cursive'; x.fillText('BJ', 92, 160);
        x.fillStyle = '#d9d9d9'; for (let k = 0; k < 6; k++) x.fillRect(122 + k * 4, 0, 1.5, 256);
      });
      const bodyMesh = paintedExtrude(sh, tex, 1.0, 0.1);
      c.add(bodyMesh);
      const wood = clay(0x8a5a3c);
      const neck = mesh(new RoundedBoxGeometry(0.11, 1.0, 0.05, 1, 0.02), wood); neck.position.set(0, 0.74, 0.03); c.add(neck);
      for (let k = 0; k < 9; k++) { const fr = mesh(new THREE.BoxGeometry(0.11, 0.008, 0.06), silver, false); fr.position.set(0, 0.32 + k * 0.1, 0.035); c.add(fr); }
      const headstock = mesh(new RoundedBoxGeometry(0.16, 0.26, 0.05, 1, 0.03), wood); headstock.position.set(0.03, 1.36, 0.03); headstock.rotation.z = -0.1; c.add(headstock);
      for (let k = 0; k < 6; k++) { const tn = mesh(new THREE.SphereGeometry(0.022, 6, 4), black, false); tn.position.set(0.12, 1.25 + k * 0.035, 0.04); c.add(tn); }
      c.rotation.z = Math.PI; // ring on the body, neck hanging down
      c.scale.setScalar(0.72);
      return c;
    },
    () => { // striped jersey with a 10
      const sh = new THREE.Shape();
      [[-0.32, -0.5], [0.32, -0.5], [0.32, 0.12], [0.5, 0.02], [0.6, 0.22], [0.4, 0.45], [0.14, 0.5], [0, 0.42], [-0.14, 0.5], [-0.4, 0.45], [-0.6, 0.22], [-0.5, 0.02], [-0.32, 0.12]]
        .forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
      const tex = canvasTex(256, 256, (x) => {
        x.fillStyle = '#fbfbf7'; x.fillRect(0, 0, 256, 256);
        x.fillStyle = '#7cc0ea'; for (let k = 0; k < 6; k++) x.fillRect(14 + k * 42, 0, 18, 256);
        x.fillStyle = '#141414'; x.font = '700 92px "Space Grotesk", sans-serif'; x.textAlign = 'center'; x.fillText('10', 128, 170);
      });
      const c = new THREE.Group();
      c.add(paintedExtrude(sh, tex, 1.22, 0.1));
      c.scale.setScalar(0.95);
      return c;
    },
    () => { // "Drink More Water" bottle
      const sh = new THREE.Shape();
      sh.moveTo(-0.3, -0.5); sh.lineTo(0.3, -0.5); sh.quadraticCurveTo(0.34, -0.5, 0.34, -0.44);
      sh.lineTo(0.34, 0.2); sh.quadraticCurveTo(0.34, 0.32, 0.16, 0.38); sh.lineTo(0.16, 0.5);
      sh.lineTo(-0.16, 0.5); sh.lineTo(-0.16, 0.38); sh.quadraticCurveTo(-0.34, 0.32, -0.34, 0.2);
      sh.lineTo(-0.34, -0.44); sh.quadraticCurveTo(-0.34, -0.5, -0.3, -0.5);
      const tex = canvasTex(256, 256, (x) => {
        x.fillStyle = '#b8b2ee'; x.fillRect(0, 0, 256, 256);
        x.fillStyle = '#ffffff'; for (let k = 0; k < 14; k++) { x.beginPath(); x.arc(40 + Math.random() * 176, 40 + Math.random() * 190, 2 + Math.random() * 2, 0, 7); x.fill(); }
        x.fillStyle = '#141414'; x.font = hand(30); x.textAlign = 'center';
        ['Drink', 'More', 'Water'].forEach((t, k) => x.fillText(t, 128, 112 + k * 34));
      });
      const c = new THREE.Group();
      c.add(paintedExtrude(sh, tex, 1.05, 0.12));
      const cap = mesh(new RoundedBoxGeometry(0.36, 0.2, 0.2, 2, 0.05), black); cap.position.y = 0.6; c.add(cap);
      c.scale.setScalar(1.05);
      return c;
    },
  ];

  const ringGeo = new THREE.TorusGeometry(0.13, 0.026, 8, 24);
  const linkGeo = new THREE.TorusGeometry(0.065, 0.018, 6, 16);
  const box = new THREE.Box3();
  // build every piece first so the rail can be spaced by their real widths
  const built = pieces.map((make) => {
    const charm = make();
    charm.scale.multiplyScalar(1.3);
    box.setFromObject(charm);
    return { charm, top: box.max.y, h: box.max.y - box.min.y, r: (box.max.x - box.min.x) / 2, cx: (box.max.x + box.min.x) / 2 };
  });
  const SPAN = 10.6;
  let pairSum = 0;
  for (let i = 1; i < built.length; i++) pairSum += built[i - 1].r + built[i].r;
  const gap = Math.max(0.1, (SPAN - pairSum) / (built.length - 1));
  let cursor = -SPAN / 2;
  const keys = built.map((bp, i) => {
    if (i > 0) cursor += built[i - 1].r + bp.r + gap;
    const pivot = new THREE.Group();
    pivot.position.set(cursor - bp.cx, RAIL_Y, 0);
    const ring = mesh(ringGeo, metal, false); ring.position.y = -0.1; ring.rotation.y = Math.PI / 2; pivot.add(ring);
    const nLinks = 3 + (i % 3);
    for (let k = 0; k < nLinks; k++) { const l = mesh(linkGeo, metal, false); l.position.y = -0.27 - k * 0.12; l.rotation.y = k % 2 ? 0 : Math.PI / 2; pivot.add(l); }
    const holder = new THREE.Group();
    holder.add(bp.charm);
    bp.charm.position.y -= bp.top; // top of the piece meets the last chain link
    holder.position.y = -0.3 - nLinks * 0.12;
    pivot.add(holder);
    g.add(pivot);
    const L = -holder.position.y + bp.h / 2; // pivot to the piece's centre
    return { pivot, holder, L, r: bp.r * 0.95, cx: bp.cx, px: pivot.position.x, ax: 0, az: rand(-0.15, 0.15), vx: 0, vz: 0, ph: rand(0, 6), lastJ: 0 };
  });
  const hitPos = new THREE.Vector3();
  // pieces knock into their neighbours instead of passing through them
  const WALL = 6.2 - 0.12; // the posts stop the end pieces too
  function collide() {
    for (const k of keys) {
      const c = Math.cos(k.az);
      const x = k.px + k.L * Math.sin(k.az) + k.cx * c;
      const push = x - k.r < -WALL ? -WALL - (x - k.r) : x + k.r > WALL ? WALL - (x + k.r) : 0;
      if (push) {
        k.az += push / k.L;
        const v = k.L * k.vz * c;
        if (v * push < 0) {
          k.vz = -k.vz * 0.4;
          if (Math.abs(v) > 0.35) { hitPos.set(P.x + Math.sign(-push) * WALL, P.y + RAIL_Y - k.L, P.z); clack(hitPos, Math.abs(v) * 4, 0.9); }
        }
      }
    }
    for (let i = 0; i < keys.length; i++) {
      for (let j = i + 1; j < Math.min(keys.length, i + 3); j++) {
        const a = keys[i], b = keys[j];
        const ca = Math.cos(a.az), cb = Math.cos(b.az);
        const xa = a.px + a.L * Math.sin(a.az) + a.cx * ca;
        const xb = b.px + b.L * Math.sin(b.az) + b.cx * cb;
        const za = a.L * Math.sin(a.ax), zb = b.L * Math.sin(b.ax);
        if (Math.abs(za - zb) > (a.r + b.r) * 0.6) continue;
        const overlap = a.r + b.r - (xb - xa);
        if (overlap <= 0) continue;
        a.az -= (overlap * 0.5) / a.L;
        b.az += (overlap * 0.5) / b.L;
        const va = a.L * a.vz * ca, vb = b.L * b.vz * cb;
        const rel = va - vb; // > 0: closing in on each other
        if (rel > 0) {
          const imp = ((1 + 0.45) * rel) / 2;
          a.vz -= imp / (a.L * ca);
          b.vz += imp / (b.L * cb);
          if (rel > 0.35) {
            hitPos.set(P.x + (xa + xb) / 2, P.y + RAIL_Y - (a.L + b.L) / 2, P.z);
            clack(hitPos, rel * 4, 1.35);
          }
        }
      }
    }
  }

  // a click anywhere in this section sets them swinging
  addEventListener('click', (e) => {
    if (activeName !== 'klaym' || e.target.closest('a, button, nav, input')) return;
    keys.forEach((k) => { k.vz += rand(-1.6, 1.6); k.vx += rand(-0.8, 0.8); });
    window.kdSound?.jingle(0.9, 0);
  });

  let lastMx = 0;
  const wp = new THREE.Vector3(), wpos = new THREE.Vector3();
  return {
    update(dt, t, active) {
      const mvx = dt > 0 ? (mouse.x - lastMx) / dt : 0;
      lastMx = mouse.x;
      keys.forEach((k) => {
        let fz = Math.sin(t * 0.7 + k.ph) * 0.25, fx = Math.sin(t * 0.5 + k.ph * 1.7) * 0.12;
        k.pivot.getWorldPosition(wpos);
        wp.copy(wpos).project(camera);
        if (active && Math.abs(mvx) > 0.05) {
          const fall = Math.max(0, 1 - Math.abs(wp.x - mouse.x) * 2.5);
          fz += -mvx * 4 * fall;
        }
        const w2 = 9.8 / k.L;
        k.vz += (-w2 * Math.sin(k.az) - 0.9 * k.vz + fz) * dt;
        k.vx += (-w2 * Math.sin(k.ax) - 0.9 * k.vx + fx) * dt;
        k.az = clamp(k.az + k.vz * dt, -0.9, 0.9);
        k.ax = clamp(k.ax + k.vx * dt, -0.8, 0.8);
        k.pivot.rotation.set(k.ax, 0, k.az);
        k.holder.rotation.y = Math.sin(t * 0.6 + k.ph) * 0.45 + k.az * 0.6;
        if (Math.abs(k.vz) > 2.2 && t - k.lastJ > 0.6) { k.lastJ = t; const vol = Math.min(1, Math.abs(k.vz) / 5) * proximity(wpos); if (vol > 0.02) window.kdSound?.jingle(vol, clamp(wp.x, -1, 1) * 0.7); }
      });
      collide();
      keys.forEach((k) => k.pivot.rotation.set(k.ax, 0, k.az));
      sign.rotation.y = Math.sin(t * 0.4) * 0.04;
    },
  };
});

const stationList = Object.values(STATIONS);

/* ==========================================================================
   Scroll → camera
   ========================================================================== */
const metas = [...document.querySelectorAll('[data-station]')].map((el) => ({
  el, station: el.dataset.station, side: el.dataset.side || 'center',
  distMul: parseFloat(el.dataset.dist || '1'), shiftY: parseFloat(el.dataset.shifty || '0'), sx: parseFloat(el.dataset.sx), top: 0, h: 0,
}));
function measure() {
  measureHeroFrame();
  metas.forEach((m) => { const r = m.el.getBoundingClientRect(); m.top = r.top + scrollY; m.h = r.height; });
}
const KEYS = ['tx', 'ty', 'tz', 'yaw', 'pitch', 'dist', 'sx', 'sy'];
const A = {}, B = {}, camT = {}, camC = {};
function camState(m, out) {
  const s = STATIONS[m.station];
  out.tx = s.P.x + s.cam.look[0];
  out.ty = s.P.y + s.cam.look[1];
  out.tz = s.P.z + s.cam.look[2];
  out.yaw = s.cam.yaw + (s.cam.orbit && !reduced ? Math.sin(T * 0.12) * s.cam.orbit : 0);
  out.pitch = s.cam.pitch;
  const base = typeof s.cam.dist === 'function' ? s.cam.dist() : s.cam.dist;
  const mobileMul = m.station === 'hero' ? 1 : isMobile ? Math.max(1, 1.05 / (camera.aspect * 1.25)) : 1;
  out.dist = base * m.distMul * mobileMul;
  // some scenes must always show their full width (e.g. the KLAYM rail on phones)
  if (s.cam.fitW && isMobile) out.dist = Math.max(out.dist, s.cam.fitW / 2 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
  if (m.station === 'hero') { out.sx = 0; out.sy = heroFrame.sy; }
  else if (isMobile) { out.sx = 0; out.sy = m.side === 'center' ? m.shiftY : 0.2; }
  else { out.sx = !Number.isNaN(m.sx) ? m.sx : m.side === 'left' ? 0.2 : m.side === 'right' ? -0.2 : 0; out.sy = m.shiftY; }
}
let activeName = 'hero';
function updateCamTarget() {
  const mid = scrollY + innerHeight * 0.5;
  const center = (i) => metas[i].top + metas[i].h / 2;
  if (mid <= center(0)) { camState(metas[0], camT); activeName = metas[0].station; return; }
  let i = 0;
  while (i < metas.length - 1 && mid >= center(i + 1)) i++;
  if (i >= metas.length - 1) { camState(metas[metas.length - 1], camT); activeName = metas[metas.length - 1].station; return; }
  let t = (mid - center(i)) / (center(i + 1) - center(i));
  t = smooth(clamp((t - 0.18) / 0.64));
  camState(metas[i], A);
  camState(metas[i + 1], B);
  for (const k of KEYS) camT[k] = lerp(A[k], B[k], t);
  activeName = t < 0.5 ? metas[i].station : metas[i + 1].station;
}

const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => { mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });

const _target = new THREE.Vector3();
let introUntil = 0;
function applyCamera(dt, snap = false) {
  const k = snap ? 1 : 1 - Math.exp(-dt * (T < introUntil ? 1.4 : 4.5));
  for (const key of KEYS) camC[key] = camC[key] === undefined || snap ? camT[key] : camC[key] + (camT[key] - camC[key]) * k;
  mouse.sx += (mouse.x - mouse.sx) * (1 - Math.exp(-dt * 3));
  mouse.sy += (mouse.y - mouse.sy) * (1 - Math.exp(-dt * 3));
  const yaw = camC.yaw + (reduced ? 0 : mouse.sx * 0.05);
  const pitch = camC.pitch + (reduced ? 0 : mouse.sy * 0.03);
  _target.set(camC.tx, camC.ty, camC.tz);
  camera.position.set(
    camC.tx + Math.sin(yaw) * Math.cos(pitch) * camC.dist,
    camC.ty + Math.sin(pitch) * camC.dist,
    camC.tz + Math.cos(yaw) * Math.cos(pitch) * camC.dist,
  );
  camera.lookAt(_target);
  const W = innerWidth, H = innerHeight;
  camera.setViewOffset(W, H, -camC.sx * W, camC.sy * H, W, H);
  scene.fog.near = camC.dist * 0.85 + 5;
  scene.fog.far = camC.dist + 34;
  platformMats.forEach((m) => { m.uniforms.uFogFar.value = scene.fog.far; });
  sun.position.set(camC.tx + 10, camC.ty + 18, camC.tz + 9);
  sun.target.position.copy(_target);
  rim.position.set(camC.tx - 7, camC.ty + 4, camC.tz + 6);
}

/* ---------- input ---------- */
const raycaster = new THREE.Raycaster();
const lettersPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); // the hero letters stand at z = 0
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
addEventListener('click', (e) => {
  if (activeName !== 'hero' || scrollY > innerHeight * 0.6) return;
  if (e.target.closest('a, button, nav, .panel, input, kbd, .hero-copy')) return;
  userThrew = true;
  raycaster.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  const ray = raycaster.ray;
  // what's under the cursor: a block if there is one, else the letters' plane or the floor
  heroSet.mesh.boundingSphere = null; // the blocks move, so let three.js re-measure them
  const hit = raycaster.intersectObject(heroSet.mesh, false)[0];
  let target = hit ? hit.point.clone() : null;
  if (!target) {
    const a = ray.intersectPlane(lettersPlane, new THREE.Vector3());
    const b = ray.intersectPlane(groundPlane, new THREE.Vector3());
    const da = a ? a.distanceTo(ray.origin) : Infinity, db = b ? b.distanceTo(ray.origin) : Infinity;
    target = Math.min(da, db) < 90 ? (da < db ? a : b) : ray.at(35, new THREE.Vector3());
  }
  const from = camera.position.clone().addScaledVector(ray.direction, 2.5);
  lobBall(from, target).killY = -12;
});
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(input|textarea|select)$/i.test(e.target.tagName)) return;
  if (e.key === 'r' || e.key === 'R') { heroSet?.rebuildAll(); knockSets.forEach((s) => s.rebuildAll()); }
});

document.querySelectorAll('[data-vp]').forEach((b) => b.addEventListener('click', (e) => {
  e.stopPropagation();
  const a = b.dataset.vp;
  if (a === 'throw') { userThrew = true; throwAtLetters(); }
  else if (a === 'rebuild') heroSet?.rebuildAll();
  else if (a === 'debug') document.getElementById('debug-toggle').click();
}));

function onResize() {
  isMobile = matchMedia('(max-width: 820px)').matches;
  camera.aspect = innerWidth / innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight, false);
  measure();
}
addEventListener('resize', onResize);
new ResizeObserver(() => measure()).observe(document.body);

/* ---------- HUD ---------- */
const hud = {};
document.querySelectorAll('[data-hud]').forEach((el) => { hud[el.dataset.hud] = el; });
let hudT = 0, frames = 0, stepMs = 0, fpsNow = 0;
function updateHud(dt) {
  frames++;
  hudT += dt;
  if (hudT < 0.25) return;
  fpsNow = Math.round(frames / hudT);
  if (debug.on) {
    let awake = 0, sleeping = 0;
    for (const b of world.bodies) {
      if (b.type !== CANNON.Body.DYNAMIC) continue;
      if (b.sleepState === CANNON.Body.SLEEPING) sleeping++; else awake++;
    }
    hud.fps.textContent = fpsNow;
    hud.bodies.textContent = world.bodies.length;
    hud.awake.textContent = awake;
    hud.sleeping.textContent = sleeping;
    hud.contacts.textContent = world.contacts.length;
    hud.step.textContent = stepMs.toFixed(2) + ' ms';
  }
  hudT = 0; frames = 0;
}

/* ==========================================================================
   Loop
   ========================================================================== */
const clock = new THREE.Clock();
measure();
updateCamTarget();
applyCamera(0, true);
try { renderer.compile(scene, camera); } catch { /* compile lazily instead */ }

let started = false;
function tick() {
  const raw = Math.min(clock.getDelta(), 0.25);
  const dt = Math.min(raw, 1 / 20);
  DT = dt;
  T += dt;
  updateCamTarget();
  applyCamera(raw);

  let physicsNear = false;
  for (const s of stationList) {
    const d = s.P.distanceTo(_target);
    s.near = d < 55;
    const vis = d < 38; // neighbours never bleed into the current shot
    for (const g of s.groups) g.visible = vis;
    if (s.near && s.physics) physicsNear = true;
  }
  if (physicsNear || balls.length) {
    const t0 = performance.now();
    world.step(1 / 120, dt, 8);
    while (breakQueue.length) { const b = breakQueue.shift(); b.set.breakGroup(b.group, b.point, b.vel); }
    stepMs = performance.now() - t0;
  }
  updateBalls();
  for (const s of stationList) if (s.near) s.update(dt * tScale, T * tScale, s.name === activeName);
  if (debug.on) updateContactDebug();
  renderer.render(scene, camera);
  updateHud(dt);

  if (!started) {
    started = true;
    dispatchEvent(new Event('kd:ready'));
    if (!reduced && !root.classList.contains('theme-swap')) {
      heroSet.intro(0.6);
      if (scrollY < 50) { camC.dist *= 2.3; camC.yaw += 1.0; camC.pitch = 0.95; introUntil = T + 2.8; }
    }
  }
}
renderer.setAnimationLoop(tick);
