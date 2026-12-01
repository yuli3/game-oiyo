// Peak Ski skier figure (2026-12-01): a jointed racer built from primitives, posed every frame.
// Local axes: +X forward, +Y up, +Z the skier's right. y = 0 is the snow.
import * as THREE from 'three';

const PAL = { jacket: 0xf2682c, jacketDark: 0xb8431a, pants: 0x1c2740, helmet: 0xf4f1ea, visor: 0x1a1d24, lens: 0xffa23a, glove: 0x15171c, ski: 0xf7c531, skiTip: 0xd8322a, boot: 0x2a2d36, pole: 0x9aa3ad, pack: 0x23324a, skin: 0xe2b594 } as const;

export interface Pose {
  /** 0 standing tall .. 1 full tuck. */
  crouch: number;
  /** -1..1, lean into the turn (positive = turning right). */
  lean: number;
  /** 0..1 arms and legs spread in the air. */
  air: number;
  /** 0..1 progress of a fall (0 = upright). */
  tumble: number;
  /** Seconds, for small idle motion. */
  t: number;
}

const UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();

function limb(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
  D.subVectors(b, a);
  const len = D.length();
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(UP, D.divideScalar(len || 1));
}

/** Knee position for a two-bone leg in the X-Y plane; the knee bends forward. */
function knee(ax: number, ay: number, hx: number, hy: number, bone: number, out: THREE.Vector3, z: number) {
  const dx = hx - ax, dy = hy - ay, d = Math.min(Math.hypot(dx, dy), bone * 2 - 0.001);
  const h = Math.sqrt(Math.max(0, bone * bone - (d * d) / 4));
  const nx = dy / (d || 1), ny = -dx / (d || 1); // perpendicular pointing forward for an upright leg
  out.set(ax + dx / 2 + nx * h, ay + dy / 2 + ny * h, z);
}

export function createSkier() {
  const root = new THREE.Group();
  const body = new THREE.Group(); // leans and tumbles
  root.add(body);
  const mat = (color: number, rough = 0.6, emissive = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05, emissive, emissiveIntensity: emissive ? 0.6 : 0 });
  const M = { jacket: mat(PAL.jacket), jacketDark: mat(PAL.jacketDark), pants: mat(PAL.pants), helmet: mat(PAL.helmet, 0.35), visor: mat(PAL.visor, 0.3), lens: mat(PAL.lens, 0.2, PAL.lens), glove: mat(PAL.glove), ski: mat(PAL.ski, 0.4), tip: mat(PAL.skiTip, 0.4), boot: mat(PAL.boot, 0.5), pole: mat(PAL.pole, 0.3), pack: mat(PAL.pack), skin: mat(PAL.skin) };
  const cyl = (r: number, material: THREE.Material, top = r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(top, r, 1, 10), material); body.add(m); return m; };
  const ball = (r: number, material: THREE.Material) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), material); body.add(m); return m; };

  const skis = [-1, 1].map((side) => {
    const g = new THREE.Group();
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.022, 0.085), M.ski);
    plank.position.set(0.05, 0.011, 0);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.08), M.tip);
    tip.position.set(0.96, 0.045, 0); tip.rotation.z = 0.32;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.08), M.tip);
    tail.position.set(-0.8, 0.02, 0); tail.rotation.z = -0.15;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.13, 0.1), M.boot);
    boot.position.set(0, 0.085, 0);
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.17, 0.1), M.boot);
    cuff.position.set(-0.03, 0.2, 0); cuff.rotation.z = -0.18;
    g.add(plank, tip, tail, boot, cuff);
    g.position.z = side * 0.15;
    body.add(g);
    return g;
  });
  const shins = [cyl(0.055, M.pants, 0.065), cyl(0.055, M.pants, 0.065)];
  const thighs = [cyl(0.07, M.pants, 0.085), cyl(0.07, M.pants, 0.085)];
  const hips = ball(0.15, M.pants); hips.scale.set(1, 0.8, 1.25);
  const torso = cyl(0.16, M.jacket, 0.185); torso.scale.z = 1.15;
  const chest = ball(0.19, M.jacket);
  const stripe = cyl(0.168, M.jacketDark, 0.19);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.26), M.pack); body.add(pack);
  const neck = cyl(0.05, M.skin);
  const head = new THREE.Group(); body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 12), M.helmet); skull.scale.set(1.08, 1, 1);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), M.skin); face.position.set(0.035, -0.035, 0);
  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.19), M.lens); goggles.position.set(0.1, 0.005, 0);
  const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.04, 16), M.visor); strap.position.y = 0.005; strap.scale.x = 1.08;
  head.add(skull, face, goggles, strap);
  const upperArms = [cyl(0.05, M.jacket, 0.06), cyl(0.05, M.jacket, 0.06)];
  const foreArms = [cyl(0.042, M.jacket, 0.05), cyl(0.042, M.jacket, 0.05)];
  const hands = [ball(0.055, M.glove), ball(0.055, M.glove)];
  const poles = [cyl(0.011, M.pole), cyl(0.011, M.pole)];
  const baskets = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 10), M.visor); body.add(m); return m; });

  const hip = new THREE.Vector3(), sh = new THREE.Vector3(), k = new THREE.Vector3(), ankle = new THREE.Vector3(), elbow = new THREE.Vector3(), hand = new THREE.Vector3(), tipEnd = new THREE.Vector3(), legTop = new THREE.Vector3();

  function pose(p: Pose) {
    const c = Math.max(0, Math.min(1, p.crouch)), air = p.air, lean = p.lean;
    const bob = Math.sin(p.t * 9) * 0.006 * (1 - air);
    const hipY = 0.88 - 0.4 * c + bob + air * 0.02, hipX = -0.06 - 0.16 * c;
    const pitch = 0.3 + 0.82 * c - air * 0.12; // torso forward lean in radians
    hip.set(hipX, hipY, 0);
    sh.set(hipX + Math.sin(pitch) * 0.5, hipY + Math.cos(pitch) * 0.5, 0);

    body.rotation.set(0, 0, 0);
    body.position.set(0, 0, 0);
    // Roll into the turn about the ski line; in a fall the whole figure cartwheels.
    body.rotation.x = lean * 0.42;
    if (p.tumble > 0) {
      const s = Math.sin(p.tumble * Math.PI);
      body.rotation.z = -p.tumble * Math.PI * 2;
      body.rotation.x += s * 0.9;
      body.position.y = 0.45 * s + 0.1;
    }

    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1, inside = side * lean > 0 ? 1 : 0;
      const z = side * (0.15 + air * 0.06);
      const lead = side * lean * 0.14; // inside ski runs ahead
      const ski = skis[i];
      ski.position.set(lead, air * 0.02, z);
      ski.rotation.set(0, air * side * 0.12, air * 0.1 * (i ? 1 : 0.6) + (p.tumble > 0 ? side * 0.6 * Math.sin(p.tumble * Math.PI) : 0));
      ankle.set(lead - 0.03, 0.27, z);
      legTop.set(hipX, hipY - 0.04 - inside * 0.03 * Math.abs(lean), z * 0.72);
      knee(ankle.x, ankle.y, legTop.x, legTop.y, 0.345, k, z * 0.86 - lean * 0.07);
      limb(shins[i], ankle, k);
      limb(thighs[i], k, legTop);

      // Arms: forward and low when carving, tight to the chest in a tuck, wide in the air.
      A.set(sh.x - 0.02, sh.y - 0.05, side * 0.2);
      const hx = sh.x + 0.3 - 0.02 * c - air * 0.2, hy = sh.y - 0.34 + 0.24 * c + air * 0.2 - side * lean * 0.08, hz = side * (0.34 - 0.2 * c + air * 0.32);
      hand.set(hx, hy, hz);
      elbow.addVectors(A, hand).multiplyScalar(0.5).add(B.set(-0.04 + 0.05 * c, -0.1 + 0.06 * c, side * (0.1 - 0.06 * c)));
      limb(upperArms[i], A, elbow);
      limb(foreArms[i], elbow, hand);
      hands[i].position.copy(hand);
      // Poles trail behind; tucked they lie along the back.
      tipEnd.set(hand.x - 1.02 + 0.1 * air, hand.y - 0.3 + 0.52 * c + air * 0.25, side * (0.42 - 0.24 * c + air * 0.2));
      limb(poles[i], hand, tipEnd);
      baskets[i].position.lerpVectors(hand, tipEnd, 0.93);
      baskets[i].quaternion.copy(poles[i].quaternion);
    }
    hips.position.copy(hip);
    limb(torso, hip, sh);
    torso.scale.x = 1; torso.scale.z = 1.15;
    A.lerpVectors(hip, sh, 0.42); B.lerpVectors(hip, sh, 0.6);
    limb(stripe, A, B); stripe.scale.z = 1.15;
    chest.position.lerpVectors(hip, sh, 0.92); chest.scale.set(0.95, 0.9, 1.2);
    pack.position.lerpVectors(hip, sh, 0.62).add(B.set(-Math.cos(pitch) * 0.2, Math.sin(pitch) * 0.2, 0));
    pack.rotation.set(0, 0, -pitch);
    // Head stays up, looking down the hill, however deep the tuck.
    const look = pitch * 0.35;
    A.copy(sh).add(B.set(Math.sin(pitch) * 0.05, Math.cos(pitch) * 0.05, 0));
    head.position.set(sh.x + Math.sin(look) * 0.2 + 0.03 * c, sh.y + Math.cos(look) * 0.2 - 0.02 * c, -lean * 0.02);
    head.rotation.set(-lean * 0.15, 0, -0.15 * (1 - c));
    limb(neck, A, head.position);
  }

  pose({ crouch: 0.3, lean: 0, air: 0, tumble: 0, t: 0 });
  return { root, pose };
}
