import { NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { exigirAdministrador } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    await exigirAdministrador(request);

    const versiones = await prisma.version.findMany({
      // Aportes por revisar y eliminaciones solicitadas (RN-019).
      where: {
        eliminadoEn: null,
        OR: [{ estado: "pendiente" }, { eliminacionSolicitadaEn: { not: null } }],
      },
      select: {
        id: true,
        estado: true,
        eliminacionSolicitadaEn: true,
        tonoOriginal: true,
        menor: true,
        nota: true,
        creadoEn: true,
        autor: { select: { username: true } },
        cancion: { select: { titulo: true, artista: true } },
      },
      orderBy: { id: "asc" },
      // shortcut: solo las 100 más antiguas, paginar si la cola crece más.
      take: 100,
    });

    return NextResponse.json(versiones);
  } catch (error) {
    return toErrorResponse(error);
  }
}
