// A stand-in browser for running the 3D arena in Node (tools/scene-cost.mjs and
// tests/stage.test.mjs). WebGL calls do nothing; three.js still walks the
// scene, builds programs and issues every draw, so renderer.info counts draw
// calls and triangles exactly as a browser would. Nothing here measures speed.

const GL_NAMES = [
  'MAX_TEXTURE_SIZE', 'MAX_CUBE_MAP_TEXTURE_SIZE', 'MAX_VERTEX_ATTRIBS', 'MAX_VERTEX_UNIFORM_VECTORS', 'MAX_VARYING_VECTORS',
  'MAX_FRAGMENT_UNIFORM_VECTORS', 'MAX_TEXTURE_IMAGE_UNITS', 'MAX_VERTEX_TEXTURE_IMAGE_UNITS', 'MAX_COMBINED_TEXTURE_IMAGE_UNITS',
  'MAX_SAMPLES', 'VERSION', 'SHADING_LANGUAGE_VERSION', 'SCISSOR_BOX', 'VIEWPORT', 'MAX_RENDERBUFFER_SIZE', 'MAX_3D_TEXTURE_SIZE',
  'MAX_ARRAY_TEXTURE_LAYERS', 'MAX_DRAW_BUFFERS', 'MAX_COLOR_ATTACHMENTS', 'MAX_UNIFORM_BLOCK_SIZE', 'MAX_VERTEX_UNIFORM_BLOCKS',
  'MAX_FRAGMENT_UNIFORM_BLOCKS', 'MAX_COMBINED_UNIFORM_BLOCKS', 'MAX_UNIFORM_BUFFER_BINDINGS', 'MAX_TEXTURE_MAX_ANISOTROPY_EXT',
  'UNIFORM_BUFFER_OFFSET_ALIGNMENT', 'MAX_VIEWPORT_DIMS', 'ALIASED_LINE_WIDTH_RANGE', 'RENDERER', 'VENDOR',
];
const PARAMS = {
  MAX_TEXTURE_SIZE: 8192, MAX_CUBE_MAP_TEXTURE_SIZE: 8192, MAX_VERTEX_ATTRIBS: 16, MAX_VERTEX_UNIFORM_VECTORS: 1024, MAX_VARYING_VECTORS: 30,
  MAX_FRAGMENT_UNIFORM_VECTORS: 1024, MAX_TEXTURE_IMAGE_UNITS: 16, MAX_VERTEX_TEXTURE_IMAGE_UNITS: 16, MAX_COMBINED_TEXTURE_IMAGE_UNITS: 32,
  MAX_SAMPLES: 4, VERSION: 'WebGL 2.0', SHADING_LANGUAGE_VERSION: 'WebGL GLSL ES 3.00', MAX_RENDERBUFFER_SIZE: 8192, MAX_3D_TEXTURE_SIZE: 2048,
  MAX_ARRAY_TEXTURE_LAYERS: 2048, MAX_DRAW_BUFFERS: 8, MAX_COLOR_ATTACHMENTS: 8, MAX_UNIFORM_BLOCK_SIZE: 65536, MAX_VERTEX_UNIFORM_BLOCKS: 12,
  MAX_FRAGMENT_UNIFORM_BLOCKS: 12, MAX_COMBINED_UNIFORM_BLOCKS: 24, MAX_UNIFORM_BUFFER_BINDINGS: 24, MAX_TEXTURE_MAX_ANISOTROPY_EXT: 16,
  UNIFORM_BUFFER_OFFSET_ALIGNMENT: 256, RENDERER: 'headless', VENDOR: 'headless',
};

export function makeGL(canvas) {
  const codes = new Map(), names = new Map();
  let next = 0x9000;
  const code = name => { if (!codes.has(name)) { codes.set(name, next); names.set(next, name); next += 1; } return codes.get(name); };
  for (const name of GL_NAMES) code(name);
  const viewport = new Int32Array([0, 0, 300, 150]);
  const handle = kind => ({ kind });
  const fixed = {
    canvas,
    drawingBufferWidth: 300, drawingBufferHeight: 150,
    getParameter(value) {
      const name = names.get(value);
      if (name === 'SCISSOR_BOX' || name === 'VIEWPORT') return viewport;
      if (name === 'MAX_VIEWPORT_DIMS') return new Int32Array([8192, 8192]);
      if (name === 'ALIASED_LINE_WIDTH_RANGE') return new Float32Array([1, 1]);
      return name in PARAMS ? PARAMS[name] : 0;
    },
    getExtension: () => ({}),
    getSupportedExtensions: () => ['EXT_color_buffer_float', 'OES_texture_float_linear', 'EXT_texture_filter_anisotropic', 'KHR_parallel_shader_compile'],
    getContextAttributes: () => ({ alpha: true, antialias: false, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false }),
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    isContextLost: () => false,
    createBuffer: () => handle('buffer'), createTexture: () => handle('texture'), createFramebuffer: () => handle('framebuffer'),
    createRenderbuffer: () => handle('renderbuffer'), createVertexArray: () => handle('vao'), createProgram: () => handle('program'),
    createShader: () => handle('shader'), createQuery: () => handle('query'),
    getShaderParameter: () => true, getProgramParameter: (program, value) => (value === code('ACTIVE_UNIFORMS') || value === code('ACTIVE_ATTRIBUTES') ? 0 : true),
    getShaderInfoLog: () => '', getProgramInfoLog: () => '', getShaderSource: () => '',
    getUniformLocation: () => handle('uniform'), getAttribLocation: () => -1, getUniformBlockIndex: () => 0,
    checkFramebufferStatus: () => code('FRAMEBUFFER_COMPLETE'), getError: () => 0,
    calls: { draw: 0, upload: 0 },
  };
  fixed.drawArrays = fixed.drawElements = fixed.drawArraysInstanced = fixed.drawElementsInstanced = () => { fixed.calls.draw += 1; };
  fixed.texImage2D = fixed.texSubImage2D = fixed.texImage3D = fixed.texStorage2D = () => { fixed.calls.upload += 1; };
  return new Proxy(fixed, {
    get(target, key) {
      if (key in target) return target[key];
      if (typeof key === 'string' && /^[A-Z0-9_]+$/.test(key)) return code(key);
      return () => undefined;
    },
  });
}

function make2d(canvas) {
  return new Proxy({ canvas }, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'measureText') return text => ({ width: String(text).length * 18 });
      if (key === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      if (key === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      return () => ({ addColorStop() {} });
    },
    set(target, key, value) { target[key] = value; return true; },
  });
}

export const created = { canvas: 0 };
class FakeElement {
  constructor(tag) { if (String(tag).toLowerCase() === 'canvas') created.canvas += 1; this.tagName = String(tag).toUpperCase(); this.style = { setProperty() {} }; this.dataset = {}; this.children = []; this.width = 300; this.height = 150; }
  addEventListener() {} removeEventListener() {} setAttribute() {} appendChild(child) { this.children.push(child); return child; }
  querySelectorAll() { return []; } querySelector() { return null; } closest() { return null; }
  getContext(type) {
    if (type === '2d') return (this.ctx2d ||= make2d(this));
    return (this.gl ||= makeGL(this));
  }
  toDataURL() { return 'data:image/png;base64,'; }
  getBoundingClientRect() { const r = this.rect || { width: this.width, height: this.height }; return { left: 0, top: 0, right: r.width, bottom: r.height, x: 0, y: 0, width: r.width, height: r.height }; }
}

// Installs window-like globals and returns a driver for frames. Call before
// importing arena/stage.mjs. Texture uniforms are never bound (the fake
// program reports no uniforms), so count canvases made, not uploads.
export function installHeadless({ width = 390, height = 844, ratio = 3 } = {}) {
  const frames = [];
  const doc = {
    hidden: false,
    head: new FakeElement('head'), documentElement: new FakeElement('html'), body: new FakeElement('body'),
    createElement: tag => new FakeElement(tag),
    createElementNS: (ns, tag) => new FakeElement(tag),
    getElementById: () => null, querySelectorAll: () => [], querySelector: () => null,
    addEventListener() {}, removeEventListener() {},
  };
  globalThis.document = doc;
  globalThis.devicePixelRatio = ratio;
  globalThis.self ||= globalThis;
  globalThis.requestAnimationFrame = fn => { frames.push(fn); return frames.length; };
  globalThis.cancelAnimationFrame = () => {};
  const canvas = new FakeElement('canvas');
  canvas.rect = { width, height };
  canvas.parentElement = new FakeElement('div');
  let now = performance.now();
  return {
    canvas,
    document: doc,
    // Run one animation frame, dt milliseconds after the last.
    frame(dt = 1000 / 60) {
      now += dt;
      const queued = frames.splice(0);
      for (const fn of queued) fn(now);
      return queued.length;
    },
    get gl() { return canvas.gl; },
  };
}
