import { NextResponse } from "next/server";
import { leerCuerpo, leerId, leerTextoOpcional } from "@/lib/entrada";
import { ApiError, toErrorResponse } from "@/lib/errors";
import { exigirAdministrador } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await exigirAdministrador(request);
    const id = leerId((await params).id);
    const { estado, motivo } = await leerCuerpo(request);

    if (estado !== "verificada" && estado !== "rechazada") {
      throw new ApiError(
        "VALIDATION_ERROR",
        "Estado inválido. Debe ser 'verificada' o 'rechazada'",
        { campo: "estado" },
      );
    }

    // RN-017: el estado se comprueba en la misma escritura. Si dos
    // administradores revisan a la vez, solo cuenta la primera decisión.
    const { count } = await prisma.version.updateMany({
      where: { id, estado: "pendiente", eliminadoEn: null },
      data: {
        estado,
        revisadoEn: new Date(),
        motivoRechazo:
          estado === "rechazada" ? leerTextoOpcional(motivo, "motivo", 500) : null,
      },
    });

    if (count === 0) {
      const existe = await prisma.version.findFirst({
        where: { id, eliminadoEn: null },
        select: { id: true },
      });
      throw existe
        ? new ApiError("CONFLICT", "Esta versión ya no está pendiente de revisión")
        : new ApiError("NOT_FOUND", "La versión no ha sido encontrada");
    }

    return NextResponse.json({ message: `Versión ${estado}`, id, estado });
  } catch (error) {
    return toErrorResponse(error);
  }
}
