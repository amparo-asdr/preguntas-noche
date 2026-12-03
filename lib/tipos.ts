// Contrato compartido. Lo cambia solo quien integra; si un agente necesita otro campo, lo anota en CONTRATO.md.
export type Estado = "abierta" | "respondiendo" | "respondida";

export type Pregunta = {
  id: string;
  texto: string;          // 3 a 280 caracteres
  nombre: string | null;  // opcional, hasta 40
  votos: number;
  estado: Estado;
  creado_en: string;      // ISO
};

export const LIMITES = { texto: 280, nombre: 40 } as const;
