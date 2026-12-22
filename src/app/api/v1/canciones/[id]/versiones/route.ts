import { NextResponse } from "next/server";
import { leerCuerpo, leerId } from "@/lib/entrada";
import { ApiError, toErrorResponse } from "@/lib/errors";
import { getUserFromToken } from "@/lib/getUserFromToken";
import { leerAporte } from "@/lib/leerAporte";
import { exigirUsuario, versionVisiblePara } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const cancionId = leerId((await params).id);
    const { userdb } = await getUserFromToken(request);

    const versiones = await prisma.version.findMany({
      where: { cancionId, ...versionVisiblePara(userdb) },
      select: {
        id: true,
        autorId: true,
        estado: true,
        tonoOriginal: true,
        menor: true,
        nota: true,
        creadoEn: true,
        autor: { select: { username: true, eliminadoEn: true } },
      },
      // Fijo, para que «Versión 2» sea siempre la misma.
      orderBy: { id: "asc" },
    });

    return NextResponse.json({
      data: versiones.map(({ autor, ...version }) => ({
        ...version,
        // Quien eliminó su cuenta deja sus versiones, pero no su nombre.
        autor: autor.eliminadoEn ? null : autor.username,
      })),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { userdb } = await exigirUsuario(request);
    const cancionId = leerId((await params).id);
    const aporte = leerAporte(await leerCuerpo(request), userdb);

    const cancion = await prisma.cancion.findFirst({
      where: { id: cancionId, eliminadoEn: null },
      select: { id: true },
    });
    if (!cancion) throw new ApiError("NOT_FOUND", "Canción no encontrada");

    const version = await prisma.version.create({
      data: { ...aporte, cancionId },
      select: { id: true, estado: true, tonoOriginal: true },
    });

    return NextResponse.json(
      {
        data: {
          id: version.id,
          estado: version.estado,
          tono_original: version.tonoOriginal,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
