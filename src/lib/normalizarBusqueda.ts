/**
 * Texto sin tildes y en minúsculas: «Canción» y «cancion» son lo mismo al
 * buscar. La migración que rellena `canciones.busqueda` hace lo mismo en SQL.
 */
export function normalizarBusqueda(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
