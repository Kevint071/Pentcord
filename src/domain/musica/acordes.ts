/**
 * A.2 · Parser y formateador de acordes (RN-005).
 *
 * Las calidades soportadas son las de `CALIDADES`, más la inversión con bajo
 * (`C/E`). Cualquier otra cosa —`C7b9`, `C6/9`— **no es un error del parser**:
 * devuelve `null`, y quien llama decide qué hacer con eso. En el visor se pinta
 * tal cual y marcado; al guardar, solo se avisa (RN-005).
 *
 * De entrada se aceptan las grafías alternativas más frecuentes (`Cmin`,
 * `CM7`, `Csus`), pero de salida siempre se escribe la forma canónica: si el
 * aportante escribió `CMaj7`, el visor muestra `Cmaj7`.
 */
import { claseDePitch, nombrarNota } from "./notas";
import type { Acorde, Alteracion, Calidad, ClaseDePitch } from "./tipos";

/** Orden estable, usado también por la suite de precisión de A.7. */
export const CALIDADES: readonly Calidad[] = [
  "mayor",
  "menor",
  "septima",
  "maj7",
  "m7",
  "sus2",
  "sus4",
  "dim",
  "dim7",
  "m7b5",
  "aug",
  "aug7",
  "6",
  "m6",
  "9",
  "maj9",
  "m9",
  "add9",
  "madd9",
  "mmaj7",
  "7sus4",
  "5",
  "11",
  "m11",
  "13",
] as const;

/**
 * Lo que se acepta escrito detrás de la raíz. Es un `Map` a propósito: con un
 * objeto plano, un sufijo como `toString` heredaría un valor de
 * `Object.prototype` y `CtoString` pasaría por acorde válido.
 */
const CALIDAD_POR_SUFIJO = new Map<string, Calidad>([
  ["", "mayor"],
  ["M", "mayor"],
  ["maj", "mayor"],
  ["m", "menor"],
  ["min", "menor"],
  ["-", "menor"],
  ["7", "septima"],
  ["maj7", "maj7"],
  ["Maj7", "maj7"],
  ["M7", "maj7"],
  ["m7", "m7"],
  ["min7", "m7"],
  ["-7", "m7"],
  ["sus2", "sus2"],
  ["sus4", "sus4"],
  // `sus` a secas es sus4 por convención.
  ["sus", "sus4"],
  ["dim", "dim"],
  ["°", "dim"],
  ["º", "dim"],
  ["dim7", "dim7"],
  ["°7", "dim7"],
  ["º7", "dim7"],
  ["m7b5", "m7b5"],
  ["min7b5", "m7b5"],
  ["-7b5", "m7b5"],
  ["ø", "m7b5"],
  ["ø7", "m7b5"],
  ["aug", "aug"],
  ["+", "aug"],
  ["aug7", "aug7"],
  ["7#5", "aug7"],
  ["+7", "aug7"],
  ["6", "6"],
  ["m6", "m6"],
  ["min6", "m6"],
  ["-6", "m6"],
  ["9", "9"],
  ["maj9", "maj9"],
  ["Maj9", "maj9"],
  ["M9", "maj9"],
  ["m9", "m9"],
  ["min9", "m9"],
  ["-9", "m9"],
  ["add9", "add9"],
  ["add2", "add9"],
  ["madd9", "madd9"],
  ["-add9", "madd9"],
  ["mmaj7", "mmaj7"],
  ["mM7", "mmaj7"],
  ["-maj7", "mmaj7"],
  ["7sus4", "7sus4"],
  ["7sus", "7sus4"],
  ["5", "5"],
  ["11", "11"],
  ["m11", "m11"],
  ["min11", "m11"],
  ["-11", "m11"],
  ["13", "13"],
]);

/** La calidad que corresponde a un sufijo escrito, o `undefined` si no es de RN-005. */
export function calidadDeSufijo(sufijo: string): Calidad | undefined {
  return CALIDAD_POR_SUFIJO.get(sufijo);
}

/** Cómo se escribe cada calidad. Es la única forma que sale del dominio. */
export const SUFIJO_DE_CALIDAD: Record<Calidad, string> = {
  mayor: "",
  menor: "m",
  septima: "7",
  maj7: "maj7",
  m7: "m7",
  sus2: "sus2",
  sus4: "sus4",
  dim: "dim",
  dim7: "dim7",
  m7b5: "m7b5",
  aug: "aug",
  aug7: "aug7",
  "6": "6",
  m6: "m6",
  "9": "9",
  maj9: "maj9",
  m9: "m9",
  add9: "add9",
  madd9: "madd9",
  mmaj7: "mmaj7",
  "7sus4": "7sus4",
  "5": "5",
  "11": "11",
  m11: "m11",
  "13": "13",
};

/** Raíz (obligatoria) y todo lo que venga detrás (la calidad, sin validar). */
const RAIZ_Y_SUFIJO = /^([A-G][#b]?)(.*)$/;

/** Interpreta un acorde, o `null` si no es de los tipos de RN-005. */
export function parsearAcorde(texto: string): Acorde | null {
  const barra = texto.indexOf("/");
  const cuerpo = barra === -1 ? texto : texto.slice(0, barra);
  const nombreDelBajo = barra === -1 ? null : texto.slice(barra + 1);

  const partes = RAIZ_Y_SUFIJO.exec(cuerpo);
  if (!partes) return null;

  const raiz = claseDePitch(partes[1]);
  if (raiz === null) return null;

  const calidad = CALIDAD_POR_SUFIJO.get(partes[2]);
  if (calidad === undefined) return null;

  let bajo: ClaseDePitch | null = null;
  if (nombreDelBajo !== null) {
    bajo = claseDePitch(nombreDelBajo);
    if (bajo === null) return null;
  }

  return { raiz, calidad, bajo };
}

/** Escribe un acorde, raíz y bajo con el mismo signo. */
export function nombrarAcorde(acorde: Acorde, alteracion: Alteracion): string {
  const cuerpo = nombrarNota(acorde.raiz, alteracion) + SUFIJO_DE_CALIDAD[acorde.calidad];
  if (acorde.bajo === null) return cuerpo;
  return `${cuerpo}/${nombrarNota(acorde.bajo, alteracion)}`;
}
