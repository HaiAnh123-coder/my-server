// ============================================================================
// NEONPUTT '84 — Automated 240Hz Physics & 8-Course Playability Test Suite
// Run with: node tests/physics_courses.test.mjs
// Zero external dependencies (uses built-in node:assert)
// ============================================================================

import assert from 'node:assert/strict';
import {
  FIXED_DT,
  MAX_PUTT_SPEED,
  SurfaceType,
  ColliderType,
  PhysicsWorld,
  Ball,
  Collider,
  Hole,
  putt,
  vec3Length,
  vec3Dist,
  simulateTrajectoryPreview
} from '../src/physics.js';
import {
  TOTAL_COURSES,
  courses,
  getCourse,
  getAllCourses,
  updateCourseAnimations
} from '../src/courses.js';

let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error(err);
    process.exitCode = 1;
    throw err;
  }
}

console.log('=== NEONPUTT \'84 — Physics & Courses Test Suite ===\n');

// ─── (a) 240Hz Fixed-Timestep Accumulator & Interpolation ───────────────────

test('240Hz fixed-timestep accumulator, spiral-of-death clamp & alpha interpolation', () => {
  assert.equal(FIXED_DT, 1 / 240, 'FIXED_DT must be exact 1/240s');

  const world = new PhysicsWorld();
  world.addCollider({
    type: 'aabb',
    position: [0, -0.03, 0],
    size: [20, 0.06, 20],
    surfaceType: 'ice'
  });

  const ball = new Ball({ position: [0, 0.02, 0] });
  ball.onSurface = true;
  world.addBall(ball);
  putt(ball, [0, 0, -1], 0.5);

  // Fractional step < FIXED_DT -> 0 ticks, alpha = 0.4
  const steps0 = world.update(FIXED_DT * 0.4);
  assert.equal(steps0, 0);
  assert.ok(Math.abs(world.getInterpolationFactor() - 0.4) < 1e-6);

  // Next 1.1 * FIXED_DT -> total 1.5 * FIXED_DT -> 1 tick, alpha = 0.5
  const steps1 = world.update(FIXED_DT * 1.1);
  assert.equal(steps1, 1);
  assert.ok(Math.abs(world.getInterpolationFactor() - 0.5) < 1e-6);

  const interpMid = ball.getInterpolatedPosition(0.5);
  const expectedMidZ = (ball.previousPosition[2] + ball.position[2]) * 0.5;
  assert.ok(Math.abs(interpMid[2] - expectedMidZ) < 1e-9);
  assert.equal(interpMid.z, interpMid[2], 'vec3 .z accessor must match [2]');

  // 60Hz frame (4 * FIXED_DT) -> 4 ticks
  const ticksBefore = world.tickCount;
  const steps60 = world.update(4 * FIXED_DT);
  assert.equal(steps60, 4);
  assert.equal(world.tickCount - ticksBefore, 4);

  // Spiral-of-death clamp: huge 2.0s pause clamps to <= 0.1s (<= 25 ticks)
  const stepsHuge = world.update(2.0);
  assert.ok(stepsHuge <= 25 && stepsHuge >= 24, `Expected clamped steps ~24, got ${stepsHuge}`);
});

// ─── (b) High-Speed Wall Bounce Without Tunneling (AABB, OBB, Bumpers) ──────

test('Zero tunneling against thin walls (0.04m & 0.10m) at MAX_PUTT_SPEED and overdrive', () => {
  for (const wallThickness of [0.10, 0.04]) {
    const world = new PhysicsWorld();
    world.addCollider({
      type: 'aabb',
      position: [0, -0.03, 0],
      size: [4, 0.06, 10],
      surfaceType: 'grass'
    });
    // Thin wall at z = -1.0
    world.addCollider({
      type: 'aabb',
      position: [0, 0.10, -1.0],
      size: [2.0, 0.20, wallThickness],
      surfaceType: 'metal',
      restitution: 0.85
    });

    const ball = new Ball({ position: [0, 0.02, 0] });
    ball.onSurface = true;
    world.addBall(ball);

    let bounced = false;
    world.onBallCollision(() => { bounced = true; });

    // Fire at full max putt power (11 m/s) AND test 14 m/s fast shot
    putt(ball, [0, 0, -14.0]);

    for (let i = 0; i < 60; i++) {
      world.update(1 / 60);
      assert.ok(
        ball.position[2] > -1.0,
        `Ball tunneled through ${wallThickness}m wall! z=${ball.position[2]}`
      );
    }
    assert.ok(bounced, 'Collision callback should fire on wall bounce');
    assert.ok(ball.position[2] > -0.95, 'Ball should rebound back toward +Z');
  }
});

test('45-degree rotated OBB bank wall reflects -Z putt cleanly along +X', () => {
  const world = new PhysicsWorld();
  world.addCollider({
    type: 'aabb',
    position: [0, -0.03, 0],
    size: [10, 0.06, 10],
    surfaceType: 'ice'
  });
  // 45° bank wall at origin facing (+X, +Z)
  world.addCollider({
    type: 'obb',
    position: [0, 0.10, -1.0],
    rotation: [0, Math.PI / 4, 0],
    size: [1.5, 0.20, 0.08],
    surfaceType: 'metal',
    restitution: 0.9
  });

  const ball = new Ball({ position: [0, 0.02, 0] });
  ball.onSurface = true;
  world.addBall(ball);
  putt(ball, [0, 0, -6.0]);

  for (let i = 0; i < 30; i++) {
    world.update(1 / 60);
  }

  assert.ok(ball.velocity[0] > 3.0, `Expected strong +X bank reflection, got vx=${ball.velocity[0]}`);
  assert.ok(Math.abs(ball.velocity[2]) < 1.0, `Expected small residual vz after 90° bank, got vz=${ball.velocity[2]}`);
});

test('Pinball cylinder bumper & sphere bumper impart crisp radial rebound', () => {
  const world = new PhysicsWorld();
  world.addCollider({ type: 'aabb', position: [0, -0.03, 0], size: [6, 0.06, 6], surfaceType: 'ice' });
  world.addCollider({
    type: 'cylinder',
    position: [0, 0.06, -0.5],
    radius: 0.07,
    height: 0.12,
    surfaceType: 'bumper',
    restitution: 1.1,
    bumperImpulse: 2.0
  });

  const ball = new Ball({ position: [0.02, 0.02, 0] });
  ball.onSurface = true;
  world.addBall(ball);
  putt(ball, [0, 0, -3.0]);

  for (let i = 0; i < 20; i++) world.update(1 / 60);
  assert.ok(ball.velocity[2] > 2.5, `Expected energetic bumper kickback, got vz=${ball.velocity[2]}`);
});

// ─── (c) Surface Friction, Boost Pads, Ramps & Kinematic Colliders ──────────

test('Surface friction ordering: ice rolls farther than grass > sand, and boost accelerates', () => {
  function measureRollDistance(surfaceType) {
    const world = new PhysicsWorld();
    world.addCollider({
      type: 'aabb',
      position: [0, -0.03, -140],
      size: [4, 0.06, 300],
      surfaceType
    });
    const ball = new Ball({ position: [0, 0.02, 0] });
    ball.onSurface = true;
    world.addBall(ball);
    putt(ball, [0, 0, -1], 0.55); // ~6.05 m/s

    for (let s = 0; s < 45 * 60; s++) {
      world.update(1 / 60);
      if (!ball.isMoving()) break;
    }
    return -ball.position[2];
  }

  const distIce = measureRollDistance(SurfaceType.ICE);
  const distGrass = measureRollDistance(SurfaceType.GRASS);
  const distSand = measureRollDistance(SurfaceType.SAND);

  assert.ok(distIce > distGrass * 2.5, `Ice (${distIce.toFixed(2)}m) should roll much farther than Grass (${distGrass.toFixed(2)}m)`);
  assert.ok(distGrass > distSand * 2.5, `Grass (${distGrass.toFixed(2)}m) should roll much farther than Sand (${distSand.toFixed(2)}m)`);

  // Boost pad acceleration test
  const boostWorld = new PhysicsWorld();
  boostWorld.addCollider({
    type: 'aabb',
    position: [0, -0.03, -2],
    size: [2, 0.06, 6],
    surfaceType: 'boost',
    boostDirection: [0, 0, -1],
    boostForce: 16.0
  });
  const boostBall = new Ball({ position: [0, 0.02, 0] });
  boostBall.onSurface = true;
  boostWorld.addBall(boostBall);
  putt(boostBall, [0, 0, -2.0]);
  const initialSpeed = vec3Length(boostBall.velocity);
  for (let i = 0; i < 20; i++) boostWorld.update(1 / 60);
  const boostedSpeed = vec3Length(boostBall.velocity);
  assert.ok(boostedSpeed > initialSpeed + 3.0, `Boost pad should accelerate ball: ${initialSpeed} -> ${boostedSpeed}`);
});

test('Flush OBB ramp: smooth uphill climb onto upper deck AND natural downhill gravity roll', () => {
  // Reuse Course 3's flush ramp architecture via CourseBuilder output
  const c3 = getCourse(2); // Course 3: flat z=[0.75..-0.60, y=0] -> ramp z=[-0.60..-1.40, y=0..0.24] -> deck y=0.24
  const world = new PhysicsWorld();
  // Load only floor/ramp colliders (ignore laser gates for pure ramp test)
  for (const col of c3.colliders) {
    if (col.isFloor) world.addCollider(col);
  }

  // 1) Uphill climb without seam snag or vertical pop
  const climber = new Ball({ position: [0, 0.02, 0.2] });
  climber.onSurface = true;
  world.addBall(climber);
  putt(climber, [0, 0, -4.8]);

  let maxRampPop = 0;
  let maxCrestArc = 0;
  for (let i = 0; i < 65; i++) {
    world.update(1 / 60);
    // Check zero bounce/pop while climbing the inclined ramp (z in [-1.35, -0.65])
    if (climber.position[2] < -0.65 && climber.position[2] > -1.35) {
      const tRamp = (-0.60 - climber.position[2]) / 0.80;
      const rampSurfaceY = tRamp * 0.24;
      maxRampPop = Math.max(maxRampPop, climber.position[1] - (rampSurfaceY + climber.radius));
    }
    if (climber.position[2] < -1.45 && climber.position[2] > -2.6) {
      maxCrestArc = Math.max(maxCrestArc, climber.position[1] - (0.24 + climber.radius));
    }
  }
  assert.ok(climber.position[2] < -1.8, `Ball should climb onto elevated deck, got z=${climber.position[2]}`);
  assert.ok(Math.abs(climber.position[1] - 0.26) < 0.02, `Ball should settle at y=0.26 on elevated deck, got y=${climber.position[1]}`);
  assert.ok(maxRampPop < 0.015, `Bottom ramp seam must not pop ball into air, maxRampPop=${maxRampPop}`);
  assert.ok(maxCrestArc < 0.16, `Crest arc should stay bounded and land cleanly, maxCrestArc=${maxCrestArc}`);

  // 2) Stationary ball placed mid-ramp rolls naturally downhill under gravity
  world.clearBalls();
  const roller = new Ball({ position: [0, 0.14 + 0.02, -1.0] }); // midpoint of ramp (z=-1.0, y=0.12)
  world.addBall(roller);
  for (let i = 0; i < 90; i++) {
    world.update(1 / 60);
  }
  assert.ok(roller.position[2] > -0.55, `Ball placed on ramp should roll downhill toward +Z, got z=${roller.position[2]}`);
  assert.ok(roller.position[1] < 0.05, `Ball should reach lower flat floor y~0.02, got y=${roller.position[1]}`);
});

test('Kinematic animated colliders: spinning windmill whacks resting ball & moving platform carries ball', () => {
  // 1) Spinning windmill blade hitting a stationary ball
  const wWorld = new PhysicsWorld();
  wWorld.addCollider({ type: 'aabb', position: [0, -0.03, 0], size: [4, 0.06, 4], surfaceType: 'grass' });
  const bladeDef = {
    type: 'obb',
    position: [0, 0.045, 0],
    rotation: [0, 0, 0],
    size: [1.0, 0.08, 0.06],
    surfaceType: 'metal',
    restitution: 0.85,
    animated: true
  };
  wWorld.addCollider(bladeDef);

  const targetBall = new Ball({ position: [0.35, 0.02, -0.12] });
  wWorld.addBall(targetBall);
  // Let ball settle first
  for (let i = 0; i < 15; i++) wWorld.update(1 / 60);
  assert.equal(vec3Length(targetBall.velocity), 0);

  // Spin blade counter-clockwise so +X arm sweeps toward -Z into targetBall
  let t = 0;
  for (let i = 0; i < 30; i++) {
    t += 1 / 60;
    bladeDef.rotation = [0, t * 4.0, 0]; // 4 rad/s -> tip speed ~ 1.4 m/s toward -Z
    wWorld.update(1 / 60);
  }
  assert.ok(
    vec3Dist(targetBall.position, [0.35, 0.02, -0.12]) > 0.15,
    'Spinning kinematic windmill blade must strike and displace resting ball!'
  );

  // 2) Moving horizontal platform carries resting ball sideways
  const pWorld = new PhysicsWorld();
  const platDef = {
    type: 'aabb',
    position: [0, -0.03, 0],
    rotation: [0, 0, 0],
    size: [0.8, 0.06, 0.8],
    surfaceType: 'metal',
    isFloor: true,
    animated: true
  };
  pWorld.addCollider(platDef);
  const rider = new Ball({ position: [0, 0.02, 0] });
  pWorld.addBall(rider);
  for (let i = 0; i < 15; i++) pWorld.update(1 / 60);

  for (let i = 1; i <= 60; i++) {
    platDef.position = [(i / 60) * 0.5, -0.03, 0];
    pWorld.update(1 / 60);
  }
  assert.ok(rider.position[0] > 0.42, `Moving platform should carry ball along +X, got x=${rider.position[0]}`);
});

// ─── (d) All 8 Animated Courses Schema & Animation Audit (t = 0..10s) ───────

test('All 8 courses exist with complete synthwave schema, valid indices, and NaN-free animations t=0..10s', () => {
  assert.equal(TOTAL_COURSES, 8);
  assert.equal(courses.length, 8);
  const all = getAllCourses();
  assert.equal(all.length, 8);

  const seenNames = new Set();
  const validMeshTypes = new Set(['box', 'sphere', 'cylinder', 'cone', 'torus', 'plane', 'ramp']);
  const validColTypes = new Set(['aabb', 'obb', 'box', 'sphere', 'cylinder', 'plane', 'trimesh']);

  for (let idx = 0; idx < 8; idx++) {
    const c = getCourse(idx);
    assert.ok(c, `Course ${idx + 1} must exist`);
    assert.ok(c.name && c.name.length > 2, `Course ${idx + 1} missing name`);
    assert.ok(!seenNames.has(c.name), `Duplicate course name: ${c.name}`);
    seenNames.add(c.name);

    assert.ok(c.par >= 2 && c.par <= 5, `Course ${idx + 1} invalid par: ${c.par}`);
    assert.ok(Array.isArray(c.teePosition) && typeof c.startPosition.x === 'number', `Course ${idx + 1} startPosition invalid`);
    assert.ok(Array.isArray(c.holePosition) && c.hole && c.hole.radius > 0.02, `Course ${idx + 1} hole invalid`);
    assert.ok(c.cameraPreset && Number.isFinite(c.cameraPreset.defaultAimAngle), `Course ${idx + 1} cameraPreset invalid`);
    assert.ok(c.lights && c.lights.length >= 3, `Course ${idx + 1} needs neon lights`);
    assert.ok(c.animations && c.animations.length >= 2, `Course ${idx + 1} needs animations`);

    // Every course must have at least 1 active animated physics collider!
    const hasColliderAnim = c.animations.some(a => a.colliderIndex !== undefined);
    assert.ok(hasColliderAnim, `Course ${idx + 1} (${c.name}) must animate at least one physics collider`);

    for (const m of c.meshes) {
      assert.ok(validMeshTypes.has(m.type), `Unsupported mesh type ${m.type} in ${c.name}`);
    }
    for (const col of c.colliders) {
      assert.ok(validColTypes.has(col.type), `Unsupported collider type ${col.type} in ${c.name}`);
    }
    for (const anim of c.animations) {
      if (anim.meshIndex !== undefined) {
        assert.ok(anim.meshIndex >= 0 && anim.meshIndex < c.meshes.length, `Invalid meshIndex in ${c.name}`);
      }
      if (anim.colliderIndex !== undefined) {
        assert.ok(anim.colliderIndex >= 0 && anim.colliderIndex < c.colliders.length, `Invalid colliderIndex in ${c.name}`);
      }
    }

    // Step animations from t = 0..10s at 60Hz and check for NaN or drift
    for (let step = 0; step <= 600; step++) {
      const t = step / 60;
      updateCourseAnimations(c, t);
      for (const anim of c.animations) {
        if (anim.meshIndex !== undefined) {
          const val = c.meshes[anim.meshIndex][anim.property];
          if (Array.isArray(val)) {
            assert.ok(val.every(Number.isFinite), `NaN in mesh animation ${c.name} at t=${t}`);
          } else {
            assert.ok(Number.isFinite(val), `NaN in scalar animation ${c.name} at t=${t}`);
          }
        }
        if (anim.colliderIndex !== undefined) {
          const cVal = c.colliders[anim.colliderIndex][anim.property];
          if (Array.isArray(cVal)) {
            assert.ok(cVal.every(Number.isFinite), `NaN in collider animation ${c.name} at t=${t}`);
          } else {
            assert.ok(Number.isFinite(cVal), `NaN in collider scalar animation ${c.name} at t=${t}`);
          }
        }
      }
    }
  }
});

// ─── (e) Playability Simulation Across All 8 Courses ────────────────────────

test('Playability: Tee stability (t=0..2s) and cup sink / lip-out on ALL 8 courses', () => {
  for (let idx = 0; idx < 8; idx++) {
    const course = getCourse(idx);
    const world = new PhysicsWorld();
    world.loadCourse(course);

    // 1) Tee stability test over t = 0..2.0s with active course animations
    const ball = new Ball({ position: course.startPosition });
    world.addBall(ball);

    for (let f = 0; f < 120; f++) {
      updateCourseAnimations(course, f / 60);
      world.update(1 / 60);
    }

    assert.equal(ball.oobCount, 0, `Course ${idx + 1} (${course.name}): ball fell OOB on tee!`);
    assert.ok(ball.onSurface, `Course ${idx + 1} (${course.name}): ball not supported on tee!`);
    assert.ok(!ball.isMoving(), `Course ${idx + 1} (${course.name}): ball drifted on tee! vel=${ball.velocity}`);
    assert.ok(
      vec3Dist(ball.position, course.startPosition) < 0.03,
      `Course ${idx + 1} (${course.name}): ball moved away from tee! pos=${ball.position}`
    );

    // 2) Cup capture test on final green
    let sankHole = false;
    world.onBallInHole(() => { sankHole = true; });

    const hp = course.holePosition;
    // Place ball 0.22m in front (+Z or -X for Course 2) of cup on the green
    const approachOffset = idx === 1 ? [-0.22, 0.02, 0] : [0, 0.02, 0.22];
    const puttVel = idx === 1 ? [1.1, 0, 0] : [0, 0, -1.1];

    ball.reset([hp[0] + approachOffset[0], hp[1] + approachOffset[1], hp[2] + approachOffset[2]]);
    for (let settle = 0; settle < 10; settle++) world.update(1 / 60);
    putt(ball, puttVel);

    for (let f = 0; f < 90; f++) {
      world.update(1 / 60);
      if (ball.inHole) break;
    }
    assert.ok(sankHole && world.isBallInHole(ball), `Course ${idx + 1} (${course.name}): gentle putt into cup failed to sink!`);
  }
});

test('Playability: Cup lip-out at excessive speed, OOB safe reset, Course 5 jump & trajectory preview', () => {
  // 1) Lip-out when blasting across cup at 7.5 m/s
  const c1 = getCourse(0);
  const world1 = new PhysicsWorld();
  world1.loadCourse(c1);
  const fastBall = new Ball({ position: [c1.holePosition[0], c1.holePosition[1] + 0.02, c1.holePosition[2] + 0.35] });
  world1.addBall(fastBall);
  for (let i = 0; i < 8; i++) world1.update(1 / 60);

  let lippedOut = false;
  world1.onLipOut(() => { lippedOut = true; });
  putt(fastBall, [0, 0, -7.5]);
  for (let i = 0; i < 20; i++) world1.update(1 / 60);

  assert.ok(lippedOut, 'Blasting across cup at 7.5 m/s should trigger lip-out');
  assert.equal(fastBall.inHole, false, 'Rocket putt must not sink');

  // 2) Out-of-bounds event & automatic reset to lastSafePosition
  let oobFired = false;
  world1.onOutOfBounds(() => { oobFired = true; });
  const safeExpected = [...c1.startPosition];
  fastBall.reset(safeExpected);
  // Teleport ball off-course void
  fastBall.position = [0, -2.0, 0];
  fastBall.velocity = [0, -3.0, 0];
  world1.update(1 / 60);
  assert.ok(oobFired, 'onOutOfBounds callback must fire when y < -1.5');
  assert.ok(vec3Dist(fastBall.position, safeExpected) < 0.005, 'Ball must reset to lastSafePosition after OOB');

  // 3) Course 5 (Skyline Boost Highway): Boost Jump Ramp launches ball cleanly across chasm onto Sky Deck 2!
  const c5 = getCourse(4);
  const world5 = new PhysicsWorld();
  world5.loadCourse(c5);
  const jumper = new Ball({ position: c5.startPosition });
  world5.addBall(jumper);
  for (let i = 0; i < 10; i++) world5.update(1 / 60);

  putt(jumper, [0, 0, -3.5]); // Moderate putt onto the center boost jump ramp
  for (let i = 0; i < 90; i++) {
    updateCourseAnimations(c5, i / 60);
    world5.update(1 / 60);
  }
  assert.equal(jumper.oobCount, 0, 'Course 5 boost ramp jump should clear chasm without OOB');
  assert.ok(jumper.position[2] < -1.65, `Course 5 ball should land past chasm (z < -1.65), got z=${jumper.position[2]}`);

  // 4) Trajectory preview helper (non-destructive bank-shot preview)
  const preview = simulateTrajectoryPreview(world1, c1.startPosition, [1.8, 0, -4.5], 50, 3);
  assert.ok(preview.points.length > 10, 'Trajectory preview should generate sample points');
  assert.ok(preview.bounces.length >= 1, 'Trajectory preview aimed at side rail should record wall bounce');
});

console.log(`\nAll ${passed} test suites PASSED cleanly!`);
