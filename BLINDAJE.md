# Blindaje · Preguntas de la noche

Revisión del agente «blindaje», jueves 3-dic-2026, 20:40, contra `next dev` en `localhost:3456` y contra Supabase con la llave pública.

```
npm run ataque
```

Resultado: **34 ataques resistieron y 4 rompieron.** Ninguno saca correos, llaves ni el token, y nadie entra a la base por la puerta de atrás. Lo que rompe son los límites (votos y preguntas) y un bloqueo que puede dejar a quien dicta sin botones.

## Arreglar antes de las 21:30

### 1. Cualquiera en la misma red deja a quien dicta sin botones 10 minutos

- Dónde: `app/api/preguntas/[id]/route.ts:14-19` (dueño: «datos»).
- Qué pasa: el bloqueo por 20 claves malas se mira **antes** de revisar la clave y se cuenta por IP. Si alguien manda 20 claves malas desde la IP de quien dicta, la clave buena también recibe 429 «Demasiados intentos» por 10 minutos. En Vercel, con la sala en el mismo wifi, todos comparten la IP de Amparo. En local, basta mandar la cabecera `x-forwarded-for` con la IP de quien dicta (`::1` si modera desde el mismo Mac).
- Prueba: el ataque «Dejar a quien dicta sin botones» lo hace con una IP inventada y la clave buena vuelve con 429.
- Arreglo (la clave buena pasa siempre; el bloqueo solo frena a quien falla). El token tiene 24 caracteres hexadecimales al azar, no se adivina a mano:

```ts
const recibida = request.headers.get("x-moderar");
if (!claveCorrecta(recibida)) {
  if (estaBloqueado(fallos, FALLOS_MAX, DIEZ_MIN))
    return responderError(429, "Demasiados intentos con una clave mala. Espera unos minutos.", 600);
  limitar(fallos, FALLOS_MAX, DIEZ_MIN);
  return responderError(401, "Esta pantalla es solo para quien dicta: falta la clave o no sirve.");
}
```

### 2. El token de moderar queda a la vista en la barra de direcciones

- Dónde: `components/moderar.tsx:12` (dueño: «pantallas»).
- Qué pasa: `/moderar?token=…` deja el token en la barra, en el historial y en cualquier pantalla compartida. Si se abre en el computador conectado al proyector, la sala lo lee y puede marcar «respondida» (eso dispara el correo) u ocultar preguntas.
- Arreglo: guardar el token en `sessionStorage` y limpiar la dirección al cargar.

```tsx
const deUrl = useSearchParams().get("token");
const [token, setToken] = useState("");
useEffect(() => {
  if (deUrl) {
    sessionStorage.setItem("noche-moderar", deUrl);
    window.history.replaceState(null, "", "/moderar");
  }
  setToken(deUrl || sessionStorage.getItem("noche-moderar") || "");
}, [deUrl]);
```

- Regla para la noche, con o sin arreglo: moderar desde el celular, nunca en la pantalla proyectada.

## Rompe, pero se puede vivir con eso esta noche

### 3. Se pueden inflar los votos inventando celulares

- Dónde: `app/api/preguntas/[id]/votar/route.ts:17-23` y `lib/usar-votante.ts:9-12`.
- Qué pasa: el id del celular lo inventa el propio celular. Un script desde un solo computador sumó 20 votos de 20 «celulares» distintos; el tope es 60 por id y 600 por IP cada minuto. Un voto repetido desde el mismo id no suma, y 20 votos al mismo tiempo no pierden ninguno: el conteo es correcto, lo que se puede falsear es quién vota.
- Impacto: alguien con un script pone su pregunta arriba en la tele. Quien dicta lo ve en `/moderar` y decide qué responde, así que para una sala de 20 se puede aceptar.
- Arreglo si se quiere: tope por IP y pregunta (`voto-ip-pregunta:${ip}:${id}`, máximo 25, para que una sala detrás del mismo wifi siga votando). De fondo: que el id del celular lo entregue el servidor en una cookie firmada, con tope de ids nuevos por IP.

### 4. El límite de 5 preguntas se salta cambiando el id del celular

- Dónde: `app/api/preguntas/route.ts:32-39`.
- Qué pasa: «persona» es el `votante` que manda el celular. Cambiándolo en cada pregunta entraron 8 de 8; el tope real es 40 por IP cada 10 minutos y 300 en total. Es una decisión de «datos» para no bloquear a una sala detrás del mismo wifi.
- Arreglo si se quiere: bajar `pregunta-ip` de 40 a 25.

### 5. En local, la IP la inventa quien pregunta

- Dónde: `lib/limite.ts:38-42`, y `node_modules/next/dist/server/base-server.js:620`, donde Next solo pone `x-forwarded-for` si no viene (`??=`).
- Qué pasa: corriendo en local, cualquier celular puede decir que viene de otra IP, así que los topes por IP no frenan a nadie. Solo aguantan los topes totales (300 preguntas cada 10 minutos; los votos no tienen tope total). En Vercel no pasa: `x-vercel-forwarded-for` lo pone Vercel.
- Lo que **no probé a propósito**: con IPs e ids inventados, un script puede mandar 300 preguntas en un minuto. La tele se llenaría de basura, nadie más podría preguntar por 10 minutos y habría que ocultarlas una por una. No lo corrí porque bloquearía a la sala.
- Arreglo: para la noche, publicarla en Vercel resuelve los puntos 4 y 5 (con el ok de Amparo). Si queda en local, un interruptor `PREGUNTAS_CERRADAS=1` que haga responder 403 al `POST /api/preguntas` permite cortar una avalancha sin reiniciar nada.

## Fuera del ataque, para quien integra

- **El correo no les llega a los participantes**: `lib/correos.ts:8` usa el remitente de prueba `onboarding@resend.dev`, que solo entrega al dueño de la cuenta de Resend. Para que llegue hace falta un dominio verificado. Cuando lo tenga, cualquiera puede escribir el correo de otra persona; el texto va escapado (`emails/respondida.ts:46`) y quien dicta ve la pregunta antes de marcarla, así que el riesgo es bajo.
- **Corre con `next dev`** (proceso 56643). Para la sala conviene `npm run build && npm start`: es más rápido y no muestra el panel de errores con código.

## Lo que resistió

- La base con la llave pública: leer preguntas, leer votos, escribir, cambiar votos, borrar y llamar a `votar_pregunta` responden 401 «permiso denegado» (RLS prendido, permisos revocados y la función solo para `service_role`, en `supabase/migrations/20261203203000_preguntas_noche.sql`).
- Lo que se escribe: vacía, puros espacios, 5.000 letras, nombre de 500, correo falso, correo con `Bcc` colado, lista en vez de texto y basura que no es JSON vuelven con 400 y un mensaje en castellano (`lib/validar.ts`, cuerpo máximo de 4 KB).
- Campos inventados al crear (`votos: 9999`, `estado: respondida`, `id` propio): se ignoran (`lib/validar.ts:66` solo pasa texto, nombre y correo).
- HTML y `<script>` en la pregunta: se guarda como texto y React lo pinta como letras. No hay `dangerouslySetInnerHTML`, `innerHTML` ni `eval` en `app/`, `components/` ni `lib/`.
- Votos: repetir no suma, 10 a la vez desde el mismo celular cuentan uno, 20 a la vez desde celulares distintos suman justo 20 (la fila se bloquea en la base). Id raro o inexistente: 404 sin mostrar errores internos.
- Botones de quien dicta sin token, con token inventado, con token vacío y 50 intentos al azar: 401, y la pregunta no cambia. La clave se compara con `timingSafeEqual`.
- Ocultas: no salen en la lista y no se pueden votar.
- Lo que baja al celular: el correo no está en la lista ni en las páginas (`lib/datos.ts:8` no lo pide). En `/`, `/sala`, `/moderar` y sus 20 archivos de código no viaja la llave secreta, el token, la llave de Resend ni la clave de la base.

## Cómo se usa el ataque

- `npm run ataque` contra `localhost:3456`. Contra otra dirección: `ATAQUE_URL=https://… npm run ataque`; ahí se salta lo que gastaría el límite de la sala o dejaría a quien dicta sin botones.
- Cada corrida dura unos 5 segundos, crea unas 18 preguntas que empiezan con «Prueba de blindaje» (se ven un momento en la tele) y las borra al final con sus votos. Gasta unas 18 de las 300 preguntas totales permitidas cada 10 minutos.
- Usa la llave pública para atacar. La llave secreta y el token solo los usa para esconder una pregunta de prueba, para comparar lo que baja al celular (nunca los imprime) y para limpiar.
