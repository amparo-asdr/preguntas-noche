"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Marca } from "@/components/marca";
import { leerError } from "@/lib/usar-preguntas";

// Deja solo el usuario aunque lo peguen con @ o con la dirección de su perfil.
function limpiarUsuario(valor: string) {
  return valor
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\/?/i, "")
    .replace(/^[@＠]+/, "")
    .split(/[/?#\s]/)[0];
}

const USUARIO_VALIDO = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export function Sumate() {
  const [usuario, setUsuario] = useState("");
  const [nombre, setNombre] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  const [cuantos, setCuantos] = useState<number | null>(null);

  const contar = useCallback(async () => {
    try {
      const res = await fetch("/api/equipo", { cache: "no-store" });
      if (!res.ok) return;
      const datos = (await res.json()) as { cuantos?: number };
      if (typeof datos.cuantos === "number") setCuantos(datos.cuantos);
    } catch {}
  }, []);

  useEffect(() => {
    const primera = setTimeout(contar, 0);
    const reloj = setInterval(contar, 5000);
    return () => {
      clearTimeout(primera);
      clearInterval(reloj);
    };
  }, [contar]);

  const limpio = limpiarUsuario(usuario);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!limpio) return setError("Escribe tu usuario de GitHub.");
    if (!USUARIO_VALIDO.test(limpio)) return setError("Ese usuario no parece de GitHub: solo letras, números y guiones, hasta 39.");
    setEnviando(true);
    try {
      const res = await fetch("/api/equipo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ usuario: limpio, nombre: nombre.trim() || undefined }),
      });
      if (!res.ok) throw new Error(await leerError(res, "No pude mandar la invitación. Prueba de nuevo en un momento."));
      setListo(true);
      contar();
    } catch (err) {
      setError(err instanceof Error && err.message.length > 3 ? err.message : "No pude mandar la invitación. Prueba de nuevo en un momento.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[560px] flex-col px-5 pb-16 pt-6">
      <header className="flex items-center justify-between border-b border-[var(--tinta)] pb-3">
        <Link href="/" aria-label="Volver a las preguntas"><Marca className="text-[15px]" /></Link>
        <span className="text-[13px] font-light text-[var(--gris)]">Noche 02</span>
      </header>

      <h1 className="mt-6 text-[34px] font-black leading-[1.02] tracking-[-0.02em]">Súmate al código</h1>
      <p className="mt-2 text-[17px] font-light leading-snug">
        Escribe tu usuario de GitHub y te llega una invitación para editar esta app. Acéptala desde el correo de GitHub o en{" "}
        <a href="https://github.com/notifications" target="_blank" rel="noreferrer" className="font-normal underline decoration-[var(--ambar)] decoration-2 underline-offset-2">github.com/notifications</a>.
      </p>
      {cuantos !== null && cuantos > 0 && (
        <p className="cifra mt-3 text-[15px] font-normal">
          <span className="bg-[var(--ambar)] px-1.5 font-black">{cuantos}</span> {cuantos === 1 ? "persona ya se sumó" : "personas ya se sumaron"}
        </p>
      )}

      {listo ? (
        <div className="mt-6 border-2 border-[var(--tinta)] p-4">
          <p className="border-l-[6px] border-[var(--ambar)] pl-3 text-[20px] font-black leading-tight">Listo. En un minuto te llega la invitación de GitHub.</p>
          <p className="mt-3 text-[15px] font-light">
            Invitación para <span className="font-normal">@{limpio}</span>.{" "}
            <button type="button" onClick={() => { setListo(false); setUsuario(""); setNombre(""); }} className="font-normal underline decoration-[var(--ambar)] decoration-2 underline-offset-2">
              Sumar a otra persona
            </button>
          </p>
        </div>
      ) : (
        <form onSubmit={enviar} className="mt-6 border-2 border-[var(--tinta)] p-4" noValidate>
          <label htmlFor="usuario" className="text-[13px] font-black uppercase tracking-[0.08em]">Tu usuario de GitHub</label>
          <div className="mt-2 flex items-stretch border border-[#bdbdbd] bg-white focus-within:border-[var(--tinta)]">
            <span aria-hidden className="flex items-center pl-3 text-[18px] font-light text-[var(--gris)]">@</span>
            <input
              id="usuario"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              onBlur={() => setUsuario(limpio)}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="username"
              placeholder="tu-usuario"
              className="block w-full min-w-0 bg-white py-3 pl-1 pr-3 text-[18px] font-normal outline-none placeholder:text-[#9a9a9a]"
            />
          </div>
          {usuario.trim() !== "" && limpio !== usuario.trim() && (
            <p className="mt-1 text-[13px] font-light text-[var(--gris)]">Se va como <span className="font-normal text-[var(--tinta)]">@{limpio || "…"}</span></p>
          )}

          <label htmlFor="nombre-sumate" className="mt-3 block text-[14px] font-normal">Tu nombre <span className="font-light text-[var(--gris)]">(opcional)</span></label>
          <input
            id="nombre-sumate"
            value={nombre}
            onChange={(e) => setNombre(e.target.value.slice(0, 40))}
            maxLength={40}
            autoComplete="given-name"
            className="mt-1 block w-full border border-[#bdbdbd] bg-white px-3 py-3 text-[17px] outline-none focus:border-[var(--tinta)]"
          />

          <button
            type="submit"
            disabled={enviando}
            className="mt-4 block w-full bg-[var(--ambar)] px-4 py-4 text-[18px] font-black text-[var(--tinta)] active:bg-[var(--tinta)] active:text-white disabled:opacity-60"
          >
            {enviando ? "Enviando" : "Quiero editarla"}
          </button>

          <div aria-live="polite">{error && <p className="mt-3 text-[15px] font-normal text-[var(--rojo)]">{error}</p>}</div>
        </form>
      )}

      <p className="mt-8 text-[14px] font-light text-[var(--gris)]">
        Si no tienes cuenta, créala gratis en{" "}
        <a href="https://github.com/signup" target="_blank" rel="noreferrer" className="font-normal text-[var(--tinta)] underline decoration-[var(--ambar)] decoration-2 underline-offset-2">github.com/signup</a>{" "}
        y vuelve aquí.
      </p>
      <Link href="/" className="mt-4 self-start text-[14px] font-normal underline decoration-[var(--ambar)] decoration-2 underline-offset-2">Volver a las preguntas</Link>
    </main>
  );
}
