// Deterministic screenshot replays: the cover pilot plays a real wave, the breach scene runs until
// the actual hull-loss event, and the title scene advances a harmless real wave beneath its panel.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;

function pilotTick(world, fire, towardCenter = false) {
  const state = world.state;
  const s = state.skiff;
  let scrap = null;
  let scrapDistance = Infinity;
  for (const shard of state.scrap) {
    if (!shard.active) continue;
    const d = Math.hypot(shard.x - s.x, shard.y - s.y);
    if (d < scrapDistance) { scrap = shard; scrapDistance = d; }
  }
  let threat = null;
  let threatDistance = Infinity;
  for (const enemy of [...state.mine, ...state.drone]) {
    if (!enemy.active) continue;
    const d = Math.hypot(enemy.x - s.x, enemy.y - s.y);
    if (d < threatDistance) { threat = enemy; threatDistance = d; }
  }
  let thrustX = 0;
  let thrustY = 0;
  if (towardCenter) {
    const dx = FIELD.width / 2 - s.x;
    const dy = FIELD.height / 2 - s.y;
    const length = Math.hypot(dx, dy) || 1;
    thrustX = dx / length;
    thrustY = dy / length;
  } else if (scrap !== null) {
    const retreat = threat !== null && threatDistance < 112;
    const dx = retreat ? s.x - threat.x : scrap.x - s.x;
    const dy = retreat ? s.y - threat.y : scrap.y - s.y;
    const length = Math.hypot(dx, dy) || 1;
    thrustX = dx / length;
    thrustY = dy / length;
  }
  if (threat !== null) state.aimAngle = Math.atan2(threat.y - s.y, threat.x - s.x);
  return world.step(STEP, { thrustX, thrustY, fire }, false);
}

/**
 * Let a quiet pilot run into the real wave until the world reports its hull breach.
 */
function stageEnd(world) {
  world.reset();
  for (let tick = 0; tick < 4.5 / STEP && world.state.hulls > 0; tick += 1) pilotTick(world, true);
  const maximumTicks = 18000;
  for (let tick = 0; tick < maximumTicks && world.state.hulls > 0; tick += 1) {
    const events = world.step(STEP, { thrustX: 0, thrustY: 0, fire: false }, false);
    if (events & EVENT_OVER) break;
  }
  return { screen: SCREEN_OVER, camera: { time: world.state.elapsed, best: 12040, shake: 0 } };
}

function stageCover(world) {
  world.reset();
  const duration = 8.5;
  for (let tick = 0; tick < duration / STEP; tick += 1) {
    pilotTick(world, true);
    if (world.state.hulls <= 0) break;
  }
  for (let tick = 0; tick < 0.9 / STEP && world.state.hulls > 0; tick += 1) pilotTick(world, true, true);
  return { screen: SCREEN_PLAY, camera: { time: world.state.elapsed, best: 12040, shake: 0 } };
}

/**
 * Run the selected seeded scene and return the screen and camera details the renderer needs.
 */
export function stageShot(name, world) {
  if (name === 'play') return stageCover(world);
  if (name === 'end') return stageEnd(world);
  return stageStart(world);
}

function stageStart(world) {
  world.reset();
  for (let t = 0; t < START_SECONDS; t += STEP) {
    world.state.aimAngle = -Math.PI / 2;
    world.step(STEP, { thrustX: 0, thrustY: 0, fire: false }, true);
  }
  // A believable best to show on the title card.
  return { screen: SCREEN_TITLE, camera: { time: 2.4, best: 12040, shake: 0 } };
}
