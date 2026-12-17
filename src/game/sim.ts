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

export type Phase = "menu" | "run" | "caught";
export type ObstacleKind = "barrier" | "banner" | "bus";
export type Action = "left" | "right" | "jump" | "roll";
export type SimEvent = "coin" | "jump" | "roll" | "lane" | "crash";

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
    caughtT: 0,
    obstacles: [],
    coinList: [],
    nextRowD: 45,
    rng: mulberry32(seed),
    events: [],
  };
}

export function startRun(sim: Sim, seed: number): void {
  Object.assign(sim, createSim(seed));
  sim.phase = "run";
}

export function score(sim: Sim): number {
  return Math.floor(sim.dist) + sim.coins * COIN_POINTS;
}

function spawnRow(sim: Sim, d: number): number {
  const r = sim.rng;
  const lanes = [-1, 0, 1].sort(() => r() - 0.5);
  const roll = r();
  const blocked = roll < 0.4 ? 1 : roll < 0.9 ? 2 : 3;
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
  sim.x += (sim.lane * LANE_W - sim.x) * (1 - Math.exp(-LANE_SNAP * dt));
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
    const extra = spawnRow(sim, sim.nextRowD);
    sim.nextRowD += 15 + sim.speed * 0.6 + sim.rng() * 6 + extra;
  }

  for (const o of sim.obstacles) {
    if (Math.abs(sim.x - o.lane * LANE_W) > 1.15) continue;
    if (Math.abs(o.d - sim.dist) > o.len / 2 + 0.35) continue;
    const hit =
      o.kind === "bus" ||
      (o.kind === "barrier" && sim.y < 0.85) ||
      (o.kind === "banner" && sim.rollT <= 0);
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
      Math.abs(c.d - sim.dist) < 0.9 &&
      Math.abs(sim.x - c.lane * LANE_W) < 1 &&
      Math.abs(sim.y + 0.9 - c.y) < 1.3;
    if (got) {
      sim.coins += 1;
      sim.events.push("coin");
    }
    return !got;
  });
  sim.obstacles = sim.obstacles.filter((o) => o.d + o.len / 2 > sim.dist - 14);
}
