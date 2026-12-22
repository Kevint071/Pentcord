import type { ClaseDeErrorDeSintaxis, ErrorDeSintaxis } from "./tipos";

/**
 * Qué impide guardar y qué solo se avisa (RN-013 / RN-005). Lo aplican igual la
 * pantalla de aportar y la API.
 *
 * El parser (A.3) acumula en la misma lista dos cosas distintas:
 *
 * - **El texto está mal escrito**: un corchete sin cerrar o unos corchetes
 *   vacíos. Aquí el documento no se puede interpretar como quien lo escribió
 *   pretendía, así que no se guarda hasta corregirlo (RN-013).
 * - **Una llave que PentCord no usa** (`{capo: 2}`). Es ChordPro correcto: se
 *   enseña tal cual y se avisa.
 * - **El acorde no es de los tipos de RN-005** (`C7b9`, `C6/9`…).
 *   El ChordPro está bien formado; lo que pasa es que PentCord no sabe
 *   transportar ese acorde. Bloquear el guardado aquí dejaría fuera media
 *   canción real, y además contradiría a RN-005, que dice explícitamente que un
 *   acorde no reconocido **se guarda y se muestra tal y como lo escribió quien
 *   aportó la versión**. Se avisa, no se bloquea.
 */
const BLOQUEANTES: readonly ClaseDeErrorDeSintaxis[] = [
  "corchete-sin-cerrar",
  "corchete-vacio",
];

export type ErroresSeparados = {
  /** Impiden guardar. */
  bloqueantes: ErrorDeSintaxis[];
  /** Se guardan y se muestran tal cual, sin transportar ni traducir. */
  avisos: ErrorDeSintaxis[];
};

export function separarErrores(
  errores: readonly ErrorDeSintaxis[],
): ErroresSeparados {
  const bloqueantes: ErrorDeSintaxis[] = [];
  const avisos: ErrorDeSintaxis[] = [];

  for (const error of errores) {
    if (BLOQUEANTES.includes(error.clase)) bloqueantes.push(error);
    else avisos.push(error);
  }

  return { bloqueantes, avisos };
}
