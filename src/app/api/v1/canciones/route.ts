import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { leerCuerpo, leerEntero, leerTexto } from "@/lib/entrada";
import { toErrorResponse } from "@/lib/errors";
import { leerAporte } from "@/lib/leerAporte";
import { normalizarBusqueda } from "@/lib/normalizarBusqueda";
import { exigirUsuario } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

const MAXIMO_POR_PAGINA = 50;
const MAXIMO_DE_SUGERENCIAS = 6;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const termino = normalizarBusqueda(searchParams.get("titulo")?.trim() ?? "");
    const autor = searchParams.get("autor")?.trim();
    const page = leerEntero(searchParams.get("page"), 1, 100_000);
    const limit = leerEntero(searchParams.get("limit"), 9, MAXIMO_POR_PAGINA);

    const where: Prisma.CancionWhereInput = {
      eliminadoEn: null,
      // Sin una versión verificada no hay nada que abrir, y su título no lo ha
      // revisado nadie.
      versiones: { some: { estado: "verificada", eliminadoEn: null } },
      ...(termino ? { busqueda: { contains: termino } } : {}),
      ...(autor ? { artista: autor } : {}),
    };

    const [canciones, total, artistas] = await Promise.all([
      prisma.cancion.findMany({
        where,
        select: { id: true, titulo: true, artista: true },
        skip: (page - 1) * limit,
        take: limit,
        // El id desempata: sin él, una canción podría salir en dos páginas.
        orderBy:
          searchParams.get("orden") === "recientes"
            ? [{ creadoEn: "desc" }, { id: "desc" }]
            : [{ titulo: "asc" }, { id: "asc" }],
      }),
      prisma.cancion.count({ where }),
      // Artistas entre los que acotar una búsqueda que aún no lo está.
      termino && !autor
        ? prisma.cancion.groupBy({
            by: ["artista"],
            where,
            orderBy: { artista: "asc" },
            take: MAXIMO_DE_SUGERENCIAS,
          })
        : [],
    ]);

    return NextResponse.json({
      data: canciones,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
      autoresSugeridos: artistas.map(({ artista }) => artista),
    });
  } catch (error) {
    return toErrorResponse(error);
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
