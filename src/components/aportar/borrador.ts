import { esTono } from "@/domain/musica";
import type { Tono } from "@/domain/musica";

/** Lo escrito en Aportar, guardado en este navegador hasta que se envía. */
export type Borrador = {
  titulo: string;
  artista: string;
  tono: Tono;
  menor: boolean;
  nota: string;
  contenido: string;
};

export function leerBorrador(clave: string): Borrador | null {
  try {
    const b = JSON.parse(localStorage.getItem(clave) ?? "null");
    const valido =
      typeof b?.titulo === "string" &&
      typeof b.artista === "string" &&
      typeof b.contenido === "string" &&
      esTono(b.tono);
    // Los de antes de que existieran `menor` y `nota` siguen valiendo.
    return valido
      ? { ...b, menor: b.menor === true, nota: String(b.nota ?? "") }
      : null;
  } catch {
    return null;
  }
}

/** Guarda el borrador, o lo borra si es `null`. */
export function guardarBorrador(clave: string, borrador: Borrador | null) {
  try {
    if (borrador) localStorage.setItem(clave, JSON.stringify(borrador));
    else localStorage.removeItem(clave);
  } catch {
    // Almacenamiento bloqueado o lleno: se puede aportar igual, sin red.
  }
}
