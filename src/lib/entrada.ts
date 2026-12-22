import { ApiError } from "@/lib/errors";

/** El cuerpo JSON de la petición. Lanza `VALIDATION_ERROR` si no es un objeto. */
export async function leerCuerpo(
  request: Request,
): Promise<Record<string, unknown>> {
  const cuerpo: unknown = await request.json().catch(() => null);
  if (typeof cuerpo !== "object" || cuerpo === null) {
    throw new ApiError("VALIDATION_ERROR", "El cuerpo debe ser un objeto JSON");
  }
  return cuerpo as Record<string, unknown>;
}

const MAXIMO_ID = 2 ** 31 - 1;

/** Un id de la base de datos, venga de la ruta o del cuerpo. */
export function leerId(valor: unknown): number {
  const id = typeof valor === "string" ? Number(valor) : valor;
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1 || id > MAXIMO_ID) {
    throw new ApiError("VALIDATION_ERROR", "El id no es válido");
  }
  return id;
}

/** Un entero positivo de la consulta: lo que no lo sea toma el valor por defecto. */
export function leerEntero(
  texto: string | null,
  porDefecto: number,
  maximo: number,
): number {
  const numero = Number.parseInt(texto ?? "", 10);
  return Number.isNaN(numero) ? porDefecto : Math.min(Math.max(numero, 1), maximo);
}

/** Un texto obligatorio, sin espacios alrededor y dentro del límite. */
export function leerTexto(valor: unknown, campo: string, maximo: number): string {
  const texto = typeof valor === "string" ? valor.trim() : "";
  if (texto === "") {
    throw new ApiError("VALIDATION_ERROR", `Falta el campo ${campo}`, { campo });
  }
  if (texto.length > maximo) {
    throw new ApiError(
      "VALIDATION_ERROR",
      `El campo ${campo} admite hasta ${maximo} caracteres`,
      { campo },
    );
  }
  return texto;
}

/** Igual que `leerTexto`, pero vacío o ausente es `null`. */
export function leerTextoOpcional(valor: unknown, campo: string, maximo: number) {
  if (valor === undefined || valor === null) return null;
  if (typeof valor === "string" && valor.trim() === "") return null;
  return leerTexto(valor, campo, maximo);
}
