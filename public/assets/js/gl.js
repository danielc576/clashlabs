/*
 * Toy3D: a tiny WebGL2 renderer built for ClashLabs' vinyl-toy look.
 *   • Scene graph of Nodes (position / Euler rotation Y·X·Z / scale), batched automatically:
 *     every node that shares a geometry + material is drawn in one instanced call (crowds are cheap).
 *   • Wrap-lit glossy shading, hemisphere ambient, Fresnel rim light, soft PCF shadow map, fog, ACES tone map.
 *   • Geometry is generated in code (superellipsoids, cylinders, cones, tori): zero model files.
 */

// ------------------------------------------------------------------ colour
export function lin(hex) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.pow(v / 255, 2.2);
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}
export function mixc(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
export function shade(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }

// ------------------------------------------------------------------ materials
export const MAT = { vinyl: 0, cloth: 1, metal: 2, unlit: 3, ground: 4, blob: 5, glow: 6, eye: 7 };
//            spec  shininess rim   mode(0 lit, 1 unlit, 2 blob, 3 glow)
const MATP = [
  [0.55, 48, 0.42, 0],
  [0.10, 10, 0.30, 0],
  [1.30, 90, 0.70, 0],
  [0, 1, 0, 1],
  [0.06, 12, 0.0, 0],
  [0, 1, 0, 2],
  [0, 1, 0, 3],
  [1.6, 160, 0.1, 0]
];
const TRANSPARENT = (m) => m === MAT.blob || m === MAT.glow;

// ------------------------------------------------------------------ geometry (CPU side, shared by every engine)
let GEO_ID = 1;
const GEO_CACHE = new Map();
function makeGeo(key, pos, nor, idx) {
  const g = { id: GEO_ID++, key, pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint16Array(idx) };
  GEO_CACHE.set(key, g);
  return g;
}
const sgnpow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

/** Superellipsoid of radius 1: e = 1 is a sphere, e → 0.2 a rounded box. */
export function blob(e1 = 1, e2 = 1, su = 28, sv = 18) {
  const key = `blob:${e1}:${e2}:${su}:${sv}`;
  if (GEO_CACHE.has(key)) return GEO_CACHE.get(key);
  const pos = [], nor = [], idx = [];
  for (let j = 0; j <= sv; j++) {
    const v = -Math.PI / 2 + (Math.PI * j) / sv;
    const cv = Math.cos(v), sn = Math.sin(v);
    for (let i = 0; i < su; i++) {
      const u = -Math.PI + (2 * Math.PI * i) / su;
      const cu = Math.cos(u), s2 = Math.sin(u);
      pos.push(sgnpow(cv, e1) * sgnpow(cu, e2), sgnpow(sn, e1), sgnpow(cv, e1) * sgnpow(s2, e2));
      let nx = sgnpow(cv, 2 - e1) * sgnpow(cu, 2 - e2), ny = sgnpow(sn, 2 - e1), nz = sgnpow(cv, 2 - e1) * sgnpow(s2, 2 - e2);
      const l = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / l, ny / l, nz / l);
    }
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
    const a = j * su + i, b = j * su + ((i + 1) % su), c = (j + 1) * su + i, d = (j + 1) * su + ((i + 1) % su);
    idx.push(a, c, b, b, c, d);
  }
  return makeGeo(key, pos, nor, idx);
}
/** Cylinder radius 1, height 1, centred (y −0.5..0.5). `top` < 1 tapers it; top = 0 is a cone. */
export function cyl(top = 1, seg = 24, caps = true) {
  const key = `cyl:${top}:${seg}:${caps}`;
  if (GEO_CACHE.has(key)) return GEO_CACHE.get(key);
  const pos = [], nor = [], idx = [];
  const slope = 1 - top; // dr/dy for the normal
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const l = Math.hypot(1, slope);
    pos.push(c, -0.5, s, c * top, 0.5, s * top);
    nor.push(c / l, slope / l, s / l, c / l, slope / l, s / l);
  }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  if (caps) {
    for (const [y, r, ny] of [[-0.5, 1, -1], [0.5, top, 1]]) {
      if (r <= 0) continue;
      const base = pos.length / 3;
      pos.push(0, y, 0); nor.push(0, ny, 0);
      for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); nor.push(0, ny, 0); }
      for (let i = 0; i < seg; i++) idx.push(base, base + 1 + i, base + 2 + i);
    }
  }
  return makeGeo(key, pos, nor, idx);
}
/** Torus in the XZ plane: ring radius 1, tube radius r. */
export function torus(r = 0.12, seg = 40, tube = 12) {
  const key = `torus:${r}:${seg}:${tube}`;
  if (GEO_CACHE.has(key)) return GEO_CACHE.get(key);
  const pos = [], nor = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const u = (i / seg) * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u);
    for (let j = 0; j <= tube; j++) {
      const v = (j / tube) * Math.PI * 2, cv = Math.cos(v), sv = Math.sin(v);
      pos.push((1 + r * cv) * cu, r * sv, (1 + r * cv) * su);
      nor.push(cv * cu, sv, cv * su);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) {
    const a = i * (tube + 1) + j, b = a + tube + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return makeGeo(key, pos, nor, idx);
}
/** Flat disc radius 1 facing +Y (floors, shadow blobs, glows). */
export function disc(seg = 48) {
  const key = `disc:${seg}`;
  if (GEO_CACHE.has(key)) return GEO_CACHE.get(key);
  const pos = [0, 0, 0], nor = [0, 1, 0], idx = [];
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(Math.cos(a), 0, Math.sin(a)); nor.push(0, 1, 0); }
  for (let i = 0; i < seg; i++) idx.push(0, i + 2, i + 1);
  return makeGeo(key, pos, nor, idx);
}
/** Camera-facing quad is not needed: glows use a disc turned toward the camera by the caller. */

// ------------------------------------------------------------------ scene graph
export class Node {
  constructor(geo = null, color = null, mat = MAT.vinyl) {
    this.geo = geo; this.color = color; this.mat = mat; this.alpha = 1;
    this.p = [0, 0, 0]; this.r = [0, 0, 0]; this.s = [1, 1, 1];
    this.children = []; this.visible = true; this.cast = true;
    this.local = new Float32Array(16); this.world = new Float32Array(16);
  }
  add(...n) { for (const c of n) if (c) this.children.push(c); return this; }
  at(x, y, z) { this.p[0] = x; this.p[1] = y; this.p[2] = z; return this; }
  rot(x, y, z) { this.r[0] = x; this.r[1] = y; this.r[2] = z; return this; }
  scl(x, y = x, z = x) { this.s[0] = x; this.s[1] = y; this.s[2] = z; return this; }
  noShadow() { this.cast = false; return this; }
  /** Never moves relative to its parent: its local matrix is computed once. */
  still() { this.fixed = true; return this; }
}

function compose(o, p, r, s) {
  const cx = Math.cos(r[0]), sx = Math.sin(r[0]), cy = Math.cos(r[1]), sy = Math.sin(r[1]), cz = Math.cos(r[2]), sz = Math.sin(r[2]);
  const m00 = cy * cz + sy * sx * sz, m01 = -cy * sz + sy * sx * cz, m02 = sy * cx;
  const m10 = cx * sz, m11 = cx * cz, m12 = -sx;
  const m20 = -sy * cz + cy * sx * sz, m21 = sy * sz + cy * sx * cz, m22 = cy * cx;
  o[0] = m00 * s[0]; o[1] = m10 * s[0]; o[2] = m20 * s[0]; o[3] = 0;
  o[4] = m01 * s[1]; o[5] = m11 * s[1]; o[6] = m21 * s[1]; o[7] = 0;
  o[8] = m02 * s[2]; o[9] = m12 * s[2]; o[10] = m22 * s[2]; o[11] = 0;
  o[12] = p[0]; o[13] = p[1]; o[14] = p[2]; o[15] = 1;
}
export function mul(o, a, b) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  for (let i = 0; i < 4; i++) {
    const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
    o[i * 4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    o[i * 4 + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    o[i * 4 + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    o[i * 4 + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
  }
  return o;
}
function perspective(o, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  o.fill(0); o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf;
  return o;
}
function ortho(o, l, r, b, t, n, f) {
  o.fill(0); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
  o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
  return o;
}
function lookAt(o, e, c, up) {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0; o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0;
  o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
  o[12] = -(xx * e[0] + xy * e[1] + xz * e[2]); o[13] = -(yx * e[0] + yy * e[1] + yz * e[2]); o[14] = -(zx * e[0] + zy * e[1] + zz * e[2]); o[15] = 1;
  return o;
}
/** World position of a node after the last render (or after updateWorld). */
export function worldPos(n) { return [n.world[12], n.world[13], n.world[14]]; }
const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export function updateWorld(n, parent = IDENT) {
  compose(n.local, n.p, n.r, n.s); mul(n.world, parent, n.local);
  for (const c of n.children) updateWorld(c, n.world);
}

// ------------------------------------------------------------------ shaders
const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor;
layout(location=2) in vec4 aM0; layout(location=3) in vec4 aM1; layout(location=4) in vec4 aM2; layout(location=5) in vec4 aM3;
layout(location=6) in vec4 aCol;
uniform mat4 uVP; uniform mat4 uLVP;
out vec3 vN; out vec3 vW; out vec4 vCol; out vec4 vL; out vec3 vLocal;
void main(){
  mat4 M = mat4(aM0,aM1,aM2,aM3);
  vec4 w = M * vec4(aPos,1.0);
  vW = w.xyz; vN = transpose(inverse(mat3(M))) * aNor; vCol = aCol; vL = uLVP * w; vLocal = aPos;
  gl_Position = uVP * w;
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec3 vW; in vec4 vCol; in vec4 vL; in vec3 vLocal;
uniform vec3 uLDir, uLCol, uSky, uGround, uCam, uFog, uRim;
uniform vec2 uFogR; uniform vec4 uMat; uniform float uExp; uniform float uShadowOn; uniform float uTexel;
uniform sampler2DShadow uShadow;
out vec4 o;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
float shadowAt(float ndl){
  if (uShadowOn < 0.5) return 1.0;
  vec3 p = vL.xyz / vL.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  float bias = mix(0.0022, 0.0006, clamp(ndl,0.0,1.0));
  float s = 0.0;
  for (int x=-1; x<=1; x++) for (int y=-1; y<=1; y++) s += texture(uShadow, vec3(p.xy + vec2(x,y)*uTexel*1.5, p.z - bias));
  return s / 9.0;
}
void main(){
  float mode = uMat.w;
  vec3 col;
  float alpha = vCol.a;
  float d = length(uCam - vW);
  float fog = smoothstep(uFogR.x, uFogR.y, d);
  if (mode > 1.5) {
    float r = length(vLocal.xz);
    float k = mode > 2.5 ? pow(max(0.0, 1.0 - r), 2.0) : smoothstep(1.0, 0.0, r);
    vec3 c = vCol.rgb;
    if (mode > 2.5) { o = vec4(pow(aces(c * k * uExp), vec3(1.0/2.2)) * (1.0 - fog), k * alpha); return; }
    o = vec4(c, k * alpha); return;
  }
  if (mode > 0.5) { col = vCol.rgb; }
  else {
    vec3 n = normalize(vN);
    vec3 v = normalize(uCam - vW);
    float ndl = dot(n, uLDir);
    float wrap = clamp((ndl + 0.45) / 1.45, 0.0, 1.0);
    float sh = shadowAt(ndl);
    vec3 amb = mix(uGround, uSky, n.y * 0.5 + 0.5);
    vec3 base = vCol.rgb;
    col = base * (amb + uLCol * wrap * mix(0.28, 1.0, sh));
    vec3 h = normalize(uLDir + v);
    float spec = pow(max(dot(n, h), 0.0), uMat.y) * uMat.x * mix(0.15, 1.0, sh);
    col += uLCol * spec * 0.6;
    float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    col += uRim * fres * uMat.z * (0.6 + 0.4 * n.y);
    if (uMat.x > 1.0) { vec3 r = reflect(-v, n); float hz = smoothstep(-0.2, 0.6, r.y); col = col * 0.55 + mix(uGround * 0.6, uSky * 1.25, hz) * base * 0.75 + uLCol * pow(max(dot(n,h),0.0), 18.0) * 0.12; }
  }
  col = mix(col, uFog, fog);
  o = vec4(pow(aces(col * uExp), vec3(1.0/2.2)), alpha);
}`;
const DVS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=2) in vec4 aM0; layout(location=3) in vec4 aM1; layout(location=4) in vec4 aM2; layout(location=5) in vec4 aM3;
uniform mat4 uLVP;
void main(){ gl_Position = uLVP * mat4(aM0,aM1,aM2,aM3) * vec4(aPos,1.0); }`;
const DFS = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(1.0); }`;
const SVS = `#version 300 es
out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.0-1.0, 0.999, 1.0); }`;
const SFS = `#version 300 es
precision highp float; in vec2 vUv; uniform vec3 uTop, uBot, uGlow; uniform vec2 uGlowAt; uniform float uAspect; out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  vec3 c = mix(uBot, uTop, smoothstep(0.0, 1.0, vUv.y));
  vec2 q = (vUv - uGlowAt) * vec2(uAspect, 1.0);
  c += uGlow * exp(-dot(q,q) * 3.2);
  vec2 g = vUv * vec2(uAspect, 1.0) * 70.0;
  float st = step(0.996, hash(floor(g))) * smoothstep(0.35, 0.9, vUv.y);
  c += vec3(st) * 0.35;
  c += (hash(vUv * 917.0) - 0.5) / 255.0;
  o = vec4(c, 1.0);
}`;

function compile(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

const STRIDE = 20; // floats per instance: mat4 + rgba

export function webglOK() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); // free the probe: browsers cap live contexts
    return !!gl;
  } catch { return false; }
}

export class Engine {
  constructor(canvas, { shadowSize = 2048, preserve = false } = {}) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: preserve, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 not available');
    this.gl = gl;
    this.shadowSize = shadowSize;
    this._init();
    this.lost = false;
    // the GPU can drop the context (driver reset, GPU switch, too many tabs): rebuild everything when it returns
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this._init(); this.lost = false; });
  }
  _init() {
    const gl = this.gl, shadowSize = this.shadowSize, canvas = this.canvas;
    this.main = compile(gl, VS, FS);
    this.depth = compile(gl, DVS, DFS);
    this.sky = compile(gl, SVS, SFS);
    this.skyVao = gl.createVertexArray();
    this.gpu = new Map(); // geo.id -> { vbo, ibo, count }
    this.batches = new Map();
    this.VP = new Float32Array(16); this.V = new Float32Array(16); this.P = new Float32Array(16);
    this.LVP = new Float32Array(16); this.LV = new Float32Array(16); this.LP = new Float32Array(16);
    this.w = canvas.width; this.h = canvas.height;
    // shadow map
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadowSize, shadowSize);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  setSize(w, h, dpr = 1) {
    const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
    const grew = this.canvas.width !== W || this.canvas.height !== H;
    if (grew) { this.canvas.width = W; this.canvas.height = H; }
    this.w = W; this.h = H; this.cssW = w; this.cssH = h;
    return grew;
  }
  _gpu(geo) {
    let g = this.gpu.get(geo.id);
    if (g) return g;
    const gl = this.gl;
    const inter = new Float32Array((geo.pos.length / 3) * 6);
    for (let i = 0, n = geo.pos.length / 3; i < n; i++) {
      inter.set(geo.pos.subarray(i * 3, i * 3 + 3), i * 6);
      inter.set(geo.nor.subarray(i * 3, i * 3 + 3), i * 6 + 3);
    }
    const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, inter, gl.STATIC_DRAW);
    const ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idx, gl.STATIC_DRAW);
    g = { vbo, ibo, count: geo.idx.length };
    this.gpu.set(geo.id, g);
    return g;
  }
  _batch(geo, mat) {
    const key = geo.id * 16 + mat;
    let b = this.batches.get(key);
    if (b) return b;
    const gl = this.gl, g = this._gpu(geo);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    const inst = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    for (let i = 0; i < 5; i++) {
      gl.enableVertexAttribArray(2 + i);
      gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(2 + i, 1);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ibo);
    gl.bindVertexArray(null);
    b = { geo, mat, g, vao, inst, data: new Float32Array(STRIDE * 16), count: 0, cast: 0, cap: 0 };
    this.batches.set(key, b);
    return b;
  }
  _collect(n, parent) {
    if (!n.visible) return;
    if (!n.fixed || !n._c) { compose(n.local, n.p, n.r, n.s); n._c = 1; }
    mul(n.world, parent, n.local);
    if (n.geo && n.color) {
      const b = this._batch(n.geo, n.mat);
      if ((b.count + 1) * STRIDE > b.data.length) { const d = new Float32Array(b.data.length * 2); d.set(b.data); b.data = d; }
      const o = b.count * STRIDE;
      b.data.set(n.world, o);
      b.data[o + 16] = n.color[0]; b.data[o + 17] = n.color[1]; b.data[o + 18] = n.color[2]; b.data[o + 19] = n.alpha;
      b.count++;
      if (!n.cast) b.noCast = true;
    }
    for (const c of n.children) this._collect(c, n.world);
  }
  /** Screen position (CSS px) of a world point after the last render; null if behind the camera. */
  project(p) {
    const m = this.VP;
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (w <= 0) return null;
    return [(x / w * 0.5 + 0.5) * this.cssW, (1 - (y / w * 0.5 + 0.5)) * this.cssH];
  }
  /**
   * env: { eye, target, fov, sky:{top,bot,glow,glowAt}, light:{dir,col}, amb:{sky,ground}, rim, fog:{col,near,far}, exposure,
   *        shadow:{center,radius} }
   */
  render(scene, env) {
    if (this.lost) return;
    const gl = this.gl;
    for (const b of this.batches.values()) { b.count = 0; b.noCast = false; }
    this._collect(scene, IDENT);
    // camera
    const aspect = this.w / this.h;
    perspective(this.P, env.fov, aspect, env.near || 0.05, env.far || 400);
    if (env.shift) { this.P[8] = -env.shift[0]; this.P[9] = -env.shift[1]; } // lens shift (NDC): frame the action clear of UI overlays
    lookAt(this.V, env.eye, env.target, [0, 1, 0]);
    mul(this.VP, this.P, this.V);
    // light
    const L = env.light.dir, sc = env.shadow;
    const shadowOn = !!sc;
    if (shadowOn) {
      const r = sc.radius;
      lookAt(this.LV, [sc.center[0] + L[0] * r * 2, sc.center[1] + L[1] * r * 2, sc.center[2] + L[2] * r * 2], sc.center, [0, 1, 0]);
      ortho(this.LP, -r, r, -r, r, 0.01, r * 4);
      mul(this.LVP, this.LP, this.LV);
    }
    // upload
    for (const b of this.batches.values()) {
      if (!b.count) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, b.inst);
      const bytes = b.count * STRIDE;
      if (b.cap < bytes) { gl.bufferData(gl.ARRAY_BUFFER, b.data.byteLength, gl.DYNAMIC_DRAW); b.cap = b.data.length; }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.data, 0, bytes);
    }
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    // shadow pass
    if (shadowOn) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.depth.p);
      gl.uniformMatrix4fv(this.depth.u.uLVP, false, this.LVP);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      for (const b of this.batches.values()) {
        if (!b.count || TRANSPARENT(b.mat) || b.mat === MAT.ground || b.mat === MAT.unlit || b.noCast) continue;
        gl.bindVertexArray(b.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, b.g.count, gl.UNSIGNED_SHORT, 0, b.count);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // sky
    const s = env.sky;
    gl.useProgram(this.sky.p);
    gl.uniform3fv(this.sky.u.uTop, s.top); gl.uniform3fv(this.sky.u.uBot, s.bot); gl.uniform3fv(this.sky.u.uGlow, s.glow);
    gl.uniform2fv(this.sky.u.uGlowAt, s.glowAt || [0.5, 0.55]); gl.uniform1f(this.sky.u.uAspect, aspect);
    gl.depthMask(false); gl.bindVertexArray(this.skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    // main
    const m = this.main, u = m.u;
    gl.useProgram(m.p);
    gl.uniformMatrix4fv(u.uVP, false, this.VP);
    gl.uniformMatrix4fv(u.uLVP, false, this.LVP);
    gl.uniform3fv(u.uLDir, L); gl.uniform3fv(u.uLCol, env.light.col);
    gl.uniform3fv(u.uSky, env.amb.sky); gl.uniform3fv(u.uGround, env.amb.ground);
    gl.uniform3fv(u.uCam, env.eye); gl.uniform3fv(u.uFog, env.fog.col); gl.uniform2f(u.uFogR, env.fog.near, env.fog.far);
    gl.uniform3fv(u.uRim, env.rim); gl.uniform1f(u.uExp, env.exposure || 1);
    gl.uniform1f(u.uShadowOn, shadowOn ? 1 : 0); gl.uniform1f(u.uTexel, 1 / this.shadowSize);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(u.uShadow, 0);
    const draw = (b) => {
      gl.uniform4fv(u.uMat, MATP[b.mat]);
      gl.bindVertexArray(b.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, b.g.count, gl.UNSIGNED_SHORT, 0, b.count);
    };
    for (const b of this.batches.values()) if (b.count && !TRANSPARENT(b.mat)) draw(b);
    gl.enable(gl.BLEND); gl.depthMask(false);
    for (const b of this.batches.values()) {
      if (!b.count || !TRANSPARENT(b.mat)) continue;
      if (b.mat === MAT.glow) gl.blendFunc(gl.SRC_ALPHA, gl.ONE); else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      draw(b);
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
  dispose() {
    const gl = this.gl;
    for (const g of this.gpu.values()) { gl.deleteBuffer(g.vbo); gl.deleteBuffer(g.ibo); }
    for (const b of this.batches.values()) { gl.deleteBuffer(b.inst); gl.deleteVertexArray(b.vao); }
    gl.deleteTexture(this.shadowTex); gl.deleteFramebuffer(this.shadowFbo);
    const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
  }
}
