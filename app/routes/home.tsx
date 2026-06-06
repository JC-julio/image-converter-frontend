import type { Route } from "./+types/home";
import { Converter } from "../converter/Converter";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Conversor & Otimizador de Imagens" },
    {
      name: "description",
      content:
        "Converta entre JPG, PNG e WebP e comprima imagens localmente, sem serviços externos.",
    },
  ];
}

export default function Home() {
  return <Converter />;
}
