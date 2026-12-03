import "server-only";
import { timingSafeEqual } from "node:crypto";

// Límite de pedidos por clave (IP, celular o todo junto) con ventana deslizante en memoria.
// Basta para una noche en un solo servidor; en Vercel cada instancia lleva su propia cuenta.

type Cubetas = Map<string, number[]>;
const g = globalThis as typeof globalThis & { __limitesNoche?: Cubetas };
const cubetas: Cubetas = (g.__limitesNoche ??= new Map()); // sobrevive a la recarga en caliente de next dev

export function limitar(clave: string, max: number, ventanaMs: number) {
  const ahora = Date.now();
  const marcas = (cubetas.get(clave) ?? []).filter((t) => ahora - t < ventanaMs);
  if (marcas.length >= max) {
    cubetas.set(clave, marcas);
    return { ok: false as const, reintentarEn: Math.ceil((marcas[0] + ventanaMs - ahora) / 1000) };
  }
  marcas.push(ahora);
  cubetas.set(clave, marcas);
  if (cubetas.size > 10_000) podar(ahora);
  return { ok: true as const, reintentarEn: 0 };
}

// Mira sin gastar: sirve para cortar a quien ya falló demasiadas veces antes de revisar nada.
export function estaBloqueado(clave: string, max: number, ventanaMs: number) {
  const ahora = Date.now();
  return (cubetas.get(clave) ?? []).filter((t) => ahora - t < ventanaMs).length >= max;
}

function podar(ahora: number) {
  for (const [clave, marcas] of cubetas) {
    if (!marcas.length || ahora - marcas[marcas.length - 1] > 60 * 60 * 1000) cubetas.delete(clave);
  }
}

// En Vercel, x-vercel-forwarded-for lo pone Vercel y no se puede falsear.
// En local la cabecera la puede inventar cualquiera: por eso además hay topes globales.
export function ipDe(request: Request) {
  const h = request.headers;
  const primera = (v: string | null) => v?.split(",")[0]?.trim() || null;
  return primera(h.get("x-vercel-forwarded-for")) ?? primera(h.get("x-real-ip")) ?? primera(h.get("x-forwarded-for")) ?? "sin-ip";
}

export function claveCorrecta(recibida: string | null) {
  const esperada = process.env.ADMIN_TOKEN;
  if (!esperada || !recibida) return false;
  const a = Buffer.from(recibida);
  const b = Buffer.from(esperada);
  return a.length === b.length && timingSafeEqual(a, b);
}
