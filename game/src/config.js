// HULLBREAK: Drift Salvage — every tuning number, wave schedule and colour in one place.
// The playfield is a fixed 1280x720 logical area (one flat top-down plane seen from above),
// scaled to the window by the renderer, so no rule depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Hulls (lives) at the start of a run. */
export const HULLS = 3;

/** The skiff the player flies. */
export const SKIFF = {
  radius: 17,
  accel: 1850,
  drag: 4.2,
  maxSpeed: 430,
  turnRate: 9.5,
};

/** Tractor pulse: a short forward cone that scoops scrap and shreds mines and drones. */
export const PULSE = {
  cooldown: 0.26,
  life: 0.12,
  reach: 132,
  halfAngle: 0.85,
  damage: 1,
};

/** Drifting salvage (score shards). Collect them; chaining within the combo window multiplies the pay. */
export const SCRAP = {
  radius: 10,
  drift: 34,
  points: 25,
  comboWindow: 2.4,
  maxMultiplier: 8,
};

/** Mines: drift slowly, and arm a lethal blast if the skiff hugs them too long. */
export const MINE = {
  radius: 15,
  drift: 22,
  armSeconds: 1.1,
  blastRadius: 58,
  hullDamage: 1,
};

/** Drones: hunt the skiff, take a few hits, and burst into shrapnel when destroyed. */
export const DRONE = {
  radius: 16,
  speed: 84,
  speedPerWave: 7,
  hull: 3,
  contactDamage: 1,
  shrapnel: 5,
};

/** Each cleared wave pays a bonus and shortens the breathing space before the next spawns. */
export const WAVE = {
  clearBonus: 120,
  clearBonusPerWave: 45,
  spawnDelay: 0.9,
  spawnDelayFloor: 0.26,
  spawnDelayStep: 0.035,
};

export const PALETTE = {
  void: '#0a1026',
  voidFar: '#1a2650',
  haze: '#233462',
  star1: '#8fb2ff',
  star2: '#d7e3ff',
  star3: '#7f9ad8',
  dust: '#3a4a7a',
  skiff: '#7dffd4',
  skiffCore: '#f4fffb',
  skiffTrail: '#2fd6ac',
  pulse: '#9ef7ff',
  scrap: '#ffd166',
  scrapCore: '#fff6d6',
  mine: '#ff5d6c',
  mineCore: '#ffd0d4',
  drone: '#c792ff',
  droneCore: '#f2e2ff',
  shrapnel: '#ff9b57',
  text: '#eaf0ff',
  muted: '#8e9bc6',
  good: '#7dffd4',
  warn: '#ffd166',
  bad: '#ff5d6c',
  panel: 'rgba(10, 16, 34, 0.86)',
  panelEdge: '#2b3d72',
};

export const FONT = 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

/** Where the best salvage total is kept between visits (this browser only). */
export const BEST_KEY = 'hullbreak.best';

/** Wave composition: the number of each enemy type and the scrap swarm released, by wave index (1-based). */
export function wavePlan(wave) {
  return {
    mines: 2 + Math.floor(wave * 0.9),
    drones: Math.max(1, wave - 2),
    scrap: 5 + Math.floor(wave * 1.4),
  };
}
