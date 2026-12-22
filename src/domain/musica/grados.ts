/**
 * A.5 · Conversor acorde ↔ grado, sistema numérico tipo Nashville
 * (HU-06, RN-004).
 *
 * ## La notación de PentCord
 *
 * Un grado se escribe **número + sufijo**, y opcionalmente **`/` + número**
 * para el bajo. El número solo es el acorde propio de la escala; la calidad se
 * escribe cuando el acorde se sale de ella (`M` mayor, `-` menor) o cuando no
 * es una tríada: séptimas, `sus` y demás la llevan siempre completa.
 *
 * | Escrito | Significa | En C | En Am |
 * | --- | --- | --- | --- |
 * | `1`     | el acorde propio del primer grado | `C` | `Am` |
 * | `6`     | el acorde propio del sexto grado  | `Am` | `F` |
 * | `1M`    | primer grado, mayor aunque la escala no lo pida | (`1`) | `A` |
 * | `4-`    | cuarto grado, menor aunque la escala no lo pida | `Fm` | (`4`) |
 * | `57`    | quinto grado, séptima             | `G7` | `E7` |
 * | `6-7`   | sexto grado, séptima menor        | `Am7` | `Fm7` |
 * | `1maj7` | primer grado, séptima mayor       | `Cmaj7` | `Amaj7` |
 * | `b7M`   | séptimo grado bemol, mayor        | `Bb` | `F#` |
 * | `1/3`   | primer grado con bajo en el tercero | `C/E` | `Am/C` |
 *
 * El número siempre es **un solo dígito del 1 al 7**, así que `57` no es
 * ambiguo: el `5` es el grado y el `7` es la calidad. En una canción menor se
 * cuenta desde la tónica menor, sobre la escala menor natural.
 *
 * Las raíces de fuera de la escala van todas con sostenido o todas con bemol.
 * De entrada se aceptan las dos, y también la `m` de siempre (`6m7` = `6-7`).
 *
 * **Siempre relativo al tono activo en pantalla** (RN-004): el mismo `G` es
 * `5` mientras se lee en C y `1` en cuanto se transporta a G. La tónica es un
 * parámetro, nunca un valor global.
 */
import { SUFIJO_DE_CALIDAD, calidadDeSufijo } from "./acordes";
import type { Acorde, Alteracion, Calidad, ClaseDePitch } from "./tipos";

type Escala = {
  /** Semitonos de cada grado (1–7) sobre la tónica. */
  semitonos: readonly number[];
  /** La tríada propia de cada grado. */
  triadas: readonly Calidad[];
};

const MAYOR: Escala = {
  semitonos: [0, 2, 4, 5, 7, 9, 11],
  triadas: ["mayor", "menor", "menor", "mayor", "mayor", "menor", "dim"],
};

const MENOR: Escala = {
  semitonos: [0, 2, 3, 5, 7, 8, 10],
  triadas: ["menor", "dim", "mayor", "menor", "menor", "mayor", "mayor"],
};

/** Alteración opcional, un dígito 1–7, y lo que venga detrás (la calidad). */
const GRADO_Y_SUFIJO = /^([#b]?)([1-7])(.*)$/;

/** Solo el número del grado, sin calidad: lo que va detrás de la barra. */
const SOLO_GRADO = /^([#b]?)([1-7])$/;

/** Los grados en mayor se empiezan a leer con bemoles; en menor, con sostenidos. */
export function alteracionDeGrados(menor: boolean): Alteracion {
  return menor ? "#" : "b";
}

function enOctava(semitonos: number) {
  return ((semitonos % 12) + 12) % 12;
}

function gradoDe(
  clase: ClaseDePitch,
  tonica: ClaseDePitch,
  { semitonos }: Escala,
  alteracion: Alteracion,
): string {
  const distancia = enOctava(clase - tonica);
  const propio = semitonos.indexOf(distancia);
  if (propio !== -1) return String(propio + 1);

  // Fuera de la escala: el grado de un semitono más abajo (#) o más arriba (b).
  const vecino = enOctava(distancia + (alteracion === "#" ? -1 : 1));
  return `${alteracion}${semitonos.indexOf(vecino) + 1}`;
}

function claseDeGrado(
  alteracion: string,
  numero: string,
  tonica: ClaseDePitch,
  { semitonos }: Escala,
): ClaseDePitch {
  const desplazamiento = alteracion === "#" ? 1 : alteracion === "b" ? -1 : 0;
  return enOctava(
    tonica + semitonos[Number(numero) - 1] + desplazamiento,
  ) as ClaseDePitch;
}

/** La calidad como se escribe en un grado: `M` mayor y `-` en lugar de `m`. */
function sufijoDeGrado(calidad: Calidad): string {
  if (calidad === "mayor") return "M";
  return SUFIJO_DE_CALIDAD[calidad].replace(/^m(?!aj)/, "-");
}

/** Escribe un acorde como grado respecto a la tónica activa. */
export function acordeAGrado(
  acorde: Acorde,
  tonica: ClaseDePitch,
  menor = false,
  alteracion = alteracionDeGrados(menor),
): string {
  const escala = menor ? MENOR : MAYOR;
  const grado = gradoDe(acorde.raiz, tonica, escala, alteracion);
  // Con una raíz alterada el índice es NaN: no hay acorde propio que omitir.
  const esPropio = escala.triadas[Number(grado) - 1] === acorde.calidad;
  const cuerpo = esPropio ? grado : grado + sufijoDeGrado(acorde.calidad);

  if (acorde.bajo === null) return cuerpo;
  return `${cuerpo}/${gradoDe(acorde.bajo, tonica, escala, alteracion)}`;
}

/** Lee un grado y lo devuelve a notas, o `null` si no es un grado válido. */
export function gradoAAcorde(
  texto: string,
  tonica: ClaseDePitch,
  menor = false,
): Acorde | null {
  const escala = menor ? MENOR : MAYOR;
  const barra = texto.indexOf("/");
  const cuerpo = barra === -1 ? texto : texto.slice(0, barra);
  const gradoDelBajo = barra === -1 ? null : texto.slice(barra + 1);

  const partes = GRADO_Y_SUFIJO.exec(cuerpo);
  if (!partes) return null;
  const [, alteracion, numero, sufijo] = partes;

  // Sin calidad escrita es el acorde propio; en una raíz alterada, el mayor.
  const calidad =
    sufijo === "" && alteracion === ""
      ? escala.triadas[Number(numero) - 1]
      : calidadDeSufijo(sufijo);
  if (calidad === undefined) return null;

  let bajo: ClaseDePitch | null = null;
  if (gradoDelBajo !== null) {
    const partesDelBajo = SOLO_GRADO.exec(gradoDelBajo);
    if (!partesDelBajo) return null;
    bajo = claseDeGrado(partesDelBajo[1], partesDelBajo[2], tonica, escala);
  }

  return { raiz: claseDeGrado(alteracion, numero, tonica, escala), calidad, bajo };
}
