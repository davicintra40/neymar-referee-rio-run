import { describe, expect, it } from "vitest";
import {
  blockedChances,
  coinsEarned,
  createSim,
  rowGap,
  score,
  startRun,
  step,
  type Action,
  type ObstacleKind,
  type Sim,
} from "@/game/sim";
import { buyPlayer, isOwned } from "@/game/shop";

function runAt(kind: ObstacleKind, action: Action | null): Sim {
  const sim = createSim();
  startRun(sim, 1);
  sim.nextRowD = Infinity; // no random rows
  sim.obstacles.push({ kind, lane: 0, d: kind === "bus" ? 26 : 20, len: kind === "bus" ? 8 : 0.4 });
  let done = false;
  for (let i = 0; i < 240; i++) {
    const acts: Action[] = [];
    if (action && !done && sim.dist > 16) {
      acts.push(action);
      done = true;
    }
    step(sim, 1 / 60, acts);
  }
  return sim;
}

describe("Neymar Run rules", () => {
  it("running into a barrier gets you caught", () => {
    expect(runAt("barrier", null).phase).toBe("caught");
  });
  it("jumping clears a barrier", () => {
    expect(runAt("barrier", "jump").phase).toBe("run");
  });
  it("sliding passes under a banner, jumping does not", () => {
    expect(runAt("banner", "roll").phase).toBe("run");
    expect(runAt("banner", "jump").phase).toBe("caught");
  });
  it("a bus can only be dodged by changing lane", () => {
    expect(runAt("bus", "jump").phase).toBe("caught");
    expect(runAt("bus", "left").phase).toBe("run");
  });
  it("the run never ends on its own and always leaves a way through", () => {
    const sim = createSim();
    startRun(sim, 7);
    for (let i = 0; i < 2000; i++) {
      sim.dist += 5;
      step(sim, 0, []);
      if (sim.phase !== "run") startRun(sim, i);
    }
    const rows = new Map<number, number>();
    for (const o of sim.obstacles) if (o.kind === "bus") rows.set(o.d, (rows.get(o.d) ?? 0) + 1);
    for (const n of rows.values()) expect(n).toBeLessThan(3);
    expect(sim.obstacles.length).toBeGreaterThan(0);
  });
  it("the score goes up 1 point every 3 metres", () => {
    const sim = createSim();
    startRun(sim, 1);
    sim.dist = 300;
    expect(score(sim)).toBe(100);
  });
  it("a Bola de Ouro is worth 100 points and 20 coins, a Copa 300 points and 50 coins", () => {
    const sim = createSim();
    startRun(sim, 1);
    sim.nextRowD = Infinity;
    sim.trophies.push({ kind: "bola", lane: 0, d: 5, y: 1.2 }, { kind: "copa", lane: 0, d: 10, y: 1.2 });
    for (let i = 0; i < 90; i++) step(sim, 1 / 60, []);
    expect(sim.bolas).toBe(1);
    expect(sim.copas).toBe(1);
    expect(score(sim) - Math.floor(sim.dist / 3)).toBe(400);
    expect(coinsEarned(sim)).toBe(70);
  });
  it("gets harder the further you run", () => {
    const [easy1, , easy3] = blockedChances(0);
    const [hard1, , hard3] = blockedChances(1);
    expect(hard1).toBeLessThan(easy1);
    expect(hard3).toBeGreaterThan(easy3);
    expect(rowGap(20, 1, 0.5)).toBeLessThan(rowGap(20, 0, 0.5));
  });
  it("legends cost coins: no purchase without enough, and the price is deducted", () => {
    expect(buyPlayer({ coins: 4999, owned: [] }, "pele")).toBeNull();
    const w = buyPlayer({ coins: 5020, owned: [] }, "pele");
    expect(w).toEqual({ coins: 20, owned: ["pele"] });
    expect(w && buyPlayer(w, "pele")).toBeNull();
    expect(isOwned({ coins: 0, owned: [] }, "neymar")).toBe(true);
    expect(isOwned({ coins: 0, owned: [] }, "maradona")).toBe(false);
  });
  it("Maradona escapes the first crash only", () => {
    const sim = createSim();
    startRun(sim, 1, { shields: 1 });
    sim.nextRowD = Infinity;
    sim.obstacles.push({ kind: "bus", lane: 0, d: 20, len: 8 }, { kind: "barrier", lane: 0, d: 60, len: 0.4 });
    for (let i = 0; i < 150; i++) step(sim, 1 / 60, []);
    expect(sim.phase).toBe("run");
    expect(sim.dist).toBeLessThan(55);
    for (let i = 0; i < 150; i++) step(sim, 1 / 60, []);
    expect(sim.phase).toBe("caught");
  });
  it("Pelé earns double coins", () => {
    const sim = createSim();
    startRun(sim, 1, { coinMult: 2 });
    sim.coins = 12;
    expect(coinsEarned(sim)).toBe(24);
  });
});
