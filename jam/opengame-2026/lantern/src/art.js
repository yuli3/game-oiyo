import * as THREE from 'three';

// Art trial (2026-12-21): two alternative looks for the lantern keeper, chosen by URL flag.
//   ?art=ink2d  — hand-inked sprite sheet (front / 3-4 / back + walk frames), camera-facing billboard
//   ?art=mesh3d — rigged GLB with a walk clip, drawn with the game's toon ramp and ink outline
// The procedural keeper stays the default. Its group is kept either way: the lantern anchor, the
// talisman strips and the phoenix wings still hang off it, so main.js needs no other change.

export const ART = new URLSearchParams(location.search).get('art') || '';

// the keeper's parts drawn by models.js: hidden when another look replaces them
function hideProcedural(player) {
  const ud = player.userData;
  for (const o of [ud.body, ud.armL, ud.armR, ud.legL, ud.legR]) o.visible = false;
  for (const ch of player.children) {
    if (ch === ud.lant || ch === ud.charms || ch === ud.wings || ch === ud.body) continue;
    if (ch === ud.armL || ch === ud.armR || ch === ud.legL || ch === ud.legR) continue;
    ch.visible = false; // the pole kit
  }
  // the lantern group stays as the light anchor; only its meshes go
  ud.lant.children.forEach((c) => { c.visible = false; });
}

// angle of the aim relative to the camera, so the keeper shows the side that faces it
const _cam = new THREE.Vector3(), _me = new THREE.Vector3();
function relAngle(player, camera) {
  player.getWorldPosition(_me);
  camera.getWorldPosition(_cam);
  const camA = Math.atan2(_cam.x - _me.x, _cam.z - _me.z);
  let r = player.rotation.y - camA;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

// a soft ink pool under a sprite, standing in for the cast shape a flat card cannot give
function inkBlob(radius) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 4, 32, 32, 31);
  gr.addColorStop(0, 'rgba(10,8,6,0.55)');
  gr.addColorStop(1, 'rgba(10,8,6,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  return m;
}

// ---------- ?art=ink2d ----------
// walk frames drawn for the 3/4 view (assets/trial-2d/walk0..N-1.png); 0 = use the still 3/4 frame
const WALK_FRAMES = 4;
export function applyInk2d(player, camera) {
  hideProcedural(player);
  const ud = player.userData;
  const loader = new THREE.TextureLoader();
  const load = (name) => {
    const t = loader.load(`assets/trial-2d/${name}.png`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.wrapS = THREE.RepeatWrapping; // lets the 3/4 frames be mirrored by uv (a sprite ignores a negative scale)
    return t;
  };
  const views = [load('view0'), load('view1'), load('view2')]; // front, 3/4, back
  const walk = Array.from({ length: WALK_FRAMES }, (_, i) => load(`walk${i}`));
  const mat = new THREE.SpriteMaterial({ map: views[0], transparent: true, alphaTest: 0.08, depthWrite: true });
  const spr = new THREE.Sprite(mat);
  const H = 2.6;            // keeper height in model units, gat included (the mesh keeper is ~2.3)
  const ASPECT = 334 / 512; // sheet crops are 512 tall
  spr.center.set(0.5, 0.02);
  spr.scale.set(H * ASPECT, H, 1);
  spr.renderOrder = 1;
  player.add(spr);
  player.add(inkBlob(0.55));

  const baseAnimate = ud.animate;
  let throwT = 0;
  ud.throw = () => { throwT = 0.22; };
  ud.animate = (t, moving, dt) => {
    baseAnimate.call(ud, t, moving, dt); // keeps the charm strips swinging
    throwT = Math.max(0, throwT - dt);
    const r = relAngle(player, camera);
    const a = Math.abs(r);
    let tex, flip = 1;
    if (a < 0.6) tex = views[0];
    else if (a > 2.55) tex = views[2];
    else {
      // the drawn 3/4 view faces screen-left; mirror it when the keeper aims right
      flip = r > 0 ? -1 : 1;
      tex = moving && walk.length ? walk[Math.floor(t * 8) % walk.length] : views[1];
    }
    if (mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; }
    tex.repeat.x = flip;
    tex.offset.x = flip < 0 ? 1 : 0;
    const img = tex.image;
    const asp = img && img.width ? img.width / img.height : ASPECT;
    const squash = 1 - throwT * 0.35;
    const bob = moving ? Math.abs(Math.sin(t * 8 * Math.PI / 2)) * 0.05 : Math.sin(t * 2) * 0.015;
    spr.scale.set(H * asp * (2 - squash), H * squash, 1);
    spr.position.y = bob;
  };
  return spr;
}
