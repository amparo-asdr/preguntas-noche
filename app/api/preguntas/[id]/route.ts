import { after } from "next/server";
import { avisarRespondida } from "@/lib/correos";
import { moderar } from "@/lib/datos";
import { claveCorrecta, estaBloqueado, ipDe, limitar } from "@/lib/limite";
import { esId, leerJson, responderError, validarModeracion } from "@/lib/validar";

const DIEZ_MIN = 10 * 60 * 1000;
const FALLOS_MAX = 20;

// Solo quien dicta: cambia el estado o la oculta. Pide la clave en la cabecera x-moderar.
export async function PATCH(request: Request, ctx: RouteContext<"/api/preguntas/[id]">) {
  const ip = ipDe(request);
  const fallos = `moderar-fallo:${ip}`;
  // La clave buena pasa siempre: el bloqueo solo frena a quien falla (BLINDAJE.md, punto 1).
  if (!claveCorrecta(request.headers.get("x-moderar"))) {
    if (estaBloqueado(fallos, FALLOS_MAX, DIEZ_MIN))
      return responderError(429, "Demasiados intentos con una clave mala. Espera unos minutos.", 600);
    limitar(fallos, FALLOS_MAX, DIEZ_MIN);
    return responderError(401, "Esta pantalla es solo para quien dicta: falta la clave o no sirve.");
  }

  const { id } = await ctx.params;
  if (!esId(id)) return responderError(404, "No encontramos esa pregunta.");

  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return responderError(400, cuerpo.error);
  const cambio = validarModeracion(cuerpo.valor);
  if (!cambio.ok) return responderError(400, cambio.error);

  try {
    const hecho = await moderar(id, cambio.valor);
    if (!hecho) return responderError(404, "No encontramos esa pregunta.");

    const { pregunta, correo, recienRespondida } = hecho;
    if (recienRespondida && correo) {
      // El correo sale después de responder: quien modera no espera a Resend.
      after(() => avisarRespondida(pregunta, correo).catch((e) => console.error("[aviso respondida]", e)));
    }
    return Response.json({ pregunta }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api/preguntas PATCH]", e);
    return responderError(500, "No pudimos guardar el cambio. Prueba de nuevo.");
  }
}
