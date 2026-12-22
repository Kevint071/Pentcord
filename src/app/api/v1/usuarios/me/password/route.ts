import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { leerCuerpo } from "@/lib/entrada";
import { ApiError, toErrorResponse } from "@/lib/errors";
import { exigirUsuario } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";
import { iniciarSesion } from "@/lib/tokens";
import { MINIMO_DE_CONTRASENA } from "@/lib/validacion";

export async function PATCH(request: Request) {
  try {
    const { userId, userdb } = await exigirUsuario(request);
    const { passwordActual, passwordNueva } = await leerCuerpo(request);

    if (userdb.metodoAutenticacion !== "local") {
      throw new ApiError(
        "VALIDATION_ERROR",
        "Tu cuenta usa Google, no tiene contraseña que cambiar.",
      );
    }

    if (
      typeof passwordNueva !== "string" ||
      passwordNueva.length < MINIMO_DE_CONTRASENA
    ) {
      throw new ApiError("VALIDATION_ERROR", undefined, { campo: "passwordNueva" });
    }

    const actual = typeof passwordActual === "string" ? passwordActual : "";
    const coincide = userdb.password ? await bcrypt.compare(actual, userdb.password) : false;
    if (!coincide) {
      throw new ApiError(
        "VALIDATION_ERROR",
        "La contraseña actual no es correcta.",
        { campo: "passwordActual" },
      );
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        password: await bcrypt.hash(passwordNueva, 10),
        // Cierra las sesiones de todos los dispositivos…
        versionSesion: { increment: 1 },
      },
    });
    // …y vuelve a abrir la de este.
    await iniciarSesion(user);

    return NextResponse.json({ message: "Contraseña actualizada" });
  } catch (error) {
    return toErrorResponse(error);
  }
}
