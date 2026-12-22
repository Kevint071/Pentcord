import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { leerCuerpo } from "@/lib/entrada";
import { ApiError, toErrorResponse } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { iniciarSesion } from "@/lib/tokens";

const DUMMY_HASH = "$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUU123456";

export async function POST(request: Request) {
  try {
    const { email, password } = await leerCuerpo(request);

    if (
      !email ||
      !password ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      throw new ApiError(
        "VALIDATION_ERROR",
        "Faltan campos: email y password son requeridos",
      );
    }

    const user = await prisma.user.findFirst({
      where: { email, eliminadoEn: null },
    });

    // Se compara siempre, aunque no haya cuenta, para que el tiempo de
    // respuesta no delate qué correos existen.
    const hash =
      user?.metodoAutenticacion === "local" ? user.password : null;
    const coincide = await bcrypt.compare(password, hash ?? DUMMY_HASH);

    if (!user || !hash || !coincide) {
      throw new ApiError("UNAUTHENTICATED", "Credenciales inválidas");
    }

    await iniciarSesion(user);

    return NextResponse.json({
      message: "Inicio de sesión exitoso",
      user: { id: user.id, email: user.email, username: user.username },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
