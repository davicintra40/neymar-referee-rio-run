import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { PLAYERS, REFEREE, type PlayerSpec } from "./players";
import { createSim, score, startRun, step, type Action, type Phase, type Sim, type SimEvent } from "./sim";
import { buildWorld, laneX, makeCharacter, poseCharacter } from "./world";

const BEST_KEY = "neymar-run-best";
const PLAYER_KEY = "neymar-run-player";
const REF_START_GAP = 2.6;
const REF_FAR_GAP = 14;
const REF_CATCH_GAP = 1.3;

// ---------- Sound (tiny synth, no files) ----------
let audio: AudioContext | null = null;
function beep(freq: number, dur: number, type: OscillatorType = "square", vol = 0.06, slide = 0) {
  if (!audio) return;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, audio.currentTime);
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, audio.currentTime + dur);
  g.gain.setValueAtTime(vol, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + dur);
}
function playEvent(e: SimEvent) {
  if (e === "coin") beep(1200, 0.09, "square", 0.04, 500);
  else if (e === "jump") beep(320, 0.18, "triangle", 0.08, 380);
  else if (e === "roll") beep(260, 0.16, "sawtooth", 0.04, -140);
  else if (e === "crash") {
    beep(2400, 0.5, "square", 0.07, -150); // whistle
    beep(120, 0.3, "sawtooth", 0.09, -70);
  }
}

// ---------- 3D scene ----------
interface SceneProps {
  sim: RefObject<Sim>;
  actions: RefObject<Action[]>;
  player: PlayerSpec;
  onHud: (score: number, coins: number) => void;
  onPhase: (p: Phase) => void;
  onReady: () => void;
}

function Scene({ sim, actions, player, onHud, onPhase, onReady }: SceneProps) {
  const world = useMemo(() => buildWorld(), []);
  const hero = useMemo(() => makeCharacter(player), [player]);
  const ref = useMemo(() => makeCharacter(REFEREE, true), []);
  const { scene, camera, size } = useThree();
  const st = useRef({ refGap: REF_START_GAP, refX: 0, hudT: 0, lastScore: -1, lastPhase: "menu" as Phase, ready: false, stride: 0 });
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const eul = useMemo(() => new THREE.Euler(), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);
  const v3 = useMemo(() => new THREE.Vector3(), []);
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), []);

  useEffect(() => {
    scene.background = world.sky;
    scene.fog = new THREE.Fog("#ffe9b8", 70, 185);
  }, [scene, world]);

  useEffect(() => {
    world.playerSlot.add(hero.group);
    return () => {
      world.playerSlot.remove(hero.group);
    };
  }, [world, hero]);

  useEffect(() => {
    world.refSlot.add(ref.group);
  }, [world, ref]);

  useFrame((_, delta) => {
    const s = sim.current;
    const dt = Math.min(delta, 0.05);
    const s0 = st.current;

    // 1. rules
    step(s, dt, actions.current.splice(0));
    for (const e of s.events.splice(0)) playEvent(e);

    // 2. world scroll
    world.update(s.dist, s.t);

    // 3. hero
    s0.stride += dt * (s.phase === "run" ? 9 + s.speed * 0.35 : 0);
    const fallen = s.phase === "caught" ? Math.min(1, s.caughtT * 4) : 0;
    hero.group.position.x = s.x;
    poseCharacter(hero, s0.stride, s.y, s.phase === "run" && s.y === 0 ? s.rollT : 0, fallen, false);
    hero.group.rotation.y = s.phase === "menu" ? s.t * 0.9 : 0;
    hero.group.rotation.z = s.phase === "run" ? (s.x - laneX(s.lane)) * 0.12 : 0;

    // 4. referee
    const gapTarget =
      s.phase === "caught" ? REF_CATCH_GAP : s.phase === "run" && s.dist > 45 ? REF_FAR_GAP : REF_START_GAP;
    s0.refGap += (gapTarget - s0.refGap) * (1 - Math.exp(-(s.phase === "caught" ? 5 : 1.2) * dt));
    s0.refX += (s.x - s0.refX) * (1 - Math.exp(-5 * dt));
    ref.group.position.set(s0.refX + (s.phase === "menu" ? 1.5 : 1.1), 0, s.phase === "menu" ? -0.8 : s0.refGap);
    const caughtDone = s.phase === "caught" && s.caughtT > 0.5;
    poseCharacter(ref, s.t * 13, 0, 0, 0, s.phase !== "run" || s0.refGap < 6);
    if (caughtDone || s.phase === "menu") {
      ref.legL.rotation.x = 0;
      ref.legR.rotation.x = 0;
      ref.armL.rotation.x = 0;
      ref.body.position.y = 0;
    }
    if (ref.card) {
      (ref.card.material as THREE.MeshBasicMaterial).color.set(s.phase === "caught" ? "#e1202c" : "#ffd900");
    }

    // 5. obstacles and coins
    let nb = 0;
    let nn = 0;
    let nu = 0;
    for (const o of s.obstacles) {
      const pool = o.kind === "barrier" ? world.barriers : o.kind === "banner" ? world.banners : world.buses;
      const idx = o.kind === "barrier" ? nb++ : o.kind === "banner" ? nn++ : nu++;
      const obj = pool[idx];
      if (!obj) continue;
      obj.visible = true;
      obj.position.set(laneX(o.lane), 0, -(o.d - s.dist));
    }
    for (let i = nb; i < world.barriers.length; i++) world.barriers[i]!.visible = false;
    for (let i = nn; i < world.banners.length; i++) world.banners[i]!.visible = false;
    for (let i = nu; i < world.buses.length; i++) world.buses[i]!.visible = false;

    let nc = 0;
    quat.setFromEuler(eul.set(0, s.t * 4, 0));
    for (const c of s.coinList) {
      if (nc >= 90) break;
      m4.compose(v3.set(laneX(c.lane), c.y, -(c.d - s.dist)), quat, one);
      world.coins.setMatrixAt(nc++, m4);
    }
    world.coins.count = nc;
    world.coins.instanceMatrix.needsUpdate = true;

    // 6. camera
    const portrait = size.width < size.height;
    const cam = camera as THREE.PerspectiveCamera;
    const fov = portrait ? 76 : 58;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    const menu = s.phase === "menu";
    v3.set(s.x * 0.6, menu ? 2.6 : portrait ? 5.4 : 4.3, menu ? 6 : portrait ? 8.6 : 7.4);
    cam.position.lerp(v3, 1 - Math.exp(-5 * dt));
    cam.lookAt(s.x * 0.5, menu ? 1.3 : 1.6, menu ? 0 : -7);

    // 7. HUD (throttled, outside the render loop state)
    if (s.phase !== s0.lastPhase) {
      if (s.phase !== "caught") {
        s0.lastPhase = s.phase;
        onPhase(s.phase);
        if (s.phase === "run") s0.refGap = REF_START_GAP;
      } else if (s.caughtT > 1.1) {
        s0.lastPhase = s.phase;
        onPhase(s.phase);
      }
    }
    s0.hudT += dt;
    if (s0.hudT > 0.1) {
      s0.hudT = 0;
      const sc = score(s);
      if (sc !== s0.lastScore) {
        s0.lastScore = sc;
        onHud(sc, s.coins);
      }
    }
    if (!s0.ready) {
      s0.ready = true;
      onReady();
    }
  });

  return (
    <>
      <hemisphereLight args={["#ffffff", "#7fae6a", 1.5]} />
      <directionalLight position={[6, 12, 5]} intensity={2.2} color="#fff4d6" />
      <primitive object={world.root} />
    </>
  );
}

// ---------- UI ----------
export function Game() {
  const sim = useRef<Sim>(createSim());
  const actions = useRef<Action[]>([]);
  const [phase, setPhase] = useState<Phase>("menu");
  const [hud, setHud] = useState({ score: 0, coins: 0 });
  const [best, setBest] = useState(0);
  const [playerId, setPlayerId] = useState("neymar");
  const [ready, setReady] = useState(false);
  const player = PLAYERS.find((p) => p.id === playerId) ?? PLAYERS[0]!;

  useEffect(() => {
    setBest(Number(localStorage.getItem(BEST_KEY) ?? 0) || 0);
    const saved = localStorage.getItem(PLAYER_KEY);
    if (saved && PLAYERS.some((p) => p.id === saved)) setPlayerId(saved);
  }, []);

  const onHud = useCallback((s: number, c: number) => setHud({ score: s, coins: c }), []);
  const onReady = useCallback(() => setReady(true), []);
  const onPhase = useCallback((p: Phase) => {
    setPhase(p);
    if (p === "caught") {
      const sc = score(sim.current);
      setHud({ score: sc, coins: sim.current.coins });
      setBest((b) => {
        const nb = Math.max(b, sc);
        localStorage.setItem(BEST_KEY, String(nb));
        return nb;
      });
    }
  }, []);

  const play = useCallback(() => {
    if (!audio) {
      try {
        audio = new AudioContext();
      } catch {
        audio = null;
      }
    }
    void audio?.resume();
    actions.current.length = 0;
    startRun(sim.current, Math.floor(Math.random() * 1e9));
    setHud({ score: 0, coins: 0 });
    setPhase("run");
  }, []);

  const toMenu = useCallback(() => {
    sim.current = Object.assign(sim.current, createSim());
    setPhase("menu");
  }, []);

  const choose = (id: string) => {
    setPlayerId(id);
    localStorage.setItem(PLAYER_KEY, id);
  };

  // Keyboard
  useEffect(() => {
    const map: Record<string, Action> = {
      ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
      ArrowUp: "jump", KeyW: "jump", Space: "jump", ArrowDown: "roll", KeyS: "roll",
    };
    const onKey = (e: KeyboardEvent) => {
      const a = map[e.code];
      if (a) {
        e.preventDefault();
        if (!e.repeat && sim.current.phase === "run") actions.current.push(a);
      } else if (e.code === "Enter" && sim.current.phase !== "run") play();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [play]);

  // Swipes
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onMove = (e: React.PointerEvent) => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    swipe.current = null; // one action per swipe
    if (sim.current.phase !== "run") return;
    if (Math.abs(dx) > Math.abs(dy)) actions.current.push(dx > 0 ? "right" : "left");
    else actions.current.push(dy > 0 ? "roll" : "jump");
  };
  const onUp = () => {
    swipe.current = null;
  };

  return (
    <div
      className="fixed inset-0 touch-none overflow-hidden bg-ocean select-none"
      data-scene-ready={ready ? "" : undefined}
      data-phase={phase}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <Canvas dpr={[1, 1.75]} camera={{ fov: 60, near: 0.3, far: 500, position: [0, 2.6, 6] }} gl={{ antialias: true }}>
        <Scene sim={sim} actions={actions} player={player} onHud={onHud} onPhase={onPhase} onReady={onReady} />
      </Canvas>

      {phase === "run" && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-4 font-display text-white">
          <div className="rounded-2xl bg-ink/70 px-4 py-2 text-2xl" aria-label="Pontos">
            {hud.score}
          </div>
          <div className="flex items-center gap-2 rounded-2xl bg-ink/70 px-4 py-2 text-2xl" aria-label="Moedas">
            <span className="inline-block size-5 rounded-full border-2 border-white/60 bg-sun" />
            {hud.coins}
          </div>
        </div>
      )}

      {phase === "menu" && (
        <div className="absolute inset-0 flex flex-col items-center justify-between p-5 pb-10 text-center">
          <div className="pt-6">
            <h1 className="game-title text-6xl sm:text-8xl">
              NEYMAR
              <br />
              RUN
            </h1>
            <p className="mt-5 inline-block rounded-full bg-ink/70 px-4 py-1 font-display text-sm text-white">
              Recorde: {best}
            </p>
          </div>

          <div className="w-full max-w-md">
            <p className="mb-2 font-display text-sm text-white drop-shadow-md">Escolha seu jogador</p>
            <div className="mb-5 grid grid-cols-5 gap-2">
              {PLAYERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => choose(p.id)}
                  aria-pressed={p.id === playerId}
                  className={`flex flex-col items-center gap-1 rounded-xl border-2 bg-ink/75 px-1 py-2 text-white transition ${
                    p.id === playerId ? "scale-105 border-sun" : "border-transparent opacity-80"
                  }`}
                >
                  <span
                    className="flex size-9 items-center justify-center rounded-md font-display text-sm"
                    style={{ background: p.stripes ? `repeating-linear-gradient(90deg, ${p.stripes} 0 6px, ${p.shirt} 6px 12px)` : p.shirt, color: p.text }}
                  >
                    {p.number}
                  </span>
                  <span className="text-[11px] font-bold leading-tight">{p.name}</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={play} className="game-btn w-full px-8 py-4 text-3xl">
              JOGAR
            </button>
            <p className="mt-4 text-xs font-semibold text-white drop-shadow-md">
              Deslize para os lados, para cima (pular) e para baixo (carrinho). No teclado: setas.
            </p>
          </div>
        </div>
      )}

      {phase === "caught" && (
        <div className="absolute inset-0 flex items-center justify-center bg-ink/55 p-5">
          <div className="w-full max-w-sm rounded-3xl bg-ink/90 p-6 text-center text-white shadow-2xl">
            <div className="mx-auto mb-3 h-16 w-11 -rotate-12 rounded-md bg-card-red shadow-lg" />
            <h2 className="font-display text-3xl text-sun">CARTÃO VERMELHO!</h2>
            <p className="mt-1 text-sm opacity-80">O juiz pegou o {player.name}.</p>
            <div className="my-5 grid grid-cols-3 gap-2 font-display">
              <div className="rounded-xl bg-white/10 p-2">
                <div className="text-[10px] opacity-70">PONTOS</div>
                <div className="text-xl">{hud.score}</div>
              </div>
              <div className="rounded-xl bg-white/10 p-2">
                <div className="text-[10px] opacity-70">MOEDAS</div>
                <div className="text-xl">{hud.coins}</div>
              </div>
              <div className="rounded-xl bg-white/10 p-2">
                <div className="text-[10px] opacity-70">RECORDE</div>
                <div className="text-xl">{best}</div>
              </div>
            </div>
            <button type="button" onClick={play} className="game-btn w-full px-6 py-3 text-2xl">
              JOGAR DE NOVO
            </button>
            <button type="button" onClick={toMenu} className="mt-4 text-sm font-bold underline opacity-90">
              Trocar jogador
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
