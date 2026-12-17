export interface PlayerSpec {
  id: string;
  name: string;
  shirtName: string;
  number: string;
  skin: string;
  hair: string;
  hairStyle: "short" | "mohawk";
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
    skin: "#c98f62", hair: "#e9d48a", hairStyle: "mohawk",
    shirt: "#ffd900", accent: "#0a9a3c", text: "#0a7a30",
    shorts: "#1c46b0", socks: "#ffffff", boots: "#ff4fa3",
  },
  {
    id: "vini", name: "Vini Jr", shirtName: "VINI JR", number: "7",
    skin: "#5b3a27", hair: "#141414", hairStyle: "short",
    shirt: "#ffd900", accent: "#0a9a3c", text: "#0a7a30",
    shorts: "#1c46b0", socks: "#ffffff", boots: "#f2f2f2",
  },
  {
    id: "messi", name: "Messi", shirtName: "MESSI", number: "10",
    skin: "#e6b592", hair: "#5a3b22", hairStyle: "short",
    shirt: "#ffffff", stripes: "#74acdf", accent: "#f6b40e", text: "#16233f",
    shorts: "#16233f", socks: "#ffffff", boots: "#f6b40e",
  },
  {
    id: "cr7", name: "CR7", shirtName: "RONALDO", number: "7",
    skin: "#dba77f", hair: "#1c130b", hairStyle: "short",
    shirt: "#c8102e", accent: "#0b6b2e", text: "#ffd900",
    shorts: "#0b6b2e", socks: "#c8102e", boots: "#ffffff",
  },
  {
    id: "mbappe", name: "Mbappé", shirtName: "MBAPPÉ", number: "10",
    skin: "#6d4731", hair: "#141414", hairStyle: "short",
    shirt: "#1f2f73", accent: "#e1202c", text: "#ffffff",
    shorts: "#ffffff", socks: "#e1202c", boots: "#35e0d0",
  },
];

export const REFEREE: PlayerSpec = {
  id: "juiz", name: "Juiz", shirtName: "JUIZ", number: "",
  skin: "#d9a882", hair: "#3a3a3a", hairStyle: "short",
  shirt: "#16161a", accent: "#f2f2f2", text: "#f2f2f2",
  shorts: "#16161a", socks: "#16161a", boots: "#16161a",
};
