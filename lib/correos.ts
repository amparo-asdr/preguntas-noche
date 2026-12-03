import "server-only";
import type { Pregunta } from "./tipos";
import { ASUNTO_RESPONDIDA, htmlRespondida, textoRespondida } from "../emails/respondida";

// Firma fija: el agente «datos» la llama al pasar una pregunta a «respondida».
// Nunca lanza error: si falla el envío, lo anota en consola y devuelve false.
// Remitente de prueba de Resend: solo entrega al dueño de la cuenta de la llave.
const REMITENTE = "Preguntas de la noche <onboarding@resend.dev>";
const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function avisarRespondida(pregunta: Pregunta, correo: string): Promise<boolean> {
  try {
    const llave = process.env.RESEND_API_KEY;
    if (process.env.CORREOS_APAGADOS === "1" || !llave) return false;

    const destino = (correo ?? "").trim();
    if (!CORREO_VALIDO.test(destino) || !pregunta?.texto) return false;

    const datos = { texto: pregunta.texto, nombre: pregunta.nombre };
    const respuesta = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${llave}`,
        "Content-Type": "application/json",
        // Si la pregunta se marca «respondida» dos veces, Resend no manda el segundo correo (24 h).
        "Idempotency-Key": `respondida-${pregunta.id}`,
      },
      body: JSON.stringify({
        from: REMITENTE,
        to: [destino],
        subject: ASUNTO_RESPONDIDA,
        html: htmlRespondida(datos),
        text: textoRespondida(datos),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!respuesta.ok) {
      const detalle = await respuesta.text().catch(() => "");
      console.error(`[correos] Resend rechazó el aviso de la pregunta ${pregunta.id}: ${respuesta.status} ${detalle.slice(0, 300)}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error(`[correos] No se pudo mandar el aviso de la pregunta ${pregunta?.id}:`, error instanceof Error ? error.message : error);
    return false;
  }
}
