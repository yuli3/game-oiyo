import * as THREE from 'three';
import { INK_ATLAS } from './ink-atlas.js';

// Hand-inked look (2026-12-21): every character is a Nano Banana ink-wash drawing on a
// camera-facing card, cut from one WebP strip per creature (tools/ink-atlas.py builds them).
// The procedural models from models.js are still built: their groups keep every anchor that
// main.js and the talismans use (lantern light, charm strips, wings, club, tails, orbs, seals),
// only their meshes are hidden. ?art=shapes brings the old primitive models back for comparison.

export const ART = new URLSearchParams(location.search).get('art') === 'shapes' ? 'shapes' : 'ink';

const loader = new THREE.TextureLoader();
const sheets = {}; // name -> { a: atlas entry, frames: [[tex, texFlipped]] }
function sheet(name) {
  if (sheets[name]) return sheets[name];
  const a = INK_ATLAS[name];
  const s = { a, frames: null };
  // one texture per frame and side, made once the strip has loaded; the clones share its image,
  // so each strip is uploaded to the GPU once
  loader.load(a.file, (base) => {
    base.colorSpace = THREE.SRGBColorSpace;
    base.anisotropy = 4;
    base.wrapS = THREE.RepeatWrapping; // mirrored frames read the strip with a negative repeat
    s.frames = a.rects.map(([x, w]) => [false, true].map((flip) => {
      const t = base.clone();
      t.repeat.set((flip ? -w : w) / a.w, 1);
      t.offset.set((flip ? x + w : x) / a.w, 0);
      return t;
    }));
  });
  return (sheets[name] = s);
}

// a soft ink pool under each card: the cast shape a flat drawing cannot give
let blobTex = null;
function inkBlob(radius, strength = 0.6) {
  if (!blobTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(8,6,4,1)');
    gr.addColorStop(0.45, 'rgba(8,6,4,0.55)');
    gr.addColorStop(1, 'rgba(8,6,4,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 1.4), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: strength, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  return m;
}

// the card: bottom-centre pivot so the feet stay on the ground under the high camera
function card(name, height) {
  const s = sheet(name);
  const mat = new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.06, depthWrite: true });
  mat.color.setScalar(TONE);
  const spr = new THREE.Sprite(mat);
  spr.visible = false; // until the strip is in
  spr.center.set(0.5, 0.03);
  spr.renderOrder = 1;
  spr.userData.set = (i, flip, sx = 1, sy = 1) => {
    if (!s.frames) return;
    spr.visible = true;
    const tex = s.frames[i][flip ? 1 : 0];
    if (mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; }
    spr.scale.set(height * (s.a.rects[i][1] / s.a.h) * sx, height * sy, 1);
  };
  spr.userData.set(0, false);
  return spr;
}

// the ink post-pass lifts mid greys toward paper; a drawing printed a shade darker keeps its washes
const TONE = 0.72;
const frameOf = (list, t, fps) => list[Math.floor(t * fps) % list.length];

// local height of a model at scale 1, so a drawing replaces it at the same size
function modelHeight(g) {
  const sc = g.scale.clone();
  g.scale.set(1, 1, 1);
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g);
  g.scale.copy(sc);
  return b.max.y - Math.max(0, b.min.y);
}

// ---------- the lantern keeper ----------
export function inkKeeper(player, camera) {
  const ud = player.userData;
  for (const o of [ud.body, ud.armL, ud.armR, ud.legL, ud.legR]) o.visible = false;
  for (const ch of player.children) {
    if (ch === ud.lant || ch === ud.charms || ch === ud.wings) continue;
    ch.visible = false; // body parts and the pole kit
  }
  ud.lant.children.forEach((c) => { c.visible = false; }); // the lantern group stays as the light anchor
  const A = INK_ATLAS.keeper.anim;
  const spr = card('keeper', 2.6);
  player.add(spr);
  player.add(inkBlob(0.62, 0.7));

  const _cam = new THREE.Vector3(), _me = new THREE.Vector3();
  const baseAnimate = ud.animate;
  let throwT = 0;
  ud.throw = () => { throwT = 0.22; };
  ud.animate = (t, moving, dt) => {
    baseAnimate.call(ud, t, moving, dt); // charm strips keep swinging
    throwT = Math.max(0, throwT - dt);
    player.getWorldPosition(_me);
    camera.getWorldPosition(_cam);
    let r = player.rotation.y - Math.atan2(_cam.x - _me.x, _cam.z - _me.z);
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    const a = Math.abs(r);
    let i, flip = false;
    if (a < 0.6) i = moving ? frameOf(A.walkFront, t, 8) : A.front[0];
    else if (a > 2.55) i = moving ? frameOf(A.walkBack, t, 8) : A.back[0];
    else {
      flip = r > 0; // the 3/4 drawings face screen-left
      i = moving ? frameOf(A.walkSide, t, 8) : A.side[0];
    }
    const squash = 1 - throwT * 0.35;
    spr.userData.set(i, flip, 2 - squash, squash);
    spr.position.y = moving ? Math.abs(Math.sin(t * 4 * Math.PI)) * 0.04 : Math.sin(t * 2) * 0.012;
  };
  return spr;
}

// ---------- mobs and bosses ----------
const ATLAS_OF = { wisp: 'wisp', brute: 'brute', elite: 'elite', shade: 'shade', fox: 'fox', 'brute-boss': 'boss-brute', 'fox-boss': 'boss-fox', king: 'boss-king' };
export function inkCreature(g, kind) {
  const name = ATLAS_OF[kind];
  if (!INK_ATLAS[name]) return g;
  const ud = g.userData;
  const keep = new Set([ud.orbs, ud.fire].filter(Boolean)); // foxfire and the Night King's orbs stay drawn
  const h = modelHeight(g) * (INK_ATLAS[name].fit || 1.05);
  for (const ch of g.children) if (!keep.has(ch)) ch.visible = false;
  const spr = card(name, h);
  g.add(spr);
  g.add(inkBlob(h * 0.3, kind === 'wisp' ? 0.35 : 0.6));
  const A = INK_ATLAS[name].anim;
  const faces = INK_ATLAS[name].faces; // which way the drawings look: left | right | front
  let right = faces === 'right', flash = false;
  const base = ud.animate;
  ud.flash = (on) => { flash = on; };
  ud.animate = (t, moving) => {
    base?.call(ud, t, moving);
    const s = Math.sin(g.rotation.y); // camera looks down -z: world +x is screen right
    if (Math.abs(s) > 0.2) right = s > 0;
    const flip = faces === 'front' ? false : right !== (faces === 'right');
    const club = ud.club ? ud.club.rotation.x : 0; // the dokkaebi wind-up reads as the attack drawing
    let i;
    if (A.attack && (club < -0.5 || ud.attacking)) i = A.attack[0];
    else if (moving && A.move) i = frameOf(A.move, t, A.fps || 7);
    else i = frameOf(A.idle, t, 2);
    spr.userData.set(i, flip, 1, 1 + Math.sin(t * 2.4) * 0.015);
    spr.material.color.setScalar(flash ? 2.2 : TONE); // white flash on a hit
  };
  return g;
}
