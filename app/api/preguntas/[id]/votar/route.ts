import { votar } from "@/lib/datos";
import { ipDe, limitar } from "@/lib/limite";
import { esId, leerJson, responderError, validarVotante } from "@/lib/validar";

const UN_MIN = 60 * 1000;

// Un voto por celular por pregunta: repetir no suma. El conteo lo hace la base de una sola vez.
export async function POST(request: Request, ctx: RouteContext<"/api/preguntas/[id]/votar">) {
  const { id } = await ctx.params;
  if (!esId(id)) return responderError(404, "No encontramos esa pregunta.");

  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return responderError(400, cuerpo.error);
  const votante = validarVotante(cuerpo.valor.votante);
  if (!votante.ok) return responderError(400, votante.error);

  for (const [clave, max] of [
    [`voto-celular:${votante.valor}`, 60],
    [`voto-ip:${ipDe(request)}`, 600],
  ] as const) {
    const paso = limitar(clave, max, UN_MIN);
    if (!paso.ok) return responderError(429, "Estás votando muy rápido. Espera un momento.", paso.reintentarEn);
  }

  try {
    const votos = await votar(id, votante.valor);
    if (votos === null) return responderError(404, "No encontramos esa pregunta.");
    return Response.json({ votos }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api/votar POST]", e);
    return responderError(500, "No pudimos guardar tu voto. Prueba de nuevo en un rato.");
  }
}
