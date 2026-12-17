import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { Lock, Trophy, Volume2, VolumeX } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { audioEvent, audioLevel, audioTick, initAudio, setMuted } from "./audio";
import { Leaderboard, SCORES_KEY, sendScore } from "./Leaderboard";
import { PLAYERS, REFEREE, type PlayerSpec } from "./players";
import { buyPlayer, EMPTY_WALLET, isOwned, parseWallet, type Wallet } from "./shop";
import { coinsEarned, createSim, score, startRun, step, type Action, type Phase, type Sim, type SimEvent } from "./sim";
import { buildWorld, laneX, makeCharacter, poseCharacter } from "./world";

const BEST_KEY = "neymar-run-best";
const PLAYER_KEY = "neymar-run-player";
const WALLET_KEY = "neymar-run-wallet";
const NICK_KEY = "neymar-run-nick";
const MUTE_KEY = "neymar-run-mute";
const REF_START_GAP = 2.6;
const REF_FAR_GAP = 14;
const REF_CATCH_GAP = 1.3;

// ---------- 3D scene ----------
interface SceneProps {
  sim: RefObject<Sim>;
  actions: RefObject<Action[]>;
  player: PlayerSpec;
  onHud: (score: number, coins: number) => void;
  onPhase: (p: Phase) => void;
  onEvent: (e: SimEvent) => void;
  onReady: () => void;
}

function Scene({ sim, actions, player, onHud, onPhase, onEvent, onReady }: SceneProps) {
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
    for (const e of s.events.splice(0)) {
      audioEvent(e);
      if (e === "bola" || e === "copa" || e === "shield") onEvent(e);
    }
    audioTick(s.phase, s.speed);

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

    let tb = 0;
    let tc = 0;
    for (const tr of s.trophies) {
      const obj = tr.kind === "bola" ? world.bolas[tb++] : world.copas[tc++];
      if (!obj) continue;
      obj.visible = true;
      obj.position.set(laneX(tr.lane), tr.y + Math.sin(s.t * 3) * 0.12, -(tr.d - s.dist));
      obj.rotation.y = s.t * 2.5;
    }
    for (let i = tb; i < world.bolas.length; i++) world.bolas[i]!.visible = false;
    for (let i = tc; i < world.copas.length; i++) world.copas[i]!.visible = false;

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
const TOASTS: Partial<Record<SimEvent, string>> = {
  bola: "BOLA DE OURO! +100",
  copa: "COPA DO MUNDO! +300",
  shield: "MÃO DE DEUS! ESCAPOU!",
};

function Coin() {
  return <span className="inline-block size-4 shrink-0 rounded-full border-2 border-white/60 bg-sun" />;
}

export function Game() {
  const sim = useRef<Sim>(createSim());
  const actions = useRef<Action[]>([]);
  const [phase, setPhase] = useState<Phase>("menu");
  const [hud, setHud] = useState({ score: 0, coins: 0 });
  const [best, setBest] = useState(0);
  const [playerId, setPlayerId] = useState("neymar");
  const [previewId, setPreviewId] = useState("neymar");
  const [wallet, setWallet] = useState<Wallet>(EMPTY_WALLET);
  const [earned, setEarned] = useState(0);
  const [ready, setReady] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  const [board, setBoard] = useState(false);
  const [nick, setNick] = useState("");
  const [sent, setSent] = useState(false);
  const queryClient = useQueryClient();

  const player = PLAYERS.find((p) => p.id === playerId) ?? PLAYERS[0]!;
  const preview = PLAYERS.find((p) => p.id === previewId) ?? player;
  const shown = phase === "menu" ? preview : player;
  const previewOwned = isOwned(wallet, preview.id);
  const missing = Math.max(0, preview.price - wallet.coins);

  useEffect(() => {
    setBest(Number(localStorage.getItem(BEST_KEY) ?? 0) || 0);
    const w = parseWallet(localStorage.getItem(WALLET_KEY));
    setWallet(w);
    const saved = localStorage.getItem(PLAYER_KEY);
    if (saved && isOwned(w, saved)) {
      setPlayerId(saved);
      setPreviewId(saved);
    }
    setNick(localStorage.getItem(NICK_KEY) ?? "");
    const m = localStorage.getItem(MUTE_KEY) === "1";
    setMutedState(m);
    setMuted(m);
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>)["__game"] = { audioLevel, sim: sim.current };
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 1600);
    return () => clearTimeout(id);
  }, [toast]);

  const onHud = useCallback((s: number, c: number) => setHud({ score: s, coins: c }), []);
  const onReady = useCallback(() => setReady(true), []);
  const onEvent = useCallback((e: SimEvent) => {
    const text = TOASTS[e];
    if (text) setToast({ text, n: Date.now() });
  }, []);
  const onPhase = useCallback((p: Phase) => {
    setPhase(p);
    if (p === "caught") {
      const sc = score(sim.current);
      const gain = coinsEarned(sim.current);
      setHud({ score: sc, coins: sim.current.coins });
      setEarned(gain);
      setWallet((w) => {
        const nw = { ...w, coins: w.coins + gain };
        localStorage.setItem(WALLET_KEY, JSON.stringify(nw));
        return nw;
      });
      setBest((b) => {
        const nb = Math.max(b, sc);
        localStorage.setItem(BEST_KEY, String(nb));
        return nb;
      });
    }
  }, []);

  const play = useCallback(() => {
    initAudio();
    actions.current.length = 0;
    startRun(sim.current, Math.floor(Math.random() * 1e9), player.perk?.effect ?? {});
    setHud({ score: 0, coins: 0 });
    setSent(false);
    setToast(null);
    setPhase("run");
  }, [player]);

  const toMenu = useCallback(() => {
    Object.assign(sim.current, createSim());
    setPreviewId(playerId);
    setPhase("menu");
  }, [playerId]);

  const choose = (id: string) => {
    setPreviewId(id);
    if (isOwned(wallet, id)) {
      setPlayerId(id);
      localStorage.setItem(PLAYER_KEY, id);
    }
  };

  const buy = () => {
    const nw = buyPlayer(wallet, preview.id);
    if (!nw) return;
    setWallet(nw);
    localStorage.setItem(WALLET_KEY, JSON.stringify(nw));
    setPlayerId(preview.id);
    localStorage.setItem(PLAYER_KEY, preview.id);
    audioEvent("copa");
  };

  const toggleMute = () => {
    initAudio();
    const m = !muted;
    setMutedState(m);
    setMuted(m);
    localStorage.setItem(MUTE_KEY, m ? "1" : "0");
  };

  const cleanNick = nick.trim().slice(0, 14);
  const submit = useMutation({
    mutationFn: () => sendScore(cleanNick, hud.score, player.id),
    onSuccess: () => {
      localStorage.setItem(NICK_KEY, cleanNick);
      setSent(true);
      void queryClient.invalidateQueries({ queryKey: SCORES_KEY });
    },
  });

  // Keyboard
  useEffect(() => {
    const map: Record<string, Action> = {
      ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
      ArrowUp: "jump", KeyW: "jump", Space: "jump", ArrowDown: "roll", KeyS: "roll",
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const a = map[e.code];
      if (a) {
        e.preventDefault();
        if (!e.repeat && sim.current.phase === "run") actions.current.push(a);
      } else if (e.code === "Enter" && sim.current.phase !== "run" && isOwned(wallet, playerId)) play();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [play, wallet, playerId]);

  // Swipes
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    initAudio();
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

  const muteBtn = (
    <button
      type="button"
      onClick={toggleMute}
      aria-label={muted ? "Ligar som" : "Desligar som"}
      aria-pressed={!muted}
      className="pointer-events-auto flex size-11 items-center justify-center rounded-full bg-ink/70 text-white"
    >
      {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
    </button>
  );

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
        <Scene sim={sim} actions={actions} player={shown} onHud={onHud} onPhase={onPhase} onEvent={onEvent} onReady={onReady} />
      </Canvas>

      {phase === "run" && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-4 font-display text-white">
          <div className="rounded-2xl bg-ink/70 px-4 py-2 text-2xl" aria-label="Pontos">
            {hud.score}
          </div>
          {muteBtn}
          <div className="flex items-center gap-2 rounded-2xl bg-ink/70 px-4 py-2 text-2xl" aria-label="Moedas">
            <Coin />
            {hud.coins}
          </div>
        </div>
      )}

      {phase === "run" && toast && (
        <div key={toast.n} className="pointer-events-none absolute inset-x-0 top-24 flex justify-center px-4">
          <div className="animate-in zoom-in-50 fade-in rounded-2xl bg-sun px-5 py-2 text-center font-display text-xl text-ink shadow-xl">
            {toast.text}
          </div>
        </div>
      )}

      {phase === "menu" && (
        <div className="absolute inset-0 flex flex-col items-center justify-between p-4 pb-8 text-center">
          <div className="flex w-full items-start justify-between">
            {muteBtn}
            <div className="flex items-center gap-2 rounded-full bg-ink/75 px-4 py-2 font-display text-white" aria-label="Suas moedas">
              <Coin />
              {wallet.coins}
            </div>
          </div>
          <div className="-mt-4">
            <h1 className="game-title text-5xl sm:text-8xl">
              NEYMAR
              <br />
              RUN
            </h1>
            <p className="mt-4 inline-block rounded-full bg-ink/70 px-4 py-1 font-display text-sm text-white">
              Recorde: {best}
            </p>
          </div>

          <div className="w-full max-w-md">
            <p className="mb-2 min-h-8 rounded-xl bg-ink/75 px-3 py-1.5 text-xs font-bold text-white">
              {preview.perk ? `${preview.name} — ${preview.perk.label}` : "Escolha seu jogador ou libere uma lenda"}
            </p>
            <div className="mb-3 grid grid-cols-5 gap-1.5">
              {PLAYERS.map((p) => {
                const owned = isOwned(wallet, p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => choose(p.id)}
                    aria-pressed={p.id === previewId}
                    aria-label={owned ? p.name : `${p.name}, trancado, ${p.price} moedas`}
                    className={`relative flex flex-col items-center gap-0.5 rounded-xl border-2 bg-ink/75 px-0.5 py-1.5 text-white transition ${
                      p.id === previewId ? "scale-105 border-sun" : "border-transparent"
                    }`}
                  >
                    <span
                      className={`flex size-8 items-center justify-center rounded-md font-display text-xs ${owned ? "" : "opacity-45"}`}
                      style={{ background: p.stripes ? `repeating-linear-gradient(90deg, ${p.stripes} 0 6px, ${p.shirt} 6px 12px)` : p.shirt, color: p.text }}
                    >
                      {p.number}
                    </span>
                    {!owned && (
                      <span className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-sun text-ink">
                        <Lock className="size-3" strokeWidth={3} />
                      </span>
                    )}
                    <span className="w-full truncate text-[10px] font-bold leading-tight">{p.name}</span>
                    <span className="text-[10px] font-bold leading-tight text-sun">{owned ? " " : p.price}</span>
                  </button>
                );
              })}
            </div>
            {previewOwned ? (
              <button type="button" onClick={play} className="game-btn w-full px-8 py-3.5 text-3xl">
                JOGAR
              </button>
            ) : missing === 0 ? (
              <button type="button" onClick={buy} className="game-btn w-full px-6 py-3.5 text-xl">
                LIBERAR {preview.name.toUpperCase()} · {preview.price}
              </button>
            ) : (
              <button type="button" disabled className="w-full rounded-2xl bg-ink/85 px-6 py-3.5 font-display text-lg text-white/80">
                <Lock className="mr-2 inline size-5 align-[-3px]" />
                FALTAM {missing} MOEDAS
              </button>
            )}
            <button
              type="button"
              onClick={() => setBoard(true)}
              className="mt-3 inline-flex items-center gap-2 rounded-full bg-ink/75 px-5 py-2 font-display text-sm text-white"
            >
              <Trophy className="size-4 text-sun" />
              PLACAR ONLINE
            </button>
            <p className="mt-2 text-[11px] font-semibold text-white drop-shadow-md">
              Deslize: lados, cima (pular), baixo (carrinho). Teclado: setas.
            </p>
          </div>
        </div>
      )}

      {phase === "caught" && (
        <div className="absolute inset-0 flex items-center justify-center bg-ink/55 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-ink/90 p-5 text-center text-white shadow-2xl">
            <div className="mx-auto mb-2 h-14 w-10 -rotate-12 rounded-md bg-card-red shadow-lg" />
            <h2 className="font-display text-3xl text-sun">CARTÃO VERMELHO!</h2>
            <p className="mt-1 text-sm opacity-80">O juiz pegou o {player.name}.</p>
            <div className="my-4 grid grid-cols-3 gap-2 font-display">
              <div className="rounded-xl bg-white/10 p-2">
                <div className="text-[10px] opacity-70">PONTOS</div>
                <div className="text-xl">{hud.score}</div>
              </div>
              <div className="rounded-xl bg-white/10 p-2">
                <div className="text-[10px] opacity-70">MOEDAS</div>
                <div className="text-xl">+{earned}</div>
              </div>
              <div className="rounded-xl bg-white/10 p-2">
                <div className="text-[10px] opacity-70">RECORDE</div>
                <div className="text-xl">{best}</div>
              </div>
            </div>
            <p className="mb-3 text-xs opacity-80">
              Bolas de Ouro: {sim.current.bolas} · Copas: {sim.current.copas} · Carteira: {wallet.coins} moedas
            </p>

            {hud.score > 0 &&
              (sent ? (
                <p className="mb-3 rounded-xl bg-pitch/40 py-2 text-sm font-bold">Pontuação enviada para o placar!</p>
              ) : (
                <form
                  className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (cleanNick.length >= 2 && !submit.isPending) submit.mutate();
                  }}
                >
                  <input
                    value={nick}
                    onChange={(e) => setNick(e.target.value)}
                    maxLength={14}
                    placeholder="Seu apelido"
                    aria-label="Seu apelido"
                    className="min-w-0 rounded-xl bg-white px-3 py-2 text-sm font-bold text-ink select-text"
                  />
                  <button
                    type="submit"
                    disabled={cleanNick.length < 2 || submit.isPending}
                    className="rounded-xl bg-pitch px-3 py-2 font-display text-sm text-white disabled:opacity-50"
                  >
                    {submit.isPending ? "ENVIANDO" : "ENVIAR"}
                  </button>
                  {submit.isError && (
                    <p className="col-span-2 text-xs text-sun">Não deu para enviar agora. Tente de novo.</p>
                  )}
                </form>
              ))}

            <button type="button" onClick={play} className="game-btn w-full px-6 py-3 text-2xl">
              JOGAR DE NOVO
            </button>
            <div className="mt-4 flex justify-center gap-5 text-sm font-bold">
              <button type="button" onClick={toMenu} className="underline opacity-90">
                Loja e jogadores
              </button>
              <button type="button" onClick={() => setBoard(true)} className="underline opacity-90">
                Ver placar
              </button>
            </div>
          </div>
        </div>
      )}

      {board && <Leaderboard onClose={() => setBoard(false)} />}
    </div>
  );
}
