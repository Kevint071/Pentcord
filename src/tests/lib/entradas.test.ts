import { describe, expect, it, test } from "vitest";
import { leerCuerpo, leerEntero, leerId } from "@/lib/entrada";
import { esFoto } from "@/lib/foto";
import { normalizarBusqueda } from "@/lib/normalizarBusqueda";
import { esCorreo, rutaInterna } from "@/lib/validacion";

describe("rutaInterna", () => {
  it.each(["/perfil", "/versiones/12?tono=D#coro", "/"])("deja pasar %s", (ruta) => {
    expect(rutaInterna(ruta)).toBe(ruta);
  });

  it.each([
    "https://evil.example/a",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/.//evil.example",
    "javascript:alert(1)",
    "//",
    "",
    null,
    undefined,
  ])("manda al inicio con %j", (ruta) => {
    expect(rutaInterna(ruta)).toBe("/");
  });
});

test("esFoto mira el contenido, no el nombre ni el tipo declarado", () => {
  const bytes = (texto: string) => Uint8Array.from(texto, (c) => c.charCodeAt(0));

  expect(esFoto(bytes("\xff\xd8\xff\xe0resto"))).toBe(true);
  expect(esFoto(bytes("\x89PNG\r\n\x1a\nresto"))).toBe(true);
  expect(esFoto(bytes("RIFF1234WEBPVP8 "))).toBe(true);
  expect(esFoto(bytes("%PDF-1.7"))).toBe(false);
  expect(esFoto(bytes("RIFF1234WAVEfmt "))).toBe(false);
  expect(esFoto(bytes(""))).toBe(false);
});

test("esCorreo", () => {
  expect(esCorreo("ana@pentcord.dev")).toBe(true);
  for (const malo of ["ana", "ana@", "ana@pentcord", "a na@x.es", "@x.es"]) {
    expect(esCorreo(malo)).toBe(false);
  }
});

test("normalizarBusqueda quita tildes y mayúsculas", () => {
  // El mismo resultado que da la migración en SQL.
  expect(normalizarBusqueda("Canción del Ñandú Éxito")).toBe("cancion del nandu exito");
});

test("leerId solo acepta ids que caben en la base de datos", () => {
  expect(leerId("12")).toBe(12);
  expect(leerId(12)).toBe(12);
  for (const malo of ["abc", "1.5", "0", "-1", "99999999999", "", null, {}, [3]]) {
    expect(() => leerId(malo)).toThrow();
  }
});

test("leerEntero", () => {
  expect(leerEntero("abc", 9, 50)).toBe(9);
  expect(leerEntero(null, 9, 50)).toBe(9);
  expect(leerEntero("51", 9, 50)).toBe(50);
  expect(leerEntero("-4", 9, 50)).toBe(1);
});

test("un cuerpo que no es un objeto JSON es un error de validación, no un 500", async () => {
  for (const body of ["{", "null", '"hola"', undefined]) {
    const peticion = new Request("http://localhost", { method: "POST", body });
    await expect(leerCuerpo(peticion)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  }
});
