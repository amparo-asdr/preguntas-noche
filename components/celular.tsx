"use client";

import { useState } from "react";
import { LIMITES, type Pregunta } from "@/lib/tipos";
import { leerError, usePreguntas } from "@/lib/usar-preguntas";
import { useVotante } from "@/lib/usar-votante";
import Link from "next/link";
import { Marca } from "@/components/marca";

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function Celular() {
  const { preguntas, conexion, recargar, setPreguntas } = usePreguntas(3000);
  const { votante, votadas, marcar } = useVotante();

  const enCurso = preguntas.find((p) => p.estado === "respondiendo");
  const abiertas = preguntas.filter((p) => p.estado === "abierta");
  const respondidas = preguntas.filter((p) => p.estado === "respondida");

  async function votar(p: Pregunta) {
    if (!votante || votadas.has(p.id)) return;
    marcar(p.id, true);
    setPreguntas((lista) => lista.map((x) => (x.id === p.id ? { ...x, votos: x.votos + 1 } : x)));
    try {
      const res = await fetch(`/api/preguntas/${p.id}/votar`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ votante }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const { votos } = (await res.json()) as { votos?: number };
      if (typeof votos === "number") setPreguntas((lista) => lista.map((x) => (x.id === p.id ? { ...x, votos } : x)));
    } catch {
      marcar(p.id, false);
      recargar();
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[560px] flex-col px-5 pb-16 pt-6">
      <header className="flex items-center justify-between border-b border-[var(--tinta)] pb-3">
        <Marca className="text-[15px]" />
        <span className="text-[13px] font-light text-[var(--gris)]">Noche 02</span>
      </header>

      <h1 className="mt-6 text-[34px] font-black leading-[1.02] tracking-[-0.02em]">Preguntas de la noche</h1>
      <p className="mt-2 text-[17px] font-light leading-snug">
        Escribe lo que quieres que respondamos. Después vota las de los demás: la más votada sale primero en la pantalla.
      </p>
      {abiertas.length > 0 && (
        <a href="#votar" className="mt-3 inline-block border-b-2 border-[var(--ambar)] text-[15px] font-black">
          Ver las {abiertas.length} {abiertas.length === 1 ? "pregunta" : "preguntas"} y votar
        </a>
      )}

      <Formulario votante={votante} onEnviada={(p) => { setPreguntas((lista) => [...lista, p]); recargar(); }} />

      {enCurso && (
        <section className="mt-10">
          <Rotulo>Respondiendo ahora</Rotulo>
          <div className="mt-2 border-l-[6px] border-[var(--ambar)] bg-[var(--tinta)] px-4 py-4 text-white">
            <p className="text-[20px] font-black leading-tight">{enCurso.texto}</p>
            {enCurso.nombre && <p className="mt-2 text-[14px] font-light opacity-80">{enCurso.nombre}</p>}
          </div>
        </section>
      )}

      <section id="votar" className="mt-10 scroll-mt-4">
        <div className="flex items-baseline justify-between">
          <Rotulo>Vota las que quieres escuchar</Rotulo>
          {abiertas.length > 0 && <span className="cifra text-[13px] font-light text-[var(--gris)]">{abiertas.length}</span>}
        </div>

        {abiertas.length === 0 ? (
          <Vacio conexion={conexion} />
        ) : (
          <ul className="mt-2 divide-y divide-[#e5e5e5] border-y border-[#e5e5e5]">
            {abiertas.map((p) => (
              <Fila key={p.id} p={p} votada={votadas.has(p.id)} listo={!!votante} onVotar={() => votar(p)} />
            ))}
          </ul>
        )}
      </section>

      {respondidas.length > 0 && (
        <section className="mt-10">
          <Rotulo>Ya respondidas</Rotulo>
          <ul className="mt-2 divide-y divide-[#e5e5e5] border-y border-[#e5e5e5]">
            {respondidas.map((p) => (
              <li key={p.id} className="py-3 text-[var(--gris)]">
                <p className="text-[16px] font-light leading-snug line-through decoration-[var(--ambar)] decoration-2">{p.texto}</p>
                <p className="cifra mt-1 text-[13px] font-light">{p.nombre ? `${p.nombre} · ` : ""}{p.votos} {p.votos === 1 ? "voto" : "votos"}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Link href="/sumate" className="mt-12 self-center text-[14px] font-light text-[var(--gris)] underline decoration-[var(--ambar)] decoration-2 underline-offset-4">
        Súmate a editar esta app
      </Link>
    </main>
  );
}

function Rotulo({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[13px] font-black uppercase tracking-[0.08em]">{children}</h2>;
}

function Vacio({ conexion }: { conexion: string }) {
  return (
    <div className="mt-2 border border-dashed border-[#cfcfcf] px-4 py-6 text-center">
      <p className="text-[16px] font-black">
        {conexion === "cargando" ? "Cargando las preguntas" : "Todavía no hay preguntas"}
      </p>
      <p className="mt-1 text-[14px] font-light text-[var(--gris)]">
        {conexion === "sin-conexion"
          ? "Estamos conectando con la sala. Igual puedes escribir la tuya arriba."
          : "Escribe la primera arriba."}
      </p>
    </div>
  );
}

function Fila({ p, votada, listo, onVotar }: { p: Pregunta; votada: boolean; listo: boolean; onVotar: () => void }) {
  return (
    <li className="flex items-stretch gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="break-words text-[17px] font-normal leading-snug">{p.texto}</p>
        {p.nombre && <p className="mt-1 text-[13px] font-light text-[var(--gris)]">{p.nombre}</p>}
      </div>
      <button
        type="button"
        onClick={onVotar}
        disabled={!listo || votada}
        aria-pressed={votada}
        aria-label={votada ? `Ya votaste. ${p.votos} votos` : `Votar. ${p.votos} votos`}
        className={`flex w-[64px] shrink-0 flex-col items-center justify-center border-2 border-[var(--tinta)] py-2 transition-colors ${
          votada ? "bg-[var(--ambar)]" : "bg-white active:bg-[var(--ambar)]"
        }`}
      >
        <span className="cifra text-[22px] font-black leading-none">{p.votos}</span>
        <span className="mt-1 text-[11px] font-black uppercase tracking-[0.06em]">{votada ? "Votaste" : "Votar"}</span>
      </button>
    </li>
  );
}

function Formulario({ votante, onEnviada }: { votante: string | null; onEnviada: (p: Pregunta) => void }) {
  const [texto, setTexto] = useState("");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const limpio = texto.trim();
  const correoMalo = correo.trim() !== "" && !CORREO_VALIDO.test(correo.trim());

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    if (limpio.length < 3) return setError("Escribe tu pregunta (al menos unas palabras).");
    if (correoMalo) return setError("Revisa el correo: le falta algo.");
    setEnviando(true);
    try {
      const res = await fetch("/api/preguntas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          texto: limpio,
          nombre: nombre.trim() || undefined,
          correo: correo.trim() || undefined,
          votante: votante ?? undefined,
        }),
      });
      if (!res.ok) throw new Error(await leerError(res, "No pude mandar tu pregunta. Prueba de nuevo en un momento."));
      const { pregunta } = (await res.json()) as { pregunta?: Pregunta };
      if (pregunta) onEnviada(pregunta);
      setTexto("");
      setOk(correo.trim() ? "Listo, quedó en la lista. Te aviso por correo cuando la responda." : "Listo, quedó en la lista. Ahora vota las que más te interesan.");
    } catch (err) {
      setError(err instanceof Error && err.message.length > 3 ? err.message : "No pude mandar tu pregunta. Prueba de nuevo en un momento.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="mt-6 border-2 border-[var(--tinta)] p-4" noValidate>
      <label htmlFor="texto" className="text-[13px] font-black uppercase tracking-[0.08em]">Tu pregunta</label>
      <textarea
        id="texto"
        value={texto}
        onChange={(e) => { setTexto(e.target.value.slice(0, LIMITES.texto)); setOk(null); }}
        rows={3}
        maxLength={LIMITES.texto}
        placeholder="Por ejemplo: cómo hago que mi app mande correos"
        className="mt-2 block w-full resize-none border border-[#bdbdbd] bg-white px-3 py-3 text-[18px] font-normal leading-snug outline-none placeholder:text-[#9a9a9a] focus:border-[var(--tinta)]"
      />
      <p className="cifra mt-1 text-right text-[12px] font-light text-[var(--gris)]">{texto.length}/{LIMITES.texto}</p>

      <label htmlFor="nombre" className="mt-2 block text-[14px] font-normal">Tu nombre <span className="font-light text-[var(--gris)]">(opcional)</span></label>
      <input
        id="nombre"
        value={nombre}
        onChange={(e) => setNombre(e.target.value.slice(0, LIMITES.nombre))}
        maxLength={LIMITES.nombre}
        autoComplete="given-name"
        className="mt-1 block w-full border border-[#bdbdbd] bg-white px-3 py-3 text-[17px] outline-none focus:border-[var(--tinta)]"
      />

      <label htmlFor="correo" className="mt-3 block text-[14px] font-normal">Tu correo <span className="font-light text-[var(--gris)]">(opcional, te aviso cuando la responda)</span></label>
      <input
        id="correo"
        type="email"
        inputMode="email"
        autoComplete="email"
        value={correo}
        onChange={(e) => setCorreo(e.target.value)}
        className={`mt-1 block w-full border bg-white px-3 py-3 text-[17px] outline-none focus:border-[var(--tinta)] ${correoMalo ? "border-[var(--rojo)]" : "border-[#bdbdbd]"}`}
      />

      <button
        type="submit"
        disabled={enviando}
        className="mt-4 block w-full bg-[var(--ambar)] px-4 py-4 text-[18px] font-black text-[var(--tinta)] active:bg-[var(--tinta)] active:text-white disabled:opacity-60"
      >
        {enviando ? "Enviando" : "Enviar pregunta"}
      </button>

      <div aria-live="polite">
        {error && <p className="mt-3 text-[15px] font-normal text-[var(--rojo)]">{error}</p>}
        {ok && <p className="mt-3 border-l-[6px] border-[var(--ambar)] pl-3 text-[15px] font-normal">{ok}</p>}
      </div>
    </form>
  );
}
