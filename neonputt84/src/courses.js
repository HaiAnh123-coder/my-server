// ============================================================================
// NEONPUTT '84 — 8 Animated Synthwave Mini-Golf Courses
// Pure vanilla ES module — zero external dependencies
// Every course features:
//   - Distinct 1984 synthwave theme, Par (2-5), cameraPreset, lights & bounds
//   - Flush OBB ramps (zero seam lips), continuous neon guardrails & bank walls
//   - Active keyframe animations driving BOTH visual meshes & physics colliders
// ============================================================================

import { attachXYZ } from './physics.js';

// ─── 1984 Synthwave Palette ─────────────────────────────────────────────────

export const COURSE_PALETTE = Object.freeze({
  HOT_PINK:      [1.000, 0.176, 0.584], // #ff2d95
  CYAN:          [0.000, 0.953, 1.000], // #00f3ff
  PURPLE:        [0.690, 0.149, 1.000], // #b026ff
  DARK_NAVY:     [0.045, 0.045, 0.175], // #0b0b2d
  DEEP_VIOLET:   [0.090, 0.035, 0.210],
  SUNSET_ORANGE: [1.000, 0.420, 0.208], // #ff6b35
  LASER_GOLD:    [1.000, 0.820, 0.220],
  NEON_GREEN:    [0.180, 1.000, 0.450],
  CHROME_SILVER: [0.680, 0.720, 0.820],
  SAND_AMBER:    [0.820, 0.580, 0.240],
  ICE_CRYSTAL:   [0.550, 0.900, 1.000],
  WHITE:         [1.000, 1.000, 1.000],
});

const {
  HOT_PINK, CYAN, PURPLE, DARK_NAVY, DEEP_VIOLET,
  SUNSET_ORANGE, LASER_GOLD, NEON_GREEN, CHROME_SILVER,
  SAND_AMBER, ICE_CRYSTAL
} = COURSE_PALETTE;

const FLOOR_THICKNESS = 0.06;
const DEFAULT_WALL_H = 0.16;
const DEFAULT_WALL_T = 0.08;
const DEFAULT_HOLE_RADIUS = 0.055;

export const TOTAL_COURSES = 8;

// ─── Internal Atomic CourseBuilder (Guarantees Mesh/Collider Index Sync) ────

class CourseBuilder {
  constructor(meta) {
    this.meta = meta;
    this.meshes = [];
    this.colliders = [];
    this.animations = [];
    this.lights = [];
  }

  addDecorMesh(meshDef) {
    const idx = this.meshes.length;
    this.meshes.push({
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: PURPLE,
      emissiveColor: PURPLE,
      emissiveIntensity: 0.5,
      surfaceType: 'metal',
      ...meshDef
    });
    return idx;
  }

  /**
   * Add a flat horizontal floor slab whose TOP surface is at `y`.
   */
  addFloor(x, z, w, d, y = 0, opts = {}) {
    const surfaceType = opts.surfaceType || 'grass';
    const t = opts.thickness ?? FLOOR_THICKNESS;
    const padX = opts.seamPadX ?? opts.seamPad ?? 0.006;
    const padZ = opts.seamPadZ ?? opts.seamPad ?? 0.006;
    const cy = y - t * 0.5;

    const defaultColor =
      surfaceType === 'sand' ? SAND_AMBER :
      surfaceType === 'ice' ? ICE_CRYSTAL :
      surfaceType === 'boost' ? NEON_GREEN :
      surfaceType === 'metal' ? DEEP_VIOLET : DARK_NAVY;

    const defaultEmissive =
      surfaceType === 'sand' ? SUNSET_ORANGE :
      surfaceType === 'ice' ? CYAN :
      surfaceType === 'boost' ? NEON_GREEN :
      opts.emissive || PURPLE;

    const meshIndex = this.meshes.length;
    this.meshes.push({
      type: 'box',
      position: [x, cy, z],
      rotation: [0, 0, 0],
      scale: [w, t, d],
      color: opts.color || defaultColor,
      emissiveColor: defaultEmissive,
      emissiveIntensity: opts.emissiveIntensity ?? (surfaceType === 'boost' ? 0.85 : surfaceType === 'ice' ? 0.38 : 0.22),
      surfaceType,
      ...(opts.boostDirection ? { boostDirection: opts.boostDirection } : {})
    });

    const colliderIndex = this.colliders.length;
    const col = {
      type: 'aabb',
      position: [x, cy, z],
      rotation: [0, 0, 0],
      size: [w + padX, t, d + padZ],
      surfaceType,
      isFloor: true,
      animated: Boolean(opts.animated)
    };
    if (opts.boostDirection) col.boostDirection = opts.boostDirection;
    if (opts.boostForce !== undefined) col.boostForce = opts.boostForce;
    if (opts.restitution !== undefined) col.restitution = opts.restitution;
    this.colliders.push(col);

    return { meshIndex, colliderIndex };
  }

  /**
   * Add a flush tilted OBB ramp along -Z from (zStart, yStart) to (zEnd, yEnd) where zStart > zEnd.
   * Top surface meets yStart at zStart and yEnd at zEnd with ZERO step lip!
   */
  addRampZ(x, zStart, zEnd, w, yStart, yEnd, opts = {}) {
    const run = zStart - zEnd;
    const midZ = (zStart + zEnd) * 0.5;
    const midY = (yStart + yEnd) * 0.5;
    const rise = yEnd - yStart;
    const hyp = Math.sqrt(run * run + rise * rise);
    const pitch = Math.atan2(rise, run);
    const t = opts.thickness ?? FLOOR_THICKNESS;
    const surfaceType = opts.surfaceType || 'metal';

    // Offset box center by -(t/2) * topNormal so top surface is exact line (zStart,yStart)->(zEnd,yEnd)
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const pos = [x, midY - (t * 0.5) * cosP, midZ - (t * 0.5) * sinP];

    const boostDir = surfaceType === 'boost'
      ? (opts.boostDirection || [0, rise / hyp, -run / hyp])
      : null;

    const meshIndex = this.meshes.length;
    this.meshes.push({
      type: 'box',
      position: [...pos],
      rotation: [pitch, 0, 0],
      scale: [w, t, hyp],
      color: opts.color || (surfaceType === 'boost' ? NEON_GREEN : surfaceType === 'ice' ? ICE_CRYSTAL : DEEP_VIOLET),
      emissiveColor: opts.emissive || (surfaceType === 'boost' ? NEON_GREEN : CYAN),
      emissiveIntensity: opts.emissiveIntensity ?? (surfaceType === 'boost' ? 0.85 : 0.35),
      surfaceType,
      ...(boostDir ? { boostDirection: boostDir } : {})
    });

    const colliderIndex = this.colliders.length;
    const col = {
      type: 'obb',
      position: [...pos],
      rotation: [pitch, 0, 0],
      size: [w + (opts.seamPadX ?? 0.006), t, hyp + (opts.seamPadZ ?? 0.008)],
      surfaceType,
      isFloor: true
    };
    if (boostDir) {
      col.boostDirection = boostDir;
      if (opts.boostForce !== undefined) col.boostForce = opts.boostForce;
    }
    this.colliders.push(col);

    return { meshIndex, colliderIndex };
  }

  /**
   * Add a flush tilted OBB ramp along +X from (xStart, yStart) to (xEnd, yEnd) where xEnd > xStart.
   */
  addRampX(xStart, xEnd, z, d, yStart, yEnd, opts = {}) {
    const run = xEnd - xStart;
    const midX = (xStart + xEnd) * 0.5;
    const midY = (yStart + yEnd) * 0.5;
    const rise = yEnd - yStart;
    const hyp = Math.sqrt(run * run + rise * rise);
    const roll = Math.atan2(rise, run);
    const t = opts.thickness ?? FLOOR_THICKNESS;
    const surfaceType = opts.surfaceType || 'metal';

    // Top normal of Rz(roll) * [0,1,0] is [-sin(roll), cos(roll), 0]
    const cosR = Math.cos(roll);
    const sinR = Math.sin(roll);
    const pos = [midX + (t * 0.5) * sinR, midY - (t * 0.5) * cosR, z];

    const meshIndex = this.meshes.length;
    this.meshes.push({
      type: 'box',
      position: [...pos],
      rotation: [0, 0, roll],
      scale: [hyp, t, d],
      color: opts.color || DEEP_VIOLET,
      emissiveColor: opts.emissive || CYAN,
      emissiveIntensity: opts.emissiveIntensity ?? 0.35,
      surfaceType
    });

    const colliderIndex = this.colliders.length;
    this.colliders.push({
      type: 'obb',
      position: [...pos],
      rotation: [0, 0, roll],
      size: [hyp + 0.008, t, d + 0.006],
      surfaceType,
      isFloor: true
    });

    return { meshIndex, colliderIndex };
  }

  /**
   * Add a neon guardrail / bank wall (supports rotated OBB via `opts.yaw`).
   */
  addWall(x, z, w, d, h = DEFAULT_WALL_H, baseY = 0, opts = {}) {
    const yaw = opts.yaw ?? 0;
    const rot = opts.rotation || [0, yaw, 0];
    const isRotated = Math.abs(rot[0]) > 1e-6 || Math.abs(rot[1]) > 1e-6 || Math.abs(rot[2]) > 1e-6;
    const cy = baseY + h * 0.5;
    const color = opts.color || HOT_PINK;
    const emissive = opts.emissive || color;

    const meshIndex = this.meshes.length;
    this.meshes.push({
      type: 'box',
      position: [x, cy, z],
      rotation: [...rot],
      scale: [w, h, d],
      color,
      emissiveColor: emissive,
      emissiveIntensity: opts.emissiveIntensity ?? 0.68,
      surfaceType: 'metal'
    });

    const colliderIndex = this.colliders.length;
    this.colliders.push({
      type: isRotated || opts.animated ? 'obb' : 'aabb',
      position: [x, cy, z],
      rotation: [...rot],
      size: [w, h, d],
      surfaceType: opts.surfaceType || 'metal',
      restitution: opts.restitution ?? 0.82,
      animated: Boolean(opts.animated)
    });

    return { meshIndex, colliderIndex };
  }

  /**
   * Add an arcade synth-pinball bumper (cylinder collider for crisp horizontal rebound + neon crown).
   */
  addBumper(x, z, r = 0.065, baseY = 0, opts = {}) {
    const h = opts.height ?? 0.11;
    const color = opts.color || SUNSET_ORANGE;
    const cy = baseY + h * 0.5;

    const meshIndex = this.meshes.length;
    this.meshes.push({
      type: 'cylinder',
      position: [x, cy, z],
      rotation: [0, 0, 0],
      scale: [r * 2, h, r * 2],
      color,
      emissiveColor: color,
      emissiveIntensity: opts.emissiveIntensity ?? 0.92,
      surfaceType: 'metal'
    });

    // Glowing dome cap on top of bumper
    const capIdx = this.addDecorMesh({
      type: 'sphere',
      position: [x, baseY + h, z],
      scale: [r * 1.7, r * 0.8, r * 1.7],
      color: CYAN,
      emissiveColor: color,
      emissiveIntensity: 1.0
    });

    const colliderIndex = this.colliders.length;
    this.colliders.push({
      type: 'cylinder',
      position: [x, cy, z],
      rotation: [0, 0, 0],
      radius: r,
      height: h,
      surfaceType: 'bumper',
      restitution: opts.restitution ?? 1.12,
      bumperImpulse: opts.bumperImpulse ?? 1.85
    });

    return { meshIndex, capIdx, colliderIndex };
  }

  /**
   * Add a decorative neon palm tree silhouette outside the fairway.
   */
  addPalmTree(x, z, baseY = 0, trunkH = 0.65, accent = HOT_PINK) {
    this.addDecorMesh({
      type: 'cylinder',
      position: [x, baseY + trunkH * 0.5, z],
      scale: [0.045, trunkH, 0.045],
      color: accent,
      emissiveColor: accent,
      emissiveIntensity: 0.72
    });
    const frondAngles = [-0.65, -0.25, 0.25, 0.65];
    for (let i = 0; i < frondAngles.length; i++) {
      const a = frondAngles[i];
      this.addDecorMesh({
        type: 'box',
        position: [x + Math.sin(a) * 0.13, baseY + trunkH + 0.01, z + (i % 2 === 0 ? 0.03 : -0.03)],
        rotation: [0.15 * (i % 2 === 0 ? 1 : -1), a * 0.3, -a * 0.75],
        scale: [0.24, 0.018, 0.045],
        color: CYAN,
        emissiveColor: CYAN,
        emissiveIntensity: 0.65
      });
    }
  }

  /**
   * Add a glowing synthwave portal archway straddling a fairway along Z.
   */
  addNeonArch(x, z, spanW, archH = 0.52, baseY = 0, color = CYAN) {
    const pillarT = 0.045;
    this.addDecorMesh({
      type: 'box',
      position: [x - spanW * 0.5, baseY + archH * 0.5, z],
      scale: [pillarT, archH, pillarT],
      color,
      emissiveColor: color,
      emissiveIntensity: 0.85
    });
    this.addDecorMesh({
      type: 'box',
      position: [x + spanW * 0.5, baseY + archH * 0.5, z],
      scale: [pillarT, archH, pillarT],
      color,
      emissiveColor: color,
      emissiveIntensity: 0.85
    });
    const topIdx = this.addDecorMesh({
      type: 'box',
      position: [x, baseY + archH, z],
      scale: [spanW + pillarT, pillarT, pillarT],
      color,
      emissiveColor: color,
      emissiveIntensity: 0.95
    });
    return topIdx;
  }

  /**
   * Register a synchronized animation affecting `meshIndex` and optional `colliderIndex`.
   */
  animate(target, property, keyframes, loop = true) {
    const anim = { property, keyframes, loop };
    if (typeof target === 'number') {
      anim.meshIndex = target;
    } else if (target && typeof target === 'object') {
      if (target.meshIndex !== undefined) anim.meshIndex = target.meshIndex;
      if (target.colliderIndex !== undefined) anim.colliderIndex = target.colliderIndex;
    }
    this.animations.push(anim);
    return anim;
  }

  addLight(position, color, intensity = 0.9, range = 3.5) {
    this.lights.push({ position, color, intensity, range });
  }

  build() {
    const {
      id, name, subtitle, theme, par,
      teePosition, holePosition, holeRadius = DEFAULT_HOLE_RADIUS,
      bounds, cameraPreset
    } = this.meta;

    const dx = holePosition[0] - teePosition[0];
    const dz = holePosition[2] - teePosition[2];
    // Matches game.js convention: dirX = sin(aimAngle), dirZ = cos(aimAngle)
    const defaultAimAngle = Math.atan2(dx, dz);

    return {
      id,
      index: id - 1,
      name,
      subtitle: subtitle || theme || '1984 SYNTHWAVE TOUR',
      theme: theme || subtitle || 'SYNTHWAVE',
      par,
      teePosition: [...teePosition],
      startPosition: [...teePosition],
      tee: [...teePosition],
      holePosition: [...holePosition],
      holeRadius,
      hole: {
        position: [...holePosition],
        radius: holeRadius
      },
      bounds: bounds || {
        minX: -6.0, maxX: 6.0,
        minY: -1.5, maxY: 6.0,
        minZ: -10.0, maxZ: 4.0
      },
      cameraPreset: {
        defaultAimAngle,
        defaultAimDir: [dx / (Math.hypot(dx, dz) || 1), 0, dz / (Math.hypot(dx, dz) || 1)],
        followDist: 1.85,
        followHeight: 1.05,
        overheadPos: [
          (teePosition[0] + holePosition[0]) * 0.5,
          4.2,
          (teePosition[2] + holePosition[2]) * 0.5 + 0.8
        ],
        overheadTarget: [
          (teePosition[0] + holePosition[0]) * 0.5,
          (teePosition[1] + holePosition[1]) * 0.5,
          (teePosition[2] + holePosition[2]) * 0.5
        ],
        ...(cameraPreset || {})
      },
      meshes: this.meshes,
      colliders: this.colliders,
      animations: this.animations,
      lights: this.lights
    };
  }
}

// ============================================================================
// COURSE 1: SUNSET BOULEVARD (Par 2)
// Gentle S-curve Miami '84 boulevard with 45° bank boards, neon palms &
// an introductory sliding neon toll-curb obstacle.
// ============================================================================
export function getCourse1() {
  const b = new CourseBuilder({
    id: 1,
    name: 'SUNSET BOULEVARD',
    subtitle: 'MIAMI TWILIGHT CRUISE',
    par: 2,
    teePosition: [0, 0.02, 0.35],
    holePosition: [0.6, 0, -2.95],
    bounds: { minX: -2.5, maxX: 3.0, minY: -1.5, maxY: 4.0, minZ: -4.8, maxZ: 2.2 }
  });

  // Flush overlapping/abutting S-curve boulevard floors (y = 0)
  // Seg 1: x in [-0.55, 0.55], z in [-1.1, 0.65]
  const f1 = b.addFloor(0, -0.225, 1.10, 1.75, 0, { surfaceType: 'grass', emissive: PURPLE, emissiveIntensity: 0.28 });
  // Seg 2 (jog right): x in [-0.15, 1.15], z in [-2.25, -1.10] (shares x in [-0.15, 0.55] = 0.70m wide throat!)
  const f2 = b.addFloor(0.50, -1.675, 1.30, 1.15, 0, { surfaceType: 'grass', emissive: CYAN, emissiveIntensity: 0.24 });
  // Seg 3 (green): x in [0.05, 1.15], z in [-3.45, -2.25]
  const f3 = b.addFloor(0.60, -2.85, 1.10, 1.20, 0, { surfaceType: 'grass', emissive: HOT_PINK, emissiveIntensity: 0.30 });

  // Sealed outer neon guardrails
  const wt = DEFAULT_WALL_T;
  // Back tee wall
  b.addWall(0, 0.65 + wt * 0.5, 1.10 + wt * 2, wt);
  // Left wall seg 1 (z: 0.65 -> -1.10)
  b.addWall(-0.55 - wt * 0.5, -0.225, wt, 1.75 + wt);
  // Step-right wall at z = -1.10 from x = -0.55 to -0.15
  b.addWall(-0.35, -1.10 - wt * 0.5, 0.40 + wt, wt);
  // Left wall seg 2 (x = -0.15, z: -1.10 -> -2.25)
  b.addWall(-0.15 - wt * 0.5, -1.675, wt, 1.15 + wt);
  // Step-right wall at z = -2.25 from x = -0.15 to 0.05
  b.addWall(-0.05, -2.25 - wt * 0.5, 0.20 + wt, wt);
  // Left wall seg 3 (x = 0.05, z: -2.25 -> -3.45)
  b.addWall(0.05 - wt * 0.5, -2.85, wt, 1.20 + wt);

  // Right wall seg 1 (x = 0.55, z: 0.65 -> -1.10)
  b.addWall(0.55 + wt * 0.5, -0.225, wt, 1.75);
  // Step-out right wall at z = -1.10 from x = 0.55 to 1.15
  b.addWall(0.85, -1.10 + wt * 0.5, 0.60 + wt, wt, DEFAULT_WALL_H, 0, { color: CYAN });
  // Right continuous wall seg 2 + seg 3 (x = 1.15, z: -1.10 -> -3.45)
  b.addWall(1.15 + wt * 0.5, -2.275, wt, 2.35 + wt, DEFAULT_WALL_H, 0, { color: CYAN });
  // End wall behind cup (z = -3.45, x: 0.05 -> 1.15)
  b.addWall(0.60, -3.45 - wt * 0.5, 1.10 + wt * 2, wt);

  // 45° Neon Bank Boards at S-curve corners for crisp arcade bank shots
  b.addWall(-0.37, -0.96, 0.34, 0.06, DEFAULT_WALL_H, 0, { yaw: Math.PI / 4, color: SUNSET_ORANGE });
  b.addWall(0.97, -1.28, 0.34, 0.06, DEFAULT_WALL_H, 0, { yaw: Math.PI / 4, color: CYAN });

  // Active Animated Obstacle: Sliding Neon Cruiser Curb across Seg 2/3 throat (z = -2.15)
  const gate = b.addWall(0.35, -2.15, 0.32, 0.07, 0.11, 0, {
    color: SUNSET_ORANGE,
    emissive: SUNSET_ORANGE,
    emissiveIntensity: 0.95,
    animated: true
  });
  b.animate(gate, 'position', [
    { time: 0.0, value: [0.28, 0.055, -2.15] },
    { time: 2.2, value: [0.92, 0.055, -2.15] },
    { time: 4.4, value: [0.28, 0.055, -2.15] }
  ], true);

  // Decorative palms & glowing sunset boulevard arch
  b.addPalmTree(-0.82, 0.15, 0, 0.65, HOT_PINK);
  b.addPalmTree(0.82, 0.15, 0, 0.65, HOT_PINK);
  b.addPalmTree(-0.42, -2.85, 0, 0.70, PURPLE);
  b.addPalmTree(1.42, -2.85, 0, 0.70, CYAN);
  const archTop = b.addNeonArch(0, -0.45, 1.16, 0.50, 0, HOT_PINK);

  // Pulse floor & arch glow
  b.animate(f1.meshIndex, 'emissiveIntensity', [
    { time: 0, value: 0.20 }, { time: 1.8, value: 0.48 }, { time: 3.6, value: 0.20 }
  ], true);
  b.animate(f3.meshIndex, 'emissiveIntensity', [
    { time: 0, value: 0.22 }, { time: 1.5, value: 0.52 }, { time: 3.0, value: 0.22 }
  ], true);
  b.animate(archTop, 'emissiveIntensity', [
    { time: 0, value: 0.65 }, { time: 1.2, value: 1.15 }, { time: 2.4, value: 0.65 }
  ], true);

  b.addLight([0, 0.45, 0.1], HOT_PINK, 0.9, 3.5);
  b.addLight([0.55, 0.45, -1.7], SUNSET_ORANGE, 0.85, 3.5);
  b.addLight([0.60, 0.45, -2.95], CYAN, 1.0, 3.5);

  return b.build();
}

// ============================================================================
// COURSE 2: CHROME CANYON (Par 3)
// 90° banked L-canyon, flush +X chrome sky-bridge ramp, animated chrome
// piston gate, and cascading neon chevron arrows.
// ============================================================================
export function getCourse2() {
  const b = new CourseBuilder({
    id: 2,
    name: 'CHROME CANYON',
    subtitle: 'STEEL REFLECTOR RIDGE',
    par: 3,
    teePosition: [0, 0.02, 0.55],
    holePosition: [3.45, 0, -0.90],
    bounds: { minX: -2.0, maxX: 5.5, minY: -1.5, maxY: 4.0, minZ: -3.2, maxZ: 2.5 }
  });

  const wt = DEFAULT_WALL_T;
  const platY = 0.20;

  // Vertical approach arm: x in [-0.55, 0.55], z in [-1.45, 0.90], y = 0
  b.addFloor(0, -0.275, 1.10, 2.35, 0, { surfaceType: 'metal', emissive: CYAN, emissiveIntensity: 0.22 });

  // Horizontal canyon entry: x in [0.55, 1.05], z in [-1.45, -0.35], y = 0
  b.addFloor(0.80, -0.90, 0.50, 1.10, 0, { surfaceType: 'metal', emissive: PURPLE, emissiveIntensity: 0.25 });

  // Flush OBB Ramp UP (+X): x from 1.05 to 1.75, y from 0 to 0.20
  b.addRampX(1.05, 1.75, -0.90, 1.10, 0, platY, { surfaceType: 'metal', emissive: CYAN });

  // Elevated Chrome Plateau: x in [1.75, 2.55], z in [-1.45, -0.35], y = 0.20
  b.addFloor(2.15, -0.90, 0.80, 1.10, platY, { surfaceType: 'metal', emissive: SUNSET_ORANGE, emissiveIntensity: 0.30 });

  // Flush OBB Ramp DOWN (+X): x from 2.55 to 3.15, y from 0.20 to 0
  b.addRampX(2.55, 3.15, -0.90, 1.10, platY, 0, { surfaceType: 'metal', emissive: CYAN });

  // Final Green Basin: x in [3.15, 4.05], z in [-1.45, -0.35], y = 0
  b.addFloor(3.60, -0.90, 0.90, 1.10, 0, { surfaceType: 'grass', emissive: CYAN, emissiveIntensity: 0.30 });

  // Sealed Canyon Walls (tall enough across elevated plateau: h = 0.38 reaches y = 0.38 > platY + 0.16!)
  // Tee back wall
  b.addWall(0, 0.90 + wt * 0.5, 1.10 + wt * 2, wt, 0.18, 0, { color: CHROME_SILVER, emissive: CYAN });
  // West wall of vertical arm (x = -0.55, z: 0.90 -> -1.45)
  b.addWall(-0.55 - wt * 0.5, -0.275, wt, 2.35 + wt, 0.20, 0, { color: CHROME_SILVER, emissive: CYAN });
  // East wall of vertical arm down to inner L-corner (x = 0.55, z: 0.90 -> -0.35)
  b.addWall(0.55 + wt * 0.5, 0.275, wt, 1.25 + wt, 0.20, 0, { color: CHROME_SILVER, emissive: CYAN });
  // North wall of horizontal arm (z = -0.35, x: 0.55 -> 4.05) — tall 0.38m chrome canyon wall
  b.addWall(2.30, -0.35 + wt * 0.5, 3.50 + wt, wt, 0.38, 0, { color: CHROME_SILVER, emissive: CYAN });
  // South wall full length (z = -1.45, x: -0.55 -> 4.05) — tall 0.38m chrome canyon wall
  b.addWall(1.75, -1.45 - wt * 0.5, 4.60 + wt * 2, wt, 0.38, 0, { color: CHROME_SILVER, emissive: CYAN });
  // East end cap wall behind hole (x = 4.05, z: -1.45 -> -0.35)
  b.addWall(4.05 + wt * 0.5, -0.90, wt, 1.10 + wt * 2, 0.22, 0, { color: CHROME_SILVER, emissive: HOT_PINK });

  // 45° Chrome Bank Reflector at SW corner (-0.55, -1.45) so shots down -Z carom cleanly along +X!
  b.addWall(-0.32, -1.22, 0.58, 0.08, 0.24, 0, {
    yaw: Math.PI / 4,
    color: CHROME_SILVER,
    emissive: HOT_PINK,
    emissiveIntensity: 0.85,
    restitution: 0.90
  });

  // Active Animated Obstacles: Twin Chrome Crusher Pistons on Elevated Plateau (x = 2.15, y = 0.20)
  const pistonN = b.addWall(2.15, -0.52, 0.14, 0.34, 0.14, platY, {
    color: SUNSET_ORANGE,
    emissive: SUNSET_ORANGE,
    emissiveIntensity: 0.95,
    animated: true
  });
  const pistonS = b.addWall(2.15, -1.28, 0.14, 0.34, 0.14, platY, {
    color: SUNSET_ORANGE,
    emissive: SUNSET_ORANGE,
    emissiveIntensity: 0.95,
    animated: true
  });
  b.animate(pistonN, 'position', [
    { time: 0.0, value: [2.15, platY + 0.07, -0.52] },
    { time: 1.6, value: [2.15, platY + 0.07, -0.74] },
    { time: 3.2, value: [2.15, platY + 0.07, -0.52] }
  ], true);
  b.animate(pistonS, 'position', [
    { time: 0.0, value: [2.15, platY + 0.07, -1.28] },
    { time: 1.6, value: [2.15, platY + 0.07, -1.06] },
    { time: 3.2, value: [2.15, platY + 0.07, -1.28] }
  ], true);

  // Animated Neon Chaser Chevrons along north canyon wall
  for (let i = 0; i < 5; i++) {
    const cIdx = b.addDecorMesh({
      type: 'box',
      position: [0.95 + i * 0.58, 0.27, -0.30],
      rotation: [0, 0, Math.PI / 4],
      scale: [0.09, 0.09, 0.025],
      color: CYAN,
      emissiveColor: CYAN,
      emissiveIntensity: 0.4
    });
    b.animate(cIdx, 'emissiveIntensity', [
      { time: 0.0, value: i === 0 ? 1.1 : 0.25 },
      { time: 0.4 * (i + 1), value: 1.15 },
      { time: 2.4, value: 0.25 }
    ], true);
  }

  b.addLight([0, 0.5, 0.3], CYAN, 0.85, 3.5);
  b.addLight([-0.1, 0.45, -1.0], HOT_PINK, 0.9, 3.2);
  b.addLight([2.15, 0.65, -0.90], SUNSET_ORANGE, 1.0, 3.5);
  b.addLight([3.55, 0.45, -0.90], CYAN, 0.95, 3.5);

  return b.build();
}

// ============================================================================
// COURSE 3: LASER LABYRINTH (Par 3)
// Elevated cyber-tunnel with glowing neon portal ribs, two alternating
// sliding laser gate barriers (collider + beam), and rotating laser halos.
// ============================================================================
export function getCourse3() {
  const b = new CourseBuilder({
    id: 3,
    name: 'LASER LABYRINTH',
    subtitle: 'CYBERNETIC BEAM TUNNEL',
    par: 3,
    teePosition: [0, 0.02, 0.40],
    holePosition: [0, 0, -4.40],
    bounds: { minX: -2.2, maxX: 2.2, minY: -1.5, maxY: 4.0, minZ: -6.2, maxZ: 2.2 }
  });

  const wt = DEFAULT_WALL_T;
  const deckY = 0.24;

  // Tee approach floor: x in [-0.60, 0.60], z in [-0.60, 0.75], y = 0
  b.addFloor(0, 0.075, 1.20, 1.35, 0, { surfaceType: 'metal', emissive: CYAN, emissiveIntensity: 0.28 });

  // Flush OBB Ramp UP: z from -0.60 to -1.40, y from 0 to 0.24
  b.addRampZ(0, -0.60, -1.40, 1.20, 0, deckY, { surfaceType: 'metal', emissive: CYAN });

  // Elevated Laser Tunnel Deck: x in [-0.60, 0.60], z in [-3.00, -1.40], y = 0.24
  b.addFloor(0, -2.20, 1.20, 1.60, deckY, { surfaceType: 'metal', emissive: HOT_PINK, emissiveIntensity: 0.30 });

  // Flush OBB Ramp DOWN: z from -3.00 to -3.80, y from 0.24 to 0
  b.addRampZ(0, -3.00, -3.80, 1.20, deckY, 0, { surfaceType: 'metal', emissive: CYAN });

  // Exit Cup Arena: x in [-0.60, 0.60], z in [-4.90, -3.80], y = 0
  b.addFloor(0, -4.35, 1.20, 1.10, 0, { surfaceType: 'grass', emissive: PURPLE, emissiveIntensity: 0.30 });

  // Continuous full-length side walls from z = 0.75 to -4.90 (h = 0.44 covers deckY + 0.20 everywhere!)
  b.addWall(-0.60 - wt * 0.5, -2.075, wt, 5.65 + wt * 2, 0.44, 0, { color: DEEP_VIOLET, emissive: CYAN, emissiveIntensity: 0.62 });
  b.addWall(0.60 + wt * 0.5, -2.075, wt, 5.65 + wt * 2, 0.44, 0, { color: DEEP_VIOLET, emissive: CYAN, emissiveIntensity: 0.62 });
  // Tee back wall & Hole back wall
  b.addWall(0, 0.75 + wt * 0.5, 1.20 + wt * 2, wt, 0.20, 0, { color: HOT_PINK });
  b.addWall(0, -4.90 - wt * 0.5, 1.20 + wt * 2, wt, 0.20, 0, { color: HOT_PINK });

  // Back-corner 45° deflectors behind hole
  b.addWall(-0.46, -4.76, 0.32, 0.06, 0.18, 0, { yaw: Math.PI / 4, color: CYAN });
  b.addWall(0.46, -4.76, 0.32, 0.06, 0.18, 0, { yaw: -Math.PI / 4, color: CYAN });

  // Tunnel Portal Ribs (decorative glowing frames along elevated deck)
  for (let i = 0; i < 4; i++) {
    b.addNeonArch(0, -1.55 - i * 0.44, 1.22, 0.46, deckY, i % 2 === 0 ? CYAN : HOT_PINK);
  }

  // Active Animated Obstacles: Two Alternating Laser Gate Barriers on Tunnel Deck
  const laserGate1 = b.addWall(-0.24, -1.85, 0.56, 0.05, 0.12, deckY, {
    color: HOT_PINK,
    emissive: HOT_PINK,
    emissiveIntensity: 1.15,
    animated: true
  });
  const laserGate2 = b.addWall(0.24, -2.55, 0.56, 0.05, 0.12, deckY, {
    color: CYAN,
    emissive: CYAN,
    emissiveIntensity: 1.15,
    animated: true
  });
  b.animate(laserGate1, 'position', [
    { time: 0.0, value: [-0.28, deckY + 0.06, -1.85] },
    { time: 1.8, value: [0.28, deckY + 0.06, -1.85] },
    { time: 3.6, value: [-0.28, deckY + 0.06, -1.85] }
  ], true);
  b.animate(laserGate2, 'position', [
    { time: 0.0, value: [0.28, deckY + 0.06, -2.55] },
    { time: 1.8, value: [-0.28, deckY + 0.06, -2.55] },
    { time: 3.6, value: [0.28, deckY + 0.06, -2.55] }
  ], true);

  // Overhead Spinning Laser Propellers (visual spectacle above player view)
  for (let i = 0; i < 2; i++) {
    const beamIdx = b.addDecorMesh({
      type: 'box',
      position: [0, deckY + 0.36, -1.95 - i * 0.50],
      scale: [1.05, 0.018, 0.018],
      color: i === 0 ? CYAN : HOT_PINK,
      emissiveColor: i === 0 ? CYAN : HOT_PINK,
      emissiveIntensity: 1.1
    });
    b.animate(beamIdx, 'rotation', [
      { time: 0, value: [0, 0, 0] },
      { time: 2.4 + i * 0.6, value: [0, 0, Math.PI * 2] }
    ], true);
  }

  b.addLight([0, 0.45, 0.2], HOT_PINK, 0.8, 3.2);
  b.addLight([0, 0.65, -2.2], CYAN, 1.25, 3.8);
  b.addLight([0, 0.45, -4.4], HOT_PINK, 0.95, 3.2);

  return b.build();
}

// ============================================================================
// COURSE 4: PYRAMID SCHEME (Par 4)
// Split-route synthwave courtyard wrapping around a central rotating neon
// pyramid (rotating OBB collider!), with West sand traps + sliding obelisk
// and East boost strip!
// ============================================================================
export function getCourse4() {
  const b = new CourseBuilder({
    id: 4,
    name: 'PYRAMID SCHEME',
    subtitle: 'PHARAOH OF THE GRID',
    par: 4,
    teePosition: [0, 0.02, 0.40],
    holePosition: [0, 0, -4.05],
    bounds: { minX: -3.0, maxX: 3.0, minY: -1.5, maxY: 4.5, minZ: -5.8, maxZ: 2.2 }
  });

  const wt = DEFAULT_WALL_T;

  // North Tee Court: x in [-0.75, 0.75], z in [-0.40, 0.75], y = 0
  b.addFloor(0, 0.175, 1.50, 1.15, 0, { surfaceType: 'grass', emissive: PURPLE, emissiveIntensity: 0.25 });

  // Main Courtyard Base: x in [-1.55, 1.55], z in [-3.40, -0.40], y = 0
  b.addFloor(0, -1.90, 3.10, 3.00, 0, { surfaceType: 'grass', emissive: PURPLE, emissiveIntensity: 0.20 });

  // South Oasis Green: x in [-0.85, 0.85], z in [-4.55, -3.40], y = 0
  b.addFloor(0, -3.975, 1.70, 1.15, 0, { surfaceType: 'grass', emissive: CYAN, emissiveIntensity: 0.28 });

  // West Route Sand Bunkers (flush +1.5mm priority overlays so zero curb snag!)
  b.addFloor(-1.02, -1.35, 0.58, 0.65, 0.0015, { surfaceType: 'sand', seamPad: 0 });
  b.addFloor(-1.02, -2.55, 0.58, 0.65, 0.0015, { surfaceType: 'sand', seamPad: 0 });

  // East Route Neon Boost Strip (accelerates straight -Z along East lane!)
  const eastBoost = b.addFloor(1.05, -1.85, 0.42, 0.95, 0.0015, {
    surfaceType: 'boost',
    seamPad: 0,
    boostDirection: [0, 0, -1],
    boostForce: 14.5
  });
  b.animate(eastBoost.meshIndex, 'emissiveIntensity', [
    { time: 0.0, value: 0.45 }, { time: 0.5, value: 1.15 }, { time: 1.0, value: 0.45 }
  ], true);

  // Central Rotating Synthwave Pyramid (tiered neon monument + rotating OBB base collider!)
  const pyrBase = b.addWall(0, -1.90, 0.88, 0.88, 0.26, 0, {
    color: PURPLE,
    emissive: PURPLE,
    emissiveIntensity: 0.85,
    animated: true
  });
  const pyrMid = b.addDecorMesh({
    type: 'box',
    position: [0, 0.39, -1.90],
    scale: [0.58, 0.26, 0.58],
    color: HOT_PINK,
    emissiveColor: HOT_PINK,
    emissiveIntensity: 0.92
  });
  const pyrTip = b.addDecorMesh({
    type: 'cone',
    position: [0, 0.68, -1.90],
    scale: [0.36, 0.34, 0.36],
    color: LASER_GOLD,
    emissiveColor: SUNSET_ORANGE,
    emissiveIntensity: 1.10
  });
  b.animate(pyrBase, 'rotation', [
    { time: 0, value: [0, 0, 0] },
    { time: 8, value: [0, Math.PI * 2, 0] }
  ], true);
  b.animate(pyrMid, 'rotation', [
    { time: 0, value: [0, Math.PI / 4, 0] },
    { time: 8, value: [0, Math.PI / 4 - Math.PI * 2, 0] }
  ], true);
  b.animate(pyrTip, 'position', [
    { time: 0, value: [0, 0.68, -1.90] },
    { time: 2, value: [0, 0.78, -1.90] },
    { time: 4, value: [0, 0.68, -1.90] }
  ], true);

  // Active Animated Obstacle on Courtyard Exit: Sliding Obelisk Sentinel (z = -3.15)
  const sentinel = b.addWall(0, -3.15, 0.42, 0.08, 0.16, 0, {
    color: LASER_GOLD,
    emissive: SUNSET_ORANGE,
    emissiveIntensity: 0.95,
    animated: true
  });
  b.animate(sentinel, 'position', [
    { time: 0.0, value: [-0.62, 0.08, -3.15] },
    { time: 2.2, value: [0.62, 0.08, -3.15] },
    { time: 4.4, value: [-0.62, 0.08, -3.15] }
  ], true);

  // Fully Sealed Outer Courtyard Perimeter Walls
  // Tee back wall (z = 0.75, x: -0.75 -> 0.75)
  b.addWall(0, 0.75 + wt * 0.5, 1.50 + wt * 2, wt);
  // Tee side walls (x = ±0.75, z: 0.75 -> -0.40)
  b.addWall(-0.75 - wt * 0.5, 0.175, wt, 1.15);
  b.addWall(0.75 + wt * 0.5, 0.175, wt, 1.15);
  // North courtyard shoulder walls (z = -0.40, x: -1.55..-0.75 and 0.75..1.55)
  b.addWall(-1.15, -0.40 + wt * 0.5, 0.80 + wt, wt);
  b.addWall(1.15, -0.40 + wt * 0.5, 0.80 + wt, wt);
  // Outer West & East walls (x = ±1.55, z: -0.40 -> -3.40)
  b.addWall(-1.55 - wt * 0.5, -1.90, wt, 3.00 + wt * 2, DEFAULT_WALL_H, 0, { color: HOT_PINK });
  b.addWall(1.55 + wt * 0.5, -1.90, wt, 3.00 + wt * 2, DEFAULT_WALL_H, 0, { color: CYAN });
  // South courtyard shoulder walls (z = -3.40, x: -1.55..-0.85 and 0.85..1.55)
  b.addWall(-1.20, -3.40 - wt * 0.5, 0.70 + wt, wt);
  b.addWall(1.20, -3.40 - wt * 0.5, 0.70 + wt, wt);
  // South green side walls (x = ±0.85, z: -3.40 -> -4.55) & back wall
  b.addWall(-0.85 - wt * 0.5, -3.975, wt, 1.15 + wt);
  b.addWall(0.85 + wt * 0.5, -3.975, wt, 1.15 + wt);
  b.addWall(0, -4.55 - wt * 0.5, 1.70 + wt * 2, wt);

  // 45° Banked Corner Reflectors at all 4 outer courtyard corners so East/West shots funnel to cup!
  b.addWall(-1.35, -0.60, 0.48, 0.07, DEFAULT_WALL_H, 0, { yaw: -Math.PI / 4, color: PURPLE });
  b.addWall(1.35, -0.60, 0.48, 0.07, DEFAULT_WALL_H, 0, { yaw: Math.PI / 4, color: CYAN });
  b.addWall(-1.35, -3.20, 0.48, 0.07, DEFAULT_WALL_H, 0, { yaw: Math.PI / 4, color: PURPLE });
  b.addWall(1.35, -3.20, 0.48, 0.07, DEFAULT_WALL_H, 0, { yaw: -Math.PI / 4, color: CYAN });

  b.addLight([0, 1.1, -1.90], PURPLE, 1.4, 4.5);
  b.addLight([1.1, 0.45, -1.90], NEON_GREEN, 0.85, 3.2);
  b.addLight([0, 0.45, 0.3], HOT_PINK, 0.75, 3.0);
  b.addLight([0, 0.45, -4.05], CYAN, 0.95, 3.2);

  return b.build();
}

// ============================================================================
// COURSE 5: SKYLINE BOOST HIGHWAY (Par 3)
// High-altitude suspended synthwave sky-decks with a flush Boost Jump Ramp
// across a neon void AND an animated oscillating Sky-Bridge to the green!
// ============================================================================
export function getCourse5() {
  const b = new CourseBuilder({
    id: 5,
    name: 'SKYLINE BOOST HIGHWAY',
    subtitle: 'ELEVATED NEON OVERPASS',
    par: 3,
    teePosition: [0, 0.37, 0.30],
    holePosition: [0, 0.28, -4.25],
    bounds: { minX: -2.5, maxX: 2.5, minY: -1.5, maxY: 4.5, minZ: -6.0, maxZ: 2.2 }
  });

  const wt = DEFAULT_WALL_T;
  const deck1Y = 0.35;
  const deck2Y = 0.28;

  // Sky Deck 1 (Tee Plaza): x in [-0.65, 0.65], z in [-0.70, 0.65], y = 0.35
  b.addFloor(0, -0.025, 1.30, 1.35, deck1Y, {
    surfaceType: 'metal',
    emissive: HOT_PINK,
    emissiveIntensity: 0.32,
    seamPadZ: 0.002
  });

  // Flush Upward Boost Launch Ramp: x in [-0.28, 0.28], z from -0.70 to -1.20, y: 0.35 -> 0.41
  // Launches ball cleanly over the 0.40m neon sky-chasm (z: -1.20 -> -1.60) onto Sky Deck 2 (y = 0.28)!
  const jumpRamp = b.addRampZ(0, -0.70, -1.20, 0.56, deck1Y, deck1Y + 0.06, {
    surfaceType: 'boost',
    boostDirection: [0, 0.14, -0.99],
    boostForce: 18.0,
    seamPad: 0.004
  });
  b.animate(jumpRamp.meshIndex, 'emissiveIntensity', [
    { time: 0.0, value: 0.50 }, { time: 0.45, value: 1.25 }, { time: 0.90, value: 0.50 }
  ], true);

  // Sky Deck 2 (Middle Landing Island): x in [-0.75, 0.75], z in [-2.85, -1.60], y = 0.28
  b.addFloor(0, -2.225, 1.50, 1.25, deck2Y, {
    surfaceType: 'grass',
    emissive: CYAN,
    emissiveIntensity: 0.28,
    seamPad: 0.002
  });

  // Active Animated Moving Sky-Bridge (spans z in [-3.65, -2.85], flush top at y = 0.28!)
  const bridge = b.addFloor(0, -3.25, 0.56, 0.80, deck2Y, {
    surfaceType: 'metal',
    color: PURPLE,
    emissive: CYAN,
    emissiveIntensity: 0.70,
    seamPadX: 0,
    seamPadZ: 0.008,
    animated: true
  });
  const bridgeYCenter = deck2Y - FLOOR_THICKNESS * 0.5;
  b.animate(bridge, 'position', [
    { time: 0.0, value: [-0.34, bridgeYCenter, -3.25] },
    { time: 2.2, value: [0.34, bridgeYCenter, -3.25] },
    { time: 4.4, value: [-0.34, bridgeYCenter, -3.25] }
  ], true);

  // Sky Deck 3 (Cup Terrace): x in [-0.75, 0.75], z in [-4.75, -3.65], y = 0.28
  b.addFloor(0, -4.20, 1.50, 1.10, deck2Y, {
    surfaceType: 'grass',
    emissive: HOT_PINK,
    emissiveIntensity: 0.32,
    seamPad: 0.002
  });

  // Guardrails on Sky Deck 1 (with front shoulder funnel rails guiding off-center putts to Boost Ramp!)
  b.addWall(0, 0.65 + wt * 0.5, 1.30 + wt * 2, wt, DEFAULT_WALL_H, deck1Y);
  b.addWall(-0.65 - wt * 0.5, -0.025, wt, 1.35 + wt, DEFAULT_WALL_H, deck1Y);
  b.addWall(0.65 + wt * 0.5, -0.025, wt, 1.35 + wt, DEFAULT_WALL_H, deck1Y);
  b.addWall(-0.465, -0.70 - wt * 0.5, 0.37 + wt, wt, DEFAULT_WALL_H, deck1Y, { color: CYAN });
  b.addWall(0.465, -0.70 - wt * 0.5, 0.37 + wt, wt, DEFAULT_WALL_H, deck1Y, { color: CYAN });
  // Ramp side rails
  b.addWall(-0.28 - 0.025, -0.95, 0.05, 0.50, 0.16, deck1Y, { color: NEON_GREEN });
  b.addWall(0.28 + 0.025, -0.95, 0.05, 0.50, 0.16, deck1Y, { color: NEON_GREEN });

  // Guardrails on Sky Deck 2 (side walls + shoulder walls flanking bridge throat x in [-0.62, 0.62])
  b.addWall(-0.75 - wt * 0.5, -2.225, wt, 1.25 + wt, DEFAULT_WALL_H, deck2Y, { color: CYAN });
  b.addWall(0.75 + wt * 0.5, -2.225, wt, 1.25 + wt, DEFAULT_WALL_H, deck2Y, { color: CYAN });

  // Guardrails on Sky Deck 3
  b.addWall(-0.75 - wt * 0.5, -4.20, wt, 1.10 + wt, DEFAULT_WALL_H, deck2Y);
  b.addWall(0.75 + wt * 0.5, -4.20, wt, 1.10 + wt, DEFAULT_WALL_H, deck2Y);
  b.addWall(0, -4.75 - wt * 0.5, 1.50 + wt * 2, wt, DEFAULT_WALL_H, deck2Y);

  // Decorative Sky Support Pillars down to grid
  const pillarCoords = [
    [-0.52, 0.45, deck1Y], [0.52, 0.45, deck1Y],
    [-0.60, -2.22, deck2Y], [0.60, -2.22, deck2Y],
    [-0.60, -4.20, deck2Y], [0.60, -4.20, deck2Y]
  ];
  for (const [px, pz, py] of pillarCoords) {
    b.addDecorMesh({
      type: 'cylinder',
      position: [px, py * 0.5, pz],
      scale: [0.065, py, 0.065],
      color: PURPLE,
      emissiveColor: PURPLE,
      emissiveIntensity: 0.55
    });
  }

  b.addLight([0, deck1Y + 0.55, -0.2], HOT_PINK, 1.0, 3.5);
  b.addLight([0, deck1Y + 0.45, -1.0], NEON_GREEN, 1.1, 3.2);
  b.addLight([0, deck2Y + 0.55, -2.4], CYAN, 0.95, 3.5);
  b.addLight([0, deck2Y + 0.55, -4.25], HOT_PINK, 1.0, 3.5);

  return b.build();
}

// ============================================================================
// COURSE 6: RETROWAVE RAMPAGE (Par 4)
// Arcade Pinball Bumper Alley -> Banked Dogleg -> Twin-Blade Rotating
// Synth-Windmill (at true ball height!) -> Ramp up to Elevated Cup!
// ============================================================================
export function getCourse6() {
  const b = new CourseBuilder({
    id: 6,
    name: 'RETROWAVE RAMPAGE',
    subtitle: 'PINBALL WINDMILL BOARDWALK',
    par: 4,
    teePosition: [0, 0.02, 0.35],
    holePosition: [-0.55, 0.16, -5.05],
    bounds: { minX: -3.0, maxX: 2.5, minY: -1.5, maxY: 4.5, minZ: -6.8, maxZ: 2.2 }
  });

  const wt = DEFAULT_WALL_T;
  const greenY = 0.16;

  // Seg 1 (Tee + Pinball Bumper Alley): x in [-0.65, 0.65], z in [-1.60, 0.65], y = 0
  b.addFloor(0, -0.475, 1.30, 2.25, 0, { surfaceType: 'grass', emissive: PURPLE, emissiveIntensity: 0.24 });

  // Dogleg Connector Left: x in [-1.20, 0.65], z in [-2.35, -1.60], y = 0
  b.addFloor(-0.275, -1.975, 1.85, 0.75, 0, { surfaceType: 'grass', emissive: CYAN, emissiveIntensity: 0.24 });

  // Seg 2 (Windmill Plaza): x in [-1.20, 0.10], z in [-3.90, -2.35], y = 0
  b.addFloor(-0.55, -3.125, 1.30, 1.55, 0, { surfaceType: 'grass', emissive: SUNSET_ORANGE, emissiveIntensity: 0.25 });

  // Flush OBB Ramp UP to Green: x in [-1.20, 0.10], z from -3.90 to -4.50, y: 0 -> 0.16
  b.addRampZ(-0.55, -3.90, -4.50, 1.30, 0, greenY, { surfaceType: 'metal', emissive: CYAN });

  // Seg 3 (Elevated Green): x in [-1.20, 0.10], z in [-5.55, -4.50], y = 0.16
  b.addFloor(-0.55, -5.025, 1.30, 1.05, greenY, { surfaceType: 'grass', emissive: HOT_PINK, emissiveIntensity: 0.30 });

  // Continuous SealedZigzag Walls
  // Tee back wall
  b.addWall(0, 0.65 + wt * 0.5, 1.30 + wt * 2, wt);
  // Right wall Seg 1 + Connector (x = 0.65, z: 0.65 -> -2.35)
  b.addWall(0.65 + wt * 0.5, -0.85, wt, 3.00 + wt);
  // Connector South wall step-left (z = -2.35, x: 0.10 -> 0.65)
  b.addWall(0.375, -2.35 - wt * 0.5, 0.55 + wt, wt);
  // Right wall Windmill + Ramp + Green (x = 0.10, z: -2.35 -> -5.55, h = 0.34 covers greenY!)
  b.addWall(0.10 + wt * 0.5, -3.95, wt, 3.20 + wt, 0.34, 0, { color: HOT_PINK });

  // Left wall Seg 1 (x = -0.65, z: 0.65 -> -1.60)
  b.addWall(-0.65 - wt * 0.5, -0.475, wt, 2.25);
  // Connector North wall step-left (z = -1.60, x: -1.20 -> -0.65)
  b.addWall(-0.925, -1.60 + wt * 0.5, 0.55 + wt, wt, DEFAULT_WALL_H, 0, { color: CYAN });
  // Left wall Connector + Windmill + Ramp + Green (x = -1.20, z: -1.60 -> -5.55, h = 0.34)
  b.addWall(-1.20 - wt * 0.5, -3.575, wt, 3.95 + wt * 2, 0.34, 0, { color: CYAN });
  // Green back wall (z = -5.55, x: -1.20 -> 0.10, h = 0.34)
  b.addWall(-0.55, -5.55 - wt * 0.5, 1.30 + wt * 2, wt, 0.34, 0, { color: HOT_PINK });

  // 45° Bank Boards at dogleg corners
  b.addWall(0.45, -2.15, 0.45, 0.07, 0.20, 0, { yaw: -Math.PI / 4, color: SUNSET_ORANGE });
  b.addWall(-1.00, -1.80, 0.45, 0.07, 0.20, 0, { yaw: -Math.PI / 4, color: CYAN });

  // Arcade Pinball Bumpers in Seg 1 (with pulsing cap halos)
  const bmp1 = b.addBumper(-0.24, -0.65, 0.065, 0, { color: SUNSET_ORANGE });
  const bmp2 = b.addBumper(0.24, -0.65, 0.065, 0, { color: HOT_PINK });
  const bmp3 = b.addBumper(0.0, -1.10, 0.070, 0, { color: CYAN });
  b.animate(bmp3.meshIndex, 'emissiveIntensity', [
    { time: 0.0, value: 0.65 }, { time: 0.6, value: 1.25 }, { time: 1.2, value: 0.65 }
  ], true);

  // Iconic Synth-Windmill at [-0.55, 0, -3.15]
  // Central tower housing (decorative tower + solid center post collider)
  b.addDecorMesh({
    type: 'cone',
    position: [-0.55, 0.38, -3.15],
    scale: [0.28, 0.45, 0.28],
    color: PURPLE,
    emissiveColor: SUNSET_ORANGE,
    emissiveIntensity: 0.75
  });
  b.addBumper(-0.55, -3.15, 0.055, 0, { height: 0.26, color: PURPLE, bumperImpulse: 0.6 });

  // Twin Perpendicular Rotating Windmill Blades AT TRUE BALL HEIGHT (y: 0.006..0.086)!
  const blade1 = b.addWall(-0.55, -3.15, 0.96, 0.055, 0.08, 0.006, {
    color: SUNSET_ORANGE,
    emissive: SUNSET_ORANGE,
    emissiveIntensity: 1.0,
    animated: true
  });
  const blade2 = b.addWall(-0.55, -3.15, 0.055, 0.96, 0.08, 0.006, {
    color: CYAN,
    emissive: CYAN,
    emissiveIntensity: 1.0,
    animated: true
  });
  b.animate(blade1, 'rotation', [
    { time: 0.0, value: [0, 0, 0] },
    { time: 3.6, value: [0, Math.PI * 2, 0] }
  ], true);
  b.animate(blade2, 'rotation', [
    { time: 0.0, value: [0, 0, 0] },
    { time: 3.6, value: [0, Math.PI * 2, 0] }
  ], true);

  b.addLight([0, 0.45, -0.6], HOT_PINK, 0.95, 3.5);
  b.addLight([-0.55, 0.65, -3.15], SUNSET_ORANGE, 1.2, 3.8);
  b.addLight([-0.55, 0.55, -5.05], CYAN, 1.0, 3.5);

  return b.build();
}

// ============================================================================
// COURSE 7: VAPORWAVE VALLEY (Par 3)
// Multi-tier downhill glacier valley (y = 0.46 -> 0.23 -> 0) with slick
// crystalline ice sheets, animated sliding cryo-prisms & floating polyhedra.
// ============================================================================
export function getCourse7() {
  const b = new CourseBuilder({
    id: 7,
    name: 'VAPORWAVE VALLEY',
    subtitle: 'CRYO-GLACIER DESCENT',
    par: 3,
    teePosition: [0, 0.48, 0.30],
    holePosition: [0, 0.0, -4.45],
    bounds: { minX: -2.4, maxX: 2.4, minY: -1.5, maxY: 4.5, minZ: -6.2, maxZ: 2.2 }
  });

  const wt = DEFAULT_WALL_T;
  const topY = 0.46;
  const midY = 0.23;

  // Tier 1 Summit Tee: x in [-0.65, 0.65], z in [-0.40, 0.65], y = 0.46 (grass for stable tee!)
  b.addFloor(0, 0.125, 1.30, 1.05, topY, { surfaceType: 'grass', emissive: CYAN, emissiveIntensity: 0.30 });

  // Flush OBB Ice Ramp 1 DOWN: z from -0.40 to -1.25, y: 0.46 -> 0.23
  b.addRampZ(0, -0.40, -1.25, 1.30, topY, midY, { surfaceType: 'ice', emissive: CYAN });

  // Tier 2 Mid Cryo-Basin (Slick Ice Sheet): x in [-0.65, 0.65], z in [-2.55, -1.25], y = 0.23
  b.addFloor(0, -1.90, 1.30, 1.30, midY, { surfaceType: 'ice', emissive: CYAN, emissiveIntensity: 0.40 });

  // Side Snow/Sand Brake Strips along edges of Mid Basin
  b.addFloor(-0.52, -1.90, 0.24, 0.90, midY + 0.0015, { surfaceType: 'sand', seamPad: 0 });
  b.addFloor(0.52, -1.90, 0.24, 0.90, midY + 0.0015, { surfaceType: 'sand', seamPad: 0 });

  // Flush OBB Ramp 2 DOWN: z from -2.55 to -3.40, y: 0.23 -> 0
  b.addRampZ(0, -2.55, -3.40, 1.30, midY, 0, { surfaceType: 'ice', emissive: PURPLE });

  // Tier 3 Lower Ice Entry + Grass Green: x in [-0.65, 0.65], z in [-4.95, -3.40], y = 0
  b.addFloor(0, -3.675, 1.30, 0.55, 0, { surfaceType: 'ice', emissive: CYAN, emissiveIntensity: 0.36 });
  b.addFloor(0, -4.45, 1.30, 1.00, 0, { surfaceType: 'grass', emissive: HOT_PINK, emissiveIntensity: 0.28 });

  // Continuous Sealed Glacier Walls (h = 0.66 covers topY + 0.20 along entire canyon!)
  b.addWall(-0.65 - wt * 0.5, -2.15, wt, 5.60 + wt * 2, 0.66, 0, { color: ICE_CRYSTAL, emissive: CYAN, emissiveIntensity: 0.55 });
  b.addWall(0.65 + wt * 0.5, -2.15, wt, 5.60 + wt * 2, 0.66, 0, { color: ICE_CRYSTAL, emissive: CYAN, emissiveIntensity: 0.55 });
  b.addWall(0, 0.65 + wt * 0.5, 1.30 + wt * 2, wt, 0.22, topY, { color: CYAN });
  b.addWall(0, -4.95 - wt * 0.5, 1.30 + wt * 2, wt, 0.22, 0, { color: HOT_PINK });

  // Active Animated Obstacles: Counter-Sliding Cryo-Prism Blockers
  const prism1 = b.addWall(0, -1.90, 0.38, 0.09, 0.14, midY, {
    color: PURPLE,
    emissive: PURPLE,
    emissiveIntensity: 0.95,
    animated: true
  });
  const prism2 = b.addWall(0, -3.85, 0.36, 0.09, 0.14, 0, {
    color: HOT_PINK,
    emissive: HOT_PINK,
    emissiveIntensity: 0.95,
    animated: true
  });
  b.animate(prism1, 'position', [
    { time: 0.0, value: [-0.36, midY + 0.07, -1.90] },
    { time: 2.0, value: [0.36, midY + 0.07, -1.90] },
    { time: 4.0, value: [-0.36, midY + 0.07, -1.90] }
  ], true);
  b.animate(prism2, 'position', [
    { time: 0.0, value: [0.36, 0.07, -3.85] },
    { time: 2.0, value: [-0.36, 0.07, -3.85] },
    { time: 4.0, value: [0.36, 0.07, -3.85] }
  ], true);

  // Iconic Floating Vaporwave Sculptures Overhead
  const floatCube1 = b.addDecorMesh({
    type: 'box',
    position: [-0.95, 0.95, -1.6],
    rotation: [0.4, 0.4, 0],
    scale: [0.22, 0.22, 0.22],
    color: PURPLE,
    emissiveColor: PURPLE,
    emissiveIntensity: 0.80
  });
  const floatOrb = b.addDecorMesh({
    type: 'sphere',
    position: [0.95, 0.85, -2.9],
    scale: [0.26, 0.26, 0.26],
    color: HOT_PINK,
    emissiveColor: SUNSET_ORANGE,
    emissiveIntensity: 0.85
  });
  const floatTorus = b.addDecorMesh({
    type: 'torus',
    position: [0, 0.95, -4.45],
    rotation: [Math.PI / 3, 0, 0],
    scale: [0.35, 0.35, 0.35],
    color: CYAN,
    emissiveColor: CYAN,
    emissiveIntensity: 0.85
  });

  b.animate(floatCube1, 'rotation', [
    { time: 0, value: [0.4, 0, 0] },
    { time: 6, value: [0.4 + Math.PI * 2, Math.PI * 2, 0] }
  ], true);
  b.animate(floatOrb, 'position', [
    { time: 0, value: [0.95, 0.80, -2.9] },
    { time: 2.5, value: [0.95, 1.08, -2.9] },
    { time: 5.0, value: [0.95, 0.80, -2.9] }
  ], true);
  b.animate(floatTorus, 'rotation', [
    { time: 0, value: [Math.PI / 3, 0, 0] },
    { time: 5, value: [Math.PI / 3, Math.PI * 2, 0] }
  ], true);

  b.addLight([0, topY + 0.5, 0.2], CYAN, 0.95, 3.5);
  b.addLight([0, midY + 0.55, -1.9], PURPLE, 1.05, 3.8);
  b.addLight([0, 0.55, -4.45], HOT_PINK, 1.0, 3.5);

  return b.build();
}

// ============================================================================
// COURSE 8: OUTRUN FINALE (Par 5)
// Multi-route grand championship finale:
//   - Left safe Oscillating Cyber-Bridge OR Right daring Boost Jump Ramp
//   - Twin Counter-Rotating Synth-Spinners + side Sand Bunkers
//   - Arcade Pinball Bumper Gauntlet
//   - Boost Highway Climb up to Elevated Championship Cup Sanctuary!
// ============================================================================
export function getCourse8() {
  const b = new CourseBuilder({
    id: 8,
    name: 'OUTRUN FINALE',
    subtitle: '1984 GRAND CHAMPIONSHIP GAUNTLET',
    par: 5,
    teePosition: [0, 0.02, 0.38],
    holePosition: [0, 0.22, -6.95],
    bounds: { minX: -2.8, maxX: 2.8, minY: -1.5, maxY: 5.0, minZ: -8.8, maxZ: 2.4 }
  });

  const wt = DEFAULT_WALL_T;
  const crownY = 0.22;

  // Stage 1 — Start Split Plaza: x in [-0.90, 0.90], z in [-0.75, 0.70], y = 0
  b.addFloor(0, -0.025, 1.80, 1.45, 0, {
    surfaceType: 'grass',
    emissive: HOT_PINK,
    emissiveIntensity: 0.30,
    seamPadZ: 0.002
  });

  // Route A (Left): Animated Oscillating Cyber-Bridge spanning z in [-1.75, -0.75], flush at y = 0!
  const oscBridge = b.addFloor(-0.42, -1.25, 0.52, 1.00, 0, {
    surfaceType: 'metal',
    color: PURPLE,
    emissive: CYAN,
    emissiveIntensity: 0.68,
    seamPadX: 0,
    seamPadZ: 0.008,
    animated: true
  });
  const oscBridgeY = -FLOOR_THICKNESS * 0.5;
  b.animate(oscBridge, 'position', [
    { time: 0.0, value: [-0.58, oscBridgeY, -1.25] },
    { time: 2.0, value: [-0.20, oscBridgeY, -1.25] },
    { time: 4.0, value: [-0.58, oscBridgeY, -1.25] }
  ], true);

  // Route B (Right): Flush Boost Jump Ramp (z from -0.75 to -1.22, y: 0 -> 0.055) jumping gap to z = -1.75!
  const rightJump = b.addRampZ(0.46, -0.75, -1.22, 0.46, 0, 0.055, {
    surfaceType: 'boost',
    boostDirection: [0, 0.13, -0.99],
    boostForce: 18.0,
    seamPad: 0.004
  });
  b.animate(rightJump.meshIndex, 'emissiveIntensity', [
    { time: 0.0, value: 0.50 }, { time: 0.4, value: 1.25 }, { time: 0.8, value: 0.50 }
  ], true);

  // Stage 2 & 3 — Main Gauntlet Fairway (Twin Spinners + Pinball Bumpers + Boost Approach)
  // x in [-0.90, 0.90], z in [-5.30, -1.75], y = 0
  b.addFloor(0, -3.525, 1.80, 3.55, 0, {
    surfaceType: 'grass',
    emissive: PURPLE,
    emissiveIntensity: 0.24
  });

  // Side Sand Traps flanking Twin Spinners (z around -2.60)
  b.addFloor(-0.70, -2.60, 0.34, 0.85, 0.0015, { surfaceType: 'sand', seamPad: 0 });
  b.addFloor(0.70, -2.60, 0.34, 0.85, 0.0015, { surfaceType: 'sand', seamPad: 0 });

  // Twin Counter-Rotating Synth-Spinners AT BALL HEIGHT (z = -2.60, y: 0.006..0.082)!
  b.addBumper(-0.36, -2.60, 0.04, 0, { height: 0.22, color: SUNSET_ORANGE, bumperImpulse: 0.4 });
  b.addBumper(0.36, -2.60, 0.04, 0, { height: 0.22, color: CYAN, bumperImpulse: 0.4 });
  const spinnerL = b.addWall(-0.36, -2.60, 0.68, 0.05, 0.076, 0.006, {
    color: SUNSET_ORANGE,
    emissive: SUNSET_ORANGE,
    emissiveIntensity: 1.0,
    animated: true
  });
  const spinnerR = b.addWall(0.36, -2.60, 0.68, 0.05, 0.076, 0.006, {
    color: CYAN,
    emissive: CYAN,
    emissiveIntensity: 1.0,
    animated: true
  });
  b.animate(spinnerL, 'rotation', [
    { time: 0.0, value: [0, 0, 0] },
    { time: 2.8, value: [0, Math.PI * 2, 0] }
  ], true);
  b.animate(spinnerR, 'rotation', [
    { time: 0.0, value: [0, Math.PI * 2, 0] },
    { time: 2.8, value: [0, 0, 0] }
  ], true);

  // Stage 3 — Pinball Bumper Diamond (z: -3.55 -> -4.35)
  b.addBumper(0, -3.55, 0.065, 0, { color: HOT_PINK });
  b.addBumper(-0.32, -3.95, 0.065, 0, { color: CYAN });
  b.addBumper(0.32, -3.95, 0.065, 0, { color: CYAN });
  b.addBumper(0, -4.35, 0.065, 0, { color: SUNSET_ORANGE });

  // Stage 4 — Boost Highway Strip -> Flush OBB Ramp UP -> Elevated Championship Terrace
  const finalBoost = b.addFloor(0, -4.95, 0.48, 0.55, 0.0015, {
    surfaceType: 'boost',
    seamPad: 0,
    boostDirection: [0, 0, -1],
    boostForce: 15.0
  });
  b.animate(finalBoost.meshIndex, 'emissiveIntensity', [
    { time: 0.0, value: 0.45 }, { time: 0.4, value: 1.20 }, { time: 0.8, value: 0.45 }
  ], true);

  // Flush OBB Ramp UP: x in [-0.90, 0.90], z from -5.30 to -6.10, y: 0 -> 0.22
  b.addRampZ(0, -5.30, -6.10, 1.80, 0, crownY, { surfaceType: 'metal', emissive: CYAN });

  // Championship Cup Sanctuary: x in [-0.90, 0.90], z in [-7.50, -6.10], y = 0.22
  b.addFloor(0, -6.80, 1.80, 1.40, crownY, {
    surfaceType: 'grass',
    emissive: LASER_GOLD,
    emissiveIntensity: 0.34
  });

  // Final Sliding Laser Crown Gate on Championship Terrace (z = -6.38)
  const crownGate = b.addWall(0, -6.38, 0.46, 0.06, 0.13, crownY, {
    color: HOT_PINK,
    emissive: HOT_PINK,
    emissiveIntensity: 1.10,
    animated: true
  });
  b.animate(crownGate, 'position', [
    { time: 0.0, value: [-0.46, crownY + 0.065, -6.38] },
    { time: 1.9, value: [0.46, crownY + 0.065, -6.38] },
    { time: 3.8, value: [-0.46, crownY + 0.065, -6.38] }
  ], true);

  // Enclosure Guardrails
  // Start back wall & side walls
  b.addWall(0, 0.70 + wt * 0.5, 1.80 + wt * 2, wt);
  b.addWall(-0.90 - wt * 0.5, -0.025, wt, 1.45 + wt);
  b.addWall(0.90 + wt * 0.5, -0.025, wt, 1.45 + wt);
  // Center divider & outer shoulders at z = -0.75 (funnels cleanly into Left Bridge or Right Boost!)
  b.addWall(0.06, -0.75 - wt * 0.5, 0.30, wt, DEFAULT_WALL_H, 0, { color: CYAN });
  b.addWall(0.80, -0.75 - wt * 0.5, 0.22, wt, DEFAULT_WALL_H, 0, { color: CYAN });

  // Main Gauntlet + Ramp + Championship Terrace continuous tall walls (z: -1.75 -> -7.50, h = 0.42)
  b.addWall(-0.90 - wt * 0.5, -4.625, wt, 5.75 + wt * 2, 0.42, 0, { color: HOT_PINK });
  b.addWall(0.90 + wt * 0.5, -4.625, wt, 5.75 + wt * 2, 0.42, 0, { color: CYAN });
  b.addWall(0, -7.50 - wt * 0.5, 1.80 + wt * 2, wt, 0.42, 0, { color: LASER_GOLD });

  // Back-corner 45° Championship Bank Walls
  b.addWall(-0.72, -7.32, 0.40, 0.07, 0.20, crownY, { yaw: Math.PI / 4, color: LASER_GOLD });
  b.addWall(0.72, -7.32, 0.40, 0.07, 0.20, crownY, { yaw: -Math.PI / 4, color: LASER_GOLD });

  // Grand Championship Archway & Palms
  b.addNeonArch(0, -6.20, 1.82, 0.62, crownY, LASER_GOLD);
  b.addPalmTree(-1.22, -6.95, crownY, 0.75, HOT_PINK);
  b.addPalmTree(1.22, -6.95, crownY, 0.75, CYAN);

  b.addLight([0, 0.5, 0.1], HOT_PINK, 0.9, 3.5);
  b.addLight([0, 0.55, -2.6], SUNSET_ORANGE, 1.1, 4.0);
  b.addLight([0, 0.55, -4.0], CYAN, 0.95, 3.5);
  b.addLight([0, 0.55, -5.2], NEON_GREEN, 0.95, 3.5);
  b.addLight([0, crownY + 0.65, -6.95], LASER_GOLD, 1.3, 4.2);

  return b.build();
}

// ============================================================================
// KEYFRAME ANIMATION ENGINE
// ============================================================================

/**
 * Interpolate scalar or vec3 keyframe track at `time` (seconds).
 */
export function interpolateKeyframes(keyframes, time, loop = true) {
  if (!Array.isArray(keyframes) || keyframes.length === 0) return null;
  if (keyframes.length === 1) {
    return Array.isArray(keyframes[0].value) ? [...keyframes[0].value] : keyframes[0].value;
  }

  const startTime = keyframes[0].time;
  const endTime = keyframes[keyframes.length - 1].time;
  const duration = endTime - startTime;
  if (duration <= 0) {
    return Array.isArray(keyframes[0].value) ? [...keyframes[0].value] : keyframes[0].value;
  }

  let t = Number.isFinite(time) ? time : 0;
  if (loop) {
    t = startTime + ((t - startTime) % duration);
    if (t < startTime) t += duration;
  } else {
    t = Math.max(startTime, Math.min(t, endTime));
  }

  let k0 = keyframes[0];
  let k1 = keyframes[keyframes.length - 1];
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (t >= keyframes[i].time && t <= keyframes[i + 1].time) {
      k0 = keyframes[i];
      k1 = keyframes[i + 1];
      break;
    }
  }

  const segDur = k1.time - k0.time;
  const alpha = segDur > 1e-9 ? (t - k0.time) / segDur : 0;

  if (typeof k0.value === 'number') {
    return k0.value + (k1.value - k0.value) * alpha;
  }
  if (Array.isArray(k0.value)) {
    return [
      k0.value[0] + (k1.value[0] - k0.value[0]) * alpha,
      k0.value[1] + (k1.value[1] - k0.value[1]) * alpha,
      k0.value[2] + (k1.value[2] - k0.value[2]) * alpha
    ];
  }
  return k0.value;
}

/**
 * Update all keyframe animations on `course` at `time` (seconds).
 * Updates both `course.meshes[anim.meshIndex]` (plus optional attached SceneNode `.node`)
 * AND `course.colliders[anim.colliderIndex]` in lockstep!
 */
export function updateCourseAnimations(course, time) {
  if (!course || !Array.isArray(course.animations)) return;

  for (let i = 0; i < course.animations.length; i++) {
    const anim = course.animations[i];
    const value = interpolateKeyframes(anim.keyframes, time, anim.loop !== false);
    if (value === null || value === undefined) continue;

    // 1) Update visual mesh descriptor (and optional live SceneNode/Mesh attached as .node)
    if (anim.meshIndex !== undefined && anim.meshIndex >= 0 && anim.meshIndex < course.meshes.length) {
      const meshDef = course.meshes[anim.meshIndex];
      meshDef[anim.property] = Array.isArray(value) ? [...value] : value;

      const sceneNode = meshDef.node || meshDef.sceneNode;
      if (sceneNode) {
        if (anim.property === 'position' || anim.property === 'rotation' || anim.property === 'scale') {
          sceneNode[anim.property] = [...value];
        } else if (anim.property === 'emissiveIntensity' && sceneNode.material) {
          sceneNode.material.emissiveIntensity = value;
        } else if (anim.property === 'emissiveColor' && sceneNode.material) {
          sceneNode.material.emissiveColor = [...value];
        }
      }
    }

    // 2) Update physics collider descriptor (PhysicsWorld syncs kinematic motion automatically!)
    if (anim.colliderIndex !== undefined && anim.colliderIndex >= 0 && anim.colliderIndex < course.colliders.length) {
      const colDef = course.colliders[anim.colliderIndex];
      colDef[anim.property] = Array.isArray(value) ? [...value] : value;
    }
  }
}

// ============================================================================
// COURSE REGISTRY & CLONE ACCESSORS
// ============================================================================

const COURSE_FACTORIES = [
  getCourse1,
  getCourse2,
  getCourse3,
  getCourse4,
  getCourse5,
  getCourse6,
  getCourse7,
  getCourse8
];

export const courses = COURSE_FACTORIES.map(fn => fn());

function hydrateCourseVectors(course) {
  if (!course) return null;
  attachXYZ(course.teePosition);
  attachXYZ(course.startPosition);
  attachXYZ(course.tee);
  attachXYZ(course.holePosition);
  if (course.hole && course.hole.position) {
    attachXYZ(course.hole.position);
  }
  return course;
}

/**
 * Return a fresh deep-cloned course by 0-based index (0..7) so animations never mutate templates.
 */
export function getCourse(index) {
  if (index < 0 || index >= courses.length) return null;
  const clone = JSON.parse(JSON.stringify(courses[index]));
  return hydrateCourseVectors(clone);
}

export function getAllCourses() {
  return courses.map((_, idx) => getCourse(idx));
}

export default courses;
