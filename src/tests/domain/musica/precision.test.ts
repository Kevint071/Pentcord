import { describe, expect, it } from "vitest";
import { parsearChordPro } from "@/domain/musica/chordpro";
import { renderizar } from "@/domain/musica/render";
import { transportarDocumento } from "@/domain/musica/transporte";
import { gradoAAcorde } from "@/domain/musica/grados";
import { claseDeTono } from "@/domain/musica/notas";
import { parsearAcorde } from "@/domain/musica/acordes";
import type { Calidad, CifradoRenderizado, Tono } from "@/domain/musica/tipos";

/**
 * A.7 · Suite de precisión — criterio **No-Go** de Fase 0 §8.
 *
 * 12 tonos × 24 calidades × 12 grados, en mayor y en menor, cada acorde
 * comprobado contra una tabla de teoría musical escrita a mano abajo. Si esto falla, la
 * conversión notas↔grados no es de fiar y no se avanza: es la prioridad #1
 * declarada del proyecto y el objetivo de calidad de Fase 0 §3.
 *
 * Se prueba la cadena completa —parsear ChordPro, transportar y renderizar—,
 * no las funciones sueltas: es lo que de verdad ve el músico.
 */

/**
 * Los 12 semitonos de cada tonalidad, **empezando por su tónica**. Escrita a
 * mano desde la armadura de cada tono, con la ortografía práctica de PentCord
 * (dirección según la armadura; nunca `E#`, `B#`, `Fb` ni `Cb`).
 */
const TABLA_DE_TEORIA: Record<Tono, string[]> = {
  C:    ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"],
  Db:   ["Db","D","Eb","E","F","Gb","G","Ab","A","Bb","B","C"],
  D:    ["D","D#","E","F","F#","G","G#","A","A#","B","C","C#"],
  Eb:   ["Eb","E","F","Gb","G","Ab","A","Bb","B","C","Db","D"],
  E:    ["E","F","F#","G","G#","A","A#","B","C","C#","D","D#"],
  F:    ["F","Gb","G","Ab","A","Bb","B","C","Db","D","Eb","E"],
  "F#": ["F#","G","G#","A","A#","B","C","C#","D","D#","E","F"],
  G:    ["G","G#","A","A#","B","C","C#","D","D#","E","F","F#"],
  Ab:   ["Ab","A","Bb","B","C","Db","D","Eb","E","F","Gb","G"],
  A:    ["A","A#","B","C","C#","D","D#","E","F","F#","G","G#"],
  Bb:   ["Bb","B","C","Db","D","Eb","E","F","Gb","G","Ab","A"],
  B:    ["B","C","C#","D","D#","E","F","F#","G","G#","A","A#"],
};

const TONOS_DEL_SELECTOR = Object.keys(TABLA_DE_TEORIA) as Tono[];

/** Cómo se escribe cada grado, semitono a semitono desde la tónica. */
const GRADOS = {
  mayor: {
    b:   ["1","b2","2","b3","3","4","b5","5","b6","6","b7","7"],
    "#": ["1","#1","2","#2","3","4","#4","5","#5","6","#6","7"],
  },
  menor: {
    b:   ["1","b2","2","3","b4","4","b5","5","6","b7","7","b1"],
    "#": ["1","#1","2","3","#3","4","#4","5","6","#6","7","#7"],
  },
};

/** La tríada propia de cada grado de la escala: la única que va sin calidad. */
const PROPIAS: Record<"mayor" | "menor", Record<string, Calidad>> = {
  mayor: { 1: "mayor", 2: "menor", 3: "menor", 4: "mayor", 5: "mayor", 6: "menor", 7: "dim" },
  menor: { 1: "menor", 2: "dim", 3: "mayor", 4: "menor", 5: "menor", 6: "mayor", 7: "mayor" },
};

/** Tónicas menores cuya armadura lleva bemoles: Cm, Dm, Fm, Gm y Bbm. */
const MENORES_CON_BEMOLES: Tono[] = ["C", "D", "F", "G", "Bb"];

/** El sufijo de cada calidad, escrito a mano y no importado del código. */
const SUFIJO: Record<Calidad, string> = {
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

/** Las que cambian al escribirse como grado: `M` mayor y `-` menor. */
const SUFIJO_EN_GRADO: Record<Calidad, string> = {
  ...SUFIJO,
  mayor: "M",
  menor: "-",
  m7: "-7",
  m7b5: "-7b5",
  m6: "-6",
  m9: "-9",
  madd9: "-add9",
  mmaj7: "-maj7",
  m11: "-11",
};

const CALIDADES_ESPERADAS = Object.keys(SUFIJO) as Calidad[];

/** El único acorde de una línea renderizada. */
function acordeUnico(cifrado: CifradoRenderizado): string | null {
  const linea = cifrado.lineas[0];
  if (linea.tipo !== "letra") throw new Error("esperaba una línea de letra");
  return linea.segmentos[0].acorde;
}

describe("A.7 · precisión de notas (12 tonos × 24 calidades × 12 grados)", () => {
  it.each(TONOS_DEL_SELECTOR)(
    "transporta los acordes de C a %s con la ortografía correcta",
    (destino) => {
      for (let grado = 0; grado < 12; grado++) {
        for (const calidad of CALIDADES_ESPERADAS) {
          const enDo = TABLA_DE_TEORIA.C[grado] + SUFIJO[calidad];
          const documento = parsearChordPro(`[${enDo}]letra`);

          expect(documento.errores, `«${enDo}» debería ser un acorde válido`).toEqual([]);

          const cifrado = renderizar(documento, {
            tonoOriginal: "C",
            tono: destino,
            modo: "notas",
          });

          expect(
            acordeUnico(cifrado),
            `${enDo} de C a ${destino}`,
          ).toBe(TABLA_DE_TEORIA[destino][grado] + SUFIJO[calidad]);
        }
      }
    },
  );
});

describe.each(["mayor", "menor"] as const)("A.7 · precisión de grados en %s", (escala) => {
  const menor = escala === "menor";

  it.each(TONOS_DEL_SELECTOR)(
    "numera los acordes de %s, con sostenidos y con bemoles, y vuelve sin pérdida",
    (tono) => {
      const tonica = claseDeTono(tono);
      const porDefecto = menor ? "#" : "b";

      for (let grado = 0; grado < 12; grado++) {
        for (const calidad of CALIDADES_ESPERADAS) {
          const nombre = TABLA_DE_TEORIA[tono][grado] + SUFIJO[calidad];

          for (const alteracion of ["#", "b", undefined] as const) {
            const cifrado = renderizar(parsearChordPro(`[${nombre}]letra`), {
              tonoOriginal: tono,
              tono,
              modo: "grados",
              menor,
              alteracion,
            });

            const numero = GRADOS[escala][alteracion ?? porDefecto][grado];
            const esperado =
              PROPIAS[escala][numero] === calidad
                ? numero
                : numero + SUFIJO_EN_GRADO[calidad];
            const escrito = acordeUnico(cifrado)!;

            expect(escrito, `${nombre} en ${tono} ${escala}`).toBe(esperado);
            expect(gradoAAcorde(escrito, tonica, menor), escrito).toEqual(
              parsearAcorde(nombre),
            );
          }
        }
      }
    },
  );
});

describe("A.7 · precisión de notas en menor", () => {
  it.each(TONOS_DEL_SELECTOR)("transporta de Am a %s menor con su armadura", (destino) => {
    const columna = MENORES_CON_BEMOLES.includes(destino) ? "F" : "C";
    // La fila de F está escrita con bemoles y la de C con sostenidos.
    const nombres = TABLA_DE_TEORIA[columna];
    const nota = (clase: number) =>
      nombres[(clase - claseDeTono(columna) + 12) % 12];

    for (let grado = 0; grado < 12; grado++) {
      const cifrado = renderizar(
        parsearChordPro(`[${TABLA_DE_TEORIA.A[grado]}m7]letra`),
        { tonoOriginal: "A", tono: destino, modo: "notas", menor: true },
      );
      expect(acordeUnico(cifrado)).toBe(
        `${nota((claseDeTono(destino) + grado) % 12)}m7`,
      );
    }
  });
});

describe("A.7 · comprobaciones de teoría musical, a mano", () => {
  it("acierta el I-IV-V-vi de las tonalidades más usadas", () => {
    const casos: [Tono, string[]][] = [
      ["C", ["C", "F", "G", "Am"]],
      ["G", ["G", "C", "D", "Em"]],
      ["D", ["D", "G", "A", "Bm"]],
      ["A", ["A", "D", "E", "F#m"]],
      ["E", ["E", "A", "B", "C#m"]],
      ["F", ["F", "Bb", "C", "Dm"]],
      ["Bb", ["Bb", "Eb", "F", "Gm"]],
      ["Eb", ["Eb", "Ab", "Bb", "Cm"]],
      ["Ab", ["Ab", "Db", "Eb", "Fm"]],
      ["Db", ["Db", "Gb", "Ab", "Bbm"]],
      ["B", ["B", "E", "F#", "G#m"]],
      ["F#", ["F#", "B", "C#", "D#m"]],
    ];

    for (const [tono, esperados] of casos) {
      const cifrado = renderizar(parsearChordPro("[C]a [F]b [G]c [Am]d"), {
        tonoOriginal: "C",
        tono,
        modo: "notas",
      });
      const linea = cifrado.lineas[0];
      if (linea.tipo !== "letra") throw new Error("esperaba una línea de letra");
      expect(linea.segmentos.map((s) => s.acorde), `I-IV-V-vi en ${tono}`).toEqual(
        esperados,
      );
    }
  });

  it("escribe los grados como dice la tabla del plan", () => {
    const grados = (texto: string, tono: Tono, menor: boolean) => {
      const linea = renderizar(parsearChordPro(texto), {
        tonoOriginal: tono,
        tono,
        modo: "grados",
        menor,
      }).lineas[0];
      if (linea.tipo !== "letra") throw new Error("esperaba una línea de letra");
      return linea.segmentos.map((s) => s.acorde).join(" ");
    };

    expect(grados("[C][Dm][Em][F][G][Am][Bdim]", "C", false)).toBe("1 2 3 4 5 6 7");
    expect(grados("[Am][Bdim][C][Dm][Em][F][G]", "A", true)).toBe("1 2 3 4 5 6 7");
    expect(grados("[A][E][Am7]", "A", true)).toBe("1M 5M 1-7");
    expect(grados("[E][Fm][G7][Am7][A7][Cmaj7]", "C", false)).toBe("3M 4- 57 6-7 67 1maj7");
  });

  it("nunca mezcla sostenidos y bemoles, tampoco en el bajo", () => {
    const documento = parsearChordPro("[Bb/D#]a [C#m7]b [Ab]c");
    const pintar = (alteracion: "#" | "b") => {
      const linea = renderizar(documento, {
        tonoOriginal: "C",
        tono: "C",
        modo: "notas",
        alteracion,
      }).lineas[0];
      if (linea.tipo !== "letra") throw new Error("esperaba una línea de letra");
      return linea.segmentos.map((s) => s.acorde);
    };

    expect(pintar("#")).toEqual(["A#/D#", "C#m7", "G#"]);
    expect(pintar("b")).toEqual(["Bb/Eb", "Dbm7", "Ab"]);
  });

  it("da la vuelta completa: de C a cualquier tono y de vuelta a C", () => {
    const original = parsearChordPro(
      "{verso}\n[C]uno [Am7]dos [F]tres [G7]cuatro [C/E]cinco",
    );

    for (const intermedio of TONOS_DEL_SELECTOR) {
      const ida = transportarDocumento(original, "C", intermedio);
      const vuelta = transportarDocumento(ida, intermedio, "C");

      expect(vuelta, `ida y vuelta por ${intermedio}`).toEqual(original);
    }
  });
});
