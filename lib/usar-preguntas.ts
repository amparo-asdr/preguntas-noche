"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Pregunta } from "@/lib/tipos";

export type Conexion = "cargando" | "ok" | "sin-conexion";

// Lee GET /api/preguntas cada `cadaMs`. Si la API no responde (todavía no existe,
// se cayó o devuelve algo raro) no rompe: deja la última lista y avisa "sin-conexion".
export function usePreguntas(cadaMs: number) {
  const [preguntas, setPreguntas] = useState<Pregunta[]>([]);
  const [conexion, setConexion] = useState<Conexion>("cargando");
  const vivo = useRef(true);

  const recargar = useCallback(async () => {
    try {
      const res = await fetch("/api/preguntas", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const datos = (await res.json()) as { preguntas?: Pregunta[] };
      if (!vivo.current) return;
      setPreguntas(Array.isArray(datos.preguntas) ? datos.preguntas : []);
      setConexion("ok");
    } catch {
      if (vivo.current) setConexion("sin-conexion");
    }
  }, []);

  useEffect(() => {
    vivo.current = true;
    const primera = setTimeout(recargar, 0);
    const reloj = setInterval(recargar, cadaMs);
    return () => {
      vivo.current = false;
      clearTimeout(primera);
      clearInterval(reloj);
    };
  }, [recargar, cadaMs]);

  return { preguntas, conexion, recargar, setPreguntas };
}

// Lee el texto de error de la API ({ error }) o arma uno amable.
export async function leerError(res: Response, porDefecto: string) {
  try {
    const datos = (await res.json()) as { error?: string };
    if (datos?.error) return datos.error;
  } catch {}
  if (res.status === 429) return "Mandaste varias seguidas. Espera un par de minutos y prueba de nuevo.";
  return porDefecto;
}
