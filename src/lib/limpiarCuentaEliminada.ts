import cloudinary from "@/lib/cloudinary";
import { extractPublicId } from "@/lib/extractPublicId";
import { prisma } from "@/lib/prisma";
import type { User } from "@/generated/prisma/client";

/**
 * Prepara una cuenta eliminada para volver a usarse como si fuera nueva: sin
 * favoritos, sin foto y sin las sesiones que hubiera abiertas.
 */
export async function limpiarCuentaEliminada(
  user: Pick<User, "id" | "fotoPerfilUrl">,
) {
  await prisma.favorito.deleteMany({ where: { userId: user.id } });

  const publicId = user.fotoPerfilUrl && extractPublicId(user.fotoPerfilUrl);
  if (publicId) {
    try {
      await cloudinary.uploader.destroy(publicId);
    } catch (err) {
      // Que falle el borrado de la foto no impide volver a crear la cuenta.
      console.error("Error eliminando foto anterior de Cloudinary:", err);
    }
  }

  return {
    rol: "musico",
    fotoPerfilUrl: null,
    eliminadoEn: null,
    creadoEn: new Date(),
    versionSesion: { increment: 1 },
  } as const;
}
