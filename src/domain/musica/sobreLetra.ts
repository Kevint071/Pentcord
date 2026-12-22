/**
 * Convierte a ChordPro el formato en el que suelen circular los cifrados: los
 * acordes en una línea y la letra debajo.
 *
 * ```
 * [Verse 1]                       {verso}
 * C              G          →
 * Cuando salga el sol             [C]Cuando salga el[G] sol
 * ```
 */
import { seccionDe } from "./directivas";

/**
 * Algo con pinta de acorde, aunque PentCord no sepa transportarlo (`C7b9`): al
 * convertir interesa colocarlo, no entenderlo.
 */
const PINTA_DE_ACORDE =
  /^[A-G][#b]?(?:maj|Maj|min|dim|aug|sus|add|[mM°ºø+-]|[#b]?\d|\([#b]?\d{1,2}\))*(?:\/(?:[A-G][#b]?|9))?$/;

/** Lo que se cuela entre los acordes sin ser uno: compases y repeticiones. */
const RELLENO = /^(?:\|+:?|:?\|+|[-–%/.]+|\(?x\d+\)?|\d+x)$/i;

/** «Intro: C G Am» → el rótulo y lo que sigue. */
const ROTULO = /^\s*([^:[\]{}]{1,20}):\s*(.*)$/;

/** «[Verse 1]», solo en su línea. */
const ENTRE_CORCHETES = /^\s*\[([^\]]+)\]\s*$/;

function esLineaDeAcordes(linea: string): boolean {
  const trozos = linea.trim().split(/\s+/);
  return (
    trozos.some((t) => PINTA_DE_ACORDE.test(t)) &&
    trozos.every((t) => PINTA_DE_ACORDE.test(t) || RELLENO.test(t))
  );
}

/** Los tabuladores desplazan los acordes: se cambian por sus espacios. */
function sinTabuladores(linea: string) {
  let salida = "";
  for (const caracter of linea) {
    salida += caracter === "\t" ? " ".repeat(8 - (salida.length % 8)) : caracter;
  }
  return salida;
}

/** Mete cada acorde en la letra, en la columna en la que estaba escrito. */
function fundir(acordes: string, letra: string): string {
  let salida = "";
  let columna = 0;
  for (const trozo of acordes.matchAll(/\S+/g)) {
    if (!PINTA_DE_ACORDE.test(trozo[0])) continue;
    salida += letra.slice(columna, trozo.index).padEnd(trozo.index - columna);
    salida += `[${trozo[0]}]`;
    columna = trozo.index;
  }
  return salida + letra.slice(columna);
}

function soloAcordes(linea: string): string {
  return linea.replace(/\S+/g, (t) => (PINTA_DE_ACORDE.test(t) ? `[${t}]` : t));
}

/** El rótulo de sección que haya en la línea, y lo que quede detrás de él. */
function separarSeccion(linea: string) {
  const entero = ENTRE_CORCHETES.exec(linea);
  if (entero) {
    const seccion = seccionDe(entero[1]);
    return seccion ? { seccion, resto: "" } : null;
  }

  const partes = ROTULO.exec(linea);
  if (partes && (partes[2] === "" || esLineaDeAcordes(partes[2]))) {
    const seccion = seccionDe(partes[1]);
    if (seccion) return { seccion, resto: partes[2] };
  }
  return null;
}

/**
 * El texto en ChordPro, o `null` si no tiene ninguna línea de acordes sobre su
 * letra (o sea, si no hay nada que convertir).
 */
export function convertirAcordesSobreLetra(texto: string): string | null {
  const lineas = texto.split(/\r\n|\r|\n/).map(sinTabuladores);
  const salida: string[] = [];
  let convertidas = 0;

  for (let i = 0; i < lineas.length; i += 1) {
    const conSeccion = separarSeccion(lineas[i]);
    if (conSeccion) salida.push(`{${conSeccion.seccion}}`);
    const linea = conSeccion ? conSeccion.resto : lineas[i];
    if (conSeccion && linea === "") continue;

    if (!esLineaDeAcordes(linea)) {
      salida.push(linea);
      continue;
    }

    const siguiente = lineas[i + 1] ?? "";
    const hayLetraDebajo =
      siguiente.trim() !== "" &&
      !/[[\]{}]/.test(siguiente) &&
      !esLineaDeAcordes(siguiente) &&
      !separarSeccion(siguiente);

    if (hayLetraDebajo && !conSeccion) {
      salida.push(fundir(linea, siguiente));
      convertidas += 1;
      i += 1;
    } else {
      salida.push(soloAcordes(linea));
    }
  }

  return convertidas > 0 ? salida.join("\n") : null;
}
