import { Suspense } from "react";
import type { Metadata } from "next";
import { Moderar } from "@/components/moderar";

export const metadata: Metadata = { title: "Moderar · Preguntas de la noche", robots: { index: false, follow: false } };

// Moderar lee ?token= de la URL: con Cache Components eso va dentro de Suspense.
export default function PaginaModerar() {
  return (
    <Suspense fallback={<main className="p-6 text-[15px] font-light">Cargando</main>}>
      <Moderar />
    </Suspense>
  );
}
