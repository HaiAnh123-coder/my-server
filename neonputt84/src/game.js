// ============================================================================
// NEONPUTT '84 — Complete Game Controller, Synthwave UI/HUD & Input System
// Pure Vanilla ES Module — Zero External Dependencies
// ============================================================================
import {
  NeonRenderer,
  Camera,
  SceneNode,
  Mesh,
  Material,
  createBox,
  createSphere,
  createCylinder,
  createCone,
  createTorus,
  createRing,
  createPlane,
  createRamp,
  createWedge,
  createPyramid,
  createTube,
  createCourseMesh,
  syncCourseMesh,
  createTrajectoryLine,
  createCupBeacon,
  createParticleSystem,
} from './engine.js';
import {
  PhysicsWorld,
  Ball,
  Collider,
  Hole,
  putt,
  simulateTrajectoryPreview,
  DEFAULT_BALL_RADIUS,
  MAX_PUTT_SPEED,
} from './physics.js';
import {
  TOTAL_COURSES as COURSES_COUNT,
  courses,
  getCourse,
  updateCourseAnimations,
} from './courses.js';
import { AudioManager } from './audio.js';

// ── Exported Game Constants ──────────────────────────────────────────────────
export const TOTAL_COURSES = COURSES_COUNT || 8;
export const MAX_STROKES = 10;

export const SUPPORTED_MESH_TYPES = Object.freeze([
  'box',
  'sphere',
  'cylinder',
  'cone',
  'torus',
  'ring',
  'plane',
  'ramp',
  'wedge',
  'pyramid',
  'tube',
]);

// Keep explicit geometry builder references accessible for static/runtime checks
export const GEOMETRY_BUILDERS = Object.freeze({
  box: createBox,
  sphere: createSphere,
  cylinder: createCylinder,
  cone: createCone,
  torus: createTorus,
  ring: createRing,
  plane: createPlane,
  ramp: createRamp,
  wedge: createWedge,
  pyramid: createPyramid,
  tube: createTube,
});

export const COLORS = Object.freeze({
  PINK:   '#ff2d95',
  CYAN:   '#00f3ff',
  PURPLE: '#b026ff',
  NAVY:   '#08061a',
  ORANGE: '#ff6b35',
  YELLOW: '#ffe600',
  GREEN:  '#2bff88',
  WHITE:  '#f7f9ff',
});

const PLAYER_HEX = [COLORS.PINK, COLORS.CYAN];
const PLAYER_RGB = [
  [1.0, 0.176, 0.584], // P1 Neon Pink
  [0.0, 0.953, 1.0],   // P2 Cyan Wave
];

const AIM_SPEED = 2.05;            // rad/s keyboard aim
const AIM_FINE_SPEED = 0.62;       // rad/s with Shift
const POWER_CHARGE_SPEED = 1.12;   // smooth arcade sweep
const MIN_PUTT_POWER = 0.08;
const DT_CAP = 1 / 20;
const COURSE_INTRO_DUR = 2.3;
const TURN_BANNER_DUR = 1.3;
const HOLE_COMPLETE_DUR = 1.85;

export const STATE = Object.freeze({
  TITLE:         'TITLE',
  COURSE_INTRO:  'COURSE_INTRO',
  AIM:           'AIM',
  POWER:         'POWER',
  BALL_MOVING:   'BALL_MOVING',
  PLAYER_HOLED:  'PLAYER_HOLED',
  HOLE_COMPLETE: 'HOLE_COMPLETE',
  SCORECARD:     'SCORECARD',
  VICTORY:       'VICTORY',
  PAUSED:        'PAUSED',
});

// ── Math & Formatting Helpers ────────────────────────────────────────────────
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * clamp(t, 0, 1);
}

function toVec3(v, fallback = [0, 0, 0]) {
  if (!v) return [...fallback];
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    return [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0];
  }
  if (typeof v === 'object') {
    return [Number(v.x) || 0, Number(v.y) || 0, Number(v.z) || 0];
  }
  return [...fallback];
}

export function parLabel(strokes, par) {
  if (strokes === 1) return 'HOLE IN ONE!';
  if (strokes >= MAX_STROKES) return 'MERCY LIMIT';
  const diff = strokes - par;
  if (diff <= -3) return 'ALBATROSS!';
  if (diff === -2) return 'EAGLE!';
  if (diff === -1) return 'BIRDIE!';
  if (diff === 0) return 'PAR';
  if (diff === 1) return 'BOGEY';
  if (diff === 2) return 'DOUBLE BOGEY';
  return `+${diff}`;
}

function formatDiff(diff) {
  if (diff === 0) return 'E';
  return diff > 0 ? `+${diff}` : `${diff}`;
}

// ── DOM Element Helper ───────────────────────────────────────────────────────
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    if (k === 'className') node.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, String(v));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

// ============================================================================
//  InputManager — Smooth Keyboard + Mouse Slingshot/Orbit + Wheel + Touch
// ============================================================================
class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = {};
    this.justPressed = {};
    this.justReleased = {};

    // Left mouse drag (aim + power slingshot)
    this.leftDown = false;
    this.leftJustReleased = false;
    this.leftStart = { x: 0, y: 0 };
    this.leftCurrent = { x: 0, y: 0 };
    this.leftDelta = { x: 0, y: 0 };

    // Right / Middle mouse drag (camera orbit)
    this.orbitDown = false;
    this.orbitMove = { x: 0, y: 0 };

    // Scroll zoom delta
    this.wheelDelta = 0;

    // Touch state
    this.touchActive = false;
    this.touchJustReleased = false;
    this._touchId = null;
    this.touchStart = { x: 0, y: 0 };
    this.touchCurrent = { x: 0, y: 0 };
    this.touchDelta = { x: 0, y: 0 };

    this._bindEvents();
  }

  _isTypingInInput(target) {
    if (!target || !target.tagName) return false;
    const tag = target.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  _bindEvents() {
    this._onKeyDown = (e) => {
      if (this._isTypingInInput(e.target)) {
        if (e.code === 'Escape' || e.code === 'Enter') {
          e.target.blur();
        }
        return;
      }
      if (!this.keys[e.code]) {
        this.justPressed[e.code] = true;
      }
      this.keys[e.code] = true;

      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    };

    this._onKeyUp = (e) => {
      if (this.keys[e.code]) {
        this.justReleased[e.code] = true;
      }
      this.keys[e.code] = false;
    };

    this._onMouseDown = (e) => {
      if (e.target !== this.canvas) return;
      if (e.button === 0) {
        this.leftDown = true;
        this.leftStart = { x: e.clientX, y: e.clientY };
        this.leftCurrent = { x: e.clientX, y: e.clientY };
        this.leftDelta = { x: 0, y: 0 };
      } else if (e.button === 2 || e.button === 1) {
        this.orbitDown = true;
        e.preventDefault();
      }
    };

    this._onMouseMove = (e) => {
      if (this.leftDown) {
        this.leftCurrent = { x: e.clientX, y: e.clientY };
        this.leftDelta = {
          x: e.clientX - this.leftStart.x,
          y: e.clientY - this.leftStart.y,
        };
      }
      if (this.orbitDown) {
        this.orbitMove.x += e.movementX || 0;
        this.orbitMove.y += e.movementY || 0;
      }
    };

    this._onMouseUp = (e) => {
      if (e.button === 0 && this.leftDown) {
        this.leftDown = false;
        this.leftJustReleased = true;
      } else if (e.button === 2 || e.button === 1) {
        this.orbitDown = false;
      }
    };

    this._onContextMenu = (e) => {
      if (e.target === this.canvas) {
        e.preventDefault();
        // Right-click while dragging left mouse cancels shot cleanly
        if (this.leftDown) {
          this.leftDown = false;
          this.leftDelta = { x: 0, y: 0 };
        }
      }
    };

    this._onWheel = (e) => {
      if (e.target === this.canvas) {
        e.preventDefault();
        this.wheelDelta += Math.sign(e.deltaY);
      }
    };

    this._onTouchStart = (e) => {
      if (e.target !== this.canvas || this._touchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      this._touchId = t.identifier;
      this.touchActive = true;
      this.touchStart = { x: t.clientX, y: t.clientY };
      this.touchCurrent = { x: t.clientX, y: t.clientY };
      this.touchDelta = { x: 0, y: 0 };
      e.preventDefault();
    };

    this._onTouchMove = (e) => {
      if (this._touchId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this._touchId) {
          this.touchCurrent = { x: t.clientX, y: t.clientY };
          this.touchDelta = {
            x: t.clientX - this.touchStart.x,
            y: t.clientY - this.touchStart.y,
          };
          e.preventDefault();
        }
      }
    };

    this._onTouchEnd = (e) => {
      if (this._touchId === null) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this._touchId) {
          this._touchId = null;
          this.touchActive = false;
          this.touchJustReleased = true;
        }
      }
    };

    this._onBlur = () => {
      this.keys = {};
      this.justPressed = {};
      this.justReleased = {};
      this.orbitDown = false;
      this.cancelShotDrag();
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('touchstart', this._onTouchStart, { passive: false });
    window.addEventListener('touchmove', this._onTouchMove, { passive: false });
    window.addEventListener('touchend', this._onTouchEnd);
    window.addEventListener('touchcancel', this._onTouchEnd);
    window.addEventListener('blur', this._onBlur);
  }

  toNDC(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth || 1);
    const h = Math.max(1, rect.height || window.innerHeight || 1);
    return [
      ((clientX - rect.left) / w) * 2 - 1,
      -(((clientY - rect.top) / h) * 2 - 1),
    ];
  }

  isDown(code) { return !!this.keys[code]; }
  wasPressed(code) { return !!this.justPressed[code]; }
  wasReleased(code) { return !!this.justReleased[code]; }

  cancelShotDrag() {
    this.leftDown = false;
    this.leftJustReleased = false;
    this.leftDelta = { x: 0, y: 0 };
    this.touchActive = false;
    this.touchJustReleased = false;
    this.touchDelta = { x: 0, y: 0 };
  }

  endFrame() {
    this.justPressed = {};
    this.justReleased = {};
    this.leftJustReleased = false;
    this.touchJustReleased = false;
    this.orbitMove.x = 0;
    this.orbitMove.y = 0;
    this.wheelDelta = 0;
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('contextmenu', this._onContextMenu);
    window.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('touchstart', this._onTouchStart);
    window.removeEventListener('touchmove', this._onTouchMove);
    window.removeEventListener('touchend', this._onTouchEnd);
    window.removeEventListener('touchcancel', this._onTouchEnd);
    window.removeEventListener('blur', this._onBlur);
  }
}

// ============================================================================
//  HUD — 1984 Synthwave Arcade DOM Overlay Controller
// ============================================================================
class HUD {
  constructor(container, callbacks) {
    this.cb = callbacks;
    this.root = el('div', { id: 'neonputt-hud' });
    container.appendChild(this.root);
    this._build();
  }

  _build() {
    // 1. Live In-Game Top Bar
    this.topBar = el('div', { className: 'np-hud-top', style: { display: 'none' } });

    this.holeKicker = el('div', { className: 'np-hole-kicker' }, 'HOLE 1 / 8');
    this.holeTitle = el('div', { className: 'np-hole-title' }, 'SUNSET BOULEVARD');
    this.strokePill = el('span', { className: 'np-stroke-pill' }, 'SHOT 1 / 10');
    this.parPill = el('span', { className: 'np-stroke-pill', style: { color: COLORS.CYAN } }, 'PAR 2');
    const holePanel = el(
      'div',
      { className: 'np-hud-hole-panel' },
      this.holeKicker,
      this.holeTitle,
      el('div', { className: 'np-stroke-row' }, this.strokePill, this.parPill)
    );

    this.turnDot = el('span', { className: 'np-ball-dot p1' });
    this.turnText = el('span', { className: 'np-turn-text' }, "P1 NEON'S TURN");
    this.turnBanner = el('div', { className: 'np-turn-banner' }, this.turnDot, this.turnText);

    this.scoreBox = el('div', { className: 'np-score-box' });

    this.btnCam = el('button', {
      id: 'btn-hud-cam',
      className: 'np-icon-btn',
      title: 'Switch Camera View (C)',
      onClick: () => this.cb.onToggleCamera(),
    }, 'CAM: FOLLOW');
    this.btnCrt = el('button', {
      id: 'btn-hud-crt',
      className: 'np-icon-btn',
      title: 'Toggle CRT Scanlines (V)',
      onClick: () => this.cb.onToggleCRT(),
    }, 'CRT: ON');
    this.btnMute = el('button', {
      id: 'btn-hud-mute',
      className: 'np-icon-btn',
      title: 'Toggle Audio Mute (M)',
      onClick: () => this.cb.onToggleMute(),
    }, 'AUDIO: ON');
    this.btnScore = el('button', {
      id: 'btn-hud-score',
      className: 'np-icon-btn',
      title: 'Scorecard (Tab)',
      onClick: () => this.cb.onToggleLiveScorecard(),
    }, 'SCORE');
    this.btnMenu = el('button', {
      id: 'btn-hud-menu',
      className: 'np-icon-btn',
      title: 'Pause & Course Select (Esc)',
      onClick: () => this.cb.onTogglePause(),
    }, 'MENU');

    const quickBar = el(
      'div',
      { className: 'np-quick-bar' },
      this.btnCam,
      this.btnCrt,
      this.btnMute,
      this.btnScore,
      this.btnMenu
    );

    const rightWrap = el('div', { className: 'np-hud-right' }, this.scoreBox, quickBar);
    this.topBar.append(holePanel, this.turnBanner, rightWrap);
    this.root.appendChild(this.topBar);

    // 2. Power Meter (Left Side with Sweet-Spot Zones)
    this.powerFill = el('div', { className: 'np-power-fill' });
    this.powerPct = el('div', { className: 'np-power-pct' }, '0%');
    this.powerTrack = el(
      'div',
      { className: 'np-power-track' },
      this.powerFill,
      el('div', { className: 'np-power-zone z25' }),
      el('div', { className: 'np-power-zone z50' }),
      el('div', { className: 'np-power-zone z75' })
    );
    this.powerWrap = el(
      'div',
      { className: 'np-power-wrap', style: { display: 'none' } },
      el('div', { className: 'np-section-label', style: { marginBottom: '0', color: COLORS.PINK } }, 'POWER'),
      this.powerTrack,
      this.powerPct
    );
    this.root.appendChild(this.powerWrap);

    // 3. Controls Legend (Bottom Pill Bar)
    this.controlsBar = el(
      'div',
      { className: 'np-controls-bar', style: { display: 'none' } },
      el('span', {}, el('span', { className: 'np-key' }, 'LMB DRAG'), 'SLINGSHOT PUTT'),
      el('span', {}, el('span', { className: 'np-key' }, 'A / D'), 'AIM'),
      el('span', {}, el('span', { className: 'np-key' }, 'SPACE'), 'CHARGE & PUTT'),
      el('span', {}, el('span', { className: 'np-key' }, 'RMB / SCROLL'), 'ORBIT & ZOOM'),
      el('span', {}, el('span', { className: 'np-key' }, 'C'), 'CAMERA'),
      el('span', {}, el('span', { className: 'np-key' }, 'R'), 'RESET BALL'),
      el('span', {}, el('span', { className: 'np-key' }, 'TAB'), 'SCORECARD'),
      el('span', {}, el('span', { className: 'np-key' }, 'ESC'), 'HOLES / PAUSE')
    );
    this.root.appendChild(this.controlsBar);

    // 4. Center Flyover / Callout Banner
    this.centerBanner = el('div', { className: 'np-center-banner', style: { display: 'none' } });
    this.root.appendChild(this.centerBanner);

    // 5. Title & Lobby Screen
    this.titleOverlay = el('div', { className: 'np-screen-overlay', style: { display: 'none' } });
    this.root.appendChild(this.titleOverlay);

    // 6. Scorecard Modal
    this.scorecardOverlay = el('div', { className: 'np-screen-overlay', style: { display: 'none' } });
    this.root.appendChild(this.scorecardOverlay);

    // 7. Pause & Course Jump Modal
    this.pauseOverlay = el('div', { className: 'np-screen-overlay', style: { display: 'none' } });
    this.root.appendChild(this.pauseOverlay);

    // 8. Victory Podium Screen
    this.victoryOverlay = el('div', { className: 'np-screen-overlay', style: { display: 'none' } });
    this.root.appendChild(this.victoryOverlay);
  }

  hideAll() {
    this.topBar.style.display = 'none';
    this.powerWrap.style.display = 'none';
    this.controlsBar.style.display = 'none';
    this.centerBanner.style.display = 'none';
    this._centerCardKey = null;
    this.titleOverlay.style.display = 'none';
    this.scorecardOverlay.style.display = 'none';
    this.pauseOverlay.style.display = 'none';
    this.victoryOverlay.style.display = 'none';
  }

  renderTitleLobby(config) {
    this.hideAll();
    this.titleOverlay.style.display = 'flex';
    this.titleOverlay.innerHTML = '';

    const { numPlayers, players, selectedStartCourse, courseList } = config;

    const header = el(
      'div',
      { style: { textAlign: 'center', marginBottom: '16px' } },
      el(
        'h1',
        { className: 'np-chrome-logo' },
        el('span', { className: 'np-chrome-word' }, 'NEONPUTT'),
        el('span', { className: 'np-laser-year' }, "'84")
      ),
      el('div', { className: 'np-subtitle' }, '2-PLAYER SYNTHWAVE 3D MINI GOLF CHAMPIONSHIP')
    );

    // Mode Selection (2-Player Showdown featured & default!)
    const btn2P = el(
      'button',
      {
        id: 'btn-mode-2p',
        className: `np-mode-btn ${numPlayers === 2 ? 'is-active-2p' : ''}`,
        onMouseEnter: () => this.cb.onUIHover(),
        onClick: () => this.cb.onSelectMode(2),
      },
      el('div', { className: 'np-mode-badge' }, 'FEATURED ARCADE DUEL'),
      el('div', { className: 'np-mode-title' }, '2 PLAYERS — SHOWDOWN'),
      el('div', { className: 'np-mode-desc' }, 'P1 Neon Pink vs P2 Cyan Wave · Alternating Turns')
    );

    const btn1P = el(
      'button',
      {
        id: 'btn-mode-1p',
        className: `np-mode-btn ${numPlayers === 1 ? 'is-active-1p' : ''}`,
        onMouseEnter: () => this.cb.onUIHover(),
        onClick: () => this.cb.onSelectMode(1),
      },
      el('div', {
        className: 'np-mode-badge',
        style: { borderColor: COLORS.CYAN, background: 'rgba(0,243,255,0.2)', color: '#d8fbff' },
      }, 'SOLO TOUR'),
      el('div', { className: 'np-mode-title' }, '1 PLAYER — ARCADE'),
      el('div', { className: 'np-mode-desc' }, 'Chase course records across all 8 neon holes')
    );

    const modeGrid = el('div', { className: 'np-mode-grid' }, btn2P, btn1P);

    // Editable Player Names
    const p1Input = el('input', {
      id: 'input-p1-name',
      className: 'np-name-input',
      type: 'text',
      maxLength: '14',
      value: players[0].name,
      'aria-label': 'Player 1 Name',
      onInput: (e) => { players[0].name = e.target.value.toUpperCase() || 'P1 NEON'; },
    });

    const p2Input = el('input', {
      id: 'input-p2-name',
      className: 'np-name-input',
      type: 'text',
      maxLength: '14',
      value: players[1].name,
      'aria-label': 'Player 2 Name',
      onInput: (e) => { players[1].name = e.target.value.toUpperCase() || 'P2 WAVE'; },
    });

    const playersRow = el(
      'div',
      { className: 'np-players-row' },
      el('div', { className: 'np-player-box p1' }, el('span', { className: 'np-ball-dot p1' }), p1Input),
      el(
        'div',
        { className: `np-player-box p2 ${numPlayers === 1 ? 'is-disabled' : ''}` },
        el('span', { className: 'np-ball-dot p2' }),
        p2Input
      )
    );

    // 8-Course Championship / Starting Hole Selector
    const courseGrid = el('div', { className: 'np-course-grid' });
    courseList.forEach((c, idx) => {
      const pill = el(
        'button',
        {
          id: `btn-course-${idx + 1}`,
          className: `np-course-pill ${selectedStartCourse === idx ? 'is-selected' : ''}`,
          onMouseEnter: () => this.cb.onUIHover(),
          onClick: () => this.cb.onSelectStartCourse(idx),
        },
        el(
          'div',
          { className: 'np-course-pill-num' },
          el('span', {}, `H${idx + 1}`),
          el('span', { style: { color: COLORS.PINK } }, `PAR ${c.par}`)
        ),
        el('div', { className: 'np-course-pill-name' }, c.name)
      );
      courseGrid.appendChild(pill);
    });

    const launchText = numPlayers === 2
      ? (selectedStartCourse === 0
          ? 'LAUNCH 2-PLAYER 8-HOLE TOUR'
          : `START 2P DUEL AT HOLE ${selectedStartCourse + 1}`)
      : (selectedStartCourse === 0
          ? 'LAUNCH SOLO 8-HOLE TOUR'
          : `START SOLO AT HOLE ${selectedStartCourse + 1}`);

    const startBtn = el(
      'button',
      {
        id: 'btn-launch-game',
        className: 'np-btn np-btn-primary',
        onMouseEnter: () => this.cb.onUIHover(),
        onClick: () => this.cb.onLaunch(),
      },
      launchText
    );

    const card = el(
      'div',
      { className: 'np-card' },
      el('div', { className: 'np-section-label' }, '1 // SELECT ARCADE MODE'),
      modeGrid,
      el('div', { className: 'np-section-label' }, '2 // CONTENDERS'),
      playersRow,
      el('div', { className: 'np-section-label' }, '3 // SELECT STARTING HOLE (ALL 8 ANIMATED COURSES)'),
      courseGrid,
      el('div', { className: 'np-btn-row' }, startBtn),
      el(
        'div',
        { style: { textAlign: 'center', marginTop: '12px', fontSize: '0.7rem', color: '#a6b1d8', letterSpacing: '0.12em' } },
        'PRESS SPACE OR ENTER FOR INSTANT LAUNCH · DRAG MOUSE OR USE A/D + SPACE TO PUTT'
      )
    );

    this.titleOverlay.append(header, card);
  }

  updateGameplayHUD({
    courseIdx,
    courseName,
    par,
    players,
    numPlayers,
    currentPlayerIdx,
    strokes,
    scores,
    playerFinished,
    cameraModeLabel,
    crtEnabled,
    muted,
  }) {
    this.topBar.style.display = 'flex';
    this.controlsBar.style.display = 'flex';

    this.holeKicker.textContent = `HOLE ${courseIdx + 1} / ${TOTAL_COURSES}`;
    this.holeTitle.textContent = courseName;
    const curStroke = Math.min(strokes[currentPlayerIdx] + 1, MAX_STROKES);
    this.strokePill.textContent = `SHOT ${curStroke} / ${MAX_STROKES}`;
    this.parPill.textContent = `PAR ${par}`;

    const activePlayer = players[currentPlayerIdx];
    this.turnBanner.className = `np-turn-banner ${currentPlayerIdx === 1 ? 'is-p2' : ''}`;
    this.turnDot.className = `np-ball-dot ${currentPlayerIdx === 1 ? 'p2' : 'p1'}`;
    this.turnText.textContent = `${activePlayer.name}'S TURN`;
    this.turnText.style.color = PLAYER_HEX[currentPlayerIdx];
    this.turnText.style.textShadow = `0 0 10px ${PLAYER_HEX[currentPlayerIdx]}`;

    // Mini Live Scoreboard
    this.scoreBox.innerHTML = '';
    for (let i = 0; i < numPlayers; i++) {
      const completedSum = scores[i].reduce((acc, s) => acc + (typeof s === 'number' ? s : 0), 0);
      const liveTotal = completedSum + (playerFinished[i] ? 0 : strokes[i]);
      const statusTxt = playerFinished[i]
        ? `IN (${scores[i][courseIdx]})`
        : `S:${strokes[i]} · TOT:${liveTotal}`;

      const row = el(
        'div',
        { className: `np-score-row ${i === currentPlayerIdx ? 'is-turn' : ''}` },
        el(
          'span',
          { style: { display: 'flex', alignItems: 'center', gap: '7px', color: PLAYER_HEX[i] } },
          el('span', { className: `np-ball-dot ${i === 1 ? 'p2' : 'p1'}`, style: { width: '10px', height: '10px' } }),
          players[i].name
        ),
        el('span', { style: { fontFamily: 'var(--np-font-mono)', fontSize: '0.7rem' } }, statusTxt)
      );
      this.scoreBox.appendChild(row);
    }

    this.btnCam.textContent = `CAM: ${cameraModeLabel}`;
    this.btnCrt.textContent = crtEnabled ? 'CRT: ON' : 'CRT: OFF';
    this.btnCrt.classList.toggle('is-off', !crtEnabled);
    this.btnMute.textContent = muted ? 'AUDIO: MUTE' : 'AUDIO: ON';
    this.btnMute.classList.toggle('is-off', muted);
  }

  showPower(power01, activePlayerIdx = 0) {
    this.powerWrap.style.display = 'flex';
    const pct = Math.round(clamp(power01, 0, 1) * 100);
    this.powerFill.style.height = `${pct}%`;
    this.powerPct.textContent = `${pct}%`;
    this.powerTrack.style.borderColor = PLAYER_HEX[activePlayerIdx] || COLORS.PINK;
  }

  hidePower() {
    this.powerWrap.style.display = 'none';
  }

  showCenterCard(kicker, mainTitle, subText = '', accentColor = COLORS.CYAN) {
    const cardKey = `${kicker ?? ''}\0${mainTitle ?? ''}\0${subText}\0${accentColor}`;
    if (this.centerBanner.style.display === 'block' && this._centerCardKey === cardKey) {
      return;
    }
    this._centerCardKey = cardKey;
    this.centerBanner.style.display = 'block';
    this.centerBanner.style.borderColor = accentColor;
    this.centerBanner.innerHTML = '';

    if (kicker) {
      this.centerBanner.appendChild(
        el('div', {
          className: 'np-hole-kicker',
          style: { color: accentColor, marginBottom: '6px', fontSize: '0.78rem' },
        }, kicker)
      );
    }
    this.centerBanner.appendChild(
      el('div', {
        style: {
          fontSize: 'clamp(1.5rem, 3.6vw, 2.5rem)',
          fontWeight: '900',
          letterSpacing: '0.1em',
          color: COLORS.WHITE,
          textShadow: `0 0 14px ${accentColor}, 0 0 32px ${accentColor}`,
        },
      }, mainTitle)
    );
    if (subText) {
      this.centerBanner.appendChild(
        el('div', {
          style: {
            marginTop: '8px',
            fontFamily: 'var(--np-font-mono)',
            fontSize: '0.82rem',
            color: '#d6def8',
            letterSpacing: '0.14em',
          },
        }, subText)
      );
    }
  }

  hideCenterCard() {
    this.centerBanner.style.display = 'none';
    this._centerCardKey = null;
  }

  showScorecardModal({ players, numPlayers, scores, pars, currentCourseIdx, isLivePeek, onContinue }) {
    this.scorecardOverlay.style.display = 'flex';
    this.scorecardOverlay.innerHTML = '';

    const isFinalHole = !isLivePeek && currentCourseIdx >= TOTAL_COURSES - 1;
    const headingText = isLivePeek
      ? 'LIVE TOURNAMENT SCORECARD'
      : isFinalHole
      ? '8-COURSE CHAMPIONSHIP RESULTS'
      : `HOLE ${currentCourseIdx + 1} COMPLETE — SCORECARD`;

    const table = el('table', { className: 'np-scorecard-table' });
    const headTr = el('tr', {}, el('th', {}, 'HOLE'));
    for (let h = 0; h < TOTAL_COURSES; h++) {
      headTr.appendChild(el('th', {}, `H${h + 1}`));
    }
    headTr.appendChild(el('th', {}, 'TOT'));
    headTr.appendChild(el('th', {}, '+/-'));
    table.appendChild(headTr);

    // Par row
    const parTr = el('tr', {}, el('td', { style: { color: COLORS.PURPLE, fontWeight: '700' } }, 'PAR'));
    let totalPar = 0;
    for (let h = 0; h < TOTAL_COURSES; h++) {
      const p = pars[h] || 3;
      totalPar += p;
      parTr.appendChild(el('td', { style: { color: '#a6b1d8' } }, p));
    }
    parTr.appendChild(el('td', { style: { color: COLORS.PURPLE, fontWeight: '700' } }, totalPar));
    parTr.appendChild(el('td', { style: { color: '#a6b1d8' } }, 'E'));
    table.appendChild(parTr);

    // Player rows
    for (let i = 0; i < numPlayers; i++) {
      const tr = el('tr', {}, el('td', { style: { color: PLAYER_HEX[i], fontWeight: '800' } }, players[i].name));
      let totalStrokes = 0;
      let playedPar = 0;
      for (let h = 0; h < TOTAL_COURSES; h++) {
        const s = scores[i][h];
        if (typeof s === 'number') {
          totalStrokes += s;
          playedPar += pars[h] || 3;
          const diff = s - (pars[h] || 3);
          const cls = diff < 0 ? 'np-score-under' : diff === 0 ? 'np-score-par' : 'np-score-over';
          tr.appendChild(el('td', { className: cls }, s));
        } else {
          tr.appendChild(el('td', { style: { opacity: '0.35' } }, '·'));
        }
      }
      const netDiff = totalStrokes - playedPar;
      tr.appendChild(el('td', { style: { color: PLAYER_HEX[i], fontWeight: '900' } }, totalStrokes || '0'));
      tr.appendChild(el('td', {}, playedPar > 0 ? formatDiff(netDiff) : 'E'));
      table.appendChild(tr);
    }

    const ctaLabel = isLivePeek
      ? 'BACK TO COURSE (TAB / SPACE)'
      : isFinalHole
      ? 'VIEW WINNER PODIUM (SPACE)'
      : `NEXT: HOLE ${currentCourseIdx + 2} / ${TOTAL_COURSES} (SPACE)`;

    const nextBtn = el(
      'button',
      {
        id: 'btn-scorecard-continue',
        className: 'np-btn np-btn-primary',
        onClick: onContinue,
      },
      ctaLabel
    );

    const card = el(
      'div',
      { className: 'np-card' },
      el('div', {
        style: {
          textAlign: 'center',
          fontSize: '1.45rem',
          fontWeight: '900',
          letterSpacing: '0.12em',
          color: COLORS.CYAN,
          textShadow: `0 0 14px ${COLORS.CYAN}`,
        },
      }, headingText),
      el('div', { className: 'np-scorecard-table-wrap' }, table),
      el('div', { className: 'np-btn-row' }, nextBtn)
    );

    this.scorecardOverlay.appendChild(card);
  }

  hideScorecardModal() {
    this.scorecardOverlay.style.display = 'none';
  }

  showPauseModal({ courseList, currentCourseIdx, audioManager, crtEnabled, onResume, onRestartHole, onJumpCourse, onQuit }) {
    this.pauseOverlay.style.display = 'flex';
    this.pauseOverlay.innerHTML = '';

    const jumpGrid = el('div', { className: 'np-course-grid', style: { marginTop: '8px' } });
    courseList.forEach((c, idx) => {
      jumpGrid.appendChild(
        el(
          'button',
          {
            id: `btn-pause-course-${idx + 1}`,
            className: `np-course-pill ${idx === currentCourseIdx ? 'is-selected' : ''}`,
            onClick: () => onJumpCourse(idx),
          },
          el(
            'div',
            { className: 'np-course-pill-num' },
            el('span', {}, `H${idx + 1}`),
            el('span', { style: { color: COLORS.PINK } }, `PAR ${c.par}`)
          ),
          el('div', { className: 'np-course-pill-name' }, c.name)
        )
      );
    });

    const makeVolRow = (label, initialVal, onChange) => {
      const input = el('input', {
        type: 'range',
        min: '0',
        max: '100',
        value: String(Math.round(clamp(initialVal, 0, 1) * 100)),
        onInput: (e) => onChange(Number(e.target.value) / 100),
      });
      return el('div', { className: 'np-slider-row' }, el('span', { style: { width: '74px' } }, label), input);
    };

    const sliders = el(
      'div',
      { style: { margin: '14px 0 18px' } },
      makeVolRow('MASTER', audioManager.masterVolume ?? 0.8, (v) => audioManager.setMasterVolume(v)),
      makeVolRow('MUSIC', audioManager.musicVolume ?? 0.5, (v) => audioManager.setMusicVolume(v)),
      makeVolRow('SFX', audioManager.sfxVolume ?? 0.7, (v) => audioManager.setSFXVolume(v))
    );

    const card = el(
      'div',
      { className: 'np-card' },
      el('div', {
        style: {
          textAlign: 'center',
          fontSize: '1.6rem',
          fontWeight: '900',
          letterSpacing: '0.15em',
          color: COLORS.PINK,
          textShadow: `0 0 14px ${COLORS.PINK}`,
          marginBottom: '16px',
        },
      }, 'ARCADE PAUSE MENU'),
      el(
        'div',
        { className: 'np-btn-row', style: { marginBottom: '18px' } },
        el('button', { id: 'btn-pause-resume', className: 'np-btn np-btn-primary', onClick: onResume }, 'RESUME (ESC)'),
        el('button', { id: 'btn-pause-restart', className: 'np-btn', onClick: onRestartHole }, 'RESTART HOLE'),
        el('button', {
          id: 'btn-pause-crt',
          className: 'np-btn',
          onClick: () => {
            this.cb.onToggleCRT();
            onResume();
          },
        }, crtEnabled ? 'CRT FX: ON' : 'CRT FX: OFF'),
        el('button', { id: 'btn-pause-quit', className: 'np-btn', style: { borderColor: COLORS.ORANGE }, onClick: onQuit }, 'MAIN MENU')
      ),
      el('div', { className: 'np-section-label' }, 'JUMP DIRECTLY TO ANY COURSE (1 – 8)'),
      jumpGrid,
      el('div', { className: 'np-section-label' }, 'SYNTH AUDIO MIXER'),
      sliders
    );

    this.pauseOverlay.appendChild(card);
  }

  hidePauseModal() {
    this.pauseOverlay.style.display = 'none';
  }

  showVictoryPodium({ players, numPlayers, scores, pars, onPlayAgain, onMainMenu }) {
    this.hideAll();
    this.victoryOverlay.style.display = 'flex';
    this.victoryOverlay.innerHTML = '';

    const totalPar = pars.reduce((a, b) => a + (b || 3), 0);
    const totals = [];
    for (let i = 0; i < numPlayers; i++) {
      totals.push(scores[i].reduce((a, b) => a + (typeof b === 'number' ? b : 0), 0));
    }

    const isTie = numPlayers === 2 && totals[0] === totals[1];
    let winnerIdx = 0;
    if (numPlayers === 2 && totals[1] < totals[0]) winnerIdx = 1;

    const headline = numPlayers === 1
      ? `${players[0].name} TOUR COMPLETE!`
      : isTie
      ? 'SYNTHWAVE SHOWDOWN TIE!'
      : `★ ${players[winnerIdx].name} WINS THE SHOWDOWN! ★`;

    const headlineColor = isTie ? COLORS.YELLOW : PLAYER_HEX[winnerIdx];

    const podiumRow = el('div', { className: 'np-podium-row' });
    for (let i = 0; i < numPlayers; i++) {
      const isWin = isTie || i === winnerIdx;
      const diff = totals[i] - totalPar;
      const col = el(
        'div',
        {
          className: `np-podium-col ${isWin ? 'is-winner' : ''}`,
          style: { borderColor: isWin ? COLORS.YELLOW : PLAYER_HEX[i] },
        },
        el('div', {
          style: {
            fontFamily: 'var(--np-font-mono)',
            fontSize: '0.72rem',
            color: isWin ? COLORS.YELLOW : '#a6b1d8',
            marginBottom: '6px',
          },
        }, isWin ? (isTie ? 'CO-CHAMPION' : '1ST PLACE CHAMPION') : '2ND PLACE CHALLENGER'),
        el('div', {
          style: {
            fontSize: '1.35rem',
            fontWeight: '900',
            color: PLAYER_HEX[i],
            textShadow: `0 0 12px ${PLAYER_HEX[i]}`,
          },
        }, players[i].name),
        el('div', {
          style: { fontSize: '2.1rem', fontWeight: '900', margin: '10px 0 4px' },
        }, `${totals[i]}`),
        el('div', {
          style: { fontFamily: 'var(--np-font-mono)', fontSize: '0.74rem', color: COLORS.CYAN },
        }, `STROKES (${formatDiff(diff)} VS PAR ${totalPar})`)
      );
      podiumRow.appendChild(col);
    }

    const card = el(
      'div',
      { className: 'np-card', style: { textAlign: 'center' } },
      el('div', { className: 'np-hole-kicker', style: { color: COLORS.YELLOW } }, "NEONPUTT '84 CHAMPIONSHIP PODIUM"),
      el('div', {
        style: {
          fontSize: 'clamp(1.5rem, 3.5vw, 2.4rem)',
          fontWeight: '900',
          color: headlineColor,
          textShadow: `0 0 18px ${headlineColor}`,
          margin: '8px 0 6px',
        },
      }, headline),
      podiumRow,
      el(
        'div',
        { className: 'np-btn-row' },
        el('button', { id: 'btn-play-again', className: 'np-btn np-btn-primary', onClick: onPlayAgain }, 'REMATCH 8-HOLE TOUR (SPACE)'),
        el('button', { id: 'btn-victory-menu', className: 'np-btn', onClick: onMainMenu }, 'MAIN LOBBY')
      )
    );

    this.victoryOverlay.appendChild(card);
  }

  destroy() {
    this.root.remove();
  }
}

// ============================================================================
//  NeonPuttGame — Main 2-Player 8-Course Game Loop & 3D Scene Orchestrator
// ============================================================================
export class NeonPuttGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.container = canvas.parentElement || document.body;

    // Core Subsystems
    this.renderer = new NeonRenderer();
    this.renderer.init(canvas);
    this.camera = new Camera({ fov: 56, near: 0.05, far: 300, smoothSpeed: 8.0 });
    this.physics = new PhysicsWorld({ autoResetOOB: false });
    this.audio = new AudioManager();
    this.input = new InputManager(canvas);

    // 3D Scene Graph: courseRoot (disposed per hole) + fxRoot (persistent trajectory & particles)
    this.scene = new SceneNode();
    this.courseRoot = new SceneNode();
    this.fxRoot = new SceneNode();
    this.scene.addChild(this.courseRoot);
    this.scene.addChild(this.fxRoot);

    this.trajectoryLine = createTrajectoryLine();
    this.trajectoryLine.hide();
    this.fxRoot.addChild(this.trajectoryLine);

    this.particles = createParticleSystem(512);
    this.fxRoot.addChild(this.particles);

    // Inspect all 8 courses metadata upfront for Lobby & QA
    this.totalCourses = TOTAL_COURSES;
    this.courseCatalog = [];
    for (let i = 0; i < TOTAL_COURSES; i++) {
      const c = getCourse(i) || courses[i];
      this.courseCatalog.push({
        index: i,
        name: c.name || `COURSE ${i + 1}`,
        subtitle: c.subtitle || '',
        par: c.par || 3,
      });
    }

    // Core Game State
    this.state = STATE.TITLE;
    this.prevState = null;
    this.liveScorecardOpen = false;
    this.running = false;
    this.time = 0;
    this.stateTime = 0;
    this.lastFrameTimestamp = 0;
    this.physicsTicks = 0;

    // Default Featured Mode: 2 PLAYERS (P1 NEON PINK vs P2 CYAN WAVE)
    this.numPlayers = 2;
    this.selectedStartCourse = 0;
    this.players = [
      { name: 'P1 NEON', colorIdx: 0, hex: COLORS.PINK, rgb: PLAYER_RGB[0] },
      { name: 'P2 WAVE', colorIdx: 1, hex: COLORS.CYAN, rgb: PLAYER_RGB[1] },
    ];
    this.currentPlayerIdx = 0;
    this.scores = [[], []];
    this.strokes = [0, 0];
    this.playerFinished = [false, false];
    this.lastCompletedPlayerIdx = 0;

    // Active Course & Physics Entities
    this.currentCourseIdx = 0;
    this.course = null;
    this.coursePars = this.courseCatalog.map((c) => c.par);
    this.courseMeshes = [];
    this.holeObj = null;
    this.cupBeacon = null;

    // Player Balls & Visual Markers
    this.balls = [null, null];
    this.ballMeshes = [null, null];
    this.ballRings = [null, null];
    this.ballLastSafePos = [[0, 0.02, 0], [0, 0.02, 0]];
    this._holedPending = false;
    this._oobPending = false;
    this._prevRollSurface = 'grass';

    // Aiming & Putting Controls
    this.aimAngle = Math.PI;
    this.power = 0;
    this._powerChargeDir = 1;
    this._mousePullActive = false;

    // Camera Controls (0: Follow, 1: High Angled, 2: Overhead Course View)
    this.cameraMode = 0;
    this.cameraUserYawOffset = 0;
    this.cameraOrbitDist = 1.65;
    this.cameraHeight = 0.92;
    this.crtEnabled = this.renderer.crtEnabled ?? true;
    this.muted = false;
    this._turnBannerTimer = 0;
    this._turnBannerText = '';

    // Build HUD
    this.hud = new HUD(this.container, {
      onUIHover: () => this._playAudio('playUIHover'),
      onSelectMode: (n) => {
        this._unlockAudio();
        this.audio.playUIClick();
        this.numPlayers = n;
        this._refreshTitleLobby();
      },
      onSelectStartCourse: (idx) => {
        this._unlockAudio();
        this.audio.playUIClick();
        this.selectedStartCourse = idx;
        this._loadCourse(idx, true);
        this._refreshTitleLobby();
      },
      onLaunch: () => {
        this._unlockAudio();
        this.audio.playUIClick();
        this.startMatch(this.numPlayers, this.selectedStartCourse, false);
      },
      onToggleCamera: () => this.toggleCameraMode(),
      onToggleCRT: () => this.toggleCRT(),
      onToggleMute: () => this.toggleMute(),
      onToggleLiveScorecard: () => this.toggleLiveScorecard(),
      onTogglePause: () => this.togglePause(),
    });

    // Unlock Web Audio on first user gesture anywhere
    this._audioUnlocked = false;
    this._onFirstGesture = () => this._unlockAudio();
    window.addEventListener('pointerdown', this._onFirstGesture, { passive: true });
    window.addEventListener('keydown', this._onFirstGesture, { passive: true });

    // Responsive Resize
    this._onResize = () => this._handleResize();
    window.addEventListener('resize', this._onResize);
    this._handleResize();

    // Load Course 1 as live animated 3D synthwave backdrop on Title Screen
    this._loadCourse(0, true);
    this._refreshTitleLobby();
  }

  // ── Audio Safe Helpers ─────────────────────────────────────────────────────
  _unlockAudio() {
    try {
      this.audio.init();
      this.audio.resume();
      if (!this._audioUnlocked) {
        this._audioUnlocked = true;
        if (!this.muted) {
          this.audio.startMusic();
        }
      }
    } catch (_) {}
  }

  _playAudio(methodName, ...args) {
    if (this.muted) return;
    try {
      this.audio[methodName](...args);
    } catch (_) {}
  }

  // ── Public Toggles & QA Helpers ────────────────────────────────────────────
  toggleMute() {
    this._unlockAudio();
    this.muted = this.audio.toggleMute();
    return this.muted;
  }

  toggleCRT() {
    this.crtEnabled = this.renderer.toggleCRT();
    this._playAudio('playUIClick');
    return this.crtEnabled;
  }

  toggleCameraMode() {
    this.cameraMode = (this.cameraMode + 1) % 3;
    this.cameraUserYawOffset = 0;
    this._playAudio('playUIClick');
    return this.cameraMode;
  }

  getCameraModeLabel() {
    if (this.cameraMode === 1) return 'HIGH';
    if (this.cameraMode === 2) return 'OVERHEAD';
    return 'FOLLOW';
  }

  toggleLiveScorecard() {
    if (![STATE.AIM, STATE.POWER, STATE.BALL_MOVING].includes(this.state)) return;
    this.liveScorecardOpen = !this.liveScorecardOpen;
    this._playAudio('playUIClick');
    if (this.liveScorecardOpen) {
      this.hud.showScorecardModal({
        players: this.players,
        numPlayers: this.numPlayers,
        scores: this.scores,
        pars: this.coursePars,
        currentCourseIdx: this.currentCourseIdx,
        isLivePeek: true,
        onContinue: () => {
          this.liveScorecardOpen = false;
          this.hud.hideScorecardModal();
        },
      });
    } else {
      this.hud.hideScorecardModal();
    }
  }

  togglePause() {
    if (this.state === STATE.PAUSED) {
      this._resumeFromPause();
    } else if ([STATE.AIM, STATE.POWER, STATE.BALL_MOVING, STATE.COURSE_INTRO].includes(this.state)) {
      this._enterPause();
    }
  }

  startMatch(numPlayers = 2, startCourseIdx = 0, skipIntro = false) {
    this._unlockAudio();
    this.numPlayers = clamp(Number(numPlayers) || 2, 1, 2);
    const startIdx = clamp(Number(startCourseIdx) || 0, 0, TOTAL_COURSES - 1);
    this.scores = [[], []];
    this.currentCourseIdx = startIdx;
    this.liveScorecardOpen = false;
    this.hud.hideAll();
    this._loadCourse(startIdx, false);
    this._playAudio('playTransition');

    if (skipIntro) {
      this._beginPlayerTurn(0, true);
    } else {
      this.setState(STATE.COURSE_INTRO);
    }
  }

  jumpToCourse(courseIdx, skipIntro = false) {
    const idx = clamp(Number(courseIdx) || 0, 0, TOTAL_COURSES - 1);
    this.liveScorecardOpen = false;
    this.hud.hideAll();
    this.currentCourseIdx = idx;
    this._loadCourse(idx, false);
    this._playAudio('playTransition');

    if (skipIntro) {
      this._beginPlayerTurn(0, true);
    } else {
      this.setState(STATE.COURSE_INTRO);
    }
  }

  shoot(power01 = 0.5, angleRad = this.aimAngle) {
    if (this.state !== STATE.AIM && this.state !== STATE.POWER) return false;
    this.aimAngle = angleRad;
    this.power = clamp(power01, MIN_PUTT_POWER, 1.0);
    this._doPutt();
    return true;
  }

  // ── Course Loading & 3D Scene Construction ─────────────────────────────────
  _loadCourse(idx, previewOnly = false) {
    this.renderer.disposeSceneGPU(this.courseRoot);
    this.courseRoot.clearChildren();
    this.particles.clear();
    this.trajectoryLine.hide();

    this.courseMeshes = [];
    this._holedPending = false;
    this._oobPending = false;

    const rawCourse = getCourse(idx);
    this.course = rawCourse;
    const par = rawCourse.par || 3;
    this.coursePars[idx] = par;

    // Apply course camera preset defaults
    if (rawCourse.cameraPreset) {
      this.cameraOrbitDist = rawCourse.cameraPreset.followDist ?? 1.65;
      this.cameraHeight = rawCourse.cameraPreset.followHeight ?? 0.92;
    } else {
      this.cameraOrbitDist = 1.65;
      this.cameraHeight = 0.92;
    }

    // 1. Build Course Meshes via engine's createCourseMesh + attach .node for live animation sync
    if (Array.isArray(rawCourse.meshes)) {
      for (const spec of rawCourse.meshes) {
        const mesh = createCourseMesh(spec);
        spec.node = mesh;
        this.courseRoot.addChild(mesh);
        this.courseMeshes.push(mesh);
      }
    }

    // 2. Build Cup Vortex + Auto-Lifting Fiber-Optic Flag Beacon
    const holePos = toVec3(
      rawCourse.holePosition || (rawCourse.hole && rawCourse.hole.position),
      [0, 0, -2.8]
    );
    const holeRadius = rawCourse.holeRadius ?? (rawCourse.hole && rawCourse.hole.radius) ?? 0.055;
    this.cupBeacon = createCupBeacon({
      position: holePos,
      radius: holeRadius,
      poleHeight: 0.54,
      color: [0.0, 0.953, 1.0],
      flagColor: [1.0, 0.176, 0.584],
    });
    this.courseRoot.addChild(this.cupBeacon);

    // 3. Configure Renderer Point Lights from Course + Hole Beacon
    const lights = Array.isArray(rawCourse.lights) ? [...rawCourse.lights] : [];
    lights.push({
      position: [holePos[0], holePos[1] + 0.35, holePos[2]],
      color: [0.0, 0.953, 1.0],
      intensity: 1.1,
      range: 2.6,
    });
    this.renderer.setCourseLights(lights);

    // 4. Setup 240Hz Physics World, Live-Bound Colliders, Hole & Callbacks
    this.physics = new PhysicsWorld({ autoResetOOB: false });
    this.physics.loadCourse(rawCourse);
    this.holeObj = new Hole({ position: holePos, radius: holeRadius });

    this._lastBounceAudioTime = 0;
    this._lastBoostAudioTime = 0;

    this.physics.onBallCollision((ball, collider, normal, impactSpeed = 0) => {
      const ny = normal ? Math.abs(normal[1]) : 0;
      const spd = impactSpeed || Math.hypot(ball.velocity[0], ball.velocity[1], ball.velocity[2]);
      const surf = String(collider?.surfaceType || 'metal').toLowerCase();

      if (surf === 'boost' && this.time - this._lastBoostAudioTime > 0.24) {
        this._lastBoostAudioTime = this.time;
        this._playAudio('playBoost');
        this.particles.emitBoost(ball.position, collider.boostDirection || [0, 0, -1]);
        return;
      }

      if (surf === 'bumper' && spd > 0.08 && this.time - this._lastBounceAudioTime > 0.06) {
        this._lastBounceAudioTime = this.time;
        const intensity = clamp(spd / 4.5, 0.35, 1.0);
        this._playAudio('playBumper', intensity);
        this.particles.emitBounce(ball.position, normal || [0, 1, 0], intensity, [1.0, 0.42, 0.2]);
        return;
      }

      if (ny < 0.58 && spd > 0.14 && this.time - this._lastBounceAudioTime > 0.065) {
        this._lastBounceAudioTime = this.time;
        const intensity = clamp(spd / 5.5, 0.14, 1.0);
        this._playAudio('playBounce', intensity, surf);
        this.particles.emitBounce(ball.position, normal || [0, 1, 0], intensity, [0.0, 0.953, 1.0]);
      }
    });

    this.physics.onBallInHole(() => {
      if (this.state === STATE.BALL_MOVING) {
        this._holedPending = true;
      }
    });

    this.physics.onOutOfBounds(() => {
      if (this.state === STATE.BALL_MOVING) {
        this._oobPending = true;
      }
    });

    this.physics.onLipOut(() => {
      this._playAudio('playLipOut');
    });

    // 5. Create Player Balls & Ground Halo Rings
    const tee = toVec3(
      rawCourse.startPosition || rawCourse.teePosition || rawCourse.tee,
      [0, DEFAULT_BALL_RADIUS, 0.4]
    );
    const ballRadius = DEFAULT_BALL_RADIUS || 0.02;
    const ballGeo = createSphere(ballRadius, 22);
    const ringGeo = createRing(ballRadius * 1.35, ballRadius * 1.95, 28);

    this.balls = [null, null];
    this.ballMeshes = [null, null];
    this.ballRings = [null, null];

    for (let i = 0; i < this.numPlayers; i++) {
      const startPos = [tee[0], tee[1], tee[2]];
      const ball = new Ball({
        position: startPos,
        velocity: [0, 0, 0],
        radius: ballRadius,
        playerIndex: i,
      });
      this.balls[i] = ball;
      this.ballLastSafePos[i] = [...startPos];

      const pRgb = PLAYER_RGB[i];
      const ballMat = new Material({
        baseColor: [pRgb[0], pRgb[1], pRgb[2], 1.0],
        emissiveColor: [...pRgb],
        emissiveIntensity: 1.45,
        surfaceType: 'ball',
        opacity: 1.0,
      });
      const mesh = new Mesh(ballGeo, ballMat);
      mesh.position = [...startPos];
      this.courseRoot.addChild(mesh);
      this.ballMeshes[i] = mesh;

      const ringMat = new Material({
        baseColor: [pRgb[0], pRgb[1], pRgb[2], 0.85],
        emissiveColor: [...pRgb],
        emissiveIntensity: 2.1,
        opacity: 0.85,
        doubleSided: true,
      });
      const ring = new Mesh(ringGeo, ringMat);
      ring.position = [startPos[0], startPos[1] - ballRadius + 0.003, startPos[2]];
      this.courseRoot.addChild(ring);
      this.ballRings[i] = ring;
    }

    this.strokes = [0, 0];
    this.playerFinished = [false, false];
    this.currentPlayerIdx = 0;

    if (!previewOnly) {
      this._activatePlayerBallInPhysics(0);
      this._orientDefaultAim(0);
    }
  }

  _activatePlayerBallInPhysics(playerIdx) {
    this.physics.clearBalls();
    const activeBall = this.balls[playerIdx];
    if (activeBall) {
      activeBall.velocity = [0, 0, 0];
      activeBall.inHole = false;
      activeBall.outOfBounds = false;
      this.physics.addBall(activeBall);
      this._prevRollSurface = activeBall.currentSurfaceType || 'grass';
    }
    this._syncBallVisuals(1.0);
  }

  _orientDefaultAim(playerIdx) {
    const ball = this.balls[playerIdx];
    if (!ball) {
      this.aimAngle = Math.PI;
      return;
    }
    // On the tee shot (stroke 0), respect course cameraPreset.defaultAimAngle (ideal for L-bends & doglegs!)
    if (this.strokes[playerIdx] === 0 && this.course?.cameraPreset?.defaultAimAngle !== undefined) {
      this.aimAngle = this.course.cameraPreset.defaultAimAngle;
      this.cameraUserYawOffset = 0;
      return;
    }
    if (this.holeObj) {
      const dx = this.holeObj.position[0] - ball.position[0];
      const dz = this.holeObj.position[2] - ball.position[2];
      if (Math.hypot(dx, dz) > 0.01) {
        this.aimAngle = Math.atan2(dx, dz);
      }
    }
    this.cameraUserYawOffset = 0;
  }

  _beginPlayerTurn(playerIdx, showBanner = true) {
    this.hud.titleOverlay.style.display = 'none';
    this.hud.victoryOverlay.style.display = 'none';
    this.hud.pauseOverlay.style.display = 'none';
    if (!this.liveScorecardOpen) {
      this.hud.scorecardOverlay.style.display = 'none';
    }
    this.currentPlayerIdx = playerIdx;
    this.power = 0;
    this._powerChargeDir = 1;
    this._mousePullActive = false;
    this.input.cancelShotDrag();

    this._activatePlayerBallInPhysics(playerIdx);
    this._orientDefaultAim(playerIdx);
    this.setState(STATE.AIM);

    if (showBanner && this.numPlayers > 1) {
      this._turnBannerTimer = TURN_BANNER_DUR;
      this._turnBannerText = `${this.players[playerIdx].name}'S TURN`;
      this._playAudio('playTurnSwitch', playerIdx);
    }
  }

  // ── Resize & State Helpers ─────────────────────────────────────────────────
  _handleResize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    try {
      this.renderer.resize();
    } catch (_) {}
  }

  setState(nextState) {
    this.state = nextState;
    this.stateTime = 0;
  }

  _refreshTitleLobby() {
    this.hud.renderTitleLobby({
      numPlayers: this.numPlayers,
      players: this.players,
      selectedStartCourse: this.selectedStartCourse,
      courseList: this.courseCatalog,
    });
  }

  get currentPlayer() {
    return this.players[this.currentPlayerIdx];
  }

  get currentBall() {
    return this.balls[this.currentPlayerIdx];
  }

  // ── Per-Frame Course Animations & Ball Interpolation ───────────────────────
  _updateAnimationsAndVisuals(dt) {
    if (this.course) {
      updateCourseAnimations(this.course, this.time);
      for (let i = 0; i < this.courseMeshes.length; i++) {
        const spec = this.course.meshes[i];
        const mesh = this.courseMeshes[i];
        if (spec && mesh) {
          syncCourseMesh(mesh, spec);
        }
      }
    }

    if (this.cupBeacon) {
      const activePos = this.currentBall ? this.currentBall.position : null;
      this.cupBeacon.update(dt, activePos);
    }
  }

  _syncBallVisuals(alpha = 1.0) {
    for (let i = 0; i < this.numPlayers; i++) {
      const ball = this.balls[i];
      const mesh = this.ballMeshes[i];
      const ring = this.ballRings[i];
      if (!ball || !mesh || !ring) continue;

      if (this.playerFinished[i]) {
        mesh.visible = false;
        ring.visible = false;
        continue;
      }

      const isActive = i === this.currentPlayerIdx;
      mesh.visible = true;
      ring.visible = true;

      let renderPos = isActive
        ? toVec3(ball.getInterpolatedPosition(alpha))
        : toVec3(ball.position);

      // Offset waiting player's hologram slightly on the tee before stroke 1 so both balls are visible
      if (!isActive && this.strokes[i] === 0 && this.state !== STATE.TITLE) {
        renderPos = [renderPos[0] + 0.085, renderPos[1], renderPos[2] + 0.035];
      }

      mesh.position = renderPos;
      mesh.material.surfaceType = isActive ? 'ball' : 'holo';
      mesh.material.opacity = isActive ? 1.0 : 0.45;
      mesh.material.emissiveIntensity = isActive ? 1.55 : 0.9;

      const pulse = 1.0 + Math.sin(this.time * 5.5) * 0.12;
      ring.position = [renderPos[0], renderPos[1] - ball.radius + 0.003, renderPos[2]];
      ring.scale = isActive ? [pulse, 1, pulse] : [0.85, 1, 0.85];
      ring.material.opacity = isActive ? 0.88 : 0.32;
    }
  }

  // ── 3D Trajectory Ribbon + Bounce Preview ──────────────────────────────────
  _updateAimTrajectoryPreview(visible, previewPower01 = 0.5) {
    if (!visible || !this.currentBall) {
      this.trajectoryLine.hide();
      return;
    }

    const ball = this.currentBall;
    const pRgb = PLAYER_RGB[this.currentPlayerIdx];
    const dirX = Math.sin(this.aimAngle);
    const dirZ = Math.cos(this.aimAngle);
    const speed = clamp(previewPower01, 0.12, 1.0) * MAX_PUTT_SPEED;

    const sim = simulateTrajectoryPreview(
      this.physics,
      ball.position,
      [dirX * speed, 0, dirZ * speed],
      72,
      3
    );

    if (sim && Array.isArray(sim.points) && sim.points.length >= 2) {
      this.trajectoryLine.setPoints(sim.points, {
        color: pRgb,
        width: 0.018,
        yOffset: 0.008,
        showTip: true,
      });
      this.trajectoryLine.show();
    } else {
      this.trajectoryLine.setAim(ball.position, this.aimAngle, previewPower01, 2.2);
      this.trajectoryLine.show();
    }
  }

  // ── Camera Rig (Follow, High Angled, Overhead, Orbit & Zoom) ───────────────
  _updateGameplayCamera(dt, targetPos) {
    if (this.input.wheelDelta !== 0) {
      this.cameraOrbitDist = clamp(this.cameraOrbitDist + this.input.wheelDelta * 0.22, 0.75, 5.5);
    }

    if (this.input.orbitDown) {
      this.cameraUserYawOffset -= this.input.orbitMove.x * 0.0065;
      this.cameraHeight = clamp(this.cameraHeight + this.input.orbitMove.y * 0.0045, 0.35, 3.8);
    }
    if (this.input.isDown('KeyQ')) this.cameraUserYawOffset -= 1.8 * dt;
    if (this.input.isDown('KeyE')) this.cameraUserYawOffset += 1.8 * dt;

    if (this.cameraMode === 2 && this.course) {
      if (this.course.cameraPreset?.overheadPos && this.course.cameraPreset?.overheadTarget) {
        this.camera.position = toVec3(this.course.cameraPreset.overheadPos);
        this.camera.lookAt(toVec3(this.course.cameraPreset.overheadTarget));
      } else {
        const tee = toVec3(this.course.startPosition || this.course.teePosition, [0, 0, 0]);
        const hole = this.holeObj ? this.holeObj.position : [0, 0, -3];
        const mid = [(tee[0] + hole[0]) * 0.5, 0, (tee[2] + hole[2]) * 0.5];
        const span = Math.max(2.6, Math.hypot(hole[0] - tee[0], hole[2] - tee[2]) * 1.05);
        this.camera.overhead(mid, span);
      }
      return;
    }

    const isHigh = this.cameraMode === 1;
    const distMult = isHigh ? 1.45 : 1.05;
    const heightMult = isHigh ? 1.75 : 0.62;
    const lookAhead = isHigh ? 0.28 : 0.85;
    const lookYOffset = isHigh ? 0.03 : 0.16;
    const camYaw = this.aimAngle + Math.PI + this.cameraUserYawOffset;
    const dist = this.cameraOrbitDist * distMult;
    const height = this.cameraHeight * heightMult;

    this.camera.position = [
      targetPos[0] + Math.sin(camYaw) * dist,
      targetPos[1] + height,
      targetPos[2] + Math.cos(camYaw) * dist,
    ];
    this.camera.lookAt([
      targetPos[0] + Math.sin(this.aimAngle) * lookAhead,
      targetPos[1] + lookYOffset,
      targetPos[2] + Math.cos(this.aimAngle) * lookAhead,
    ]);
  }

  // ── Main Frame Update ──────────────────────────────────────────────────────
  update(dt) {
    // Global Hotkeys
    if (this.input.wasPressed('KeyM')) {
      this.toggleMute();
    }
    if (this.input.wasPressed('KeyV')) {
      this.toggleCRT();
    }
    if (this.input.wasPressed('KeyB')) {
      this.renderer.toggleBloom();
    }
    if (this.input.wasPressed('KeyC') && [STATE.AIM, STATE.POWER, STATE.BALL_MOVING].includes(this.state)) {
      this.toggleCameraMode();
    }
    if (this.input.wasPressed('Tab')) {
      this.toggleLiveScorecard();
    }
    if (this.input.wasPressed('Escape')) {
      if (this.liveScorecardOpen) {
        this.liveScorecardOpen = false;
        this.hud.hideScorecardModal();
      } else {
        this.togglePause();
      }
    }

    // Alt + 1..8 quick course jump
    if (this.input.isDown('AltLeft') || this.input.isDown('AltRight')) {
      for (let k = 1; k <= 8; k++) {
        if (this.input.wasPressed(`Digit${k}`)) {
          this.jumpToCourse(k - 1, true);
          break;
        }
      }
    }

    if (this.state === STATE.PAUSED) {
      return;
    }

    this.time += dt;
    this.stateTime += dt;
    this._updateAnimationsAndVisuals(dt);

    switch (this.state) {
      case STATE.TITLE:
        this._updateTitle(dt);
        break;
      case STATE.COURSE_INTRO:
        this._updateCourseIntro(dt);
        break;
      case STATE.AIM:
        this._updateAim(dt);
        break;
      case STATE.POWER:
        this._updatePower(dt);
        break;
      case STATE.BALL_MOVING:
        this._updateBallMoving(dt);
        break;
      case STATE.PLAYER_HOLED:
        this._updatePlayerHoled(dt);
        break;
      case STATE.HOLE_COMPLETE:
        this._updateHoleComplete(dt);
        break;
      case STATE.SCORECARD:
        this._updateScorecard(dt);
        break;
      case STATE.VICTORY:
        this._updateVictory(dt);
        break;
      case STATE.PAUSED:
        break;
    }
  }

  // ── State Implementations ──────────────────────────────────────────────────
  _updateTitle() {
    const hole = this.holeObj ? this.holeObj.position : [0, 0, -2.5];
    const centerZ = hole[2] * 0.45;
    this.camera.orbit([0, 0.22, centerZ], this.time * 0.25, 0.22, 3.8);

    if (this.input.wasPressed('Space') || this.input.wasPressed('Enter')) {
      this._unlockAudio();
      this.audio.playUIClick();
      this.startMatch(this.numPlayers, this.selectedStartCourse, false);
    }
  }

  _updateCourseIntro() {
    const t = clamp(this.stateTime / COURSE_INTRO_DUR, 0, 1);
    const tee = toVec3(this.course.startPosition || this.course.teePosition, [0, 0.02, 0.4]);
    const hole = this.holeObj ? this.holeObj.position : [0, 0, -3.0];

    // Smooth cinematic flyover from hole back to tee
    this.camera.flyover(hole, tee, t, 1.9);
    this._syncBallVisuals(1.0);
    this.trajectoryLine.hide();

    const courseName = this.course.name || `COURSE ${this.currentCourseIdx + 1}`;
    const par = this.coursePars[this.currentCourseIdx] || 3;
    const subLine = this.course.subtitle
      ? `${this.course.subtitle.toUpperCase()}  ·  PAR ${par}`
      : `PAR ${par}  ·  ${this.numPlayers === 2 ? `${this.players[0].name} VS ${this.players[1].name}` : 'SOLO ARCADE'}`;

    this.hud.showCenterCard(
      `HOLE ${this.currentCourseIdx + 1} / ${TOTAL_COURSES}`,
      courseName,
      subLine,
      COLORS.CYAN
    );

    if (
      this.stateTime >= COURSE_INTRO_DUR ||
      this.input.wasPressed('Space') ||
      this.input.wasPressed('Enter') ||
      this.input.leftJustReleased
    ) {
      this.hud.hideCenterCard();
      this._beginPlayerTurn(0, true);
    }
  }

  _updateAim(dt) {
    const ball = this.currentBall;
    if (!ball) return;

    // Settle ball on floor/moving platform at 240Hz
    const steps = this.physics.update(dt);
    this.physicsTicks += steps;

    const alpha = this.physics.getInterpolationFactor();
    this._syncBallVisuals(alpha);

    // Show brief turn switch banner if active
    if (this._turnBannerTimer > 0) {
      this._turnBannerTimer -= dt;
      if (this._turnBannerTimer > 0) {
        this.hud.showCenterCard(
          `HOLE ${this.currentCourseIdx + 1} · PAR ${this.coursePars[this.currentCourseIdx]}`,
          this._turnBannerText,
          `STROKE ${this.strokes[this.currentPlayerIdx] + 1}`,
          PLAYER_HEX[this.currentPlayerIdx]
        );
      } else {
        this.hud.hideCenterCard();
      }
    }

    // Manual ball reset (`R`) if needed
    if (this.input.wasPressed('KeyR') && this.strokes[this.currentPlayerIdx] > 0) {
      this._resetBallToSafePos(true);
      return;
    }

    // Keyboard Aiming (`A`/`D` or `Left`/`Right`; `Shift` for precision fine aim)
    const speed = (this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight'))
      ? AIM_FINE_SPEED
      : AIM_SPEED;
    if (this.input.isDown('ArrowLeft') || this.input.isDown('KeyA')) {
      this.aimAngle += speed * dt;
    }
    if (this.input.isDown('ArrowRight') || this.input.isDown('KeyD')) {
      this.aimAngle -= speed * dt;
    }

    // Mouse / Touch Slingshot Pull-Back Aim & Power (3D ground-plane raycast + screen basis fallback)
    const dragActive = this.input.leftDown || this.input.touchActive;
    const dragDelta = this.input.leftDown ? this.input.leftDelta : this.input.touchDelta;
    const dragDist = Math.hypot(dragDelta.x, dragDelta.y);

    if (dragActive && dragDist > 9) {
      this._mousePullActive = true;
      const startPt = this.input.leftDown ? this.input.leftStart : this.input.touchStart;
      const curPt = this.input.leftDown ? this.input.leftCurrent : this.input.touchCurrent;
      const [sNdcX, sNdcY] = this.input.toNDC(startPt.x, startPt.y);
      const [cNdcX, cNdcY] = this.input.toNDC(curPt.x, curPt.y);

      const wStart = this.camera.intersectPlaneY(sNdcX, sNdcY, ball.position[1]);
      const wCur = this.camera.intersectPlaneY(cNdcX, cNdcY, ball.position[1]);

      if (wStart && wCur) {
        const pullX = wStart[0] - wCur[0];
        const pullZ = wStart[2] - wCur[2];
        const pullLen = Math.hypot(pullX, pullZ);
        if (pullLen > 0.015) {
          this.aimAngle = lerpAngle(this.aimAngle, Math.atan2(pullX, pullZ), 0.45);
          this.power = clamp(pullLen / 1.55, MIN_PUTT_POWER, 1.0);
        }
      } else {
        const camYaw = this.aimAngle + Math.PI + this.cameraUserYawOffset;
        const camFwdX = -Math.sin(camYaw);
        const camFwdZ = -Math.cos(camYaw);
        const camRightX = Math.cos(camYaw);
        const camRightZ = -Math.sin(camYaw);
        const worldAimX = camFwdX * dragDelta.y - camRightX * dragDelta.x;
        const worldAimZ = camFwdZ * dragDelta.y - camRightZ * dragDelta.x;
        if (Math.hypot(worldAimX, worldAimZ) > 1e-3) {
          this.aimAngle = lerpAngle(this.aimAngle, Math.atan2(worldAimX, worldAimZ), 0.35);
        }
        this.power = clamp((dragDist - 9) / 185, MIN_PUTT_POWER, 1.0);
      }

      this.hud.showPower(this.power, this.currentPlayerIdx);
    } else if (this._mousePullActive && (this.input.leftJustReleased || this.input.touchJustReleased)) {
      this._mousePullActive = false;
      if (this.power >= MIN_PUTT_POWER) {
        this._doPutt();
        return;
      }
      this.hud.hidePower();
    } else {
      this._mousePullActive = false;
      this.hud.hidePower();
    }

    // Keyboard Charge Start (`Space` or `Enter`)
    if (!this.liveScorecardOpen && (this.input.wasPressed('Space') || this.input.wasPressed('Enter'))) {
      this.power = MIN_PUTT_POWER;
      this._powerChargeDir = 1;
      this.hud.hideCenterCard();
      this.setState(STATE.POWER);
      return;
    }

    this.hud.updateGameplayHUD({
      courseIdx: this.currentCourseIdx,
      courseName: this.course.name,
      par: this.coursePars[this.currentCourseIdx],
      players: this.players,
      numPlayers: this.numPlayers,
      currentPlayerIdx: this.currentPlayerIdx,
      strokes: this.strokes,
      scores: this.scores,
      playerFinished: this.playerFinished,
      cameraModeLabel: this.getCameraModeLabel(),
      crtEnabled: this.crtEnabled,
      muted: this.muted,
    });

    this._updateAimTrajectoryPreview(true, this._mousePullActive ? this.power : 0.45);
    this._updateGameplayCamera(dt, ball.position);
  }

  _updatePower(dt) {
    const ball = this.currentBall;
    if (!ball) {
      this.setState(STATE.AIM);
      return;
    }

    const steps = this.physics.update(dt);
    this.physicsTicks += steps;
    this._syncBallVisuals(this.physics.getInterpolationFactor());

    // Fine aim adjustments allowed while charging
    if (this.input.isDown('ArrowLeft') || this.input.isDown('KeyA')) {
      this.aimAngle += AIM_FINE_SPEED * dt;
    }
    if (this.input.isDown('ArrowRight') || this.input.isDown('KeyD')) {
      this.aimAngle -= AIM_FINE_SPEED * dt;
    }

    // Smooth arcade ping-pong power sweep (0.08 <-> 1.0)
    this.power += this._powerChargeDir * POWER_CHARGE_SPEED * dt;
    if (this.power >= 1.0) {
      this.power = 1.0;
      this._powerChargeDir = -1;
    } else if (this.power <= MIN_PUTT_POWER) {
      this.power = MIN_PUTT_POWER;
      this._powerChargeDir = 1;
    }

    this.hud.showPower(this.power, this.currentPlayerIdx);
    this._updateAimTrajectoryPreview(true, this.power);
    this._updateGameplayCamera(dt, ball.position);

    if (this.input.wasReleased('Space') || this.input.wasReleased('Enter')) {
      this._doPutt();
    }
  }

  _doPutt() {
    const ball = this.currentBall;
    if (!ball) return;

    const pi = this.currentPlayerIdx;
    const pwr = clamp(this.power, MIN_PUTT_POWER, 1.0);
    const dir = [Math.sin(this.aimAngle), 0, Math.cos(this.aimAngle)];

    this.ballLastSafePos[pi] = [...ball.position];
    ball.saveSafePosition(ball.position);
    this._holedPending = false;
    this._oobPending = false;

    putt(ball, dir, pwr);

    this.strokes[pi]++;
    this.hud.hidePower();
    this.hud.hideCenterCard();
    this.trajectoryLine.hide();

    this._playAudio('playPutt', pwr);
    this.particles.emitPutt(ball.position, dir, pwr, PLAYER_RGB[pi]);

    this.setState(STATE.BALL_MOVING);
  }

  _resetBallToSafePos(withPenalty = true) {
    const pi = this.currentPlayerIdx;
    const ball = this.balls[pi];
    if (!ball) return;

    const safe = ball.lastSafePosition || this.ballLastSafePos[pi] || [0, 0.02, 0];
    ball.reset(safe);

    if (withPenalty && this.strokes[pi] < MAX_STROKES) {
      this.strokes[pi]++;
    }

    this._playAudio('playOutOfBounds');
    this._turnBannerTimer = 1.25;
    this._turnBannerText = withPenalty ? 'OUT OF BOUNDS (+1 PENALTY)' : 'BALL RESET';
    this._syncBallVisuals(1.0);

    if (this.strokes[pi] >= MAX_STROKES) {
      this._handlePlayerFinishedHole(pi, false);
    } else {
      this._finishShotAndAdvanceTurn();
    }
  }

  _updateBallMoving(dt) {
    const ball = this.currentBall;
    if (!ball) {
      this.setState(STATE.AIM);
      return;
    }

    // Step 240Hz fixed-timestep physics world
    const steps = this.physics.update(dt);
    this.physicsTicks += steps;

    const alpha = this.physics.getInterpolationFactor();
    this._syncBallVisuals(alpha);
    const interpPos = toVec3(ball.getInterpolatedPosition(alpha));

    // Surface transition SFX & particles (sand / ice)
    const curSurf = String(ball.currentSurfaceType || 'grass').toLowerCase();
    if (ball.onSurface && curSurf !== this._prevRollSurface) {
      this._prevRollSurface = curSurf;
      if (curSurf === 'sand') {
        this._playAudio('playSand', 0.65);
        this.particles.emitSand(ball.position);
      } else if (curSurf === 'ice') {
        this._playAudio('playIce', 0.6);
      }
    }

    // Smoothly follow moving ball
    const vx = ball.velocity[0];
    const vz = ball.velocity[2];
    const hSpeed = Math.hypot(vx, vz);
    if (hSpeed > 0.3 && this.cameraMode === 0) {
      const moveAngle = Math.atan2(vx, vz);
      this.aimAngle = lerpAngle(this.aimAngle, moveAngle, 2.2 * dt);
    }
    this._updateGameplayCamera(dt, interpPos);

    this.hud.updateGameplayHUD({
      courseIdx: this.currentCourseIdx,
      courseName: this.course.name,
      par: this.coursePars[this.currentCourseIdx],
      players: this.players,
      numPlayers: this.numPlayers,
      currentPlayerIdx: this.currentPlayerIdx,
      strokes: this.strokes,
      scores: this.scores,
      playerFinished: this.playerFinished,
      cameraModeLabel: this.getCameraModeLabel(),
      crtEnabled: this.crtEnabled,
      muted: this.muted,
    });

    // 1. Cup Sink Check
    if (this._holedPending || ball.inHole || this.physics.isBallInHole(ball)) {
      this._holedPending = false;
      this._handlePlayerFinishedHole(this.currentPlayerIdx, true);
      return;
    }

    // 2. Out-of-Bounds Check
    if (this._oobPending || this.physics.consumeOutOfBounds(ball)) {
      this._oobPending = false;
      this._resetBallToSafePos(true);
      return;
    }

    // 3. Ball Settled Check
    if (!ball.isMoving() && this.stateTime > 0.2) {
      ball.velocity = [0, 0, 0];
      const pi = this.currentPlayerIdx;
      if (this.strokes[pi] >= MAX_STROKES) {
        this._handlePlayerFinishedHole(pi, false);
      } else {
        this._finishShotAndAdvanceTurn();
      }
    }
  }

  _finishShotAndAdvanceTurn() {
    if (this.numPlayers === 2) {
      const otherIdx = (this.currentPlayerIdx + 1) % 2;
      if (!this.playerFinished[otherIdx]) {
        this._beginPlayerTurn(otherIdx, true);
        return;
      }
    }
    this._beginPlayerTurn(this.currentPlayerIdx, false);
  }

  _handlePlayerFinishedHole(playerIdx, sunkInCup) {
    const finalStrokes = clamp(this.strokes[playerIdx], 1, MAX_STROKES);
    this.strokes[playerIdx] = finalStrokes;
    this.scores[playerIdx][this.currentCourseIdx] = finalStrokes;
    this.playerFinished[playerIdx] = true;
    this.lastCompletedPlayerIdx = playerIdx;

    const par = this.coursePars[this.currentCourseIdx] || 3;
    const cupPos = this.holeObj ? this.holeObj.position : this.balls[playerIdx].position;

    if (sunkInCup) {
      this._playAudio('playHoleSink', finalStrokes, par);
      this.particles.emitHoleSink(cupPos, PLAYER_RGB[playerIdx]);
    } else {
      this._playAudio('playOutOfBounds');
    }

    this._syncBallVisuals(1.0);

    const allFinished = this.playerFinished.slice(0, this.numPlayers).every(Boolean);
    if (allFinished) {
      this.setState(STATE.HOLE_COMPLETE);
    } else {
      this.setState(STATE.PLAYER_HOLED);
    }
  }

  _updatePlayerHoled(dt) {
    const pi = this.lastCompletedPlayerIdx;
    const strokes = this.scores[pi][this.currentCourseIdx];
    const par = this.coursePars[this.currentCourseIdx] || 3;
    const label = parLabel(strokes, par);

    if (this.holeObj) {
      this._updateGameplayCamera(dt, this.holeObj.position);
    }

    this.hud.showCenterCard(
      `${this.players[pi].name} HOLED OUT!`,
      label,
      `${strokes} ${strokes === 1 ? 'STROKE' : 'STROKES'}  ·  NEXT UP: ${this.players[(pi + 1) % 2].name}`,
      PLAYER_HEX[pi]
    );

    if (
      this.stateTime >= 1.5 ||
      this.input.wasPressed('Space') ||
      this.input.wasPressed('Enter')
    ) {
      this.hud.hideCenterCard();
      const nextIdx = (pi + 1) % this.numPlayers;
      this._beginPlayerTurn(nextIdx, true);
    }
  }

  _updateHoleComplete(dt) {
    const pi = this.lastCompletedPlayerIdx;
    const strokes = this.scores[pi][this.currentCourseIdx];
    const par = this.coursePars[this.currentCourseIdx] || 3;
    const label = parLabel(strokes, par);

    if (this.holeObj) {
      this._updateGameplayCamera(dt, this.holeObj.position);
    }

    const summary = this.numPlayers === 2
      ? `${this.players[0].name}: ${this.scores[0][this.currentCourseIdx]}  ·  ${this.players[1].name}: ${this.scores[1][this.currentCourseIdx]}`
      : `${strokes} ${strokes === 1 ? 'STROKE' : 'STROKES'} (PAR ${par})`;

    this.hud.showCenterCard(
      `HOLE ${this.currentCourseIdx + 1} COMPLETE`,
      label,
      summary,
      strokes <= par ? COLORS.CYAN : COLORS.ORANGE
    );

    if (
      this.stateTime >= HOLE_COMPLETE_DUR ||
      this.input.wasPressed('Space') ||
      this.input.wasPressed('Enter')
    ) {
      this.hud.hideAll();
      this._openBetweenHoleScorecard();
    }
  }

  _openBetweenHoleScorecard() {
    this.setState(STATE.SCORECARD);
    this.hud.showScorecardModal({
      players: this.players,
      numPlayers: this.numPlayers,
      scores: this.scores,
      pars: this.coursePars,
      currentCourseIdx: this.currentCourseIdx,
      isLivePeek: false,
      onContinue: () => this._advanceFromScorecard(),
    });
  }

  _advanceFromScorecard() {
    this._playAudio('playUIClick');
    this.hud.hideScorecardModal();

    if (this.currentCourseIdx + 1 >= TOTAL_COURSES) {
      this._enterVictory();
    } else {
      this.currentCourseIdx++;
      this._loadCourse(this.currentCourseIdx, false);
      this._playAudio('playTransition');
      this.setState(STATE.COURSE_INTRO);
    }
  }

  _updateScorecard() {
    const hole = this.holeObj ? this.holeObj.position : [0, 0, -2.5];
    this.camera.orbit(hole, this.time * 0.35, 0.52, 2.3);

    if (this.input.wasPressed('Space') || this.input.wasPressed('Enter')) {
      this._advanceFromScorecard();
    }
  }

  _enterVictory() {
    this.setState(STATE.VICTORY);
    this._playAudio('playVictory');
    if (this.holeObj) {
      this.particles.emitHoleSink(this.holeObj.position, PLAYER_RGB[0]);
      this.particles.emitHoleSink(this.holeObj.position, PLAYER_RGB[1]);
    }

    this.hud.showVictoryPodium({
      players: this.players,
      numPlayers: this.numPlayers,
      scores: this.scores,
      pars: this.coursePars,
      onPlayAgain: () => {
        this._playAudio('playUIClick');
        this.startMatch(this.numPlayers, 0, false);
      },
      onMainMenu: () => {
        this._playAudio('playUIClick');
        this._returnToMainLobby();
      },
    });
  }

  _updateVictory() {
    this.camera.orbit([0, 0.2, -2.0], this.time * 0.4, 0.48, 3.6);

    if (this.stateTime > 0.6 && (this.input.wasPressed('Space') || this.input.wasPressed('Enter'))) {
      this._playAudio('playUIClick');
      this.startMatch(this.numPlayers, 0, false);
    }
  }

  // ── Pause Menu Handlers ────────────────────────────────────────────────────
  _enterPause() {
    if (this.state === STATE.POWER) {
      this.prevState = STATE.AIM;
      this.power = 0;
      this._powerChargeDir = 1;
      this.hud.hidePower();
    } else {
      this.prevState = this.state;
    }
    this.setState(STATE.PAUSED);
    this._playAudio('playUIClick');

    this.hud.showPauseModal({
      courseList: this.courseCatalog,
      currentCourseIdx: this.currentCourseIdx,
      audioManager: this.audio,
      crtEnabled: this.crtEnabled,
      onResume: () => this._resumeFromPause(),
      onRestartHole: () => {
        this._playAudio('playUIClick');
        this.hud.hidePauseModal();
        this._loadCourse(this.currentCourseIdx, false);
        this._beginPlayerTurn(0, true);
      },
      onJumpCourse: (idx) => {
        this._playAudio('playUIClick');
        this.jumpToCourse(idx, false);
      },
      onQuit: () => {
        this._playAudio('playUIClick');
        this._returnToMainLobby();
      },
    });
  }

  _resumeFromPause() {
    this._playAudio('playUIClick');
    this.hud.hidePauseModal();
    this.state = this.prevState || STATE.AIM;
    this.prevState = null;
  }

  _returnToMainLobby() {
    this.hud.hideAll();
    this.scores = [[], []];
    this.currentCourseIdx = this.selectedStartCourse;
    this._loadCourse(this.selectedStartCourse, true);
    this.setState(STATE.TITLE);
    this._refreshTitleLobby();
  }

  // ── Render & RequestAnimationFrame Loop ────────────────────────────────────
  render(dt) {
    this.renderer.render(this.scene, this.camera, dt);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrameTimestamp = performance.now();

    const frame = (now) => {
      if (!this.running) return;
      let dt = (now - this.lastFrameTimestamp) / 1000;
      this.lastFrameTimestamp = now;
      if (!(dt > 0)) dt = 1 / 60;
      if (dt > DT_CAP) dt = DT_CAP;

      this.update(dt);
      this.render(this.state === STATE.PAUSED ? 0 : dt);
      this.input.endFrame();
      requestAnimationFrame(frame);
    };

    requestAnimationFrame(frame);
  }

  stop() {
    this.running = false;
    this.input.destroy();
    this.hud.destroy();
    this.renderer.disposeSceneGPU(this.scene);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointerdown', this._onFirstGesture);
    window.removeEventListener('keydown', this._onFirstGesture);
  }
}

export function initGame(canvasOrId = 'game-canvas') {
  const canvas = typeof canvasOrId === 'string'
    ? document.getElementById(canvasOrId)
    : canvasOrId;
  if (!canvas) {
    throw new Error(`NeonPutt84: canvas '${canvasOrId}' not found`);
  }
  const game = new NeonPuttGame(canvas);
  if (typeof window !== 'undefined') {
    window.__NEONPUTT__ = game;
  }
  game.start();
  return game;
}

export default NeonPuttGame;
