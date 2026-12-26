// Deep Probe: the ten large animals to photograph, two per layer, each its own silhouette, and the probe itself.
// All face +z, about one metre to a unit; sizes are set where they are drawn.
import { box, column, merge, place, sphere, type Shape } from './meshes';

export interface Look { shape: Shape; color: [number, number, number]; glow: [number, number, number]; size: number }

const S = sphere(14, 9);
const ball = (x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw = 0, pitch = 0): [Shape, number[]] => [S, place(x, y, z, sx, sy, sz, yaw, pitch)];
const stick = (x: number, y: number, z: number, len: number, r: number, yaw = 0, pitch = 0): [Shape, number[]] => [column(r, r * 0.6, 6, 1), place(x, y, z, 1, len, 1, yaw, pitch)];

/** Species ids match the planner (plan.rs SPECIES): 0 turtle, 1 manta, 2 sunfish, 3 vampire squid, 4 anglerfish, 5 dumbo octopus, 6 sea pig, 7 tripod fish, 8 snailfish, 9 amphipod. */
export function species(kind: number): Look {
  switch (kind) {
    case 0: return { size: 1.1, color: [0.42, 0.45, 0.25], glow: [0, 0, 0], shape: merge([
      ball(0, 0, 0, 0.75, 0.3, 0.95), ball(0, 0.12, 0, 0.62, 0.25, 0.8), ball(0, 0.02, 1.05, 0.22, 0.18, 0.3),
      ball(0.8, -0.05, 0.45, 0.55, 0.06, 0.2, -0.6), ball(-0.8, -0.05, 0.45, 0.55, 0.06, 0.2, 0.6),
      ball(0.5, -0.05, -0.7, 0.3, 0.05, 0.14, 0.5), ball(-0.5, -0.05, -0.7, 0.3, 0.05, 0.14, -0.5),
    ]) };
    case 1: return { size: 1.6, color: [0.26, 0.28, 0.34], glow: [0, 0, 0], shape: merge([
      ball(0, 0, 0, 0.55, 0.22, 0.9), ball(1.1, 0, -0.05, 1.1, 0.06, 0.55, 0.35), ball(-1.1, 0, -0.05, 1.1, 0.06, 0.55, -0.35),
      ball(0.32, 0, 0.9, 0.08, 0.05, 0.3), ball(-0.32, 0, 0.9, 0.08, 0.05, 0.3), stick(0, 0, -0.8, 1.4, 0.03, 0, Math.PI / 2 + Math.PI),
    ]) };
    case 2: return { size: 1.4, color: [0.55, 0.58, 0.6], glow: [0, 0, 0], shape: merge([
      ball(0, 0, 0, 0.28, 0.95, 0.9), ball(0, 1.2, -0.45, 0.06, 0.6, 0.25, 0, -0.3), ball(0, -1.2, -0.45, 0.06, 0.6, 0.25, 0, 0.3),
      ball(0, 0, -0.85, 0.08, 0.7, 0.15), ball(0.2, 0.2, 0.65, 0.07, 0.07, 0.07), ball(-0.2, 0.2, 0.65, 0.07, 0.07, 0.07),
    ]) };
    case 3: return { size: 0.7, color: [0.38, 0.06, 0.08], glow: [0.15, 0.35, 0.9], shape: merge([
      ball(0, 0, 0.2, 0.42, 0.42, 0.75), ball(0.42, 0.2, 0.55, 0.3, 0.05, 0.18, -0.4), ball(-0.42, 0.2, 0.55, 0.3, 0.05, 0.18, 0.4),
      ball(0, 0, -0.75, 0.7, 0.7, 0.35), ball(0.16, 0.12, -0.35, 0.09, 0.09, 0.09), ball(-0.16, 0.12, -0.35, 0.09, 0.09, 0.09),
    ]) };
    case 4: return { size: 0.8, color: [0.07, 0.06, 0.06], glow: [0.4, 0.95, 0.85], shape: merge([
      ball(0, 0, 0, 0.55, 0.5, 0.65), ball(0, -0.18, 0.45, 0.48, 0.25, 0.4), ball(0, 0, -0.8, 0.08, 0.35, 0.3),
      stick(0, 0.45, 0.35, 0.8, 0.02, 0, 0.6), ball(0, 1.05, 0.85, 0.09, 0.09, 0.09),
    ]) };
    case 5: return { size: 0.8, color: [0.85, 0.55, 0.55], glow: [0, 0, 0], shape: merge([
      ball(0, 0.35, 0, 0.45, 0.55, 0.45), ball(0.5, 0.55, 0, 0.3, 0.05, 0.2, 0, 0.3), ball(-0.5, 0.55, 0, 0.3, 0.05, 0.2, 0, -0.3),
      ball(0, -0.2, 0, 0.75, 0.18, 0.75), ball(0.18, 0.4, 0.38, 0.07, 0.07, 0.07), ball(-0.18, 0.4, 0.38, 0.07, 0.07, 0.07),
    ]) };
    case 6: return { size: 0.6, color: [0.88, 0.66, 0.68], glow: [0, 0, 0], shape: merge([
      ball(0, 0, 0, 0.35, 0.25, 0.7), stick(0.12, 0.2, 0.35, 0.35, 0.03, 0, -0.3), stick(-0.12, 0.2, 0.35, 0.35, 0.03, 0, -0.3),
      ...[-0.45, -0.15, 0.15, 0.45].flatMap((z): [Shape, number[]][] => [ball(0.28, -0.22, z, 0.07, 0.1, 0.07), ball(-0.28, -0.22, z, 0.07, 0.1, 0.07)]),
    ]) };
    case 7: return { size: 1, color: [0.5, 0.5, 0.55], glow: [0, 0, 0], shape: merge([
      ball(0, 0, 0, 0.13, 0.16, 0.75), ball(0, 0.2, -0.1, 0.03, 0.18, 0.3),
      stick(0.12, -0.05, 0.1, 1.1, 0.012, 0, Math.PI - 0.25), stick(-0.12, -0.05, 0.1, 1.1, 0.012, 0, Math.PI - 0.25), stick(0, -0.05, -0.7, 1.2, 0.012, 0, Math.PI + 0.35),
    ]) };
    case 8: return { size: 0.6, color: [0.86, 0.78, 0.76], glow: [0, 0, 0], shape: merge([
      ball(0, 0, 0.25, 0.32, 0.34, 0.45), ball(0, 0, -0.35, 0.18, 0.22, 0.6), ball(0, 0, -0.95, 0.04, 0.2, 0.25),
      ball(0.3, -0.15, 0.25, 0.25, 0.04, 0.15, -0.5), ball(-0.3, -0.15, 0.25, 0.25, 0.04, 0.15, 0.5),
    ]) };
    default: return { size: 0.35, color: [0.92, 0.9, 0.86], glow: [0, 0, 0], shape: merge([
      ...[0.5, 0.25, 0, -0.25, -0.5].map((z, i): [Shape, number[]] => ball(0, 0.05 * Math.sin(i), z, 0.22 - i * 0.02, 0.22 - i * 0.02, 0.16)),
      ...[0.4, 0.15, -0.1, -0.35].flatMap((z): [Shape, number[]][] => [stick(0.15, -0.1, z, 0.35, 0.015, 0, Math.PI - 0.5), stick(-0.15, -0.1, z, 0.35, 0.015, 0, Math.PI + 0.5)]),
      stick(0.05, 0.1, 0.6, 0.5, 0.01, 0, 0.9), stick(-0.05, 0.1, 0.6, 0.5, 0.01, 0, 0.9),
    ]) };
  }
}

/** The probe: a yellow hull with a clear dome at the bow, thruster pods, lamps and skids. */
export function probeParts(): { hull: Shape; glass: Shape; dark: Shape; lamps: Shape } {
  const B = box();
  return {
    hull: merge([ball(0, 0, 0, 0.82, 0.72, 1.45), ball(0, 0.62, -0.25, 0.4, 0.22, 0.75)]),
    glass: merge([ball(0, 0.05, 1.12, 0.6, 0.55, 0.55)]),
    dark: merge([
      [column(0.24, 0.24, 12, 1), place(0.95, -0.1, -0.6, 1, 1.1, 1, 0, Math.PI / 2)], [column(0.24, 0.24, 12, 1), place(-0.95, -0.1, -0.6, 1, 1.1, 1, 0, Math.PI / 2)],
      [column(0.32, 0.32, 14, 1), place(0, 0, -1.65, 1, 0.3, 1, 0, Math.PI / 2)],
      [B, place(0.55, -0.88, 0, 0.06, 0.06, 1.2)], [B, place(-0.55, -0.88, 0, 0.06, 0.06, 1.2)],
      [B, place(0.55, -0.75, 0.6, 0.05, 0.15, 0.05)], [B, place(-0.55, -0.75, 0.6, 0.05, 0.15, 0.05)], [B, place(0.55, -0.75, -0.6, 0.05, 0.15, 0.05)], [B, place(-0.55, -0.75, -0.6, 0.05, 0.15, 0.05)],
      [B, place(0.35, -0.45, 1.3, 0.05, 0.05, 0.45, 0.3)], [B, place(0.45, -0.55, 1.75, 0.08, 0.08, 0.08)],
    ]),
    lamps: merge([ball(0.6, 0.35, 1.0, 0.13, 0.13, 0.1), ball(-0.6, 0.35, 1.0, 0.13, 0.13, 0.1)]),
  };
}

/** The lift that lowers the probe and takes it home: a cage frame hanging from a cable. */
export function liftParts(): Shape {
  const B = box();
  const parts: [Shape, number[]][] = [];
  const w = 2.6, h = 2.2, bar = 0.06;
  for (const x of [-w, w]) for (const z of [-w, w]) parts.push([B, place(x, 0, z, bar, h, bar)]);
  for (const y of [-h, h]) {
    for (const x of [-w, w]) parts.push([B, place(x, y, 0, bar, bar, w)]);
    for (const z of [-w, w]) parts.push([B, place(0, y, z, w, bar, bar)]);
  }
  parts.push([B, place(0, h + 30, 0, 0.04, 30, 0.04)]);
  return merge(parts);
}

/** A lost instrument: an orange case with a mast and a lamp on top. */
export function beaconParts(): { body: Shape; light: Shape } {
  const B = box();
  return { body: merge([[B, place(0, 0, 0, 0.55, 0.35, 0.4)], [B, place(0, 0.7, 0, 0.04, 0.4, 0.04)]]), light: merge([ball(0, 1.15, 0, 0.12, 0.12, 0.12)]) };
}
