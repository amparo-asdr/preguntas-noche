// Correo «Respondí tu pregunta en Beers & Code». Funciones puras: arman asunto, HTML y texto plano.
// Gráfica Beers & Code: fondo blanco, tinta #0a0a0a, ámbar #e8b24a solo en la línea de la cita, Helvetica, 16 px.

export const ASUNTO_RESPONDIDA = "Respondí tu pregunta en Beers & Code";

const TINTA = "#0a0a0a";
const GRIS = "#5c5c5c";
const AMBAR = "#e8b24a";
const LETRA = "'Helvetica Neue', Helvetica, Arial, sans-serif";

type Datos = { texto: string; nombre: string | null };

function escapar(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function saludo(nombre: string | null): string {
  const limpio = (nombre ?? "").trim().replace(/\s+/g, " ");
  return limpio ? `Hola ${limpio},` : "Hola,";
}

const CIERRE = "Qué bueno que la hiciste: seguro más de alguien en la sala tenía la misma duda.";
const FIRMA = ["Un abrazo,", "Amparo", "Beers & Code · VDRC"];

export function textoRespondida({ texto, nombre }: Datos): string {
  return [
    saludo(nombre),
    "",
    "Esta noche respondí tu pregunta en Beers & Code:",
    "",
    `«${texto.trim()}»`,
    "",
    CIERRE,
    "",
    ...FIRMA,
  ].join("\n");
}

export function htmlRespondida({ texto, nombre }: Datos): string {
  const p = `margin:0 0 20px;font-family:${LETRA};font-size:16px;line-height:1.55;color:${TINTA};`;
  const pregunta = escapar(texto.trim()).replace(/\n/g, "<br>");
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${escapar(ASUNTO_RESPONDIDA)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;">Esta noche respondí tu pregunta en Beers &amp; Code.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;">
<tr><td align="center" style="padding:40px 20px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="text-align:left;">
<p style="${p}">${escapar(saludo(nombre))}</p>
<p style="${p}">Esta noche respondí tu pregunta en Beers &amp; Code:</p>
<blockquote style="margin:0 0 24px;padding:4px 0 4px 18px;border-left:2px solid ${AMBAR};font-family:${LETRA};font-size:18px;line-height:1.5;font-weight:700;color:${TINTA};">${pregunta}</blockquote>
<p style="${p}">${escapar(CIERRE)}</p>
<p style="margin:0;font-family:${LETRA};font-size:16px;line-height:1.55;color:${TINTA};">${escapar(FIRMA[0])}<br>${escapar(FIRMA[1])}<br><span style="color:${GRIS};">${escapar(FIRMA[2])}</span></p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
