import * as THREE from 'three';

// Characters are modelled from primitives, then baked into a few merged meshes
// per body part (vertex colors, toon shading, an inked back-face outline). That
// keeps each dokkaebi at a handful of draw calls while giving it a face, limbs
// and a silhouette that still reads from the high camera. Colors are chosen to
// read as ink by value and to bloom by hue once the night is painted back.

// ---------- shared materials ----------
const GRAD = (() => {
  const t = new THREE.DataTexture(new Uint8Array([70, 150, 210, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
const MAT = {
  toon: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  ghost: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD, transparent: true, opacity: 0.5, depthWrite: false }),
  smoke: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD, transparent: true, opacity: 0.86 }),
};
const INK = 0x14110e;
const outlineMats = new Map();
function outlineMat(w) {
  const key = Math.round(w * 1000);
  if (!outlineMats.has(key)) {
    outlineMats.set(key, new THREE.ShaderMaterial({
      uniforms: { uW: { value: w }, uC: { value: new THREE.Color(INK) } },
      vertexShader: 'uniform float uW; void main(){ vec3 p = position + normal * uW; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: 'uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 1.0); }',
      side: THREE.BackSide,
    }));
  }
  return outlineMats.get(key);
}

// ---------- geometry kit ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const G = {
  sphere: (r, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h),
  cyl: (rt, rb, h, n = 12) => new THREE.CylinderGeometry(rt, rb, h, n),
  cone: (r, h, n = 9) => new THREE.ConeGeometry(r, h, n),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  torus: (r, t, rs = 6, ts = 16, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc),
  capsule: (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10),
};

// merged geometry is cached by kit key, so every dokkaebi of a kind shares one
// set of GPU buffers (nothing to dispose when it is banished)
const geoCache = new Map();
class Kit {
  constructor(key) { this.key = key; this.layers = { toon: [], glow: [], ghost: [], smoke: [] }; }
  // o: { p:[x,y,z], r:[x,y,z], s:[x,y,z] | number, m:'toon'|'glow'|'ghost'|'smoke' }
  add(geo, color, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (geo.index) geo.dispose();
    g.deleteAttribute('uv');
    const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0];
    const s = typeof o.s === 'number' ? [o.s, o.s, o.s] : (o.s || [1, 1, 1]);
    _m.compose(_v.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.set(s[0], s[1], s[2]));
    g.applyMatrix4(_m);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    _c.set(color);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.layers[o.m || 'toon'].push(g);
    return this;
  }
  // a tapered limb segment from point a to point b
  seg(a, b, ra, rb, color, o = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    const geo = G.cyl(rb, ra, len, o.n || 8);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    return this.add(geo, color, { ...o, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [e.x, e.y, e.z] });
  }
  // mirrored pair across x
  pair(make, color, o = {}) {
    for (const sx of [-1, 1]) {
      const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0];
      this.add(make(), color, { ...o, p: [p[0] * sx, p[1], p[2]], r: [r[0], r[1] * sx, r[2] * sx] });
    }
    return this;
  }
  build(ink = 0.035) {
    const group = new THREE.Group();
    for (const [name, list] of Object.entries(this.layers)) {
      if (!list.length) continue;
      const ck = this.key && `${this.key}:${name}`;
      let geo = ck && geoCache.get(ck);
      if (geo) list.forEach((g) => g.dispose());
      else { geo = merge(list); if (ck) geoCache.set(ck, geo); }
      const mesh = new THREE.Mesh(geo, MAT[name]);
      if (name === 'ghost') mesh.renderOrder = 2;
      group.add(mesh);
      if (ink > 0 && (name === 'toon' || name === 'smoke')) group.add(new THREE.Mesh(geo, outlineMat(ink)));
    }
    return group;
  }
}

function merge(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

// a limb: built from its own kit, hung on a pivot group
function limb(kit, pivot, ink) {
  const g = new THREE.Group();
  g.position.set(pivot[0], pivot[1], pivot[2]);
  g.add(kit.build(ink));
  return g;
}

// ---------- paper talismans (부적) ----------
const paperTex = new Map();
export function talismanTexture(glyph) {
  if (paperTex.has(glyph)) return paperTex.get(glyph);
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#f2d35b'; x.fillRect(0, 0, 64, 128);
  x.fillStyle = 'rgba(160,110,20,.25)'; for (let i = 0; i < 40; i++) x.fillRect(Math.random() * 64, Math.random() * 128, 2, 1);
  x.strokeStyle = '#b8322a'; x.lineWidth = 3; x.strokeRect(5, 5, 54, 118);
  x.fillStyle = '#b8322a';
  x.font = 'bold 40px "Noto Serif CJK KR","Noto Serif KR","Songti SC","SimSun",serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(glyph, 32, 46);
  x.lineWidth = 2.5; x.beginPath();
  x.moveTo(32, 74); x.bezierCurveTo(14, 84, 50, 94, 32, 104); x.lineTo(32, 118);
  x.moveTo(20, 112); x.lineTo(44, 112); x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  paperTex.set(glyph, t);
  return t;
}
const paperGeo = new THREE.PlaneGeometry(0.2, 0.4);
export function makePaper(glyph, scale = 1) {
  const m = new THREE.Mesh(paperGeo, new THREE.MeshBasicMaterial({ map: talismanTexture(glyph), side: THREE.DoubleSide }));
  m.scale.setScalar(scale);
  return m;
}

// ---------- the lantern keeper ----------
const C = {
  robe: 0xf1ead8, robeIn: 0xd8ceb6, trim: 0x23202a, sash: 0x2f5fb3, skin: 0xf0cfa8, hair: 0x17130f,
  cheek: 0xe7928a, pants: 0xcfc4ab, sock: 0xfbf8f0, shoe: 0x1a1714, red: 0xc23a2a, gold: 0xf2c14e,
  wood: 0x5a3d28, jade: 0x6fae95,
};

export function makePlayer() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  const k = new Kit();
  // dopo robe: torso, flared skirt, black hem, crossed collar
  k.add(G.cyl(0.25, 0.33, 0.6), C.robe, { p: [0, 1.06, 0] });
  k.add(G.cyl(0.33, 0.56, 0.78, 14), C.robe, { p: [0, 0.56, 0] });
  k.add(G.cyl(0.565, 0.57, 0.08, 14), C.trim, { p: [0, 0.2, 0] });
  k.add(G.box(0.07, 0.42, 0.05), C.trim, { p: [-0.07, 1.12, 0.26], r: [0.1, 0, 0.55] });
  k.add(G.box(0.07, 0.42, 0.05), C.trim, { p: [0.07, 1.12, 0.26], r: [0.1, 0, -0.55] });
  k.add(G.box(0.1, 0.1, 0.05), C.robeIn, { p: [0, 1.3, 0.24] });
  // sash with hanging ties
  k.add(G.cyl(0.31, 0.32, 0.11), C.sash, { p: [0, 0.9, 0] });
  k.add(G.box(0.05, 0.46, 0.03), C.sash, { p: [0.12, 0.66, 0.31], r: [0.12, 0, 0.08] });
  k.add(G.box(0.05, 0.4, 0.03), C.sash, { p: [0.2, 0.68, 0.28], r: [0.12, 0, -0.12] });
  k.add(G.sphere(0.05, 8, 6), C.sash, { p: [0.16, 0.9, 0.31] });
  // head: chibi, so the face survives the high camera
  k.add(G.sphere(0.31, 16, 12), C.skin, { p: [0, 1.63, 0] });
  k.add(G.sphere(0.322, 16, 10), C.hair, { p: [0, 1.66, -0.03], s: [1, 0.92, 1], r: [-0.25, 0, 0] });
  k.add(G.box(0.5, 0.08, 0.2), C.hair, { p: [0, 1.82, 0.16], r: [0.5, 0, 0] });
  k.pair(() => G.sphere(0.045, 8, 6), C.hair, { p: [0.11, 1.62, 0.28], s: [1, 1.5, 0.6] });
  k.pair(() => G.box(0.1, 0.025, 0.03), C.hair, { p: [0.11, 1.72, 0.28], r: [0, 0, -0.15] });
  k.pair(() => G.sphere(0.05, 8, 6), C.cheek, { p: [0.18, 1.55, 0.24], s: [1, 0.6, 0.4] });
  k.add(G.box(0.07, 0.02, 0.02), 0x8a3a2a, { p: [0, 1.5, 0.3] });
  k.pair(() => G.sphere(0.06, 8, 6), C.skin, { p: [0.3, 1.62, 0] });
  // gat crown and band (the brim is translucent horsehair, below)
  k.add(G.cyl(0.19, 0.22, 0.4, 14), C.hair, { p: [0, 2.06, 0] });
  k.add(G.cyl(0.226, 0.226, 0.07, 14), 0x3b2f28, { p: [0, 1.9, 0] });
  // chin strap of red beads
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      k.add(G.sphere(0.034, 6, 5), i % 2 ? C.gold : C.red, { p: [sx * (0.3 - t * 0.27), 1.86 - t * 0.48, 0.06 + t * 0.2] });
    }
  }
  k.add(G.cyl(0.7, 0.7, 0.03, 24), C.hair, { p: [0, 1.86, 0], m: 'ghost' });
  body.add(k.build(0.03));

  // arms: wide sleeves, black cuffs
  const arm = (side) => {
    const a = new Kit();
    a.add(G.cyl(0.1, 0.2, 0.5, 10), C.robe, { p: [0, -0.24, 0] });
    a.add(G.torus(0.19, 0.035, 5, 14), C.trim, { p: [0, -0.49, 0], r: [Math.PI / 2, 0, 0] });
    a.add(G.sphere(0.09, 8, 6), C.skin, { p: [0, -0.56, 0.02] });
    return limb(a, [side * 0.33, 1.28, 0], 0.025);
  };
  const armL = arm(-1), armR = arm(1);
  armR.rotation.set(-1.05, 0, -0.25);
  body.add(armL, armR);
  g.add(body);

  // legs: baji trousers, white socks, pointed beoseon shoes
  const leg = (side) => {
    const l = new Kit();
    l.add(G.cyl(0.1, 0.09, 0.26, 8), C.pants, { p: [0, -0.12, 0] });
    l.add(G.cyl(0.085, 0.08, 0.1, 8), C.sock, { p: [0, -0.28, 0] });
    l.add(G.sphere(0.1, 8, 6), C.shoe, { p: [0, -0.34, 0.05], s: [0.85, 0.55, 1.5] });
    l.add(G.cone(0.04, 0.12, 6), C.shoe, { p: [0, -0.32, 0.22], r: [1.3, 0, 0] });
    return limb(l, [side * 0.14, 0.38, 0], 0.025);
  };
  const legL = leg(-1), legR = leg(1);
  g.add(legL, legR);

  // pole and cheongsachorong lantern (blue silk over red)
  const pk = new Kit();
  pk.add(G.cyl(0.028, 0.028, 1.22, 6), C.wood, { p: [0.62, 1.42, 0.36], r: [0, 0, -0.42] });
  pk.add(G.sphere(0.045, 6, 5), C.gold, { p: [0.87, 1.98, 0.36] });
  pk.add(G.cyl(0.008, 0.008, 0.22, 4), C.hair, { p: [0.86, 1.86, 0.36] });
  g.add(pk.build(0.02));
  const lant = new THREE.Group();
  const lk = new Kit();
  lk.add(G.cyl(0.12, 0.22, 0.1, 10), C.red, { p: [0, 0.2, 0] });
  lk.add(G.cyl(0.215, 0.215, 0.12, 10), C.sash, { p: [0, 0.11, 0] });
  lk.add(G.cyl(0.215, 0.215, 0.1, 10), C.red, { p: [0, -0.12, 0] });
  lk.add(G.cyl(0.22, 0.12, 0.08, 10), C.red, { p: [0, -0.21, 0] });
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; lk.add(G.box(0.025, 0.44, 0.025), C.trim, { p: [Math.cos(a) * 0.218, 0, Math.sin(a) * 0.218] }); }
  lk.add(G.cone(0.05, 0.26, 6), C.red, { p: [0, -0.38, 0], r: [Math.PI, 0, 0] });
  lk.add(G.sphere(0.04, 6, 5), C.gold, { p: [0, -0.26, 0] });
  lant.add(lk.build(0.02));
  const core = new THREE.Mesh(G.cyl(0.2, 0.2, 0.12, 10), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
  lant.add(core);
  lant.position.set(0.86, 1.55, 0.36);
  g.add(lant);

  // talismans tied to the sash, one strip per charm taken
  const charms = new THREE.Group();
  charms.position.y = 0.96;
  g.add(charms);

  // phoenix wings: shown while dashing with Phoenix Step
  const wings = new THREE.Group();
  for (const sx of [-1, 1]) {
    const w = new Kit();
    for (let f = 0; f < 5; f++) {
      const a = 0.25 + f * 0.28;
      w.add(G.cone(0.09, 0.9 - f * 0.08, 5), f % 2 ? 0xff7a2f : 0xffc04a, { p: [sx * Math.sin(a) * 0.42, 1.25 + Math.cos(a) * 0.42, -0.25], r: [0, 0, -sx * a], s: [1, 1, 0.35], m: 'glow' });
    }
    wings.add(w.build(0));
  }
  wings.visible = false;
  g.add(wings);

  let throwT = 0;
  g.userData = {
    body, lant, core, charms, wings, armL, armR, legL, legR,
    throw() { throwT = 0.22; },
    animate(t, moving, dt) {
      const sw = moving ? Math.sin(t * 13) : 0;
      legL.rotation.x = sw * 0.6; legR.rotation.x = -sw * 0.6;
      throwT = Math.max(0, throwT - dt);
      armL.rotation.x = throwT > 0 ? -2.4 * (throwT / 0.22) : -sw * 0.5;
      armL.rotation.z = throwT > 0 ? 0.3 : 0.12;
      armR.rotation.x = -1.05 + sw * 0.08;
      charms.rotation.y = sw * 0.15;
      charms.children.forEach((c, i) => { c.rotation.x = -0.62 - Math.sin(t * 6 + i) * 0.1 - (moving ? 0.25 : 0); });
    },
  };
  return g;
}

// rebuild the strips on the keeper's sash: one per talisman level
export function setPlayerCharms(player, glyphs) {
  const g = player.userData.charms;
  while (g.children.length) g.remove(g.children[0]);
  const n = glyphs.length;
  glyphs.forEach((glyph, i) => {
    const a = Math.PI + (i - (n - 1) / 2) * Math.min(0.42, 4.2 / Math.max(1, n));
    const p = new THREE.Group();
    const m = makePaper(glyph, 0.85);
    m.position.y = -0.17;
    p.add(m);
    p.position.set(Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4);
    p.rotation.y = a;
    g.add(p);
  });
}

function glowEyes(k, y, z, spread, size, color = 0xff2a1a) {
  k.pair(() => G.sphere(size, 8, 6), color, { p: [spread, y, z], s: [1, 1.25, 0.6], m: 'glow' });
}

// ---------- dokkaebi-bul: the wandering flame ----------
export function makeWisp() {
  const g = new THREE.Group();
  const bob = new THREE.Group();
  const k = new Kit('wisp');
  k.add(G.sphere(0.42, 14, 10), 0x2b3b8f, { p: [0, 0.9, 0], s: [1, 1.12, 1] });
  k.add(G.sphere(0.3, 12, 8), 0x4a63c9, { p: [0, 0.86, 0.16], s: [1, 1.1, 0.8] });
  k.add(G.cone(0.34, 0.75, 10), 0x2b3b8f, { p: [0.05, 0.36, -0.08], r: [Math.PI - 0.35, 0, 0.15] });
  k.add(G.cone(0.14, 0.3, 7), 0x2b3b8f, { p: [0.12, 0.05, -0.28], r: [Math.PI - 1.1, 0, 0.4] });
  // tiny stub arms and a stubby horn
  k.pair(() => G.sphere(0.1, 8, 6), 0x3a4fb0, { p: [0.4, 0.78, 0.12] });
  k.add(G.cone(0.07, 0.2, 6), 0xf2d27a, { p: [0, 1.34, 0.22], r: [0.5, 0, 0] });
  // face: big glowing eyes, open mouth with a fang
  k.pair(() => G.sphere(0.11, 10, 8), 0xf5f1e6, { p: [0.15, 0.98, 0.33], s: [1, 1.2, 0.5] });
  glowEyes(k, 0.97, 0.39, 0.15, 0.055);
  k.add(G.sphere(0.08, 8, 6), INK, { p: [0, 0.74, 0.38], s: [1.3, 0.8, 0.5] });
  k.add(G.cone(0.025, 0.07, 4), 0xf5f1e6, { p: [0.04, 0.76, 0.41], r: [Math.PI, 0, 0] });
  bob.add(k.build(0.035));
  const fk = new Kit('wisp-flame');
  fk.add(G.cone(0.34, 0.95, 9), 0x3fa6ff, { p: [0, 1.62, -0.1], r: [-0.25, 0, 0], m: 'glow' });
  fk.add(G.cone(0.2, 0.62, 8), 0xbdf0ff, { p: [0, 1.52, -0.02], r: [-0.25, 0, 0], m: 'glow' });
  fk.add(G.cone(0.16, 0.5, 7), 0x6fd0ff, { p: [0.28, 1.4, -0.1], r: [-0.2, 0, -0.6], m: 'glow' });
  fk.add(G.cone(0.16, 0.46, 7), 0x6fd0ff, { p: [-0.28, 1.38, -0.1], r: [-0.2, 0, 0.6], m: 'glow' });
  const flame = fk.build(0);
  bob.add(flame);
  g.add(bob);
  g.userData = {
    bob,
    animate(t) {
      flame.scale.set(1 + Math.sin(t * 17) * 0.08, 1 + Math.sin(t * 13) * 0.18, 1);
      bob.rotation.z = Math.sin(t * 3) * 0.12;
    },
  };
  return g;
}

// ---------- dokkaebi: horned brute with a studded club ----------
export function makeBrute(skin = 0xb8322a, scale = 1, opts = {}) {
  const g = new THREE.Group();
  const elite = skin !== 0xb8322a && !opts.boss;
  const boss = !!opts.boss;
  const sk = new THREE.Color(skin), light = sk.clone().lerp(new THREE.Color(0xffe0c0), 0.28).getHex(), dark = sk.clone().multiplyScalar(0.6).getHex();
  const key = `brute-${skin}-${boss}`;
  const k = new Kit(key);
  // tiger-skin loincloth with stripes
  k.add(G.cyl(0.6, 0.66, 0.5, 12), 0xe0a83a, { p: [0, 0.62, 0] });
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; k.add(G.box(0.07, 0.42, 0.05), INK, { p: [Math.sin(a) * 0.64, 0.62, Math.cos(a) * 0.64], r: [0, a, (i % 2 ? 0.35 : -0.25)] }); }
  k.add(G.cone(0.2, 0.3, 4), 0xe0a83a, { p: [0, 0.32, 0.5], r: [Math.PI, 0, 0] });
  // belly, chest, shoulders
  k.add(G.sphere(0.64, 14, 10), skin, { p: [0, 1.12, 0.04], s: [1, 0.92, 0.95] });
  k.add(G.sphere(0.42, 12, 8), light, { p: [0, 1.06, 0.3], s: [1, 1, 0.6] });
  k.add(G.sphere(0.05, 6, 5), dark, { p: [0, 1.0, 0.56] });
  k.add(G.cyl(0.62, 0.56, 0.5, 12), skin, { p: [0, 1.55, 0] });
  // head
  const hy = 2.18;
  k.add(G.sphere(0.54, 16, 12), skin, { p: [0, hy, 0.04], s: [1.08, 0.96, 1] });
  // wild hair
  for (let i = 0; i < 11; i++) {
    const a = -1.9 + i * 0.38;
    k.add(G.cone(0.15, 0.55, 5), INK, { p: [Math.sin(a) * 0.42, hy + 0.32, Math.cos(a) * 0.36 - 0.12], r: [-0.6 * Math.cos(a) - 0.3, 0, -Math.sin(a) * 0.9] });
  }
  k.add(G.sphere(0.5, 12, 8), INK, { p: [0, hy + 0.12, -0.1], s: [1.05, 0.8, 1] });
  // horns
  const horn = (x, tilt) => {
    k.add(G.cone(0.14, 0.42, 8), 0xf2d27a, { p: [x, hy + 0.58, 0.1], r: [0.15, 0, tilt] });
    k.add(G.cone(0.07, 0.26, 7), 0xfff1c2, { p: [x - tilt * 0.32, hy + 0.86, 0.12], r: [0.3, 0, tilt * 1.6] });
  };
  if (elite || boss) { horn(-0.22, 0.35); horn(0.22, -0.35); } else horn(0, 0);
  // ears
  k.pair(() => G.cone(0.1, 0.32, 6), skin, { p: [0.56, hy + 0.04, 0], r: [0, 0, -1.25] });
  // face: brows, big eyes, nose, mouth with fangs
  k.pair(() => G.sphere(0.14, 10, 8), 0xf5f1e6, { p: [0.19, hy + 0.06, 0.44], s: [1, 1.1, 0.55] });
  glowEyes(k, hy + 0.06, 0.52, 0.19, 0.065, elite ? 0xffd24a : 0xff2a1a);
  k.pair(() => G.box(0.24, 0.08, 0.08), INK, { p: [0.19, hy + 0.24, 0.47], r: [0, 0, -0.35] });
  k.add(G.sphere(0.12, 10, 8), dark, { p: [0, hy - 0.08, 0.54], s: [1.2, 0.85, 0.9] });
  k.add(G.box(0.4, 0.1, 0.1), 0x3a0f0c, { p: [0, hy - 0.27, 0.47], r: [0.2, 0, 0] });
  k.pair(() => G.cone(0.045, 0.16, 5), 0xfff7e6, { p: [0.14, hy - 0.2, 0.52] });
  // jewellery
  k.pair(() => G.torus(0.14, 0.04, 5, 10), C.gold, { p: [0.62, hy - 0.16, 0.02], r: [0, Math.PI / 2, 0] });
  if (elite) k.add(G.torus(0.56, 0.07, 6, 18), C.gold, { p: [0, 1.7, 0.04], r: [Math.PI / 2 - 0.15, 0, 0] });
  if (boss) {
    for (let i = 0; i < 12; i++) { const a = -1.3 + i * (2.6 / 11); k.add(G.sphere(0.1, 8, 6), i % 3 ? 0x6b4a32 : 0xf5f1e6, { p: [Math.sin(a) * 0.5, 1.72 - Math.cos(a) * 0.16, Math.cos(a) * 0.48] }); }
    k.add(G.cyl(0.36, 0.44, 0.1, 10), C.gold, { p: [0, hy + 0.36, 0.02], r: [-0.2, 0, 0] });
    k.add(G.sphere(0.14, 8, 6), 0xc23a2a, { p: [0, hy + 0.4, 0.42], m: 'glow' });
    // gourd on the belt
    k.add(G.sphere(0.16, 8, 6), 0xd8a04a, { p: [-0.6, 0.62, 0.2] });
    k.add(G.sphere(0.11, 8, 6), 0xd8a04a, { p: [-0.62, 0.84, 0.2] });
  }
  g.add(k.build(0.045));

  // legs: short and thick, bare feet
  const leg = (side) => {
    const l = new Kit(`${key}-leg`);
    l.add(G.cyl(0.2, 0.17, 0.4, 9), skin, { p: [0, -0.18, 0] });
    l.add(G.sphere(0.2, 9, 7), skin, { p: [0, -0.4, 0.08], s: [1, 0.55, 1.35] });
    for (let i = -1; i <= 1; i++) l.add(G.sphere(0.05, 6, 5), 0xf2d27a, { p: [i * 0.08, -0.4, 0.33] });
    return limb(l, [side * 0.3, 0.48, 0], 0.04);
  };
  const legL = leg(-1), legR = leg(1);
  g.add(legL, legR);
  // arms
  const arm = (side) => {
    const a = new Kit(`${key}-arm`);
    a.add(G.sphere(0.24, 10, 8), skin, { p: [0, 0, 0] });
    a.add(G.cyl(0.19, 0.15, 0.62, 9), skin, { p: [0, -0.36, 0] });
    a.add(G.torus(0.16, 0.045, 5, 10), C.gold, { p: [0, -0.56, 0], r: [Math.PI / 2, 0, 0] });
    a.add(G.sphere(0.19, 9, 7), skin, { p: [0, -0.74, 0.02] });
    return limb(a, [side * 0.72, 1.62, 0], 0.04);
  };
  const armL = arm(-1), armR = arm(1);
  armL.rotation.z = 0.25; armR.rotation.z = -0.5; armR.rotation.x = -0.4;
  g.add(armL, armR);
  // the club (방망이): tapered, studded
  const club = new THREE.Group();
  const ck = new Kit(`club-${boss}`);
  ck.add(G.cyl(0.1, 0.07, 0.6, 8), 0x4a3426, { p: [0, 0.2, 0] });
  ck.add(G.cyl(0.24, 0.12, 0.9, 10), boss ? 0x8a5a2a : 0x6b4a32, { p: [0, 0.9, 0] });
  ck.add(G.sphere(0.24, 10, 8), boss ? 0x8a5a2a : 0x6b4a32, { p: [0, 1.36, 0] });
  for (let i = 0; i < 14; i++) {
    const y = 0.75 + (i % 7) * 0.11, a = i * 2.39;
    ck.add(G.cone(0.05, 0.14, 5), boss ? C.gold : 0xd8d0c0, { p: [Math.cos(a) * 0.2, y, Math.sin(a) * 0.2], r: [Math.sin(a) * 1.57, 0, -Math.cos(a) * 1.57] });
  }
  ck.add(G.torus(0.1, 0.03, 5, 10), C.gold, { p: [0, 0.5, 0], r: [Math.PI / 2, 0, 0] });
  club.add(ck.build(0.035));
  // gripped in the right fist; main.js swings club.rotation.x for windup and charge
  const grip = new THREE.Group();
  grip.position.set(0, -0.74, 0.04);
  grip.rotation.set(0.7, 0, -0.5);
  club.position.y = -0.2;
  grip.add(club);
  armR.add(grip);
  g.scale.setScalar(scale);
  g.userData = {
    club,
    animate(t, moving) {
      const sw = moving ? Math.sin(t * 8) : 0;
      legL.rotation.x = sw * 0.5; legR.rotation.x = -sw * 0.5;
      armL.rotation.x = -sw * 0.4;
      armR.rotation.x = -0.4 + club.rotation.x * 0.5;
      g.children[0].rotation.z = sw * 0.04;
    },
  };
  return g;
}

// ---------- shade: a tattered robe with a white mask ----------
export function makeShade() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  const k = new Kit('shade');
  k.add(G.cone(0.55, 1.6, 12), 0x16131a, { p: [0, 1.0, 0], m: 'smoke' });
  // ragged hem
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; k.add(G.cone(0.14, 0.5 + (i % 3) * 0.12, 5), 0x16131a, { p: [Math.sin(a) * 0.48, 0.18, Math.cos(a) * 0.48], r: [Math.PI + Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25], m: 'smoke' }); }
  k.add(G.sphere(0.36, 12, 9), 0x16131a, { p: [0, 1.78, -0.02], m: 'smoke' });
  k.add(G.cone(0.3, 0.45, 9), 0x16131a, { p: [0, 2.06, -0.12], r: [-0.5, 0, 0], m: 'smoke' });
  // tal mask: pale, long, with slit eyes and a red mouth
  k.add(G.sphere(0.27, 12, 10), 0xefe6d2, { p: [0, 1.74, 0.2], s: [0.9, 1.2, 0.55] });
  k.pair(() => G.box(0.11, 0.035, 0.04), INK, { p: [0.1, 1.8, 0.35], r: [0, 0, 0.25] });
  glowEyes(k, 1.79, 0.36, 0.1, 0.03);
  k.add(G.box(0.12, 0.03, 0.04), 0xb8322a, { p: [0, 1.6, 0.34] });
  k.pair(() => G.sphere(0.045, 6, 5), 0xd9776a, { p: [0.15, 1.66, 0.3], s: [1, 0.7, 0.4] });
  // long reaching arms: sleeves flare at the wrist, bony claws hang below
  for (const sx of [-1, 1]) {
    k.seg([sx * 0.3, 1.45, 0.05], [sx * 0.55, 1.05, 0.72], 0.07, 0.17, 0x16131a, { m: 'smoke', n: 7 });
    for (let f = -1; f <= 1; f++) k.seg([sx * 0.55 + f * 0.07, 1.02, 0.74], [sx * 0.6 + f * 0.12, 0.72, 0.92], 0.03, 0.008, 0xd8d0c0, { n: 4 });
  }
  body.add(k.build(0.03));
  body.position.y = 0.15;
  g.add(body);
  g.userData = {
    body,
    animate(t) { body.position.y = 0.15 + Math.sin(t * 3) * 0.08; body.rotation.z = Math.sin(t * 2.3) * 0.06; },
  };
  return g;
}

// ---------- fox spirit (구미호 kin) ----------
export function makeFox(scale = 1, tails = 3) {
  const g = new THREE.Group();
  const fur = 0xf4f0e6, shade = 0xd9d2c2, red = 0xd8322a;
  const k = new Kit('fox');
  k.add(G.capsule(0.3, 0.7), fur, { p: [0, 0.72, 0], r: [Math.PI / 2, 0, 0] });
  k.add(G.sphere(0.32, 12, 9), fur, { p: [0, 0.82, 0.42], s: [1, 1.1, 0.9] });
  k.add(G.sphere(0.22, 10, 8), 0xffffff, { p: [0, 0.7, 0.58], s: [1, 1.2, 0.7] });
  // collar with a bell
  k.add(G.torus(0.25, 0.045, 5, 14), red, { p: [0, 0.98, 0.56], r: [1.2, 0, 0] });
  k.add(G.sphere(0.07, 8, 6), C.gold, { p: [0, 0.82, 0.78] });
  // head
  const hy = 1.18, hz = 0.72;
  k.add(G.sphere(0.27, 12, 10), fur, { p: [0, hy, hz] });
  k.add(G.cone(0.15, 0.36, 8), fur, { p: [0, hy - 0.06, hz + 0.33], r: [Math.PI / 2, 0, 0] });
  k.add(G.sphere(0.045, 6, 5), INK, { p: [0, hy - 0.06, hz + 0.51] });
  k.pair(() => G.sphere(0.12, 8, 6), fur, { p: [0.17, hy - 0.08, hz + 0.08], s: [1, 0.8, 1] });
  // tall ears with dark inner
  k.pair(() => G.cone(0.11, 0.36, 6), fur, { p: [0.15, hy + 0.3, hz - 0.04], r: [-0.15, 0, -0.25] });
  k.pair(() => G.cone(0.06, 0.24, 5), red, { p: [0.15, hy + 0.27, hz + 0.02], r: [-0.15, 0, -0.25] });
  // red markings and narrow eyes
  k.pair(() => G.box(0.14, 0.035, 0.03), red, { p: [0.12, hy + 0.06, hz + 0.24], r: [0, -0.4, -0.35] });
  k.add(G.cone(0.05, 0.16, 4), red, { p: [0, hy + 0.16, hz + 0.22], r: [-0.3, 0, Math.PI] });
  k.pair(() => G.sphere(0.04, 6, 5), 0xffd24a, { p: [0.11, hy + 0.02, hz + 0.25], s: [1.6, 0.6, 0.5], m: 'glow' });
  g.add(k.build(0.03));
  // legs (trot)
  const legs = [];
  for (const [x, z] of [[-0.18, 0.42], [0.18, 0.42], [-0.18, -0.38], [0.18, -0.38]]) {
    const l = new Kit('fox-leg');
    l.add(G.cyl(0.08, 0.06, 0.5, 6), shade, { p: [0, -0.25, 0] });
    l.add(G.sphere(0.075, 6, 5), INK, { p: [0, -0.5, 0.03], s: [1, 0.6, 1.3] });
    const lg = limb(l, [x, 0.62, z], 0.025);
    g.add(lg); legs.push(lg);
  }
  // fluffy tails with fire tips
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.85, -0.6);
  for (let t = 0; t < tails; t++) {
    const tk = new Kit('fox-tail');
    tk.seg([0, 0, 0], [0, 0.42, -0.42], 0.1, 0.24, fur, { n: 10 });
    tk.add(G.sphere(0.24, 10, 8), fur, { p: [0, 0.42, -0.42] });
    tk.seg([0, 0.42, -0.42], [0, 0.92, -0.58], 0.24, 0.12, fur, { n: 10 });
    tk.add(G.sphere(0.13, 8, 6), 0xffffff, { p: [0, 0.94, -0.58] });
    tk.add(G.cone(0.13, 0.4, 7), 0xff6a1f, { p: [0, 1.14, -0.64], r: [-0.3, 0, 0], m: 'glow' });
    tk.add(G.cone(0.07, 0.24, 6), 0xffd24a, { p: [0, 1.08, -0.6], r: [-0.3, 0, 0], m: 'glow' });
    const tail = new THREE.Group();
    tail.add(tk.build(0.03));
    const a = (t - (tails - 1) / 2) * (tails > 5 ? 0.26 : 0.4);
    tail.rotation.set(-0.55, 0, -a * 1.3);
    tailGroup.add(tail);
  }
  g.add(tailGroup);
  // foxfire orbs for the nine-tailed boss
  const fire = new THREE.Group();
  if (tails >= 9) {
    const fk = new Kit('fox-fire');
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; fk.add(G.sphere(0.13, 8, 6), 0xbdf0ff, { p: [Math.cos(a) * 1.1, 1.6, Math.sin(a) * 1.1], m: 'glow' }); fk.add(G.cone(0.1, 0.3, 6), 0x6fd0ff, { p: [Math.cos(a) * 1.1, 1.8, Math.sin(a) * 1.1], m: 'glow' }); }
    fire.add(fk.build(0));
    g.add(fire);
  }
  g.scale.setScalar(scale);
  g.userData = {
    tails: tailGroup,
    fire, // foxfire ring of the nine-tailed boss (stays drawn under the ink look)
    animate(t, moving) {
      const sw = moving ? Math.sin(t * 12) : 0;
      legs[0].rotation.x = sw * 0.6; legs[3].rotation.x = sw * 0.6;
      legs[1].rotation.x = -sw * 0.6; legs[2].rotation.x = -sw * 0.6;
      tailGroup.children.forEach((c, i) => { c.rotation.x = -0.55 + Math.sin(t * 4 + i * 0.7) * 0.12; });
      fire.rotation.y = t * 1.4;
    },
  };
  return g;
}

// ---------- the King of the Long Night ----------
export function makeNightKing() {
  const g = new THREE.Group();
  const robe = 0x1a1626, robeHi = 0x2b2440, gold = 0xe0b84a;
  const k = new Kit('king');
  k.add(G.cone(1.7, 3.6, 16), robe, { p: [0, 1.8, 0] });
  k.add(G.cyl(1.72, 1.74, 0.18, 16), gold, { p: [0, 0.1, 0] });
  k.add(G.cyl(0.7, 1.0, 1.1, 14), robeHi, { p: [0, 3.0, 0] });
  // dragon roundel on the chest and the jade belt held away from the body
  k.add(G.cyl(0.42, 0.42, 0.06, 16), gold, { p: [0, 3.05, 0.78], r: [Math.PI / 2 - 0.25, 0, 0] });
  k.add(G.torus(0.24, 0.05, 5, 12), 0xb8322a, { p: [0, 3.05, 0.82], r: [-0.25, 0, 0] });
  k.add(G.torus(1.05, 0.08, 6, 20), 0x7fb8a0, { p: [0, 2.4, 0.05], r: [Math.PI / 2 - 0.12, 0, 0] });
  for (let i = 0; i < 8; i++) { const a = -1.2 + i * 0.34; k.add(G.box(0.16, 0.12, 0.06), 0xcfe8dd, { p: [Math.sin(a) * 1.06, 2.44, Math.cos(a) * 1.06], r: [0, a, 0] }); }
  // wide sleeves reaching forward
  for (const sx of [-1, 1]) {
    k.add(G.cyl(0.3, 0.62, 1.4, 10), robeHi, { p: [sx * 1.0, 3.0, 0.45], r: [1.0, 0, sx * 0.45] });
    k.add(G.cyl(0.63, 0.63, 0.12, 10), gold, { p: [sx * 1.28, 2.62, 0.98], r: [1.0, 0, sx * 0.45] });
    for (let f = -1; f <= 1; f++) k.add(G.cone(0.05, 0.4, 4), 0xd8d0c0, { p: [sx * 1.34 + f * 0.12, 2.42, 1.3], r: [1.9, 0, 0] });
  }
  // head: pale mask, royal hat with upright wings
  k.add(G.sphere(0.62, 14, 12), 0x0f0d14, { p: [0, 4.2, -0.05] });
  k.add(G.sphere(0.62, 14, 12), 0xefe6d2, { p: [0, 4.16, 0.32], s: [0.95, 1.18, 0.62] });
  k.pair(() => G.box(0.3, 0.06, 0.06), INK, { p: [0.22, 4.32, 0.64], r: [0, 0, 0.3] });
  glowEyes(k, 4.3, 0.66, 0.22, 0.07);
  k.add(G.box(0.3, 0.06, 0.06), 0xb8322a, { p: [0, 3.92, 0.63] });
  k.pair(() => G.sphere(0.1, 8, 6), 0xd9776a, { p: [0.32, 4.08, 0.56], s: [1, 0.7, 0.4] });
  k.add(G.cyl(0.56, 0.66, 0.62, 14), 0x0f0d14, { p: [0, 4.84, -0.1] });
  k.add(G.cyl(0.68, 0.68, 0.1, 14), gold, { p: [0, 4.56, -0.08] });
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.42; k.add(G.cone(0.11, 0.75 - Math.abs(i - 3) * 0.1, 6), gold, { p: [Math.sin(a) * 0.6, 5.36 - Math.abs(i - 3) * 0.06, Math.cos(a) * 0.6 - 0.1], r: [Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.35] }); }
  k.add(G.sphere(0.13, 8, 6), 0xb8322a, { p: [0, 4.84, 0.5], m: 'glow' });
  // sun and moon discs behind the shoulders (일월)
  k.add(G.cyl(0.55, 0.55, 0.08, 20), 0xd8322a, { p: [-1.35, 4.7, -0.7], r: [Math.PI / 2 - 0.4, 0, 0], m: 'glow' });
  k.add(G.cyl(0.45, 0.45, 0.08, 20), 0xf2efe6, { p: [1.35, 4.5, -0.7], r: [Math.PI / 2 - 0.4, 0, 0], m: 'glow' });
  // ink tendrils trailing from the hem
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.add(G.cone(0.22, 0.9, 5), 0x0b0a09, { p: [Math.sin(a) * 1.75, 0.2, Math.cos(a) * 1.75], r: [Math.PI / 2 - 0.2, a, 0], m: 'smoke' }); }
  g.add(k.build(0.06));
  const orbs = new THREE.Group();
  for (let i = 0; i < 6; i++) orbs.add(makeInkOrb());
  g.add(orbs);
  g.userData = { orbs, animate(t) { g.children[0].position.y = Math.sin(t * 1.5) * 0.08; } };
  return g;
}

// ---------- projectiles and pickups ----------
const SEED_HALO = G.sphere(0.34, 8, 6), SEED_HALO_MAT = new THREE.MeshBasicMaterial({ color: 0xff7a2f, transparent: true, opacity: 0.35, depthWrite: false });
// look: { power, pierce, rate } talisman levels shape the seed
export function makeSeed(look = {}) {
  const g = new THREE.Group();
  const p = look.power || 0, pierce = look.pierce || 0, rate = look.rate || 0;
  const hot = new THREE.Color(0xffa133).lerp(new THREE.Color(0xfff3c4), Math.min(1, p * 0.28)).getHex();
  const k = new Kit(`seed-${p}-${pierce}-${rate}`);
  k.add(G.sphere(0.2, 10, 8), hot, { m: 'glow' });
  k.add(G.cone(0.17, 0.62 + rate * 0.18, 8), 0xff7a2f, { p: [0, 0, -0.34 - rate * 0.09], r: [-Math.PI / 2, 0, 0], m: 'glow' });
  if (pierce) k.add(G.cone(0.1, 0.5 + pierce * 0.12, 6), 0xfff1c2, { p: [0, 0, 0.32], r: [Math.PI / 2, 0, 0], m: 'glow' });
  g.add(k.build(0));
  g.add(new THREE.Mesh(SEED_HALO, SEED_HALO_MAT));
  if (rate) {
    // Swift Brush: an ink brush stroke trails the seed
    const sk = new Kit(`brush-${rate}`);
    sk.add(G.cone(0.12, 0.9 + rate * 0.3, 6), INK, { p: [0, -0.15, -0.8 - rate * 0.15], r: [-Math.PI / 2, 0, 0], s: [1, 1, 0.4] });
    g.add(sk.build(0));
  }
  g.scale.setScalar(1 + p * 0.14);
  return g;
}

export function makeInkOrb() {
  const k = new Kit('inkorb');
  k.add(G.sphere(0.32, 10, 8), 0x0f0d0b);
  k.add(G.cone(0.14, 0.4, 6), 0x0f0d0b, { p: [0, 0.3, -0.12], r: [-0.5, 0, 0] });
  k.add(G.sphere(0.15, 8, 6), 0xf5f1e6, { p: [0, 0.03, 0.22], s: [1, 1, 0.5] });
  k.add(G.sphere(0.09, 8, 6), 0xff2a1a, { p: [0, 0.03, 0.27], s: [1, 1, 0.5], m: 'glow' });
  return k.build(0.025);
}

export function makeMote() {
  const k = new Kit('mote');
  k.add(new THREE.OctahedronGeometry(0.16, 0), 0xffc85a, { m: 'glow' });
  k.add(new THREE.OctahedronGeometry(0.08, 0), 0xfff3c4, { p: [0, 0.2, 0], m: 'glow' });
  return k.build(0);
}

export function makeFirefly() {
  const g = new THREE.Group();
  const k = new Kit('firefly');
  k.add(G.sphere(0.09, 8, 6), 0x2a2418, { p: [0, 0, 0.08] });
  k.add(G.sphere(0.15, 10, 8), 0xd6ff6a, { p: [0, -0.02, -0.12], s: [1, 0.9, 1.3], m: 'glow' });
  g.add(k.build(0.02));
  const halo = new THREE.Mesh(G.sphere(0.36, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd6ff6a, transparent: true, opacity: 0.22, depthWrite: false }));
  g.add(halo);
  const wings = [];
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.12), new THREE.MeshBasicMaterial({ color: 0xf5f1e6, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    w.position.set(sx * 0.15, 0.06, 0.04);
    w.rotation.x = -Math.PI / 2;
    g.add(w); wings.push(w);
  }
  g.userData.animate = (t) => { wings[0].rotation.y = Math.sin(t * 40) * 0.7; wings[1].rotation.y = -Math.sin(t * 40) * 0.7; halo.scale.setScalar(1 + Math.sin(t * 6) * 0.15); };
  return g;
}

export function makeRing() {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 40), new THREE.MeshBasicMaterial({ color: 0xff3a22, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

// a ring of seal glyphs on the ground (Binding Glow under slowed dokkaebi)
const sealTex = new Map();
function sealTexture(glyph, color) {
  const key = glyph + color;
  if (sealTex.has(key)) return sealTex.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.strokeStyle = color; x.fillStyle = color; x.lineWidth = 5;
  x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 2; x.beginPath(); x.arc(64, 64, 46, 0, Math.PI * 2); x.stroke();
  x.font = 'bold 22px "Noto Serif CJK KR","Songti SC",serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; x.save(); x.translate(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52); x.rotate(a + Math.PI / 2); x.fillText(glyph, 0, 0); x.restore(); }
  x.font = 'bold 48px "Noto Serif CJK KR","Songti SC",serif'; x.fillText(glyph, 64, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  sealTex.set(key, t);
  return t;
}
const sealGeo = new THREE.PlaneGeometry(2, 2), sealMats = new Map();
export function makeSeal(glyph, color = '#ffb347', size = 1) {
  const key = glyph + color;
  if (!sealMats.has(key)) sealMats.set(key, new THREE.MeshBasicMaterial({ map: sealTexture(glyph, color), transparent: true, depthWrite: false, opacity: 0.9 }));
  const m = new THREE.Mesh(sealGeo, sealMats.get(key));
  m.rotation.x = -Math.PI / 2;
  m.scale.setScalar(size);
  return m;
}

export function makePointer() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.5); s.lineTo(0.28, -0.2); s.lineTo(0, -0.05); s.lineTo(-0.28, -0.2); s.lineTo(0, 0.5);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  const g = new THREE.Group(); g.add(m);
  return g;
}

// pooled points for embers and ink splashes
export class Particles {
  constructor(scene, max, color, size, additive) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({ color, size, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.cursor = 0;
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -100;
  }
  emit(x, y, z, n, speed, up = 2, life = 0.8) {
    for (let k = 0; k < n; k++) {
      const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      this.vel[i * 3] = Math.cos(a) * s; this.vel[i * 3 + 1] = up * (0.5 + Math.random()); this.vel[i * 3 + 2] = Math.sin(a) * s;
      this.life[i] = life * (0.6 + Math.random() * 0.6);
    }
  }
  update(dt, gravity = -4) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -100; continue; }
      this.vel[i * 3 + 1] += gravity * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] = Math.max(0.05, this.pos[i * 3 + 1] + this.vel[i * 3 + 1] * dt);
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3] *= 0.97; this.vel[i * 3 + 2] *= 0.97;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  clear() { this.life.fill(0); for (let i = 0; i < this.max; i++) this.pos[i * 3 + 1] = -100; this.geo.attributes.position.needsUpdate = true; }
}
