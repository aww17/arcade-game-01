// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is a single flat top-down plane scaled to fit the window and centred, the margin filled with the
// void colour. Everything is canvas paths, gradients and text — no images, no network.
import { DRONE, FIELD, FONT, PALETTE, SKIFF } from './config.js';
import { hash2 } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const STAR_LAYERS = [
  { count: 150, size: 1.3, alpha: 0.6, color: PALETTE.star3 },
  { count: 96, size: 1.9, alpha: 0.85, color: PALETTE.star1 },
  { count: 54, size: 2.6, alpha: 1, color: PALETTE.star2 },
];

function buildStars(random) {
  const stars = [];
  for (const layer of STAR_LAYERS) {
    for (let i = 0; i < layer.count; i += 1) {
      stars.push({
        x: random() * FIELD.width,
        y: random() * FIELD.height,
        size: layer.size * (0.6 + random() * 0.7),
        alpha: layer.alpha * (0.55 + random() * 0.45),
        color: layer.color,
        tw: random() * Math.PI * 2,
      });
    }
  }
  return stars;
}

function buildNebulae(random) {
  const clouds = [];
  const tints = ['#3a52b0', '#6337a8', '#1f6fa0', '#8b3b86', '#2a4fa0'];
  for (let i = 0; i < 7; i += 1) {
    clouds.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      r: 170 + random() * 260,
      color: tints[Math.floor(random() * tints.length)],
      alpha: 0.30 + random() * 0.30,
    });
  }
  return clouds;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let stars = [];
  let nebulae = [];

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ratio = canvas.width / rect.width || 1;
    const px = (clientX - rect.left) * ratio;
    const py = (clientY - rect.top) * ratio;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  const fonts = new Map();
  function font(size) {
    const key = size;
    if (!fonts.has(key)) fonts.set(key, `600 ${size}px ${FONT}`);
    context.font = fonts.get(key);
  }

  function text(value, x, y, size, color, align) {
    font(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawBackdrop(time) {
    const g = context.createRadialGradient(FIELD.width * 0.5, FIELD.height * 0.5, 80, FIELD.width * 0.5, FIELD.height * 0.5, FIELD.width * 0.72);
    g.addColorStop(0, PALETTE.voidFar);
    g.addColorStop(1, PALETTE.void);
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    for (let i = 0; i < stars.length; i += 1) {
      const st = stars[i];
      const tw = 0.65 + 0.35 * Math.sin(time + st.tw);
      context.globalAlpha = st.alpha * tw;
      context.fillStyle = st.color;
      context.fillRect(st.x, st.y, st.size, st.size);
    }
    context.globalAlpha = 1;

    context.strokeStyle = 'rgba(70, 96, 160, 0.20)';
    context.lineWidth = 1;
    context.strokeRect(WALL, WALL, FIELD.width - WALL * 2, FIELD.height - WALL * 2);
    context.strokeStyle = 'rgba(70, 96, 160, 0.08)';
    context.strokeRect(WALL + 10, WALL + 10, FIELD.width - WALL * 2 - 20, FIELD.height - WALL * 2 - 20);
  }

  function drawTractorBeam(state) {
    const s = state.skiff;
    if (s.pulse <= 0) return;
    const reach = 164;
    const half = 0.38;
    const angle = state.aimAngle;
    const fade = Math.min(1, s.pulse / 0.09);
    const x = s.x + Math.cos(angle) * 15;
    const y = s.y + Math.sin(angle) * 15;
    const gradient = context.createLinearGradient(x, y, x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    gradient.addColorStop(0, `rgba(158, 247, 255, ${0.48 * fade})`);
    gradient.addColorStop(0.52, `rgba(75, 217, 255, ${0.24 * fade})`);
    gradient.addColorStop(1, 'rgba(75, 217, 255, 0)');
    context.save();
    context.globalCompositeOperation = 'lighter';
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(angle - half) * reach, y + Math.sin(angle - half) * reach);
    context.arc(x, y, reach, angle - half, angle + half);
    context.closePath();
    context.fill();
    context.strokeStyle = `rgba(225, 253, 255, ${0.98 * fade})`;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    context.stroke();
    context.restore();
  }

  function drawScrap(state, time) {
    for (let i = 0; i < state.scrap.length; i += 1) {
      const c = state.scrap[i];
      if (!c.active) continue;
      const r = c.r;
      const wobble = 1 + Math.sin(time * 5 + c.spin) * 0.12;
      context.save();
      context.translate(c.x, c.y);
      context.rotate(c.spin);
      context.fillStyle = 'rgba(255, 209, 102, 0.16)';
      context.beginPath();
      context.arc(0, 0, r * 3.0, 0, Math.PI * 2);
      context.fill();
      context.shadowColor = 'rgba(255, 209, 102, 0.85)';
      context.shadowBlur = 16;
      context.fillStyle = PALETTE.scrap;
      context.beginPath();
      context.moveTo(0, -r * wobble);
      context.lineTo(r * 0.72, 0);
      context.lineTo(0, r * wobble);
      context.lineTo(-r * 0.72, 0);
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = PALETTE.scrapCore;
      context.beginPath();
      context.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  }

  function drawMines(state, time) {
    for (let i = 0; i < state.mine.length; i += 1) {
      const m = state.mine[i];
      if (!m.active) continue;
      const pulse = 0.5 + 0.5 * Math.sin(time * 6 + m.phase);
      const hot = Math.min(1, m.arm / 0.9);
      // A faint blast ring always shows the kill radius; it fills and flares as the mine arms.
      context.strokeStyle = `rgba(255, 93, 108, ${0.10 + hot * 0.5})`;
      context.lineWidth = 1 + hot * 2;
      context.setLineDash(hot > 0 ? [4 + (1 - hot) * 10, 7] : [2, 12]);
      context.beginPath();
      context.arc(m.x, m.y, 58, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      // Spinning spikes.
      context.save();
      context.translate(m.x, m.y);
      context.rotate(time * 1.8 + m.phase);
      context.strokeStyle = PALETTE.mine;
      context.lineWidth = 2;
      for (let k = 0; k < 6; k += 1) {
        context.rotate(Math.PI / 3);
        context.beginPath();
        context.moveTo(m.r * 0.7, 0);
        context.lineTo(m.r * 1.35, 0);
        context.stroke();
      }
      context.restore();
      if (m.arm > 0) {
        context.strokeStyle = `rgba(255, 93, 108, ${0.15 + hot * 0.35})`;
        context.lineWidth = 2 + hot * 3;
        context.beginPath();
        context.arc(m.x, m.y, m.r + 6 + hot * 14, 0, Math.PI * 2);
        context.stroke();
      }
      context.shadowColor = 'rgba(255, 93, 108, 0.9)';
      context.shadowBlur = 14 + hot * 20;
      context.fillStyle = PALETTE.mine;
      context.beginPath();
      context.moveTo(m.x, m.y - m.r);
      context.lineTo(m.x + m.r, m.y);
      context.lineTo(m.x, m.y + m.r);
      context.lineTo(m.x - m.r, m.y);
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = PALETTE.mineCore;
      const rr = m.r * (0.22 + pulse * 0.2);
      context.beginPath();
      context.arc(m.x, m.y, rr, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawDrones(state, time) {
    for (let i = 0; i < state.drone.length; i += 1) {
      const d = state.drone[i];
      if (!d.active) continue;
      const ang = Math.atan2(state.skiff.y - d.y, state.skiff.x - d.x);
      const tip = d.r + 5;
      context.fillStyle = 'rgba(199, 146, 255, 0.16)';
      context.beginPath();
      context.arc(d.x, d.y, d.r * 2, 0, Math.PI * 2);
      context.fill();
      context.save();
      context.translate(d.x, d.y);
      context.rotate(ang);
      context.shadowColor = 'rgba(199, 146, 255, 0.95)';
      context.shadowBlur = 18;
      context.fillStyle = PALETTE.drone;
      context.beginPath();
      context.moveTo(d.r * 1.1, 0);
      context.lineTo(-d.r * 0.7, -d.r * 0.8);
      context.lineTo(-d.r * 0.7, d.r * 0.8);
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = PALETTE.droneCore;
      context.beginPath();
      context.arc(-d.r * 0.15, 0, d.r * 0.32, 0, Math.PI * 2);
      context.fill();
      context.restore();
      if (d.hp < DRONE.hull) {
        context.fillStyle = PALETTE.bad;
        context.fillRect(d.x - d.r, d.y - d.r - 9, d.r * 2 * (d.hp / DRONE.hull), 3);
      }
    }
  }

  function drawPulses(state) {
    for (let i = 0; i < state.shot.length; i += 1) {
      const p = state.shot[i];
      if (!p.active) continue;
      const a = Math.atan2(p.vy, p.vx);
      const spread = 0.5;
      const fade = Math.max(0, p.life / 0.12);
      context.save();
      context.translate(p.x, p.y);
      context.rotate(a);
      context.fillStyle = `rgba(158, 247, 255, ${0.55 * fade})`;
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(-26, -26 * spread);
      context.lineTo(-26, 26 * spread);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.pulse;
      context.beginPath();
      context.arc(0, 0, p.r * 0.8, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  }

  function drawShrapnel(state) {
    for (let i = 0; i < state.shrapnel.length; i += 1) {
      const p = state.shrapnel[i];
      if (!p.active) continue;
      const a = Math.atan2(p.vy, p.vx);
      context.save();
      context.translate(p.x, p.y);
      context.rotate(a);
      context.fillStyle = PALETTE.shrapnel;
      context.fillRect(-p.r * 2, -p.r * 0.5, p.r * 3, p.r);
      context.restore();
    }
  }

  function drawSparks(state) {
    for (let i = 0; i < state.spark.length; i += 1) {
      const p = state.spark[i];
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, Math.min(1, p.life / 0.4));
      const blast = p.tone === 2;
      context.fillStyle = blast ? PALETTE.bad : p.tone === 1 ? PALETTE.skiff : PALETTE.scrap;
      context.shadowColor = blast ? PALETTE.bad : 'transparent';
      context.shadowBlur = blast ? 9 : 0;
      const size = p.r * (blast ? 1.35 : 1);
      context.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    context.globalAlpha = 1;
    context.shadowBlur = 0;
  }

  function drawSkiff(state, time) {
    const s = state.skiff;
    if (s.invuln > 0 && Math.floor(time * 22) % 2 === 0) return;
    context.save();
    context.translate(s.x, s.y);
    context.rotate(s.angle);

    // Engine flame, flickering, longer when thrusting.
    const thrust = s.boost || 0;
    const flame = 12 + 10 * thrust + Math.sin(time * 40) * 4;
    const fg = context.createLinearGradient(-SKIFF.radius, 0, -SKIFF.radius - flame, 0);
    fg.addColorStop(0, 'rgba(125, 255, 212, 0.9)');
    fg.addColorStop(1, 'rgba(47, 214, 172, 0)');
    context.fillStyle = fg;
    context.beginPath();
    context.moveTo(-SKIFF.radius * 0.8, -6);
    context.lineTo(-SKIFF.radius * 0.8 - flame, 0);
    context.lineTo(-SKIFF.radius * 0.8, 6);
    context.closePath();
    context.fill();

    // Hull: a sharp salvage wedge, lit so the eye finds it first.
    context.shadowColor = 'rgba(125, 255, 212, 1)';
    context.shadowBlur = 24;
    context.fillStyle = '#effffb';
    context.beginPath();
    context.moveTo(SKIFF.radius * 1.18, 0);
    context.lineTo(-SKIFF.radius * 0.78, -SKIFF.radius * 1.02);
    context.lineTo(-SKIFF.radius * 0.5, 0);
    context.lineTo(-SKIFF.radius * 0.78, SKIFF.radius * 1.02);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = PALETTE.skiff;
    context.beginPath();
    context.moveTo(SKIFF.radius * 0.9, 0);
    context.lineTo(-SKIFF.radius * 0.62, -SKIFF.radius * 0.7);
    context.lineTo(-SKIFF.radius * 0.34, 0);
    context.lineTo(-SKIFF.radius * 0.62, SKIFF.radius * 0.7);
    context.closePath();
    context.fill();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = PALETTE.skiffCore;
    context.beginPath();
    context.arc(SKIFF.radius * 0.28, 0, SKIFF.radius * 0.26, 0, Math.PI * 2);
    context.fill();
    context.restore();

    // Tractor charge ring around the skiff.
    if (s.pulse > 0) {
      const frac = s.pulse / 0.26;
      context.strokeStyle = `rgba(158, 247, 255, ${0.35 * frac})`;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(s.x, s.y, SKIFF.radius + 8, -Math.PI / 2, -Math.PI / 2 + (1 - frac) * Math.PI * 2);
      context.stroke();
    }
  }

  function drawHud(state) {
    context.textBaseline = 'alphabetic';
    // Score: top-centre, the eye lands on it between threats.
    text('SALVAGE', FIELD.width / 2, 30, 14, PALETTE.muted, 'center');
    context.shadowColor = 'rgba(125, 255, 212, 0.55)';
    context.shadowBlur = 18;
    text(String(state.score), FIELD.width / 2, 70, 44, PALETTE.text, 'center');
    context.shadowBlur = 0;

    // Combo meter at the lower edge leaves the ship-to-threat lane unobstructed.
    if (state.multiplier > 1) {
      const frac = Math.max(0, state.comboTimer / 2.4);
      text(`x${state.multiplier}  CHAIN ${state.combo}`, FIELD.width / 2, FIELD.height - 46, 16, PALETTE.warn, 'center');
      context.fillStyle = PALETTE.warn;
      context.fillRect(FIELD.width / 2 - 60, FIELD.height - 38, 120 * frac, 3);
    }

    // Wave: top-left.
    text('WAVE', 30, 30, 14, PALETTE.muted, 'left');
    text(String(state.wave), 30, 64, 36, PALETTE.text, 'left');

    // Hulls: top-right, drawn as little skiffs.
    text('HULL', FIELD.width - 30, 30, 14, PALETTE.muted, 'right');
    for (let i = 0; i < 3; i += 1) {
      const cx = FIELD.width - 34 - i * 30;
      const cy = 52;
      context.fillStyle = i < state.hulls ? PALETTE.skiff : 'rgba(125, 255, 212, 0.14)';
      context.beginPath();
      context.moveTo(cx, cy - 11);
      context.lineTo(cx + 9, cy);
      context.lineTo(cx, cy + 11);
      context.lineTo(cx - 9, cy);
      context.closePath();
      context.fill();
    }
  }

  function drawBanner(stateBody) {
    if (stateBody.banner <= 0) return;
    const a = Math.min(1, stateBody.banner / 0.6);
    context.globalAlpha = a;
    context.textBaseline = 'middle';
    text(stateBody.bannerText, FIELD.width / 2, FIELD.height / 2 - 26, 64, PALETTE.text, 'center');
    if (stateBody.wave > 1) {
      text(`${stateBody.wave - 1} waves cleared`, FIELD.width / 2, FIELD.height / 2 + 34, 20, PALETTE.muted, 'center');
    }
    context.globalAlpha = 1;
  }

  function panel(title, lines, prompt, accent) {
    const width = 640;
    const height = 200 + lines.length * 36;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(4, 8, 18, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, width - 2, height - 2);
    context.strokeStyle = accent;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x, y + 28);
    context.lineTo(x, y + 2);
    context.lineTo(x + width * 0.42, y + 2);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 76, 46, PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 130 + i * 36, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 28, 22, accent, 'center');
  }

  function drawTitle(best) {
    panel('HULLBREAK', [
      'the drift salvage run',
      'WASD / Arrows: thrust • Mouse: aim',
      'Space / Click: tractor pulse',
      'Scoop scrap to build a score chain',
      `Best salvage: ${best.toLocaleString('en-US')}`,
    ], 'Press Space or click to launch', PALETTE.skiff);
  }

  function drawOver(state, best) {
    const lines = [
      `Final salvage  ${state.score.toLocaleString('en-US')}`,
      `Reached wave ${state.wave}`,
      state.score >= best && state.score > 0 ? 'NEW BEST' : `Best salvage  ${best.toLocaleString('en-US')}`,
    ];
    panel('HULL BREACH', lines, 'Press Space or click to fly again', PALETTE.bad);
  }

  function drawPaused() {
    panel('PAUSED', ['The drift holds still.'], 'Press P to resume', PALETTE.warn);
  }

  const WALL = 28;

  function draw(state, screen, camera) {
    const time = camera ? camera.time : 0;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.void;
    context.fillRect(0, 0, canvas.width, canvas.height);

    let ox = 0;
    let oy = 0;
    if(camera && camera.shake > 0) {
      ox = (Math.random() - 0.5) * camera.shake * 34;
      oy = (Math.random() - 0.5) * camera.shake * 34;
    }
    context.setTransform(view.scale, 0, 0, view.scale, view.x + ox, view.y + oy);

    drawBackdrop(time);
    drawTractorBeam(state);
    drawScrap(state, time);
    drawMines(state, time);
    drawShrapnel(state);
    drawPulses(state);
    drawDrones(state, time);
    drawSkiff(state, time);
    drawSparks(state);

    context.textBaseline = 'alphabetic';
    if (screen === SCREEN_TITLE) {
      drawTitle(camera ? camera.best : 0);
    } else {
      drawHud(state);
      if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawOver(state, camera ? camera.best : 0);
      else if (screen === SCREEN_PLAY) drawBanner(state);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    resize,
    toWorld,
    seedStars(random) {
      stars = buildStars(random);
      nebulae = buildNebulae(random);
    },
    extent() {
      return { scale: view.scale, x: view.x, y: view.y, width: canvas.width, height: canvas.height };
    },
  };
}
