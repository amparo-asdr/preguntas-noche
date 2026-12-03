# Preguntas de la noche · contrato del equipo

App para Beers & Code: cada persona de la sala escribe una pregunta desde su celular, todos votan, la tele muestra la más votada en grande y quien dicta la marca «respondiendo» y «respondida». Si la persona dejó su correo, le llega un aviso cuando su pregunta se respondió.

Next.js 16 (Cache Components) + Supabase (proyecto del muro, `nkrupalrdztbcuiootkx`) + Resend. Puerto local 3456. Lee `AGENTS.md` y la guía de `node_modules/next/dist/docs/` antes de escribir código: esta versión de Next cambia cosas.

## Quién es dueño de qué (nadie toca archivos de otro)

| Agente | Archivos |
|---|---|
| datos | `supabase/migrations/*`, `app/api/**`, `lib/datos.ts`, `lib/validar.ts`, `lib/limite.ts` |
| pantallas | `app/page.tsx`, `app/sala/**`, `app/moderar/**`, `components/**`, `lib/usar-*.ts`, `app/globals.css` |
| correos | `lib/correos.ts`, `emails/**` |
| blindaje | `scripts/**`, `BLINDAJE.md` |
| integrador (conversación principal) | `lib/tipos.ts`, `CONTRATO.md`, `package.json`, `.env.local`, `app/layout.tsx`, git |

Nadie instala dependencias ni hace commits: si falta algo, se anota en la sección «Pedidos al integrador» de abajo.

## Base de datos (la crea «datos»)

- `noche_preguntas`: `id uuid pk default gen_random_uuid()`, `texto text` (3 a 280), `nombre text null` (hasta 40), `correo text null`, `votos int default 0`, `estado text default 'abierta'` (abierta | respondiendo | respondida), `oculta bool default false`, `creado_en timestamptz default now()`.
- `noche_votos`: `pregunta_id uuid fk`, `votante text` (id al azar que guarda el celular), `creado_en`, pk (pregunta_id, votante).
- RLS prendido en las dos, sin políticas para anónimos: todo pasa por la API con la llave secreta. El correo nunca sale de la base hacia el navegador.

## API (la hace «datos»)

- `GET /api/preguntas` → `{ preguntas: Pregunta[] }`, sin ocultas ni correo, ordenadas: respondiendo primero, después abiertas por votos (desc) y fecha, al final respondidas.
- `POST /api/preguntas` body `{ texto, nombre?, correo? }` → `201 { pregunta }`; valida largos y correo; límite de 5 preguntas por IP cada 10 minutos.
- `POST /api/preguntas/[id]/votar` body `{ votante }` → `{ votos }`; un voto por votante por pregunta (repetir no suma); atómico.
- `PATCH /api/preguntas/[id]` header `x-moderar: <ADMIN_TOKEN>` body `{ estado }` o `{ oculta: true }` → `{ pregunta }`. Al pasar a `respondida`, si tiene correo, llama `avisarRespondida(pregunta, correo)` de `lib/correos.ts` sin bloquear la respuesta.
- Errores: `{ error: "texto en castellano para la persona" }` con 400, 401, 404 o 429.

## Pantallas (las hace «pantallas»)

- `/` celular: caja para escribir la pregunta (nombre y correo opcionales, con la frase «te aviso cuando la responda»), lista de preguntas con botón de voto (el `votante` se guarda en localStorage), se refresca cada 3 s.
- `/sala` tele 16:9: la pregunta «respondiendo» o la más votada en grande, las siguientes cuatro abajo con sus votos, un QR a `/` con la dirección escrita, se refresca cada 2 s.
- `/moderar?token=…` para quien dicta: lista con botones «Responder ahora», «Respondida» y «Ocultar».
- Gráfica Beers & Code: fondo blanco, tinta `#0a0a0a`, ámbar `#e8b24a` como único acento, Helvetica Neue 900 y 300, esquinas duras, sin sombras, sin emojis. Textos en castellano chileno, tuteo, sin la palabra cerveza.

## Pedidos al integrador

(vacío)
