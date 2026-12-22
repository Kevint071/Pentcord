/**
 * Preferencias pequeñas que se recuerdan en este navegador. Con el
 * almacenamiento bloqueado (o en el servidor) no se recuerda nada, sin fallar.
 */
type Almacen = "localStorage" | "sessionStorage";

export function recordado(clave: string, almacen: Almacen = "localStorage") {
  try {
    return globalThis[almacen].getItem(clave);
  } catch {
    return null;
  }
}

/** Guarda el valor, o lo olvida si es `null`. */
export function recordar(
  clave: string,
  valor: string | null,
  almacen: Almacen = "localStorage",
) {
  try {
    if (valor === null) globalThis[almacen].removeItem(clave);
    else globalThis[almacen].setItem(clave, valor);
  } catch {
    // Almacenamiento bloqueado o lleno.
  }
}
