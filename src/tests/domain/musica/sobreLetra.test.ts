import { describe, expect, it } from "vitest";
import { convertirAcordesSobreLetra, parsearChordPro } from "@/domain/musica";

describe("convertirAcordesSobreLetra", () => {
  it("coloca cada acorde en la columna en la que estaba escrito", () => {
    expect(
      convertirAcordesSobreLetra("C              G\nCuando salga el sol"),
    ).toBe("[C]Cuando salga el[G] sol");
  });

  it("alarga la letra si el acorde cae más allá del final", () => {
    expect(convertirAcordesSobreLetra("C       G7\nSol")).toBe("[C]Sol     [G7]");
  });

  it("traduce los rótulos de sección y deja los acordes sin letra en su línea", () => {
    const convertido = convertirAcordesSobreLetra(
      ["Intro: C  G", "", "[Verse 1]", "Am     F/A", "Hola, mundo", "", "Coro:", "C | G", ""].join("\n"),
    );
    expect(convertido).toBe(
      ["{intro}", "[C]  [G]", "", "{verso}", "[Am]Hola, m[F/A]undo", "", "{coro}", "[C] | [G]", ""].join("\n"),
    );
    expect(parsearChordPro(convertido!).errores).toEqual([]);
  });

  it("conserva los acordes que PentCord no sabe transportar", () => {
    expect(convertirAcordesSobreLetra("C7b9 C6/9\nHola que tal")).toBe(
      "[C7b9]Hola [C6/9]que tal",
    );
  });

  it("no toca lo que ya es ChordPro, ni la letra suelta", () => {
    expect(convertirAcordesSobreLetra("{verso}\n[C]Hola [G]mundo")).toBeNull();
    expect(convertirAcordesSobreLetra("[C] [G]\nHola mundo")).toBeNull();
    expect(convertirAcordesSobreLetra("Dame la mano\nAma y canta")).toBeNull();
    expect(convertirAcordesSobreLetra("")).toBeNull();
  });

  it("responde al instante con una línea larga que casi parece un acorde", () => {
    const inicio = performance.now();
    convertirAcordesSobreLetra(`A${"1".repeat(5000)}x\nletra`);
    expect(performance.now() - inicio).toBeLessThan(200);
  });
});
