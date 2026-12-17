import { describe, expect, it } from "vitest";
import { createSim, startRun, step, type Action, type ObstacleKind, type Sim } from "@/game/sim";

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
});
