import "server-only";
import type { Pregunta } from "./tipos";

// Lo implementa el agente «correos». Firma fija: el agente «datos» ya la llama.
// Nunca lanza error: si falla el envío, lo anota en consola y devuelve false.
export async function avisarRespondida(pregunta: Pregunta, correo: string): Promise<boolean> {
  void pregunta; void correo;
  return false;
}
