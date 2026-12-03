import type { Metadata } from "next";
import { Sumate } from "@/components/sumate";

export const metadata: Metadata = { title: "Súmate al código · Preguntas de la noche" };

export default function PaginaSumate() {
  return <Sumate />;
}
