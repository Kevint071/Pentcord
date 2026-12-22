import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@/generated/prisma/client";
import { leerCuerpo, leerTexto } from "@/lib/entrada";
import { ApiError, errorResponse, toErrorResponse } from "@/lib/errors";
import { limpiarCuentaEliminada } from "@/lib/limpiarCuentaEliminada";
import { prisma } from "@/lib/prisma";
import { iniciarSesion } from "@/lib/tokens";
import { MINIMO_DE_CONTRASENA, esCorreo } from "@/lib/validacion";

export async function POST(request: Request) {
  try {
    const cuerpo = await leerCuerpo(request);
    const email = leerTexto(cuerpo.email, "email", 254);
    const username = leerTexto(cuerpo.username, "username", 120);
    const { password } = cuerpo;

    if (!esCorreo(email)) {
      throw new ApiError("VALIDATION_ERROR", "El correo no es válido", {
        campo: "email",
      });
    }
    if (typeof password !== "string" || password.length < MINIMO_DE_CONTRASENA) {
      throw new ApiError(
        "VALIDATION_ERROR",
        `La contraseña debe tener al menos ${MINIMO_DE_CONTRASENA} caracteres`,
        { campo: "password" },
      );
    }

    // Activa o eliminada: una cuenta eliminada se puede volver a crear.
    const existente = await prisma.user.findUnique({ where: { email } });

    // El nombre es único en la base de datos, también entre las eliminadas.
    const nombreOcupado = await prisma.user.findFirst({
      where: { username, ...(existente ? { id: { not: existente.id } } : {}) },
    });
    if (nombreOcupado) {
      throw new ApiError("CONFLICT", "El nombre de usuario ya está en uso");
    }
    if (existente && existente.eliminadoEn === null) {
      throw new ApiError("CONFLICT", "El correo ya está en uso");
    }

    const datos = {
      username,
      password: await bcrypt.hash(password, 10),
      metodoAutenticacion: "local",
      googleId: null,
    } as const;

    const user = existente
      ? await prisma.user.update({
          where: { id: existente.id },
          data: { ...(await limpiarCuentaEliminada(existente)), ...datos },
        })
      : await prisma.user.create({ data: { ...datos, email } });

    await iniciarSesion(user);

    return NextResponse.json(
      {
        message: "Usuario registrado con éxito",
        user: { id: user.id, email: user.email, username: user.username },
      },
      { status: 201 },
    );
  } catch (error) {
    // Dos registros a la vez con el mismo correo o nombre.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return errorResponse("CONFLICT", "El correo o el nombre ya está en uso");
    }
    return toErrorResponse(error);
  }
}
