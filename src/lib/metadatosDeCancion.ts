import type { Metadata } from "next";
import { leerId } from "@/lib/entrada";
import { versionVisiblePara } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

/**
 * Título de pestaña con la canción y su artista, que es también lo que se ve al
 * compartir el enlace. Solo si hay una versión pública: el nombre de algo sin
 * revisar no sale de aquí.
 */
export async function metadatosDeCancion(
  id: string,
  campo: "id" | "cancionId",
  porDefecto: string,
): Promise<Metadata> {
  try {
    const version = await prisma.version.findFirst({
      where: {
        [campo]: leerId(id),
        ...versionVisiblePara(null),
        cancion: { eliminadoEn: null },
      },
      select: { cancion: { select: { titulo: true, artista: true } } },
    });
    if (!version) return { title: porDefecto };

    const { titulo, artista } = version.cancion;
    const title = `${titulo} — ${artista}`;
    const description = `Letra y acordes de ${titulo}, de ${artista}, en el tono que necesites.`;
    return { title, description, openGraph: { title, description } };
  } catch {
    // Un id imposible, o la base de datos caída: la pantalla ya lo cuenta.
    return { title: porDefecto };
  }
}
