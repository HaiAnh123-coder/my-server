// ============================================================================
// NEONPUTT '84 — Custom WebGL 2.0 Synthwave 3D Rendering & Shader Engine
// Pure vanilla ES module. Zero external dependencies.
// ============================================================================

// ---------------------------------------------------------------------------
// 1984 Synthwave Colour Palette & Surface Type Constants
// ---------------------------------------------------------------------------
export const PALETTE = Object.freeze({
  hotPink:      [1.0, 0.176, 0.584, 1.0],   // #ff2d95
  cyan:         [0.0, 0.953, 1.0,   1.0],   // #00f3ff
  purple:       [0.690, 0.149, 1.0, 1.0],   // #b026ff
  darkNavy:     [0.039, 0.039, 0.165, 1.0], // #0a0a2a
  orange:       [1.0, 0.420, 0.208, 1.0],   // #ff6b35
  neonGreen:    [0.200, 1.0, 0.450, 1.0],   // #33ff73
  sunGold:      [1.0, 0.880, 0.320, 1.0],   // #ffe052
  iceBlue:      [0.600, 0.880, 1.0, 1.0],   // #99e0ff
  sandAmber:    [0.850, 0.620, 0.280, 1.0], // #d99e47
  chrome:       [0.720, 0.760, 0.860, 1.0], // #b8c2db
  white:        [1.0, 1.0, 1.0, 1.0],
});

export const SURFACE_TYPES = Object.freeze({
  default:    0,
  standard:   0,
  grass:      1,
  turf:       1,
  ice:        2,
  sand:       3,
  bunker:     3,
  boost:      4,
  metal:      5,
  chrome:     5,
  bumper:     5,
  wall:       5,
  ball:       6,
  cup:        7,
  holo:       8,
  trajectory: 9,
});

// ---------------------------------------------------------------------------
// Math & Flexible Vector/Color Helpers
// ---------------------------------------------------------------------------
const { sin, cos, tan, atan2, sqrt, PI, abs, min, max, floor, hypot } = Math;
const DEG = PI / 180;

export function hexToRgb(hex, alpha = 1.0) {
  if (typeof hex !== 'string') return [1, 1, 1, alpha];
  let s = hex.trim();
  if (s.startsWith('#')) s = s.slice(1);
  if (s.length === 3) {
    s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  }
  const num = parseInt(s, 16);
  if (Number.isNaN(num)) return [1, 1, 1, alpha];
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
    alpha,
  ];
}

/** Accepts [x,y,z], Float32Array, {x,y,z}, hex string, or fallback. */
export function toVec3(v, fallback = [0, 0, 0]) {
  if (!v) return [fallback[0], fallback[1], fallback[2]];
  if (typeof v === 'string') {
    const c = hexToRgb(v);
    return [c[0], c[1], c[2]];
  }
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    return [
      Number.isFinite(v[0]) ? v[0] : fallback[0],
      Number.isFinite(v[1]) ? v[1] : fallback[1],
      Number.isFinite(v[2]) ? v[2] : fallback[2],
    ];
  }
  if (typeof v === 'object') {
    return [
      Number.isFinite(v.x) ? v.x : (Number.isFinite(v.r) ? v.r : fallback[0]),
      Number.isFinite(v.y) ? v.y : (Number.isFinite(v.g) ? v.g : fallback[1]),
      Number.isFinite(v.z) ? v.z : (Number.isFinite(v.b) ? v.b : fallback[2]),
    ];
  }
  return [fallback[0], fallback[1], fallback[2]];
}

/** Accepts [r,g,b,a], [r,g,b], {r,g,b,a}, or hex string. */
export function toVec4(v, fallback = [1, 1, 1, 1]) {
  if (!v) return [fallback[0], fallback[1], fallback[2], fallback[3]];
  if (typeof v === 'string') return hexToRgb(v, fallback[3]);
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    return [
      Number.isFinite(v[0]) ? v[0] : fallback[0],
      Number.isFinite(v[1]) ? v[1] : fallback[1],
      Number.isFinite(v[2]) ? v[2] : fallback[2],
      Number.isFinite(v[3]) ? v[3] : fallback[3],
    ];
  }
  if (typeof v === 'object') {
    return [
      Number.isFinite(v.r) ? v.r : (Number.isFinite(v.x) ? v.x : fallback[0]),
      Number.isFinite(v.g) ? v.g : (Number.isFinite(v.y) ? v.y : fallback[1]),
      Number.isFinite(v.b) ? v.b : (Number.isFinite(v.z) ? v.z : fallback[2]),
      Number.isFinite(v.a) ? v.a : (Number.isFinite(v.w) ? v.w : fallback[3]),
    ];
  }
  return [fallback[0], fallback[1], fallback[2], fallback[3]];
}

export function vec3(x = 0, y = 0, z = 0) { return [x, y, z]; }
export function vec3Add(a, b) {
  const va = toVec3(a), vb = toVec3(b);
  return [va[0] + vb[0], va[1] + vb[1], va[2] + vb[2]];
}
export function vec3Sub(a, b) {
  const va = toVec3(a), vb = toVec3(b);
  return [va[0] - vb[0], va[1] - vb[1], va[2] - vb[2]];
}
export function vec3Scale(a, s) {
  const va = toVec3(a);
  return [va[0] * s, va[1] * s, va[2] * s];
}
export function vec3Dot(a, b) {
  const va = toVec3(a), vb = toVec3(b);
  return va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2];
}
export function vec3Cross(a, b) {
  const va = toVec3(a), vb = toVec3(b);
  return [
    va[1] * vb[2] - va[2] * vb[1],
    va[2] * vb[0] - va[0] * vb[2],
    va[0] * vb[1] - va[1] * vb[0],
  ];
}
export function vec3Len(a) {
  const va = toVec3(a);
  return sqrt(va[0] * va[0] + va[1] * va[1] + va[2] * va[2]);
}
export function vec3Dist(a, b) {
  return vec3Len(vec3Sub(a, b));
}
export function vec3Normalize(a) {
  const va = toVec3(a);
  const l = sqrt(va[0] * va[0] + va[1] * va[1] + va[2] * va[2]);
  return l > 1e-7 ? [va[0] / l, va[1] / l, va[2] / l] : [0, 1, 0];
}
export function vec3Lerp(a, b, t) {
  const va = toVec3(a), vb = toVec3(b);
  return [
    va[0] + (vb[0] - va[0]) * t,
    va[1] + (vb[1] - va[1]) * t,
    va[2] + (vb[2] - va[2]) * t,
  ];
}

// --- 4x4 Column-Major Matrix Helpers ---
export function mat4Identity() {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);
}

export function mat4Multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const bc = c * 4;
    const b0 = b[bc], b1 = b[bc + 1], b2 = b[bc + 2], b3 = b[bc + 3];
    o[bc]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    o[bc + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    o[bc + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[bc + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}

export function mat4Perspective(fovRad, aspect, near, far) {
  const safeAspect = aspect > 1e-4 ? aspect : 16 / 9;
  const f = 1.0 / tan(max(0.05, fovRad) * 0.5);
  const rangeInv = 1.0 / (near - far);
  const o = new Float32Array(16);
  o[0]  = f / safeAspect;
  o[5]  = f;
  o[10] = (near + far) * rangeInv;
  o[11] = -1;
  o[14] = 2 * near * far * rangeInv;
  return o;
}

export function mat4LookAt(eyeIn, targetIn, upIn = [0, 1, 0]) {
  const eye = toVec3(eyeIn, [0, 2, 4]);
  const target = toVec3(targetIn, [0, 0, 0]);
  let up = toVec3(upIn, [0, 1, 0]);

  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let zLen = sqrt(zx * zx + zy * zy + zz * zz);
  if (zLen < 1e-6) {
    zx = 0; zy = 0; zz = 1; zLen = 1;
  }
  zx /= zLen; zy /= zLen; zz /= zLen;

  // Guard against collinear up vector (e.g. straight top-down overhead camera)
  if (abs(zx * up[0] + zy * up[1] + zz * up[2]) > 0.999) {
    up = abs(zz) < 0.9 ? [0, 0, -1] : [1, 0, 0];
  }

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * xx * 0 - up[1] * zx;
  // Recompute clean cross(up, z)
  xx = up[1] * zz - up[2] * zy;
  xy = up[2] * zx - up[0] * zz;
  xz = up[0] * zy - up[1] * zx;
  const xLen = sqrt(xx * xx + xy * xy + xz * xz) || 1;
  xx /= xLen; xy /= xLen; xz /= xLen;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  const o = new Float32Array(16);
  o[0] = xx; o[1] = yx; o[2]  = zx; o[3]  = 0;
  o[4] = xy; o[5] = yy; o[6]  = zy; o[7]  = 0;
  o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
  o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  o[15] = 1;
  return o;
}

export function mat4Translate(tx, ty, tz) {
  const o = mat4Identity();
  o[12] = tx; o[13] = ty; o[14] = tz;
  return o;
}

export function mat4Scale(sx, sy, sz) {
  const o = new Float32Array(16);
  o[0] = sx; o[5] = sy; o[10] = sz; o[15] = 1;
  return o;
}

export function mat4RotateX(rad) {
  const o = mat4Identity();
  const c = cos(rad), s = sin(rad);
  o[5] = c; o[6] = s; o[9] = -s; o[10] = c;
  return o;
}

export function mat4RotateY(rad) {
  const o = mat4Identity();
  const c = cos(rad), s = sin(rad);
  o[0] = c; o[2] = -s; o[8] = s; o[10] = c;
  return o;
}

export function mat4RotateZ(rad) {
  const o = mat4Identity();
  const c = cos(rad), s = sin(rad);
  o[0] = c; o[1] = s; o[4] = -s; o[5] = c;
  return o;
}

export function mat4Invert(m) {
  const inv = new Float32Array(16);
  inv[0]  =  m[5]*m[10]*m[15] - m[5]*m[11]*m[14] - m[9]*m[6]*m[15] + m[9]*m[7]*m[14] + m[13]*m[6]*m[11] - m[13]*m[7]*m[10];
  inv[4]  = -m[4]*m[10]*m[15] + m[4]*m[11]*m[14] + m[8]*m[6]*m[15] - m[8]*m[7]*m[14] - m[12]*m[6]*m[11] + m[12]*m[7]*m[10];
  inv[8]  =  m[4]*m[9]*m[15]  - m[4]*m[11]*m[13] - m[8]*m[5]*m[15] + m[8]*m[7]*m[13] + m[12]*m[5]*m[11] - m[12]*m[7]*m[9];
  inv[12] = -m[4]*m[9]*m[14]  + m[4]*m[10]*m[13] + m[8]*m[5]*m[14] - m[8]*m[6]*m[13] - m[12]*m[5]*m[10] + m[12]*m[6]*m[9];
  inv[1]  = -m[1]*m[10]*m[15] + m[1]*m[11]*m[14] + m[9]*m[2]*m[15] - m[9]*m[3]*m[14] - m[13]*m[2]*m[11] + m[13]*m[3]*m[10];
  inv[5]  =  m[0]*m[10]*m[15] - m[0]*m[11]*m[14] - m[8]*m[2]*m[15] + m[8]*m[3]*m[14] + m[12]*m[2]*m[11] - m[12]*m[3]*m[10];
  inv[9]  = -m[0]*m[9]*m[15]  + m[0]*m[11]*m[13] + m[8]*m[1]*m[15] - m[8]*m[3]*m[13] - m[12]*m[1]*m[11] + m[12]*m[3]*m[9];
  inv[13] =  m[0]*m[9]*m[14]  - m[0]*m[10]*m[13] - m[8]*m[1]*m[14] + m[8]*m[2]*m[13] + m[12]*m[1]*m[10] - m[12]*m[2]*m[9];
  inv[2]  =  m[1]*m[6]*m[15]  - m[1]*m[7]*m[14]  - m[5]*m[2]*m[15] + m[5]*m[3]*m[14] + m[13]*m[2]*m[7]  - m[13]*m[3]*m[6];
  inv[6]  = -m[0]*m[6]*m[15]  + m[0]*m[7]*m[14]  + m[4]*m[2]*m[15] - m[4]*m[3]*m[14] - m[12]*m[2]*m[7]  + m[12]*m[3]*m[6];
  inv[10] =  m[0]*m[5]*m[15]  - m[0]*m[7]*m[13]  - m[4]*m[1]*m[15] + m[4]*m[3]*m[13] + m[12]*m[1]*m[7]  - m[12]*m[3]*m[5];
  inv[14] = -m[0]*m[5]*m[14]  + m[0]*m[6]*m[13]  + m[4]*m[1]*m[14] - m[4]*m[2]*m[13] - m[12]*m[1]*m[6]  + m[12]*m[2]*m[5];
  inv[3]  = -m[1]*m[6]*m[11]  + m[1]*m[7]*m[10]  + m[5]*m[2]*m[11] - m[5]*m[3]*m[10] - m[9]*m[2]*m[7]   + m[9]*m[3]*m[6];
  inv[7]  =  m[0]*m[6]*m[11]  - m[0]*m[7]*m[10]  - m[4]*m[2]*m[11] + m[4]*m[3]*m[10] + m[8]*m[2]*m[7]   - m[8]*m[3]*m[6];
  inv[11] = -m[0]*m[5]*m[11]  + m[0]*m[7]*m[9]   + m[4]*m[1]*m[11] - m[4]*m[3]*m[9]  - m[8]*m[1]*m[7]   + m[8]*m[3]*m[5];
  inv[15] =  m[0]*m[5]*m[10]  - m[0]*m[6]*m[9]   - m[4]*m[1]*m[10] + m[4]*m[2]*m[9]  + m[8]*m[1]*m[6]   - m[8]*m[2]*m[5];
  let det = m[0]*inv[0] + m[1]*inv[4] + m[2]*inv[8] + m[3]*inv[12];
  if (abs(det) < 1e-11) return mat4Identity();
  det = 1.0 / det;
  for (let i = 0; i < 16; i++) inv[i] *= det;
  return inv;
}

export function mat4Transpose(m) {
  const o = new Float32Array(16);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      o[r * 4 + c] = m[c * 4 + r];
    }
  }
  return o;
}

export function mat4TransformPoint(m, p) {
  const v = toVec3(p);
  const w = m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15] || 1.0;
  return [
    (m[0] * v[0] + m[4] * v[1] + m[8]  * v[2] + m[12]) / w,
    (m[1] * v[0] + m[5] * v[1] + m[9]  * v[2] + m[13]) / w,
    (m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]) / w,
  ];
}

export function mat4TransformDir(m, d) {
  const v = toVec3(d);
  return [
    m[0] * v[0] + m[4] * v[1] + m[8]  * v[2],
    m[1] * v[0] + m[5] * v[1] + m[9]  * v[2],
    m[2] * v[0] + m[6] * v[1] + m[10] * v[2],
  ];
}

// ============================================================================
// GLSL 300 ES Shaders (WebGL 2.0)
// ============================================================================

const FULLSCREEN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPosition;
out vec2 vUV;
out vec2 vNDC;
void main() {
  vUV = aPosition * 0.5 + 0.5;
  vNDC = aPosition;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

// ---- Pass 0: Procedural 1984 Synthwave Skybox, Striped Sun, Stars & Mountains ----
const SKY_FS = `#version 300 es
precision highp float;

in vec2 vUV;
in vec2 vNDC;

uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTanHalfFov;
uniform float uAspect;
uniform float uTime;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise1D(float x) {
  float i = floor(x);
  float f = fract(x);
  float u = f * f * (3.0 - 2.0 * f);
  return mix(hash21(vec2(i, 1.0)), hash21(vec2(i + 1.0, 1.0)), u);
}

float mountainFbm(float x, float seed) {
  float v = 0.0;
  float amp = 0.55;
  float freq = 1.0;
  for (int i = 0; i < 4; i++) {
    // Sharpridged synthwave peaks: 1.0 - abs(2*n - 1)
    float n = noise1D(x * freq + seed);
    float ridge = 1.0 - abs(n * 2.0 - 1.0);
    v += ridge * ridge * amp;
    freq *= 2.15;
    amp *= 0.48;
  }
  return v;
}

void main() {
  vec3 rayDir = normalize(
    uCamForward +
    uCamRight * (vNDC.x * uAspect * uTanHalfFov) +
    uCamUp    * (vNDC.y * uTanHalfFov)
  );

  float y = rayDir.y;
  float az = atan(rayDir.x, -rayDir.z); // 0 when looking toward -Z

  // 1) Twilight 1984 Sunset Gradient
  vec3 zenithCol  = vec3(0.022, 0.016, 0.085); // deep space navy
  vec3 midSkyCol  = vec3(0.165, 0.038, 0.310); // synthwave violet
  vec3 lowSkyCol  = vec3(0.580, 0.075, 0.380); // electric crimson-magenta
  vec3 horizonCol = vec3(1.000, 0.260, 0.480); // hot neon horizon glow

  float skyT = clamp(y, 0.0, 1.0);
  vec3 col = mix(horizonCol, lowSkyCol, smoothstep(0.0, 0.11, skyT));
  col = mix(col, midSkyCol, smoothstep(0.09, 0.34, skyT));
  col = mix(col, zenithCol, smoothstep(0.28, 0.85, skyT));

  // Subtle horizon atmospheric bloom band
  float horizonBand = exp(-abs(y) * 14.0);
  col += vec3(0.65, 0.12, 0.45) * horizonBand * 0.55;

  // Below-horizon dark abyss with subtle sunset reflection
  if (y < 0.0) {
    float abyssT = clamp(-y * 4.0, 0.0, 1.0);
    vec3 abyssCol = mix(vec3(0.14, 0.04, 0.22), vec3(0.018, 0.015, 0.065), abyssT);
    col = mix(col, abyssCol, smoothstep(0.0, 0.03, -y));
  }

  // 2) Twinkling Starfield (spherical projection in upper sky)
  if (y > 0.02) {
    vec2 starCoord = vec2(az * 28.0, asin(clamp(y, -1.0, 1.0)) * 36.0);
    vec2 cell = floor(starCoord);
    vec2 gv = fract(starCoord) - 0.5;
    float rnd = hash21(cell);
    if (rnd > 0.88) {
      vec2 offset = vec2(hash21(cell + 7.1) - 0.5, hash21(cell + 13.7) - 0.5) * 0.6;
      float d = length(gv - offset);
      float twinkle = 0.62 + 0.38 * sin(uTime * (2.0 + rnd * 5.0) + rnd * 40.0);
      float star = smoothstep(0.11, 0.012, d) * twinkle * smoothstep(0.03, 0.22, y);
      vec3 starTint = mix(vec3(0.55, 0.96, 1.0), vec3(1.0, 0.55, 0.88), fract(rnd * 17.3));
      col += starTint * star * 1.35;
    }
  }

  // 3) Giant Glowing Striped 1984 Synthwave Sun on the -Z Horizon
  vec3 sunCenter = normalize(vec3(0.0, 0.135, -1.0));
  vec3 sunRight = vec3(1.0, 0.0, 0.0);
  vec3 sunUp = normalize(cross(sunRight, sunCenter));
  float sx = dot(rayDir, sunRight);
  float sy = dot(rayDir, sunUp);
  float forwardDot = dot(rayDir, sunCenter);

  float sunRadius = 0.235;
  float sunDist = length(vec2(sx, sy));

  if (forwardDot > 0.0) {
    // Atmospheric sun corona (feeds HDR bloom!)
    float halo = exp(-max(0.0, sunDist - sunRadius * 0.65) * 6.5);
    col += mix(vec3(1.0, 0.18, 0.58), vec3(1.0, 0.62, 0.22), clamp(sy * 2.5 + 0.5, 0.0, 1.0)) * halo * 0.55;

    // Sun disc with animated horizontal scanline cutouts
    if (sunDist < sunRadius * 1.02 && y > -0.02) {
      float localY = (sy / sunRadius) * 0.5 + 0.5; // 0 bottom .. 1 top
      float discMask = smoothstep(sunRadius, sunRadius - 0.004, sunDist);

      // Classic 1984 gradient: bright gold top -> warm orange mid -> neon magenta bottom
      vec3 sunCol = mix(vec3(1.45, 0.16, 0.62), vec3(1.65, 0.52, 0.18), smoothstep(0.05, 0.55, localY));
      sunCol = mix(sunCol, vec3(1.85, 1.48, 0.45), smoothstep(0.50, 0.95, localY));

      // Horizontal cutout stripes in lower 68% of the sun
      float stripeMask = 1.0;
      if (localY < 0.68) {
        float bandPhase = fract(localY * 13.5 - uTime * 0.18);
        // Cutout gap widens progressively toward bottom of sun
        float cutWidth = mix(0.52, 0.06, clamp(localY / 0.68, 0.0, 1.0));
        stripeMask = smoothstep(cutWidth - 0.03, cutWidth + 0.03, bandPhase);
      }

      col = mix(col, sunCol, discMask * stripeMask);
    }
  }

  // 4) Distant Neon Wireframe Mountain Silhouettes along the Horizon
  // Valley dip near az == 0 so the synthwave sun sits framed between twin peaks!
  float sunValley = 1.0 - 0.48 * exp(-az * az * 7.5);

  // Far mountain range (magenta crest & wireframe)
  float farH = mountainFbm(az * 3.2 + 2.4, 11.3) * 0.19 * sunValley + 0.005;
  if (y > -0.03 && y < farH) {
    float ridgeDist = farH - y;
    vec3 mtnBody = vec3(0.032, 0.014, 0.088);
    // Wireframe grid projected onto mountain slope
    float gx = abs(fract(az * 26.0) - 0.5);
    float gy = abs(fract((y - farH * 0.35) * 48.0) - 0.5);
    float wire = max(smoothstep(0.045, 0.008, gx), smoothstep(0.055, 0.01, gy));
    float crest = smoothstep(0.007, 0.0, ridgeDist);
    vec3 wireCol = vec3(0.95, 0.18, 0.62) * (wire * 0.32 + crest * 1.25);
    float vis = smoothstep(-0.025, 0.002, y);
    col = mix(col, mtnBody + wireCol, vis);
  }

  // Near foothills range (cyan wireframe & rim)
  float nearH = mountainFbm(az * 5.0 + 8.7, 27.9) * 0.105 * (1.0 - 0.35 * exp(-az * az * 9.0)) - 0.004;
  if (y > -0.035 && y < nearH) {
    float ridgeDist = nearH - y;
    vec3 mtnBody = vec3(0.018, 0.014, 0.058);
    float gx = abs(fract(az * 42.0) - 0.5);
    float gy = abs(fract((y - nearH * 0.25) * 65.0) - 0.5);
    float wire = max(smoothstep(0.045, 0.008, gx), smoothstep(0.055, 0.01, gy));
    float crest = smoothstep(0.0055, 0.0, ridgeDist);
    vec3 wireCol = vec3(0.0, 0.88, 1.0) * (wire * 0.36 + crest * 1.15);
    float vis = smoothstep(-0.03, 0.0, y);
    col = mix(col, mtnBody + wireCol, vis);
  }

  fragColor = vec4(clamp(col, 0.0, 20.0), 1.0);
}
`;

// ---- Pass 1: Infinite Anti-Aliased Synthwave Grid Floor ----
const GRID_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;

uniform mat4 uView;
uniform mat4 uProjection;
uniform mat4 uModel;

out vec3 vWorldPos;

void main() {
  vec4 wp = uModel * vec4(aPosition, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = uProjection * uView * wp;
}
`;

const GRID_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
out vec4 fragColor;

uniform vec3 uGridColor1; // cyan
uniform vec3 uGridColor2; // hot pink
uniform float uTime;
uniform vec3 uCameraPos;

void main() {
  vec2 wp = vWorldPos.xz;
  // Scroll gently along Z for classic 1984 endless highway motion
  vec2 scrolled = vec2(wp.x, wp.y + uTime * 0.35);

  // Derivative-based anti-aliased grid (fwidth computed unconditionally!)
  vec2 coordMajor = scrolled * 1.0; // 1.0m major grid
  vec2 fwMajor = max(fwidth(coordMajor), vec2(1e-4));
  vec2 gridMajor = abs(fract(coordMajor - 0.5) - 0.5) / fwMajor;
  float lineMajor = 1.0 - min(min(gridMajor.x, gridMajor.y), 1.0);

  vec2 coordMinor = scrolled * 4.0; // 0.25m sub-grid
  vec2 fwMinor = max(fwidth(coordMinor), vec2(1e-4));
  vec2 gridMinor = abs(fract(coordMinor - 0.5) - 0.5) / fwMinor;
  float lineMinor = 1.0 - min(min(gridMinor.x, gridMinor.y), 1.0);

  // Soft bloom halo around major lines in world space
  vec2 cellDist = abs(fract(coordMajor - 0.5) - 0.5);
  float softGlow = exp(-min(cellDist.x, cellDist.y) * 28.0) * 0.35;

  float dist = length(wp - uCameraPos.xz);
  float distFade = exp(-dist * 0.045) * (1.0 - smoothstep(35.0, 95.0, dist));

  // Radial synth energy pulse wave
  float pulse = 0.80 + 0.20 * sin(dist * 0.65 - uTime * 2.4);

  vec3 majorCol = mix(uGridColor2, uGridColor1, 0.35 + 0.35 * sin(wp.x * 0.4 + uTime * 0.7));
  vec3 col = majorCol * (lineMajor * 1.35 + softGlow) + uGridColor1 * (lineMinor * 0.28);
  col *= pulse;

  // Subtle dark synth floor tint + horizon haze
  float alpha = clamp((lineMajor * 0.92 + lineMinor * 0.24 + softGlow * 0.65) * distFade, 0.0, 1.0);
  fragColor = vec4(clamp(col, 0.0, 12.0), alpha);
}
`;

// ---- Pass 2: 3D Course, Obstacles & Golf Ball Surface Shader ----
const SCENE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aUV;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
uniform mat4 uNormalMatrix;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormal;
out vec2 vUV;

void main() {
  vec4 worldPos = uModel * vec4(aPosition, 1.0);
  vWorldPos = worldPos.xyz;
  vLocalPos = aPosition;
  vec3 n = (uNormalMatrix * vec4(aNormal, 0.0)).xyz;
  float nLen = length(n);
  vNormal = nLen > 1e-5 ? n / nLen : vec3(0.0, 1.0, 0.0);
  vUV = aUV;
  gl_Position = uProjection * uView * worldPos;
}
`;

const SCENE_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in vec2 vUV;

uniform vec4 uBaseColor;
uniform vec3 uEmissiveColor;
uniform float uEmissiveIntensity;
uniform float uOpacity;
uniform int uSurfaceType;
uniform float uRoughness;
uniform float uMetallic;
uniform float uRimStrength;
uniform vec2 uBoostDir;
uniform float uTime;

// Directional synthwave moonlight / sunset light
uniform vec3 uDirLightDir;
uniform vec3 uDirLightColor;
uniform vec3 uAmbientColor;

// Dynamic course point lights
#define MAX_POINT_LIGHTS 12
uniform int uNumPointLights;
uniform vec3 uPointLightPos[MAX_POINT_LIGHTS];
uniform vec3 uPointLightColor[MAX_POINT_LIGHTS];
uniform float uPointLightRange[MAX_POINT_LIGHTS];

uniform vec3 uCameraPos;

out vec4 fragColor;

vec3 safeNorm(vec3 v) {
  float l = length(v);
  return l > 1e-5 ? v / l : vec3(0.0, 1.0, 0.0);
}

float hash2(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  // Compute screen-space derivatives unconditionally at top of main (ANGLE/HLSL safe!)
  vec2 fwWorld = max(fwidth(vWorldPos.xz), vec2(1e-4));
  vec2 fwUV = max(fwidth(vUV), vec2(1e-4));

  vec3 N = safeNorm(vNormal);
  vec3 V = safeNorm(uCameraPos - vWorldPos);

  vec3 albedo = uBaseColor.rgb;
  vec3 emissive = uEmissiveColor * uEmissiveIntensity;
  float shininess = mix(128.0, 12.0, clamp(uRoughness, 0.05, 1.0));
  float specScale = mix(0.35, 1.15, clamp(uMetallic, 0.0, 1.0));
  float rimPow = 3.0;
  float rimBoost = uRimStrength;
  float alphaOut = uBaseColor.a * uOpacity;

  // ---- Procedural Surface Patterns by uSurfaceType ----
  if (uSurfaceType == 1) {
    // GRASS / SYNTH TURF: mowed arcade stripes + anti-aliased cyber-turf micro-grid
    float stripe = smoothstep(-0.08, 0.08, sin(vWorldPos.z * 12.566));
    albedo = mix(albedo * 0.88, albedo * 1.22 + vec3(0.015, 0.03, 0.06), stripe);

    vec2 turfGrid = abs(fract(vWorldPos.xz * 5.0 - 0.5) - 0.5) / (fwWorld * 5.0);
    float microLine = (1.0 - min(min(turfGrid.x, turfGrid.y), 1.0)) * 0.35;
    emissive += uEmissiveColor * microLine * 0.45;
    shininess = 28.0;
    specScale = 0.30;
  } else if (uSurfaceType == 2) {
    // ICE: crystalline cyan sheen, faceted shimmer & sharp dual specular
    float facet1 = sin(vWorldPos.x * 28.0 + vWorldPos.z * 19.0);
    float facet2 = cos(vWorldPos.x * 17.0 - vWorldPos.z * 31.0);
    float crystal = 0.5 + 0.5 * (facet1 * facet2);
    float sparkle = pow(max(0.0, sin(vWorldPos.x * 65.0 + uTime * 2.0) * cos(vWorldPos.z * 65.0 - uTime * 1.7)), 12.0);

    albedo = mix(albedo, vec3(0.72, 0.95, 1.0), crystal * 0.35);
    emissive += vec3(0.25, 0.88, 1.0) * (crystal * 0.22 + sparkle * 0.85);
    N = safeNorm(N + vec3(facet1 * 0.06, 0.0, facet2 * 0.06));
    shininess = 160.0;
    specScale = 1.45;
    rimBoost = max(rimBoost, 0.85);
  } else if (uSurfaceType == 3) {
    // SAND: stippled amber dunes with procedural wave normal perturbation
    float dunePhase = vWorldPos.x * 26.0 + sin(vWorldPos.z * 9.0) * 2.2 + vWorldPos.z * 14.0;
    float wave = sin(dunePhase);
    float dWave = cos(dunePhase);
    float grain = hash2(floor(vWorldPos.xz * 180.0));

    N = safeNorm(N + vec3(dWave * 0.16, 0.0, dWave * 0.09));
    albedo = albedo * (0.86 + 0.18 * (0.5 + 0.5 * wave)) + (grain - 0.5) * 0.08;
    shininess = 10.0;
    specScale = 0.12;
  } else if (uSurfaceType == 4) {
    // BOOST PAD: scrolling high-energy neon chevrons (>>>)
    vec2 bDir = length(uBoostDir) > 1e-4 ? normalize(uBoostDir) : vec2(0.0, -1.0);
    vec2 bPerp = vec2(-bDir.y, bDir.x);
    // Project local/world XZ onto boost forward & lateral axes
    float fwd = dot(vWorldPos.xz, bDir) * 9.0 - uTime * 4.5;
    float lat = abs(dot(vLocalPos.xz, bPerp)) * 3.2;
    float chev = fract(fwd - lat);
    float arrow = smoothstep(0.18, 0.30, chev) * (1.0 - smoothstep(0.55, 0.68, chev));
    float edgeMask = 1.0 - smoothstep(0.42, 0.50, abs(vLocalPos.x));

    vec3 boostGlow = mix(uEmissiveColor, vec3(0.45, 1.0, 0.85), 0.4);
    albedo = mix(albedo * 0.35, boostGlow, arrow * 0.85);
    emissive += boostGlow * (0.45 + arrow * 1.95 * edgeMask);
    shininess = 96.0;
    specScale = 0.9;
  } else if (uSurfaceType == 5) {
    // METAL / CHROME NEON RAILS & BUMPERS: brushed metallic + synth sky reflection
    vec3 R = reflect(-V, N);
    float skyRefl = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 envCol = mix(vec3(0.95, 0.18, 0.58), vec3(0.05, 0.82, 1.0), skyRefl);
    float brush = 0.92 + 0.08 * sin((vWorldPos.x + vWorldPos.y + vWorldPos.z) * 90.0);

    albedo = albedo * brush;
    emissive += envCol * 0.14 * max(0.2, uMetallic);
    shininess = 110.0;
    specScale = 1.25;
    rimBoost = max(rimBoost, 0.55);
  } else if (uSurfaceType == 6) {
    // GOLF BALL: dimpled arcade sphere + vibrant core + bright Fresnel player aura
    vec3 lp = safeNorm(vLocalPos);
    float dimpleGrid = sin(lp.x * 26.0) * sin(lp.y * 26.0) * sin(lp.z * 26.0);
    float dimple = smoothstep(-0.2, 0.45, dimpleGrid);
    N = safeNorm(N + lp * (dimple - 0.5) * 0.12);

    float coreRim = pow(max(1.0 - max(dot(N, V), 0.0), 1e-4), 2.2);
    albedo = albedo * (0.85 + 0.2 * dimple);
    emissive = uEmissiveColor * (uEmissiveIntensity * 0.55 + coreRim * 2.1);
    shininess = 140.0;
    specScale = 1.3;
    rimPow = 2.0;
    rimBoost = 1.2;
  } else if (uSurfaceType == 7) {
    // CUP VORTEX: deep dark glowing hole interior with concentric neon rings
    float r = length(vLocalPos.xz) * 2.0;
    float ring = sin(r * 18.0 - uTime * 4.0) * 0.5 + 0.5;
    albedo = vec3(0.01, 0.01, 0.03);
    emissive = uEmissiveColor * (ring * 0.55 + smoothstep(0.7, 1.0, r) * 1.6);
  } else if (uSurfaceType == 8) {
    // HOLOGRAPHIC FLAG / BEACON: animated scanlines + bright neon edge
    float scan = 0.65 + 0.35 * sin(vWorldPos.y * 120.0 - uTime * 8.0);
    emissive = uEmissiveColor * (uEmissiveIntensity * scan);
    rimBoost = max(rimBoost, 1.1);
  } else if (uSurfaceType == 9) {
    // AIM TRAJECTORY RIBBON: scrolling glowing dashes + soft lateral anti-aliased edge
    float edgeDist = abs(vUV.x - 0.5) * 2.0;
    float edgeAlpha = 1.0 - smoothstep(0.55, 1.0, edgeDist);
    float dashCoord = vUV.y - uTime * 2.8;
    float dash = smoothstep(0.28, 0.42, fract(dashCoord)) * (1.0 - smoothstep(0.82, 0.95, fract(dashCoord)));
    // Keep a faint continuous core line + bright animated laser pulses
    float pattern = mix(0.28, 1.0, dash);
    float tipFade = 1.0 - smoothstep(0.75, 1.0, clamp(vUV.y * 0.012, 0.0, 1.0));
    vec3 colOut = uEmissiveColor * (uEmissiveIntensity * (0.6 + 0.8 * dash));
    fragColor = vec4(clamp(colOut, 0.0, 15.0), clamp(alphaOut * edgeAlpha * pattern * tipFade, 0.0, 1.0));
    return;
  }

  // ---- Blinn-Phong + Hemisphere + Multi-Point Lighting ----
  vec3 L = safeNorm(-uDirLightDir);
  float NdL = max(dot(N, L), 0.0);
  // Subtle wrap diffuse so dark synthwave geometry still reads cleanly in 3D
  float wrapNdL = max(0.0, (dot(N, L) + 0.25) / 1.25);
  vec3 diff = uDirLightColor * wrapNdL;

  vec3 H = safeNorm(L + V);
  float spec = pow(max(dot(N, H), 1e-4), shininess) * NdL;
  vec3 specColor = uDirLightColor * spec * specScale;

  // Hemisphere sky/ground ambient fill
  float hemi = N.y * 0.5 + 0.5;
  vec3 ambient = uAmbientColor * mix(vec3(0.55, 0.35, 0.75), vec3(1.1, 0.95, 1.35), hemi);

  vec3 pointDiff = vec3(0.0);
  vec3 pointSpec = vec3(0.0);
  for (int i = 0; i < MAX_POINT_LIGHTS; i++) {
    if (i >= uNumPointLights) break;
    vec3 toLight = uPointLightPos[i] - vWorldPos;
    float dist = length(toLight);
    float range = max(uPointLightRange[i], 0.05);
    if (dist < range) {
      vec3 pL = toLight / max(dist, 1e-4);
      float atten = max(0.0, 1.0 - dist / range);
      atten *= atten;
      float pNdL = max(dot(N, pL), 0.0);
      pointDiff += uPointLightColor[i] * pNdL * atten;
      vec3 pH = safeNorm(pL + V);
      float pSpec = pow(max(dot(N, pH), 1e-4), shininess) * pNdL;
      pointSpec += uPointLightColor[i] * pSpec * atten * specScale;
    }
  }

  // Fresnel Neon Rim Lighting
  float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 1e-4), rimPow);
  vec3 rimTint = length(uEmissiveColor) > 0.02
    ? uEmissiveColor
    : mix(vec3(0.0, 0.95, 1.0), vec3(1.0, 0.18, 0.58), clamp(N.x * 0.5 + 0.5, 0.0, 1.0));
  vec3 rimGlow = rimTint * fresnel * rimBoost;

  vec3 col = albedo * (ambient + diff + pointDiff) + specColor + pointSpec + emissive + rimGlow;
  fragColor = vec4(clamp(col, 0.0, 30.0), clamp(alphaOut, 0.0, 1.0));
}
`;

// ---- Pass 2B: 3D Batched Neon Particle Shader (Camera-Aligned Glowing Sparks) ----
const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;   // [-1..1, -1..1] quad corner
layout(location=1) in vec3 aCenter;   // world particle position
layout(location=2) in vec4 aColor;    // rgb + alpha
layout(location=3) in vec2 aSizeRot;  // size, rotation

uniform mat4 uView;
uniform mat4 uProjection;
uniform vec3 uCamRight;
uniform vec3 uCamUp;

out vec2 vQuadUV;
out vec4 vColor;

void main() {
  float c = cos(aSizeRot.y);
  float s = sin(aSizeRot.y);
  vec2 rotCorner = vec2(aCorner.x * c - aCorner.y * s, aCorner.x * s + aCorner.y * c);
  vec3 worldPos = aCenter + (uCamRight * rotCorner.x + uCamUp * rotCorner.y) * aSizeRot.x;
  vQuadUV = aCorner;
  vColor = aColor;
  gl_Position = uProjection * uView * vec4(worldPos, 1.0);
}
`;

const PARTICLE_FS = `#version 300 es
precision highp float;

in vec2 vQuadUV;
in vec4 vColor;

out vec4 fragColor;

void main() {
  // Soft diamond + radial neon spark core
  float rad = length(vQuadUV);
  if (rad > 1.0) discard;
  float diamond = 1.0 - clamp((abs(vQuadUV.x) + abs(vQuadUV.y)) * 0.72, 0.0, 1.0);
  float radial = exp(-rad * rad * 3.8);
  float intensity = radial * 0.75 + diamond * 0.55;
  vec3 hotCore = mix(vColor.rgb, vec3(1.0), smoothstep(0.55, 1.0, radial) * 0.65);
  fragColor = vec4(clamp(hotCore * intensity * 2.2, 0.0, 20.0), clamp(vColor.a * intensity, 0.0, 1.0));
}
`;

// ---- Pass 3: HDR Soft-Knee Bright-Pass Threshold ----
const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTexture;
uniform float uThreshold;
out vec4 fragColor;

void main() {
  vec3 col = max(texture(uTexture, vUV).rgb, vec3(0.0));
  float brightness = max(max(col.r, col.g), dot(col, vec3(0.2126, 0.7152, 0.0722)));
  float knee = uThreshold * 0.5 + 1e-4;
  float soft = brightness - uThreshold + knee;
  soft = clamp(soft, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee);
  float contrib = max(soft, brightness - uThreshold) / max(brightness, 1e-4);
  fragColor = vec4(clamp(col * contrib, 0.0, 25.0), 1.0);
}
`;

// ---- Pass 4: Two-Pass Separable 9-Tap Linear-Sampled Gaussian Blur ----
const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTexture;
uniform vec2 uDirection;
out vec4 fragColor;

void main() {
  // 9-tap Gaussian using bilinear hardware tap offsets for extra smooth wide neon bloom
  vec3 sum = texture(uTexture, vUV).rgb * 0.2270270270;
  vec2 off1 = uDirection * 1.3846153846;
  vec2 off2 = uDirection * 3.2307692308;
  sum += texture(uTexture, vUV + off1).rgb * 0.3162162162;
  sum += texture(uTexture, vUV - off1).rgb * 0.3162162162;
  sum += texture(uTexture, vUV + off2).rgb * 0.0702702703;
  sum += texture(uTexture, vUV - off2).rgb * 0.0702702703;
  fragColor = vec4(max(sum, vec3(0.0)), 1.0);
}
`;

// ---- Pass 5: ACES Tone Mapping + Bloom + Toggleable 1984 CRT Post-Processing ----
const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uBloomStrength;
uniform int uCrtEnabled;
uniform float uTime;
uniform vec2 uResolution;
out vec4 fragColor;

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec2 uv = vUV;
  vec2 centered = uv - 0.5;
  float r2 = dot(centered, centered);

  // Subtle CRT barrel warp (gentle enough to preserve mouse aim accuracy)
  if (uCrtEnabled == 1) {
    uv = 0.5 + centered * (1.0 + 0.045 * r2);
  }

  // Clamp/mask outside curved screen edge
  if (uCrtEnabled == 1 && (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0)) {
    fragColor = vec4(0.01, 0.008, 0.025, 1.0);
    return;
  }

  vec2 sampleUV = clamp(uv, 0.001, 0.999);
  vec3 sceneCol;

  if (uCrtEnabled == 1) {
    // Subtle radial edge chromatic aberration
    vec2 caOffset = centered * (0.0018 + 0.0045 * r2);
    float r = texture(uScene, clamp(sampleUV + caOffset, 0.001, 0.999)).r;
    float g = texture(uScene, sampleUV).g;
    float b = texture(uScene, clamp(sampleUV - caOffset, 0.001, 0.999)).b;
    sceneCol = vec3(r, g, b);
  } else {
    sceneCol = texture(uScene, sampleUV).rgb;
  }

  // Add HDR Bloom
  vec3 bloomCol = texture(uBloom, sampleUV).rgb;
  vec3 col = max(sceneCol, vec3(0.0)) + max(bloomCol, vec3(0.0)) * uBloomStrength;

  // ACES Filmic Tone Mapping (preserves saturated neon pinks & cyans)
  col = acesToneMap(col * 1.06);

  // Gamma correction
  col = pow(max(col, vec3(1e-5)), vec3(1.0 / 2.2));

  if (uCrtEnabled == 1) {
    // 1984 CRT horizontal scanlines + subtle vertical phosphor hint
    float scanline = 0.935 + 0.065 * sin(sampleUV.y * uResolution.y * 3.14159 * 0.75);
    float rollBar = 0.985 + 0.015 * sin(sampleUV.y * 10.0 - uTime * 1.4);
    col *= scanline * rollBar;

    // Warm synthwave CRT edge vignette
    float vig = clamp(1.0 - r2 * 1.15, 0.0, 1.0);
    col *= mix(0.58, 1.0, vig);
  } else {
    // Clean cinema vignette when CRT is toggled off
    float vig = clamp(1.0 - r2 * 0.65, 0.0, 1.0);
    col *= mix(0.80, 1.0, vig);
  }

  fragColor = vec4(col, 1.0);
}
`;

// ============================================================================
// WebGL 2 Shader Compilation & Framebuffer Helpers (with Fallback Safety)
// ============================================================================

function compileShader(gl, src, type, label = 'shader') {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    const numbered = src
      .split('\n')
      .map((line, idx) => `${String(idx + 1).padStart(3, ' ')}: ${line}`)
      .join('\n');
    console.error(`[NeonRenderer] ${label} compile error:\n${log}\n${numbered}`);
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function createProgram(gl, vsSrc, fsSrc, attribLocations, label = 'program') {
  const vs = compileShader(gl, vsSrc, gl.VERTEX_SHADER, `${label}:VS`);
  const fs = compileShader(gl, fsSrc, gl.FRAGMENT_SHADER, `${label}:FS`);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  if (attribLocations) {
    for (const [name, loc] of Object.entries(attribLocations)) {
      gl.bindAttribLocation(prog, loc, name);
    }
  }
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error(`[NeonRenderer] ${label} link error:`, gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }

  // Cache all active uniforms, properly expanding array uniforms [0..size-1]!
  const uniforms = Object.create(null);
  const numUniforms = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < numUniforms; i++) {
    const info = gl.getActiveUniform(prog, i);
    if (!info) continue;
    uniforms[info.name] = gl.getUniformLocation(prog, info.name);
    if (info.size > 1 && info.name.endsWith('[0]')) {
      const baseName = info.name.slice(0, -3);
      uniforms[baseName] = uniforms[info.name];
      for (let idx = 0; idx < info.size; idx++) {
        const elemName = `${baseName}[${idx}]`;
        uniforms[elemName] = gl.getUniformLocation(prog, elemName);
      }
    }
  }
  prog._uniforms = uniforms;
  return prog;
}

function getU(prog, name) {
  return (prog && prog._uniforms && prog._uniforms[name] !== undefined)
    ? prog._uniforms[name]
    : null;
}

function createFBO(gl, wIn, hIn, opts = {}) {
  const w = max(1, wIn | 0);
  const h = max(1, hIn | 0);
  const preferHDR = opts.hdr !== false;
  const needDepth = opts.depth !== false;

  const tryBuild = (internalFormat, format, type) => {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

    let depthRB = null;
    if (needDepth) {
      depthRB = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthRB);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRB);
    }

    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (depthRB) gl.bindRenderbuffer(gl.RENDERBUFFER, null);

    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(tex);
      if (depthRB) gl.deleteRenderbuffer(depthRB);
      return null;
    }

    return {
      framebuffer: fb,
      texture: tex,
      depthRenderbuffer: depthRB,
      width: w,
      height: h,
      internalFormat,
      format,
      type,
      isHDR: internalFormat === gl.RGBA16F,
    };
  };

  if (preferHDR && opts.canFloat) {
    const hdrFBO = tryBuild(
      opts.internalFormat || gl.RGBA16F,
      opts.format || gl.RGBA,
      opts.type || gl.HALF_FLOAT
    );
    if (hdrFBO) return hdrFBO;
  }

  // Guaranteed WebGL2 core RGBA8 fallback
  return tryBuild(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
}

function resizeFBO(gl, fbo, wIn, hIn) {
  if (!fbo) return;
  const w = max(1, wIn | 0);
  const h = max(1, hIn | 0);
  if (fbo.width === w && fbo.height === h) return;

  gl.bindTexture(gl.TEXTURE_2D, fbo.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, fbo.internalFormat, w, h, 0, fbo.format, fbo.type, null);
  gl.bindTexture(gl.TEXTURE_2D, null);

  if (fbo.depthRenderbuffer) {
    gl.bindRenderbuffer(gl.RENDERBUFFER, fbo.depthRenderbuffer);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  }
  fbo.width = w;
  fbo.height = h;
}

function deleteFBO(gl, fbo) {
  if (!gl || !fbo) return;
  if (fbo.framebuffer) gl.deleteFramebuffer(fbo.framebuffer);
  if (fbo.texture) gl.deleteTexture(fbo.texture);
  if (fbo.depthRenderbuffer) gl.deleteRenderbuffer(fbo.depthRenderbuffer);
}

// ============================================================================
// Material, SceneNode, Mesh & Camera
// ============================================================================

export class Material {
  constructor(opts = {}) {
    this.baseColor = toVec4(opts.baseColor ?? opts.color ?? [0.5, 0.5, 0.6, 1.0]);
    this.emissiveColor = toVec3(opts.emissiveColor ?? opts.emissive ?? [0, 0, 0]);
    this.emissiveIntensity = opts.emissiveIntensity ?? 0.0;
    this.surfaceType = opts.surfaceType ?? 'default';
    this.roughness = opts.roughness ?? (this.surfaceType === 'ice' ? 0.1 : this.surfaceType === 'sand' ? 0.9 : 0.35);
    this.metallic = opts.metallic ?? (this.surfaceType === 'metal' || this.surfaceType === 'bumper' ? 0.85 : 0.15);
    this.rimStrength = opts.rimStrength ?? 0.25;
    this.wireframe = opts.wireframe ?? false;
    this.opacity = opts.opacity ?? 1.0;
    this.additive = opts.additive ?? false;
    this.doubleSided = opts.doubleSided ?? false;
    this.boostDirection = opts.boostDirection || [0, -1];
  }

  get color() {
    return this.baseColor;
  }

  set color(v) {
    this.baseColor = toVec4(v);
  }

  getSurfaceCode() {
    if (typeof this.surfaceType === 'number') return this.surfaceType | 0;
    const key = String(this.surfaceType || 'default').toLowerCase();
    return SURFACE_TYPES[key] ?? 0;
  }
}

export class SceneNode {
  constructor() {
    this.position = [0, 0, 0];
    this.rotation = [0, 0, 0]; // Euler XYZ in radians
    this.scale    = [1, 1, 1];
    this.children = [];
    this.parent   = null;
    this.visible  = true;
    this.userData = {};
    this._worldMatrix = mat4Identity();
  }

  addChild(node) {
    if (!node) return this;
    // If a plain course mesh descriptor is added directly, wrap or attach parent safely
    if (!(node instanceof SceneNode) && typeof node === 'object' && node.type) {
      if (!node._autoMesh) node._autoMesh = createCourseMesh(node);
      node._autoMesh._sourceDescriptor = node;
      return this.addChild(node._autoMesh);
    }
    if (node.parent) node.parent.removeChild(node);
    node.parent = this;
    this.children.push(node);
    return this;
  }

  removeChild(node) {
    if (!node) return this;
    const target = (node && node._autoMesh) ? node._autoMesh : node;
    const idx = this.children.indexOf(target);
    if (idx >= 0) {
      this.children.splice(idx, 1);
      target.parent = null;
    }
    return this;
  }

  clearChildren() {
    for (const c of this.children) {
      if (c) c.parent = null;
    }
    this.children.length = 0;
    return this;
  }

  traverse(fn) {
    fn(this);
    for (const c of this.children) {
      if (c && typeof c.traverse === 'function') c.traverse(fn);
    }
  }

  getLocalMatrix() {
    const pos = toVec3(this.position, [0, 0, 0]);
    const rot = toVec3(this.rotation, [0, 0, 0]);
    const scl = toVec3(this.scale, [1, 1, 1]);
    const T = mat4Translate(pos[0], pos[1], pos[2]);
    const Rx = mat4RotateX(rot[0]);
    const Ry = mat4RotateY(rot[1]);
    const Rz = mat4RotateZ(rot[2]);
    const S = mat4Scale(scl[0], scl[1], scl[2]);
    return mat4Multiply(T, mat4Multiply(Rz, mat4Multiply(Ry, mat4Multiply(Rx, S))));
  }

  updateWorldMatrix(parentWorld) {
    if (this._sourceDescriptor) {
      syncCourseMesh(this, this._sourceDescriptor);
    }
    const local = this.getLocalMatrix();
    this._worldMatrix = parentWorld ? mat4Multiply(parentWorld, local) : local;
    for (const c of this.children) {
      if (c && typeof c.updateWorldMatrix === 'function') {
        c.updateWorldMatrix(this._worldMatrix);
      }
    }
  }
}

export class Mesh extends SceneNode {
  constructor(geometry, material) {
    super();
    this.geometry = geometry || null;
    this.material = material instanceof Material ? material : new Material(material || {});
    this._vao = null;
    this._posBuf = null;
    this._normBuf = null;
    this._uvBuf = null;
    this._idxBuf = null;
    this._wireIdxBuf = null;
    this._indexCount = 0;
    this._wireIndexCount = 0;
    this._indexType = 0x1403; // gl.UNSIGNED_SHORT
    this._dirty = true;
    this._dynamic = false;
  }

  markDirty() {
    this._dirty = true;
    return this;
  }

  dispose(gl) {
    if (!gl) return;
    if (this._vao) { gl.deleteVertexArray(this._vao); this._vao = null; }
    if (this._posBuf) { gl.deleteBuffer(this._posBuf); this._posBuf = null; }
    if (this._normBuf) { gl.deleteBuffer(this._normBuf); this._normBuf = null; }
    if (this._uvBuf) { gl.deleteBuffer(this._uvBuf); this._uvBuf = null; }
    if (this._idxBuf) { gl.deleteBuffer(this._idxBuf); this._idxBuf = null; }
    if (this._wireIdxBuf) { gl.deleteBuffer(this._wireIdxBuf); this._wireIdxBuf = null; }
    this._indexCount = 0;
    this._wireIndexCount = 0;
    this._dirty = true;
  }
}

export class Camera {
  constructor(opts = {}) {
    this.position = toVec3(opts.position, [0, 2.2, 3.5]);
    this.target   = toVec3(opts.target, [0, 0, 0]);
    this.up       = toVec3(opts.up, [0, 1, 0]);
    this.fov      = opts.fov ?? 55; // vertical FOV in degrees
    this.aspect   = opts.aspect ?? 16 / 9;
    this.near     = opts.near ?? 0.04;
    this.far      = opts.far ?? 300;
    this._smoothPos    = [...this.position];
    this._smoothTarget = [...this.target];
    this.smoothSpeed   = opts.smoothSpeed ?? 8.0;
  }

  lookAt(target) {
    this.target = toVec3(target, [0, 0, 0]);
    return this;
  }

  /** Immediately snap smoothed camera state to target position/lookAt (e.g. on hole load). */
  snap() {
    this._smoothPos = toVec3(this.position, [0, 2.2, 3.5]);
    this._smoothTarget = toVec3(this.target, [0, 0, 0]);
    return this;
  }

  /** Smooth 3rd-person follow / orbit behind the active golf ball. */
  followBall(ballPos, yawRad = 0, distance = 1.65, height = 0.95, lookAhead = 0.25) {
    const bp = toVec3(ballPos);
    this.position = [
      bp[0] + sin(yawRad) * distance,
      bp[1] + height,
      bp[2] + cos(yawRad) * distance,
    ];
    this.target = [
      bp[0] - sin(yawRad) * lookAhead,
      bp[1] + 0.04,
      bp[2] - cos(yawRad) * lookAhead,
    ];
    return this;
  }

  /** Spherical orbit around a 3D pivot with safe pitch clamping. */
  orbit(center, yawRad, pitchRad = 0.55, distance = 2.0) {
    const c = toVec3(center);
    const p = max(0.08, min(1.48, pitchRad));
    const d = max(0.25, distance);
    const horiz = cos(p) * d;
    this.position = [
      c[0] + sin(yawRad) * horiz,
      c[1] + sin(p) * d,
      c[2] + cos(yawRad) * horiz,
    ];
    this.target = c;
    return this;
  }

  /** Panoramic arc flyover from hole/horizon back to tee for course intros. */
  flyover(startPos, holePos, progress, height = 1.8) {
    const s = toVec3(startPos, [0, 0, 0]);
    const h = toVec3(holePos, [0, 0, -3]);
    const t = max(0, min(1, progress));
    // Smoothstep easing from hole overview toward behind-the-tee view
    const e = t * t * (3 - 2 * t);
    const arc = sin(e * PI) * 1.15;
    this.position = [
      h[0] + (s[0] - h[0]) * e + arc * 0.85,
      max(s[1], h[1]) + height * (1.15 - 0.45 * e),
      h[2] + (s[2] + 1.55 - h[2]) * e,
    ];
    this.target = [
      h[0] + (s[0] - h[0]) * (e * 0.85),
      s[1] + (h[1] - s[1]) * (1 - e),
      h[2] + (s[2] - h[2]) * (e * 0.85),
    ];
    return this;
  }

  /** High-angle tactical overview of the whole hole. */
  overhead(center, span = 4.5) {
    const c = toVec3(center, [0, 0, -1.8]);
    const dist = max(2.2, span * 0.95);
    this.position = [c[0], c[1] + dist, c[2] + dist * 0.32];
    this.target = c;
    return this;
  }

  getBasis() {
    const eye = toVec3(this._smoothPos, [0, 2, 4]);
    const tgt = toVec3(this._smoothTarget, [0, 0, 0]);
    let up = toVec3(this.up, [0, 1, 0]);
    const forward = vec3Normalize(vec3Sub(tgt, eye));
    if (abs(vec3Dot(forward, up)) > 0.999) {
      up = abs(forward[2]) < 0.9 ? [0, 0, -1] : [1, 0, 0];
    }
    const right = vec3Normalize(vec3Cross(forward, up));
    const camUp = vec3Normalize(vec3Cross(right, forward));
    return { eye, forward, right, up: camUp };
  }

  getViewMatrix() {
    return mat4LookAt(this._smoothPos, this._smoothTarget, this.up);
  }

  getProjectionMatrix() {
    return mat4Perspective(this.fov * DEG, this.aspect, this.near, this.far);
  }

  /** Unproject normalized device coordinates [-1..1, -1..1] into a world ray { origin, dir }. */
  unprojectRay(ndcX, ndcY) {
    const { eye, forward, right, up } = this.getBasis();
    const tanHalf = tan(this.fov * DEG * 0.5);
    const dir = vec3Normalize([
      forward[0] + right[0] * ndcX * this.aspect * tanHalf + up[0] * ndcY * tanHalf,
      forward[1] + right[1] * ndcX * this.aspect * tanHalf + up[1] * ndcY * tanHalf,
      forward[2] + right[2] * ndcX * this.aspect * tanHalf + up[2] * ndcY * tanHalf,
    ]);
    return { origin: eye, dir };
  }

  /** Intersect an NDC screen point [-1..1, -1..1] with horizontal plane y = planeY. */
  intersectPlaneY(ndcX, ndcY, planeY = 0) {
    const { origin, dir } = this.unprojectRay(ndcX, ndcY);
    if (abs(dir[1]) < 1e-5) return null;
    const t = (planeY - origin[1]) / dir[1];
    if (t < 0) return null;
    return [
      origin[0] + dir[0] * t,
      planeY,
      origin[2] + dir[2] * t,
    ];
  }

  update(dt) {
    const pos = toVec3(this.position, [0, 2, 4]);
    const tgt = toVec3(this.target, [0, 0, 0]);
    const safeDt = max(0, min(0.25, dt || 0));
    const t = this.smoothSpeed <= 0 ? 1.0 : (1.0 - Math.exp(-this.smoothSpeed * safeDt));
    this._smoothPos = vec3Lerp(this._smoothPos, pos, t);
    this._smoothTarget = vec3Lerp(this._smoothTarget, tgt, t);
  }
}

// ============================================================================
// Complete 3D Geometry Builders
// Every builder returns { vertices: Float32Array, normals: Float32Array, uvs: Float32Array, indices: Uint16Array|Uint32Array }
// ============================================================================

function makeIndexArray(indices, vertexCount) {
  return vertexCount > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
}

export function createBox(w = 1, h = 1, d = 1) {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const p = [
    // Front (+Z)
    -hw, -hh,  hd,   hw, -hh,  hd,   hw,  hh,  hd,  -hw,  hh,  hd,
    // Back (-Z)
     hw, -hh, -hd,  -hw, -hh, -hd,  -hw,  hh, -hd,   hw,  hh, -hd,
    // Top (+Y)
    -hw,  hh,  hd,   hw,  hh,  hd,   hw,  hh, -hd,  -hw,  hh, -hd,
    // Bottom (-Y)
    -hw, -hh, -hd,   hw, -hh, -hd,   hw, -hh,  hd,  -hw, -hh,  hd,
    // Right (+X)
     hw, -hh,  hd,   hw, -hh, -hd,   hw,  hh, -hd,   hw,  hh,  hd,
    // Left (-X)
    -hw, -hh, -hd,  -hw, -hh,  hd,  -hw,  hh,  hd,  -hw,  hh, -hd,
  ];
  const n = [
     0, 0, 1,  0, 0, 1,  0, 0, 1,  0, 0, 1,
     0, 0,-1,  0, 0,-1,  0, 0,-1,  0, 0,-1,
     0, 1, 0,  0, 1, 0,  0, 1, 0,  0, 1, 0,
     0,-1, 0,  0,-1, 0,  0,-1, 0,  0,-1, 0,
     1, 0, 0,  1, 0, 0,  1, 0, 0,  1, 0, 0,
    -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0,
  ];
  const uv = [];
  const idx = [];
  for (let f = 0; f < 6; f++) {
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    const o = f * 4;
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  return {
    vertices: new Float32Array(p),
    normals:  new Float32Array(n),
    uvs:      new Float32Array(uv),
    indices:  new Uint16Array(idx),
  };
}

export function createSphere(radius = 1, segments = 24) {
  const rings = max(4, segments | 0);
  const sectors = max(6, segments | 0);
  const verts = [], norms = [], uvs = [], idxs = [];

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const theta = v * PI;
    const sinT = sin(theta), cosT = cos(theta);
    for (let s = 0; s <= sectors; s++) {
      const u = s / sectors;
      const phi = u * 2 * PI;
      const x = cos(phi) * sinT;
      const y = cosT;
      const z = sin(phi) * sinT;
      verts.push(x * radius, y * radius, z * radius);
      norms.push(x, y, z);
      uvs.push(u, 1 - v);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sectors; s++) {
      const a = r * (sectors + 1) + s;
      const b = a + sectors + 1;
      idxs.push(a, a + 1, b);
      idxs.push(a + 1, b + 1, b);
    }
  }
  return {
    vertices: new Float32Array(verts),
    normals:  new Float32Array(norms),
    uvs:      new Float32Array(uvs),
    indices:  makeIndexArray(idxs, verts.length / 3),
  };
}

export function createCylinder(rTop = 0.5, rBot = 0.5, height = 1, segments = 24) {
  const segs = max(3, segments | 0);
  const halfH = height / 2;
  const verts = [], norms = [], uvs = [], idxs = [];

  const slant = height > 1e-6 ? (rBot - rTop) / height : 0;
  const nLen = sqrt(1 + slant * slant) || 1;

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = u * 2 * PI;
    const ca = cos(a), sa = sin(a);
    const nx = ca / nLen, ny = slant / nLen, nz = sa / nLen;
    verts.push(ca * rBot, -halfH, sa * rBot);
    norms.push(nx, ny, nz);
    uvs.push(u, 0);

    verts.push(ca * rTop, halfH, sa * rTop);
    norms.push(nx, ny, nz);
    uvs.push(u, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idxs.push(a, b, c, b, d, c);
  }

  if (rTop > 1e-6) {
    const topCenter = verts.length / 3;
    verts.push(0, halfH, 0);
    norms.push(0, 1, 0);
    uvs.push(0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * 2 * PI;
      const ca = cos(a), sa = sin(a);
      verts.push(ca * rTop, halfH, sa * rTop);
      norms.push(0, 1, 0);
      uvs.push(0.5 + ca * 0.5, 0.5 + sa * 0.5);
    }
    for (let i = 0; i < segs; i++) {
      idxs.push(topCenter, topCenter + 2 + i, topCenter + 1 + i);
    }
  }

  if (rBot > 1e-6) {
    const botCenter = verts.length / 3;
    verts.push(0, -halfH, 0);
    norms.push(0, -1, 0);
    uvs.push(0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * 2 * PI;
      const ca = cos(a), sa = sin(a);
      verts.push(ca * rBot, -halfH, sa * rBot);
      norms.push(0, -1, 0);
      uvs.push(0.5 + ca * 0.5, 0.5 + sa * 0.5);
    }
    for (let i = 0; i < segs; i++) {
      idxs.push(botCenter, botCenter + 1 + i, botCenter + 2 + i);
    }
  }

  return {
    vertices: new Float32Array(verts),
    normals:  new Float32Array(norms),
    uvs:      new Float32Array(uvs),
    indices:  makeIndexArray(idxs, verts.length / 3),
  };
}

export function createCone(radius = 0.5, height = 1, segments = 24) {
  return createCylinder(0, radius, height, segments);
}

export function createPyramid(baseSize = 1, height = 1) {
  const hs = baseSize / 2;
  const hh = height / 2;
  const apex = [0, hh, 0];
  const corners = [
    [-hs, -hh,  hs],
    [ hs, -hh,  hs],
    [ hs, -hh, -hs],
    [-hs, -hh, -hs],
  ];
  const verts = [], norms = [], uvs = [], idxs = [];

  for (let i = 0; i < 4; i++) {
    const c0 = corners[i];
    const c1 = corners[(i + 1) % 4];
    const e1 = vec3Sub(c1, c0);
    const e2 = vec3Sub(apex, c0);
    const fn = vec3Normalize(vec3Cross(e1, e2));
    const base = verts.length / 3;
    verts.push(...c0, ...c1, ...apex);
    norms.push(...fn, ...fn, ...fn);
    uvs.push(0, 0, 1, 0, 0.5, 1);
    idxs.push(base, base + 1, base + 2);
  }

  // Base quad (-Y)
  const bIdx = verts.length / 3;
  verts.push(...corners[3], ...corners[2], ...corners[1], ...corners[0]);
  norms.push(0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0);
  uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
  idxs.push(bIdx, bIdx + 1, bIdx + 2, bIdx, bIdx + 2, bIdx + 3);

  return {
    vertices: new Float32Array(verts),
    normals:  new Float32Array(norms),
    uvs:      new Float32Array(uvs),
    indices:  new Uint16Array(idxs),
  };
}

export function createTorus(majorRadius = 0.5, tubeRadius = 0.15, radialSegments = 16, tubularSegments = 32, arc = PI * 2) {
  const rSegs = max(4, radialSegments | 0);
  const tSegs = max(6, tubularSegments | 0);
  const verts = [], norms = [], uvs = [], idxs = [];

  for (let j = 0; j <= rSegs; j++) {
    const v = (j / rSegs) * PI * 2;
    const cv = cos(v), sv = sin(v);
    for (let i = 0; i <= tSegs; i++) {
      const u = (i / tSegs) * arc;
      const cu = cos(u), su = sin(u);
      // Lying flat in XZ plane (ideal for hole rims, glowing halos, arches via rotation)
      const x = (majorRadius + tubeRadius * cv) * cu;
      const y = tubeRadius * sv;
      const z = (majorRadius + tubeRadius * cv) * su;
      const nx = cv * cu;
      const ny = sv;
      const nz = cv * su;
      verts.push(x, y, z);
      norms.push(nx, ny, nz);
      uvs.push(i / tSegs, j / rSegs);
    }
  }

  for (let j = 1; j <= rSegs; j++) {
    for (let i = 1; i <= tSegs; i++) {
      const a = (tSegs + 1) * j + i - 1;
      const b = (tSegs + 1) * (j - 1) + i - 1;
      const c = (tSegs + 1) * (j - 1) + i;
      const d = (tSegs + 1) * j + i;
      idxs.push(a, d, b, b, d, c);
    }
  }

  return {
    vertices: new Float32Array(verts),
    normals:  new Float32Array(norms),
    uvs:      new Float32Array(uvs),
    indices:  makeIndexArray(idxs, verts.length / 3),
  };
}

export function createRing(innerRadius = 0.3, outerRadius = 0.5, segments = 32) {
  const segs = max(6, segments | 0);
  const verts = [], norms = [], uvs = [], idxs = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = u * PI * 2;
    const ca = cos(a), sa = sin(a);
    verts.push(ca * innerRadius, 0, sa * innerRadius);
    norms.push(0, 1, 0);
    uvs.push(u, 0);
    verts.push(ca * outerRadius, 0, sa * outerRadius);
    norms.push(0, 1, 0);
    uvs.push(u, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idxs.push(a, c, b, b, c, d);
  }
  return {
    vertices: new Float32Array(verts),
    normals:  new Float32Array(norms),
    uvs:      new Float32Array(uvs),
    indices:  makeIndexArray(idxs, verts.length / 3),
  };
}

export function createPlane(w = 10, d = 10, segsX = 1, segsZ = 1) {
  const sx = max(1, segsX | 0);
  const sz = max(1, segsZ | 0);
  const verts = [], norms = [], uvs = [], idxs = [];
  const hw = w / 2, hd = d / 2;
  for (let iz = 0; iz <= sz; iz++) {
    for (let ix = 0; ix <= sx; ix++) {
      const u = ix / sx;
      const v = iz / sz;
      verts.push(u * w - hw, 0, v * d - hd);
      norms.push(0, 1, 0);
      uvs.push(u, v);
    }
  }
  for (let iz = 0; iz < sz; iz++) {
    for (let ix = 0; ix < sx; ix++) {
      const a = iz * (sx + 1) + ix;
      const b = a + 1;
      const c = a + (sx + 1);
      const dIdx = c + 1;
      idxs.push(a, c, b, b, c, dIdx);
    }
  }
  return {
    vertices: new Float32Array(verts),
    normals:  new Float32Array(norms),
    uvs:      new Float32Array(uvs),
    indices:  makeIndexArray(idxs, verts.length / 3),
  };
}

/**
 * Creates a right-triangular wedge/ramp centered in [-w/2..w/2, -h/2..h/2, -d/2..d/2].
 * Low front edge at +d/2 (y = -h/2), rising smoothly to high back edge at -d/2 (y = +h/2).
 */
export function createRamp(w = 1, h = 0.5, d = 1) {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const hyp = hypot(h, d) || 1;
  const ny = d / hyp;
  const nz = h / hyp;

  const verts = [
    // 0..3: Sloped top face (+Z bottom to -Z top)
    -hw, -hh,  hd,   hw, -hh,  hd,   hw,  hh, -hd,  -hw,  hh, -hd,
    // 4..7: Bottom face (-Y)
    -hw, -hh, -hd,   hw, -hh, -hd,   hw, -hh,  hd,  -hw, -hh,  hd,
    // 8..11: Vertical back face (-Z)
     hw, -hh, -hd,  -hw, -hh, -hd,  -hw,  hh, -hd,   hw,  hh, -hd,
    // 12..14: Right triangular side (+X)
     hw, -hh,  hd,   hw, -hh, -hd,   hw,  hh, -hd,
    // 15..17: Left triangular side (-X)
    -hw, -hh, -hd,  -hw, -hh,  hd,  -hw,  hh, -hd,
  ];

  const norms = [
     0, ny, nz,   0, ny, nz,   0, ny, nz,   0, ny, nz,
     0, -1,  0,   0, -1,  0,   0, -1,  0,   0, -1,  0,
     0,  0, -1,   0,  0, -1,   0,  0, -1,   0,  0, -1,
     1,  0,  0,   1,  0,  0,   1,  0,  0,
    -1,  0,  0,  -1,  0,  0,  -1,  0,  0,
  ];

  const uvs = [
    0, 0,  1, 0,  1, 1,  0, 1,
    0, 0,  1, 0,  1, 1,  0, 1,
    0, 0,  1, 0,  1, 1,  0, 1,
    0, 0,  1, 0,  1, 1,
    0, 0,  1, 0,  0, 1,
  ];

  const idxs = [
    0, 1, 2,   0, 2, 3,
    4, 5, 6,   4, 6, 7,
    8, 9, 10,  8, 10, 11,
    12, 13, 14,
    15, 16, 17,
  ];

  return {
    vertices: new Float32Array(verts),
    normals:  new Float32Array(norms),
    uvs:      new Float32Array(uvs),
    indices:  new Uint16Array(idxs),
  };
}

export const createWedge = createRamp;

export function createTube(path, radius = 0.1, segments = 8) {
  if (!path || path.length < 2) {
    return createCylinder(radius, radius, 1, segments);
  }

  const segs = max(3, segments | 0);
  const verts = [], norms = [], uvs = [], idxs = [];
  const steps = path.length;
  const pts = path.map(p => toVec3(p));

  const tangents = [];
  for (let i = 0; i < steps; i++) {
    let t;
    if (i === 0) t = vec3Normalize(vec3Sub(pts[1], pts[0]));
    else if (i === steps - 1) t = vec3Normalize(vec3Sub(pts[i], pts[i - 1]));
    else t = vec3Normalize(vec3Sub(pts[i + 1], pts[i - 1]));
    tangents.push(t);
  }

  const t0 = tangents[0];
  const refUp = abs(t0[1]) < 0.98 ? [0, 1, 0] : [1, 0, 0];
  let prevNormal = vec3Normalize(vec3Cross(t0, refUp));
  let prevBinormal = vec3Cross(t0, prevNormal);

  for (let i = 0; i < steps; i++) {
    const T = tangents[i];
    let N = prevNormal;
    let B = prevBinormal;
    if (i > 0) {
      const v1 = vec3Sub(pts[i], pts[i - 1]);
      const c1 = vec3Dot(v1, v1);
      if (c1 > 1e-8) {
        const rL = vec3Sub(prevNormal, vec3Scale(v1, (2.0 / c1) * vec3Dot(v1, prevNormal)));
        const tL = vec3Sub(tangents[i - 1], vec3Scale(v1, (2.0 / c1) * vec3Dot(v1, tangents[i - 1])));
        const v2 = vec3Sub(T, tL);
        const c2 = vec3Dot(v2, v2);
        N = c2 > 1e-8
          ? vec3Normalize(vec3Sub(rL, vec3Scale(v2, (2.0 / c2) * vec3Dot(v2, rL))))
          : vec3Normalize(rL);
        B = vec3Cross(T, N);
      }
    }
    prevNormal = N;
    prevBinormal = B;

    const center = pts[i];
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const angle = u * 2 * PI;
      const ca = cos(angle), sa = sin(angle);
      const nx = N[0] * ca + B[0] * sa;
      const ny = N[1] * ca + B[1] * sa;
      const nz = N[2] * ca + B[2] * sa;
      verts.push(center[0] + nx * radius, center[1] + ny * radius, center[2] + nz * radius);
      norms.push(nx, ny, nz);
      uvs.push(u, i / (steps - 1));
    }
  }

  const ringStride = segs + 1;
  for (let i = 0; i < steps - 1; i++) {
    for (let s = 0; s < segs; s++) {
      const a = i * ringStride + s;
      const b = a + ringStride;
      const c = a + 1;
      const d = b + 1;
      idxs.push(a, c, b, c, d, b);
    }
  }

  return {
    vertices: new Float32Array(verts),
    normals:  new Float32Array(norms),
    uvs:      new Float32Array(uvs),
    indices:  makeIndexArray(idxs, verts.length / 3),
  };
}

// ============================================================================
// Shared Unit Geometry Cache & Course Mesh Factory
// ============================================================================

const _unitGeomCache = new Map();

function getUnitGeometry(type, def = {}) {
  const t = String(type || 'box').toLowerCase();
  if (t === 'tube' && def.path) {
    return createTube(def.path, def.radius ?? 0.08, def.segments ?? 10);
  }
  if (t === 'torus' && (def.majorRadius !== undefined || def.tubeRadius !== undefined)) {
    return createTorus(def.majorRadius ?? 0.5, def.tubeRadius ?? 0.12, 14, 28, def.arc ?? PI * 2);
  }
  if (_unitGeomCache.has(t)) return _unitGeomCache.get(t);

  let geom;
  switch (t) {
    case 'sphere':
      // Unit diameter (radius 0.5) so def.scale = [r*2, r*2, r*2] matches courses.js!
      geom = createSphere(0.5, 24);
      break;
    case 'cylinder':
      geom = createCylinder(0.5, 0.5, 1.0, 24);
      break;
    case 'cone':
      geom = createCone(0.5, 1.0, 24);
      break;
    case 'pyramid':
      geom = createPyramid(1.0, 1.0);
      break;
    case 'torus':
      geom = createTorus(0.4, 0.1, 14, 28);
      break;
    case 'ring':
      geom = createRing(0.35, 0.5, 28);
      break;
    case 'plane':
      geom = createPlane(1.0, 1.0, 1, 1);
      break;
    case 'ramp':
    case 'wedge':
      geom = createRamp(1.0, 1.0, 1.0);
      break;
    case 'box':
    default:
      geom = createBox(1.0, 1.0, 1.0);
      break;
  }
  _unitGeomCache.set(t, geom);
  return geom;
}

/**
 * Builds a ready-to-render `Mesh` from a `courses.js` plain mesh descriptor
 * (`{ type, position, rotation, scale, size, radius, height, color, emissiveColor, emissiveIntensity, surfaceType, ... }`).
 */
export function createCourseMesh(def = {}) {
  const geom = getUnitGeometry(def.type, def);
  const mat = new Material({
    baseColor: def.baseColor ?? def.color ?? [0.1, 0.1, 0.28, 1.0],
    emissiveColor: def.emissiveColor ?? def.emissive ?? def.color ?? [0, 0, 0],
    emissiveIntensity: def.emissiveIntensity ?? 0.25,
    surfaceType: def.surfaceType ?? 'default',
    wireframe: def.wireframe ?? false,
    opacity: def.opacity ?? 1.0,
    boostDirection: def.boostDirection ?? [0, -1],
  });
  const mesh = new Mesh(geom, mat);
  mesh._sharedGeometry = _unitGeomCache.has(String(def.type || 'box').toLowerCase());
  syncCourseMesh(mesh, def);
  return mesh;
}

/**
 * Synchronizes a `Mesh` node's transform & material properties from an animated `courses.js` descriptor.
 */
export function syncCourseMesh(mesh, def) {
  if (!mesh || !def) return mesh;
  if (def.position !== undefined) mesh.position = toVec3(def.position, [0, 0, 0]);
  if (def.rotation !== undefined) mesh.rotation = toVec3(def.rotation, [0, 0, 0]);

  if (def.scale !== undefined) {
    mesh.scale = toVec3(def.scale, [1, 1, 1]);
  } else if (def.size !== undefined) {
    mesh.scale = toVec3(def.size, [1, 1, 1]);
  } else if (def.radius !== undefined) {
    const d = def.radius * 2;
    const h = def.height !== undefined ? def.height : d;
    mesh.scale = [d, h, d];
  }

  if (def.visible !== undefined) mesh.visible = !!def.visible;
  if (def.color !== undefined || def.baseColor !== undefined) {
    mesh.material.baseColor = toVec4(def.baseColor ?? def.color, mesh.material.baseColor);
  }
  if (def.emissiveColor !== undefined || def.emissive !== undefined) {
    mesh.material.emissiveColor = toVec3(def.emissiveColor ?? def.emissive, mesh.material.emissiveColor);
  }
  if (def.emissiveIntensity !== undefined) {
    mesh.material.emissiveIntensity = def.emissiveIntensity;
  }
  if (def.opacity !== undefined) {
    mesh.material.opacity = def.opacity;
  }
  if (def.surfaceType !== undefined) {
    mesh.material.surfaceType = def.surfaceType;
  }
  if (def.boostDirection !== undefined) {
    mesh.material.boostDirection = def.boostDirection;
  }
  return mesh;
}

// ============================================================================
// High-Level Visual Helpers: Aiming Trajectory, Cup Flagstick Beacon & Particles
// ============================================================================

/**
 * Dynamic 3D Aiming Arrow & Multi-Bounce Trajectory Ribbon Helper.
 * Renders real 3D glowing neon dashes + 3D chevron arrowhead (works at any DPI on Windows ANGLE).
 */
export class TrajectoryLine extends SceneNode {
  constructor(opts = {}) {
    super();
    this.width = opts.width ?? 0.032;
    this.yOffset = opts.yOffset ?? 0.008;

    const ribbonMat = new Material({
      baseColor: [1, 1, 1, 1],
      emissiveColor: opts.color || [0.0, 0.953, 1.0],
      emissiveIntensity: 2.2,
      surfaceType: 'trajectory',
      opacity: 0.92,
      additive: true,
      doubleSided: true,
    });
    this.ribbonMesh = new Mesh(createPlane(0.03, 0.2, 1, 1), ribbonMat);
    this.ribbonMesh._dynamic = true;
    this.addChild(this.ribbonMesh);

    const tipMat = new Material({
      baseColor: opts.color || [0.0, 0.953, 1.0, 1.0],
      emissiveColor: opts.color || [0.0, 0.953, 1.0],
      emissiveIntensity: 2.4,
      surfaceType: 'holo',
      opacity: 0.95,
      additive: true,
    });
    this.tipMesh = new Mesh(createCone(0.034, 0.085, 12), tipMat);
    this.addChild(this.tipMesh);

    this.visible = false;
  }

  setColor(color) {
    const c3 = toVec3(color, [0, 0.953, 1]);
    this.ribbonMesh.material.emissiveColor = c3;
    this.tipMesh.material.baseColor = [c3[0], c3[1], c3[2], 1.0];
    this.tipMesh.material.emissiveColor = c3;
    return this;
  }

  /** Convenience helper when aiming with (ballPos, aimAngleRad, power 0..1, maxLen). */
  setAim(origin, angleRad, power = 0.5, maxLen = 1.6) {
    const o = toVec3(origin);
    const p = max(0.05, min(1.0, power));
    const len = 0.28 + p * maxLen;
    const dx = sin(angleRad);
    const dz = cos(angleRad);

    // Power-reactive synthwave color ramp: cyan -> hot pink -> sunset orange
    let col;
    if (p < 0.5) {
      col = vec3Lerp([0.0, 0.953, 1.0], [1.0, 0.176, 0.584], p * 2.0);
    } else {
      col = vec3Lerp([1.0, 0.176, 0.584], [1.0, 0.55, 0.18], (p - 0.5) * 2.0);
    }
    this.setColor(col);

    const pts = [];
    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      pts.push([o[0] + dx * len * f, o[1], o[2] + dz * len * f]);
    }
    return this.setPoints(pts, { color: col });
  }

  /** Updates the 3D ribbon geometry from an array of 3D polyline points (e.g. physics bounce preview). */
  setPoints(points, opts = {}) {
    if (!points || points.length < 2) {
      this.visible = false;
      return this;
    }
    if (opts.color) this.setColor(opts.color);

    const halfW = (opts.width ?? this.width) * 0.5;
    const yOff = opts.yOffset ?? this.yOffset;
    const pts = points.map(p => toVec3(p));

    const verts = [];
    const norms = [];
    const uvs = [];
    const idxs = [];

    let cumDist = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) cumDist += vec3Dist(pts[i], pts[i - 1]);
      let dir;
      if (i === 0) dir = vec3Sub(pts[1], pts[0]);
      else if (i === pts.length - 1) dir = vec3Sub(pts[i], pts[i - 1]);
      else dir = vec3Add(vec3Normalize(vec3Sub(pts[i], pts[i - 1])), vec3Normalize(vec3Sub(pts[i + 1], pts[i])));

      const dirXZ = hypot(dir[0], dir[2]);
      const rx = dirXZ > 1e-5 ? dir[2] / dirXZ : 1;
      const rz = dirXZ > 1e-5 ? -dir[0] / dirXZ : 0;

      const px = pts[i][0], py = pts[i][1] + yOff, pz = pts[i][2];
      verts.push(px - rx * halfW, py, pz - rz * halfW);
      verts.push(px + rx * halfW, py, pz + rz * halfW);
      norms.push(0, 1, 0, 0, 1, 0);
      // vUV.y in world-scaled dash units (~9 dashes per meter)
      const dashV = cumDist * 8.5;
      uvs.push(0, dashV, 1, dashV);

      if (i < pts.length - 1) {
        const base = i * 2;
        idxs.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }

    this.ribbonMesh.geometry = {
      vertices: new Float32Array(verts),
      normals:  new Float32Array(norms),
      uvs:      new Float32Array(uvs),
      indices:  makeIndexArray(idxs, verts.length / 3),
    };
    this.ribbonMesh.markDirty();

    // Orient 3D cone arrowhead at final point along final segment direction
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    const seg = vec3Normalize(vec3Sub(last, prev));
    const yaw = atan2(seg[0], seg[2]);
    this.tipMesh.position = [last[0], last[1] + yOff + 0.008, last[2]];
    // Cone points +Y by default; rotate +90deg around X then yaw around Y so apex points along (seg.x, 0, seg.z)
    this.tipMesh.rotation = [PI * 0.5, yaw, 0];
    this.tipMesh.visible = opts.showTip !== false;
    this.visible = true;
    return this;
  }

  hide() {
    this.visible = false;
    return this;
  }

  show() {
    this.visible = true;
    return this;
  }
}

export function createTrajectoryLine(opts) {
  return new TrajectoryLine(opts);
}

/**
 * Glowing 3D Hole Cup, Pulsing Turf Halo, Fiber-Optic Flagstick & Synthwave Pennant Beacon.
 */
export class CupBeacon extends SceneNode {
  constructor(opts = {}) {
    super();
    const radius = opts.radius ?? 0.055;
    const poleHeight = opts.poleHeight ?? 0.46;
    const rimColor = toVec3(opts.color ?? [0.0, 0.953, 1.0]);
    const flagColor = toVec3(opts.flagColor ?? [1.0, 0.176, 0.584]);
    this._time = 0;
    this._basePoleY = poleHeight * 0.5;
    this._poleHeight = poleHeight;

    // 1. Dark glowing vortex cup disc (slightly above floor top so hole reads unmistakably)
    this.cupDisc = new Mesh(
      createCylinder(radius * 0.96, radius * 0.96, 0.004, 24),
      new Material({
        baseColor: [0.01, 0.01, 0.03, 1.0],
        emissiveColor: rimColor,
        emissiveIntensity: 0.9,
        surfaceType: 'cup',
      })
    );
    this.cupDisc.position = [0, 0.002, 0];
    this.addChild(this.cupDisc);

    // 2. Glowing neon torus rim
    this.rimMesh = new Mesh(
      createTorus(radius, 0.0085, 12, 28),
      new Material({
        baseColor: [...rimColor, 1.0],
        emissiveColor: rimColor,
        emissiveIntensity: 2.2,
        surfaceType: 'metal',
      })
    );
    this.rimMesh.position = [0, 0.005, 0];
    this.addChild(this.rimMesh);

    // 3. Expanding holographic turf pulse ring
    this.pulseRing = new Mesh(
      createRing(radius * 1.25, radius * 1.55, 28),
      new Material({
        baseColor: [...flagColor, 0.75],
        emissiveColor: flagColor,
        emissiveIntensity: 1.8,
        surfaceType: 'holo',
        opacity: 0.65,
        additive: true,
        doubleSided: true,
      })
    );
    this.pulseRing.position = [0, 0.004, 0];
    this.addChild(this.pulseRing);

    // 4. Flagstick assembly (lifts slightly when ball gets close to the cup!)
    this.flagGroup = new SceneNode();
    this.addChild(this.flagGroup);

    this.poleMesh = new Mesh(
      createCylinder(0.0055, 0.0055, poleHeight, 10),
      new Material({
        baseColor: [0.85, 0.92, 1.0, 1.0],
        emissiveColor: rimColor,
        emissiveIntensity: 1.1,
        surfaceType: 'metal',
      })
    );
    this.poleMesh.position = [0, poleHeight * 0.5, 0];
    this.flagGroup.addChild(this.poleMesh);

    // Triangular synthwave laser pennant
    this.pennantMesh = new Mesh(
      createRamp(0.006, 0.095, 0.16),
      new Material({
        baseColor: [...flagColor, 0.9],
        emissiveColor: flagColor,
        emissiveIntensity: 2.1,
        surfaceType: 'holo',
        opacity: 0.9,
        doubleSided: true,
      })
    );
    this.pennantMesh.position = [0.08, poleHeight - 0.055, 0];
    this.pennantMesh.rotation = [0, PI * 0.5, 0];
    this.flagGroup.addChild(this.pennantMesh);

    // Floating spinning diamond beacon crown above pole
    this.beaconGem = new Mesh(
      createSphere(0.024, 6),
      new Material({
        baseColor: [1.0, 0.9, 0.4, 1.0],
        emissiveColor: flagColor,
        emissiveIntensity: 2.5,
        surfaceType: 'holo',
      })
    );
    this.beaconGem.position = [0, poleHeight + 0.055, 0];
    this.flagGroup.addChild(this.beaconGem);

    // Vertical soft light beam column
    this.beamMesh = new Mesh(
      createCylinder(radius * 0.45, radius * 0.85, poleHeight * 1.35, 16),
      new Material({
        baseColor: [...rimColor, 0.12],
        emissiveColor: rimColor,
        emissiveIntensity: 1.2,
        surfaceType: 'holo',
        opacity: 0.11,
        additive: true,
        doubleSided: true,
      })
    );
    this.beamMesh.position = [0, poleHeight * 0.67, 0];
    this.addChild(this.beamMesh);

    if (opts.position) this.position = toVec3(opts.position);
  }

  setPosition(pos) {
    this.position = toVec3(pos);
    return this;
  }

  update(dt = 1 / 60, ballPos = null) {
    this._time += dt;
    const t = this._time;

    // Pulse turf ring outward
    const wave = (t * 0.85) % 1.0;
    const ringScale = 1.0 + wave * 1.35;
    this.pulseRing.scale = [ringScale, 1, ringScale];
    this.pulseRing.material.opacity = (1.0 - wave) * 0.65;

    // Spin beacon gem & gentle pennant wave
    this.beaconGem.rotation = [0.35, t * 2.6, 0.35];
    this.beaconGem.position[1] = this._poleHeight + 0.055 + sin(t * 3.5) * 0.012;
    this.pennantMesh.rotation = [0, PI * 0.5 + sin(t * 4.2) * 0.14, 0];

    // Raise flagstick smoothly as active ball approaches the cup (classic arcade golf touch!)
    let targetLift = 0;
    if (ballPos) {
      const dist = vec3Dist(ballPos, this.position);
      if (dist < 0.45) {
        targetLift = (1.0 - dist / 0.45) * 0.22;
      }
    }
    const curY = this.flagGroup.position[1] || 0;
    this.flagGroup.position = [0, curY + (targetLift - curY) * min(1, dt * 10), 0];
  }
}

export function createCupBeacon(opts) {
  return new CupBeacon(opts);
}

export const createFlagstick = createCupBeacon;

/**
 * Lightweight 3D Batched Neon Particle Burst System.
 * Renders up to `maxParticles` camera-facing HDR sparks in a single instanced WebGL2 draw call!
 */
export class ParticleSystem extends SceneNode {
  constructor(maxParticles = 512) {
    super();
    this.maxParticles = max(16, maxParticles | 0);
    this.particles = [];
    this._instanceData = new Float32Array(this.maxParticles * 9); // center(3) + color(4) + sizeRot(2)
    this._activeCount = 0;
    this._vao = null;
    this._quadBuf = null;
    this._instBuf = null;
  }

  clear() {
    this.particles.length = 0;
    this._activeCount = 0;
    return this;
  }

  emitBurst(posIn, opts = {}) {
    const pos = toVec3(posIn);
    const count = opts.count ?? 24;
    const baseColor = toVec3(opts.color ?? [1.0, 0.176, 0.584]);
    const altColor = opts.altColor ? toVec3(opts.altColor) : null;
    const speedMin = opts.speedMin ?? 0.4;
    const speedMax = opts.speedMax ?? 2.2;
    const dir = opts.direction ? vec3Normalize(opts.direction) : [0, 1, 0];
    const spread = opts.spread ?? 1.0; // 0 = laser beam, 1 = hemisphere/omni
    const gravity = opts.gravity ?? -3.8;
    const lifeMin = opts.lifeMin ?? 0.28;
    const lifeMax = opts.lifeMax ?? 0.72;
    const sizeMin = opts.sizeMin ?? 0.014;
    const sizeMax = opts.sizeMax ?? 0.036;
    const floorY = opts.floorY ?? null;

    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) {
        this.particles.shift();
      }
      const rx = (Math.random() * 2 - 1);
      const ry = (Math.random() * 2 - 1);
      const rz = (Math.random() * 2 - 1);
      const randDir = vec3Normalize([rx, abs(ry) * 0.7 + 0.15, rz]);
      const launchDir = vec3Normalize(vec3Lerp(dir, randDir, spread));
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const col = (altColor && (i % 2 === 1)) ? altColor : baseColor;
      const maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);

      this.particles.push({
        x: pos[0] + (Math.random() - 0.5) * 0.02,
        y: pos[1] + 0.01 + Math.random() * 0.02,
        z: pos[2] + (Math.random() - 0.5) * 0.02,
        vx: launchDir[0] * spd,
        vy: launchDir[1] * spd + (opts.upBias ?? 0.25),
        vz: launchDir[2] * spd,
        r: col[0],
        g: col[1],
        b: col[2],
        life: maxLife,
        maxLife,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        rot: Math.random() * PI * 2,
        rotSpeed: (Math.random() - 0.5) * 10.0,
        gravity,
        drag: opts.drag ?? 1.8,
        floorY,
      });
    }
    return this;
  }

  /** Crisp putter impact burst behind the ball. */
  emitPutt(pos, dir = [0, 0, -1], power = 0.5, color = PALETTE.hotPink) {
    const p = max(0.15, min(1.0, power));
    const d = toVec3(dir, [0, 0, -1]);
    return this.emitBurst(pos, {
      count: Math.round(10 + p * 20),
      color,
      altColor: PALETTE.cyan,
      direction: [-d[0], 0.35, -d[2]],
      spread: 0.45,
      speedMin: 0.4 * p,
      speedMax: 1.8 * p,
      upBias: 0.18,
      lifeMin: 0.2,
      lifeMax: 0.48,
      sizeMin: 0.012,
      sizeMax: 0.028,
      floorY: toVec3(pos)[1] - 0.015,
    });
  }

  /** Metallic wall or pinball bumper spark burst. */
  emitBounce(pos, normal = [0, 1, 0], intensity = 0.7, color = PALETTE.orange) {
    const k = max(0.2, min(1.5, intensity));
    return this.emitBurst(pos, {
      count: Math.round(12 + k * 18),
      color,
      altColor: PALETTE.cyan,
      direction: normal,
      spread: 0.72,
      speedMin: 0.5 * k,
      speedMax: 2.4 * k,
      upBias: 0.3,
      lifeMin: 0.22,
      lifeMax: 0.55,
      sizeMin: 0.014,
      sizeMax: 0.034,
    });
  }

  /** Hyper-green/cyan chevron sparks when crossing a boost pad. */
  emitBoost(pos, dir = [0, 0, -1], color = PALETTE.neonGreen) {
    return this.emitBurst(pos, {
      count: 26,
      color,
      altColor: PALETTE.cyan,
      direction: dir,
      spread: 0.38,
      speedMin: 1.2,
      speedMax: 3.2,
      upBias: 0.22,
      gravity: -1.5,
      lifeMin: 0.25,
      lifeMax: 0.55,
      sizeMin: 0.015,
      sizeMax: 0.035,
    });
  }

  /** Stippled amber dust puff on sand trap impact. */
  emitSand(pos, color = PALETTE.sandAmber) {
    return this.emitBurst(pos, {
      count: 14,
      color,
      direction: [0, 1, 0],
      spread: 0.8,
      speedMin: 0.2,
      speedMax: 0.85,
      upBias: 0.25,
      gravity: -3.2,
      lifeMin: 0.25,
      lifeMax: 0.5,
      sizeMin: 0.012,
      sizeMax: 0.024,
    });
  }

  /** Celebratory 1984 synthwave arcade fountain when sinking a ball in the cup! */
  emitHoleSink(pos, playerColor = PALETTE.hotPink) {
    const p = toVec3(pos);
    this.emitBurst(p, {
      count: 65,
      color: playerColor,
      altColor: PALETTE.cyan,
      direction: [0, 1, 0],
      spread: 0.42,
      speedMin: 1.4,
      speedMax: 3.8,
      upBias: 0.85,
      gravity: -4.2,
      lifeMin: 0.55,
      lifeMax: 1.35,
      sizeMin: 0.018,
      sizeMax: 0.045,
      floorY: p[1],
    });
    this.emitBurst(p, {
      count: 35,
      color: PALETTE.sunGold,
      altColor: PALETTE.purple,
      direction: [0, 1, 0],
      spread: 0.75,
      speedMin: 0.8,
      speedMax: 2.6,
      upBias: 0.5,
      gravity: -3.5,
      lifeMin: 0.45,
      lifeMax: 1.15,
      sizeMin: 0.016,
      sizeMax: 0.038,
      floorY: p[1],
    });
    return this;
  }

  update(dt) {
    const safeDt = max(0, min(0.1, dt || 0));
    if (safeDt <= 0 || this.particles.length === 0) {
      this._activeCount = this.particles.length;
      return;
    }

    let writeIdx = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life -= safeDt;
      if (p.life <= 0) continue;

      const damp = max(0, 1 - p.drag * safeDt);
      p.vx *= damp;
      p.vz *= damp;
      p.vy += p.gravity * safeDt;

      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.z += p.vz * safeDt;
      p.rot += p.rotSpeed * safeDt;

      if (p.floorY !== null && p.y < p.floorY && p.vy < 0) {
        p.y = p.floorY;
        p.vy = -p.vy * 0.45;
      }

      const lifeRatio = clamp01(p.life / p.maxLife);
      const base = writeIdx * 9;
      this._instanceData[base]     = p.x;
      this._instanceData[base + 1] = p.y;
      this._instanceData[base + 2] = p.z;
      this._instanceData[base + 3] = p.r;
      this._instanceData[base + 4] = p.g;
      this._instanceData[base + 5] = p.b;
      this._instanceData[base + 6] = lifeRatio;
      this._instanceData[base + 7] = p.size * (0.35 + 0.65 * lifeRatio);
      this._instanceData[base + 8] = p.rot;

      this.particles[writeIdx] = p;
      writeIdx++;
    }
    this.particles.length = writeIdx;
    this._activeCount = writeIdx;
  }

  dispose(gl) {
    if (!gl) return;
    if (this._vao) { gl.deleteVertexArray(this._vao); this._vao = null; }
    if (this._quadBuf) { gl.deleteBuffer(this._quadBuf); this._quadBuf = null; }
    if (this._instBuf) { gl.deleteBuffer(this._instBuf); this._instBuf = null; }
  }
}

function clamp01(x) {
  return x < 0 ? 0 : (x > 1 ? 1 : x);
}

export function createParticleSystem(maxParticles = 512) {
  return new ParticleSystem(maxParticles);
}

// ============================================================================
// NeonRenderer — Main WebGL 2.0 Synthwave Multi-Pass Renderer
// ============================================================================

export class NeonRenderer {
  constructor(opts = {}) {
    /** @type {WebGL2RenderingContext|null} */
    this.gl = null;
    this.canvas = null;
    this.width = 0;
    this.height = 0;
    this.time = 0;
    this._lastTime = 0;
    this.hdrSupported = false;

    // Shader programs
    this._skyProg = null;
    this._gridProg = null;
    this._sceneProg = null;
    this._particleProg = null;
    this._brightProg = null;
    this._blurProg = null;
    this._compositeProg = null;

    // Framebuffers
    this._sceneFBO = null;
    this._brightFBO = null;
    this._blurFBOs = [null, null];

    // Fullscreen & Grid VAOs/VBOs
    this._fsQuadVAO = null;
    this._fsQuadBuf = null;
    this._gridVAO = null;
    this._gridPosBuf = null;
    this._gridIdxBuf = null;
    this._gridIndexCount = 0;

    // Lighting defaults
    this.dirLightDir   = vec3Normalize([-0.25, -0.85, -0.45]);
    this.dirLightColor = [0.92, 0.52, 0.85];  // synthwave sunset/moonlight tint
    this.ambientColor  = [0.14, 0.11, 0.28];  // readable twilight ambient
    this.pointLights   = [];                  // [{ position, color, range, intensity }]

    // Visual & Post-processing toggles
    this.skyEnabled     = opts.skyEnabled ?? true;
    this.showGrid       = opts.showGrid ?? true;
    this.gridHeight     = opts.gridHeight ?? -0.08;
    this.gridColor1     = [0.0, 0.953, 1.0];   // electric cyan
    this.gridColor2     = [1.0, 0.176, 0.584]; // hot pink
    this.bloomEnabled   = opts.bloomEnabled ?? true;
    this.bloomThreshold = opts.bloomThreshold ?? 0.62;
    this.bloomStrength  = opts.bloomStrength ?? 0.68;
    this.bloomPasses    = opts.bloomPasses ?? 4;
    this.crtEnabled     = opts.crtEnabled ?? true;

    // Reusable per-frame render queues (zero GC churn)
    this._opaqueQueue = [];
    this._transparentQueue = [];
    this._particleSystems = [];
  }

  /**
   * Initialize WebGL2 context, extensions, shaders, and HDR/LDR framebuffers.
   * @param {HTMLCanvasElement} canvas
   */
  init(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: true,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('NEONPUTT 84 requires WebGL 2.0');
    }
    this.gl = gl;

    // Detect floating-point color buffer support with clean RGBA8 fallback
    const extFloat = gl.getExtension('EXT_color_buffer_float');
    const extHalfFloat = gl.getExtension('EXT_color_buffer_half_float');
    this.hdrSupported = !!(extFloat || extHalfFloat);
    if (!this.hdrSupported) {
      // Lower bloom threshold slightly when running in LDR RGBA8 fallback
      this.bloomThreshold = 0.52;
    }

    // Compile all GLSL 300 ES shader programs
    this._skyProg = createProgram(gl, FULLSCREEN_VS, SKY_FS, { aPosition: 0 }, 'Sky');
    this._gridProg = createProgram(gl, GRID_VS, GRID_FS, { aPosition: 0 }, 'Grid');
    this._sceneProg = createProgram(gl, SCENE_VS, SCENE_FS, { aPosition: 0, aNormal: 1, aUV: 2 }, 'Scene');
    this._particleProg = createProgram(
      gl,
      PARTICLE_VS,
      PARTICLE_FS,
      { aCorner: 0, aCenter: 1, aColor: 2, aSizeRot: 3 },
      'Particles'
    );
    this._brightProg = createProgram(gl, FULLSCREEN_VS, BRIGHT_FS, { aPosition: 0 }, 'BrightPass');
    this._blurProg = createProgram(gl, FULLSCREEN_VS, BLUR_FS, { aPosition: 0 }, 'GaussianBlur');
    this._compositeProg = createProgram(gl, FULLSCREEN_VS, COMPOSITE_FS, { aPosition: 0 }, 'Composite');

    // Fullscreen quad VAO
    this._fsQuadVAO = gl.createVertexArray();
    gl.bindVertexArray(this._fsQuadVAO);
    this._fsQuadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this._fsQuadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Infinite grid ground plane VAO
    this._createGridVAO();

    // Allocate FBOs
    this.resize();

    // Base WebGL state
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.025, 0.018, 0.095, 1.0);

    return this;
  }

  _createGridVAO() {
    const gl = this.gl;
    const geo = createPlane(220, 220, 1, 1);
    this._gridVAO = gl.createVertexArray();
    gl.bindVertexArray(this._gridVAO);

    this._gridPosBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this._gridPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    this._gridIdxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._gridIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, gl.STATIC_DRAW);
    this._gridIndexCount = geo.indices.length;

    gl.bindVertexArray(null);
  }

  setCRT(enabled) {
    this.crtEnabled = !!enabled;
    return this.crtEnabled;
  }

  toggleCRT() {
    this.crtEnabled = !this.crtEnabled;
    return this.crtEnabled;
  }

  setBloom(enabled) {
    this.bloomEnabled = !!enabled;
    return this.bloomEnabled;
  }

  toggleBloom() {
    this.bloomEnabled = !this.bloomEnabled;
    return this.bloomEnabled;
  }

  /** Converts a `courses.js` `lights` array (`{ position, color, intensity, range }`) into renderer point lights. */
  setCourseLights(lights = []) {
    if (!Array.isArray(lights)) {
      this.pointLights = [];
      return this;
    }
    this.pointLights = lights.slice(0, 12).map(l => {
      const intensity = l.intensity ?? 1.0;
      const baseCol = toVec3(l.color, [1, 1, 1]);
      return {
        position: toVec3(l.position, [0, 0.5, 0]),
        color: [baseCol[0] * intensity, baseCol[1] * intensity, baseCol[2] * intensity],
        range: l.range ?? (2.2 + intensity * 1.4),
      };
    });
    return this;
  }

  createRenderTarget(w, h, opts = {}) {
    return createFBO(this.gl, w || this.width || 1, h || this.height || 1, {
      canFloat: this.hdrSupported,
      ...opts,
    });
  }

  resize(explicitW, explicitH) {
    const gl = this.gl;
    if (!gl || !this.canvas) return;
    const rawDpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
    const dpr = min(2, max(1, rawDpr));

    let w = explicitW || ((this.canvas.clientWidth || this.canvas.width || 960) * dpr) | 0;
    let h = explicitH || ((this.canvas.clientHeight || this.canvas.height || 540) * dpr) | 0;
    w = max(1, w);
    h = max(1, h);

    if (this.width === w && this.height === h && this._sceneFBO) return;
    this.width = w;
    this.height = h;
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;

    if (this._sceneFBO) {
      resizeFBO(gl, this._sceneFBO, w, h);
    } else {
      this._sceneFBO = createFBO(gl, w, h, { canFloat: this.hdrSupported, depth: true });
    }

    const bw = max(1, w >> 1);
    const bh = max(1, h >> 1);
    if (this._brightFBO) {
      resizeFBO(gl, this._brightFBO, bw, bh);
      resizeFBO(gl, this._blurFBOs[0], bw, bh);
      resizeFBO(gl, this._blurFBOs[1], bw, bh);
    } else {
      this._brightFBO = createFBO(gl, bw, bh, { canFloat: this.hdrSupported, depth: false });
      this._blurFBOs[0] = createFBO(gl, bw, bh, { canFloat: this.hdrSupported, depth: false });
      this._blurFBOs[1] = createFBO(gl, bw, bh, { canFloat: this.hdrSupported, depth: false });
    }
  }

  getGL() {
    return this.gl;
  }

  _ensureMeshGPU(mesh) {
    const gl = this.gl;
    const geo = mesh.geometry;
    if (!gl || !geo || !geo.vertices) return false;
    if (!mesh._dirty && mesh._vao) return true;

    const usage = mesh._dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
    if (!mesh._vao) {
      mesh._vao = gl.createVertexArray();
    }
    gl.bindVertexArray(mesh._vao);

    // Attribute 0: aPosition (vec3)
    if (!mesh._posBuf) mesh._posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh._posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo.vertices, usage);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    // Attribute 1: aNormal (vec3)
    if (geo.normals && geo.normals.length) {
      if (!mesh._normBuf) mesh._normBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh._normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geo.normals, usage);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    } else {
      gl.disableVertexAttribArray(1);
      gl.vertexAttrib3f(1, 0, 1, 0);
    }

    // Attribute 2: aUV (vec2)
    if (geo.uvs && geo.uvs.length) {
      if (!mesh._uvBuf) mesh._uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh._uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, geo.uvs, usage);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
    } else {
      gl.disableVertexAttribArray(2);
      gl.vertexAttrib2f(2, 0, 0);
    }

    // Element indices
    if (geo.indices && geo.indices.length) {
      if (!mesh._idxBuf) mesh._idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh._idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, usage);
      mesh._indexCount = geo.indices.length;
      mesh._indexType = (geo.indices instanceof Uint32Array) ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;

      // Build cached wireframe line index buffer only when wireframe is requested
      if (mesh.material && mesh.material.wireframe) {
        const triCount = (geo.indices.length / 3) | 0;
        const wireIndices = (mesh._indexType === gl.UNSIGNED_INT)
          ? new Uint32Array(triCount * 6)
          : new Uint16Array(triCount * 6);
        for (let t = 0; t < triCount; t++) {
          const i0 = geo.indices[t * 3];
          const i1 = geo.indices[t * 3 + 1];
          const i2 = geo.indices[t * 3 + 2];
          const wOff = t * 6;
          wireIndices[wOff]     = i0; wireIndices[wOff + 1] = i1;
          wireIndices[wOff + 2] = i1; wireIndices[wOff + 3] = i2;
          wireIndices[wOff + 4] = i2; wireIndices[wOff + 5] = i0;
        }
        if (!mesh._wireIdxBuf) mesh._wireIdxBuf = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh._wireIdxBuf);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, wireIndices, usage);
        mesh._wireIndexCount = wireIndices.length;
        // Restore triangle element buffer on VAO
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh._idxBuf);
      }
    } else {
      mesh._indexCount = 0;
    }

    gl.bindVertexArray(null);
    mesh._dirty = false;
    return true;
  }

  _collectNodes(node, cameraPos, dt) {
    if (!node || !node.visible) return;

    if (node instanceof ParticleSystem) {
      node.update(dt);
      if (node._activeCount > 0) {
        this._particleSystems.push(node);
      }
      return;
    }

    if (node instanceof Mesh && node.geometry) {
      const mat = node.material;
      const baseAlpha = (mat.baseColor[3] ?? 1.0) * (mat.opacity ?? 1.0);
      const isTransparent = mat.additive || baseAlpha < 0.995 || mat.getSurfaceCode() === 9;
      if (isTransparent) {
        const wx = node._worldMatrix[12], wy = node._worldMatrix[13], wz = node._worldMatrix[14];
        const dx = wx - cameraPos[0], dy = wy - cameraPos[1], dz = wz - cameraPos[2];
        node._camDistSq = dx * dx + dy * dy + dz * dz;
        this._transparentQueue.push(node);
      } else {
        this._opaqueQueue.push(node);
      }
    }

    if (node.children) {
      for (let i = 0; i < node.children.length; i++) {
        this._collectNodes(node.children[i], cameraPos, dt);
      }
    }
  }

  _bindSceneGlobals(viewMatrix, projMatrix, cameraPos) {
    const gl = this.gl;
    const prog = this._sceneProg;
    if (!prog) return false;
    gl.useProgram(prog);

    gl.uniformMatrix4fv(getU(prog, 'uView'), false, viewMatrix);
    gl.uniformMatrix4fv(getU(prog, 'uProjection'), false, projMatrix);
    gl.uniform3fv(getU(prog, 'uDirLightDir'), toVec3(this.dirLightDir, [-0.25, -0.85, -0.45]));
    gl.uniform3fv(getU(prog, 'uDirLightColor'), toVec3(this.dirLightColor, [0.92, 0.52, 0.85]));
    gl.uniform3fv(getU(prog, 'uAmbientColor'), toVec3(this.ambientColor, [0.14, 0.11, 0.28]));
    gl.uniform3fv(getU(prog, 'uCameraPos'), cameraPos);
    gl.uniform1f(getU(prog, 'uTime'), this.time);

    const numPL = min(this.pointLights.length, 12);
    gl.uniform1i(getU(prog, 'uNumPointLights'), numPL);
    for (let i = 0; i < numPL; i++) {
      const pl = this.pointLights[i];
      const intensity = pl.intensity ?? 1.0;
      const c = toVec3(pl.color, [1, 1, 1]);
      gl.uniform3fv(getU(prog, `uPointLightPos[${i}]`), toVec3(pl.position, [0, 0.5, 0]));
      gl.uniform3f(getU(prog, `uPointLightColor[${i}]`), c[0] * intensity, c[1] * intensity, c[2] * intensity);
      gl.uniform1f(getU(prog, `uPointLightRange[${i}]`), pl.range ?? 3.0);
    }
    return true;
  }

  _drawMeshBatch(meshes) {
    const gl = this.gl;
    const prog = this._sceneProg;
    if (!prog || meshes.length === 0) return;

    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i];
      if (!this._ensureMeshGPU(mesh)) continue;

      const mat = mesh.material;
      const model = mesh._worldMatrix;
      gl.uniformMatrix4fv(getU(prog, 'uModel'), false, model);
      gl.uniformMatrix4fv(getU(prog, 'uNormalMatrix'), false, mat4Transpose(mat4Invert(model)));

      gl.uniform4fv(getU(prog, 'uBaseColor'), toVec4(mat.baseColor, [0.5, 0.5, 0.6, 1.0]));
      gl.uniform3fv(getU(prog, 'uEmissiveColor'), toVec3(mat.emissiveColor, [0, 0, 0]));
      gl.uniform1f(getU(prog, 'uEmissiveIntensity'), mat.emissiveIntensity ?? 0);
      gl.uniform1f(getU(prog, 'uOpacity'), mat.opacity ?? 1.0);
      gl.uniform1i(getU(prog, 'uSurfaceType'), mat.getSurfaceCode());
      gl.uniform1f(getU(prog, 'uRoughness'), mat.roughness ?? 0.35);
      gl.uniform1f(getU(prog, 'uMetallic'), mat.metallic ?? 0.15);
      gl.uniform1f(getU(prog, 'uRimStrength'), mat.rimStrength ?? 0.25);

      const bd = mat.boostDirection || [0, -1];
      const bx = Array.isArray(bd) ? bd[0] : (bd.x ?? 0);
      const bz = Array.isArray(bd) ? (bd.length >= 3 ? bd[2] : bd[1]) : (bd.z ?? -1);
      gl.uniform2f(getU(prog, 'uBoostDir'), bx || 0, bz ?? -1);

      if (mat.cullBackfaces && !mat.doubleSided) {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
      } else {
        gl.disable(gl.CULL_FACE);
      }

      if (mat.additive) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      } else {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }

      gl.bindVertexArray(mesh._vao);
      if (mat.wireframe && mesh._wireIdxBuf && mesh._wireIndexCount > 0) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh._wireIdxBuf);
        gl.drawElements(gl.LINES, mesh._wireIndexCount, mesh._indexType, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh._idxBuf);
        if (mat.emissiveIntensity > 0) {
          gl.uniform1f(getU(prog, 'uOpacity'), (mat.opacity ?? 1.0) * 0.16);
          gl.drawElements(gl.TRIANGLES, mesh._indexCount, mesh._indexType, 0);
        }
      } else if (mesh._indexCount > 0) {
        gl.drawElements(gl.TRIANGLES, mesh._indexCount, mesh._indexType, 0);
      } else if (mesh.geometry && mesh.geometry.vertices) {
        gl.drawArrays(gl.TRIANGLES, 0, (mesh.geometry.vertices.length / 3) | 0);
      }
      gl.bindVertexArray(null);
    }

    gl.disable(gl.CULL_FACE);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  _renderSky(camera) {
    if (!this.skyEnabled || !this._skyProg) return;
    const gl = this.gl;
    const prog = this._skyProg;
    const { forward, right, up } = camera.getBasis();

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(prog);
    gl.uniform3fv(getU(prog, 'uCamForward'), forward);
    gl.uniform3fv(getU(prog, 'uCamRight'), right);
    gl.uniform3fv(getU(prog, 'uCamUp'), up);
    gl.uniform1f(getU(prog, 'uTanHalfFov'), tan(camera.fov * DEG * 0.5));
    gl.uniform1f(getU(prog, 'uAspect'), camera.aspect);
    gl.uniform1f(getU(prog, 'uTime'), this.time);

    this._fullscreenDraw();
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
  }

  _renderGrid(viewMatrix, projMatrix, cameraPos) {
    if (!this.showGrid || !this._gridProg) return;
    const gl = this.gl;
    const prog = this._gridProg;

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(prog);

    const gridX = floor(cameraPos[0] / 4) * 4;
    const gridZ = floor(cameraPos[2] / 4) * 4;
    const model = mat4Translate(gridX, this.gridHeight, gridZ);

    gl.uniformMatrix4fv(getU(prog, 'uModel'), false, model);
    gl.uniformMatrix4fv(getU(prog, 'uView'), false, viewMatrix);
    gl.uniformMatrix4fv(getU(prog, 'uProjection'), false, projMatrix);
    gl.uniform3fv(getU(prog, 'uGridColor1'), toVec3(this.gridColor1, [0, 0.953, 1]));
    gl.uniform3fv(getU(prog, 'uGridColor2'), toVec3(this.gridColor2, [1, 0.176, 0.584]));
    gl.uniform1f(getU(prog, 'uTime'), this.time);
    gl.uniform3fv(getU(prog, 'uCameraPos'), cameraPos);

    gl.bindVertexArray(this._gridVAO);
    gl.drawElements(gl.TRIANGLES, this._gridIndexCount, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
    gl.depthMask(true);
  }

  _renderParticles(camera, viewMatrix, projMatrix) {
    const gl = this.gl;
    const prog = this._particleProg;
    if (!prog || this._particleSystems.length === 0) return;

    const { right, up } = camera.getBasis();
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(prog);

    gl.uniformMatrix4fv(getU(prog, 'uView'), false, viewMatrix);
    gl.uniformMatrix4fv(getU(prog, 'uProjection'), false, projMatrix);
    gl.uniform3fv(getU(prog, 'uCamRight'), right);
    gl.uniform3fv(getU(prog, 'uCamUp'), up);

    for (let i = 0; i < this._particleSystems.length; i++) {
      const ps = this._particleSystems[i];
      if (ps._activeCount <= 0) continue;

      if (!ps._vao) {
        ps._vao = gl.createVertexArray();
        gl.bindVertexArray(ps._vao);

        ps._quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, ps._quadBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.vertexAttribDivisor(0, 0);

        ps._instBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, ps._instBuf);
        gl.bufferData(gl.ARRAY_BUFFER, ps._instanceData.byteLength, gl.DYNAMIC_DRAW);

        const stride = 9 * 4;
        // aCenter (vec3)
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 0);
        gl.vertexAttribDivisor(1, 1);
        // aColor (vec4)
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 12);
        gl.vertexAttribDivisor(2, 1);
        // aSizeRot (vec2)
        gl.enableVertexAttribArray(3);
        gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 28);
        gl.vertexAttribDivisor(3, 1);
      } else {
        gl.bindVertexArray(ps._vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, ps._instBuf);
      }

      gl.bufferSubData(gl.ARRAY_BUFFER, 0, ps._instanceData.subarray(0, ps._activeCount * 9));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ps._activeCount);
      gl.bindVertexArray(null);
    }

    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(true);
  }

  _fullscreenDraw() {
    const gl = this.gl;
    gl.bindVertexArray(this._fsQuadVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  _applyBloom() {
    if (!this.bloomEnabled || !this._brightProg || !this._blurProg) return;
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    // 1) Bright-pass threshold
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._brightFBO.framebuffer);
    gl.viewport(0, 0, this._brightFBO.width, this._brightFBO.height);
    gl.useProgram(this._brightProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._sceneFBO.texture);
    gl.uniform1i(getU(this._brightProg, 'uTexture'), 0);
    gl.uniform1f(getU(this._brightProg, 'uThreshold'), this.bloomThreshold);
    this._fullscreenDraw();

    // 2) Separable Gaussian blur ping-pong
    let readFBO = this._brightFBO;
    const blurProg = this._blurProg;
    gl.useProgram(blurProg);
    gl.uniform1i(getU(blurProg, 'uTexture'), 0);

    const passes = max(1, min(8, this.bloomPasses | 0));
    for (let i = 0; i < passes; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this._blurFBOs[0].framebuffer);
      gl.viewport(0, 0, this._blurFBOs[0].width, this._blurFBOs[0].height);
      gl.bindTexture(gl.TEXTURE_2D, readFBO.texture);
      gl.uniform2f(getU(blurProg, 'uDirection'), 1.0 / this._blurFBOs[0].width, 0.0);
      this._fullscreenDraw();

      gl.bindFramebuffer(gl.FRAMEBUFFER, this._blurFBOs[1].framebuffer);
      gl.viewport(0, 0, this._blurFBOs[1].width, this._blurFBOs[1].height);
      gl.bindTexture(gl.TEXTURE_2D, this._blurFBOs[0].texture);
      gl.uniform2f(getU(blurProg, 'uDirection'), 0.0, 1.0 / this._blurFBOs[1].height);
      this._fullscreenDraw();

      readFBO = this._blurFBOs[1];
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
  }

  _composite() {
    const gl = this.gl;
    if (!this._compositeProg) return;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    gl.useProgram(this._compositeProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this._sceneFBO.texture);
    gl.uniform1i(getU(this._compositeProg, 'uScene'), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this._blurFBOs[1].texture);
    gl.uniform1i(getU(this._compositeProg, 'uBloom'), 1);

    gl.uniform1f(getU(this._compositeProg, 'uBloomStrength'), this.bloomEnabled ? this.bloomStrength : 0.0);
    gl.uniform1i(getU(this._compositeProg, 'uCrtEnabled'), this.crtEnabled ? 1 : 0);
    gl.uniform1f(getU(this._compositeProg, 'uTime'), this.time);
    gl.uniform2f(getU(this._compositeProg, 'uResolution'), this.width, this.height);

    this._fullscreenDraw();

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
  }

  /**
   * Render a complete synthwave frame: Skybox -> Opaque 3D Scene -> Infinite Grid -> Transparent/Holo -> Particles -> HDR Bloom -> CRT Composite.
   * @param {SceneNode} scene
   * @param {Camera} camera
   * @param {number} [dt]
   */
  render(scene, camera, dt) {
    const gl = this.gl;
    if (!gl || !camera) return;

    // Auto-sync canvas resize if layout dimensions changed
    this.resize();

    if (dt === undefined) {
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      dt = this._lastTime ? max(0, min(0.1, now - this._lastTime)) : 1 / 60;
      this._lastTime = now;
    }
    this.time += dt;

    camera.aspect = this.width / max(1, this.height);
    camera.update(dt);

    const viewMatrix = camera.getViewMatrix();
    const projMatrix = camera.getProjectionMatrix();
    const cameraPos = toVec3(camera._smoothPos, [0, 2, 4]);

    this._opaqueQueue.length = 0;
    this._transparentQueue.length = 0;
    this._particleSystems.length = 0;

    if (scene) {
      scene.updateWorldMatrix(null);
      this._collectNodes(scene, cameraPos, dt);
    }

    // ---- Pass 1: Render HDR Scene FBO ----
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._sceneFBO.framebuffer);
    gl.viewport(0, 0, this.width, this.height);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1A) Synthwave Sunset Skybox, Sun, Stars & Wireframe Mountains
    this._renderSky(camera);

    // 1B) Opaque 3D Course & Golf Balls (writes depth)
    if (this._opaqueQueue.length > 0 && this._bindSceneGlobals(viewMatrix, projMatrix, cameraPos)) {
      gl.depthMask(true);
      this._drawMeshBatch(this._opaqueQueue);
    }

    // 1C) Infinite Anti-Aliased Synthwave Grid Floor (depth-tested against opaque course!)
    this._renderGrid(viewMatrix, projMatrix, cameraPos);

    // 1D) Transparent / Holographic / Trajectory Nodes (sorted back-to-front, depthMask false)
    if (this._transparentQueue.length > 0 && this._bindSceneGlobals(viewMatrix, projMatrix, cameraPos)) {
      this._transparentQueue.sort((a, b) => b._camDistSq - a._camDistSq);
      gl.depthMask(false);
      this._drawMeshBatch(this._transparentQueue);
      gl.depthMask(true);
    }

    // 1E) Batched 3D Neon Sparks & Particle Bursts
    if (this._particleSystems.length > 0) {
      this._renderParticles(camera, viewMatrix, projMatrix);
    }

    // ---- Pass 2: HDR Bright-Pass + Separable Gaussian Bloom ----
    this._applyBloom();

    // ---- Pass 3: ACES Filmic + Synthwave CRT Composite ----
    this._composite();
  }

  /** Cleanly releases GPU VAOs/buffers attached to a scene subtree (e.g. when switching courses). */
  disposeSceneGPU(rootNode) {
    const gl = this.gl;
    if (!gl || !rootNode || typeof rootNode.traverse !== 'function') return;
    rootNode.traverse(node => {
      if (typeof node.dispose === 'function') {
        node.dispose(gl);
      }
    });
  }

  /** Full WebGL resource cleanup (FBOs, textures, VAOs, buffers, shader programs). */
  destroy() {
    const gl = this.gl;
    if (!gl) return;

    deleteFBO(gl, this._sceneFBO);
    deleteFBO(gl, this._brightFBO);
    deleteFBO(gl, this._blurFBOs[0]);
    deleteFBO(gl, this._blurFBOs[1]);
    this._sceneFBO = null;
    this._brightFBO = null;
    this._blurFBOs = [null, null];

    if (this._fsQuadVAO) { gl.deleteVertexArray(this._fsQuadVAO); this._fsQuadVAO = null; }
    if (this._fsQuadBuf) { gl.deleteBuffer(this._fsQuadBuf); this._fsQuadBuf = null; }
    if (this._gridVAO) { gl.deleteVertexArray(this._gridVAO); this._gridVAO = null; }
    if (this._gridPosBuf) { gl.deleteBuffer(this._gridPosBuf); this._gridPosBuf = null; }
    if (this._gridIdxBuf) { gl.deleteBuffer(this._gridIdxBuf); this._gridIdxBuf = null; }

    const progs = [
      this._skyProg, this._gridProg, this._sceneProg,
      this._particleProg, this._brightProg, this._blurProg, this._compositeProg,
    ];
    for (const p of progs) {
      if (p) gl.deleteProgram(p);
    }
    this._skyProg = this._gridProg = this._sceneProg = null;
    this._particleProg = this._brightProg = this._blurProg = this._compositeProg = null;
    this.gl = null;
  }
}

export default NeonRenderer;
