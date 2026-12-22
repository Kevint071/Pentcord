import { NextResponse } from "next/server";
import { leerId } from "@/lib/entrada";
import { ApiError, toErrorResponse } from "@/lib/errors";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const id = leerId((await params).id);

    // RN-008: ver una canción no exige cuenta. Tampoco se filtra por `estado`:
    // nada lo pasa nunca a "verificada", así que filtrar daría 404 siempre. Lo
    // que se revisa son las versiones, y esas ya las filtra su propia ruta.
    const cancion = await prisma.cancion.findFirst({
      where: { id, eliminadoEn: null },
      select: { id: true, titulo: true, artista: true, creadoEn: true },
    });
    if (!cancion) throw new ApiError("NOT_FOUND", "Canción no encontrada");

    return NextResponse.json({ data: cancion });
  } catch (error) {
    return toErrorResponse(error);
  }
}
