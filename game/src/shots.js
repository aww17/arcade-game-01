// The screenshot scenes behind ?shot=start|play|end, all real renders of this game's own code and
// entities. The cover and the breach frame are composed tableaus built from the real pooled scrap,
// mines, drones and pulses and then advanced one real step so drift and aim are the game's own; the
// start frame plays the real rules forward harmlessly behind the title card; and the same seed
// always gives the same frame.
import { FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
/**
 * Compose the cover: a real mid-run frame built from the game's own entities, placed so a player
 * reads the whole loop at a glance — scrap to scoop dead ahead, a mine arming off the port bow, a
 * drone bearing down from starboard, the skiff mid-stride with the tractor pulse live. Every item is
 * a real pooled object; one real step is run after placing so drift and aim are the game's own.
 */
/**
 * Compose the game-over frame: the field still crawling with the wave that finished the run, the
 * HUD reading zero hulls, and the final ledger on the breach panel. Real pooled entities, real
 * renderer; only the ledger is set, as a run that ended here would have banked.
 */
function stageEnd(world, seed) {
  const rnd = createRandom((seed * 40503 + 7919) >>> 0);
  world.reset();
  const s = world.state.skiff;
  s.x = FIELD.width * 0.58;
  s.y = FIELD.height * 0.46;
  s.vx = 0;
  s.vy = 0;
  s.angle = 0.6;
  s.invuln = 0;
  const spots = [
    ['scrap', 0.22, 0.24], ['scrap', 0.40, 0.16], ['scrap', 0.74, 0.20], ['scrap', 0.82, 0.52],
    ['scrap', 0.30, 0.74], ['scrap', 0.62, 0.80], ['scrap', 0.48, 0.40], ['scrap', 0.70, 0.68],
    ['mine', 0.34, 0.42], ['mine', 0.52, 0.30], ['mine', 0.66, 0.58], ['mine', 0.18, 0.60],
    ['drone', 0.44, 0.62], ['drone', 0.78, 0.34], ['drone', 0.26, 0.34],
  ];
  for (const [kind, fx, fy] of spots) {
    world.place(kind, FIELD.width * fx, FIELD.height * fy, (rnd() - 0.5) * 60, (rnd() - 0.5) * 60);
  }
  world.place('shot', s.x + 30, s.y, 700, 0);
  world.state.score = 3165;
  world.state.hulls = 0;
  world.state.wave = 6;
  world.state.combo = 0;
  world.state.multiplier = 1;
  world.state.comboTimer = 0;
  world.state.banner = 0;
  world.state.shake = 0;
  world.step(STEP, { thrustX: 0, thrustY: 0, fire: false }, true);
  return { screen: SCREEN_OVER, camera: { time: 9.0, best: 12040, shake: 0 } };
}

function stageCover(world, seed) {
  const rnd = createRandom((seed * 2654435761) >>> 0);
  world.reset();
  const s = world.state.skiff;
  s.x = FIELD.width * 0.46;
  s.y = FIELD.height * 0.54;
  s.vx = 190;
  s.vy = -60;
  s.angle = -0.35;

  // A loose arc of scrap the skiff is about to sweep through.
  const arc = [
    [0.60, 0.42], [0.66, 0.52], [0.62, 0.63], [0.55, 0.68], [0.49, 0.60], [0.72, 0.44],
  ];
  for (const [fx, fy] of arc) {
    world.place('scrap', FIELD.width * fx, FIELD.height * fy, (rnd() - 0.5) * 40, (rnd() - 0.5) * 40);
  }
  // A mine arming just ahead-left, and one lurking low right.
  world.place('mine', s.x + 120, s.y - 70, -30, 22);
  world.place('mine', s.x + 250, s.y + 150, -20, -18);
  world.state.mine.forEach((m) => { if (m.active && Math.abs(m.x - (s.x + 120)) < 1) m.arm = 0.55; });
  // A drone closing from starboard, a wingman up the field.
  world.place('drone', s.x + 260, s.y + 30, -60, 0);
  world.place('drone', s.x - 120, s.y - 230, 0, 30);
  // A pulse burst already in flight.
  world.place('shot', s.x + 34, s.y - 14, 900, -120);

  // A believable mid-run ledger for the HUD.
  world.state.score = 4380;
  world.state.hulls = 2;
  world.state.wave = 4;
  world.state.combo = 9;
  world.state.multiplier = 4;
  world.state.comboTimer = 1.7;
  world.state.banner = 0;
  s.invuln = 0;
  s.pulse = 0.06;
  s.boost = 0.8;
  world.state.aimAngle = Math.atan2(-70, 140);

  // One real step so the pulse has travelled a little and the drift reads.
  world.step(STEP, { thrustX: -0.2, thrustY: -0.1, fire: false }, false);

  return { screen: SCREEN_PLAY, camera: { time: 6.2, best: 12040, shake: 0 } };
}

/**
 * Advance `world` through one of the named scenes and return the screen to draw over it and the
 * camera details the renderer needs (elapsed time, the best-score to show, remaining shake).
 */
export function stageShot(name, world, seed) {
  if (name === 'play') return stageCover(world, seed);
  if (name === 'end') return stageEnd(world, seed);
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
