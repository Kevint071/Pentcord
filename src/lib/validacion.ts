/** Reglas que comprueban igual la pantalla y la API. */

export const MINIMO_DE_CONTRASENA = 8;

export function esCorreo(texto: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto);
}

/**
 * La ruta si es de esta app, o el inicio. `volverA` llega en la URL: sin esto,
 * un enlace al login podría acabar llevando a cualquier sitio.
 */
export function rutaInterna(ruta: string | null | undefined): string {
  const base = "http://interna.invalid";
  try {
    // El navegador entiende `/\evil.com` y `/.//evil.com` como otro dominio, así
    // que se compara la dirección ya resuelta y no el texto.
    const url = new URL(ruta ?? "/", base);
    const destino = `${url.pathname}${url.search}${url.hash}`;
    return url.origin === base && !destino.startsWith("//") ? destino : "/";
  } catch {
    return "/";
  }
}
