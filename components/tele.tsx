"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { Pregunta } from "@/lib/tipos";
import { usePreguntas } from "@/lib/usar-preguntas";
import { Marca } from "@/components/marca";

// La tele es 16:9. Todo se mide en "u": 1u = 1/100 del ancho de una pantalla 16:9
// que cabe en la ventana, así en 1920x1080 1u = 19,2 px y nada se corta en otra proporción.
const u = (n: number) => `min(${n}vw, ${(n * 16) / 9}vh)`;

// Tamaño de la pregunta principal según su largo: corta = gigante, larga = grande igual.
function tamanoPrincipal(texto: string) {
  const n = texto.length;
  if (n <= 50) return u(6.6);
  if (n <= 90) return u(5.4);
  if (n <= 150) return u(4.4);
  if (n <= 210) return u(3.7);
  return u(3.2);
}

// Dirección que va en el QR. Manda NEXT_PUBLIC_DIRECCION_PUBLICA; si no, ?direccion= en la URL;
// si no, la misma dirección con que se abrió la tele.
function useDireccion() {
  const [direccion, setDireccion] = useState<string | null>(null);
  useEffect(() => {
    const listo = setTimeout(() => {
      const porUrl = new URLSearchParams(window.location.search).get("direccion");
      const base = (process.env.NEXT_PUBLIC_DIRECCION_PUBLICA || porUrl || window.location.origin).replace(/\/+$/, "");
      setDireccion(/^https?:\/\//.test(base) ? base : `http://${base}`);
    }, 0);
    return () => clearTimeout(listo);
  }, []);
  return direccion;
}

export function Tele() {
  const { preguntas, conexion } = usePreguntas(2000);
  const direccion = useDireccion();

  const enCurso = preguntas.find((p) => p.estado === "respondiendo");
  const abiertas = preguntas
    .filter((p) => p.estado === "abierta")
    .sort((a, b) => b.votos - a.votos || a.creado_en.localeCompare(b.creado_en));
  const principal = enCurso ?? abiertas[0];
  const siguientes = abiertas.filter((p) => p.id !== principal?.id).slice(0, 4);
  const respondidas = preguntas.filter((p) => p.estado === "respondida").length;
  const escrita = direccion?.replace(/^https?:\/\//, "") ?? "";

  return (
    <main className="flex h-screen w-screen items-center justify-center overflow-hidden bg-white">
      <div
        className="relative flex flex-col text-[var(--tinta)]"
        style={{ width: u(100), height: u(56.25), padding: `${u(2.6)} ${u(3.2)}` }}
      >
        {/* Cabecera */}
        <header className="flex items-end justify-between border-b-[3px] border-[var(--tinta)]" style={{ paddingBottom: u(1) }}>
          <div className="flex items-baseline" style={{ gap: u(1.6) }}>
            <span style={{ fontSize: u(2.2) }}><Marca /></span>
            <span className="font-light" style={{ fontSize: u(1.5) }}>Preguntas de la noche</span>
          </div>
          <span className="cifra font-light text-[var(--gris)]" style={{ fontSize: u(1.2) }}>
            {conexion === "sin-conexion"
              ? "Conectando"
              : `${preguntas.length} ${preguntas.length === 1 ? "pregunta" : "preguntas"}${respondidas ? ` · ${respondidas} respondidas` : ""}`}
          </span>
        </header>

        <div className="flex min-h-0 flex-1" style={{ gap: u(3), paddingTop: u(2.4) }}>
          {/* Izquierda: la pregunta del momento y las que siguen */}
          <section className="flex min-w-0 flex-1 flex-col">
            {principal ? (
              <Principal p={principal} enCurso={!!enCurso} />
            ) : (
              <div className="flex flex-1 flex-col justify-center">
                <p className="font-black uppercase tracking-[0.08em]" style={{ fontSize: u(1.3) }}>
                  <span className="bg-[var(--ambar)]" style={{ padding: `${u(0.3)} ${u(0.7)}` }}>Parte la ronda</span>
                </p>
                <p className="font-black leading-[1.02] tracking-[-0.02em]" style={{ fontSize: u(6.2), marginTop: u(1.6) }}>
                  Todavía no hay preguntas.
                </p>
                <p className="font-light leading-tight" style={{ fontSize: u(2.6), marginTop: u(1.4) }}>
                  Escanea el código con tu celular y manda la primera.
                </p>
              </div>
            )}

            {siguientes.length > 0 && (
              <div style={{ marginTop: u(1.8) }}>
                <p className="font-black uppercase tracking-[0.1em] text-[var(--gris)]" style={{ fontSize: u(1) }}>Lo que viene</p>
                <ol className="grid grid-cols-4 border-t-[2px] border-[var(--tinta)]" style={{ marginTop: u(0.6) }}>
                  {siguientes.map((p, i) => (
                    <li
                      key={p.id}
                      className="flex min-w-0 flex-col border-r border-[#d6d6d6] last:border-r-0"
                      style={{ padding: `${u(0.9)} ${u(1)} 0 ${i === 0 ? 0 : u(1)}` }}
                    >
                      <span className="cifra font-black leading-none" style={{ fontSize: u(2.6) }}>
                        {p.votos}
                        <span className="font-light text-[var(--gris)]" style={{ fontSize: u(1), marginLeft: u(0.4) }}>
                          {p.votos === 1 ? "voto" : "votos"}
                        </span>
                      </span>
                      <span className="line-clamp-3 font-normal leading-snug" style={{ fontSize: u(1.3), marginTop: u(0.6) }}>
                        {p.texto}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>

          {/* Derecha: QR para entrar */}
          <aside className="flex shrink-0 flex-col items-stretch bg-[var(--tinta)] text-white" style={{ width: u(24), padding: u(2) }}>
            <p className="font-black leading-[1.05] tracking-[-0.01em]" style={{ fontSize: u(2.2) }}>
              Pregunta y vota desde tu celular
            </p>
            <div className="bg-white" style={{ marginTop: u(1.6), padding: u(1) }}>
              {direccion ? (
                <QRCodeSVG value={`${direccion}/`} size={512} level="M" marginSize={0} fgColor="#0a0a0a" bgColor="#ffffff" style={{ width: "100%", height: "auto", display: "block" }} />
              ) : (
                <div style={{ aspectRatio: "1 / 1" }} />
              )}
            </div>
            <p className="font-light opacity-80" style={{ fontSize: u(1), marginTop: u(1.4) }}>o entra a</p>
            <p className="break-all font-black text-[var(--ambar)]" style={{ fontSize: escrita.length > 24 ? u(1.5) : u(2) }}>
              {escrita}
            </p>
            <p className="mt-auto font-light opacity-80" style={{ fontSize: u(0.95) }}>
              Para editar el código: <span className="font-black">{escrita ? `${escrita}/sumate` : "/sumate"}</span>
            </p>
          </aside>
        </div>
      </div>
    </main>
  );
}

// Si la pregunta no cabe en su espacio, achica la letra de a poco hasta que entre.
function useAjuste(texto: string) {
  const ref = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ajustar = () => {
      el.style.fontSize = tamanoPrincipal(texto);
      let px = parseFloat(getComputedStyle(el).fontSize);
      const minimo = px * 0.45;
      while (el.scrollHeight > el.clientHeight + 1 && px > minimo) {
        px *= 0.93;
        el.style.fontSize = `${px}px`;
      }
    };
    ajustar();
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, [texto]);
  return ref;
}

function Principal({ p, enCurso }: { p: Pregunta; enCurso: boolean }) {
  const ref = useAjuste(p.texto);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="font-black uppercase tracking-[0.08em]" style={{ fontSize: u(1.3) }}>
        <span
          className={enCurso ? "bg-[var(--ambar)] text-[var(--tinta)]" : "bg-[var(--tinta)] text-white"}
          style={{ padding: `${u(0.3)} ${u(0.7)}` }}
        >
          {enCurso ? "Respondiendo ahora" : "La más votada"}
        </span>
      </p>
      <p
        ref={ref}
        className="min-h-0 flex-1 overflow-hidden break-words font-black leading-[1.04] tracking-[-0.02em]"
        style={{ fontSize: tamanoPrincipal(p.texto), marginTop: u(1.6) }}
      >
        {p.texto}
      </p>
      <p className="cifra shrink-0 font-light" style={{ fontSize: u(1.6), paddingTop: u(1) }}>
        {p.nombre ? <span className="font-normal">{p.nombre}</span> : <span className="text-[var(--gris)]">Anónima</span>}
        <span className="text-[var(--gris)]"> · </span>
        <span className="font-black">{p.votos}</span> {p.votos === 1 ? "voto" : "votos"}
      </p>
    </div>
  );
}
