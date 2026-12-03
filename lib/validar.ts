import "server-only";
import { LIMITES, type Estado } from "./tipos";

// Todo lo que llega del celular pasa por aquí antes de tocar la base.
// Cada función devuelve el dato limpio o un error en castellano para la persona.

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

const MAX_CUERPO = 4096; // bytes: una pregunta de 280 caracteres cabe de sobra
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VOTANTE = /^[A-Za-z0-9_-]{8,64}$/;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Caracteres de control (menos salto de línea y tab) y marcas invisibles de dirección.
const RAROS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/g;

const largo = (s: string) => Array.from(s).length; // cuenta como la base (emojis = 1)

function limpiar(s: string) {
  return s.replace(RAROS, "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function leerJson(request: Request): Promise<Resultado<Record<string, unknown>>> {
  const declarado = Number(request.headers.get("content-length") ?? 0);
  if (declarado > MAX_CUERPO) return { ok: false, error: "Lo que mandaste es demasiado largo." };
  let texto: string;
  try {
    texto = await request.text();
  } catch {
    return { ok: false, error: "No pudimos leer lo que mandaste." };
  }
  if (texto.length > MAX_CUERPO) return { ok: false, error: "Lo que mandaste es demasiado largo." };
  try {
    const datos = JSON.parse(texto);
    if (!datos || typeof datos !== "object" || Array.isArray(datos)) throw new Error();
    return { ok: true, valor: datos as Record<string, unknown> };
  } catch {
    return { ok: false, error: "No pudimos leer lo que mandaste." };
  }
}

export type NuevaPregunta = { texto: string; nombre: string | null; correo: string | null };

export function validarNuevaPregunta(datos: Record<string, unknown>): Resultado<NuevaPregunta> {
  if (typeof datos.texto !== "string") return { ok: false, error: "Escribe tu pregunta." };
  const texto = limpiar(datos.texto);
  if (largo(texto) < 3) return { ok: false, error: "Escribe una pregunta de al menos 3 letras." };
  if (largo(texto) > LIMITES.texto)
    return { ok: false, error: `Tu pregunta es muy larga: máximo ${LIMITES.texto} caracteres.` };

  let nombre: string | null = null;
  if (datos.nombre != null) {
    if (typeof datos.nombre !== "string") return { ok: false, error: "Revisa tu nombre." };
    nombre = limpiar(datos.nombre).replace(/\s+/g, " ") || null;
    if (nombre && largo(nombre) > LIMITES.nombre)
      return { ok: false, error: `El nombre puede tener hasta ${LIMITES.nombre} caracteres.` };
  }

  let correo: string | null = null;
  if (datos.correo != null) {
    if (typeof datos.correo !== "string") return { ok: false, error: "Revisa tu correo." };
    correo = datos.correo.trim().toLowerCase() || null;
    if (correo && (correo.length > 254 || !CORREO.test(correo)))
      return { ok: false, error: "Ese correo no parece válido. Revísalo o déjalo en blanco." };
  }

  return { ok: true, valor: { texto, nombre, correo } };
}

export function esId(id: string) {
  return UUID.test(id);
}

export function validarVotante(valor: unknown): Resultado<string> {
  if (typeof valor !== "string" || !VOTANTE.test(valor))
    return { ok: false, error: "No pudimos registrar tu voto. Recarga la página y prueba de nuevo." };
  return { ok: true, valor };
}

export type CambioModeracion = { estado?: Estado; oculta?: boolean };

export function validarModeracion(datos: Record<string, unknown>): Resultado<CambioModeracion> {
  const cambio: CambioModeracion = {};
  if (datos.estado !== undefined) {
    if (datos.estado !== "abierta" && datos.estado !== "respondiendo" && datos.estado !== "respondida")
      return { ok: false, error: "Ese estado no existe: usa abierta, respondiendo o respondida." };
    cambio.estado = datos.estado;
  }
  if (datos.oculta !== undefined) {
    if (typeof datos.oculta !== "boolean") return { ok: false, error: "«oculta» tiene que ser true o false." };
    cambio.oculta = datos.oculta;
  }
  if (cambio.estado === undefined && cambio.oculta === undefined)
    return { ok: false, error: "Dime qué cambiar: un estado o si se oculta." };
  return { ok: true, valor: cambio };
}

export type NuevoMiembro = { usuario: string; nombre: string | null };
const USUARIO_GITHUB = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

// Acepta «usuario», «@usuario» o el link del perfil (github.com/usuario), y lo guarda en minúscula.
export function validarMiembro(datos: Record<string, unknown>): Resultado<NuevoMiembro> {
  if (typeof datos.usuario !== "string") return { ok: false, error: "Escribe tu usuario de GitHub." };
  const usuario = datos.usuario
    .trim()
    .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/+$/, "");
  if (!usuario) return { ok: false, error: "Escribe tu usuario de GitHub." };
  if (!USUARIO_GITHUB.test(usuario))
    return {
      ok: false,
      error: "Ese usuario de GitHub no parece válido: solo letras, números y guiones, hasta 39 caracteres.",
    };

  let nombre: string | null = null;
  if (datos.nombre != null) {
    if (typeof datos.nombre !== "string") return { ok: false, error: "Revisa tu nombre." };
    nombre = limpiar(datos.nombre).replace(/\s+/g, " ") || null;
    if (nombre && largo(nombre) > LIMITES.nombre)
      return { ok: false, error: `El nombre puede tener hasta ${LIMITES.nombre} caracteres.` };
  }

  return { ok: true, valor: { usuario: usuario.toLowerCase(), nombre } };
}

// Error para la persona: { error } con el código que corresponde.
export function responderError(status: number, error: string, reintentarEn?: number) {
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (reintentarEn) headers["Retry-After"] = String(reintentarEn);
  return Response.json({ error }, { status, headers });
}
