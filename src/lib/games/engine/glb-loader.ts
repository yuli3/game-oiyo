/**
 * OIYO Engine v2.0 — Zero-dependency Binary glTF 2.0 (.glb) Parser & Mesh Extractor.
 *
 * Allows any OIYO 3D WebGL2 / WebGPU game to load sculpted Blender or Tripo 3D .glb
 * assets without Three.js or external loaders. Supports POSITION, NORMAL, TEXCOORD_0,
 * and Uint16/Uint32 triangle indices; auto-computes vertex normals when absent.
 */

export interface GlbPrimitiveMesh {
  readonly name: string;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array | null;
  readonly indices: Uint32Array;
}

interface GltfBufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
}

interface GltfAccessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4' | 'MAT4';
}

interface GltfPrimitive {
  attributes: Record<string, number>;
  indices?: number;
}

interface GltfMesh {
  name?: string;
  primitives: GltfPrimitive[];
}

interface GltfJson {
  meshes?: GltfMesh[];
  accessors?: GltfAccessor[];
  bufferViews?: GltfBufferView[];
}

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'

const COMP_UNSIGNED_SHORT = 5123;
const COMP_UNSIGNED_INT = 5125;
const COMP_FLOAT = 5126;

const TYPE_COMPONENTS: Record<GltfAccessor['type'], number> = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT4: 16,
};

function readFloatAccessor(json: GltfJson, bin: DataView, accessorIndex: number): Float32Array {
  const acc = json.accessors?.[accessorIndex];
  if (!acc || acc.bufferView === undefined) throw new Error(`Missing accessor ${accessorIndex}`);
  const view = json.bufferViews?.[acc.bufferView];
  if (!view) throw new Error(`Missing bufferView ${acc.bufferView}`);
  if (acc.componentType !== COMP_FLOAT) throw new Error(`Unsupported float componentType ${acc.componentType}`);

  const comps = TYPE_COMPONENTS[acc.type];
  const baseOffset = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const stride = view.byteStride ?? comps * 4;
  const out = new Float32Array(acc.count * comps);
  for (let i = 0; i < acc.count; i += 1) {
    const rowOff = baseOffset + i * stride;
    for (let c = 0; c < comps; c += 1) {
      out[i * comps + c] = bin.getFloat32(rowOff + c * 4, true);
    }
  }
  return out;
}

function readIndexAccessor(json: GltfJson, bin: DataView, accessorIndex: number): Uint32Array {
  const acc = json.accessors?.[accessorIndex];
  if (!acc || acc.bufferView === undefined) throw new Error(`Missing index accessor ${accessorIndex}`);
  const view = json.bufferViews?.[acc.bufferView];
  if (!view) throw new Error(`Missing index bufferView ${acc.bufferView}`);

  const baseOffset = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const out = new Uint32Array(acc.count);
  if (acc.componentType === COMP_UNSIGNED_SHORT) {
    const stride = view.byteStride ?? 2;
    for (let i = 0; i < acc.count; i += 1) out[i] = bin.getUint16(baseOffset + i * stride, true);
  } else if (acc.componentType === COMP_UNSIGNED_INT) {
    const stride = view.byteStride ?? 4;
    for (let i = 0; i < acc.count; i += 1) out[i] = bin.getUint32(baseOffset + i * stride, true);
  } else {
    throw new Error(`Unsupported index componentType ${acc.componentType}`);
  }
  return out;
}

function computeSmoothNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const ia = indices[i] * 3;
    const ib = indices[i + 1] * 3;
    const ic = indices[i + 2] * 3;
    const abx = positions[ib] - positions[ia];
    const aby = positions[ib + 1] - positions[ia + 1];
    const abz = positions[ib + 2] - positions[ia + 2];
    const acx = positions[ic] - positions[ia];
    const acy = positions[ic + 1] - positions[ia + 1];
    const acz = positions[ic + 2] - positions[ia + 2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    for (const idx of [ia, ib, ic]) {
      normals[idx] += nx;
      normals[idx + 1] += ny;
      normals[idx + 2] += nz;
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  return normals;
}

/** Parses a binary glTF 2.0 (.glb) ArrayBuffer into ready-to-upload triangle meshes. */
export function parseGlb(buffer: ArrayBuffer): GlbPrimitiveMesh[] {
  if (buffer.byteLength < 20) throw new Error('GLB buffer too small');
  const dv = new DataView(buffer);
  const magic = dv.getUint32(0, true);
  const version = dv.getUint32(4, true);
  if (magic !== GLB_MAGIC || version !== 2) {
    throw new Error(`Invalid GLB header (magic=0x${magic.toString(16)}, version=${version})`);
  }

  let offset = 12;
  let json: GltfJson | null = null;
  let binView: DataView | null = null;

  while (offset + 8 <= buffer.byteLength) {
    const chunkLength = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    if (dataStart + chunkLength > buffer.byteLength) break;
    if (chunkType === CHUNK_JSON) {
      const text = new TextDecoder('utf-8').decode(new Uint8Array(buffer, dataStart, chunkLength));
      json = JSON.parse(text) as GltfJson;
    } else if (chunkType === CHUNK_BIN) {
      binView = new DataView(buffer, dataStart, chunkLength);
    }
    offset = dataStart + chunkLength;
  }

  if (!json || !binView) throw new Error('GLB missing JSON or BIN chunk');
  const meshes: GlbPrimitiveMesh[] = [];

  for (let mi = 0; mi < (json.meshes?.length ?? 0); mi += 1) {
    const m = json.meshes![mi];
    for (let pi = 0; pi < m.primitives.length; pi += 1) {
      const prim = m.primitives[pi];
      if (prim.attributes.POSITION === undefined) continue;
      const positions = readFloatAccessor(json, binView, prim.attributes.POSITION);
      const vertCount = positions.length / 3;
      const indices = prim.indices !== undefined
        ? readIndexAccessor(json, binView, prim.indices)
        : Uint32Array.from({ length: vertCount }, (_, i) => i);
      const normals = prim.attributes.NORMAL !== undefined
        ? readFloatAccessor(json, binView, prim.attributes.NORMAL)
        : computeSmoothNormals(positions, indices);
      const uvs = prim.attributes.TEXCOORD_0 !== undefined
        ? readFloatAccessor(json, binView, prim.attributes.TEXCOORD_0)
        : null;
      meshes.push({
        name: m.name ?? `mesh_${mi}_${pi}`,
        positions,
        normals,
        uvs,
        indices,
      });
    }
  }
  return meshes;
}

/** Fetches and parses a .glb URL into GPU-ready meshes. */
export async function loadGlbMeshes(url: string): Promise<GlbPrimitiveMesh[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch GLB ${url}: HTTP ${res.status}`);
  return parseGlb(await res.arrayBuffer());
}
