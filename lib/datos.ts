import "server-only";
import { supabaseServidor } from "./supabase-servidor";
import type { Estado, Pregunta } from "./tipos";
import type { CambioModeracion, NuevaPregunta, NuevoMiembro } from "./validar";

// Única puerta a las tablas noche_*. Usa la llave secreta; nunca devuelve el correo hacia afuera.

const COLUMNAS = "id, texto, nombre, votos, estado, creado_en";
const ORDEN: Record<Estado, number> = { respondiendo: 0, abierta: 1, respondida: 2 };

// La sala y los celulares preguntan cada 2 o 3 segundos: la lista se guarda 1 segundo en memoria
// para que muchos pedidos juntos no golpeen la base. Cualquier cambio la borra al tiro.
let guardada: { en: number; preguntas: Pregunta[] } | null = null;
const olvidarLista = () => {
  guardada = null;
};

export async function listarPreguntas(): Promise<Pregunta[]> {
  if (guardada && Date.now() - guardada.en < 1000) return guardada.preguntas;
  const { data, error } = await supabaseServidor()
    .from("noche_preguntas")
    .select(COLUMNAS)
    .eq("oculta", false)
    .order("creado_en", { ascending: true })
    .limit(500);
  if (error) throw error;
  // Respondiendo primero, después abiertas por votos y antigüedad, al final respondidas.
  const preguntas = (data as Pregunta[]).sort(
    (a, b) => ORDEN[a.estado] - ORDEN[b.estado] || b.votos - a.votos || a.creado_en.localeCompare(b.creado_en),
  );
  guardada = { en: Date.now(), preguntas };
  return preguntas;
}

export async function crearPregunta(nueva: NuevaPregunta): Promise<Pregunta> {
  const { data, error } = await supabaseServidor().from("noche_preguntas").insert(nueva).select(COLUMNAS).single();
  if (error) throw error;
  olvidarLista();
  return data as Pregunta;
}

// Devuelve el total de votos, o null si la pregunta no existe o está oculta.
export async function votar(id: string, votante: string): Promise<number | null> {
  const { data, error } = await supabaseServidor().rpc("votar_pregunta", { p_id: id, p_votante: votante });
  if (error) throw error;
  olvidarLista();
  return data as number | null;
}

// Aplica el cambio de quien modera. `recienRespondida` avisa si esta llamada fue la que la pasó
// a respondida (para mandar el correo una sola vez aunque se aprete dos veces el botón).
type Moderada = { pregunta: Pregunta; correo: string | null; recienRespondida: boolean };

export async function moderar(id: string, cambio: CambioModeracion): Promise<Moderada | null> {
  try {
    return await aplicarModeracion(id, cambio);
  } finally {
    olvidarLista();
  }
}

async function aplicarModeracion(id: string, cambio: CambioModeracion): Promise<Moderada | null> {
  const db = supabaseServidor();

  // Solo una pregunta en pantalla a la vez: la que estaba «respondiendo» vuelve a la fila.
  if (cambio.estado === "respondiendo") {
    const { error } = await db
      .from("noche_preguntas")
      .update({ estado: "abierta" })
      .eq("estado", "respondiendo")
      .neq("id", id);
    if (error) throw error;
  }

  let consulta = db.from("noche_preguntas").update(cambio).eq("id", id);
  if (cambio.estado === "respondida") consulta = consulta.neq("estado", "respondida");
  const { data, error } = await consulta.select(`${COLUMNAS}, correo`).maybeSingle();
  if (error) throw error;

  if (data) {
    const { correo, ...pregunta } = data as Pregunta & { correo: string | null };
    return { pregunta, correo, recienRespondida: cambio.estado === "respondida" };
  }

  // No cambió nada: o no existe, o ya estaba respondida. Si ya estaba, igual se aplica «oculta».
  if (cambio.estado === "respondida") {
    const tabla = db.from("noche_preguntas");
    const { data: actual, error: e2 } =
      cambio.oculta === undefined
        ? await tabla.select(COLUMNAS).eq("id", id).maybeSingle()
        : await tabla.update({ oculta: cambio.oculta }).eq("id", id).select(COLUMNAS).maybeSingle();
    if (e2) throw e2;
    if (actual) return { pregunta: actual as Pregunta, correo: null, recienRespondida: false };
  }
  return null;
}

// «Súmate al código». Si el usuario ya estaba, no se duplica ni se pisa su invitación.
// Devuelve true si es nuevo.
export async function sumarAlEquipo(miembro: NuevoMiembro): Promise<boolean> {
  const { data, error } = await supabaseServidor()
    .from("noche_equipo")
    .upsert(miembro, { onConflict: "usuario", ignoreDuplicates: true })
    .select("usuario");
  if (error) throw error;
  return (data ?? []).length > 0;
}

// Solo cuántos son: la lista de usuarios nunca sale hacia el navegador.
export async function contarEquipo(): Promise<number> {
  const { count, error } = await supabaseServidor()
    .from("noche_equipo")
    .select("usuario", { count: "exact", head: true });
  if (error) throw error;
  if (count === null) throw new Error("noche_equipo no respondió el conteo (¿falta la migración?)");
  return count;
}
