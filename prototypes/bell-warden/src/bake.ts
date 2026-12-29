// Bakes one picture per weapon look into public/games/bell-warden/arms (run: node prototypes/bell-warden/tools/bake.cjs)
import * as T from 'three';
import { weaponKey, type Weapon } from '../../../src/lib/games/bell-warden/weapons';
import { sculptMaterial, type Parts } from '../../../src/components/games/bell-warden/model';
import { dressWeapon } from '../../../src/components/games/bell-warden/view';
const SIZE = 288;
export class Thumbs {
  private r: T.WebGLRenderer; private s = new T.Scene(); private cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 20); private mat = sculptMaterial({ scale: 2.2, rim: [0.3, 0.36, 0.55], emis: [1.2, 0.3, 0.04] });
  private m: T.Mesh; private head: T.Mesh; private g = new T.Group(); private done = new Map<string, string>();
  constructor(private arms: Parts) {
    const r = this.r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(SIZE, SIZE, false); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.25;
    const e = new T.Scene(); e.background = new T.Color(0.03, 0.035, 0.05); const lamp = (x: number, y: number, z: number, w: number, h: number, c: [number, number, number]) => { const q = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(...c), side: T.DoubleSide })); q.position.set(x, y, z); q.lookAt(0, 0, 0); e.add(q); };
    lamp(-6, 6, 4, 6, 3, [3, 3.6, 5]); lamp(7, 1, 4, 2, 6, [6, 2.8, 1]); lamp(0, -5, 3, 8, 3, [0.7, 0.4, 0.2]);
    const p = new T.PMREMGenerator(r); this.s.environment = p.fromScene(e, 0.04).texture; p.dispose();
    const k = new T.DirectionalLight(0xffe2bd, 3.4); k.position.set(3, 5, 6); const b = new T.DirectionalLight(0x9ab8ff, 2.2); b.position.set(-5, 2, 3); this.s.add(k, b);
    this.m = new T.Mesh(undefined, this.mat); this.head = new T.Mesh(undefined, this.mat); this.g.add(this.m, this.head); this.s.add(this.g); this.cam.position.set(0, 0, 9);
  }
  get(w: Weapon): string {
    const key = weaponKey(w), hit = this.done.get(key); if (hit) return hit;
    this.m.geometry = this.arms[`${w.fam}${w.fam === 'flail' ? 0 : w.shape}`]; dressWeapon(this.mat, { ...w, rar: w.uniq != null ? 3 : 0 });
    this.head.visible = w.fam === 'flail'; this.g.rotation.set(0, 0, 0); this.g.scale.setScalar(1); this.g.position.set(0, 0, 0); const box = new T.Box3(); this.m.geometry.computeBoundingBox(); const top = this.m.geometry.boundingBox!.max.y;
    if (w.fam === 'flail') { this.head.geometry = this.arms[`flailh${w.shape}`]; this.head.position.set(0.34, top - 0.42, 0); }
    // three quarters on, from the lower left to the upper right
    this.g.rotation.set(0, 0.55, -Math.PI / 4, 'ZYX'); this.g.updateMatrixWorld(true); box.setFromObject(this.g); if (w.fam !== 'flail') box.setFromObject(this.m);
    const c = box.getCenter(new T.Vector3()), d = box.getSize(new T.Vector3()), h = Math.max(d.x, d.y) * 0.54; this.cam.left = c.x - h; this.cam.right = c.x + h; this.cam.top = c.y + h; this.cam.bottom = c.y - h; this.cam.updateProjectionMatrix();
    this.r.render(this.s, this.cam); const url = this.r.domElement.toDataURL('image/webp', 0.86); this.done.set(key, url); return url;
  }
  /** the lantern alone, for the cards that make its light stronger */
  lantern(g: T.BufferGeometry): string {
    this.head.visible = false; this.m.geometry = g; this.g.rotation.set(0.12, 0.6, 0.12); this.g.updateMatrixWorld(true); dressWeapon(this.mat, { ...lookOf('sword-0-iron'), finish: 'ember', rar: 0 }); const b = new T.Box3().setFromObject(this.m), c = b.getCenter(new T.Vector3()), d = b.getSize(new T.Vector3()), h = Math.max(d.x, d.y) * 0.6;
    this.cam.left = c.x - h; this.cam.right = c.x + h; this.cam.top = c.y + h; this.cam.bottom = c.y - h; this.cam.updateProjectionMatrix(); this.r.render(this.s, this.cam); return this.r.domElement.toDataURL('image/webp', 0.9);
  }
  dispose(): void { this.r.dispose(); this.r.forceContextLoss(); }
}
import { loadCore } from '../../../src/components/games/bell-warden/assets';
import { allLooks, lookOf } from '../../../src/lib/games/bell-warden/save';
void loadCore(() => {}).then((A) => { const t = new Thumbs(A.arms); Object.assign(window, { bake: () => [...allLooks().map((k) => [k, t.get(lookOf(k))]), ['lantern', t.lantern(A.knight.lantern)]], ok: 1 }); });
