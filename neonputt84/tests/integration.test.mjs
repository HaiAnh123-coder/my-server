// ============================================================================
// NEONPUTT '84 — Cross-Module Integration & Wiring Test Suite
// Verifies exports/imports, 8-course schema, mesh/collider/surface/audio
// compatibility, 240Hz tee stability, and web shell integrity.
// Zero external dependencies (Node built-ins only).
// ============================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    failures.push({ name, err });
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err?.stack || err}`);
  }
}

// Minimal browser globals so importing browser-targeted modules in Node never crashes
if (typeof globalThis.window === 'undefined') {
  const listeners = new Map();
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    requestAnimationFrame: (cb) => setTimeout(() => cb(performance.now()), 16),
    cancelAnimationFrame: (id) => clearTimeout(id),
  };
}
if (typeof globalThis.document === 'undefined') {
  const makeDummyEl = (tag = 'div') => ({
    tagName: tag.toUpperCase(),
    style: {},
    children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    dataset: {},
    appendChild(c) { this.children.push(c); return c; },
    append(...cs) { this.children.push(...cs); },
    removeChild(c) {
      const i = this.children.indexOf(c);
      if (i >= 0) this.children.splice(i, 1);
      return c;
    },
    remove() {},
    setAttribute(k, v) { this[k] = v; },
    getAttribute(k) { return this[k] ?? null; },
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
  });
  globalThis.document = {
    body: makeDummyEl('body'),
    createElement: (tag) => makeDummyEl(tag),
    createTextNode: (text) => ({ nodeValue: text }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
}
if (typeof globalThis.requestAnimationFrame === 'undefined') {
  globalThis.requestAnimationFrame = globalThis.window.requestAnimationFrame;
  globalThis.cancelAnimationFrame = globalThis.window.cancelAnimationFrame;
}

// Helper: parse static ES module imports from source file
function parseNamedImports(sourceText) {
  const results = [];
  const importRegex = /import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  let match;
  while ((match = importRegex.exec(sourceText)) !== null) {
    const clause = match[1].trim();
    const spec = match[2].trim();
    const named = [];
    let hasDefault = false;

    const braceMatch = clause.match(/\{([\s\S]*?)\}/);
    if (braceMatch) {
      for (const raw of braceMatch[1].split(',')) {
        const part = raw.trim();
        if (!part) continue;
        const importedName = part.split(/\s+as\s+/)[0].trim();
        if (importedName) named.push(importedName);
      }
    }
    const beforeBrace = clause.replace(/\{[\s\S]*?\}/, '').replace(/,/g, '').trim();
    if (beforeBrace && !beforeBrace.startsWith('*')) {
      hasDefault = true;
    }
    results.push({ spec, named, hasDefault });
  }
  return results;
}

function toVec3Array(v) {
  if (Array.isArray(v)) return [Number(v[0]), Number(v[1]), Number(v[2])];
  if (v && typeof v === 'object') return [Number(v.x), Number(v.y), Number(v.z)];
  return null;
}

function getCourseStartPos(course) {
  return toVec3Array(course.startPosition ?? course.teePosition ?? course.tee);
}

function getCourseHolePos(course) {
  if (course.holePosition) return toVec3Array(course.holePosition);
  if (course.hole && course.hole.position) return toVec3Array(course.hole.position);
  return null;
}

function createMockAudioContext() {
  const makeParam = (initVal = 0) => ({
    value: initVal,
    setValueAtTime(v) { this.value = v; return this; },
    linearRampToValueAtTime(v) { this.value = v; return this; },
    exponentialRampToValueAtTime(v) { this.value = v; return this; },
    setTargetAtTime(v) { this.value = v; return this; },
    cancelScheduledValues() { return this; },
  });
  const makeNode = (extra = {}) => ({
    connect() { return this; },
    disconnect() {},
    ...extra,
  });
  return class MockAudioContext {
    constructor() {
      this.sampleRate = 44100;
      this.currentTime = 0;
      this.state = 'running';
      this.destination = makeNode();
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
    createGain() { return makeNode({ gain: makeParam(1) }); }
    createOscillator() {
      return makeNode({
        type: 'sine',
        frequency: makeParam(440),
        detune: makeParam(0),
        start() {},
        stop() {},
      });
    }
    createBiquadFilter() {
      return makeNode({
        type: 'lowpass',
        frequency: makeParam(1000),
        Q: makeParam(1),
        gain: makeParam(0),
      });
    }
    createDelay() { return makeNode({ delayTime: makeParam(0) }); }
    createDynamicsCompressor() {
      return makeNode({
        threshold: makeParam(-24),
        knee: makeParam(30),
        ratio: makeParam(12),
        attack: makeParam(0.003),
        release: makeParam(0.25),
      });
    }
    createWaveShaper() { return makeNode({ curve: null, oversample: 'none' }); }
    createStereoPanner() { return makeNode({ pan: makeParam(0) }); }
    createBuffer(channels, length, sampleRate) {
      const chData = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: (c) => chData[c],
      };
    }
    createBufferSource() {
      return makeNode({
        buffer: null,
        loop: false,
        playbackRate: makeParam(1),
        start() {},
        stop() {},
      });
    }
  };
}

console.log('\n=== NEONPUTT \'84 — Integration Test Suite ===\n');

// 1. Dynamic Module Loading & Static Import/Export Verification
const modules = {};
const moduleFiles = ['engine.js', 'physics.js', 'courses.js', 'audio.js', 'game.js'];

await test('All 5 core ES modules import cleanly in Node', async () => {
  for (const file of moduleFiles) {
    const fullPath = path.join(SRC_DIR, file);
    assert.ok(fs.existsSync(fullPath), `Missing source file: ${fullPath}`);
    const fileUrl = new URL(`file:///${fullPath.replace(/\\/g, '/')}`).href;
    modules[file] = await import(fileUrl);
    assert.ok(modules[file], `Failed to import ${file}`);
  }
});

await test('Every named & default import across src/*.js resolves to an actual export', async () => {
  for (const file of moduleFiles) {
    const srcText = fs.readFileSync(path.join(SRC_DIR, file), 'utf8');
    const imports = parseNamedImports(srcText);
    for (const imp of imports) {
      if (!imp.spec.startsWith('.')) continue;
      const targetPath = path.resolve(SRC_DIR, imp.spec);
      const targetName = path.basename(targetPath);
      const targetMod = modules[targetName];
      assert.ok(targetMod, `${file} imports unknown local module ${imp.spec}`);
      if (imp.hasDefault) {
        assert.ok(
          'default' in targetMod,
          `${file} imports default from ${imp.spec}, but ${targetName} has no default export`
        );
      }
      for (const symbol of imp.named) {
        assert.ok(
          symbol in targetMod && targetMod[symbol] !== undefined,
          `${file} imports { ${symbol} } from ${imp.spec}, but ${targetName} does not export '${symbol}'`
        );
      }
    }
  }
});

// 2. Web Shell Files & TOTAL_COURSES === 8
await test('Web shell files (index.html, styles.css, server.mjs, package.json) exist and wire module entry', async () => {
  for (const rel of ['index.html', 'styles.css', 'server.mjs', 'package.json']) {
    const p = path.join(ROOT_DIR, rel);
    assert.ok(fs.existsSync(p), `Missing required project file: ${rel}`);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  assert.equal(pkg.type, 'module', 'package.json must set "type": "module"');
  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  assert.match(html, /type=["']module["']/i, 'index.html must load ES module script');
  assert.match(html, /<canvas/i, 'index.html must include a <canvas> element');
});

await test('TOTAL_COURSES is 8 in courses.js and game.js', async () => {
  const { courses, getCourse } = modules['courses.js'];
  assert.ok(Array.isArray(courses), 'courses.js must export courses array');
  assert.equal(courses.length, 8, `Expected 8 courses in courses.js, got ${courses.length}`);
  assert.equal(typeof getCourse, 'function', 'courses.js must export getCourse(index)');

  for (let i = 0; i < 8; i++) {
    const cA = getCourse(i);
    const cB = getCourse(i);
    assert.ok(cA && typeof cA === 'object', `getCourse(${i}) returned null/invalid`);
    assert.notStrictEqual(cA, cB, `getCourse(${i}) should return a fresh copy`);
    assert.equal(typeof cA.name, 'string', `Course ${i + 1} missing name`);
    assert.ok(cA.name.length > 0, `Course ${i + 1} has empty name`);
    assert.ok(Number.isInteger(cA.par) && cA.par >= 2 && cA.par <= 6, `Course ${i + 1} invalid par: ${cA.par}`);

    const start = getCourseStartPos(cA);
    assert.ok(start && start.every(Number.isFinite), `Course ${i + 1} missing/invalid start/tee position`);
    const hole = getCourseHolePos(cA);
    assert.ok(hole && hole.every(Number.isFinite), `Course ${i + 1} missing/invalid hole position`);
    assert.ok(Array.isArray(cA.meshes) && cA.meshes.length > 0, `Course ${i + 1} has no meshes`);
    assert.ok(Array.isArray(cA.colliders) && cA.colliders.length > 0, `Course ${i + 1} has no colliders`);
    assert.ok(Array.isArray(cA.animations) && cA.animations.length > 0, `Course ${i + 1} has no animations`);
  }

  const gameMod = modules['game.js'];
  if ('TOTAL_COURSES' in gameMod) {
    assert.equal(gameMod.TOTAL_COURSES, 8, `game.js exported TOTAL_COURSES=${gameMod.TOTAL_COURSES}, expected 8`);
  }
  const gameSrc = fs.readFileSync(path.join(SRC_DIR, 'game.js'), 'utf8');
  const totalMatch = gameSrc.match(/TOTAL_COURSES\s*=\s*(\d+)/);
  if (totalMatch) {
    assert.equal(Number(totalMatch[1]), 8, `game.js defines TOTAL_COURSES = ${totalMatch[1]}, expected 8`);
  }
});

// 3. Engine Geometry Builders, Scene Graph & Course Mesh Type Compatibility
await test('engine.js exports valid 3D geometry builders & SceneNode/Mesh/Material/Camera', async () => {
  const eng = modules['engine.js'];
  for (const cls of ['NeonRenderer', 'Camera', 'SceneNode', 'Mesh', 'Material']) {
    assert.equal(typeof eng[cls], 'function', `engine.js missing class export ${cls}`);
  }

  const requiredBuilders = ['createBox', 'createSphere', 'createCylinder', 'createPlane'];
  for (const fnName of requiredBuilders) {
    assert.equal(typeof eng[fnName], 'function', `engine.js missing geometry builder ${fnName}`);
    const geo = eng[fnName]();
    assert.ok(geo.vertices instanceof Float32Array && geo.vertices.length >= 9, `${fnName} invalid vertices`);
    assert.ok(geo.normals instanceof Float32Array && geo.normals.length === geo.vertices.length, `${fnName} normals length mismatch`);
    assert.ok(
      (geo.indices instanceof Uint16Array || geo.indices instanceof Uint32Array) && geo.indices.length >= 3,
      `${fnName} invalid indices`
    );
    const vertCount = geo.vertices.length / 3;
    for (let i = 0; i < geo.vertices.length; i++) {
      assert.ok(Number.isFinite(geo.vertices[i]), `${fnName} vertex[${i}] is NaN/Inf`);
      assert.ok(Number.isFinite(geo.normals[i]), `${fnName} normal[${i}] is NaN/Inf`);
    }
    for (let i = 0; i < geo.indices.length; i++) {
      assert.ok(geo.indices[i] >= 0 && geo.indices[i] < vertCount, `${fnName} index[${i}] out of bounds`);
    }
  }

  // Test optional builders if exported
  for (const optName of ['createCone', 'createTorus', 'createRamp', 'createWedge']) {
    if (typeof eng[optName] === 'function') {
      const geo = eng[optName]();
      assert.ok(geo.vertices instanceof Float32Array && geo.vertices.length >= 9, `${optName} invalid vertices`);
      for (let i = 0; i < geo.vertices.length; i++) {
        assert.ok(Number.isFinite(geo.vertices[i]), `${optName} vertex[${i}] is NaN/Inf`);
      }
    }
  }

  // Scene graph matrix propagation
  const root = new eng.SceneNode();
  const child = new eng.Mesh(eng.createBox(1, 1, 1), new eng.Material({ baseColor: [1, 0, 1, 1] }));
  child.position = [2, 3, -4];
  child.rotation = [0.1, 0.2, 0.3];
  child.scale = [1, 2, 1];
  root.addChild(child);
  root.updateWorldMatrix(null);
  assert.ok(child._worldMatrix instanceof Float32Array && child._worldMatrix.length === 16);
  for (let i = 0; i < 16; i++) {
    assert.ok(Number.isFinite(child._worldMatrix[i]), `SceneNode worldMatrix[${i}] is NaN`);
  }

  // Camera view/projection sanity
  const cam = new eng.Camera({ position: [0, 5, 10], target: [0, 0, 0] });
  cam.update(1 / 60);
  const view = cam.getViewMatrix();
  const proj = cam.getProjectionMatrix();
  for (let i = 0; i < 16; i++) {
    assert.ok(Number.isFinite(view[i]), `Camera viewMatrix[${i}] is NaN`);
    assert.ok(Number.isFinite(proj[i]), `Camera projMatrix[${i}] is NaN`);
  }
});

await test('Every mesh type used across all 8 courses in courses.js is supported by engine.js and game.js', async () => {
  const { getCourse } = modules['courses.js'];
  const eng = modules['engine.js'];
  const gameSrc = fs.readFileSync(path.join(SRC_DIR, 'game.js'), 'utf8');

  const usedMeshTypes = new Set();
  let allInstancesOfMesh = true;

  for (let c = 0; c < 8; c++) {
    const course = getCourse(c);
    for (const m of course.meshes) {
      if (m instanceof eng.SceneNode) continue;
      allInstancesOfMesh = false;
      assert.equal(typeof m.type, 'string', `Course ${c + 1} has mesh descriptor without .type`);
      usedMeshTypes.add(m.type.toLowerCase());
    }
  }

  if (!allInstancesOfMesh) {
    const builderMap = {
      box: 'createBox',
      sphere: 'createSphere',
      cylinder: 'createCylinder',
      plane: 'createPlane',
      cone: 'createCone',
      torus: 'createTorus',
      ramp: 'createRamp',
      wedge: 'createWedge',
      tube: 'createTube',
    };

    for (const type of usedMeshTypes) {
      // Check engine has corresponding geometry builder (or fallback builder like cylinder/cone/box)
      const primaryBuilder = builderMap[type];
      const hasEngineSupport =
        (primaryBuilder && typeof eng[primaryBuilder] === 'function') ||
        (type === 'cone' && typeof eng.createCylinder === 'function') ||
        ((type === 'ramp' || type === 'wedge') && (typeof eng.createRamp === 'function' || typeof eng.createWedge === 'function' || typeof eng.createBox === 'function'));
      assert.ok(hasEngineSupport, `courses.js uses mesh type '${type}', which has no geometry builder in engine.js`);

      // Check game.js handles this mesh type (unless type === 'box' default, verify explicit or helper support)
      if (type !== 'box') {
        const mentionedInGame = new RegExp(`['"\`]${type}['"\`]|create${type[0].toUpperCase() + type.slice(1)}`, 'i').test(gameSrc);
        assert.ok(
          mentionedInGame,
          `courses.js uses mesh type '${type}', but src/game.js does not handle mesh type '${type}'!`
        );
      }
    }
  }
});

// 4. Physics <-> Courses Collider, Animation, Tee Rest & Hole Sink Verification
await test('Every collider type & surfaceType in courses.js is supported by physics.js and all 8 courses animate cleanly', async () => {
  const { getCourse, updateCourseAnimations } = modules['courses.js'];
  const phys = modules['physics.js'];
  assert.equal(typeof updateCourseAnimations, 'function', 'courses.js must export updateCourseAnimations');
  assert.equal(typeof phys.PhysicsWorld, 'function', 'physics.js must export PhysicsWorld');
  assert.equal(typeof phys.Ball, 'function', 'physics.js must export Ball');
  assert.equal(typeof phys.Collider, 'function', 'physics.js must export Collider');

  const validColliderTypes = phys.ColliderType
    ? new Set(Object.values(phys.ColliderType).map((v) => String(v).toLowerCase()))
    : new Set(['aabb', 'obb', 'box', 'sphere', 'cylinder', 'plane', 'trimesh', 'ramp']);

  const validSurfaceTypes = phys.SurfaceType
    ? new Set(Object.values(phys.SurfaceType).map((v) => String(v).toLowerCase()))
    : new Set(['grass', 'metal', 'ice', 'sand', 'boost', 'bumper']);

  for (let i = 0; i < 8; i++) {
    const course = getCourse(i);

    // Validate animation indices
    for (let a = 0; a < course.animations.length; a++) {
      const anim = course.animations[a];
      if (anim.meshIndex !== undefined && anim.meshIndex !== null) {
        assert.ok(
          anim.meshIndex >= 0 && anim.meshIndex < course.meshes.length,
          `Course ${i + 1} animation[${a}] meshIndex ${anim.meshIndex} out of bounds (${course.meshes.length})`
        );
      }
      if (anim.colliderIndex !== undefined && anim.colliderIndex !== null) {
        assert.ok(
          anim.colliderIndex >= 0 && anim.colliderIndex < course.colliders.length,
          `Course ${i + 1} animation[${a}] colliderIndex ${anim.colliderIndex} out of bounds (${course.colliders.length})`
        );
      }
    }

    // Validate collider types & surface types
    for (let c = 0; c < course.colliders.length; c++) {
      const col = course.colliders[c];
      const cType = String(col.type || '').toLowerCase();
      assert.ok(
        validColliderTypes.has(cType),
        `Course ${i + 1} collider[${c}] has unsupported type '${col.type}' (supported: ${[...validColliderTypes].join(', ')})`
      );
      if (col.surfaceType) {
        const sType = String(col.surfaceType).toLowerCase();
        assert.ok(
          validSurfaceTypes.has(sType),
          `Course ${i + 1} collider[${c}] has unsupported surfaceType '${col.surfaceType}' (supported: ${[...validSurfaceTypes].join(', ')})`
        );
      }
    }

    // Step animations across t = 0..10s and ensure no NaNs
    for (let t = 0; t <= 10; t += 0.5) {
      updateCourseAnimations(course, t);
      for (const m of course.meshes) {
        if (Array.isArray(m.position)) assert.ok(m.position.every(Number.isFinite), `Course ${i + 1} mesh NaN position at t=${t}`);
        if (Array.isArray(m.rotation)) assert.ok(m.rotation.every(Number.isFinite), `Course ${i + 1} mesh NaN rotation at t=${t}`);
      }
      for (const col of course.colliders) {
        if (Array.isArray(col.position)) assert.ok(col.position.every(Number.isFinite), `Course ${i + 1} collider NaN position at t=${t}`);
      }
    }
  }
});

await test('240Hz PhysicsWorld + All 8 Courses: ball rests stably on tee without falling through or NaN', async () => {
  const { getCourse, updateCourseAnimations } = modules['courses.js'];
  const phys = modules['physics.js'];

  for (let i = 0; i < 8; i++) {
    const course = getCourse(i);
    const world = new phys.PhysicsWorld();

    for (const rawCol of course.colliders) {
      const colInstance = rawCol instanceof phys.Collider ? rawCol : new phys.Collider(rawCol);
      world.addCollider(colInstance);
    }

    const startPos = getCourseStartPos(course);
    const ballRadius = course.ballRadius ?? 0.025;
    const ball = new phys.Ball({
      position: [startPos[0], startPos[1] + ballRadius, startPos[2]],
      radius: ballRadius,
    });
    world.addBall(ball);

    // Simulate 1.5 seconds at 60fps render frames (240Hz internal steps)
    for (let f = 0; f < 90; f++) {
      const dt = 1 / 60;
      updateCourseAnimations(course, f * dt);
      // Sync animated colliders if world stores separate Collider instances
      if (world._colliders && world._colliders.length === course.colliders.length) {
        for (let k = 0; k < course.colliders.length; k++) {
          const srcCol = course.colliders[k];
          const dstCol = world._colliders[k];
          if (srcCol !== dstCol && srcCol.animated) {
            if (srcCol.position && dstCol.position) {
              dstCol.position[0] = srcCol.position[0];
              dstCol.position[1] = srcCol.position[1];
              dstCol.position[2] = srcCol.position[2];
            }
            if (srcCol.rotation && dstCol.rotation) {
              dstCol.rotation[0] = srcCol.rotation[0];
              dstCol.rotation[1] = srcCol.rotation[1];
              dstCol.position && void 0;
              dstCol.rotation[2] = srcCol.rotation[2];
            }
          }
        }
      }
      world.update(dt);
    }

    const pos = toVec3Array(ball.position);
    assert.ok(pos && pos.every(Number.isFinite), `Course ${i + 1} (${course.name}): ball position has NaN: ${pos}`);
    assert.ok(
      pos[1] > startPos[1] - 0.35,
      `Course ${i + 1} (${course.name}): ball fell through tee! startY=${startPos[1]}, finalY=${pos[1]}`
    );
    const horizontalDrift = Math.hypot(pos[0] - startPos[0], pos[2] - startPos[2]);
    assert.ok(
      horizontalDrift < 0.5,
      `Course ${i + 1} (${course.name}): ball drifted/ejected off tee by ${horizontalDrift.toFixed(3)}m`
    );

    const alpha = world.getInterpolationFactor ? world.getInterpolationFactor() : 0.5;
    if (typeof ball.getInterpolatedPosition === 'function') {
      const interp = toVec3Array(ball.getInterpolatedPosition(alpha));
      assert.ok(interp && interp.every(Number.isFinite), `Course ${i + 1}: getInterpolatedPosition returned NaN`);
    }
  }
});

// 5. AudioManager API Wiring Against game.js
await test('Every AudioManager method called in game.js exists on AudioManager and executes safely', async () => {
  const { AudioManager } = modules['audio.js'];
  assert.equal(typeof AudioManager, 'function', 'audio.js must export AudioManager');

  const gameSrc = fs.readFileSync(path.join(SRC_DIR, 'game.js'), 'utf8');
  // Match this.audio.<method>(...) or audioManager.<method>(...) or audio.<method>(...)
  const calledMethods = new Set();
  const methodRegex = /\b(?:this\.audio|audioManager|audio)\.([a-zA-Z_$][\w$]*)\s*\(/g;
  let m;
  while ((m = methodRegex.exec(gameSrc)) !== null) {
    calledMethods.add(m[1]);
  }

  const audio = new AudioManager();
  for (const methodName of calledMethods) {
    assert.equal(
      typeof audio[methodName],
      'function',
      `src/game.js calls audio.${methodName}(), but AudioManager does NOT define '${methodName}'!`
    );
    // Calling before init() should never throw
    assert.doesNotThrow(
      () => audio[methodName](0.5, 'metal'),
      `AudioManager.${methodName}() threw when called before init()`
    );
  }

  // Test with MockAudioContext initialized
  const prevAudioCtx = globalThis.window.AudioContext;
  globalThis.window.AudioContext = createMockAudioContext();
  globalThis.AudioContext = globalThis.window.AudioContext;
  try {
    const liveAudio = new AudioManager();
    if (typeof liveAudio.init === 'function') liveAudio.init();
    for (const methodName of calledMethods) {
      if (methodName === 'init') continue;
      assert.doesNotThrow(
        () => liveAudio[methodName](0.5, 'grass'),
        `AudioManager.${methodName}() threw after init() with MockAudioContext`
      );
    }
    if (typeof liveAudio.stopMusic === 'function') liveAudio.stopMusic();
  } finally {
    globalThis.window.AudioContext = prevAudioCtx;
  }
});

// 6. UI State Transition Safety (Title / Victory Overlays Must Hide on Match Launch)
await test('NeonPuttGame.startMatch and jumpToCourse hide full-screen overlays even when skipIntro is false', async () => {
  const gameSrc = fs.readFileSync(path.join(SRC_DIR, 'game.js'), 'utf8');
  const startMatchBlock = gameSrc.match(/startMatch\s*\([^)]*\)\s*\{([\s\S]*?)\n  \}/);
  assert.ok(startMatchBlock, 'Could not locate startMatch() in src/game.js');
  // Verify hideAll() runs before branching on skipIntro (not trapped inside if (skipIntro))
  const body = startMatchBlock[1];
  const hideIdx = body.indexOf('this.hud.hideAll()');
  const ifSkipIdx = body.indexOf('if (skipIntro)');
  assert.ok(
    hideIdx !== -1 && (ifSkipIdx === -1 || hideIdx < ifSkipIdx),
    'startMatch() must call this.hud.hideAll() unconditionally before if (skipIntro) so titleOverlay/victoryOverlay never cover COURSE_INTRO & Hole 1!'
  );

  const jumpBlock = gameSrc.match(/jumpToCourse\s*\([^)]*\)\s*\{([\s\S]*?)\n  \}/);
  if (jumpBlock) {
    const jBody = jumpBlock[1];
    const jHideIdx = jBody.indexOf('this.hud.hideAll()');
    const jIfSkipIdx = jBody.indexOf('if (skipIntro)');
    assert.ok(
      jHideIdx !== -1 && (jIfSkipIdx === -1 || jHideIdx < jIfSkipIdx),
      'jumpToCourse() must call this.hud.hideAll() unconditionally before if (skipIntro)'
    );
  }
});

console.log(`\n=== Summary: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) {
  process.exit(1);
}
