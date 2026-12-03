"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Estado, Pregunta } from "@/lib/tipos";
import { leerError, usePreguntas } from "@/lib/usar-preguntas";
import { Marca } from "@/components/marca";

type Cambio = { estado: Estado } | { oculta: true };

export function Moderar() {
  // El token no queda en la barra de direcciones: se guarda en la pestaña y se limpia la URL (BLINDAJE.md, punto 2).
  const deUrl = useSearchParams().get("token");
  const [token, setToken] = useState("");
  useEffect(() => {
    if (deUrl) {
      sessionStorage.setItem("noche-moderar", deUrl);
      window.history.replaceState(null, "", "/moderar");
    }
    // sessionStorage solo existe en el navegador: se lee después de montar para no romper la hidratación.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(deUrl || sessionStorage.getItem("noche-moderar") || "");
  }, [deUrl]);
  const { preguntas, conexion, recargar, setPreguntas } = usePreguntas(2000);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [porOcultar, setPorOcultar] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function cambiar(p: Pregunta, cambio: Cambio) {
    setOcupada(p.id);
    setAviso(null);
    try {
      const res = await fetch(`/api/preguntas/${p.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-moderar": token },
        body: JSON.stringify(cambio),
      });
      if (!res.ok) {
        throw new Error(
          res.status === 401
            ? "La llave del link no sirve. Abre el link de moderar que te pasaron, completo."
            : await leerError(res, "No se pudo guardar el cambio. Prueba de nuevo."),
        );
      }
      if ("oculta" in cambio) setPreguntas((l) => l.filter((x) => x.id !== p.id));
      else
        setPreguntas((l) =>
          l.map((x) =>
            x.id === p.id
              ? { ...x, estado: cambio.estado }
              : cambio.estado === "respondiendo" && x.estado === "respondiendo"
                ? { ...x, estado: "abierta" }
                : x,
          ),
        );
      return true;
    } catch (err) {
      setAviso(err instanceof Error ? err.message : "No se pudo guardar el cambio.");
      return false;
    } finally {
      setOcupada(null);
      recargar();
    }
  }

  if (!token) {
    return (
      <Marco>
        <p className="mt-8 text-[22px] font-black leading-tight">Falta la llave para moderar.</p>
        <p className="mt-2 text-[16px] font-light">Abre el link completo que termina en <span className="font-normal">?token=…</span></p>
      </Marco>
    );
  }

  const enCurso = preguntas.filter((p) => p.estado === "respondiendo");
  const abiertas = preguntas.filter((p) => p.estado === "abierta").sort((a, b) => b.votos - a.votos || a.creado_en.localeCompare(b.creado_en));
  const respondidas = preguntas.filter((p) => p.estado === "respondida");

  return (
    <Marco>
      {aviso && <p className="mt-4 border-l-[6px] border-[var(--rojo)] pl-3 text-[15px] font-normal text-[var(--rojo)]" role="alert">{aviso}</p>}

      <Bloque titulo="En pantalla ahora" cuenta={enCurso.length}>
        {enCurso.length === 0 ? (
          <p className="py-4 text-[15px] font-light text-[var(--gris)]">Nada. La tele muestra la más votada. Toca «Responder ahora» en una de abajo.</p>
        ) : (
          enCurso.map((p) => (
            <Fila key={p.id} p={p} destacada>
              <Boton principal onClick={() => cambiar(p, { estado: "respondida" })} ocupada={ocupada === p.id}>Respondida</Boton>
              <Boton onClick={() => cambiar(p, { estado: "abierta" })} ocupada={ocupada === p.id}>Volver a la fila</Boton>
            </Fila>
          ))
        )}
      </Bloque>

      <Bloque titulo="En la fila, por votos" cuenta={abiertas.length}>
        {abiertas.length === 0 ? (
          <p className="py-4 text-[15px] font-light text-[var(--gris)]">
            {conexion === "sin-conexion" ? "No hay conexión con la API todavía. Se reintenta solo cada 2 segundos." : conexion === "cargando" ? "Cargando." : "No hay preguntas en la fila."}
          </p>
        ) : (
          abiertas.map((p) => (
            <Fila key={p.id} p={p}>
              <Boton principal onClick={() => cambiar(p, { estado: "respondiendo" })} ocupada={ocupada === p.id}>Responder ahora</Boton>
              <Boton onClick={() => cambiar(p, { estado: "respondida" })} ocupada={ocupada === p.id}>Respondida</Boton>
              {porOcultar === p.id ? (
                <Boton peligro onClick={() => { setPorOcultar(null); cambiar(p, { oculta: true }); }} ocupada={ocupada === p.id}>Sí, ocultar</Boton>
              ) : (
                <Boton onClick={() => setPorOcultar(p.id)} ocupada={ocupada === p.id}>Ocultar</Boton>
              )}
            </Fila>
          ))
        )}
      </Bloque>

      {respondidas.length > 0 && (
        <Bloque titulo="Respondidas" cuenta={respondidas.length}>
          {respondidas.map((p) => (
            <Fila key={p.id} p={p} apagada>
              <Boton onClick={() => cambiar(p, { estado: "abierta" })} ocupada={ocupada === p.id}>Volver a la fila</Boton>
            </Fila>
          ))}
        </Bloque>
      )}
    </Marco>
  );
}

function Marco({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-[880px] px-5 pb-16 pt-6">
      <header className="flex items-center justify-between border-b border-[var(--tinta)] pb-3">
        <Marca className="text-[15px]" />
        <span className="text-[13px] font-black uppercase tracking-[0.08em]">Moderar</span>
      </header>
      {children}
    </main>
  );
}

function Bloque({ titulo, cuenta, children }: { titulo: string; cuenta: number; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <div className="flex items-baseline justify-between border-b-2 border-[var(--tinta)] pb-1">
        <h2 className="text-[13px] font-black uppercase tracking-[0.08em]">{titulo}</h2>
        <span className="cifra text-[13px] font-light text-[var(--gris)]">{cuenta}</span>
      </div>
      <ul className="divide-y divide-[#e5e5e5]">{children}</ul>
    </section>
  );
}

function Fila({ p, destacada, apagada, children }: { p: Pregunta; destacada?: boolean; apagada?: boolean; children: React.ReactNode }) {
  return (
    <li className={`py-4 ${destacada ? "border-l-[6px] border-[var(--ambar)] pl-3" : ""} ${apagada ? "text-[var(--gris)]" : ""}`}>
      <div className="flex items-start gap-3">
        <span className="cifra w-[44px] shrink-0 text-[24px] font-black leading-none">{p.votos}</span>
        <div className="min-w-0 flex-1">
          <p className={`break-words leading-snug ${destacada ? "text-[20px] font-black" : "text-[17px] font-normal"}`}>{p.texto}</p>
          <p className="mt-1 text-[13px] font-light text-[var(--gris)]">{p.nombre ?? "Anónima"}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 pl-[56px]">{children}</div>
    </li>
  );
}

function Boton({ children, onClick, principal, peligro, ocupada }: { children: React.ReactNode; onClick: () => void; principal?: boolean; peligro?: boolean; ocupada?: boolean }) {
  const estilo = peligro
    ? "border-[var(--rojo)] bg-[var(--rojo)] text-white"
    : principal
      ? "border-[var(--tinta)] bg-[var(--ambar)] text-[var(--tinta)]"
      : "border-[var(--tinta)] bg-white text-[var(--tinta)]";
  return (
    <button type="button" onClick={onClick} disabled={ocupada} className={`border-2 px-4 py-2 text-[15px] font-black disabled:opacity-50 ${estilo}`}>
      {children}
    </button>
  );
}
