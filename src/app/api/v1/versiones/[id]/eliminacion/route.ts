import { NextResponse } from "next/server";
import { leerCuerpo, leerId } from "@/lib/entrada";
import { ApiError, toErrorResponse } from "@/lib/errors";
import { exigirAdministrador } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

/** RN-019 · El administrador decide sobre una eliminación solicitada. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await exigirAdministrador(request);
    const id = leerId((await params).id);
    const { eliminar } = await leerCuerpo(request);

    if (typeof eliminar !== "boolean") {
      throw new ApiError("VALIDATION_ERROR", "Falta indicar si se elimina", {
        campo: "eliminar",
      });
    }

    // La solicitud se comprueba en la misma escritura: si dos administradores
    // deciden a la vez, solo cuenta la primera decisión.
    const { count } = await prisma.version.updateMany({
      where: { id, eliminadoEn: null, eliminacionSolicitadaEn: { not: null } },
      data: eliminar
        ? { estado: "eliminada", eliminadoEn: new Date() }
        : { eliminacionSolicitadaEn: null },
    });

    if (count === 0) {
      const existe = await prisma.version.findFirst({
        where: { id, eliminadoEn: null },
        select: { id: true },
      });
      throw existe
        ? new ApiError("CONFLICT", "Esta versión ya no tiene una solicitud pendiente")
        : new ApiError("NOT_FOUND", "La versión no ha sido encontrada");
    }

    return NextResponse.json({
      message: eliminar ? "Versión eliminada" : "Versión conservada",
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
