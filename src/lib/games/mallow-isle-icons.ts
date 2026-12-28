import { useEffect, useSyncExternalStore } from "react";
import * as THREE from "three";
import { buildFind, buildGood } from "./mallow-isle-goods-models";
import type { NeighbourId } from "./mallow-isle-idle";
import { buildAnimal } from "./mallow-isle-place-models";

/**
 * Pictures of goods, finds and neighbours for the panels, photographed from the same 3D models the island uses.
 * Nothing is downloaded. Each picture is taken once per visit, the first time it is asked for.
 */

export type IsleIconKey = `good:${number}` | `find:${number}` | `who:${NeighbourId | "grandma" | "rabbit"}`;

const SIZE = 176;
const taken = new Map<IsleIconKey, string>();
const waiting: IsleIconKey[] = [];
const listeners = new Set<() => void>();
let working = false;

interface Studio { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; mesh: THREE.Mesh }

function openStudio(): Studio {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#fff8ea", "#b7a58c", 1.7));
  const key = new THREE.DirectionalLight("#fff0d2", 2.6);
  key.position.set(-3, 5, 5);
  scene.add(key);
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  scene.add(mesh);
  return { renderer, scene, camera: new THREE.PerspectiveCamera(24, 1, 0.1, 40), mesh };
}

function photograph({ renderer, scene, camera, mesh }: Studio, icon: IsleIconKey): string {
  const [kind, name] = icon.split(":");
  const model = kind === "good" ? buildGood(Number(name)) : kind === "find" ? buildFind(Number(name)) : buildAnimal(name as NeighbourId);
  model.computeBoundingBox();
  const box = model.boundingBox!;
  // A neighbour's portrait shows the face, not the feet.
  if (kind === "who") box.min.y = 0.62;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const reach = Math.max(size.x, size.y, size.z * 0.8) * (kind === "who" ? 0.56 : 0.59);
  const far = reach / Math.tan(THREE.MathUtils.degToRad(12));
  const tilt = kind === "find" ? 0.12 : 0.3;
  camera.position.set(center.x + far * (kind === "who" ? 0.2 : 0.16), center.y + far * tilt, center.z + far * 0.96);
  camera.lookAt(center);
  mesh.geometry.dispose();
  mesh.geometry = model;
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL("image/webp", 0.9);
}

function work(studio: Studio): void {
  const icon = waiting.shift();
  if (!icon) {
    studio.mesh.geometry.dispose();
    (studio.mesh.material as THREE.Material).dispose();
    studio.renderer.dispose();
    studio.renderer.forceContextLoss();
    working = false;
    return;
  }
  try {
    taken.set(icon, photograph(studio, icon));
  } catch {
    taken.set(icon, "");
  }
  listeners.forEach((listener) => listener());
  window.setTimeout(() => work(studio), 12);
}

function ask(icon: IsleIconKey): void {
  if (taken.has(icon) || waiting.includes(icon)) return;
  waiting.push(icon);
  if (working) return;
  working = true;
  // After the first frames of the island, so the island itself is never held up.
  window.setTimeout(() => {
    try {
      work(openStudio());
    } catch {
      // No second WebGL context: the panels show names without pictures.
      waiting.splice(0).forEach((left) => taken.set(left, ""));
      working = false;
    }
  }, 60);
}

/** The picture's data address, or an empty string until it has been taken. */
export function useIsleIcon(icon: IsleIconKey): string {
  useEffect(() => ask(icon), [icon]);
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => taken.get(icon) ?? "",
    () => "",
  );
}
