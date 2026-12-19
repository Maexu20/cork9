// Cork9 game engine: an endless downhill trick run drawn on a <canvas>.
// Units: 1 world unit = 1 px at zoom 1, 40 px = 1 metre. y grows downward.

export type Gear = "snowboard" | "ski";

export interface GameOptions {
  gear: Gear;
  color: string;
}

export interface RunResult {
  score: number;
  distance: number;
  bestTrick: string;
  bestTrickPoints: number;
}

interface Rail {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}
interface Rock {
  x: number;
  r: number;
}
interface Tree {
  x: number;
  h: number;
  dy: number;
}
interface Flag {
  x: number;
  y: number;
  color: string;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
}
interface Popup {
  text: string;
  sub: string;
  t: number;
  big: boolean;
}

const G = 1500; // gravity, px/s²
const STEP = 1 / 120; // fixed physics step
const DEG = Math.PI / 180;
const PX_PER_M = 40;
const MAX_SPEED = 1100;
const FLIP_RATE = 7.2; // rad/s
const SPIN_RATE = 16; // rad/s, so a 900 fits in about 1 s of air
const COMBO_WINDOW = 3; // seconds on the ground before the multiplier resets

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const normAngle = (a: number) => {
  const t = (a + Math.PI) % (2 * Math.PI);
  return (t < 0 ? t + 2 * Math.PI : t) - Math.PI;
};

// ---------------------------------------------------------------- terrain
class Terrain {
  xs: number[] = [];
  ys: number[] = [];
  rails: Rail[] = [];
  rocks: Rock[] = [];
  trees: Tree[] = [];
  flags: Flag[] = [];
  gx = 0;
  gy = 0;
  ang = 18 * DEG;
  private cache = 0;

  constructor() {
    this.push(-1200, -1200 * Math.tan(18 * DEG));
    this.push(0, 0);
    this.run(1000, false);
  }

  private push(x: number, y: number) {
    this.xs.push(x);
    this.ys.push(y);
    this.gx = x;
    this.gy = y;
  }

  private lineTo(dx: number, angle: number) {
    this.push(this.gx + dx, this.gy + dx * Math.tan(angle));
  }

  private addTrees(x0: number, x1: number) {
    for (let x = x0 + rand(40, 160); x < x1; x += rand(140, 420)) {
      this.trees.push({ x, h: rand(60, 120), dy: rand(2, 10) });
    }
  }

  private run(len: number, decor = true) {
    const x0 = this.gx;
    const steps = Math.ceil(len / 60);
    const target = rand(15, 24) * DEG;
    for (let i = 0; i < steps; i++) {
      this.ang += (target - this.ang) * 0.3;
      this.lineTo(len / steps, this.ang);
    }
    if (decor) this.addTrees(x0, this.gx);
  }

  private easeTo(angle: number, len: number, n: number) {
    const from = this.ang;
    for (let i = 1; i <= n; i++) this.lineTo(len / n, lerp(from, angle, i / n));
    this.ang = angle;
  }

  private kicker(size: number) {
    this.easeTo(18 * DEG, 160, 3);
    const lip = rand(24, 31) * DEG * (size > 1 ? 1.08 : 1);
    this.easeTo(-lip, 130 * size, 7);
    this.flags.push({ x: this.gx, y: this.gy, color: "#ff5a1f" });
    this.push(this.gx + 6, this.gy + 34 * size); // back of the lip
    this.ang = 5 * DEG;
    this.lineTo(rand(170, 280) * size, 5 * DEG); // table
    this.easeTo(33 * DEG, 60, 3); // knuckle
    this.flags.push({ x: this.gx + 20, y: this.gy + 14, color: "#1f8bff" });
    this.lineTo(330 * size, 33 * DEG); // landing
    this.easeTo(18 * DEG, 220, 5);
  }

  private cliff() {
    this.easeTo(10 * DEG, 160, 4);
    this.flags.push({ x: this.gx - 10, y: this.gy - 2, color: "#ffd21f" });
    this.push(this.gx + 10, this.gy + rand(150, 240));
    this.ang = 38 * DEG;
    this.lineTo(360, 38 * DEG);
    this.easeTo(18 * DEG, 240, 5);
  }

  private rail() {
    const a = 17 * DEG;
    this.easeTo(a, 140, 3);
    const len = rand(420, 680);
    const x1 = this.gx + 90;
    const x2 = x1 + len;
    const h = 18;
    this.lineTo(len + 260, a);
    this.rails.push({
      x1,
      x2,
      y1: this.groundY(x1) - h,
      y2: this.groundY(x2) - h,
    });
  }

  private rock() {
    this.easeTo(18 * DEG, 120, 3);
    const x0 = this.gx;
    this.lineTo(320, 18 * DEG);
    this.rocks.push({ x: x0 + 190, r: rand(16, 22) });
  }

  ensure(x: number) {
    while (this.gx < x + 3200) {
      const r = Math.random();
      if (r < 0.32) this.kicker(1);
      else if (r < 0.47) this.kicker(1.45);
      else if (r < 0.67) this.rail();
      else if (r < 0.82) {
        if (this.gx > 6000) this.rock();
        else this.rail();
      }
      else this.cliff();
      this.run(rand(260, 520));
    }
  }

  private seg(x: number) {
    const xs = this.xs;
    let i = clamp(this.cache, 0, xs.length - 2);
    if (x < xs[i] || x >= xs[i + 1]) {
      let lo = 0;
      let hi = xs.length - 2;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (xs[mid] <= x) lo = mid;
        else hi = mid - 1;
      }
      i = lo;
      this.cache = i;
    }
    return i;
  }

  groundY(x: number) {
    const i = this.seg(x);
    const t = (x - this.xs[i]) / (this.xs[i + 1] - this.xs[i]);
    return lerp(this.ys[i], this.ys[i + 1], clamp(t, 0, 1));
  }

  slope(x: number) {
    const i = this.seg(x);
    return Math.atan2(this.ys[i + 1] - this.ys[i], this.xs[i + 1] - this.xs[i]);
  }

  firstIndex(x: number) {
    return this.seg(x);
  }
}

// ---------------------------------------------------------------- game
type Mode = "ground" | "air" | "rail" | "crash";

export class Cork9Game {
  private ctx: CanvasRenderingContext2D;
  private terrain = new Terrain();
  private keys = new Set<string>();
  private pressed = new Set<string>();
  private raf = 0;
  private last = 0;
  private acc = 0;
  private time = 0;
  private dpr = 1;
  private W = 0;
  private H = 0;
  private zoom = 1;
  private camX = 0;
  private camY = 0;
  private paused = false;
  private over = false;

  // rider
  private x = 40;
  private y = 0;
  private vx = 0;
  private vy = 0;
  private s = 320; // speed along the surface
  private mode: Mode = "ground";
  private rot = 18 * DEG;
  private spin = 0;
  private rot0 = 0;
  private slope0 = 0;
  private airTime = 0;
  private grabTime = 0;
  private charge = 0;
  private railTime = 0;
  private rail: Rail | null = null;
  private crashT = 0;
  private flipDir = 0;

  // scoring
  private points = 0;
  private multi = 1;
  private comboT = 0;
  private lives = 3;
  private best = { name: "", pts: 0 };
  private popups: Popup[] = [];
  private particles: Particle[] = [];
  private flakes: { x: number; y: number; r: number; s: number }[] = [];
  private hintT = 7;

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: GameOptions,
    private onGameOver: (r: RunResult) => void,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D not supported");
    this.ctx = ctx;
    this.y = this.terrain.groundY(this.x);
    for (let i = 0; i < 90; i++) {
      this.flakes.push({ x: Math.random(), y: Math.random(), r: rand(1, 2.6), s: rand(0.3, 1) });
    }
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("resize", this.resize);
    window.addEventListener("blur", this.onBlur);
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("blur", this.onBlur);
  }

  // ---------- input
  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(k)) e.preventDefault();
    if (k === "Escape" || k === "KeyP") {
      if (!this.over) this.paused = !this.paused;
      return;
    }
    if (!this.keys.has(k)) this.pressed.add(k);
    this.keys.add(k);
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === "Space") this.pressed.add("SpaceUp");
  };
  private onBlur = () => {
    this.keys.clear();
    if (!this.over) this.paused = true;
  };
  private down(...codes: string[]) {
    return codes.some((c) => this.keys.has(c));
  }

  /** Lets touch buttons drive the same input as the keyboard. */
  setKey(code: string, isDown: boolean) {
    if (isDown) {
      if (!this.keys.has(code)) this.pressed.add(code);
      this.keys.add(code);
    } else {
      this.keys.delete(code);
      if (code === "Space") this.pressed.add("SpaceUp");
    }
  }

  private resize = () => {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.canvas.width = Math.floor(this.W * this.dpr);
    this.canvas.height = Math.floor(this.H * this.dpr);
    this.canvas.style.width = `${this.W}px`;
    this.canvas.style.height = `${this.H}px`;
  };

  // ---------- loop
  private frame = (t: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.last ? Math.min((t - this.last) / 1000, 0.1) : 0;
    this.last = t;
    if (!this.paused && !this.over) {
      this.acc += dt;
      while (this.acc >= STEP) {
        this.update(STEP);
        this.acc -= STEP;
      }
    }
    this.draw();
  };

  // ---------- physics
  private update(dt: number) {
    this.time += dt;
    this.hintT -= dt;
    this.terrain.ensure(this.x);

    switch (this.mode) {
      case "ground":
        this.updateGround(dt);
        break;
      case "air":
        this.updateAir(dt);
        break;
      case "rail":
        this.updateRail(dt);
        break;
      case "crash":
        this.updateCrash(dt);
        break;
    }
    this.pressed.clear();

    if (this.mode === "ground") {
      this.comboT += dt;
      if (this.comboT > COMBO_WINDOW) this.multi = 1;
    }

    for (const p of this.particles) {
      p.vy += 600 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.popups) p.t += dt;
    this.popups = this.popups.filter((p) => p.t < 2.2);
  }

  private updateGround(dt: number) {
    const t = this.terrain;
    let th = t.slope(this.x);
    const braking = this.down("ArrowLeft");
    const tuck = this.down("ArrowDown", "KeyS");
    const drag = braking ? 1.6 : tuck ? 0.05 : 0.18;
    this.s += (G * Math.sin(th) - drag * this.s - 30) * dt;
    this.s = clamp(this.s, 60, MAX_SPEED);

    // charge and pop
    if (this.down("Space")) this.charge = Math.min(this.charge + dt, 0.45);
    if (this.pressed.has("SpaceUp") && this.charge > 0) {
      const imp = 280 + (this.charge / 0.45) * 260;
      this.charge = 0;
      this.takeOff(this.s * Math.cos(th) + imp * Math.sin(th), this.s * Math.sin(th) - imp * Math.cos(th), th);
      this.y -= 2;
      return;
    }

    const px = this.x + this.s * Math.cos(th) * dt;
    const py = this.y + this.s * Math.sin(th) * dt;
    const gy = t.groundY(px);
    if (gy > py + 2) {
      // ground fell away: launch
      this.x = px;
      this.y = py;
      this.takeOff(this.s * Math.cos(th), this.s * Math.sin(th), th);
      return;
    }
    const nth = t.slope(px);
    if (nth < th) this.s *= Math.max(0.6, Math.cos(th - nth)); // compression into a ramp
    th = nth;
    this.x = px;
    this.y = gy;
    this.rot += normAngle(th - this.rot) * Math.min(1, dt * 18);

    // rocks
    for (const r of t.rocks) {
      if (Math.abs(this.x - r.x) < r.r * 0.8) {
        this.crash("Rock!");
        return;
      }
    }

    // spray
    if (this.s > 250 && Math.random() < (braking ? 0.9 : 0.35)) {
      this.spray(this.x - 10, this.y, -this.s * 0.15, -rand(60, 160), 1);
    }
  }

  private takeOff(vx: number, vy: number, slopeAngle: number) {
    this.mode = "air";
    this.vx = vx;
    this.vy = vy;
    this.rot0 = this.rot;
    this.slope0 = slopeAngle;
    this.spin = 0;
    this.airTime = 0;
    this.grabTime = 0;
    this.flipDir = 0;
    this.charge = 0;
  }

  private updateAir(dt: number) {
    const t = this.terrain;
    this.airTime += dt;
    this.vy += G * dt;
    const ox = this.x;
    const oy = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const back = this.down("ArrowLeft");
    const front = this.down("ArrowRight");
    if (back) {
      this.rot -= FLIP_RATE * dt;
      this.flipDir = -1;
    } else if (front) {
      this.rot += FLIP_RATE * dt;
      this.flipDir = 1;
    } else {
      // gentle auto-level toward the flight path so simple jumps land clean
      const target = Math.atan2(this.vy, this.vx) * 0.7;
      const d = normAngle(target - this.rot);
      this.rot += clamp(d, -2.2 * dt, 2.2 * dt);
    }
    if (this.down("KeyA")) this.spin -= SPIN_RATE * dt;
    if (this.down("KeyD")) this.spin += SPIN_RATE * dt;
    if (this.down("ArrowDown", "KeyS")) this.grabTime += dt;

    // rails
    for (const r of t.rails) {
      if (this.x < r.x1 || this.x > r.x2 || this.vy < 0) continue;
      const ry = lerp(r.y1, r.y2, (this.x - r.x1) / (r.x2 - r.x1));
      const pry = lerp(r.y1, r.y2, clamp((ox - r.x1) / (r.x2 - r.x1), 0, 1));
      if (oy <= pry + 1 && this.y >= ry) {
        const ra = Math.atan2(r.y2 - r.y1, r.x2 - r.x1);
        if (this.landingOk(ra, 0.8) && !this.down("ArrowDown", "KeyS")) {
          this.scoreAir(ra);
          this.mode = "rail";
          this.rail = r;
          this.railTime = 0;
          this.s = Math.max(200, this.vx * Math.cos(ra) + this.vy * Math.sin(ra));
          this.y = ry;
          this.spin = 0;
          return;
        }
      }
    }

    // rocks in the air
    for (const r of t.rocks) {
      if (Math.abs(this.x - r.x) < r.r * 0.8 && this.y > t.groundY(r.x) - r.r * 0.9) {
        this.crash("Rock!");
        return;
      }
    }

    const gy = t.groundY(this.x);
    if (this.y >= gy) {
      this.y = gy;
      const th = t.slope(this.x);
      if (this.down("ArrowDown", "KeyS") && this.airTime > 0.15) {
        this.crash("Let go of the grab!");
        return;
      }
      if (!this.landingOk(th, 0.75)) {
        this.crash(this.airTime < 0.2 ? "Caught an edge!" : "Bailed!");
        return;
      }
      this.scoreAir(th);
      this.mode = "ground";
      this.s = Math.max(120, this.vx * Math.cos(th) + this.vy * Math.sin(th));
      this.rot = th;
      this.spin = 0;
      if (this.airTime > 0.35) {
        for (let i = 0; i < 18; i++) this.spray(this.x, this.y, rand(-200, 250), -rand(80, 320), 1.3);
      }
    }
  }

  private landingOk(surface: number, tol: number) {
    const tilt = Math.abs(normAngle(this.rot - surface));
    const sm = ((Math.abs(this.spin) % Math.PI) + Math.PI) % Math.PI;
    const spinErr = Math.min(sm, Math.PI - sm);
    return tilt < tol && spinErr < 0.65;
  }

  private updateRail(dt: number) {
    const r = this.rail;
    if (!r) return;
    const ra = Math.atan2(r.y2 - r.y1, r.x2 - r.x1);
    this.railTime += dt;
    this.s += (G * Math.sin(ra) - 0.25 * this.s) * dt;
    this.s = clamp(this.s, 120, MAX_SPEED);
    this.x += this.s * Math.cos(ra) * dt;
    this.y = lerp(r.y1, r.y2, (this.x - r.x1) / (r.x2 - r.x1));
    this.rot += normAngle(ra - this.rot) * Math.min(1, dt * 20);
    if (Math.random() < 0.5) {
      this.particles.push({
        x: this.x + rand(-6, 6), y: this.y, vx: rand(-80, 40), vy: -rand(20, 120),
        life: 0.3, max: 0.3, size: 2,
      });
    }
    const popped = this.pressed.has("Space");
    if (this.x >= r.x2 || popped) {
      this.finishRail();
      const imp = popped ? 380 : 0;
      this.takeOff(this.s * Math.cos(ra) + imp * Math.sin(ra), this.s * Math.sin(ra) - imp * Math.cos(ra), ra);
      this.rail = null;
    }
  }

  private finishRail() {
    const name = this.opts.gear === "snowboard" ? "50-50" : "Rail Slide";
    const pts = Math.round(150 + this.railTime * 450);
    this.award(name, pts, false);
  }

  private crash(reason: string) {
    const speed = this.mode === "air" ? Math.hypot(this.vx, this.vy) : this.s;
    this.mode = "crash";
    this.crashT = 0;
    this.multi = 1;
    this.lives--;
    this.vx = speed * 0.5;
    this.vy = -200;
    this.popups.push({ text: reason, sub: this.lives > 0 ? `${this.lives} ${this.lives === 1 ? "life" : "lives"} left` : "", t: 0, big: false });
    for (let i = 0; i < 30; i++) this.spray(this.x, this.y - 10, rand(-250, 300), -rand(100, 400), 1.6);
  }

  private updateCrash(dt: number) {
    this.crashT += dt;
    this.vy += G * dt;
    this.vx *= 1 - 1.5 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const gy = this.terrain.groundY(this.x);
    if (this.y > gy) {
      this.y = gy;
      this.vy = -Math.abs(this.vy) * 0.3;
    }
    this.rot += this.vx * 0.02 * dt;
    if (this.crashT > 1.6) {
      if (this.lives <= 0) {
        this.over = true;
        this.onGameOver({
          score: this.score(),
          distance: Math.floor(this.x / PX_PER_M),
          bestTrick: this.best.name,
          bestTrickPoints: this.best.pts,
        });
        return;
      }
      // respawn a bit further down, clear of rocks
      let nx = this.x + 40;
      for (const r of this.terrain.rocks) if (Math.abs(nx - r.x) < 80) nx = r.x + 80;
      this.x = nx;
      this.y = this.terrain.groundY(nx);
      this.rot = this.terrain.slope(nx);
      this.s = 300;
      this.spin = 0;
      this.mode = "ground";
      this.comboT = 0;
    }
  }

  // ---------- scoring
  private score() {
    return this.points + Math.floor(Math.max(0, this.x) / PX_PER_M);
  }

  private scoreAir(landSurface: number) {
    const spinDeg = Math.round(Math.abs(this.spin) / Math.PI) * 180;
    const totalRot = this.rot - this.rot0 - (landSurface - this.slope0);
    const flips = Math.round(Math.abs(totalRot) / (2 * Math.PI));
    const grab = this.grabTime > 0.2;
    const grabName = this.opts.gear === "snowboard" ? "Indy" : "Japan";
    const mult = ["", "", "Double ", "Triple ", "Quad "];

    let name = "";
    let pts = 0;
    if (flips > 0 && spinDeg >= 360) {
      name = `${mult[Math.min(flips, 4)]}Cork ${spinDeg}`;
      pts = spinDeg / 180 * 120 + flips * 500 + flips * 300;
    } else if (flips > 0) {
      name = `${mult[Math.min(flips, 4)]}${totalRot < 0 ? "Backflip" : "Frontflip"}`;
      pts = flips * 500;
    } else if (spinDeg > 0) {
      name = `${spinDeg}`;
      pts = spinDeg / 180 * 120;
    }
    if (grab) {
      name = name ? `${name} ${grabName}` : `${grabName} Grab`;
      pts += Math.round(Math.min(this.grabTime, 1.5) * 300);
    }
    if (!name) {
      if (this.airTime > 0.9) {
        name = "Big Air";
        pts = 0;
      } else return;
    }
    pts += Math.round(this.airTime * 60);
    const legendary = flips >= 1 && spinDeg >= 900;
    if (legendary) pts *= 2;
    this.award(legendary && spinDeg === 900 && flips === 1 ? "CORK 9!" : name, Math.round(pts), legendary, legendary ? name : "");
  }

  private award(name: string, pts: number, big: boolean, extra = "") {
    const total = pts * this.multi;
    this.points += total;
    if (total > this.best.pts) this.best = { name: extra || name, pts: total };
    this.popups.push({
      text: name,
      sub: `${extra ? extra + " · " : ""}+${total}${this.multi > 1 ? `  (x${this.multi})` : ""}`,
      t: 0,
      big,
    });
    this.multi = Math.min(this.multi + 1, 10);
    this.comboT = 0;
  }

  private spray(x: number, y: number, vx: number, vy: number, life: number) {
    this.particles.push({ x, y, vx, vy, life: life * rand(0.4, 0.8), max: life * 0.8, size: rand(1.5, 4) });
  }

  // ---------- rendering
  private draw() {
    const { ctx, W, H, dpr } = this;
    this.zoom = clamp(H / 600, 0.6, 1.6) * (1 - clamp((this.s - 400) / 3000, 0, 0.15));
    const z = this.zoom;
    const tx = this.x - (W * 0.33) / z;
    const ty = this.y - (H * 0.48) / z;
    if (!this.camX && !this.camY) {
      this.camX = tx;
      this.camY = ty;
    }
    this.camX = tx;
    this.camY += (ty - this.camY) * 0.12;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSky();

    ctx.setTransform(dpr * z, 0, 0, dpr * z, -this.camX * z * dpr, -this.camY * z * dpr);
    this.drawWorld();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSnowfall();
    this.drawHud();
  }

  private drawSky() {
    const { ctx, W, H } = this;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#2a5fb8");
    g.addColorStop(0.55, "#8fc3f0");
    g.addColorStop(1, "#e4f2ff");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255,247,214,0.9)";
    ctx.beginPath();
    ctx.arc(W * 0.8, H * 0.18, 38, 0, Math.PI * 2);
    ctx.fill();

    const layer = (par: number, base: number, amp: number, color: string, cap: boolean) => {
      const off = this.camX * par;
      ctx.beginPath();
      ctx.moveTo(0, H);
      const pts: [number, number][] = [];
      for (let sx = 0; sx <= W + 10; sx += 10) {
        const wx = (sx + off) / 260;
        const h = Math.sin(wx) * 0.5 + Math.sin(wx * 2.3 + 1.7) * 0.3 + Math.sin(wx * 0.37 + 4) * 0.6;
        const y = H * base - (h + 1.4) * amp;
        pts.push([sx, y]);
        ctx.lineTo(sx, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      const mg = ctx.createLinearGradient(0, H * base - amp * 2.6, 0, H);
      mg.addColorStop(0, color);
      mg.addColorStop(0.45, "#a9c9ec");
      mg.addColorStop(1, "#d6e8fa");
      ctx.fillStyle = mg;
      ctx.fill();
      if (cap) {
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        for (let i = 1; i < pts.length - 1; i++) {
          const [x, y] = pts[i];
          if (y < pts[i - 1][1] && y < pts[i + 1][1] && y < H * base - amp * 1.6) {
            ctx.beginPath();
            ctx.moveTo(x - 34, y + 30);
            ctx.lineTo(x, y);
            ctx.lineTo(x + 34, y + 30);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    };
    layer(0.05, 0.5, 70, "#4d6aa3", true);
    layer(0.12, 0.62, 55, "#6283bd", false);
  }

  private drawWorld() {
    const { ctx, terrain: t } = this;
    const z = this.zoom;
    const left = this.camX - 80;
    const right = this.camX + this.W / z + 80;
    const bottom = this.camY + this.H / z + 400;

    // ground
    const i0 = t.firstIndex(left);
    ctx.beginPath();
    ctx.moveTo(t.xs[i0], t.ys[i0]);
    let i = i0;
    let maxY = t.ys[i0];
    while (i + 1 < t.xs.length && t.xs[i] < right) {
      i++;
      ctx.lineTo(t.xs[i], t.ys[i]);
      maxY = Math.max(maxY, t.ys[i]);
    }
    const bot = Math.max(bottom, maxY + 400);
    ctx.lineTo(t.xs[i], bot);
    ctx.lineTo(t.xs[i0], bot);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, this.camY, 0, this.camY + this.H / z);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(1, "#c9dcf2");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(t.xs[i0], t.ys[i0]);
    for (let k = i0 + 1; k <= i; k++) ctx.lineTo(t.xs[k], t.ys[k]);
    ctx.strokeStyle = "#7fa6d6";
    ctx.lineWidth = 3;
    ctx.stroke();

    // trees
    for (const tr of t.trees) {
      if (tr.x < left - 60 || tr.x > right + 60) continue;
      const gy = t.groundY(tr.x) + tr.dy;
      ctx.fillStyle = "#6b4a2b";
      ctx.fillRect(tr.x - 4, gy - 14, 8, 14);
      for (let k = 0; k < 3; k++) {
        const w = tr.h * (0.42 - k * 0.1);
        const yb = gy - 10 - k * tr.h * 0.27;
        ctx.fillStyle = k % 2 ? "#2f6b4a" : "#245a3d";
        ctx.beginPath();
        ctx.moveTo(tr.x - w, yb);
        ctx.lineTo(tr.x, yb - tr.h * 0.45);
        ctx.lineTo(tr.x + w, yb);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.beginPath();
        ctx.moveTo(tr.x - w * 0.35, yb - tr.h * 0.3);
        ctx.lineTo(tr.x, yb - tr.h * 0.45);
        ctx.lineTo(tr.x + w * 0.35, yb - tr.h * 0.3);
        ctx.closePath();
        ctx.fill();
      }
    }

    // flags
    for (const f of t.flags) {
      if (f.x < left || f.x > right) continue;
      ctx.strokeStyle = "#333";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x, f.y - 46);
      ctx.stroke();
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y - 46);
      ctx.lineTo(f.x + 22 + Math.sin(this.time * 6 + f.x) * 3, f.y - 39);
      ctx.lineTo(f.x, f.y - 32);
      ctx.closePath();
      ctx.fill();
    }

    // rails
    for (const r of t.rails) {
      if (r.x2 < left || r.x1 > right) continue;
      ctx.strokeStyle = "#55606e";
      ctx.lineWidth = 4;
      for (let x = r.x1 + 10; x < r.x2; x += 70) {
        const ry = lerp(r.y1, r.y2, (x - r.x1) / (r.x2 - r.x1));
        ctx.beginPath();
        ctx.moveTo(x, ry);
        ctx.lineTo(x, t.groundY(x) + 4);
        ctx.stroke();
      }
      ctx.lineCap = "round";
      ctx.strokeStyle = "#c9d3de";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(r.x1, r.y1);
      ctx.lineTo(r.x2, r.y2);
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r.x1, r.y1 - 1.5);
      ctx.lineTo(r.x2, r.y2 - 1.5);
      ctx.stroke();
      ctx.lineCap = "butt";
    }

    // rocks
    for (const r of t.rocks) {
      if (r.x < left || r.x > right) continue;
      const gy = t.groundY(r.x);
      ctx.fillStyle = "#4b5563";
      ctx.beginPath();
      ctx.moveTo(r.x - r.r * 1.2, gy + 4);
      ctx.lineTo(r.x - r.r * 0.9, gy - r.r * 0.9);
      ctx.lineTo(r.x - r.r * 0.1, gy - r.r * 1.35);
      ctx.lineTo(r.x + r.r * 0.8, gy - r.r);
      ctx.lineTo(r.x + r.r * 1.2, gy + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#f4f8fc";
      ctx.beginPath();
      ctx.moveTo(r.x - r.r * 0.85, gy - r.r * 0.85);
      ctx.lineTo(r.x - r.r * 0.1, gy - r.r * 1.35);
      ctx.lineTo(r.x + r.r * 0.75, gy - r.r * 0.95);
      ctx.lineTo(r.x + r.r * 0.1, gy - r.r * 0.8);
      ctx.closePath();
      ctx.fill();
    }

    this.drawRider();

    for (const p of this.particles) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawRider() {
    const { ctx } = this;
    const board = this.opts.gear === "snowboard";
    const crouch = this.mode === "ground" ? this.charge / 0.45 : 0;
    const grabbing = this.mode === "air" && this.down("ArrowDown", "KeyS");
    const sx = this.mode === "crash" ? 1 : Math.cos(this.spin);
    const scaleX = Math.sign(sx || 1) * Math.max(0.18, Math.abs(sx));
    const legH = grabbing ? 10 : 18 - crouch * 7;
    const torso = 20;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    ctx.scale(scaleX, 1);

    // gear
    if (board) {
      ctx.fillStyle = "#111827";
      roundRect(ctx, -25, -5, 50, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = this.opts.color;
      ctx.fillRect(-18, -4, 36, 2);
    } else {
      ctx.fillStyle = "#111827";
      roundRect(ctx, -30, -4, 60, 3.5, 1.5);
      ctx.fill();
      ctx.fillStyle = this.opts.color;
      roundRect(ctx, -27, -7, 56, 3, 1.5);
      ctx.fill();
    }

    const hipY = -4 - legH;
    const shY = hipY - torso;
    // legs
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (board) {
      ctx.moveTo(-9, -5);
      ctx.lineTo(-4, hipY + legH * 0.4);
      ctx.lineTo(0, hipY);
      ctx.moveTo(9, -5);
      ctx.lineTo(5, hipY + legH * 0.4);
      ctx.lineTo(0, hipY);
    } else {
      ctx.moveTo(-1, -7);
      ctx.lineTo(5, hipY + legH * 0.45);
      ctx.lineTo(0, hipY);
    }
    ctx.stroke();

    // torso (jacket)
    ctx.strokeStyle = this.opts.color;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(3, shY);
    ctx.stroke();

    // arms
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(3, shY + 3);
    if (grabbing) ctx.lineTo(board ? 4 : 14, -6);
    else if (this.mode === "air") ctx.lineTo(18, shY - 8);
    else ctx.lineTo(14, shY + 12);
    ctx.moveTo(3, shY + 3);
    if (this.mode === "air" && !grabbing) ctx.lineTo(-14, shY - 6);
    else ctx.lineTo(-10, shY + 14);
    ctx.stroke();
    if (!board && !grabbing) {
      ctx.strokeStyle = "#9ca3af";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(14, shY + 12);
      ctx.lineTo(20, -2);
      ctx.moveTo(-10, shY + 14);
      ctx.lineTo(-16, -2);
      ctx.stroke();
    }

    // head
    const hy = shY - 9;
    ctx.fillStyle = "#f2c9a0";
    ctx.beginPath();
    ctx.arc(4, hy, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.arc(4, hy - 1, 8.2, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffb020";
    roundRect(ctx, 5, hy - 2, 8, 4.5, 2);
    ctx.fill();
    ctx.restore();
    ctx.lineCap = "butt";
  }

  private drawSnowfall() {
    const { ctx, W, H } = this;
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    for (const f of this.flakes) {
      const x = (((f.x * W - this.camX * 0.6 * f.s + Math.sin(this.time + f.y * 10) * 10) % W) + W) % W;
      const y = (((f.y * H + this.time * 40 * f.s - this.camY * 0.3 * f.s) % H) + H) % H;
      ctx.beginPath();
      ctx.arc(x, y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawHud() {
    const { ctx, W, H } = this;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(10,25,50,0.55)";
    roundRect(ctx, 16, 16, 230, 92, 14);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "800 30px system-ui, sans-serif";
    ctx.fillText(this.score().toLocaleString("en-US"), 30, 26);
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.fillStyle = "#cfe3ff";
    ctx.fillText(`${Math.floor(Math.max(0, this.x) / PX_PER_M)} m  ·  ${Math.round((this.s / PX_PER_M) * 3.6)} km/h`, 30, 64);
    ctx.fillText("♥".repeat(Math.max(0, this.lives)) + "♡".repeat(Math.max(0, 3 - this.lives)), 30, 84);

    if (this.multi > 1) {
      ctx.textAlign = "right";
      ctx.font = "900 34px system-ui, sans-serif";
      ctx.fillStyle = "#ffd21f";
      ctx.fillText(`x${this.multi}`, W - 24, 22);
      const left = 1 - this.comboT / COMBO_WINDOW;
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(W - 104, 62, 80, 5);
      ctx.fillStyle = "#ffd21f";
      ctx.fillRect(W - 104, 62, 80 * clamp(this.mode === "ground" ? left : 1, 0, 1), 5);
    }

    // live trick readout
    ctx.textAlign = "center";
    if (this.mode === "air" && this.airTime > 0.2) {
      const spinDeg = Math.floor(Math.abs(this.spin) / Math.PI + 0.25) * 180;
      const flips = Math.floor(Math.abs(this.rot - this.rot0) / (2 * Math.PI) + 0.2);
      const parts: string[] = [];
      if (spinDeg) parts.push(`${spinDeg}°`);
      if (flips) parts.push(`${flips} flip${flips > 1 ? "s" : ""}`);
      if (this.down("ArrowDown", "KeyS")) parts.push("grab");
      if (parts.length) {
        ctx.font = "700 20px system-ui, sans-serif";
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.fillText(parts.join(" · "), W / 2, H * 0.12);
      }
    }

    // popups
    let row = 0;
    for (const p of this.popups.slice(-3)) {
      const a = p.t < 1.6 ? 1 : 1 - (p.t - 1.6) / 0.6;
      const pop = p.t < 0.15 ? 0.6 + (p.t / 0.15) * 0.4 : 1;
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.save();
      ctx.translate(W / 2, H * 0.2 + row * 70 - p.t * 12);
      ctx.scale(pop, pop);
      ctx.font = `900 ${p.big ? 56 : 36}px system-ui, sans-serif`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = "rgba(10,25,50,0.7)";
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.big ? "#ffd21f" : "#ffffff";
      ctx.fillText(p.text, 0, 0);
      if (p.sub) {
        ctx.font = "700 18px system-ui, sans-serif";
        ctx.lineWidth = 4;
        ctx.strokeText(p.sub, 0, p.big ? 60 : 42);
        ctx.fillStyle = "#cfe3ff";
        ctx.fillText(p.sub, 0, p.big ? 60 : 42);
      }
      ctx.restore();
      row++;
    }
    ctx.globalAlpha = 1;

    if (this.hintT > 0) {
      ctx.globalAlpha = clamp(this.hintT, 0, 1);
      ctx.font = "600 15px system-ui, sans-serif";
      ctx.fillStyle = "rgba(10,25,50,0.6)";
      const msg = "Hold SPACE + release to jump  ·  ← → flip  ·  A D spin  ·  ↓ grab (let go before landing!)";
      const w = ctx.measureText(msg).width + 30;
      roundRect(ctx, W / 2 - w / 2, H - 60, w, 34, 17);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.textBaseline = "middle";
      ctx.fillText(msg, W / 2, H - 43);
      ctx.globalAlpha = 1;
    }

    if (this.paused) {
      ctx.fillStyle = "rgba(10,25,50,0.5)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#fff";
      ctx.textBaseline = "middle";
      ctx.font = "900 48px system-ui, sans-serif";
      ctx.fillText("PAUSED", W / 2, H / 2 - 10);
      ctx.font = "600 16px system-ui, sans-serif";
      ctx.fillText("Press Esc or P to keep riding", W / 2, H / 2 + 34);
    }
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
