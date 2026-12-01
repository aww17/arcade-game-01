// The game's rules and state: the salvage skiff, drifting scrap, armed mines, hunting drones,
// spawning, collisions, the combo chain, score, hulls and wave progression. step() advances one
// fixed tick and reports events as bit flags. No drawing, no browser, no allocation after boot.
import { DRONE, FIELD, HULLS, MINE, PULSE, SCRAP, SKIFF, STEP, WAVE, wavePlan } from './config.js';

export const EVENT_FIRE = 1;
export const EVENT_SCRAP = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_WAVE = 16;

const POOL = { scrap: 160, mine: 48, drone: 24, shot: 48, spark: 160, shrapnel: 48 };
const WALL = 28;

function take(pool) {
  for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
  return null;
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function lerp(a, b, t) {
  return a + (b - a) * (t > 1 ? 1 : t);
}

export function createWorld(random) {
  const scrap = [];
  const mine = [];
  const drone = [];
  const shot = [];
  const spark = [];
  const shrapnel = [];
  for (let i = 0; i < POOL.scrap; i += 1) scrap.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: SCRAP.radius, spin: 0, age: 0 });
  for (let i = 0; i < POOL.mine; i += 1) mine.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: MINE.radius, arm: 0, phase: 0 });
  for (let i = 0; i < POOL.drone; i += 1) drone.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: DRONE.radius, hp: DRONE.hull, wob: 0 });
  for (let i = 0; i < POOL.shot; i += 1) shot.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, r: 7 });
  for (let i = 0; i < POOL.spark; i += 1) spark.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, r: 2, tone: 0 });
  for (let i = 0; i < POOL.shrapnel; i += 1) shrapnel.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, r: 4 });

  const skiff = { x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0, angle: -Math.PI / 2, invuln: 0, pulse: 0, boost: 0, radius: SKIFF.radius };

  const state = {
    skiff,
    scrap,
    mine,
    drone,
    shot,
    spark,
    shrapnel,
    score: 0,
    hulls: HULLS,
    wave: 1,
    combo: 0,
    comboTimer: 0,
    multiplier: 1,
    elapsed: 0,
    shake: 0,
    banner: 0,
    bannerText: '',
  };

  const queue = { spawns: [], delay: 0, total: 0, cleared: 0 };
  function clearAll() {
    for (const pool of [scrap, mine, drone, shot, spark, shrapnel]) {
      for (let i = 0; i < pool.length; i += 1) pool[i].active = false;
    }
  }

  function reset() {
    clearAll();
    skiff.x = FIELD.width / 2;
    skiff.y = FIELD.height / 2;
    skiff.vx = 0;
    skiff.vy = 0;
    skiff.angle = -Math.PI / 2;
    skiff.invuln = 1.4;
    skiff.pulse = 0;
    state.score = 0;
    state.hulls = HULLS;
    state.wave = 1;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.elapsed = 0;
    state.shake = 0;
    state.banner = 0;
    state.bannerText = '';
    queue.spawns.length = 0;
    queue.delay = 0.6;
    queue.total = 0;
    queue.cleared = 0;
    startWave(1);
  }

  // ---- spawning ---------------------------------------------------------

  const EDGE = 34;

  function spawnAtEdge(kind) {
    const speed = kind === 'drone' ? DRONE.speed : kind === 'mine' ? MINE.drift : 0;
    const edge = Math.floor(random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) { x = EDGE + random() * (FIELD.width - EDGE * 2); y = -24; }
    else if (edge === 1) { x = FIELD.width + 24; y = EDGE + random() * (FIELD.height - EDGE * 2); }
    else if (edge === 2) { x = EDGE + random() * (FIELD.width - EDGE * 2); y = FIELD.height + 24; }
    else { x = -24; y = EDGE + random() * (FIELD.height - EDGE * 2); }
    // Head inward, toward the middle, with a little scatter.
    const tx = FIELD.width * (0.25 + random() * 0.5);
    const ty = FIELD.height * (0.25 + random() * 0.5);
    const len = Math.hypot(tx - x, ty - y) || 1;
    const vx = ((tx - x) / len) * speed;
    const vy = ((ty - y) / len) * speed;
    if (kind === 'mine') {
      const m = take(mine);
      if (m !== null) Object.assign(m, { active: true, x, y, vx, vy, r: MINE.radius, arm: 0, phase: random() * 6.28 });
      return;
    }
    if (kind === 'drone') {
      const d = take(drone);
      if (d !== null) Object.assign(d, { active: true, x, y, vx, vy, r: DRONE.radius, hp: DRONE.hull, wob: random() * 6.28 });
      return;
    }
    const s = take(scrap);
    if (s !== null) {
      const ang = random() * Math.PI * 2;
      const sp = SCRAP.drift * (0.4 + random() * 0.8);
      Object.assign(s, { active: true, x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: SCRAP.radius, spin: random() * 6.28, age: 0 });
    }
  }

  function startWave(wave) {
    state.wave = wave;
    state.banner = 2.1;
    state.bannerText = wave === 1 ? 'SALVAGE RUN' : `WAVE ${wave}`;
    const plan = wavePlan(wave);
    queue.spawns.length = 0;
    for (let i = 0; i < plan.scrap; i += 1) queue.spawns.push('scrap');
    for (let i = 0; i < plan.mines; i += 1) queue.spawns.push('mine');
    for (let i = 0; i < plan.drones; i += 1) queue.spawns.push('drone');
    // Shuffle so the wave leans in readably rather than arriving in blocks.
    for (let i = queue.spawns.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const t = queue.spawns[i];
      queue.spawns[i] = queue.spawns[j];
      queue.spawns[j] = t;
    }
    queue.total = queue.spawns.length;
    queue.cleared = 0;
    queue.delay = 0.7;
    // Seed the opening handful so a wave reads at once: scrap, a mine, and a drone from wave 1.
    spawnAtEdge('scrap');
    spawnAtEdge('scrap');
    spawnAtEdge('mine');
    if (wave >= 1) spawnAtEdge('drone');
  }


  function burst(x, y, count, speed, tone) {
    for (let i = 0; i < count; i += 1) {
      const s = take(spark);
      if (s === null) return;
      const a = random() * Math.PI * 2;
      const v = speed * (0.35 + random() * 0.65);
      s.active = true;
      s.x = x; s.y = y;
      s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v;
      s.life = 0.3 + random() * 0.35;
      s.r = 1.4 + random() * 2.2;
      s.tone = tone;
    }
  }

  function shrapnelBurst(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      const p = take(shrapnel);
      if (p === null) return;
      const a = random() * Math.PI * 2;
      const v = 150 + random() * 150;
      p.active = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.life = 1.1;
      p.r = 4;
    }
  }

  function hurtSkiff(events) {
    if (skiff.invuln > 0) return events;
    state.hulls -= 1;
    skiff.invuln = 1.6;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.shake = 0.5;
    burst(skiff.x, skiff.y, 26, 300, 2);
    events |= EVENT_HIT;
    if (state.hulls <= 0) events |= EVENT_OVER;
    return events;
  }

  function firePulse() {
    const p = take(shot);
    if (p === null) return;
    const s = state.skiff;
    const a = state.aimAngle;
    const r = PULSE.reach * 0.42;
    p.active = true;
    p.x = s.x + Math.cos(a) * r;
    p.y = s.y + Math.sin(a) * r;
    p.vx = Math.cos(a) * PULSE.reach;
    p.vy = Math.sin(a) * PULSE.reach;
    p.life = PULSE.life;
    p.r = 7;
    skiff.pulse = PULSE.cooldown;
    skiff.angle = a;
  }

  function inPulse(px, py) {
    const s = state.skiff;
    const dx = px - s.x;
    const dy = py - s.y;
    const d = Math.hypot(dx, dy);
    if (d > PULSE.reach) return false;
    const a = state.aimAngle;
    const dot = (dx * Math.cos(a) + dy * Math.sin(a)) / (d || 1);
    return dot > Math.cos(PULSE.halfAngle);
  }

  function step(dt, intent, harmless) {
    let events = 0;
    state.elapsed += dt;
    state.shake = Math.max(0, state.shake - dt);
    if (state.banner > 0) state.banner = Math.max(0, state.banner - dt);
    const s = state.skiff;
    s.vx += intent.thrustX * SKIFF.accel * dt;
    s.vy += intent.thrustY * SKIFF.accel * dt;
    const drag = Math.max(0, 1 - SKIFF.drag * dt);
    s.vx *= drag;
    s.vy *= drag;
    const sp = Math.hypot(s.vx, s.vy);
    if (sp > SKIFF.maxSpeed) {
      s.vx = (s.vx / sp) * SKIFF.maxSpeed;
      s.vy = (s.vy / sp) * SKIFF.maxSpeed;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.x < WALL) { s.x = WALL; s.vx = 0; }
    if (s.x > FIELD.width - WALL) { s.x = FIELD.width - WALL; s.vx = 0; }
    if (s.y < WALL) { s.y = WALL; s.vy = 0; }
    if (s.y > FIELD.height - WALL) { s.y = FIELD.height - WALL; s.vy = 0; }
    const thrusting = intent.thrustX !== 0 || intent.thrustY !== 0;
    s.boost = thrusting ? Math.min(1, s.boost + dt * 8) : Math.max(0, s.boost - dt * 6);
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
    if (s.pulse > 0) s.pulse = Math.max(0, s.pulse - dt);
    if (state.comboTimer > 0) {
      state.comboTimer = Math.max(0, state.comboTimer - dt);
      if (state.comboTimer === 0) state.multiplier = 1;
    }
    if (!harmless && intent.fire && s.pulse <= 0) {
      firePulse();
      events |= EVENT_FIRE;
    }

    // Trace the skiff: a short noisy wake so it reads as moving through the field.
    if ((s.vx * s.vx + s.vy * s.vy) > 9000 && random() < 0.6) {
      const t = take(spark);
      if (t !== null) {
        t.active = true; t.x = s.x; t.y = s.y;
        t.vx = -s.vx * 0.12 + (random() - 0.5) * 40;
        t.vy = -s.vy * 0.12 + (random() - 0.5) * 40;
        t.life = 0.22; t.r = 2.4; t.tone = 1;
      }
    }

    // Pulses: short-lived, killing mines and drones inside their cone.
    for (let i = 0; i < shot.length; i += 1) {
      const p = shot[i];
      if (!p.active) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) { p.active = false; continue; }
      for (let j = 0; j < mine.length; j += 1) {
        const m = mine[j];
        if (!m.active) continue;
        if (dist2(p.x, p.y, m.x, m.y) < (p.r + m.r) * (p.r + m.r)) {
          m.active = false; p.active = false;
          burst(m.x, m.y, 10, 220, 2);
          if (!harmless) addScore(SCRAP.points * 2);
          break;
        }
      }
      if (!p.active) continue;
      for (let j = 0; j < drone.length; j += 1) {
        const d = drone[j];
        if (!d.active) continue;
        if (dist2(p.x, p.y, d.x, d.y) < (p.r + d.r) * (p.r + d.r)) {
          d.hp -= 1;
          p.active = false;
          burst(d.x, d.y, 6, 180, 1);
          if (d.hp <= 0) {
            d.active = false;
            addScore(SCRAP.points * 3);
            if (!harmless) shrapnelBurst(d.x, d.y, DRONE.shrapnel);
            burst(d.x, d.y, 14, 260, 2);
          }
          break;
        }
      }
    }

    // Scrap: drift, age, and get scooped when the skiff touches it.
    for (let i = 0; i < scrap.length; i += 1) {
      const c = scrap[i];
      if (!c.active) continue;
      c.age += dt;
      c.spin += dt * 3;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < c.r || c.x > FIELD.width - c.r) { c.vx *= -1; c.x = Math.max(c.r, Math.min(FIELD.width - c.r, c.x)); }
      if (c.y < c.r || c.y > FIELD.height - c.r) { c.vy *= -1; c.y = Math.max(c.r, Math.min(FIELD.height - c.r, c.y)); }
      const rr = c.r + s.radius;
      if (!harmless && dist2(c.x, c.y, s.x, s.y) < rr * rr) {
        c.active = false;
        state.combo += 1;
        state.multiplier = Math.min(SCRAP.maxMultiplier, 1 + Math.floor(state.combo / 3));
        state.comboTimer = SCRAP.comboWindow;
        if (!harmless) addScore(SCRAP.points);
        burst(c.x, c.y, 8, 150, 0);
        events |= EVENT_SCRAP;
      }
    }

    // Mines: drift toward the skiff slowly; the timer counts down while it is close.
    for (let i = 0; i < mine.length; i += 1) {
      const m = mine[i];
      if (!m.active) continue;
      m.phase += dt;
      const dx = s.x - m.x;
      const dy = s.y - m.y;
      const d = Math.hypot(dx, dy) || 1;
      const pull = 4.5 / d;
      m.vx = m.vx * (1 - dt) + dx * pull * dt;
      m.vy = m.vy * (1 - dt) + dy * pull * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const close = d < MINE.blastRadius + 10;
      m.arm = close ? m.arm + dt : Math.max(0, m.arm - dt * 2);
      // A pulse kills mines; contact with the housing hurts the skiff.
      const touching = d < m.r + s.radius;
      if (!harmless && touching) {
        m.active = false;
        burst(m.x, m.y, 16, 300, 2);
        events = hurtSkiff(events);
        continue;
      }
      if (!harmless && m.arm >= MINE.armSeconds && d < MINE.blastRadius) {
        m.active = false;
        burst(m.x, m.y, 22, 330, 2);
        events = hurtSkiff(events);
      }
    }

    // Drones: steer toward the skiff, weaving, and damage it on contact.
    for (let i = 0; i < drone.length; i += 1) {
      const d = drone[i];
      if (!d.active) continue;
      d.wob += dt * 2.4;
      const dx = s.x - d.x;
      const dy = s.y - d.y;
      const len = Math.hypot(dx, dy) || 1;
      const speed = DRONE.speed + DRONE.speedPerWave * (state.wave - 1);
      const wx = (-dy / len) * Math.sin(d.wob) * 40;
      const wy = (dx / len) * Math.sin(d.wob) * 40;
      d.vx = lerp(d.vx, (dx / len) * speed + wx, 3 * dt);
      d.vy = lerp(d.vy, (dy / len) * speed + wy, 3 * dt);
      d.x += d.vx * dt;
      d.y += d.vy * dt;
const rr = d.r + s.radius;
      if (!harmless && dist2(d.x, d.y, s.x, s.y) < rr * rr) {
        events = hurtSkiff(events);
      }
    }

    // Shrapnel: fast, brief, unkind.
    for (let i = 0; i < shrapnel.length; i += 1) {
      const p = shrapnel[i];
      if (!p.active) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) { p.active = false; continue; }
      const rr = p.r + s.radius * 0.8;
      if (!harmless && dist2(p.x, p.y, s.x, s.y) < rr * rr) {
        p.active = false;
        events = hurtSkiff(events);
      }
    }

    // Sparks: pure decoration.
    for (let i = 0; i < spark.length; i += 1) {
      const p = spark[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
    }

    // Drain the wave's spawn queue at a rate that tightens each wave.
    if (queue.spawns.length > 0) {
      queue.delay -= dt;
      if (queue.delay <= 0) {
        const kind = queue.spawns.pop();
        spawnAtEdge(kind);
        queue.delay = Math.max(WAVE.spawnDelayFloor, WAVE.spawnDelay - WAVE.spawnDelayStep * (state.wave - 1)) * (0.6 + random() * 0.8);
      }
    }

    // Wave clear: nothing left to spawn and nothing live.
    if (queue.spawns.length === 0 && !harmless) {
      let alive = 0;
      for (let i = 0; i < mine.length; i += 1) if (mine[i].active) alive += 1;
      for (let i = 0; i < drone.length; i += 1) if (drone[i].active) alive += 1;
      if (alive === 0 && state.banner <= 0) {
        addScore(WAVE.clearBonus + WAVE.clearBonusPerWave * (state.wave - 1));
        events |= EVENT_WAVE;
        startWave(state.wave + 1);
      }
    }

    return events;
  }

  function addScore(points) {
    state.score += points * state.multiplier;
  }

  state.aimAngle = -Math.PI / 2;
  reset();

  // Place one entity of a kind at an exact spot with a chosen drift. Used by the staged screenshot
  // scenes to compose a readable tableau; gameplay never calls it.
  function place(kind, x, y, vx, vy) {
    if (kind === 'mine') {
      const m = take(mine);
      if (m !== null) Object.assign(m, { active: true, x, y, vx, vy, r: MINE.radius, arm: 0, phase: random() * 6.28 });
      return;
    }
    if (kind === 'drone') {
      const d = take(drone);
      if (d !== null) Object.assign(d, { active: true, x, y, vx, vy, r: DRONE.radius, hp: DRONE.hull, wob: random() * 6.28 });
      return;
    }
    if (kind === 'shot') {
      const p = take(shot);
      if (p !== null) Object.assign(p, { active: true, x, y, vx: vx || 0, vy: vy || 0, life: PULSE.life, r: 7 });
      return;
    }
    const c = take(scrap);
    if (c !== null) Object.assign(c, { active: true, x, y, vx, vy, r: SCRAP.radius, spin: random() * 6.28, age: 0 });
  }

  return { state, reset, step, firePulse, place };
}
