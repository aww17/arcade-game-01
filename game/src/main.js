// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one) and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the drift pattern. ?shot=start|play|end (with &seed=N) stages that scene via an
// autopilot that plays the real rules forward, paints it twice, and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FIRE, EVENT_HIT, EVENT_OVER, EVENT_SCRAP, EVENT_WAVE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();
const world = createWorld(createRandom(seed));
renderer.seedStars(createRandom((seed ^ 0x9e3779b9) >>> 0));

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}



function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.camera);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toWorld);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let acc = 0;
  let last = performance.now();
  let hudTime = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    acc = 0;
    screen = SCREEN_PLAY;
    audio.start();
    announce(`Launch. ${world.state.hulls} hulls.`);
  }

  function beginOver() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    audio.over();
    announce(`Hull breach. Salvage ${world.state.score}. Wave ${world.state.wave}. Best ${best}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Paused.'); }
      else if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Playing.'); }
    }
  }

  // The tractor pulse points at the mouse, or (keyboard-only) where the skiff is thrusting.
  function aimFromInput(input) {
    const s = world.state.skiff;
    const p = input.pointer;
    if (p.seen) {
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      if (dx * dx + dy * dy > 49) return Math.atan2(dy, dx);
    }
    const th = input.thrust();
    if (th.x !== 0 || th.y !== 0) return Math.atan2(th.y, th.x);
    return world.state.aimAngle;
  }

  function handleEvents(events) {
    if (events & EVENT_FIRE) audio.pulse();
    if (events & EVENT_SCRAP) audio.pickup();
    if (events & EVENT_WAVE) {
      audio.wave();
      announce(`Wave ${world.state.wave}.`);
    }
    if (events & EVENT_HIT) {
      audio.hit();
      if (!(events & EVENT_OVER)) announce(`Hull hit. ${world.state.hulls} left.`);
    }
    if (events & EVENT_OVER) beginOver();
  }

  function step() {
    const intent = {
      thrustX: input.thrust().x,
      thrustY: input.thrust().y,
      fire: input.pointerFiring(),
    };
    world.state.aimAngle = aimFromInput(input);
    const events = world.step(STEP, intent, false);
    if (events & (EVENT_FIRE | EVENT_SCRAP | EVENT_WAVE | EVENT_HIT | EVENT_OVER)) handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    acc += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions(input.takeActions());
    if (screen === SCREEN_PLAY) {
      let guard = 0;
      while (acc >= STEP && screen === SCREEN_PLAY && guard < 8) {
        step();
        acc -= STEP;
        guard += 1;
      }
    } else acc = 0;
    hudTime = now / 1000;
    window.__screen = screen;
    renderer.draw(world.state, screen, { time: hudTime, best, shake: world.state.shake });
  }

  announce('HULLBREAK. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// A tiny read-only probe for local verification and the deterministic screenshot harness.
window.__hullbreakInfo = () => {
  const s = world.state;
  return {
    screen: shot ? 'shot:' + shot : window.__screen || 'live',
    score: s.score,
    hulls: s.hulls,
    wave: s.wave,
    multiplier: s.multiplier,
    combo: s.combo,
    pulseActive: s.skiff.pulse > 0,
    activeScrap: s.scrap.filter((c) => c.active).length,
    activeMines: s.mine.filter((c) => c.active).length,
    activeDrones: s.drone.filter((c) => c.active).length,
    skiff: { x: Math.round(s.skiff.x), y: Math.round(s.skiff.y) },
    ready: !!window.__shotReady,
  };
};

window.__hullbreakEntities = () => {
  const s = world.state;
  const pos = (list) => list.filter((o) => o.active).map((o) => ({ x: Math.round(o.x), y: Math.round(o.y) }));
  return { scrap: pos(s.scrap), mines: pos(s.mine), drones: pos(s.drone), shots: pos(s.shot) };
};

// A reference to the live world for local tests and the screenshot harness (driven in the page).
window.__hullbreakWorld = world;
