import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { leerCuerpo, leerEntero, leerTexto } from "@/lib/entrada";
import { toErrorResponse } from "@/lib/errors";
import { leerAporte } from "@/lib/leerAporte";
import { normalizarBusqueda } from "@/lib/normalizarBusqueda";
import { exigirUsuario } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  // Extraer parámetros
  const searchVariable = searchParams.get("titulo")?.trim();
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.max(1, parseInt(searchParams.get("limit") || "9", 10));
  const skip = (page - 1) * limit;

  try {
    // Buscar en título o artista
    const whereCondition: Prisma.CancionWhereInput = searchVariable
      ? {
          OR: [
            {
              titulo: {
                contains: searchVariable,
                mode: "insensitive",
              },
            },
            {
              artista: {
                contains: searchVariable,
                mode: "insensitive",
              },
            },
          ],
        }
      : {};

    // Consulta paralela: datos y totalizador
    const [canciones, total] = await Promise.all([
      prisma.cancion.findMany({
        where: whereCondition,
        skip,
        take: limit,
        orderBy: {
          titulo: "asc",
        },
      }),

      prisma.cancion.count({
        where: whereCondition,
      }),
    ]);

    return NextResponse.json({
      data: canciones,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Error al obtener el listado de canciones" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const { userdb } = await exigirUsuario(request);
    const cuerpo = await leerCuerpo(request);
    const titulo = leerTexto(cuerpo.titulo, "titulo", 200);
    const artista = leerTexto(cuerpo.artista, "artista", 200);
    const aporte = leerAporte(cuerpo, userdb);

    // Canción y primera versión se crean juntas, o ninguna.
    const { cancion, version } = await prisma.$transaction(async (tx) => {
      const cancion = await tx.cancion.create({
        data: {
          titulo,
          artista,
          busqueda: normalizarBusqueda(`${titulo} ${artista}`),
        },
        select: { id: true, titulo: true, artista: true },
      });

      const version = await tx.version.create({
        data: { ...aporte, cancionId: cancion.id },
        select: { id: true, estado: true, tonoOriginal: true },
      });

      return { cancion, version };
    });

    return NextResponse.json(
      {
        id: cancion.id,
        titulo: cancion.titulo,
        artista: cancion.artista,
        version: {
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
