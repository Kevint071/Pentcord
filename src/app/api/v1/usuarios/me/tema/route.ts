import { NextResponse } from "next/server";
import { leerCuerpo } from "@/lib/entrada";
import { ApiError, toErrorResponse } from "@/lib/errors";
import { exigirUsuario } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request) {
  try {
    const { userId } = await exigirUsuario(request);
    const { tema } = await leerCuerpo(request);

    if (tema !== "light" && tema !== "dark") {
      throw new ApiError("VALIDATION_ERROR", undefined, { campo: "tema" });
    }

    await prisma.user.update({ where: { id: userId }, data: { tema } });

    return NextResponse.json({ tema });
  } catch (error) {
    return toErrorResponse(error);
  }
}
