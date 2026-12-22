// Vehicles and riders as small rectangles, sent to the graphics card in one batch a
// frame (WebGL). Where WebGL is missing or lost, the same calls draw on a 2D canvas.
// ?gl=0 forces the 2D path, for testing.
const MAX = 16383; // rectangles a frame (4 corners each, 16-bit indices)
const parsed = new Map();
let scratch;
// Any CSS colour as little-endian RGBA bytes, premultiplied by alpha.
function rgba(color) {
  let v = parsed.get(color);
  if (v !== undefined) return v;
  let hex = color;
  if (!/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) {
    // Let the browser read hsl() and the like; it reports #rrggbb or rgba().
    scratch ||= document.createElement("canvas").getContext("2d");
    scratch.fillStyle = "#000";
    scratch.fillStyle = color;
    hex = scratch.fillStyle;
  }
  let r,
    g,
    b,
    a = 255;
  const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(
    hex,
  );
  if (m) {
    [r, g, b] = [m[1], m[2], m[3]].map(Number);
    if (m[4] !== undefined) a = Math.round(+m[4] * 255);
  } else {
    let h = hex.slice(1);
    if (h.length <= 4) h = [...h].map((d) => d + d).join("");
    [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    if (h.length === 8) a = parseInt(h.slice(6, 8), 16);
  }
  const k = a / 255;
  v =
    (Math.round(r * k) |
      (Math.round(g * k) << 8) |
      (Math.round(b * k) << 16) |
      (a << 24)) >>>
    0;
  parsed.set(color, v);
  return v;
}
function webgl(canvas) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(
    prog,
    shader(
      gl.VERTEX_SHADER,
      `attribute vec2 p; attribute vec4 c; uniform vec2 size; varying vec4 v;
       void main() { v = c; gl_Position = vec4(p.x / size.x * 2.0 - 1.0, 1.0 - p.y / size.y * 2.0, 0.0, 1.0); }`,
    ),
  );
  gl.attachShader(
    prog,
    shader(
      gl.FRAGMENT_SHADER,
      `precision mediump float; varying vec4 v; void main() { gl_FragColor = v; }`,
    ),
  );
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const size = gl.getUniformLocation(prog, "size");
  const index = new Uint16Array(MAX * 6);
  for (let i = 0, v = 0; i < MAX * 6; i += 6, v += 4)
    index.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const P = gl.getAttribLocation(prog, "p"),
    C = gl.getAttribLocation(prog, "c");
  gl.enableVertexAttribArray(P);
  gl.enableVertexAttribArray(C);
  gl.vertexAttribPointer(P, 2, gl.FLOAT, false, 12, 0);
  gl.vertexAttribPointer(C, 4, gl.UNSIGNED_BYTE, true, 12, 8);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  // Three 32-bit words a corner: x, y, packed colour.
  const data = new ArrayBuffer(MAX * 48),
    f32 = new Float32Array(data),
    u32 = new Uint32Array(data);
  let n = 0,
    w = 0,
    h = 0;
  const corner = (o, x, y, col) => {
    f32[o] = x;
    f32[o + 1] = y;
    u32[o + 2] = col;
  };
  return {
    gl: true,
    get lost() {
      return gl.isContextLost();
    },
    begin(width, height) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      w = width;
      h = height;
      n = 0;
    },
    // An axis-aligned rectangle.
    rect(x, y, rw, rh, color) {
      if (n >= MAX) return;
      const o = n++ * 12,
        col = rgba(color);
      corner(o, x, y, col);
      corner(o + 3, x + rw, y, col);
      corner(o + 6, x, y + rh, col);
      corner(o + 9, x + rw, y + rh, col);
    },
    // A rectangle in a frame turned to (cos, sin) about (x, y).
    turned(x, y, cos, sin, rx, ry, rw, rh, color) {
      if (n >= MAX) return;
      const o = n++ * 12,
        col = rgba(color);
      const at = (k, a, b) =>
        corner(o + k, x + a * cos - b * sin, y + a * sin + b * cos, col);
      at(0, rx, ry);
      at(3, rx + rw, ry);
      at(6, rx, ry + rh);
      at(9, rx + rw, ry + rh);
    },
    end() {
      gl.viewport(0, 0, w, h);
      gl.uniform2f(size, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!n) return;
      gl.bufferData(gl.ARRAY_BUFFER, f32.subarray(0, n * 12), gl.STREAM_DRAW);
      gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, 0);
    },
  };
}
// Also used on its own (with a context and its pixel ratio) to draw the same
// things into a saved picture.
export function flat(canvas, ratio = 1) {
  const c = canvas.getContext ? canvas.getContext("2d") : canvas;
  let fill = "";
  const style = (color) => {
    if (color !== fill) c.fillStyle = fill = color;
  };
  return {
    gl: false,
    lost: false,
    begin(width, height) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        fill = "";
      }
      c.clearRect(0, 0, width, height);
    },
    rect(x, y, rw, rh, color) {
      style(color);
      c.fillRect(x, y, rw, rh);
    },
    turned(x, y, cos, sin, rx, ry, rw, rh, color) {
      style(color);
      const k = ratio;
      c.setTransform(cos * k, sin * k, -sin * k, cos * k, x * k, y * k);
      c.fillRect(rx, ry, rw, rh);
      c.setTransform(k, 0, 0, k, 0, 0);
    },
    end() {},
  };
}
// A canvas laid over the map for moving things. Rebuilds itself as 2D if the
// graphics card drops the WebGL context.
export function sprites(after) {
  let canvas, painter;
  function make(useGl) {
    const old = canvas;
    canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;pointer-events:none";
    if (old) old.replaceWith(canvas);
    else after.after(canvas);
    painter = (useGl && webgl(canvas)) || flat(canvas);
    if (painter.gl)
      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        make(false);
      });
  }
  make(new URLSearchParams(location.search).get("gl") !== "0");
  return {
    get gl() {
      return painter.gl;
    },
    get canvas() {
      return canvas;
    },
    begin: (w, h) => painter.begin(w, h),
    rect: (x, y, w, h, color) => painter.rect(x, y, w, h, color),
    turned: (x, y, cos, sin, rx, ry, w, h, color) =>
      painter.turned(x, y, cos, sin, rx, ry, w, h, color),
    end: () => painter.end(),
  };
}
