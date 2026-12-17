import { createFileRoute } from "@tanstack/react-router";
import { Game } from "@/game/Game";

const DESC =
  "Neymar Run: corrida infinita em 3D. Desvie dos ônibus, pule as barreiras, colete moedas e não deixe o juiz te pegar!";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Neymar Run — fuja do juiz!" },
      { name: "description", content: DESC },
      { property: "og:title", content: "Neymar Run — fuja do juiz!" },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Game,
});
