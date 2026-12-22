/** Qué se admite como foto de perfil (HU-12), en la pantalla y en la API. */

export const LIMITE_FOTO = 10 * 1024 * 1024;

export const TIPOS_DE_FOTO = ["image/jpeg", "image/png", "image/webp"];

/** ¿Es de verdad un JPG, PNG o WebP? Mira el contenido, no el tipo declarado. */
export function esFoto(bytes: Uint8Array) {
  const firma = String.fromCharCode(...bytes.subarray(0, 12));
  return (
    firma.startsWith("\xff\xd8\xff") ||
    firma.startsWith("\x89PNG\r\n\x1a\n") ||
    (firma.startsWith("RIFF") && firma.slice(8) === "WEBP")
  );
}
