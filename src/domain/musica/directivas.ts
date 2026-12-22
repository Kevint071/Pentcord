/**
 * Lo que va entre llaves en un ChordPro: secciones (en español y en inglés) y
 * los tres metadatos que rellenan el formulario de aportar.
 */
import { parsearAcorde } from "./acordes";
import { TONOS } from "./notas";
import type { DirectivaDeSeccion, Tono } from "./tipos";

/** Las secciones, en el orden en que suelen aparecer. */
export const DIRECTIVAS: readonly DirectivaDeSeccion[] = [
  "intro",
  "verso",
  "precoro",
  "coro",
  "puente",
  "interludio",
  "solo",
  "final",
] as const;

/** Otros nombres habituales de cada sección, ya normalizados (`normalizar`). */
const SINONIMOS = new Map<string, DirectivaDeSeccion>([
  ...DIRECTIVAS.map((d) => [d, d] as const),
  ["introduccion", "intro"],
  ["verse", "verso"],
  ["estrofa", "verso"],
  ["prechorus", "precoro"],
  ["preestribillo", "precoro"],
  ["chorus", "coro"],
  ["estribillo", "coro"],
  ["refrain", "coro"],
  ["bridge", "puente"],
  ["interlude", "interludio"],
  ["instrumental", "interludio"],
  ["outro", "final"],
  ["ending", "final"],
  // Abreviaturas del estándar: start of chorus, verse y bridge.
  ["soc", "coro"],
  ["sov", "verso"],
  ["sob", "puente"],
]);

/** «Pre-Chorus 2:» → `prechorus`. */
function normalizar(nombre: string) {
  return nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z]/g, "");
}

/** La sección que nombra un texto como «Verse 2» o «Estribillo», o `null`. */
export function seccionDe(nombre: string): DirectivaDeSeccion | null {
  return SINONIMOS.get(normalizar(nombre)) ?? null;
}

/** Una línea que es **solo** una llave, con lo que sea dentro. */
export const SOLO_DIRECTIVA = /^\s*\{(.*)\}\s*$/;

const METADATO = /^(title|t|artist|key)\s*:\s*(.*)$/i;
const INICIO_DE_SECCION = /^start_of_(\w+)/i;
const FIN_DE_SECCION = /^(end_of_\w+|eoc|eov|eob)\b/i;

export type Directiva =
  | { clase: "seccion"; seccion: DirectivaDeSeccion }
  /** Se entiende, pero no se pinta: metadatos y cierres de sección. */
  | { clase: "invisible" }
  | { clase: "desconocida" };

export function interpretarDirectiva(contenido: string): Directiva {
  const texto = contenido.trim();
  if (METADATO.test(texto) || FIN_DE_SECCION.test(texto)) {
    return { clase: "invisible" };
  }

  // `{start_of_verse: Verse 1}` y `{chorus}`; lo que sigue a `:` es un rótulo.
  const nombre = INICIO_DE_SECCION.exec(texto)?.[1] ?? texto.split(":")[0];
  const seccion = seccionDe(nombre);
  return seccion ? { clase: "seccion", seccion } : { clase: "desconocida" };
}

export type Tonalidad = { tono: Tono; menor: boolean };

/** Lee `C`, `F#m` o `Gbm` como tonalidad, o `null` si no lo es. */
export function leerTonalidad(texto: string): Tonalidad | null {
  const acorde = parsearAcorde(texto.trim());
  if (!acorde || acorde.bajo !== null) return null;
  if (acorde.calidad !== "mayor" && acorde.calidad !== "menor") return null;
  return { tono: TONOS[acorde.raiz], menor: acorde.calidad === "menor" };
}

export type Metadatos = {
  titulo?: string;
  artista?: string;
  tonalidad?: Tonalidad;
};

/** `{title:}`, `{artist:}` y `{key:}`, si el texto los trae rellenos. */
export function leerMetadatos(texto: string): Metadatos {
  const metadatos: Metadatos = {};

  for (const linea of texto.split(/\r\n|\r|\n/)) {
    const partes = METADATO.exec(SOLO_DIRECTIVA.exec(linea)?.[1].trim() ?? "");
    const valor = partes?.[2].trim();
    if (!partes || !valor) continue;

    const clave = partes[1].toLowerCase();
    if (clave === "artist") metadatos.artista ??= valor;
    else if (clave === "key") metadatos.tonalidad ??= leerTonalidad(valor) ?? undefined;
    else metadatos.titulo ??= valor;
  }

  return metadatos;
}
