/**
 * The thin table of WebGL2 calls behind the Biathlon core (wasm/biathlon). The C++ side decides what to draw and in what
 * order; this file only turns its small integer handles into WebGL objects.
 */
const PORTRAIT_SLOT = 2;
const SHADOW_SLOT = 3;

export interface Core {
  memory: WebAssembly.Memory;
  __wasm_call_ctors(): void;
  scene_init(): void;
  scene_ready(): void;
  scene_open(): void;
  stage_open(stage: number, seed: number): number;
  stage_try(seed: number, cap: number, calm: number, aim: number, lag: number, spray: number): number;
  hud_ptr(): number;
  push(on: number): void;
  shoot(): number;
  tick(dt: number): number;
  render(w: number, h: number, dt: number, still: number): void;
}

export interface Bridge {
  imports: Record<string, (...a: number[]) => number | void>;
  bind(memory: WebAssembly.Memory): void;
  /** Resolves once every program has linked, without blocking where the browser can compile in the background. */
  ready(): Promise<void>;
  dispose(): void;
}

/** `light` asks the phone for less graphics memory: a smaller shadow map and no smoothing of edges. */
export function makeBridge(canvas: HTMLCanvasElement, light = false): Bridge | null {
  const SHADOW_SIZE = light ? 1024 : 2048;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: !light, powerPreference: light ? 'default' : 'high-performance' });
  if (!gl) return null;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const parallel = gl.getExtension('KHR_parallel_shader_compile');

  let bytes = new Uint8Array();
  let memory: WebAssembly.Memory;
  const heap = () => (bytes.buffer === memory.buffer ? bytes : (bytes = new Uint8Array(memory.buffer)));
  const decoder = new TextDecoder();
  const text = (p: number) => {
    const h = heap();
    let e = p;
    while (h[e]) e++;
    return decoder.decode(h.subarray(p, e));
  };

  const programs: WebGLProgram[] = [];
  const shaders: [WebGLProgram, WebGLShader, WebGLShader][] = [];
  const uniforms: WebGLUniformLocation[] = [];
  const buffers: WebGLBuffer[] = [];
  const vaos: WebGLVertexArrayObject[] = [];
  const textures: WebGLTexture[] = [];
  const targets: { fb: WebGLFramebuffer; w: number; h: number }[] = [];
  let depthBuffer: WebGLRenderbuffer | null = null;

  const texture = (slot: number) => {
    textures[slot] ??= gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[slot]);
  };
  const sampling = (min: number, mag: number) => {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  const frame = (id: number, w: number, h: number) => {
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    targets[id] = { fb, w, h };
  };

  texture(SHADOW_SLOT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  sampling(gl.LINEAR, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  frame(1, SHADOW_SIZE, SHADOW_SIZE);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, textures[SHADOW_SLOT], 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);

  texture(PORTRAIT_SLOT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  sampling(gl.LINEAR, gl.LINEAR);
  frame(2, 512, 512);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures[PORTRAIT_SLOT], 0);
  depthBuffer = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depthBuffer);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, 512, 512);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthBuffer);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  // One texture before the real one arrives, so that a sampler is never left empty.
  texture(0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));

  const toggle = (what: number, on: number) => (on ? gl.enable(what) : gl.disable(what));
  const floats = (p: number, n: number) => new Float32Array(memory.buffer, p, n);

  const imports: Bridge['imports'] = {
    js_log: Math.log,
    js_exp: Math.exp,
    gl_program(vs, fs) {
      const p = gl.createProgram()!;
      const make = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
        return s;
      };
      const a = make(gl.VERTEX_SHADER, text(vs));
      const b = make(gl.FRAGMENT_SHADER, text(fs));
      gl.linkProgram(p);
      shaders.push([p, a, b]);
      return programs.push(p) - 1;
    },
    gl_use: (p) => gl.useProgram(programs[p]),
    gl_loc(p, name) {
      // The first question about a program waits for it to link, so the core only asks after ready().
      if (shaders.length) return -1;
      const l = gl.getUniformLocation(programs[p], text(name));
      return l ? uniforms.push(l) - 1 : -1;
    },
    gl_u1i: (l, v) => void (l >= 0 && gl.uniform1i(uniforms[l], v)),
    gl_u1f: (l, x) => void (l >= 0 && gl.uniform1f(uniforms[l], x)),
    gl_u2f: (l, x, y) => void (l >= 0 && gl.uniform2f(uniforms[l], x, y)),
    gl_u3f: (l, x, y, z) => void (l >= 0 && gl.uniform3f(uniforms[l], x, y, z)),
    gl_u4f: (l, x, y, z, w) => void (l >= 0 && gl.uniform4f(uniforms[l], x, y, z, w)),
    gl_u4fv: (l, p, n) => void (l >= 0 && gl.uniform4fv(uniforms[l], floats(p, n * 4))),
    gl_mat4: (l, p) => void (l >= 0 && gl.uniformMatrix4fv(uniforms[l], false, floats(p, 16))),
    gl_buffer: () => buffers.push(gl.createBuffer()!),
    gl_buffer_data(b, type, p, n, usage) {
      gl.bindBuffer(type, buffers[b - 1]);
      if (p) gl.bufferData(type, heap().subarray(p, p + n), usage);
      else gl.bufferData(type, n, usage);
    },
    gl_vao: () => vaos.push(gl.createVertexArray()!),
    gl_bind_vao: (v) => gl.bindVertexArray(v ? vaos[v - 1] : null),
    gl_attrib(b, loc, size, stride, offset, divisor) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[b - 1]);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(loc, divisor);
    },
    gl_index: (b) => gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[b - 1]),
    gl_draw: (mode, first, count) => gl.drawArrays(mode, first, count),
    gl_draw_index(mode, count, copies) {
      if (copies === 1) gl.drawElements(mode, count, gl.UNSIGNED_SHORT, 0);
      else gl.drawElementsInstanced(mode, count, gl.UNSIGNED_SHORT, 0, copies);
    },
    gl_tex(unit, slot) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, textures[slot] ?? textures[0]);
    },
    gl_tex_data(slot, w, h, p) {
      texture(slot);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, heap().subarray(p, p + w * h * 4));
      gl.generateMipmap(gl.TEXTURE_2D);
      sampling(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    },
    gl_mips(slot) {
      texture(slot);
      gl.generateMipmap(gl.TEXTURE_2D);
      sampling(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
    },
    gl_target(id) {
      const t = targets[id];
      // A texture must not be read while it is being drawn into.
      if (id === 1) {
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, null);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, id ? t.fb : null);
      gl.viewport(0, 0, id ? t.w : gl.drawingBufferWidth, id ? t.h : gl.drawingBufferHeight);
    },
    gl_clear(r, g, b, a) {
      gl.depthMask(true);
      gl.clearColor(r, g, b, a);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    gl_state(test, write, blend, cull, cover) {
      toggle(gl.DEPTH_TEST, test);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(!!write);
      toggle(gl.BLEND, blend);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      toggle(gl.CULL_FACE, cull);
      toggle(gl.SAMPLE_ALPHA_TO_COVERAGE, cover);
    },
  };

  return {
    imports,
    bind(m) {
      memory = m;
    },
    async ready() {
      if (parallel) {
        const left = () => shaders.some(([p]) => !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR));
        while (!gl.isContextLost() && left()) await new Promise((r) => setTimeout(r, 16));
      }
      for (const [p, a, b] of shaders) {
        if (!gl.isContextLost() && !gl.getProgramParameter(p, gl.LINK_STATUS))
          throw new Error(`shader: ${gl.getShaderInfoLog(a) || ''} ${gl.getShaderInfoLog(b) || ''} ${gl.getProgramInfoLog(p) || ''}`);
        gl.deleteShader(a);
        gl.deleteShader(b);
      }
      shaders.length = 0;
    },
    dispose() {
      for (const t of textures) if (t) gl.deleteTexture(t);
      for (const b of buffers) gl.deleteBuffer(b);
      for (const v of vaos) gl.deleteVertexArray(v);
      for (const p of programs) gl.deleteProgram(p);
      for (const t of targets) if (t) gl.deleteFramebuffer(t.fb);
      gl.deleteRenderbuffer(depthBuffer);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

export async function loadCore(canvas: HTMLCanvasElement, light = false, url = '/games/biathlon/core.wasm'): Promise<{ core: Core; bridge: Bridge }> {
  const bridge = makeBridge(canvas, light);
  if (!bridge) throw new Error('webgl2');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`core ${res.status}`);
  const { instance } = await WebAssembly.instantiate(await res.arrayBuffer(), { env: bridge.imports });
  const core = instance.exports as unknown as Core;
  bridge.bind(core.memory);
  core.__wasm_call_ctors();
  core.scene_init();
  await bridge.ready();
  core.scene_ready();
  return { core, bridge };
}
