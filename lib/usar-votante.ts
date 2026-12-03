"use client";

import { useCallback, useEffect, useState } from "react";

const CLAVE_VOTANTE = "noche-votante";
const CLAVE_VOTADAS = "noche-votadas";

// crypto.randomUUID solo existe en https o localhost; por la IP de la red local no está.
function idAlAzar() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function leer(clave: string) {
  try {
    return window.localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function guardar(clave: string, valor: string) {
  try {
    window.localStorage.setItem(clave, valor);
  } catch {}
}

// El id del celular (para votar una sola vez por pregunta) y qué preguntas ya votó.
// Todo se crea después de montar: así la página se puede prerenderizar sin azar.
export function useVotante() {
  const [votante, setVotante] = useState<string | null>(null);
  const [votadas, setVotadas] = useState<Set<string>>(new Set());

  useEffect(() => {
    const listo = setTimeout(() => {
      let id = leer(CLAVE_VOTANTE);
      if (!id) {
        id = idAlAzar();
        guardar(CLAVE_VOTANTE, id);
      }
      setVotante(id);
      try {
        const lista = JSON.parse(leer(CLAVE_VOTADAS) ?? "[]");
        if (Array.isArray(lista)) setVotadas(new Set(lista.filter((x) => typeof x === "string")));
      } catch {}
    }, 0);
    return () => clearTimeout(listo);
  }, []);

  const marcar = useCallback((id: string, votada: boolean) => {
    setVotadas((antes) => {
      const nuevas = new Set(antes);
      if (votada) nuevas.add(id);
      else nuevas.delete(id);
      guardar(CLAVE_VOTADAS, JSON.stringify([...nuevas]));
      return nuevas;
    });
  }, []);

  return { votante, votadas, marcar };
}
