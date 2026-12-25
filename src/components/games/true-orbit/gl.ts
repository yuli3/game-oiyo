/**
 * The thin table of WebGL2 calls behind the True Orbit core. The C++ side decides what to draw and in what order; this
 * file only turns its small integer handles into WebGL objects. Slot and target numbers match wasm/true-orbit/cpp/scene.cpp.
 */

export const SLOT = {
  relief: 20,
  cloud: 40,
  night: 41,
  milky: 42,
  hdr: 45,
  bloom: 46,
  shadow: 52,
} as const;
const BLOOM_LEVELS = 5;
const SHADOW_SIZE = 1024;

export type Wasm = WebAssembly.Exports & { memory: WebAssembly.Memory };

export interface Bridge {
  gl: WebGL2RenderingContext;
  imports: Record<string, (...a: number[]) => number | void>;
  bind(memory: WebAssembly.Memory): void;
  resize(w: number, h: number): void;
  image(slot: number, source: TexImageSource, opts?: { linear?: boolean }): void;
  /** Resolves once every program has linked, without blocking where the browser can compile in the background. */
  ready(): Promise<void>;
  dispose(): void;
}

export function makeBridge(canvas: HTMLCanvasElement): Bridge | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const mostAniso = aniso ? Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
  const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;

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
  const uniforms: (WebGLUniformLocation | null)[] = [];
  const buffers: WebGLBuffer[] = [];
  const vaos: WebGLVertexArrayObject[] = [];
  const textures: (WebGLTexture | undefined)[] = [];
  const targets: { fb: WebGLFramebuffer; w: number; h: number }[] = [];
  const renderbuffers: WebGLRenderbuffer[] = [];
  let screenW = 1;
  let screenH = 1;

  // What a map reads as before its file arrives: grey ground, no slope, and no clouds, city lights or sky.
  const flat = (...rgba: number[]) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
    return t;
  };
  const [ground, level, nothing] = [flat(22, 26, 32, 255), flat(128, 128, 255, 255), flat(0, 0, 0, 0)];
  const blank = (slot: number) => (slot < SLOT.relief ? ground : slot < SLOT.cloud ? level : nothing);

  const texture = (slot: number) => {
    let t = textures[slot];
    if (!t) textures[slot] = t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    return t;
  };
  const sampling = (min: number, mag: number, wrapS: number, wrapT: number) => {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
  };

  function target(id: number, slot: number, w: number, h: number, depth: boolean) {
    const t = texture(slot);
    if (half) gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA16F, w, h, 0, gl!.RGBA, gl!.HALF_FLOAT, null);
    else gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, w, h, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
    sampling(gl!.LINEAR, gl!.LINEAR, gl!.CLAMP_TO_EDGE, gl!.CLAMP_TO_EDGE);
    const old = targets[id];
    const fb = old?.fb ?? gl!.createFramebuffer()!;
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, fb);
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, t, 0);
    if (depth) {
      const rb = renderbuffers[id] ?? (renderbuffers[id] = gl!.createRenderbuffer()!);
      gl!.bindRenderbuffer(gl!.RENDERBUFFER, rb);
      gl!.renderbufferStorage(gl!.RENDERBUFFER, gl!.DEPTH_COMPONENT32F, w, h);
      gl!.framebufferRenderbuffer(gl!.FRAMEBUFFER, gl!.DEPTH_ATTACHMENT, gl!.RENDERBUFFER, rb);
    }
    targets[id] = { fb, w, h };
  }

  function shadowTarget() {
    const t = texture(SLOT.shadow);
    gl!.texImage2D(
      gl!.TEXTURE_2D, 0, gl!.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl!.DEPTH_COMPONENT, gl!.UNSIGNED_INT, null,
    );
    sampling(gl!.LINEAR, gl!.LINEAR, gl!.CLAMP_TO_EDGE, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_COMPARE_MODE, gl!.COMPARE_REF_TO_TEXTURE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_COMPARE_FUNC, gl!.LEQUAL);
    const fb = gl!.createFramebuffer()!;
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, fb);
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.DEPTH_ATTACHMENT, gl!.TEXTURE_2D, t, 0);
    gl!.drawBuffers([gl!.NONE]);
    gl!.readBuffer(gl!.NONE);
    targets[8] = { fb, w: SHADOW_SIZE, h: SHADOW_SIZE };
  }
  shadowTarget();

  // Uniform state can outlive a program switch, so only repeated binds are skipped.
  let bound = -1;

  const imports: Bridge['imports'] = {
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
    gl_use(p) {
      if (p !== bound) gl.useProgram(programs[p]);
      bound = p;
    },
    gl_loc(p, name) {
      const l = gl.getUniformLocation(programs[p], text(name));
      return l ? uniforms.push(l) - 1 : -1;
    },
    gl_u1i(l, v) {
      if (l >= 0) gl.uniform1i(uniforms[l], v);
    },
    gl_u1f(l, x) {
      if (l >= 0) gl.uniform1f(uniforms[l], x);
    },
    gl_u2f(l, x, y) {
      if (l >= 0) gl.uniform2f(uniforms[l], x, y);
    },
    gl_u3f(l, x, y, z) {
      if (l >= 0) gl.uniform3f(uniforms[l], x, y, z);
    },
    gl_u4f(l, x, y, z, w) {
      if (l >= 0) gl.uniform4f(uniforms[l], x, y, z, w);
    },
    gl_u3fv(l, p, n) {
      if (l >= 0) gl.uniform3fv(uniforms[l], new Float32Array(memory.buffer, p, n * 3));
    },
    gl_u4fv(l, p, n) {
      if (l >= 0) gl.uniform4fv(uniforms[l], new Float32Array(memory.buffer, p, n * 4));
    },
    gl_mat4(l, p) {
      if (l >= 0) gl.uniformMatrix4fv(uniforms[l], false, new Float32Array(memory.buffer, p, 16));
    },
    gl_buffer() {
      return buffers.push(gl.createBuffer()!);
    },
    gl_buffer_data(b, type, p, n, usage) {
      gl.bindBuffer(type, buffers[b - 1]);
      if (p) gl.bufferData(type, heap().subarray(p, p + n), usage);
      else gl.bufferData(type, n, usage);
    },
    gl_buffer_sub(b, offset, p, n) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[b - 1]);
      gl.bufferSubData(gl.ARRAY_BUFFER, offset, heap().subarray(p, p + n));
    },
    gl_vao() {
      return vaos.push(gl.createVertexArray()!);
    },
    gl_bind_vao(v) {
      gl.bindVertexArray(v ? vaos[v - 1] : null);
    },
    gl_attrib(b, loc, size, stride, offset) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[b - 1]);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
    },
    gl_index(b) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[b - 1]);
    },
    gl_draw(mode, first, count) {
      gl.drawArrays(mode, first, count);
    },
    gl_draw_index(mode, count) {
      gl.drawElements(mode, count, gl.UNSIGNED_SHORT, 0);
    },
    gl_tex(unit, slot) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, textures[slot] ?? blank(slot));
    },
    gl_tex_data(slot, w, h, _channels, p) {
      texture(slot);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, heap().subarray(p, p + w * h * 4));
      gl.generateMipmap(gl.TEXTURE_2D);
      const wrap = h > 1 ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      sampling(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, wrap, wrap);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, mostAniso);
    },
    gl_target(id) {
      const t = targets[id];
      gl.bindFramebuffer(gl.FRAMEBUFFER, id ? t.fb : null);
      gl.viewport(0, 0, id ? t.w : screenW, id ? t.h : screenH);
    },
    gl_clear(color, depth) {
      if (depth) gl.depthMask(true);
      gl.clearColor(0, 0, 0, 1);
      gl.clear((color ? gl.COLOR_BUFFER_BIT : 0) | (depth ? gl.DEPTH_BUFFER_BIT : 0));
    },
    gl_depth(test, write) {
      if (test) gl.enable(gl.DEPTH_TEST);
      else gl.disable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(!!write);
    },
    gl_blend(mode) {
      if (!mode) return gl.disable(gl.BLEND);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, mode === 1 ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
    },
    gl_cull(on) {
      if (on) gl.enable(gl.CULL_FACE);
      else gl.disable(gl.CULL_FACE);
    },
  };

  return {
    gl,
    imports,
    bind(m) {
      memory = m;
    },
    resize(w, h) {
      canvas.width = screenW = w;
      canvas.height = screenH = h;
      target(1, SLOT.hdr, w, h, true);
      for (let i = 0; i < BLOOM_LEVELS; i++)
        target(2 + i, SLOT.bloom + i, Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)), false);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    image(slot, source, opts) {
      let src = source;
      const w = (source as ImageBitmap).width;
      const h = (source as ImageBitmap).height;
      if (w > maxSize) {
        const c = document.createElement('canvas');
        c.width = maxSize;
        c.height = Math.round((h * maxSize) / w);
        c.getContext('2d')!.drawImage(source as CanvasImageSource, 0, 0, c.width, c.height);
        src = c;
      }
      texture(slot);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      // Colour maps are stored for screens; light is added up in linear, so let the sampler undo the curve.
      gl.texImage2D(gl.TEXTURE_2D, 0, opts?.linear ? gl.RGBA : gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.generateMipmap(gl.TEXTURE_2D);
      sampling(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, mostAniso);
    },
    async ready() {
      if (parallel) {
        const left = () => shaders.some(([p]) => !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR));
        while (!gl.isContextLost() && left()) await new Promise((r) => setTimeout(r, 16));
      }
      for (const [p, a, b] of shaders) {
        if (!gl.isContextLost() && !gl.getProgramParameter(p, gl.LINK_STATUS))
          throw new Error(
            `shader: ${gl.getShaderInfoLog(a) || ''} ${gl.getShaderInfoLog(b) || ''} ${gl.getProgramInfoLog(p) || ''}`,
          );
        gl.deleteShader(a);
        gl.deleteShader(b);
      }
      shaders.length = 0;
    },
    dispose() {
      for (const t of [...textures, ground, level, nothing]) if (t) gl.deleteTexture(t);
      for (const b of buffers) gl.deleteBuffer(b);
      for (const v of vaos) gl.deleteVertexArray(v);
      for (const p of programs) gl.deleteProgram(p);
      for (const t of targets) if (t) gl.deleteFramebuffer(t.fb);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
