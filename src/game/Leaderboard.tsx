import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PLAYERS } from "./players";

export const SCORES_KEY = ["scores", "top"] as const;

async function fetchTop() {
  const { data, error } = await supabase
    .from("scores")
    .select("id, nickname, score, player")
    .order("score", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(20);
  if (error) throw error;
  return data;
}

export async function sendScore(nickname: string, score: number, player: string): Promise<void> {
  const { error } = await supabase.from("scores").insert({ nickname, score, player });
  if (error) throw error;
}

export function Leaderboard({ onClose }: { onClose: () => void }) {
  const { data, isPending, isError } = useQuery({ queryKey: SCORES_KEY, queryFn: fetchTop });
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-ink/70 p-4">
      <div className="flex max-h-full w-full max-w-sm flex-col rounded-3xl bg-ink/95 p-5 text-white shadow-2xl">
        <h2 className="text-center font-display text-2xl text-sun">PLACAR ONLINE</h2>
        <p className="mb-3 text-center text-xs opacity-70">Os 20 melhores do mundo</p>
        <div className="min-h-24 flex-1 overflow-y-auto touch-pan-y">
          {isPending && <p className="py-6 text-center text-sm opacity-80">Carregando…</p>}
          {isError && <p className="py-6 text-center text-sm">Não deu para carregar o placar agora.</p>}
          {data && data.length === 0 && (
            <p className="py-6 text-center text-sm opacity-80">Ninguém no placar ainda. Seja o primeiro!</p>
          )}
          <ol>
            {data?.map((r, i) => (
              <li
                key={r.id}
                className={`grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${
                  i < 3 ? "bg-sun/15" : i % 2 ? "bg-white/5" : ""
                }`}
              >
                <span className={`font-display ${i < 3 ? "text-sun" : "opacity-70"}`}>{i + 1}º</span>
                <span className="min-w-0">
                  <span className="block truncate font-bold">{r.nickname}</span>
                  <span className="block truncate text-[10px] opacity-60">
                    {PLAYERS.find((p) => p.id === r.player)?.name ?? ""}
                  </span>
                </span>
                <span className="font-display">{r.score}</span>
              </li>
            ))}
          </ol>
        </div>
        <button type="button" onClick={onClose} className="game-btn mt-4 w-full px-6 py-3 text-xl">
          FECHAR
        </button>
      </div>
    </div>
  );
}
