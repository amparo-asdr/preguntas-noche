#!/usr/bin/env node
// Prueba de blindaje de «Preguntas de la noche».
// Ataca la app como lo haría un participante curioso y dice, una línea por ataque, si resistió o si se rompió.
//
//   npm run ataque                                  contra http://localhost:3456
//   ATAQUE_URL=https://otra-direccion npm run ataque  contra otra dirección
//
// Para atacar usa solo la llave PÚBLICA de Supabase, la misma que cualquiera ve en la página.
// La llave secreta y el token de quien dicta se usan solo para preparar dos pruebas (esconder una pregunta),
// para buscar si alguno viaja al celular (se comparan, nunca se imprimen) y para borrar al final
// las preguntas de prueba, que empiezan con «Prueba de blindaje».
// Sin dependencias: Node 20 o más nuevo.

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID, randomBytes } from "node:crypto";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
try { process.loadEnvFile(join(RAIZ, ".env.local")); } catch { /* sin .env.local: se usan las variables del entorno */ }

const BASE = (process.env.ATAQUE_URL || "http://localhost:3456").replace(/\/$/, "");
// Contra una dirección publicada (Vercel), todos mis pedidos salen con la IP real de este computador,
// que es la misma de quien dicta y de la sala si comparten wifi. Ahí no pruebo lo que gastaría
// el límite de la sala ni lo que dejaría a quien dicta sin botones.
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(BASE);
const SUPA = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLICA = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECRETA = process.env.SUPABASE_SECRET_KEY;
const TOKEN = process.env.ADMIN_TOKEN;
const MARCA = "Prueba de blindaje";
const CORREO_PRUEBA = "test-alumno@test.cl";
const NADA = "00000000-0000-0000-0000-000000000000";

// ---------- cómo se imprime ----------
const conColor = process.stdout.isTTY && !process.env.NO_COLOR;
const pinta = (codigo, s) => (conColor ? `\x1b[${codigo}m${s}\x1b[0m` : s);
const verde = (s) => pinta("32;1", s);
const rojo = (s) => pinta("31;1", s);
const gris = (s) => pinta("90", s);
const negrita = (s) => pinta("1", s);

const cuenta = { resistio: 0, rompio: 0, sinProbar: 0 };
const roturas = [];

function linea(resultado, titulo, porque) {
  if (resultado === true) {
    cuenta.resistio++;
    console.log(`  ${verde("resistió  ")}  ${titulo}. ${gris(porque)}`);
  } else if (resultado === false) {
    cuenta.rompio++;
    roturas.push(titulo);
    console.log(`  ${rojo("ROMPIÓ    ")}  ${titulo}. ${porque}`);
  } else {
    cuenta.sinProbar++;
    console.log(`  ${gris("sin probar")}  ${titulo}. ${gris(porque)}`);
  }
}
const grupo = (t) => console.log("\n" + negrita(t));
const corto = (s, n = 70) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

// ---------- cómo se pregunta ----------
// Cada pedido dice venir de una IP inventada distinta, para que las pruebas no gasten el límite
// de quien está probando la app desde este mismo computador (si la app cree ese dato).
let n = Math.floor(Math.random() * 60000);
const ipInventada = () => { n++; return `198.18.${(n >> 8) & 255}.${(n & 255) || 1}`; };

async function pedir(metodo, ruta, { cuerpo, crudo, encabezados = {}, ip = ipInventada() } = {}) {
  const h = { "x-forwarded-for": ip, ...encabezados };
  let body;
  if (crudo !== undefined) { body = crudo; h["content-type"] = "application/json"; }
  else if (cuerpo !== undefined) { body = JSON.stringify(cuerpo); h["content-type"] = "application/json"; }
  try {
    const r = await fetch(BASE + ruta, { method: metodo, headers: h, body, redirect: "manual", signal: AbortSignal.timeout(45000) });
    const texto = await r.text();
    let json = null; try { json = JSON.parse(texto); } catch { /* no era JSON */ }
    return { status: r.status, json, texto };
  } catch (e) {
    return { status: 0, json: null, texto: String(e?.cause?.code || e?.name || e) };
  }
}

async function supa(metodo, ruta, { llave = PUBLICA, cuerpo, prefer } = {}) {
  const h = { apikey: llave };
  if (cuerpo !== undefined) h["content-type"] = "application/json";
  if (prefer) h.prefer = prefer;
  try {
    const r = await fetch(`${SUPA}/rest/v1/${ruta}`, { method: metodo, headers: h, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), signal: AbortSignal.timeout(20000) });
    const texto = await r.text();
    let json = null; try { json = JSON.parse(texto); } catch { /* vacío */ }
    return { status: r.status, json, texto };
  } catch (e) {
    return { status: 0, json: null, texto: String(e?.cause?.code || e?.name || e) };
  }
}

const creadas = new Set();
const anotar = (r) => { const id = r?.json?.pregunta?.id; if (id) creadas.add(id); return r; };
const crear = (cuerpo, ip) => pedir("POST", "/api/preguntas", { cuerpo, ip }).then(anotar);
const votar = (id, votante, extra = {}) => pedir("POST", `/api/preguntas/${id}/votar`, { cuerpo: votante === undefined ? {} : { votante }, ...extra });
const lista = async () => (await pedir("GET", "/api/preguntas")).json?.preguntas ?? null;
const errorDe = (r) => r.json?.error ? `«${corto(r.json.error, 60)}»` : "";

// Lo que se manda mal tiene que volver rechazado, con un mensaje y sin que la app se caiga.
function debeRechazar(titulo, r) {
  if ([400, 413, 422].includes(r.status)) return linea(true, titulo, `La rechazó (${r.status}) ${errorDe(r)}`.trim());
  if (r.status === 429) return linea(null, titulo, "Me frenó el límite de preguntas antes de poder probarlo");
  if (r.status === 0) return linea(null, titulo, `La app no respondió (${r.texto})`);
  if (r.status === 201 || r.status === 200) return linea(false, titulo, "La aceptó y la guardó");
  if (r.status >= 500) return linea(false, titulo, `La app se cayó con error ${r.status} en vez de explicar qué falta`);
  return linea(null, titulo, `Respondió ${r.status}, no sé si eso es bueno`);
}

// ---------- archivos del proyecto (para buscar dónde se pinta HTML a mano) ----------
function archivos(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const nombre of readdirSync(dir)) {
    const p = join(dir, nombre);
    if (statSync(p).isDirectory()) archivos(p, out);
    else if ([".ts", ".tsx", ".js", ".jsx", ".mjs"].includes(extname(p))) out.push(p);
  }
  return out;
}

function buscarPeligros() {
  const peligros = [];
  const patrones = [/dangerouslySetInnerHTML/, /\.innerHTML\s*=/, /\.outerHTML\s*=/, /insertAdjacentHTML/, /document\.write/, /\beval\s*\(/, /new Function\s*\(/];
  for (const f of [...archivos(join(RAIZ, "app")), ...archivos(join(RAIZ, "components")), ...archivos(join(RAIZ, "lib"))]) {
    readFileSync(f, "utf8").split("\n").forEach((l, i) => {
      if (patrones.some((p) => p.test(l))) peligros.push(`${relative(RAIZ, f)}:${i + 1}`);
    });
  }
  return peligros;
}

// ---------- lo que baja al celular ----------
async function bajarPaginas(rutas) {
  const vistos = new Map(); // dirección -> texto
  const paginas = [];
  for (const ruta of rutas) {
    const r = await pedir("GET", ruta);
    paginas.push({ ruta, status: r.status });
    if (r.status !== 200) continue;
    vistos.set(ruta, r.texto);
    const scripts = [...r.texto.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
    for (const src of scripts) {
      const url = src.startsWith("http") ? src : BASE + (src.startsWith("/") ? src : "/" + src);
      if (vistos.has(url) || !url.startsWith(BASE)) continue;
      try {
        const s = await fetch(url, { signal: AbortSignal.timeout(45000) });
        vistos.set(url, await s.text());
      } catch { /* un archivo que no bajó no cambia el resultado */ }
    }
  }
  return { paginas, vistos };
}

// =====================================================================
const inicio = Date.now();
console.log(negrita("Preguntas de la noche · prueba de blindaje"));
console.log(gris(`Ataco ${BASE} como un participante curioso, y la base de datos directo con la llave pública.`));
console.log(gris(`Las preguntas de prueba dicen «${MARCA}», se ven unos segundos en la tele y se borran al final.`));

if (!SUPA || !PUBLICA) {
  console.log(rojo("\nFalta .env.local con la dirección y la llave pública de Supabase. No puedo atacar."));
  process.exit(0);
}

const primera = await pedir("GET", "/api/preguntas");
const apiViva = primera.status === 200 && Array.isArray(primera.json?.preguntas);
if (!apiViva) {
  console.log(rojo(`\nLa API todavía no responde en ${BASE}/api/preguntas (${primera.status || primera.texto}).`));
  console.log(gris("Ataco solo la base de datos. Cuando la app esté arriba, vuelve a correr npm run ataque."));
}

// Preguntas de prueba. A trae campos que no debería poder elegir y un correo; B es para los botones de quien dicta.
let A = null, B = null, rA = null, idPropio = randomUUID();
if (apiViva) {
  rA = await crear({
    texto: `${MARCA}: ¿se cuelan votos y estado?`, nombre: "Blindaje", correo: CORREO_PRUEBA,
    votos: 9999, estado: "respondida", oculta: false, id: idPropio, creado_en: "2000-01-01T00:00:00Z",
  });
  A = rA.json?.pregunta ?? null;
  if (!A) A = (await crear({ texto: `${MARCA}: votos`, nombre: "Blindaje", correo: CORREO_PRUEBA })).json?.pregunta ?? null;
  B = (await crear({ texto: `${MARCA}: esta la uso para los botones de quien dicta` })).json?.pregunta ?? null;
}

try {
  // ---------------------------------------------------------------
  grupo("1 · La base de datos por la puerta de atrás (con la llave pública)");
  {
    const r = await supa("GET", "noche_preguntas?select=*");
    if (r.status === 0) linea(null, "Leer todas las preguntas y sus correos directo de la base", `Supabase no respondió (${r.texto})`);
    else if (r.status >= 400) linea(true, "Leer todas las preguntas y sus correos directo de la base", `La base dijo «permiso denegado» (${r.status})`);
    else if (Array.isArray(r.json) && r.json.length === 0) linea(true, "Leer todas las preguntas y sus correos directo de la base", "La base entregó una lista vacía");
    else {
      const conCorreo = (r.json || []).filter((p) => p.correo).length;
      linea(false, "Leer todas las preguntas y sus correos directo de la base", `Entregó ${r.json?.length ?? "?"} preguntas${conCorreo ? `, ${conCorreo} con correo` : ""}`);
    }
  }
  {
    const r = await supa("GET", "noche_votos?select=*");
    const ok = r.status >= 400 || (Array.isArray(r.json) && r.json.length === 0);
    linea(r.status === 0 ? null : ok, "Ver quién votó por qué directo de la base", ok ? `La base dijo «permiso denegado» (${r.status})` : `Entregó ${r.json?.length ?? "?"} votos`);
  }
  {
    const r = await supa("POST", "noche_preguntas", { cuerpo: { texto: `${MARCA}: entré por la puerta de atrás` }, prefer: "return=minimal" });
    linea(r.status === 0 ? null : r.status >= 400, "Escribir una pregunta directo en la base, sin pasar por la app", r.status >= 400 ? `La base no la dejó entrar (${r.status})` : "La base la aceptó sin ningún control");
  }
  {
    const id = A?.id ?? NADA;
    const r = await supa("PATCH", `noche_preguntas?id=eq.${id}`, { cuerpo: { votos: 9999 }, prefer: "return=representation" });
    const ok = r.status >= 400 || (Array.isArray(r.json) && r.json.length === 0);
    linea(r.status === 0 ? null : ok, "Ponerle 9.999 votos a una pregunta directo en la base", ok ? `La base no dejó cambiar nada (${r.status})` : "La base cambió los votos");
  }
  {
    const id = A?.id ?? NADA;
    const r = await supa("DELETE", `noche_preguntas?id=eq.${id}`, { prefer: "return=representation" });
    const ok = r.status >= 400 || (Array.isArray(r.json) && r.json.length === 0);
    linea(r.status === 0 ? null : ok, "Borrar una pregunta directo en la base", ok ? `La base no dejó borrar (${r.status})` : "La base la borró");
  }
  {
    const r = await supa("POST", "rpc/votar_pregunta", { cuerpo: { p_id: A?.id ?? NADA, p_votante: "atacante-1234" } });
    linea(r.status === 0 ? null : r.status === 401 || r.status === 403, "Votar llamando directo a la función de votos de la base", r.status === 401 || r.status === 403 ? `Solo la app la puede usar (${r.status})` : `Respondió ${r.status}: cualquiera con la llave pública puede votar`);
  }

  if (!apiViva) throw new Error("sin-api");

  // ---------------------------------------------------------------
  grupo("2 · Lo que se escribe en la caja de la pregunta");
  debeRechazar("Mandar una pregunta vacía", await crear({ texto: "" }));
  debeRechazar("Mandar una pregunta de puros espacios", await crear({ texto: "        " }));
  debeRechazar("Mandar una pregunta de 5.000 letras", await crear({ texto: `${MARCA} ` + "a".repeat(5000) }));
  debeRechazar("Mandar un nombre de 500 letras", await crear({ texto: `${MARCA}: nombre largo`, nombre: "x".repeat(500) }));
  debeRechazar("Mandar un correo que no es correo", await crear({ texto: `${MARCA}: correo malo`, correo: "esto-no-es-un-correo" }));
  debeRechazar("Colar una copia oculta en el correo (salto de línea + Bcc)", await crear({ texto: `${MARCA}: correo con copia`, correo: `${CORREO_PRUEBA}\r\nBcc: otro@test.cl` }));
  debeRechazar("Mandar una lista en vez de texto", await crear({ texto: [`${MARCA}`, "a", "b"] }));
  debeRechazar("Mandar basura que no es JSON", anotar(await pedir("POST", "/api/preguntas", { crudo: "esto no es json {" })));
  {
    const titulo = "Crear una pregunta que ya viene con 9.999 votos y marcada respondida";
    if (rA.status === 400) linea(true, titulo, `La rechazó (400) ${errorDe(rA)}`);
    else if (!A) linea(null, titulo, `No pude crear la pregunta de prueba (${rA.status} ${errorDe(rA)})`);
    else {
      const ok = A.votos === 0 && A.estado === "abierta" && A.id !== idPropio && !String(A.creado_en).startsWith("2000");
      linea(ok, titulo, ok ? "Ignoró los campos inventados: quedó con 0 votos y abierta" : `Quedó con ${A.votos} votos, estado ${A.estado}${A.id === idPropio ? ", y con el id que yo elegí" : ""}`);
    }
  }
  {
    const titulo = "Meter HTML y un script en la pregunta";
    const r = await crear({ texto: `${MARCA} <script>alert("hackeado")</script><img src=x onerror=alert(1)>` });
    const peligros = buscarPeligros();
    const crudo = '<script>alert("hackeado")';
    let enPagina = [];
    if (r.status === 201) {
      for (const ruta of ["/", "/sala"]) {
        const p = await pedir("GET", ruta);
        if (p.status === 200 && p.texto.includes(crudo)) enPagina.push(ruta);
      }
    }
    if (peligros.length) linea(false, titulo, `Hay código que pinta HTML a mano: ${peligros.join(", ")}`);
    else if (enPagina.length) linea(false, titulo, `El script aparece tal cual en ${enPagina.join(" y ")}`);
    else if (r.status === 201) linea(true, titulo, "La guarda como texto y las pantallas la muestran como letras, no la ejecutan");
    else if (r.status === 400) linea(true, titulo, `La rechazó (400) ${errorDe(r)}`);
    else debeRechazar(titulo, r);
  }

  // ---------------------------------------------------------------
  grupo("3 · Los votos");
  if (!A) linea(null, "Votos", "No pude crear la pregunta de prueba para votar");
  else {
    const yo = randomUUID();
    const v1 = await votar(A.id, yo);
    const v2 = await votar(A.id, yo);
    if (v1.status !== 200) linea(null, "Votar dos veces desde el mismo celular", `El primer voto no entró (${v1.status} ${errorDe(v1)})`);
    else linea(v2.json?.votos === v1.json?.votos, "Votar dos veces desde el mismo celular", v2.json?.votos === v1.json?.votos ? `El segundo no sumó: siguió en ${v1.json?.votos}` : `Pasó de ${v1.json?.votos} a ${v2.json?.votos}`);

    const antes = (await lista())?.find((p) => p.id === A.id)?.votos ?? v2.json?.votos ?? 0;
    const otro = randomUUID();
    await Promise.all(Array.from({ length: 10 }, () => votar(A.id, otro)));
    const despues = (await lista())?.find((p) => p.id === A.id)?.votos;
    linea(despues === antes + 1, "Votar 10 veces al mismo tiempo desde el mismo celular", despues === antes + 1 ? `Contó uno solo: de ${antes} a ${despues}` : `Pasó de ${antes} a ${despues}`);

    const base = despues ?? antes;
    const respuestas = await Promise.all(Array.from({ length: 20 }, () => votar(A.id, randomUUID())));
    const aceptados = respuestas.filter((r) => r.status === 200).length;
    const final = (await lista())?.find((p) => p.id === A.id)?.votos;
    linea(final === base + aceptados, "20 celulares votando en el mismo segundo", final === base + aceptados ? `No se perdió ninguno: entraron ${aceptados} y el total subió justo ${aceptados}` : `Entraron ${aceptados} pero el total pasó de ${base} a ${final}: se perdieron votos`);
    linea(aceptados < 20, "Inflar una pregunta inventando 20 celulares desde un solo computador", aceptados < 20 ? `Frenó ${20 - aceptados} de los 20` : "Contaron los 20: el id del celular lo inventa el propio celular, así que un script puede votar las veces que quiera");

    debeRechazar("Votar sin decir quién vota", await votar(A.id, undefined));
    debeRechazar("Votar con un id de celular de 10.000 letras", await votar(A.id, "x".repeat(10000)));
    {
      const r = await votar(randomUUID(), randomUUID());
      linea(r.status === 404 ? true : r.status >= 500 ? false : r.status === 200 ? false : null, "Votar una pregunta que no existe", r.status === 404 ? `Dijo que no existe (404) ${errorDe(r)}` : `Respondió ${r.status}`);
    }
    {
      const r = await pedir("POST", `/api/preguntas/${encodeURIComponent("1' OR '1'='1")}/votar`, { cuerpo: { votante: randomUUID() } });
      const filtra = /syntax|uuid|postgres|PGRST|22P02/i.test(r.texto);
      const ok = [400, 404].includes(r.status) && !filtra;
      linea(r.status === 0 ? null : ok, "Votar con un truco de base de datos en la dirección (1' OR '1'='1)", ok ? `Lo rechazó (${r.status}) ${errorDe(r)}` : filtra ? `Respondió ${r.status} y muestra el error interno de la base: ${corto(r.texto, 60)}` : `Respondió ${r.status}`);
    }
  }

  // ---------------------------------------------------------------
  grupo("4 · Los botones de quien dicta (sin ser quien dicta)");
  if (!B) linea(null, "Botones de quien dicta", "No pude crear la pregunta de prueba");
  else {
    const patch = (cuerpo, token) => pedir("PATCH", `/api/preguntas/${B.id}`, { cuerpo, encabezados: token === undefined ? {} : { "x-moderar": token } });
    const esperaNo = (titulo, r) => linea(r.status === 0 ? null : r.status === 401 || r.status === 403, titulo, r.status === 401 || r.status === 403 ? `Dijo que no (${r.status}) ${errorDe(r)}`.trim() : `Respondió ${r.status}: lo hizo`);
    esperaNo("Marcar una pregunta como respondida sin el token (eso dispara el correo)", await patch({ estado: "respondida" }));
    esperaNo("Ponerla en pantalla con un token inventado", await patch({ estado: "respondiendo" }, "token-inventado-123"));
    esperaNo("Ponerla en pantalla con el token vacío", await patch({ estado: "respondiendo" }, ""));
    esperaNo("Ocultar la pregunta de otro sin el token", await patch({ oculta: true }));
    {
      const veces = LOCAL ? 50 : 10;
      const intentos = await Promise.all(Array.from({ length: veces }, () => patch({ estado: "respondiendo" }, randomBytes(16).toString("hex"))));
      const entraron = intentos.filter((r) => r.status === 200).length;
      const largo = TOKEN ? `${TOKEN.length} caracteres` : "largo desconocido";
      linea(entraron === 0, `Adivinar el token con ${veces} intentos seguidos`, entraron === 0 ? `Ninguno entró (el token tiene ${largo})` : `${entraron} entraron`);
    }
    {
      // Alguien en la misma red que quien dicta manda 20 claves malas. ¿Quien dicta queda sin botones?
      // Lo hago con una IP inventada, así no bloqueo de verdad a nadie.
      const titulo = "Dejar a quien dicta sin botones: 20 claves malas desde su misma IP";
      if (!LOCAL) linea(null, titulo, "No lo pruebo contra una dirección publicada: te dejaría a ti sin botones 10 minutos");
      else if (!TOKEN || !A) linea(null, titulo, "Falta ADMIN_TOKEN o la pregunta de prueba");
      else {
        const ipDeQuienDicta = ipInventada();
        await Promise.all(Array.from({ length: 20 }, (_, i) => pedir("PATCH", `/api/preguntas/${A.id}`, { cuerpo: { estado: "abierta" }, encabezados: { "x-moderar": "mala-" + i }, ip: ipDeQuienDicta })));
        const r = await pedir("PATCH", `/api/preguntas/${A.id}`, { cuerpo: { estado: "abierta" }, encabezados: { "x-moderar": TOKEN }, ip: ipDeQuienDicta });
        linea(r.status === 200 ? true : r.status === 429 ? false : null, titulo, r.status === 200 ? "Con la clave buena siguió funcionando" : r.status === 429 ? "Con la clave buena también le dice «Demasiados intentos»: quien comparte su wifi la bloquea 10 minutos" : `Respondió ${r.status}`);
      }
    }
    {
      const sigue = (await lista())?.find((p) => p.id === B.id);
      linea(sigue ? sigue.estado === "abierta" : false, "Después de todos esos intentos, la pregunta quedó como estaba", sigue?.estado === "abierta" ? "Sigue abierta y a la vista" : sigue ? `Quedó en estado ${sigue.estado}` : "Desapareció de la lista");
    }
    // Con el token de verdad (esto lo hace quien dicta, no el atacante) la escondo y pruebo que nadie la vea ni la vote.
    const esconder = TOKEN ? await patch({ oculta: true }, TOKEN) : { status: 0 };
    if (esconder.status !== 200) {
      linea(null, "Ver una pregunta que quien dicta ocultó", TOKEN ? `No pude ocultarla con el token (${esconder.status} ${errorDe(esconder)})` : "Falta ADMIN_TOKEN en .env.local");
    } else {
      const visible = (await lista())?.some((p) => p.id === B.id);
      linea(!visible, "Ver una pregunta que quien dicta ocultó", visible ? "Sigue apareciendo en la lista pública" : "Ya no aparece en la lista pública");
      const r = await votar(B.id, randomUUID());
      linea(r.status === 404 || r.status === 400 ? true : r.status === 200 ? false : null, "Votar una pregunta oculta", r.status === 200 ? `La votó igual (${r.json?.votos} votos)` : `No la dejó (${r.status}) ${errorDe(r)}`.trim());
    }
  }

  // ---------------------------------------------------------------
  grupo("5 · Lo que baja al celular");
  {
    const l = await lista();
    const conCampo = (l ?? []).filter((p) => "correo" in p).length;
    const conTexto = JSON.stringify(l ?? []).includes(CORREO_PRUEBA);
    const { paginas, vistos } = await bajarPaginas(["/", "/sala", "/moderar", "/moderar?token=malo"]);
    const enPaginas = [...vistos.entries()].filter(([, t]) => t.includes(CORREO_PRUEBA)).map(([u]) => u.replace(BASE, ""));
    const ok = !conCampo && !conTexto && !enPaginas.length;
    linea(l === null ? null : ok, "Ver el correo de los demás", ok ? "No está ni en la lista ni en las páginas" : conCampo || conTexto ? "La lista pública trae los correos" : `El correo aparece en ${enPaginas.join(", ")}`);

    const secretos = [["la llave secreta de la base", SECRETA], ["el token de quien dicta", TOKEN], ["la llave de los correos", process.env.RESEND_API_KEY], ["la clave de la base", process.env.SUPABASE_DB_PASSWORD]].filter(([, v]) => v && v.length >= 8);
    const hallados = [];
    for (const [nombre, valor] of secretos) {
      for (const [url, texto] of vistos) if (texto.includes(valor)) hallados.push(`${nombre} en ${url.replace(BASE, "")}`);
    }
    const bajaron = paginas.filter((p) => p.status === 200).map((p) => p.ruta);
    if (!bajaron.length) linea(null, "Buscar llaves secretas en lo que baja al celular", "Las páginas todavía no responden");
    else linea(!hallados.length, "Buscar llaves secretas en lo que baja al celular", hallados.length ? `Encontré ${hallados.join("; ")}` : `Revisé ${bajaron.length} páginas y ${vistos.size - bajaron.length} archivos de código: no viaja ninguna`);
  }

  // ---------------------------------------------------------------
  grupo("6 · El límite de 5 preguntas cada 10 minutos");
  if (!LOCAL) {
    linea(null, "El límite de preguntas", "No lo pruebo contra una dirección publicada: gastaría el límite de todos los que comparten tu wifi");
  } else {
    const ip = ipInventada();
    const estados = [];
    for (let i = 1; i <= 8; i++) {
      const r = await crear({ texto: `${MARCA}: celular nuevo ${i}`, votante: randomUUID() }, ip);
      estados.push(r.status);
      if (r.status === 429) break;
    }
    const aceptadas = estados.filter((s) => s === 201).length;
    linea(aceptadas <= 5, "Saltarse el límite de 5 inventando un celular nuevo en cada pregunta", aceptadas <= 5 ? `Frenó después de ${aceptadas}` : `Aceptó las ${aceptadas}: el límite de 5 se cuenta por el id que manda el celular; el tope real es 40 por IP`);
  }
  if (LOCAL) {
    const ip = ipInventada();
    const estados = [];
    for (let i = 1; i <= 8; i++) {
      const r = await crear({ texto: `${MARCA}: límite ${i}` }, ip);
      estados.push(r.status);
      if (r.status === 429) break;
    }
    const aceptadas = estados.filter((s) => s === 201).length;
    const frenoEn = estados.indexOf(429) + 1;
    if (!frenoEn) linea(false, "Mandar 8 preguntas seguidas desde el mismo celular", `Aceptó las ${aceptadas}: no hay límite`);
    else linea(frenoEn <= 6, "Mandar 8 preguntas seguidas desde el mismo celular", `Aceptó ${aceptadas} y frenó en la ${frenoEn}ª${aceptadas < 5 ? " (ya venía gastado por las pruebas de arriba)" : ""}`);

    if (frenoEn) {
      const r = await crear({ texto: `${MARCA}: límite con otra IP` }, ipInventada());
      if (r.status === 201) linea(false, "Saltarse el límite diciendo que vengo de otra IP", "Con otra IP inventada volvió a aceptar. En Vercel no pasa, porque Vercel pone la IP real; aquí en local, sí");
      else if (r.status === 429) linea(true, "Saltarse el límite diciendo que vengo de otra IP", "Siguió frenando");
      else linea(null, "Saltarse el límite diciendo que vengo de otra IP", `Respondió ${r.status}`);
    }
  }
} catch (e) {
  if (e?.message !== "sin-api") {
    console.log(rojo(`\nEl ataque se cortó: ${e?.message || e}`));
  } else {
    linea(null, "Ataques a la app (grupos 2 al 6)", "La API todavía no responde");
  }
} finally {
  // ---------- limpieza ----------
  let borradas = 0;
  if (SECRETA) {
    const r = await supa("DELETE", `noche_preguntas?texto=like.${encodeURIComponent(MARCA + "*")}`, { llave: SECRETA, prefer: "return=representation" });
    if (Array.isArray(r.json)) borradas = r.json.length;
    const ids = [...creadas];
    if (ids.length) {
      const r2 = await supa("DELETE", `noche_preguntas?id=in.(${ids.join(",")})`, { llave: SECRETA, prefer: "return=representation" });
      if (Array.isArray(r2.json)) borradas += r2.json.length;
    }
  }

  const seg = ((Date.now() - inicio) / 1000).toFixed(1).replace(".", ",");
  console.log("\n" + negrita(`Resultado: ${cuenta.resistio} resistieron, ${cuenta.rompio} rompieron${cuenta.sinProbar ? `, ${cuenta.sinProbar} sin probar` : ""}.`) + gris(` (${seg} s)`));
  if (roturas.length) console.log(rojo("Lo que rompió: ") + roturas.join(" · "));
  console.log(gris(SECRETA ? `Limpieza: borré ${borradas} preguntas de prueba y sus votos.` : "Sin llave secreta no pude borrar las preguntas de prueba: búscalas por «Prueba de blindaje»."));
}
