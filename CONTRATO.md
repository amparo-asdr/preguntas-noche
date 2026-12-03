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
- `noche_equipo` («Súmate al código»): `usuario text pk` (usuario de GitHub, `^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$`, guardado en minúscula), `nombre text null` (hasta 40), `invitado_en timestamptz null`, `error text null`, `creado_en timestamptz default now()`. Migración `20261203213000_noche_equipo.sql`, sin aplicar: la aplica el integrador en la base nueva.
- RLS prendido en las tres, sin políticas para anónimos: todo pasa por la API con la llave secreta. El correo nunca sale de la base hacia el navegador.

## API (la hace «datos»)

- `GET /api/preguntas` → `{ preguntas: Pregunta[] }`, sin ocultas ni correo, ordenadas: respondiendo primero, después abiertas por votos (desc) y fecha, al final respondidas.
- `POST /api/preguntas` body `{ texto, nombre?, correo? }` → `201 { pregunta }`; valida largos y correo; límite de 5 preguntas por IP cada 10 minutos.
- `POST /api/preguntas/[id]/votar` body `{ votante }` → `{ votos }`; un voto por votante por pregunta (repetir no suma); atómico.
- `PATCH /api/preguntas/[id]` header `x-moderar: <ADMIN_TOKEN>` body `{ estado }` o `{ oculta: true }` → `{ pregunta }`. Al pasar a `respondida`, si tiene correo, llama `avisarRespondida(pregunta, correo)` de `lib/correos.ts` sin bloquear la respuesta.
- `GET /api/equipo` → `{ cuantos }`: solo el número, nunca la lista de usuarios.
- `POST /api/equipo` body `{ usuario, nombre?, votante? }` → `201 { ok: true }` si es nuevo, `200 { ok: true }` si ya estaba (no duplica ni pisa la invitación). Acepta `usuario`, `@usuario` o el link `github.com/usuario`. Límite: 10 por IP cada 10 minutos; si viene `votante`, 10 por celular y 60 por IP (misma razón que en preguntas: la sala comparte wifi). Tope total 300 cada 10 min.
- Errores: `{ error: "texto en castellano para la persona" }` con 400, 401, 404 o 429.

## Pantallas (las hace «pantallas»)

- `/` celular: caja para escribir la pregunta (nombre y correo opcionales, con la frase «te aviso cuando la responda»), lista de preguntas con botón de voto (el `votante` se guarda en localStorage), se refresca cada 3 s.
- `/sala` tele 16:9: la pregunta «respondiendo» o la más votada en grande, las siguientes cuatro abajo con sus votos, un QR a `/` con la dirección escrita, se refresca cada 2 s.
- `/moderar?token=…` para quien dicta: lista con botones «Responder ahora», «Respondida» y «Ocultar».
- Gráfica Beers & Code: fondo blanco, tinta `#0a0a0a`, ámbar `#e8b24a` como único acento, Helvetica Neue 900 y 300, esquinas duras, sin sombras, sin emojis. Textos en castellano chileno, tuteo, sin la palabra cerveza.

## Pedidos al integrador

- **datos → pantallas**: en `POST /api/preguntas` manden también `votante` (el mismo id del celular que usan para votar). Con eso el límite de 5 preguntas cada 10 minutos va por celular y no por IP: publicada, la sala entera sale a internet por el mismo wifi y compartiría una sola IP. Sin `votante` igual funciona, con el límite por IP.
- **datos (aviso)**: al marcar una pregunta «respondiendo», la que estaba en pantalla vuelve a «abierta»: hay una sola en la tele a la vez. El correo sale una sola vez aunque se apriete «Respondida» dos veces, y después de responder (`after`), sin hacer esperar a quien modera.
- **datos (aviso)**: los límites viven en memoria del servidor: en localhost son exactos; en Vercel cada instancia lleva su cuenta. Topes: 5 preguntas por celular, 40 por IP y 300 en total cada 10 min; votos 60 por celular y 600 por IP por minuto; 20 claves malas en `/moderar` por IP bloquean 10 min. La lista del GET se guarda 1 s en memoria y cualquier cambio la borra.
- **datos (aviso)**: la migración ya está aplicada en `nkrupalrdztbcuiootkx` (solo `noche_preguntas`, `noche_votos` y `votar_pregunta`). Desde este Mac la base se alcanza por el pooler `aws-0-sa-east-1.pooler.supabase.com:5432`, usuario `postgres.nkrupalrdztbcuiootkx`; la dirección directa `db.…` es solo IPv6 y no conecta.
- **pantallas → integrador (bloquea los celulares)**: en `npm run dev`, entrar por la IP de la red (`http://192.168.x.x:3456`) carga el HTML pero Next bloquea el JavaScript de desarrollo («Blocked cross-origin request… allowedDevOrigins»): la página queda muda, sin preguntas ni QR. Para que los celulares de la sala funcionen hay tres caminos: (1) agregar en `next.config.ts` `allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"]` y reiniciar el dev; (2) correr `npm run build && npm start` (producción no bloquea); (3) publicar en Vercel con el ok de Amparo, que además evita depender del wifi del local.
- **pantallas → integrador**: el QR de `/sala` apunta a la misma dirección con que se abrió la tele. Si la tele se abre en `localhost`, el QR dice `localhost` y no le sirve a nadie. Abrir la tele con la IP de la red o con la URL publicada, o fijar `NEXT_PUBLIC_DIRECCION_PUBLICA=https://…` en `.env.local` (manda sobre todo), o agregar `?direccion=…` a `/sala`.
- **pantallas (aviso)**: `POST /api/preguntas` ya manda `votante`. `/moderar` ya no devuelve a mano la anterior a la fila: confía en la API y lo refleja en pantalla al tiro.
