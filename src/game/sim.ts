// Pure game rules for Neymar Run: no React, no three.js.

export const LANE_W = 2.4;
export const START_SPEED = 13;
export const MAX_SPEED = 30;
export const ACCEL = 0.2; // speed gained per second
export const GRAVITY = 42;
export const JUMP_V = 13.5;
export const ROLL_TIME = 0.65;
export const LANE_SNAP = 14;
export const COIN_POINTS = 10;
export const BUS_LEN = 8;
export const METERS_PER_POINT = 3; // the score counts 1 point every 3 metres
export const BOLA_POINTS = 100;
export const COPA_POINTS = 300;
export const BOLA_COINS = 20;
export const COPA_COINS = 50;
export const HARD_DIST = 2500; // distance at which the track is at its hardest

export type Phase = "menu" | "run" | "caught";
export type ObstacleKind = "barrier" | "banner" | "bus";
export type Action = "left" | "right" | "jump" | "roll";
export type SimEvent = "coin" | "jump" | "roll" | "lane" | "crash" | "bola" | "copa" | "shield";
export type TrophyKind = "bola" | "copa";

export interface Trophy {
  kind: TrophyKind;
  lane: number;
  d: number;
  y: number;
}

/** Small per-character abilities. The defaults mean "no ability". */
export interface Perks {
  magnet: number; // coin pick-up reach multiplier
  scoreMult: number; // distance points multiplier
  laneSnap: number; // lane change speed multiplier
  shields: number; // crashes survived per run
  coinMult: number; // wallet coins multiplier
}
export const NO_PERKS: Perks = { magnet: 1, scoreMult: 1, laneSnap: 1, shields: 0, coinMult: 1 };

export interface Obstacle {
  kind: ObstacleKind;
  lane: number;
  d: number; // distance along the track of its centre
  len: number;
}

export interface Coin {
  lane: number;
  d: number;
  y: number;
}

export interface Sim {
  phase: Phase;
  t: number;
  dist: number;
  speed: number;
  lane: number;
  x: number;
  y: number;
  vy: number;
  rollT: number;
  coins: number;
  bolas: number;
  copas: number;
  trophies: Trophy[];
  nextTrophyD: number;
  perks: Perks;
  shields: number;
  caughtT: number;
  obstacles: Obstacle[];
  coinList: Coin[];
  nextRowD: number;
  rng: () => number;
  events: SimEvent[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSim(seed = 1): Sim {
  return {
    phase: "menu",
    t: 0,
    dist: 0,
    speed: START_SPEED,
    lane: 0,
    x: 0,
    y: 0,
    vy: 0,
    rollT: 0,
    coins: 0,
    bolas: 0,
    copas: 0,
    trophies: [],
    nextTrophyD: 150,
    perks: NO_PERKS,
    shields: 0,
    caughtT: 0,
    obstacles: [],
    coinList: [],
    nextRowD: 45,
    rng: mulberry32(seed),
    events: [],
  };
}

export function startRun(sim: Sim, seed: number, perks: Partial<Perks> = {}): void {
  Object.assign(sim, createSim(seed));
  sim.perks = { ...NO_PERKS, ...perks };
  sim.shields = sim.perks.shields;
  sim.phase = "run";
}

export function score(sim: Sim): number {
  return (
    Math.floor((sim.dist / METERS_PER_POINT) * sim.perks.scoreMult) +
    sim.coins * COIN_POINTS +
    sim.bolas * BOLA_POINTS +
    sim.copas * COPA_POINTS
  );
}

/** Coins the run adds to the player's wallet. */
export function coinsEarned(sim: Sim): number {
  return (sim.coins + sim.bolas * BOLA_COINS + sim.copas * COPA_COINS) * sim.perks.coinMult;
}

/** 0 at the start, 1 once the run has reached HARD_DIST. */
export function difficulty(dist: number): number {
  return Math.max(0, Math.min(1, dist / HARD_DIST));
}

/** Chance of a row blocking 1, 2 or 3 lanes at this difficulty. */
export function blockedChances(diff: number): [number, number, number] {
  const one = 0.6 - 0.45 * diff;
  const three = 0.04 + 0.26 * diff;
  return [one, 1 - one - three, three];
}

/** Metres between two rows of obstacles: shorter reaction time as it gets harder. */
export function rowGap(speed: number, diff: number, rnd: number): number {
  return 14 + speed * (0.75 - 0.3 * diff) + rnd * 6;
}

function spawnRow(sim: Sim, d: number): number {
  const r = sim.rng;
  const lanes = [-1, 0, 1].sort(() => r() - 0.5);
  const roll = r();
  const [p1, p2] = blockedChances(difficulty(d));
  const blocked = roll < p1 ? 1 : roll < p1 + p2 ? 2 : 3;
  let extra = 0;
  const free: number[] = [];
  lanes.forEach((lane, i) => {
    if (i >= blocked) {
      free.push(lane);
      return;
    }
    const k = r();
    // A full row never has a bus, so there is always a way through.
    const kind: ObstacleKind =
      k < 0.4 ? "barrier" : k < 0.7 || blocked === 3 ? "banner" : "bus";
    if (kind === "bus") {
      sim.obstacles.push({ kind, lane, d: d + BUS_LEN / 2, len: BUS_LEN });
      extra = BUS_LEN;
    } else {
      sim.obstacles.push({ kind, lane, d, len: 0.4 });
      if (kind === "barrier" && r() < 0.45) {
        for (let i2 = -2; i2 <= 2; i2++) {
          sim.coinList.push({ lane, d: d + i2 * 1.8, y: 1 + 1.7 * (1 - (i2 / 2) ** 2) });
        }
      }
    }
  });
  const coinLane = free[0];
  if (coinLane !== undefined && r() < 0.7) {
    for (let i = 0; i < 5; i++) sim.coinList.push({ lane: coinLane, d: d - 4 + i * 2.2, y: 1 });
  }
  return extra;
}

export function step(sim: Sim, dt: number, actions: Action[]): void {
  sim.t += dt;
  if (sim.phase === "caught") {
    sim.caughtT += dt;
    sim.vy -= GRAVITY * dt;
    sim.y = Math.max(0, sim.y + sim.vy * dt);
    return;
  }
  if (sim.phase !== "run") return;

  for (const a of actions) {
    if (a === "left" && sim.lane > -1) {
      sim.lane -= 1;
      sim.events.push("lane");
    } else if (a === "right" && sim.lane < 1) {
      sim.lane += 1;
      sim.events.push("lane");
    } else if (a === "jump" && sim.y === 0) {
      sim.vy = JUMP_V;
      sim.rollT = 0;
      sim.events.push("jump");
    } else if (a === "roll") {
      if (sim.y > 0) sim.vy = -22; // dive back to the ground
      sim.rollT = ROLL_TIME;
      sim.events.push("roll");
    }
  }

  sim.speed = Math.min(MAX_SPEED, sim.speed + ACCEL * dt);
  sim.dist += sim.speed * dt;
  sim.x += (sim.lane * LANE_W - sim.x) * (1 - Math.exp(-LANE_SNAP * sim.perks.laneSnap * dt));
  if (sim.y > 0 || sim.vy > 0) {
    sim.vy -= GRAVITY * dt;
    sim.y += sim.vy * dt;
    if (sim.y <= 0) {
      sim.y = 0;
      sim.vy = 0;
    }
  }
  if (sim.rollT > 0 && sim.y === 0) sim.rollT = Math.max(0, sim.rollT - dt);

  while (sim.nextRowD < sim.dist + 130) {
    const rowD = sim.nextRowD;
    const extra = spawnRow(sim, rowD);
    sim.nextRowD += rowGap(sim.speed, difficulty(rowD), sim.rng()) + extra;
    if (rowD >= sim.nextTrophyD) {
      sim.trophies.push({
        kind: sim.rng() < 0.3 ? "copa" : "bola",
        lane: Math.floor(sim.rng() * 3) - 1,
        d: sim.nextRowD - 7,
        y: 1.2,
      });
      sim.nextTrophyD = rowD + 220 + sim.rng() * 120;
    }
  }

  for (const o of sim.obstacles) {
    if (Math.abs(sim.x - o.lane * LANE_W) > 1.15) continue;
    if (Math.abs(o.d - sim.dist) > o.len / 2 + 0.35) continue;
    const hit =
      o.kind === "bus" ||
      (o.kind === "barrier" && sim.y < 0.85) ||
      (o.kind === "banner" && sim.rollT <= 0);
    if (hit && sim.shields > 0) {
      sim.shields -= 1;
      sim.obstacles = sim.obstacles.filter((x) => x !== o);
      sim.events.push("shield");
      break;
    }
    if (hit) {
      sim.phase = "caught";
      sim.caughtT = 0;
      sim.events.push("crash");
      return;
    }
  }

  sim.coinList = sim.coinList.filter((c) => {
    if (c.d < sim.dist - 12) return false;
    const got =
      Math.abs(c.d - sim.dist) < 0.9 * sim.perks.magnet &&
      Math.abs(sim.x - c.lane * LANE_W) < 1 * sim.perks.magnet &&
      Math.abs(sim.y + 0.9 - c.y) < 1.3;
    if (got) {
      sim.coins += 1;
      sim.events.push("coin");
    }
    return !got;
  });
  sim.trophies = sim.trophies.filter((tr) => {
    if (tr.d < sim.dist - 12) return false;
    const got =
      Math.abs(tr.d - sim.dist) < 1.1 && Math.abs(sim.x - tr.lane * LANE_W) < 1.1 && sim.y < 2.4;
    if (got) {
      if (tr.kind === "bola") sim.bolas += 1;
      else sim.copas += 1;
      sim.events.push(tr.kind);
    }
    return !got;
  });
  sim.obstacles = sim.obstacles.filter((o) => o.d + o.len / 2 > sim.dist - 14);
}
