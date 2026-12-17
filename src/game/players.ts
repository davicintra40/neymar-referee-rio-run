import type { Perks } from "./sim";

export interface PlayerSpec {
  /** Small ability of a legend, with the text shown in the shop. */
  perk?: { label: string; effect: Partial<Perks> };
  id: string;
  name: string;
  shirtName: string;
  number: string;
  skin: string;
  hair: string;
  hairStyle: "short" | "mohawk" | "curly" | "long" | "tuft" | "bald";
  /** Price in game coins; 0 means free from the start. */
  price: number;
  shirt: string;
  stripes?: string;
  accent: string;
  text: string;
  shorts: string;
  socks: string;
  boots: string;
}

export const PLAYERS: PlayerSpec[] = [
  {
    id: "neymar", name: "Neymar", shirtName: "NEYMAR JR", number: "10",
    skin: "#c98f62", hair: "#e9d48a", hairStyle: "mohawk", price: 0,
    shirt: "#ffd900", accent: "#0a9a3c", text: "#0a7a30",
    shorts: "#1c46b0", socks: "#ffffff", boots: "#ff4fa3",
  },
  {
    id: "vini", name: "Vini Jr", shirtName: "VINI JR", number: "7",
    skin: "#5b3a27", hair: "#141414", hairStyle: "short", price: 0,
    shirt: "#ffd900", accent: "#0a9a3c", text: "#0a7a30",
    shorts: "#1c46b0", socks: "#ffffff", boots: "#f2f2f2",
  },
  {
    id: "messi", name: "Messi", shirtName: "MESSI", number: "10",
    skin: "#e6b592", hair: "#5a3b22", hairStyle: "short", price: 0,
    shirt: "#ffffff", stripes: "#74acdf", accent: "#f6b40e", text: "#16233f",
    shorts: "#16233f", socks: "#ffffff", boots: "#f6b40e",
  },
  {
    id: "cr7", name: "CR7", shirtName: "RONALDO", number: "7",
    skin: "#dba77f", hair: "#1c130b", hairStyle: "short", price: 0,
    shirt: "#c8102e", accent: "#0b6b2e", text: "#ffd900",
    shorts: "#0b6b2e", socks: "#c8102e", boots: "#ffffff",
  },
  {
    id: "mbappe", name: "Mbappé", shirtName: "MBAPPÉ", number: "10",
    skin: "#6d4731", hair: "#141414", hairStyle: "short", price: 0,
    shirt: "#1f2f73", accent: "#e1202c", text: "#ffffff",
    shorts: "#ffffff", socks: "#e1202c", boots: "#35e0d0",
  },
  {
    id: "zidane",
    perk: { label: "Visão de jogo: pega moedas de mais longe", effect: { magnet: 1.8 } }, name: "Zidane", shirtName: "ZIDANE", number: "10",
    skin: "#e0b08c", hair: "#2a2a2a", hairStyle: "bald", price: 1000,
    shirt: "#1f3fa8", accent: "#ffffff", text: "#ffffff",
    shorts: "#ffffff", socks: "#e1202c", boots: "#16161a",
  },
  {
    id: "fenomeno",
    perk: { label: "Faro de gol: +20% de pontos por distância", effect: { scoreMult: 1.2 } }, name: "Ronaldo", shirtName: "RONALDO", number: "9",
    skin: "#b98258", hair: "#141414", hairStyle: "tuft", price: 1500,
    shirt: "#ffd900", accent: "#0a9a3c", text: "#0a7a30",
    shorts: "#1c46b0", socks: "#ffffff", boots: "#c9ced8",
  },
  {
    id: "ronaldinho",
    perk: { label: "Ginga: troca de faixa mais rápido", effect: { laneSnap: 1.6 } }, name: "Ronaldinho", shirtName: "RONALDINHO", number: "10",
    skin: "#8a5a3c", hair: "#141414", hairStyle: "long", price: 2000,
    shirt: "#ffd900", accent: "#0a9a3c", text: "#0a7a30",
    shorts: "#1c46b0", socks: "#ffffff", boots: "#ffffff",
  },
  {
    id: "maradona",
    perk: { label: "Mão de Deus: escapa da primeira batida", effect: { shields: 1 } }, name: "Maradona", shirtName: "MARADONA", number: "10",
    skin: "#d6a37c", hair: "#17120e", hairStyle: "curly", price: 3500,
    shirt: "#ffffff", stripes: "#74acdf", accent: "#16233f", text: "#16233f",
    shorts: "#16161a", socks: "#ffffff", boots: "#16161a",
  },
  {
    id: "pele",
    perk: { label: "Rei do futebol: ganha moedas em dobro", effect: { coinMult: 2 } }, name: "Pelé", shirtName: "PELÉ", number: "10",
    skin: "#4a2f20", hair: "#101010", hairStyle: "short", price: 5000,
    shirt: "#ffd900", accent: "#0a9a3c", text: "#0a7a30",
    shorts: "#1c46b0", socks: "#ffffff", boots: "#16161a",
  },
];

export const REFEREE: PlayerSpec = {
  id: "juiz", name: "Juiz", shirtName: "JUIZ", number: "",
  skin: "#d9a882", hair: "#3a3a3a", hairStyle: "short", price: 0,
  shirt: "#16161a", accent: "#f2f2f2", text: "#f2f2f2",
  shorts: "#16161a", socks: "#16161a", boots: "#16161a",
};
