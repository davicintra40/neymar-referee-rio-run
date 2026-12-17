// Pure shop rules: legends are bought with coins collected in runs.
import { PLAYERS } from "./players";

export interface Wallet {
  coins: number;
  owned: string[];
}

export const EMPTY_WALLET: Wallet = { coins: 0, owned: [] };

export function isOwned(w: Wallet, id: string): boolean {
  const p = PLAYERS.find((x) => x.id === id);
  return !!p && (p.price === 0 || w.owned.includes(id));
}

/** Returns the wallet after the purchase, or null when it is not allowed. */
export function buyPlayer(w: Wallet, id: string): Wallet | null {
  const p = PLAYERS.find((x) => x.id === id);
  if (!p || isOwned(w, id) || w.coins < p.price) return null;
  return { coins: w.coins - p.price, owned: [...w.owned, id] };
}

export function parseWallet(raw: string | null): Wallet {
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (v && typeof v === "object") {
      const o = v as { coins?: unknown; owned?: unknown };
      return {
        coins: typeof o.coins === "number" && o.coins > 0 ? Math.floor(o.coins) : 0,
        owned: Array.isArray(o.owned) ? o.owned.filter((x): x is string => typeof x === "string") : [],
      };
    }
  } catch {
    // corrupted save: start fresh
  }
  return EMPTY_WALLET;
}
