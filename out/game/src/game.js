// The game shell: start screen -> three levels of lantern-lit maze -> win or
// game over. Wires the kit's input/player/world modules together with the
// seeded maze builder, the synthesized Sfx, the HUD, the minimap, particles
// and the localStorage best time. ?shot=start|play|end and ?seed=N pin the
// whole run for deterministic screenshots.

import { VIEW, HUD, CELL, COLORS, OIL, LANTERN_RADIUS, FONT } from './config.js';
import { buildLevel } from './maze.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE } from './input.js';
import { createPlayer, stepPlayer } from './player.js';
import {
  createWorld, beginLevel, resetRun, stepWorld,
  EVENT_LEVEL, EVENT_WIN, EVENT_OVER, LEVELS_TO_WIN, inSight,
} from './world.js';
import { Sfx } from './audio.js';

const BEST_KEY = 'lanternfall.best';
const RULES = {
  drainPerSecond: OIL.drainPerSecond,
  stepDrain: OIL.drainPerStep,
  pickup: OIL.pickup,
  radius: LANTERN_RADIUS,
};

export class Game {
  constructor(canvas, seed, shot) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.seed = seed;
    this.shot = shot;
    this.sfx = new Sfx();
    this.input = createInput(canvas);
    this.rand = this.makeRand(seed);
    this.world = createWorld();
    this.state = 'start';
    this.particles = [];
    this.last = performance.now();
    this.best = this.loadBest();
    this.endInfo = null;

    window.addEventListener('keydown', () => this.sfx.resume());
    this.canvas.addEventListener('pointerdown', () => this.sfx.resume());

    if (shot === 'play' || shot === 'end') {
      this.beginRun();
      if (shot === 'play') this.simulateToMid();
      else this.simulateToEnd();
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  makeRand(seed) {
    let a = seed >>> 0;
    return function random() {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  loadBest() {
    try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch { return {}; }
  }

  saveBest(time, steps) {
    const cur = this.best.run;
    if (!cur || time < cur.time) {
      this.best.run = { time, steps };
      try { localStorage.setItem(BEST_KEY, JSON.stringify(this.best)); } catch { /* private mode */ }
    }
  }

  beginRun() {
    this._rand = this.makeRand(this.seed || 811497003);
    resetRun(this.world);
    this.world.level = 1;
    this.loadLevel(1);
    this.state = 'play';
    this.sfx.levelUp();
  }

  loadLevel(level) {
    const built = buildLevel(level, this._rand);
    this.maze = built;
    this.player = createPlayer(built.start);
    beginLevel(this.world, built);
  }

  /** Deterministic mid-game tableau for ?shot=play: ~20 seeded steps in. */
  simulateToMid() {
    const steps = 20;
    for (let i = 0; i < steps; i += 1) {
      const dir = this.pickWalkable();
      if (!dir) break;
      this.takeStep(dir);
    }
  }

  /** Deterministic win tableau for ?shot=end. */
  simulateToEnd() {
    this.state = 'end';
    this.world.status = 'won';
    this.endInfo = {
      won: true,
      level: LEVELS_TO_WIN,
      time: 96,
      steps: 214,
    };
  }

  /** A seeded walkable direction that avoids stepping onto the exit. */
  pickWalkable() {
    const dirs = ['up', 'right', 'down', 'left'];
    const vectors = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
    const options = [];
    for (const d of dirs) {
      const [dx, dy] = vectors[d];
      const nx = this.player.cell.x + dx;
      const ny = this.player.cell.y + dy;
      if (nx === this.world.exit.x && ny === this.world.exit.y) continue;
      if (nx < 0 || ny < 0 || nx >= this.maze.cols || ny >= this.maze.rows) continue;
      options.push(d);
    }
    if (!options.length) return null;
    return options[Math.floor(this._rand() * options.length)];
  }

  takeStep(dir) {
    const vectors = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
    const [dx, dy] = vectors[dir];
    // Reuse the kit's tween for one full step at once.
    const dt = 0.2;
    stepPlayer(this.player, this.maze, dir, dt, (x, y) => {
      this.player.cell = { x, y };
      this.spawnParticles(x, y, 3, COLORS.dim);
    });
    stepWorld(this.world, this.player, 0.02, true, RULES);
  }

  spawnParticles(cx, cy, n, color) {
    for (let i = 0; i < n; i += 1) {
      this.particles.push({
        x: (cx + 0.5) * CELL + (this._rand() - 0.5) * CELL * 0.5,
        y: (cy + 0.5) * CELL + (this._rand() - 0.5) * CELL * 0.5,
        vx: (this._rand() - 0.5) * 40,
        vy: -20 - this._rand() * 30,
        life: 0.5 + this._rand() * 0.4,
        age: 0,
        color,
      });
    }
  }

  frame(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.update(dt);
    this.render();
    requestAnimationFrame((tt) => this.frame(tt));
  }

  update(dt) {
    const actions = this.input.takeActions();
    const confirmed = (actions & ACTION_CONFIRM) !== 0;
    const paused = (actions & ACTION_PAUSE) !== 0;

    if (this.state === 'start') {
      if (confirmed) this.beginRun();
      return;
    }
    if (this.state === 'end') {
      if (confirmed) this.beginRun();
      return;
    }
    if (this.world.status === 'level') {
      if (confirmed) {
        this.loadLevel(this.world.level + 1);
        this.sfx.levelUp();
      }
      return;
    }
    if (paused) {
      this.world.status = this.world.status === 'paused' ? 'play' : 'paused';
      return;
    }
    if (this.world.status !== 'play') return;

    // Movement: the held direction drives the kit's tween; onStep updates the
    // world's cell, counts the step and burns step oil.
    let moved = false;
    stepPlayer(this.player, this.maze, this.input.direction(), dt, (x, y) => {
      this.player.cell = { x, y };
      moved = true;
      this.sfx.step();
      this.spawnParticles(x, y, 3, COLORS.dim);
    });

    const event = stepWorld(this.world, this.player, dt, moved, RULES);
    if (event === EVENT_OVER) {
      this.state = 'end';
      this.endInfo = {
        won: false,
        level: this.world.level,
        time: Math.round(this.world.time),
        steps: this.world.steps,
      };
      this.sfx.lose();
    } else if (event === EVENT_WIN) {
      this.state = 'end';
      const time = Math.round(this.world.time);
      this.saveBest(time, this.world.steps);
      this.endInfo = { won: true, level: this.world.level, time, steps: this.world.steps };
      this.sfx.win();
      this.spawnParticles(this.world.exit.x, this.world.exit.y, 24, COLORS.exit);
    } else if (event === EVENT_LEVEL) {
      this.sfx.levelUp();
      this.spawnParticles(this.world.exit.x, this.world.exit.y, 16, COLORS.exit);
    }

    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  // ---- rendering ----

  render() {
    const ctx = this.ctx;
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    if (this.state === 'start') { this.renderStart(ctx); return; }
    if (this.state === 'end') { this.renderEnd(ctx); return; }
    this.renderWorld(ctx);
    this.renderHud(ctx);
    this.renderMinimap(ctx);
    if (this.world.status === 'level') this.renderLevelClear(ctx);
    if (this.world.status === 'paused') this.renderPaused(ctx);
  }

  renderWorld(ctx) {
    const { maze, player, world } = this;
    // Camera: keep the lantern near the middle.
    const camX = player.x * CELL + CELL / 2 - VIEW.width / 2;
    const camY = player.y * CELL + CELL / 2 - (VIEW.height + HUD.height) / 2;
    ctx.save();
    ctx.translate(-camX, HUD.height - camY);
    const lit = (x, y) => inSight(player, x, y, RULES.radius);
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        if (!world.seen.has(`${x},${y}`)) continue;
        const wx = x * CELL;
        const wy = y * CELL;
        const bright = lit(x, y);
        ctx.fillStyle = bright ? COLORS.floorLit : COLORS.floor;
        ctx.fillRect(wx, wy, CELL, CELL);
        const w = maze.walls[y][x];
        ctx.strokeStyle = bright ? COLORS.wallGlow : COLORS.wall;
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (w & 1) { ctx.moveTo(wx, wy); ctx.lineTo(wx + CELL, wy); }
        if (w & 2) { ctx.moveTo(wx + CELL, wy); ctx.lineTo(wx + CELL, wy + CELL); }
        if (w & 4) { ctx.moveTo(wx, wy + CELL); ctx.lineTo(wx + CELL, wy + CELL); }
        if (w & 8) { ctx.moveTo(wx, wy); ctx.lineTo(wx, wy + CELL); }
        ctx.stroke();
      }
    }
    // Exit gate, pulsing.
    const ex = world.exit.x * CELL;
    const ey = world.exit.y * CELL;
    if (world.seen.has(`${world.exit.x},${world.exit.y}`)) {
      const pulse = 0.6 + 0.4 * Math.sin(world.time * 4);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = COLORS.exit;
      ctx.fillRect(ex + 8, ey + 8, CELL - 16, CELL - 16);
      ctx.globalAlpha = 1;
      ctx.fillStyle = COLORS.exitCore;
      ctx.fillRect(ex + 14, ey + 14, CELL - 28, CELL - 28);
    }
    // Flasks, once the lantern has touched their cell.
    for (const f of world.flasks) {
      if (f.taken || !world.seen.has(`${f.x},${f.y}`)) continue;
      const fx = (f.x + 0.5) * CELL;
      const fy = (f.y + 0.5) * CELL;
      ctx.fillStyle = COLORS.oil;
      ctx.beginPath();
      ctx.arc(fx, fy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = COLORS.exitCore;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // Lantern halo + player.
    const lx = player.x * CELL + CELL / 2;
    const ly = player.y * CELL + CELL / 2;
    const r = (RULES.radius + 0.6) * CELL;
    const halo = ctx.createRadialGradient(lx, ly, 4, lx, ly, r * 1.5);
    halo.addColorStop(0, 'rgba(255, 210, 130, 0.32)');
    halo.addColorStop(1, 'rgba(255, 210, 130, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(lx - r * 1.5, ly - r * 1.5, r * 3, r * 3);
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.arc(lx, ly, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.playerCore;
    ctx.beginPath();
    ctx.arc(lx, ly, 5, 0, Math.PI * 2);
    ctx.fill();
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  renderHud(ctx) {
    const { world } = this;
    ctx.fillStyle = 'rgba(7, 9, 15, 0.92)';
    ctx.fillRect(0, 0, VIEW.width, HUD.height);
    ctx.strokeStyle = COLORS.dim;
    ctx.beginPath();
    ctx.moveTo(0, HUD.height - 0.5);
    ctx.lineTo(VIEW.width, HUD.height - 0.5);
    ctx.stroke();
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT.hud;
    ctx.textBaseline = 'middle';
    ctx.fillText(`LEVEL ${world.level}/${LEVELS_TO_WIN}`, 20, HUD.height / 2);
    const m = Math.floor(world.time / 60);
    const s = Math.floor(world.time % 60);
    ctx.fillText(`TIME ${m}:${String(s).padStart(2, '0')}`, 180, HUD.height / 2);
    ctx.fillText(`STEPS ${world.steps}`, 360, HUD.height / 2);
    const barX = 540;
    const barW = 300;
    const frac = Math.max(0, Math.min(1, world.oil / world.maxOil));
    ctx.fillStyle = COLORS.dim;
    ctx.fillRect(barX, HUD.height / 2 - 8, barW, 16);
    ctx.fillStyle = frac < 0.25 ? COLORS.danger : COLORS.oil;
    ctx.fillRect(barX, HUD.height / 2 - 8, barW * frac, 16);
    ctx.fillStyle = COLORS.text;
    ctx.fillText('OIL', barX - 52, HUD.height / 2);
    const best = this.best.run;
    if (best) {
      ctx.fillStyle = COLORS.dim;
      ctx.font = FONT.small;
      const bm = Math.floor(best.time / 60);
      const bs = best.time % 60;
      ctx.fillText(`BEST ${bm}:${String(bs).padStart(2, '0')}`, VIEW.width - 130, HUD.height / 2);
    }
  }

  renderMinimap(ctx) {
    const { maze, world, player } = this;
    const size = 9;
    const w = maze.cols * size;
    const h = maze.rows * size;
    const ox = VIEW.width - w - 24;
    const oy = HUD.height + 20;
    ctx.fillStyle = 'rgba(7, 9, 15, 0.78)';
    ctx.fillRect(ox - 8, oy - 8, w + 16, h + 16);
    ctx.strokeStyle = COLORS.dim;
    ctx.strokeRect(ox - 8, oy - 8, w + 16, h + 16);
    for (const key of world.seen) {
      const [x, y] = key.split(',').map(Number);
      ctx.fillStyle = COLORS.floorLit;
      ctx.fillRect(ox + x * size, oy + y * size, size - 1, size - 1);
    }
    if (world.seen.has(`${world.exit.x},${world.exit.y}`)) {
      ctx.fillStyle = COLORS.exit;
      ctx.fillRect(ox + world.exit.x * size, oy + world.exit.y * size, size - 1, size - 1);
    }
    ctx.fillStyle = COLORS.player;
    ctx.fillRect(ox + player.x * size + 2, oy + player.y * size + 2, size - 4, size - 4);
  }

  renderLevelClear(ctx) {
    ctx.fillStyle = 'rgba(7, 9, 15, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.exit;
    ctx.font = FONT.title;
    ctx.fillText('LEVEL CLEAR', VIEW.width / 2, 300);
    ctx.fillStyle = COLORS.player;
    ctx.font = FONT.big;
    ctx.fillText('ENTER: DESCEND', VIEW.width / 2, 400);
    ctx.textAlign = 'left';
  }

  renderPaused(ctx) {
    ctx.fillStyle = 'rgba(7, 9, 15, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT.title;
    ctx.fillText('PAUSED', VIEW.width / 2, 300);
    ctx.fillStyle = COLORS.dim;
    ctx.font = FONT.small;
    ctx.fillText('P or ESC to keep walking', VIEW.width / 2, 360);
    ctx.textAlign = 'left';
  }

  renderStart(ctx) {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.exit;
    ctx.font = FONT.title;
    ctx.fillText('LANTERNFALL', VIEW.width / 2, 220);
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT.big;
    ctx.fillText('carry the lantern. beat the dark.', VIEW.width / 2, 300);
    ctx.fillStyle = COLORS.dim;
    ctx.font = FONT.small;
    ctx.fillText('ARROWS / WASD to move   |   P or ESC to pause', VIEW.width / 2, 380);
    ctx.fillText('reach the glowing gate before the oil runs out', VIEW.width / 2, 410);
    ctx.fillText('flasks refill your lantern. dead ends hide them.', VIEW.width / 2, 436);
    ctx.fillText(`${LEVELS_TO_WIN} levels to win. the maze grows as you go.`, VIEW.width / 2, 462);
    ctx.fillStyle = COLORS.player;
    ctx.font = FONT.big;
    ctx.fillText('PRESS ANY KEY', VIEW.width / 2, 540);
    const flicker = 16 + Math.sin(this.last / 300) * 3;
    ctx.fillStyle = COLORS.oil;
    ctx.beginPath();
    ctx.arc(VIEW.width / 2, 600, flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'left';
  }

  renderEnd(ctx) {
    const info = this.endInfo || { won: false, level: 1, time: 0, steps: 0 };
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    if (info.won) {
      ctx.fillStyle = COLORS.exit;
      ctx.font = FONT.title;
      ctx.fillText('GATE REACHED', VIEW.width / 2, 220);
      const best = this.best.run;
      if (best && best.time === info.time) {
        ctx.fillStyle = COLORS.player;
        ctx.font = FONT.big;
        ctx.fillText('NEW BEST TIME!', VIEW.width / 2, 290);
      }
    } else {
      ctx.fillStyle = COLORS.danger;
      ctx.font = FONT.title;
      ctx.fillText('THE OIL RAN OUT', VIEW.width / 2, 220);
    }
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT.big;
    const m = Math.floor(info.time / 60);
    const s = info.time % 60;
    ctx.fillText(`TIME ${m}:${String(s).padStart(2, '0')}  |  STEPS ${info.steps}`, VIEW.width / 2, 340);
    const best = this.best.run;
    if (best) {
      ctx.fillStyle = COLORS.dim;
      ctx.font = FONT.small;
      const bm = Math.floor(best.time / 60);
      const bs = best.time % 60;
      ctx.fillText(`best run: ${bm}:${String(bs).padStart(2, '0')}`, VIEW.width / 2, 380);
    }
    ctx.fillStyle = COLORS.player;
    ctx.font = FONT.big;
    ctx.fillText(info.won ? 'ENTER: RUN IT AGAIN' : 'ENTER: TRY AGAIN', VIEW.width / 2, 470);
    ctx.textAlign = 'left';
  }
}
