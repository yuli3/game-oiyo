/**
 * Zero-copy WebAssembly linear memory view manager for OIYO Rust/C++ WASM engines.
 *
 * TypedArray views over `WebAssembly.Memory.buffer` become detached if WASM ever calls
 * `memory.grow()`. `WasmMemoryViews` tracks the underlying `ArrayBuffer` reference and
 * lazily refreshes registered views only when the buffer changes.
 */

export type TypedArrayCtor<T extends ArrayBufferView> = new (
  buffer: ArrayBufferLike,
  byteOffset: number,
  length: number,
) => T;

export interface MemoryLike {
  readonly buffer: ArrayBufferLike;
}

export class WasmMemoryViews {
  private lastBuffer: ArrayBufferLike | null = null;
  private readonly cache = new Map<string, ArrayBufferView>();

  constructor(private readonly memory: MemoryLike) {}

  private sync(): ArrayBufferLike {
    const current = this.memory.buffer;
    if (current !== this.lastBuffer) {
      this.lastBuffer = current;
      this.cache.clear();
    }
    return current;
  }

  private getView<T extends ArrayBufferView>(
    key: string,
    Ctor: TypedArrayCtor<T>,
    byteOffset: number,
    length: number,
  ): T {
    const buffer = this.sync();
    const cached = this.cache.get(key) as T | undefined;
    if (cached && cached.byteOffset === byteOffset && cached.byteLength === length * (cached as unknown as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT) {
      return cached;
    }
    const view = new Ctor(buffer, byteOffset, length);
    this.cache.set(key, view);
    return view;
  }

  float32(key: string, byteOffset: number, length: number): Float32Array {
    return this.getView(key, Float32Array, byteOffset, length);
  }

  float64(key: string, byteOffset: number, length: number): Float64Array {
    return this.getView(key, Float64Array, byteOffset, length);
  }

  int32(key: string, byteOffset: number, length: number): Int32Array {
    return this.getView(key, Int32Array, byteOffset, length);
  }

  uint8(key: string, byteOffset: number, length: number): Uint8Array {
    return this.getView(key, Uint8Array, byteOffset, length);
  }

  /** Number of currently cached views (resets to 0 after memory.grow()). */
  get cachedViewCount(): number {
    this.sync();
    return this.cache.size;
  }
}
