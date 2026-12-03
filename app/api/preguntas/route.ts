import { connection } from "next/server";
import { crearPregunta, listarPreguntas } from "@/lib/datos";
import { ipDe, limitar } from "@/lib/limite";
import { leerJson, responderError, validarNuevaPregunta, validarVotante } from "@/lib/validar";

const DIEZ_MIN = 10 * 60 * 1000;

// Lista para el celular y la tele: sin ocultas y sin correo.
export async function GET() {
  await connection(); // siempre en vivo, nunca una copia armada al compilar
  try {
    const preguntas = await listarPreguntas();
    return Response.json({ preguntas }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api/preguntas GET]", e);
    return responderError(500, "No pudimos cargar las preguntas. Prueba de nuevo en un rato.");
  }
}

// Pregunta nueva desde el celular.
// Límite: 5 cada 10 minutos por persona. La persona es el celular (`votante`, si viene) o la IP;
// así una sala entera detrás del mismo wifi no se bloquea entre sí. Además, topes por IP y totales.
export async function POST(request: Request) {
  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return responderError(400, cuerpo.error);

  // Primero se valida: corregir un error de tipeo no gasta del límite.
  const nueva = validarNuevaPregunta(cuerpo.valor);
  if (!nueva.ok) return responderError(400, nueva.error);

  const ip = ipDe(request);
  const celular = validarVotante(cuerpo.valor.votante);
  const persona = celular.ok ? `celular:${celular.valor}` : `ip:${ip}`;
  for (const [clave, max] of [
    [`pregunta:${persona}`, 5],
    [`pregunta-ip:${ip}`, 40],
    ["pregunta-total", 300],
  ] as const) {
    const paso = limitar(clave, max, DIEZ_MIN);
    if (!paso.ok)
      return responderError(429, "Mandaste varias preguntas seguidas. Espera unos minutos y vuelve a intentar.", paso.reintentarEn);
  }

  try {
    const pregunta = await crearPregunta(nueva.valor);
    return Response.json({ pregunta }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api/preguntas POST]", e);
    return responderError(500, "No pudimos guardar tu pregunta. Prueba de nuevo en un rato.");
  }
}
