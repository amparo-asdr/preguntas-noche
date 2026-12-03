import { connection } from "next/server";
import { contarEquipo, sumarAlEquipo } from "@/lib/datos";
import { ipDe, limitar } from "@/lib/limite";
import { leerJson, responderError, validarMiembro, validarVotante } from "@/lib/validar";

const DIEZ_MIN = 10 * 60 * 1000;

// Cuántos se sumaron. Solo el número: la lista de usuarios no sale de la base.
export async function GET() {
  await connection(); // siempre en vivo, nunca una copia armada al compilar
  try {
    const cuantos = await contarEquipo();
    return Response.json({ cuantos }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api/equipo GET]", e);
    return responderError(500, "No pudimos contar el equipo. Prueba de nuevo en un rato.");
  }
}

// «Súmate al código»: deja tu usuario de GitHub. Repetirlo no duplica y responde ok igual.
// Límite: 10 cada 10 minutos por IP. Si el celular manda su `votante`, el límite va por celular
// (y 60 por IP), para que una sala entera detrás del mismo wifi no se bloquee entre sí.
export async function POST(request: Request) {
  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return responderError(400, cuerpo.error);

  // Primero se valida: corregir un error de tipeo no gasta del límite.
  const miembro = validarMiembro(cuerpo.valor);
  if (!miembro.ok) return responderError(400, miembro.error);

  const ip = ipDe(request);
  const celular = validarVotante(cuerpo.valor.votante);
  const topes = celular.ok
    ? ([[`equipo-celular:${celular.valor}`, 10], [`equipo-ip:${ip}`, 60]] as const)
    : ([[`equipo-ip:${ip}`, 10]] as const);
  for (const [clave, max] of [...topes, ["equipo-total", 300] as const]) {
    const paso = limitar(clave, max, DIEZ_MIN);
    if (!paso.ok)
      return responderError(429, "Mandaste muchos usuarios seguidos. Espera unos minutos y vuelve a intentar.", paso.reintentarEn);
  }

  try {
    const nuevo = await sumarAlEquipo(miembro.valor);
    return Response.json({ ok: true }, { status: nuevo ? 201 : 200, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api/equipo POST]", e);
    return responderError(500, "No pudimos guardar tu usuario. Prueba de nuevo en un rato.");
  }
}
