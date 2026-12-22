import { NextResponse } from "next/server";
import { leerCuerpo, leerId } from "@/lib/entrada";
import { ApiError, toErrorResponse } from "@/lib/errors";
import { exigirUsuario, versionVisiblePara } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const { userId, userdb } = await exigirUsuario(request);

    // RN-019: las que dejaron de ser visibles se omiten sin avisar.
    const favoritos = await prisma.favorito.findMany({
      where: { userId, version: versionVisiblePara(userdb) },
      include: { version: { include: { cancion: true } } },
      orderBy: { creadoEn: "desc" },
    });

    return NextResponse.json(favoritos);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { userId, userdb } = await exigirUsuario(request);
    const versionId = leerId((await leerCuerpo(request)).versionId);

    const version = await prisma.version.findFirst({
      where: { id: versionId, ...versionVisiblePara(userdb) },
      select: { id: true },
    });
    if (!version) {
      throw new ApiError("NOT_FOUND", "La versión no ha sido encontrada");
    }

    // RN-006: guardarla dos veces no es un error.
    const favorito = await prisma.favorito.upsert({
      where: { userId_versionId: { userId, versionId } },
      create: { userId, versionId },
      update: {},
    });

    return NextResponse.json(
      { message: "Versión agregada a favoritos", favorito },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { userId } = await exigirUsuario(request);
    const versionId = leerId((await leerCuerpo(request)).versionId);

    // Quitar una que no estaba tampoco es un error.
    await prisma.favorito.deleteMany({ where: { userId, versionId } });

    return NextResponse.json({ message: "Versión eliminada de favoritos" });
  } catch (error) {
    return toErrorResponse(error);
  }
}
