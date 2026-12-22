import { NextResponse } from "next/server";
import { leerId } from "@/lib/entrada";
import { ApiError, toErrorResponse } from "@/lib/errors";
import { getUserFromToken } from "@/lib/getUserFromToken";
import { exigirUsuario, versionVisiblePara } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = leerId((await params).id);
    // No tener sesión no es un error aquí (RN-008). Quien no puede ver la
    // versión recibe el mismo 404 que si no existiera (RN-015).
    const { userdb } = await getUserFromToken(request);

    const version = await prisma.version.findFirst({
      where: { id, ...versionVisiblePara(userdb) },
      select: {
        id: true,
        autorId: true,
        estado: true,
        tonoOriginal: true,
        menor: true,
        nota: true,
        contenidoChordpro: true,
        cancion: { select: { id: true, titulo: true, artista: true } },
      },
    });
    if (!version) {
      throw new ApiError("NOT_FOUND", "La versión no ha sido encontrada");
    }

    return NextResponse.json({ data: version });
  } catch (error) {
    return toErrorResponse(error);
  }
}

/** RN-019 · El administrador la elimina (borrado lógico); su autor lo solicita. */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { userId, userdb, esAdmin } = await exigirUsuario(request);
    const id = leerId((await params).id);

    const version = await prisma.version.findFirst({
      where: { id, ...versionVisiblePara(userdb) },
      select: { autorId: true },
    });
    if (!version) {
      throw new ApiError("NOT_FOUND", "La versión no ha sido encontrada");
    }
    if (!esAdmin) {
      if (version.autorId !== userId) throw new ApiError("FORBIDDEN");
      // Repetir la solicitud no cambia la fecha de la primera.
      await prisma.version.updateMany({
        where: { id, eliminacionSolicitadaEn: null },
        data: { eliminacionSolicitadaEn: new Date() },
      });
      return NextResponse.json(
        { message: "Eliminación solicitada" },
        { status: 202 },
      );
    }

    await prisma.version.update({
      where: { id },
      data: { estado: "eliminada", eliminadoEn: new Date() },
    });

    return NextResponse.json({ message: "Versión eliminada" });
  } catch (error) {
    return toErrorResponse(error);
  }
}
