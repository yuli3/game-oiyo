/**
 * Minimal column-major 4x4 matrix & ray-plane math for the Orbit Fleet WebGL2 engine.
 * Zero external dependencies, allocation-light for 60 FPS mobile frames.
 */

export type Vec3 = [number, number, number];

export function perspectiveMat4(out: Float32Array, fovYRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fovYRad * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / Math.max(0.01, aspect);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function lookAtMat4(out: Float32Array, eye: Vec3, target: Vec3, up: Vec3): Float32Array {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len;
  zy /= len;
  zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len;
  xy /= len;
  xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

export function multiplyMat4(out: Float32Array, a: Float32Array, b: Float32Array): Float32Array {
  for (let col = 0; col < 4; col += 1) {
    const b0 = b[col * 4]!;
    const b1 = b[col * 4 + 1]!;
    const b2 = b[col * 4 + 2]!;
    const b3 = b[col * 4 + 3]!;
    out[col * 4] = a[0]! * b0 + a[4]! * b1 + a[8]! * b2 + a[12]! * b3;
    out[col * 4 + 1] = a[1]! * b0 + a[5]! * b1 + a[9]! * b2 + a[13]! * b3;
    out[col * 4 + 2] = a[2]! * b0 + a[6]! * b1 + a[10]! * b2 + a[14]! * b3;
    out[col * 4 + 3] = a[3]! * b0 + a[7]! * b1 + a[11]! * b2 + a[15]! * b3;
  }
  return out;
}

/** Projects a 3D world point to normalized device coordinates [-1, 1] + visible flag. */
export function projectPoint(viewProj: Float32Array, p: Vec3): { x: number; y: number; visible: boolean } {
  const x = viewProj[0]! * p[0] + viewProj[4]! * p[1] + viewProj[8]! * p[2] + viewProj[12]!;
  const y = viewProj[1]! * p[0] + viewProj[5]! * p[1] + viewProj[9]! * p[2] + viewProj[13]!;
  const w = viewProj[3]! * p[0] + viewProj[7]! * p[1] + viewProj[11]! * p[2] + viewProj[15]!;
  if (w <= 0.001) return { x: 0, y: 0, visible: false };
  return { x: x / w, y: y / w, visible: true };
}

/**
 * Unprojects an NDC screen point `(ndcX, ndcY)` into a world-space ray from `eye`
 * and intersects it with the tilted orbital plane (`normal = [0, cos(tilt), sin(tilt)]`).
 */
export function pickRingSectorFromNdc(
  ndcX: number,
  ndcY: number,
  eye: Vec3,
  target: Vec3,
  fovYRad: number,
  aspect: number,
  tiltRad: number,
  ringRadius: number,
  sectorCount: number,
): number | null {
  let fx = target[0] - eye[0];
  let fy = target[1] - eye[1];
  let fz = target[2] - eye[2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl;
  fy /= fl;
  fz /= fl;

  // right = normalize(forward x up(0,1,0))
  let rx = -fz;
  let ry = 0;
  let rz = fx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl;
  rz /= rl;

  // true up = right x forward
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  const tanHalf = Math.tan(fovYRad * 0.5);
  const dx = fx + rx * ndcX * tanHalf * aspect + ux * ndcY * tanHalf;
  const dy = fy + ry * ndcX * tanHalf * aspect + uy * ndcY * tanHalf;
  const dz = fz + rz * ndcX * tanHalf * aspect + uz * ndcY * tanHalf;
  const dl = Math.hypot(dx, dy, dz) || 1;
  const dirX = dx / dl;
  const dirY = dy / dl;
  const dirZ = dz / dl;

  // Orbital ring lies in the plane rotated by `tiltRad` around X:
  // normal = (0, cos(tilt), sin(tilt)).
  const ny = Math.cos(tiltRad);
  const nz = Math.sin(tiltRad);
  const denom = dirY * ny + dirZ * nz;
  if (Math.abs(denom) < 1e-4) return null;
  const t = -(eye[1] * ny + eye[2] * nz) / denom;
  if (t <= 0) return null;

  const hx = eye[0] + dirX * t;
  const hy = eye[1] + dirY * t;
  const hz = eye[2] + dirZ * t;

  // Un-tilt back into orbital XZ plane.
  const localZ = hz * ny - hy * nz;
  const dist = Math.hypot(hx, localZ);
  if (dist < ringRadius * 0.58 || dist > ringRadius * 1.52) return null;

  let angle = Math.atan2(localZ, hx);
  if (angle < 0) angle += Math.PI * 2;
  const span = (Math.PI * 2) / sectorCount;
  const idx = Math.floor(((angle + span * 0.5) % (Math.PI * 2)) / span);
  return Math.max(0, Math.min(sectorCount - 1, idx));
}
