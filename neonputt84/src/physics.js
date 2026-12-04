// ============================================================================
// NEONPUTT '84 — 240Hz Fixed-Timestep 3D Mini-Golf Physics Engine
// Pure vanilla ES module — zero external dependencies
// Supports AABB, rotated OBB (ramps, banked walls, spinning windmill blades),
// Sphere bumpers, Cylinders, Planes, TriMeshes, kinematic animated colliders,
// surface physics (grass, ice, sand, boost, metal, bumper), OOB & cup capture.
// ============================================================================

// ─── Vector Utilities (Array [x,y,z] with .x/.y/.z property accessors) ──────

export function attachXYZ(arr) {
  if (!arr || Object.prototype.hasOwnProperty.call(arr, 'x')) return arr;
  Object.defineProperties(arr, {
    x: { get() { return this[0]; }, set(v) { this[0] = v; }, enumerable: false, configurable: true },
    y: { get() { return this[1]; }, set(v) { this[1] = v; }, enumerable: false, configurable: true },
    z: { get() { return this[2]; }, set(v) { this[2] = v; }, enumerable: false, configurable: true },
  });
  return arr;
}

export function toVec3(v, fallback = [0, 0, 0]) {
  if (!v) return [fallback[0], fallback[1], fallback[2]];
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    return [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0];
  }
  if (typeof v === 'object') {
    return [Number(v.x) || 0, Number(v.y) || 0, Number(v.z) || 0];
  }
  return [fallback[0], fallback[1], fallback[2]];
}

export function vec3(x = 0, y = 0, z = 0) {
  return attachXYZ([x, y, z]);
}

export function vec3Add(a, b) {
  const va = Array.isArray(a) ? a : toVec3(a);
  const vb = Array.isArray(b) ? b : toVec3(b);
  return [va[0] + vb[0], va[1] + vb[1], va[2] + vb[2]];
}

export function vec3Sub(a, b) {
  const va = Array.isArray(a) ? a : toVec3(a);
  const vb = Array.isArray(b) ? b : toVec3(b);
  return [va[0] - vb[0], va[1] - vb[1], va[2] - vb[2]];
}

export function vec3Scale(v, s) {
  const vv = Array.isArray(v) ? v : toVec3(v);
  return [vv[0] * s, vv[1] * s, vv[2] * s];
}

export function vec3Dot(a, b) {
  const va = Array.isArray(a) ? a : toVec3(a);
  const vb = Array.isArray(b) ? b : toVec3(b);
  return va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2];
}

export function vec3Cross(a, b) {
  const va = Array.isArray(a) ? a : toVec3(a);
  const vb = Array.isArray(b) ? b : toVec3(b);
  return [
    va[1] * vb[2] - va[2] * vb[1],
    va[2] * vb[0] - va[0] * vb[2],
    va[0] * vb[1] - va[1] * vb[0]
  ];
}

export function vec3LengthSq(v) {
  const vv = Array.isArray(v) ? v : toVec3(v);
  return vv[0] * vv[0] + vv[1] * vv[1] + vv[2] * vv[2];
}

export function vec3Length(v) {
  return Math.sqrt(vec3LengthSq(v));
}

export function vec3Normalize(v) {
  const vv = Array.isArray(v) ? v : toVec3(v);
  const len = Math.sqrt(vv[0] * vv[0] + vv[1] * vv[1] + vv[2] * vv[2]);
  if (len < 1e-10) return [0, 0, 0];
  const inv = 1.0 / len;
  return [vv[0] * inv, vv[1] * inv, vv[2] * inv];
}

export function vec3Lerp(a, b, t) {
  const va = Array.isArray(a) ? a : toVec3(a);
  const vb = Array.isArray(b) ? b : toVec3(b);
  return attachXYZ([
    va[0] + (vb[0] - va[0]) * t,
    va[1] + (vb[1] - va[1]) * t,
    va[2] + (vb[2] - va[2]) * t
  ]);
}

export function vec3Reflect(v, normal) {
  const vv = Array.isArray(v) ? v : toVec3(v);
  const nn = Array.isArray(normal) ? normal : toVec3(normal);
  const d = vec3Dot(vv, nn);
  return [
    vv[0] - 2 * d * nn[0],
    vv[1] - 2 * d * nn[1],
    vv[2] - 2 * d * nn[2]
  ];
}

export function vec3Copy(v) {
  const vv = Array.isArray(v) ? v : toVec3(v);
  return attachXYZ([vv[0], vv[1], vv[2]]);
}

export function vec3Set(target, src) {
  const s = Array.isArray(src) ? src : toVec3(src);
  target[0] = s[0];
  target[1] = s[1];
  target[2] = s[2];
  return target;
}

export function vec3Negate(v) {
  const vv = Array.isArray(v) ? v : toVec3(v);
  return [-vv[0], -vv[1], -vv[2]];
}

export function vec3DistSq(a, b) {
  const va = Array.isArray(a) ? a : toVec3(a);
  const vb = Array.isArray(b) ? b : toVec3(b);
  const dx = va[0] - vb[0], dy = va[1] - vb[1], dz = va[2] - vb[2];
  return dx * dx + dy * dy + dz * dz;
}

export function vec3Dist(a, b) {
  return Math.sqrt(vec3DistSq(a, b));
}

function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

function wrapAngleDelta(fromRad, toRad) {
  const d = toRad - fromRad;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

// ─── Constants ──────────────────────────────────────────────────────────────

export const FIXED_DT = 1 / 240;
export const GRAVITY = Object.freeze([0, -9.81, 0]);
export const DEFAULT_BALL_RADIUS = 0.02;
export const MAX_PUTT_SPEED = 11.0;
export const MAX_PUTT_FORCE = MAX_PUTT_SPEED;
export const MAX_VELOCITY = 24.0;
export const MAX_ACCUMULATOR = 0.1; // up to 24 steps per frame, spiral-of-death guard
export const VELOCITY_REST_THRESHOLD = 0.008;
export const DEFAULT_OOB_Y = -1.5;

// ─── Surface Types & Physics Parameters ─────────────────────────────────────

export const SurfaceType = Object.freeze({
  GRASS:  'grass',
  METAL:  'metal',
  ICE:    'ice',
  SAND:   'sand',
  BOOST:  'boost',
  BUMPER: 'bumper'
});

function normalizeSurface(s) {
  if (!s) return SurfaceType.GRASS;
  const low = String(s).toLowerCase();
  if (low === 'grass' || low === 'metal' || low === 'ice' || low === 'sand' || low === 'boost' || low === 'bumper') {
    return low;
  }
  return SurfaceType.GRASS;
}

// Rolling Coulomb friction (m/s^2) + viscous linear damping (1/s)
const SURFACE_FRICTION = {
  grass:  1.75,
  metal:  0.85,
  ice:    0.14,
  sand:   6.80,
  boost:  0.35,
  bumper: 0.85
};

const SURFACE_DRAG = {
  grass:  0.30,
  metal:  0.12,
  ice:    0.02,
  sand:   2.80,
  boost:  0.05,
  bumper: 0.12
};

const SURFACE_RESTITUTION = {
  grass:  0.45,
  metal:  0.82,
  ice:    0.35,
  sand:   0.20,
  boost:  0.55,
  bumper: 1.15
};

const SURFACE_PRIORITY = {
  grass:  0,
  metal:  1,
  ice:    2,
  sand:   3,
  bumper: 4,
  boost:  5
};

const DEFAULT_BOOST_ACCEL = 15.0; // m/s^2 acceleration while on boost pad

// ─── Collider Types ─────────────────────────────────────────────────────────

export const ColliderType = Object.freeze({
  AABB:     'aabb',
  OBB:      'obb',
  BOX:      'box',
  PLANE:    'plane',
  CYLINDER: 'cylinder',
  SPHERE:   'sphere',
  TRIMESH:  'trimesh'
});

function normalizeColliderType(t) {
  if (!t) return ColliderType.AABB;
  const low = String(t).toLowerCase();
  if (low === 'box') return ColliderType.OBB;
  if (low === 'aabb' || low === 'obb' || low === 'plane' || low === 'cylinder' || low === 'sphere' || low === 'trimesh') {
    return low;
  }
  return ColliderType.AABB;
}

// ─── Euler Rotation Helpers (Matches engine.js R = Rz * Ry * Rx) ────────────

function hasNonZeroRotation(rot) {
  return rot && (Math.abs(rot[0]) > 1e-6 || Math.abs(rot[1]) > 1e-6 || Math.abs(rot[2]) > 1e-6);
}

/**
 * Rotate local vector `v` by R = Rz(rz) * Ry(ry) * Rx(rx) -> world space
 */
export function rotateEulerXYZ(v, rot) {
  const rx = rot[0], ry = rot[1], rz = rot[2];
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);

  // Rx
  const x1 = v[0];
  const y1 = cx * v[1] - sx * v[2];
  const z1 = sx * v[1] + cx * v[2];

  // Ry
  const x2 = cy * x1 + sy * z1;
  const y2 = y1;
  const z2 = -sy * x1 + cy * z1;

  // Rz
  return [
    cz * x2 - sz * y2,
    sz * x2 + cz * y2,
    z2
  ];
}

/**
 * Inverse rotate world vector `v` by R^T = Rx(-rx) * Ry(-ry) * Rz(-rz) -> local space
 */
export function invRotateEulerXYZ(v, rot) {
  const rx = rot[0], ry = rot[1], rz = rot[2];
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);

  // Rz(-rz)
  const u2 = cz * v[0] + sz * v[1];
  const v2 = -sz * v[0] + cz * v[1];
  const w2 = v[2];

  // Ry(-ry)
  const u1 = cy * u2 - sy * w2;
  const v1 = v2;
  const w1 = sy * u2 + cy * w2;

  // Rx(-rx)
  return [
    u1,
    cx * v1 + sx * w1,
    -sx * v1 + cx * w1
  ];
}

/**
 * Convert Euler rates [drx/dt, dry/dt, drz/dt] at current `rot` into world angular velocity vector omega
 */
function eulerRatesToAngularVelocity(eulerRate, rot) {
  const ry = rot[1], rz = rot[2];
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const wx = eulerRate[0], wy = eulerRate[1], wz = eulerRate[2];

  // omega = [0,0,wz] + Rz(rz)*[0,wy,0] + Rz(rz)*Ry(ry)*[wx,0,0]
  return [
    -sz * wy + cz * cy * wx,
    cz * wy + sz * cy * wx,
    wz - sy * wx
  ];
}

// ─── Collider ───────────────────────────────────────────────────────────────

export class Collider {
  /**
   * @param {Object} opts
   * @param {string} [opts.type] - 'aabb' | 'obb' | 'box' | 'sphere' | 'cylinder' | 'plane' | 'trimesh'
   * @param {number[]|Object} [opts.position] - center [x, y, z]
   * @param {number[]|Object} [opts.rotation] - Euler [rx, ry, rz] in radians
   * @param {number[]} [opts.size] - FULL dimensions [width, height, depth] (matches mesh.scale)
   * @param {number[]} [opts.halfExtents] - optional explicit half-extents [hw, hh, hd]
   * @param {number[]} [opts.halfSize] - alias for halfExtents
   * @param {number} [opts.radius] - for sphere / cylinder
   * @param {number} [opts.height] - full height for cylinder
   * @param {number[]} [opts.normal] - plane normal
   * @param {number} [opts.d] - plane distance dot(normal, p) = d
   * @param {string} [opts.surfaceType] - 'grass' | 'ice' | 'sand' | 'boost' | 'metal' | 'bumper'
   * @param {number} [opts.restitution] - bounce coefficient
   * @param {number[]} [opts.boostDirection] - normalized direction for 'boost'
   * @param {number} [opts.boostForce] - acceleration magnitude for 'boost'
   * @param {number} [opts.bumperImpulse] - extra outward speed kick for active pinball bumpers
   * @param {boolean} [opts.animated] - whether collider moves/rotates kinematically
   * @param {boolean} [opts.isFloor] - hint that collider is a floor/ramp slab
   */
  constructor(opts = {}, sourceRef = null) {
    this._source = sourceRef;
    this.type = normalizeColliderType(opts.type);
    this._pos = vec3Copy(toVec3(opts.position, [0, 0, 0]));
    this._rot = vec3Copy(toVec3(opts.rotation, [0, 0, 0]));

    // Support both `size` (full [w,h,d] matching mesh.scale) and explicit `halfExtents` / `halfSize`
    const explicitHalf = opts.halfExtents || opts.halfSize;
    if (explicitHalf) {
      const h = toVec3(explicitHalf, [0.5, 0.5, 0.5]);
      this.halfExtents = [Math.abs(h[0]), Math.abs(h[1]), Math.abs(h[2])];
      this.size = [this.halfExtents[0] * 2, this.halfExtents[1] * 2, this.halfExtents[2] * 2];
    } else {
      const s = opts.size ? toVec3(opts.size, [1, 1, 1]) : [1, 1, 1];
      this.size = [Math.abs(s[0]), Math.abs(s[1]), Math.abs(s[2])];
      this.halfExtents = [this.size[0] * 0.5, this.size[1] * 0.5, this.size[2] * 0.5];
    }

    this.radius = opts.radius ?? 0.5;
    this.height = opts.height ?? 1.0;
    this.normal = opts.normal ? vec3Normalize(opts.normal) : [0, 1, 0];
    this.d = opts.d ?? 0;
    this.vertices = opts.vertices || [];
    this.triangles = opts.triangles || [];

    this.surfaceType = normalizeSurface(opts.surfaceType);
    this.restitution = opts.restitution ?? SURFACE_RESTITUTION[this.surfaceType] ?? 0.5;
    this.boostDirection = opts.boostDirection ? vec3Normalize(opts.boostDirection) : [0, 0, -1];
    this.boostForce = opts.boostForce ?? DEFAULT_BOOST_ACCEL;
    this.bumperImpulse = opts.bumperImpulse ?? (this.surfaceType === SurfaceType.BUMPER ? 2.2 : 0);
    this.animated = Boolean(opts.animated);
    this.isFloor = opts.isFloor ?? false;
    this.tag = opts.tag || '';

    // Kinematic state tracking
    this._stepPos = vec3Copy(this._pos);
    this._stepRot = vec3Copy(this._rot);
    this._syncStartPos = vec3Copy(this._pos);
    this._syncStartRot = vec3Copy(this._rot);
    this._syncTargetPos = vec3Copy(this._pos);
    this._syncTargetRot = vec3Copy(this._rot);
    this.linearVelocity = [0, 0, 0];
    this.angularVelocity = [0, 0, 0];
    this._isMoving = false;
  }

  get position() { return this._pos; }
  set position(v) { vec3Set(this._pos, v); }

  get rotation() { return this._rot; }
  set rotation(v) { vec3Set(this._rot, v); }

  /**
   * Capture external mutations on `this` or `this._source` before running `numSteps` of `stepDt`.
   */
  _beginSync(totalDt) {
    if (this._source) {
      if (this._source.position) vec3Set(this._pos, this._source.position);
      if (this._source.rotation) vec3Set(this._rot, this._source.rotation);
      if (this._source.size) {
        const s = this._source.size;
        this.size[0] = Math.abs(s[0]);
        this.size[1] = Math.abs(s[1]);
        this.size[2] = Math.abs(s[2]);
        this.halfExtents[0] = this.size[0] * 0.5;
        this.halfExtents[1] = this.size[1] * 0.5;
        this.halfExtents[2] = this.size[2] * 0.5;
      }
      if (this._source.radius !== undefined) this.radius = this._source.radius;
      if (this._source.surfaceType) this.surfaceType = normalizeSurface(this._source.surfaceType);
      if (this._source.boostDirection) this.boostDirection = vec3Normalize(this._source.boostDirection);
    }

    vec3Set(this._syncStartPos, this._stepPos);
    vec3Set(this._syncStartRot, this._stepRot);
    vec3Set(this._syncTargetPos, this._pos);

    const dRx = wrapAngleDelta(this._stepRot[0], this._rot[0]);
    const dRy = wrapAngleDelta(this._stepRot[1], this._rot[1]);
    const dRz = wrapAngleDelta(this._stepRot[2], this._rot[2]);
    this._syncTargetRot[0] = this._stepRot[0] + dRx;
    this._syncTargetRot[1] = this._stepRot[1] + dRy;
    this._syncTargetRot[2] = this._stepRot[2] + dRz;

    if (totalDt > 1e-8) {
      const dx = this._syncTargetPos[0] - this._syncStartPos[0];
      const dy = this._syncTargetPos[1] - this._syncStartPos[1];
      const dz = this._syncTargetPos[2] - this._syncStartPos[2];
      const movedPos = (dx * dx + dy * dy + dz * dz) > 1e-12;
      const movedRot = (dRx * dRx + dRy * dRy + dRz * dRz) > 1e-12;
      this._isMoving = movedPos || movedRot;

      if (this._isMoving) {
        const invDt = 1.0 / totalDt;
        this.linearVelocity = [dx * invDt, dy * invDt, dz * invDt];
        const eulerRate = [dRx * invDt, dRy * invDt, dRz * invDt];
        this.angularVelocity = eulerRatesToAngularVelocity(eulerRate, this._stepRot);
      } else {
        this.linearVelocity = [0, 0, 0];
        this.angularVelocity = [0, 0, 0];
      }
    }
  }

  /**
   * Advance kinematic pose to fraction `frac` in (0..1] of current sync window.
   */
  _advanceSync(frac) {
    if (!this._isMoving) {
      vec3Set(this._stepPos, this._syncTargetPos);
      vec3Set(this._stepRot, this._rot);
      return;
    }
    this._stepPos[0] = this._syncStartPos[0] + (this._syncTargetPos[0] - this._syncStartPos[0]) * frac;
    this._stepPos[1] = this._syncStartPos[1] + (this._syncTargetPos[1] - this._syncStartPos[1]) * frac;
    this._stepPos[2] = this._syncStartPos[2] + (this._syncTargetPos[2] - this._syncStartPos[2]) * frac;

    this._stepRot[0] = this._syncStartRot[0] + (this._syncTargetRot[0] - this._syncStartRot[0]) * frac;
    this._stepRot[1] = this._syncStartRot[1] + (this._syncTargetRot[1] - this._syncStartRot[1]) * frac;
    this._stepRot[2] = this._syncStartRot[2] + (this._syncTargetRot[2] - this._syncStartRot[2]) * frac;
  }

  /**
   * World velocity of a point on this collider due to its linear + angular velocity.
   */
  getPointVelocity(worldPoint) {
    if (!this._isMoving) return [0, 0, 0];
    const r = [
      worldPoint[0] - this._stepPos[0],
      worldPoint[1] - this._stepPos[1],
      worldPoint[2] - this._stepPos[2]
    ];
    const rotVel = vec3Cross(this.angularVelocity, r);
    return [
      this.linearVelocity[0] + rotVel[0],
      this.linearVelocity[1] + rotVel[1],
      this.linearVelocity[2] + rotVel[2]
    ];
  }
}

// ─── Ball ───────────────────────────────────────────────────────────────────

export class Ball {
  constructor(opts = {}) {
    const initPos = toVec3(opts.position, [0, 0.5, 0]);
    const initVel = toVec3(opts.velocity, [0, 0, 0]);
    this._pos = vec3Copy(initPos);
    this._prevPos = vec3Copy(initPos);
    this._vel = vec3Copy(initVel);
    this._lastSafePos = vec3Copy(initPos);

    this.radius = opts.radius ?? DEFAULT_BALL_RADIUS;
    this.mass = opts.mass ?? 0.0459; // regulation golf ball 45.9g
    this.playerIndex = opts.playerIndex ?? 0;

    this.onSurface = false;
    this.currentSurfaceType = SurfaceType.GRASS;
    this.groundNormal = [0, 1, 0];
    this.groundCollider = null;

    this.inHole = false;
    this.outOfBounds = false;
    this.oobCount = 0;
    this.restTimer = 0;
    this._lipOutCooldown = 0;
  }

  get position() { return this._pos; }
  set position(v) { vec3Set(this._pos, v); }

  get previousPosition() { return this._prevPos; }
  set previousPosition(v) { vec3Set(this._prevPos, v); }

  get _prevPosition() { return this._prevPos; }
  set _prevPosition(v) { vec3Set(this._prevPos, v); }

  get velocity() { return this._vel; }
  set velocity(v) { vec3Set(this._vel, v); }

  get lastSafePosition() { return this._lastSafePos; }
  set lastSafePosition(v) { vec3Set(this._lastSafePos, v); }

  saveSafePosition(pos) {
    vec3Set(this._lastSafePos, pos || this._pos);
  }

  isMoving() {
    if (this.inHole) return false;
    const speedSq = vec3LengthSq(this._vel);
    if (speedSq > VELOCITY_REST_THRESHOLD * VELOCITY_REST_THRESHOLD) return true;
    // Do not consider resting if airborne or on a steep slope where gravity overcomes friction
    if (!this.onSurface) return true;
    if (this.currentSurfaceType === SurfaceType.BOOST) return true;
    if (this.groundCollider && this.groundCollider._isMoving) return true;
    const ny = clamp(this.groundNormal[1], -1, 1);
    const sinTheta = Math.sqrt(Math.max(0, 1 - ny * ny));
    const downhillAccel = 9.81 * sinTheta;
    const staticHold = (SURFACE_FRICTION[this.currentSurfaceType] ?? 1.75) * 0.85;
    if (downhillAccel > staticHold) return true;
    return false;
  }

  reset(pos) {
    const p = toVec3(pos, [0, 0.02, 0]);
    vec3Set(this._pos, p);
    vec3Set(this._prevPos, p);
    vec3Set(this._lastSafePos, p);
    vec3Set(this._vel, [0, 0, 0]);
    this.onSurface = false;
    this.groundNormal = [0, 1, 0];
    this.groundCollider = null;
    this.inHole = false;
    this.outOfBounds = false;
    this.restTimer = 0;
  }

  /**
   * Smoothly interpolated render position between last and current 240Hz physics states.
   * @param {number} alpha - 0..1 interpolation factor from world.getInterpolationFactor()
   */
  getInterpolatedPosition(alpha = 1) {
    return vec3Lerp(this._prevPos, this._pos, clamp(alpha, 0, 1));
  }
}

// ─── Hole ───────────────────────────────────────────────────────────────────

export class Hole {
  constructor(opts = {}) {
    this._pos = vec3Copy(toVec3(opts.position, [0, 0, 0]));
    this.radius = opts.radius ?? 0.055;
    this.maxCaptureSpeed = opts.maxCaptureSpeed ?? 2.65;
  }

  get position() { return this._pos; }
  set position(v) { vec3Set(this._pos, v); }
}

// ─── Discrete Collision Primitives ──────────────────────────────────────────

function makeHit(normal, penetration, contactPoint, collider) {
  return {
    hit: true,
    normal,
    penetration,
    contactPoint,
    surfaceType: collider.surfaceType,
    restitution: collider.restitution,
    collider
  };
}

const NO_HIT = Object.freeze({ hit: false });

/**
 * Sphere vs Axis-Aligned Box in local space centered at origin with half-extents `h`.
 * Returns { hit, localNormal, penetration, localContact } or null.
 */
function sphereVsLocalBox(lp, radius, h) {
  // Broadphase reject in local space
  if (
    Math.abs(lp[0]) > h[0] + radius ||
    Math.abs(lp[1]) > h[1] + radius ||
    Math.abs(lp[2]) > h[2] + radius
  ) {
    return null;
  }

  const cx = clamp(lp[0], -h[0], h[0]);
  const cy = clamp(lp[1], -h[1], h[1]);
  const cz = clamp(lp[2], -h[2], h[2]);

  const dx = lp[0] - cx;
  const dy = lp[1] - cy;
  const dz = lp[2] - cz;
  const distSq = dx * dx + dy * dy + dz * dz;

  if (distSq >= radius * radius) return null;

  const dist = Math.sqrt(distSq);
  if (dist < 1e-8) {
    // Sphere center is inside box: push out along minimum penetration axis
    const px = h[0] - Math.abs(lp[0]);
    const py = h[1] - Math.abs(lp[1]);
    const pz = h[2] - Math.abs(lp[2]);

    if (py <= px && py <= pz) {
      const s = lp[1] >= 0 ? 1 : -1;
      return {
        localNormal: [0, s, 0],
        penetration: radius + py,
        localContact: [lp[0], s * h[1], lp[2]]
      };
    } else if (px <= py && px <= pz) {
      const s = lp[0] >= 0 ? 1 : -1;
      return {
        localNormal: [s, 0, 0],
        penetration: radius + px,
        localContact: [s * h[0], lp[1], lp[2]]
      };
    } else {
      const s = lp[2] >= 0 ? 1 : -1;
      return {
        localNormal: [0, 0, s],
        penetration: radius + pz,
        localContact: [lp[0], lp[1], s * h[2]]
      };
    }
  }

  const inv = 1.0 / dist;
  return {
    localNormal: [dx * inv, dy * inv, dz * inv],
    penetration: radius - dist,
    localContact: [cx, cy, cz]
  };
}

function ballVsBoxCollider(ballPos, ballRadius, collider) {
  const c = collider._stepPos;
  const rot = collider._stepRot;
  const h = collider.halfExtents;

  if (!hasNonZeroRotation(rot) && collider.type === ColliderType.AABB) {
    const lp = [ballPos[0] - c[0], ballPos[1] - c[1], ballPos[2] - c[2]];
    const res = sphereVsLocalBox(lp, ballRadius, h);
    if (!res) return NO_HIT;
    const contact = [c[0] + res.localContact[0], c[1] + res.localContact[1], c[2] + res.localContact[2]];
    return makeHit(res.localNormal, res.penetration, contact, collider);
  }

  // Rotated OBB (ramps, angled bank walls, rotating windmill blades, laser gates)
  const rel = [ballPos[0] - c[0], ballPos[1] - c[1], ballPos[2] - c[2]];
  const lp = invRotateEulerXYZ(rel, rot);
  const res = sphereVsLocalBox(lp, ballRadius, h);
  if (!res) return NO_HIT;

  const worldNormal = vec3Normalize(rotateEulerXYZ(res.localNormal, rot));
  const worldContactOffset = rotateEulerXYZ(res.localContact, rot);
  const contact = [
    c[0] + worldContactOffset[0],
    c[1] + worldContactOffset[1],
    c[2] + worldContactOffset[2]
  ];
  return makeHit(worldNormal, res.penetration, contact, collider);
}

function ballVsPlane(ballPos, ballRadius, collider) {
  const dist = vec3Dot(collider.normal, ballPos) - collider.d;
  const pen = ballRadius - dist;
  if (pen > 0) {
    const contact = [
      ballPos[0] - collider.normal[0] * dist,
      ballPos[1] - collider.normal[1] * dist,
      ballPos[2] - collider.normal[2] * dist
    ];
    return makeHit(vec3Copy(collider.normal), pen, contact, collider);
  }
  return NO_HIT;
}

function ballVsSphere(ballPos, ballRadius, collider) {
  const c = collider._stepPos;
  const dx = ballPos[0] - c[0];
  const dy = ballPos[1] - c[1];
  const dz = ballPos[2] - c[2];
  const distSq = dx * dx + dy * dy + dz * dz;
  const minDist = ballRadius + collider.radius;

  if (distSq >= minDist * minDist) return NO_HIT;
  if (distSq < 1e-12) {
    return makeHit([0, 1, 0], minDist, [c[0], c[1] + collider.radius, c[2]], collider);
  }
  const dist = Math.sqrt(distSq);
  const inv = 1.0 / dist;
  const normal = [dx * inv, dy * inv, dz * inv];
  const contact = [
    c[0] + normal[0] * collider.radius,
    c[1] + normal[1] * collider.radius,
    c[2] + normal[2] * collider.radius
  ];
  return makeHit(normal, minDist - dist, contact, collider);
}

function ballVsCylinder(ballPos, ballRadius, collider) {
  const c = collider._stepPos;
  const rot = collider._stepRot;
  const r = collider.radius;
  const halfH = collider.height * 0.5;

  // Support optional cylinder rotation via local space
  const hasRot = hasNonZeroRotation(rot);
  const rel = [ballPos[0] - c[0], ballPos[1] - c[1], ballPos[2] - c[2]];
  const lp = hasRot ? invRotateEulerXYZ(rel, rot) : rel;

  if (lp[1] < -(halfH + ballRadius) || lp[1] > (halfH + ballRadius)) return NO_HIT;

  const distXZ = Math.sqrt(lp[0] * lp[0] + lp[2] * lp[2]);
  if (distXZ >= r + ballRadius) return NO_HIT;

  // Closest point on solid cylinder in local space
  const clampedY = clamp(lp[1], -halfH, halfH);
  let clampedX = lp[0];
  let clampedZ = lp[2];
  if (distXZ > r && distXZ > 1e-8) {
    const scale = r / distXZ;
    clampedX *= scale;
    clampedZ *= scale;
  }

  const dx = lp[0] - clampedX;
  const dy = lp[1] - clampedY;
  const dz = lp[2] - clampedZ;
  const dSq = dx * dx + dy * dy + dz * dz;

  let localNormal, pen, localContact;
  if (dSq >= ballRadius * ballRadius) return NO_HIT;

  if (dSq < 1e-10) {
    // Center is inside cylinder
    const penSide = r - distXZ;
    const penCap = halfH - Math.abs(lp[1]);
    if (penCap < penSide) {
      const sy = lp[1] >= 0 ? 1 : -1;
      localNormal = [0, sy, 0];
      pen = ballRadius + penCap;
      localContact = [lp[0], sy * halfH, lp[2]];
    } else if (distXZ > 1e-8) {
      localNormal = [lp[0] / distXZ, 0, lp[2] / distXZ];
      pen = ballRadius + penSide;
      localContact = [localNormal[0] * r, lp[1], localNormal[2] * r];
    } else {
      localNormal = [1, 0, 0];
      pen = ballRadius + r;
      localContact = [r, lp[1], 0];
    }
  } else {
    const d = Math.sqrt(dSq);
    localNormal = [dx / d, dy / d, dz / d];
    pen = ballRadius - d;
    localContact = [clampedX, clampedY, clampedZ];
  }

  const worldNormal = hasRot ? vec3Normalize(rotateEulerXYZ(localNormal, rot)) : localNormal;
  const wcOff = hasRot ? rotateEulerXYZ(localContact, rot) : localContact;
  return makeHit(worldNormal, pen, [c[0] + wcOff[0], c[1] + wcOff[1], c[2] + wcOff[2]], collider);
}

function closestPointOnTriangle(p, a, b, c) {
  const ab = vec3Sub(b, a);
  const ac = vec3Sub(c, a);
  const ap = vec3Sub(p, a);

  const d1 = vec3Dot(ab, ap);
  const d2 = vec3Dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;

  const bp = vec3Sub(p, b);
  const d3 = vec3Dot(ab, bp);
  const d4 = vec3Dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;

  const cp = vec3Sub(p, c);
  const d5 = vec3Dot(ab, cp);
  const d6 = vec3Dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v];
  }

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w];
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w];
  }

  const denom = 1.0 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  return [
    a[0] + ab[0] * v + ac[0] * w,
    a[1] + ab[1] * v + ac[1] * w,
    a[2] + ab[2] * v + ac[2] * w
  ];
}

function ballVsTriMesh(ballPos, ballRadius, collider) {
  const verts = collider.vertices;
  const tris = collider.triangles;
  let bestPen = -Infinity;
  let bestNormal = null;
  let bestPoint = null;

  for (let i = 0; i < tris.length; i++) {
    const [i0, i1, i2] = tris[i];
    const a = verts[i0], b = verts[i1], c = verts[i2];
    const pt = closestPointOnTriangle(ballPos, a, b, c);
    const diff = vec3Sub(ballPos, pt);
    const distSq = vec3LengthSq(diff);
    if (distSq < ballRadius * ballRadius) {
      const dist = Math.sqrt(distSq);
      let normal;
      if (dist < 1e-8) {
        normal = vec3Normalize(vec3Cross(vec3Sub(b, a), vec3Sub(c, a)));
        if (vec3Dot(normal, vec3Sub(ballPos, a)) < 0) normal = vec3Negate(normal);
      } else {
        normal = vec3Scale(diff, 1.0 / dist);
      }
      const pen = ballRadius - dist;
      if (pen > bestPen) {
        bestPen = pen;
        bestNormal = normal;
        bestPoint = pt;
      }
    }
  }

  if (bestNormal) return makeHit(bestNormal, bestPen, bestPoint, collider);
  return NO_HIT;
}

function testBallColliderAt(ballPos, ballRadius, collider) {
  switch (collider.type) {
    case ColliderType.AABB:
    case ColliderType.OBB:
      return ballVsBoxCollider(ballPos, ballRadius, collider);
    case ColliderType.SPHERE:
      return ballVsSphere(ballPos, ballRadius, collider);
    case ColliderType.CYLINDER:
      return ballVsCylinder(ballPos, ballRadius, collider);
    case ColliderType.PLANE:
      return ballVsPlane(ballPos, ballRadius, collider);
    case ColliderType.TRIMESH:
      return ballVsTriMesh(ballPos, ballRadius, collider);
    default:
      return NO_HIT;
  }
}

// ─── Putt Impulse Helper ────────────────────────────────────────────────────

/**
 * Apply a putt velocity/impulse to a ball.
 * Supports BOTH signatures:
 *   1) putt(ball, directionVec, power0to1)  -> speed = clamp(power, 0, 1.5) * MAX_PUTT_SPEED
 *   2) putt(ball, velocityVec)              -> sets ball.velocity directly (capped to MAX_VELOCITY)
 */
export function putt(ball, dirOrVelocity, power) {
  if (!ball) return;
  if (ball.onSurface) {
    ball.saveSafePosition();
  }
  ball.inHole = false;
  ball.outOfBounds = false;
  ball.restTimer = 0;

  let vx, vy, vz;
  if (power !== undefined && power !== null) {
    const dir = vec3Normalize(toVec3(dirOrVelocity, [0, 0, -1]));
    const p = clamp(Number(power) || 0, 0, 1.5);
    const speed = p * MAX_PUTT_SPEED;
    vx = dir[0] * speed;
    vy = dir[1] * speed;
    vz = dir[2] * speed;
  } else {
    const v = toVec3(dirOrVelocity, [0, 0, 0]);
    vx = v[0];
    vy = v[1];
    vz = v[2];
  }

  // Project horizontal putt along current slope tangent if resting on a tilted ramp
  if (ball.onSurface && Math.abs(vy) < 1e-5 && ball.groundNormal[1] < 0.999) {
    const n = ball.groundNormal;
    const vn = vx * n[0] + vy * n[1] + vz * n[2];
    if (vn < 0) {
      const speedBefore = Math.sqrt(vx * vx + vz * vz);
      vx -= vn * n[0];
      vy -= vn * n[1];
      vz -= vn * n[2];
      const lenAfter = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (lenAfter > 1e-8) {
        const s = speedBefore / lenAfter;
        vx *= s; vy *= s; vz *= s;
      }
    }
  }

  const len = Math.sqrt(vx * vx + vy * vy + vz * vz);
  if (len > MAX_VELOCITY) {
    const scale = MAX_VELOCITY / len;
    vx *= scale; vy *= scale; vz *= scale;
  }
  vec3Set(ball.velocity, [vx, vy, vz]);
}

// ─── PhysicsWorld ───────────────────────────────────────────────────────────

export class PhysicsWorld {
  constructor(opts = {}) {
    this._balls = [];
    this._colliders = [];
    this._holes = [];

    this._accumulator = 0;
    this._interpolationFactor = 0;
    this.tickCount = 0;
    this.simTime = 0;

    this.bounds = opts.bounds || null; // optional { minX, maxX, minY, maxY, minZ, maxZ }
    this.oobY = opts.oobY ?? DEFAULT_OOB_Y;
    this.autoResetOOB = opts.autoResetOOB ?? true;

    this._collisionCallbacks = [];
    this._holeCallbacks = [];
    this._lipOutCallbacks = [];
    this._oobCallbacks = [];
    this._stepAnimationHook = null;
  }

  get balls() { return this._balls; }
  get colliders() { return this._colliders; }
  get holes() { return this._holes; }

  addBall(ball) {
    const b = ball instanceof Ball ? ball : new Ball(ball);
    if (!this._balls.includes(b)) {
      this._balls.push(b);
    }
    return b;
  }

  removeBall(ball) {
    const idx = this._balls.indexOf(ball);
    if (idx >= 0) this._balls.splice(idx, 1);
  }

  clearBalls() {
    this._balls.length = 0;
  }

  addCollider(colliderOrDef) {
    if (!colliderOrDef) return null;
    const col = colliderOrDef instanceof Collider
      ? colliderOrDef
      : new Collider(colliderOrDef, colliderOrDef);
    if (!this._colliders.includes(col)) {
      this._colliders.push(col);
    }
    return col;
  }

  removeCollider(collider) {
    const idx = this._colliders.findIndex(c => c === collider || c._source === collider);
    if (idx >= 0) this._colliders.splice(idx, 1);
  }

  clearColliders() {
    this._colliders.length = 0;
  }

  addHole(holeOrDef) {
    if (!holeOrDef) return null;
    const h = holeOrDef instanceof Hole ? holeOrDef : new Hole(holeOrDef);
    if (!this._holes.includes(h)) {
      this._holes.push(h);
    }
    return h;
  }

  setHole(holeOrDef) {
    this._holes.length = 0;
    return this.addHole(holeOrDef);
  }

  removeHole(hole) {
    const idx = this._holes.indexOf(hole);
    if (idx >= 0) this._holes.splice(idx, 1);
  }

  setBounds(bounds) {
    this.bounds = bounds || null;
  }

  /**
   * Optional per-240Hz-substep animation hook: fn(simTime, fixedDt)
   */
  setAnimationHook(fn) {
    this._stepAnimationHook = typeof fn === 'function' ? fn : null;
  }

  /**
   * Load colliders, hole, and bounds directly from a course object.
   */
  loadCourse(course) {
    this.clearColliders();
    this._holes.length = 0;
    if (!course) return;
    if (Array.isArray(course.colliders)) {
      for (let i = 0; i < course.colliders.length; i++) {
        this.addCollider(course.colliders[i]);
      }
    }
    if (course.hole) {
      this.addHole(course.hole);
    } else if (course.holePosition) {
      this.addHole({ position: course.holePosition, radius: course.holeRadius ?? 0.055 });
    }
    if (course.bounds) {
      this.setBounds(course.bounds);
    }
  }

  // ─── Event Listeners ──────────────────────────────────────────────────────

  onBallCollision(callback) {
    if (typeof callback === 'function') this._collisionCallbacks.push(callback);
  }

  onBallInHole(callback) {
    if (typeof callback === 'function') this._holeCallbacks.push(callback);
  }

  onLipOut(callback) {
    if (typeof callback === 'function') this._lipOutCallbacks.push(callback);
  }

  onOutOfBounds(callback) {
    if (typeof callback === 'function') this._oobCallbacks.push(callback);
  }

  isBallInHole(ball) {
    return Boolean(ball && ball.inHole);
  }

  consumeOutOfBounds(ball) {
    if (ball && ball.outOfBounds) {
      ball.outOfBounds = false;
      return true;
    }
    return false;
  }

  getInterpolationFactor() {
    return this._interpolationFactor;
  }

  // ─── 240Hz Fixed-Timestep Accumulator Loop ────────────────────────────────

  /**
   * Advance the physics simulation by frame delta `dt` seconds using FIXED_DT = 1/240.
   * @param {number} dt - elapsed real time in seconds
   * @returns {number} number of 240Hz steps executed
   */
  update(dt) {
    if (!(dt > 0) || !Number.isFinite(dt)) {
      this._interpolationFactor = clamp(this._accumulator / FIXED_DT, 0, 1);
      return 0;
    }

    const clampedDt = dt > MAX_ACCUMULATOR ? MAX_ACCUMULATOR : dt;
    this._accumulator += clampedDt;

    const stepsToRun = Math.floor(this._accumulator / FIXED_DT + 1e-12);
    if (stepsToRun <= 0) {
      this._interpolationFactor = clamp(this._accumulator / FIXED_DT, 0, 1);
      return 0;
    }

    // If caller updates course animations per render frame (no per-step hook),
    // smoothly interpolate kinematic colliders across all 240Hz steps in this frame!
    const useBatchSync = !this._stepAnimationHook;
    if (useBatchSync) {
      const totalSyncDt = stepsToRun * FIXED_DT;
      for (let c = 0; c < this._colliders.length; c++) {
        this._colliders[c]._beginSync(totalSyncDt);
      }
    }

    for (let s = 1; s <= stepsToRun; s++) {
      this.simTime += FIXED_DT;
      if (this._stepAnimationHook) {
        this._stepAnimationHook(this.simTime, FIXED_DT);
        for (let c = 0; c < this._colliders.length; c++) {
          this._colliders[c]._beginSync(FIXED_DT);
          this._colliders[c]._advanceSync(1.0);
        }
      } else {
        const frac = s / stepsToRun;
        for (let c = 0; c < this._colliders.length; c++) {
          this._colliders[c]._advanceSync(frac);
        }
      }

      this._stepFixed(FIXED_DT);
      this._accumulator -= FIXED_DT;
      this.tickCount++;
    }

    if (this._accumulator < 0) this._accumulator = 0;
    this._interpolationFactor = clamp(this._accumulator / FIXED_DT, 0, 1);
    return stepsToRun;
  }

  /**
   * Advance exactly one fixed step (useful for deterministic unit tests).
   */
  step(dt = FIXED_DT) {
    this.simTime += dt;
    if (this._stepAnimationHook) {
      this._stepAnimationHook(this.simTime, dt);
    }
    for (let c = 0; c < this._colliders.length; c++) {
      this._colliders[c]._beginSync(dt);
      this._colliders[c]._advanceSync(1.0);
    }
    this._stepFixed(dt);
    this.tickCount++;
  }

  // ─── Internal Fixed Step ──────────────────────────────────────────────────

  _stepFixed(dt) {
    for (let i = 0; i < this._balls.length; i++) {
      const ball = this._balls[i];
      vec3Set(ball._prevPos, ball._pos);

      if (ball.inHole) {
        vec3Set(ball._vel, [0, 0, 0]);
        continue;
      }

      // Check if resting on a non-moving, flat surface (still verify support & sweeping obstacles!)
      if (!ball.isMoving()) {
        // Check if an animated obstacle swept into the resting ball or floor moved away
        let disturbed = false;
        let stillSupported = false;
        for (let j = 0; j < this._colliders.length; j++) {
          const col = this._colliders[j];
          const testPos = [ball._pos[0], ball._pos[1] - 0.002, ball._pos[2]];
          const res = testBallColliderAt(testPos, ball.radius, col);
          if (res.hit) {
            if (col._isMoving) {
              disturbed = true;
              break;
            }
            if (res.normal[1] > 0.5) {
              stillSupported = true;
            }
          }
        }
        if (!disturbed && stillSupported) {
          vec3Set(ball._vel, [0, 0, 0]);
          this._checkHoles(ball, dt);
          continue;
        }
        ball.onSurface = stillSupported;
      }

      this._integrateBallSubstepped(ball, dt);
    }
  }

  _integrateBallSubstepped(ball, dt) {
    // Sub-step high-speed motion so displacements never exceed 0.45 * ball.radius (~9mm)
    // Guarantees zero tunneling even at 12-24 m/s against thin 0.02m-0.10m walls/floors!
    const speed = vec3Length(ball._vel);
    const maxStepDist = Math.max(0.006, ball.radius * 0.45);
    const subSteps = clamp(Math.ceil((speed * dt) / maxStepDist), 1, 16);
    const subDt = dt / subSteps;

    let emittedCollisionCollider = null;

    for (let sub = 0; sub < subSteps; sub++) {
      if (ball.inHole) break;

      // Carry ball horizontally if standing on a moving kinematic platform
      if (ball.onSurface && ball.groundCollider && ball.groundCollider._isMoving && ball.groundNormal[1] > 0.65) {
        const platVel = ball.groundCollider.getPointVelocity(ball._pos);
        ball._pos[0] += platVel[0] * subDt;
        ball._pos[2] += platVel[2] * subDt;
      }

      // 1) Gravity
      ball._vel[0] += GRAVITY[0] * subDt;
      ball._vel[1] += GRAVITY[1] * subDt;
      ball._vel[2] += GRAVITY[2] * subDt;

      // 2) Rolling surface friction & boost acceleration
      if (ball.onSurface) {
        const surf = ball.currentSurfaceType;
        const n = ball.groundNormal;

        // Boost pad directional acceleration (projected along surface tangent)
        if (surf === SurfaceType.BOOST && ball.groundCollider) {
          const bDir = ball.groundCollider.boostDirection || [0, 0, -1];
          const bForce = ball.groundCollider.boostForce ?? DEFAULT_BOOST_ACCEL;
          const bDotN = vec3Dot(bDir, n);
          const tangBoost = vec3Normalize([
            bDir[0] - bDotN * n[0],
            bDir[1] - bDotN * n[1],
            bDir[2] - bDotN * n[2]
          ]);
          ball._vel[0] += tangBoost[0] * bForce * subDt;
          ball._vel[1] += tangBoost[1] * bForce * subDt;
          ball._vel[2] += tangBoost[2] * bForce * subDt;
        }

        // Tangent velocity relative to ground normal
        const vn = vec3Dot(ball._vel, n);
        const tx = ball._vel[0] - vn * n[0];
        const ty = ball._vel[1] - vn * n[1];
        const tz = ball._vel[2] - vn * n[2];
        const tSpeed = Math.sqrt(tx * tx + ty * ty + tz * tz);

        if (tSpeed > 1e-8) {
          const coulomb = SURFACE_FRICTION[surf] ?? SURFACE_FRICTION.grass;
          const drag = SURFACE_DRAG[surf] ?? SURFACE_DRAG.grass;
          const decel = (coulomb + drag * tSpeed) * subDt;
          const newTSpeed = Math.max(0, tSpeed - decel);
          const factor = newTSpeed / tSpeed;
          ball._vel[0] = vn * n[0] + tx * factor;
          ball._vel[1] = vn * n[1] + ty * factor;
          ball._vel[2] = vn * n[2] + tz * factor;
        }
      }

      // 3) Velocity cap
      const vLen = vec3Length(ball._vel);
      if (vLen > MAX_VELOCITY) {
        const s = MAX_VELOCITY / vLen;
        ball._vel[0] *= s;
        ball._vel[1] *= s;
        ball._vel[2] *= s;
      }

      // 4) Advance position
      ball._pos[0] += ball._vel[0] * subDt;
      ball._pos[1] += ball._vel[1] * subDt;
      ball._pos[2] += ball._vel[2] * subDt;

      // 5) Multi-iteration collision detection & resolution
      // Resolve upward support contacts (floors & ramps) BEFORE walls/bumpers to eliminate internal seam snags!
      let supportedThisStep = false;
      let bestSupportPriority = -1;
      let bestSupportNormal = [0, 1, 0];
      let bestSupportCollider = null;

      const maxIter = 4;
      for (let iter = 0; iter < maxIter; iter++) {
        let hadHit = false;

        // Collect all overlapping colliders at current substep position
        const hits = [];
        for (let j = 0; j < this._colliders.length; j++) {
          const res = testBallColliderAt(ball._pos, ball.radius, this._colliders[j]);
          if (res.hit) hits.push(res);
        }
        if (hits.length === 0) break;

        // Sort so floor/ramp normals (highest normal.y) resolve first, then deepest penetration
        hits.sort((a, b) => {
          const aFloor = a.normal[1] > 0.5 ? 1 : 0;
          const bFloor = b.normal[1] > 0.5 ? 1 : 0;
          if (aFloor !== bFloor) return bFloor - aFloor;
          return b.penetration - a.penetration;
        });

        for (let hIdx = 0; hIdx < hits.length; hIdx++) {
          // Re-test against this collider since earlier resolution in this loop may have cleared overlap!
          const col = hits[hIdx].collider;
          const res = hIdx === 0 ? hits[0] : testBallColliderAt(ball._pos, ball.radius, col);
          if (!res.hit) continue;

          hadHit = true;
          const n = res.normal;

          // Positional depenetration
          const push = res.penetration + 1e-5;
          ball._pos[0] += n[0] * push;
          ball._pos[1] += n[1] * push;
          ball._pos[2] += n[2] * push;

          // Relative velocity with respect to kinematic collider at contact point
          const colVel = col.getPointVelocity(res.contactPoint);
          const rvx = ball._vel[0] - colVel[0];
          const rvy = ball._vel[1] - colVel[1];
          const rvz = ball._vel[2] - colVel[2];
          const vnRel = rvx * n[0] + rvy * n[1] + rvz * n[2];

          const isWalkable = n[1] > 0.52;

          if (vnRel < 0) {
            // Walkable floors/ramps: smooth slope projection without popping into the air on seams;
            // only bounce vertically when falling onto a floor from noticeable height.
            let e = res.restitution;
            if (isWalkable) {
              e = (-vnRel > 1.35) ? Math.min(e, 0.32) : 0.0;
            }

            const imp = -(1.0 + e) * vnRel;
            ball._vel[0] += n[0] * imp;
            ball._vel[1] += n[1] * imp;
            ball._vel[2] += n[2] * imp;

            // Optional active pinball bumper impulse (horizontal kick away from bumper)
            if (!isWalkable && col.bumperImpulse > 0) {
              const horizN = vec3Normalize([n[0], 0, n[2]]);
              ball._vel[0] += horizN[0] * col.bumperImpulse;
              ball._vel[2] += horizN[2] * col.bumperImpulse;
            }

            // Emit collision callback for walls, bumpers, sweepers, or hard floor drops (debounced per step)
            const impactSpeed = -vnRel;
            if ((!isWalkable && impactSpeed > 0.08) || impactSpeed > 1.35) {
              if (emittedCollisionCollider !== col) {
                emittedCollisionCollider = col;
                this._emitCollision(ball, col, n, impactSpeed);
              }
            }
          }

          if (isWalkable) {
            supportedThisStep = true;
            const prio = SURFACE_PRIORITY[res.surfaceType] ?? 0;
            if (prio >= bestSupportPriority) {
              bestSupportPriority = prio;
              bestSupportNormal = n;
              bestSupportCollider = col;
            }
          }
        }

        if (!hadHit) break;
      }

      if (supportedThisStep) {
        ball.onSurface = true;
        ball.groundNormal = bestSupportNormal;
        ball.groundCollider = bestSupportCollider;
        ball.currentSurfaceType = bestSupportCollider.surfaceType;
      } else {
        ball.onSurface = false;
        ball.groundCollider = null;
      }

      // 6) Check cup rim pull & hole capture
      this._checkHoles(ball, subDt);
      if (ball.inHole) break;

      // 7) Check Out-of-Bounds
      if (this._isOutOfBounds(ball)) {
        this._handleOutOfBounds(ball);
        break;
      }
    }

    // 8) Clean rest snap on flat surfaces when velocity decays below threshold
    if (!ball.inHole && ball.onSurface && !ball.isMoving()) {
      ball.restTimer += dt;
      if (ball.restTimer >= FIXED_DT * 2) {
        vec3Set(ball._vel, [0, 0, 0]);
      }
    } else {
      ball.restTimer = 0;
    }
  }

  _isOutOfBounds(ball) {
    const p = ball._pos;
    if (p[1] < this.oobY) return true;
    if (this.bounds) {
      const b = this.bounds;
      if (b.minY !== undefined && p[1] < b.minY) return true;
      if (b.maxY !== undefined && p[1] > b.maxY) return true;
      if (b.minX !== undefined && p[0] < b.minX) return true;
      if (b.maxX !== undefined && p[0] > b.maxX) return true;
      if (b.minZ !== undefined && p[2] < b.minZ) return true;
      if (b.maxZ !== undefined && p[2] > b.maxZ) return true;
    }
    return false;
  }

  _handleOutOfBounds(ball) {
    ball.outOfBounds = true;
    ball.oobCount++;
    const safePos = vec3Copy(ball._lastSafePos);
    this._emitOutOfBounds(ball, safePos);

    if (this.autoResetOOB) {
      vec3Set(ball._pos, safePos);
      vec3Set(ball._prevPos, safePos);
      vec3Set(ball._vel, [0, 0, 0]);
      ball.onSurface = false;
      ball.groundCollider = null;
    }
  }

  _checkHoles(ball, subDt) {
    if (ball._lipOutCooldown > 0) {
      ball._lipOutCooldown = Math.max(0, ball._lipOutCooldown - subDt);
    }

    for (let i = 0; i < this._holes.length; i++) {
      const hole = this._holes[i];
      const hp = hole._pos;

      // Vertical proximity check (prevents triggering hole from bridge/overpass above)
      const expectedBallY = hp[1] + ball.radius;
      if (Math.abs(ball._pos[1] - expectedBallY) > 0.085) continue;

      const dx = hp[0] - ball._pos[0];
      const dz = hp[2] - ball._pos[2];
      const distXZ = Math.sqrt(dx * dx + dz * dz);
      const rimRadius = hole.radius * 1.35;

      if (distXZ < rimRadius && distXZ > 1e-8 && ball._lipOutCooldown <= 0) {
        // Gentle cup rim gravity pull toward center
        const pullStrength = 4.2 * (1.0 - distXZ / rimRadius);
        ball._vel[0] += (dx / distXZ) * pullStrength * subDt;
        ball._vel[2] += (dz / distXZ) * pullStrength * subDt;
      }

      // Cup capture check
      if (distXZ <= hole.radius * 0.92 && ball._lipOutCooldown <= 0) {
        const hSpeed = Math.sqrt(ball._vel[0] * ball._vel[0] + ball._vel[2] * ball._vel[2]);
        if (hSpeed <= hole.maxCaptureSpeed) {
          ball.inHole = true;
          vec3Set(ball._pos, [hp[0], hp[1] - ball.radius * 0.4, hp[2]]);
          vec3Set(ball._prevPos, ball._pos);
          vec3Set(ball._vel, [0, 0, 0]);
          this._emitHole(ball, hole);
          return;
        } else {
          // Too fast -> realistic lip-out deflection across exit rim!
          const dirX = ball._vel[0] / hSpeed;
          const dirZ = ball._vel[2] / hSpeed;
          const perpX = -dirZ;
          const perpZ = dirX;
          ball._vel[0] = ball._vel[0] * 0.78 + perpX * 0.45;
          ball._vel[1] = Math.max(ball._vel[1], 0.24);
          ball._vel[2] = ball._vel[2] * 0.78 + perpZ * 0.45;
          // Advance past exit rim & set brief cooldown so single pass emits once cleanly
          ball._pos[0] = hp[0] + dirX * (hole.radius * 1.05);
          ball._pos[2] = hp[2] + dirZ * (hole.radius * 1.05);
          ball._lipOutCooldown = 0.20;
          this._emitLipOut(ball, hole);
        }
      }
    }
  }

  _emitCollision(ball, collider, normal, impactSpeed = 0) {
    for (let i = 0; i < this._collisionCallbacks.length; i++) {
      this._collisionCallbacks[i](ball, collider, normal, impactSpeed);
    }
  }

  _emitHole(ball, hole) {
    for (let i = 0; i < this._holeCallbacks.length; i++) {
      this._holeCallbacks[i](ball, hole);
    }
  }

  _emitLipOut(ball, hole) {
    for (let i = 0; i < this._lipOutCallbacks.length; i++) {
      this._lipOutCallbacks[i](ball, hole);
    }
  }

  _emitOutOfBounds(ball, safePos) {
    for (let i = 0; i < this._oobCallbacks.length; i++) {
      this._oobCallbacks[i](ball, safePos);
    }
  }
}

// ─── Trajectory Aiming Preview Helper ───────────────────────────────────────

/**
 * Simulate a non-destructive ghost ball trajectory through `world`'s static/current colliders
 * for 3D aiming dotted lines & bank-shot previews.
 *
 * @param {PhysicsWorld} world
 * @param {number[]|Object} startPos
 * @param {number[]|Object} velocity
 * @param {number} [steps=75] - number of preview sample points
 * @param {number} [sampleIntervalSteps=3] - 240Hz ticks per preview point (default 3 -> 80Hz samples, ~0.94s preview)
 * @returns {{ points: number[][], bounces: { position: number[], normal: number[] }[], hitHole: boolean }}
 */
export function simulateTrajectoryPreview(world, startPos, velocity, steps = 75, sampleIntervalSteps = 3) {
  const points = [toVec3(startPos)];
  const bounces = [];
  if (!world) return { points, bounces, hitHole: false };

  // Build isolated preview world sharing current collider snapshots without mutating live world
  const previewWorld = new PhysicsWorld({
    bounds: world.bounds,
    oobY: world.oobY,
    autoResetOOB: false
  });

  for (let i = 0; i < world._colliders.length; i++) {
    const c = world._colliders[i];
    const clone = new Collider({
      type: c.type,
      position: c._pos,
      rotation: c._rot,
      halfExtents: c.halfExtents,
      radius: c.radius,
      height: c.height,
      normal: c.normal,
      d: c.d,
      vertices: c.vertices,
      triangles: c.triangles,
      surfaceType: c.surfaceType,
      restitution: c.restitution,
      boostDirection: c.boostDirection,
      boostForce: c.boostForce,
      bumperImpulse: c.bumperImpulse,
      isFloor: c.isFloor
    });
    previewWorld._colliders.push(clone);
  }

  for (let i = 0; i < world._holes.length; i++) {
    const h = world._holes[i];
    previewWorld.addHole({ position: h._pos, radius: h.radius, maxCaptureSpeed: h.maxCaptureSpeed });
  }

  const ghost = new Ball({
    position: startPos,
    velocity: [0, 0, 0],
    radius: world._balls[0] ? world._balls[0].radius : DEFAULT_BALL_RADIUS
  });
  ghost.onSurface = true;
  previewWorld.addBall(ghost);
  putt(ghost, velocity);

  previewWorld.onBallCollision((_b, _col, normal) => {
    if (Math.abs(normal[1]) < 0.5 && bounces.length < 6) {
      bounces.push({ position: [ghost._pos[0], ghost._pos[1], ghost._pos[2]], normal: [...normal] });
    }
  });

  let hitHole = false;
  for (let s = 0; s < steps; s++) {
    for (let k = 0; k < sampleIntervalSteps; k++) {
      previewWorld._stepFixed(FIXED_DT);
      if (ghost.inHole || ghost.outOfBounds) break;
    }
    points.push([ghost._pos[0], ghost._pos[1], ghost._pos[2]]);
    if (ghost.inHole) {
      hitHole = true;
      break;
    }
    if (ghost.outOfBounds || !ghost.isMoving()) break;
  }

  return { points, bounces, hitHole };
}
