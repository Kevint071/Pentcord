import { NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { exigirUsuario } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const { userId } = await exigirUsuario(request);
    const versiones = await prisma.version.findMany({
      where: { autorId: userId, eliminadoEn: null },
      include: { cancion: { select: { titulo: true, artista: true } } },
      orderBy: { id: "desc" },
    });

    return NextResponse.json(versiones);
  } catch (error) {
    return toErrorResponse(error);
  }
}
