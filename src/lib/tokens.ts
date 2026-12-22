import jwt from "jsonwebtoken";
import { cookies } from "next/headers";
import type { User } from "@/generated/prisma/client";

type Titular = Pick<User, "id" | "versionSesion">;

const ACCESO = {
  cookie: "accesstoken",
  secreto: () => process.env.JWT_SECRET,
  segundos: 60 * 15,
};

const RENOVACION = {
  cookie: "refreshToken",
  secreto: () => process.env.JWT_REFRESH_SECRET,
  segundos: 60 * 60 * 24 * 7,
};

type Token = typeof ACCESO;

async function emitir(token: Token, { id, versionSesion }: Titular) {
  const valor = jwt.sign({ id, v: versionSesion }, token.secreto() as string, {
    algorithm: "HS256",
    expiresIn: token.segundos,
  });
  (await cookies()).set(token.cookie, valor, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: token.segundos,
  });
}

/** Abre la sesión: 15 minutos de acceso, renovables durante 7 días. */
export async function iniciarSesion(titular: Titular) {
  await emitir(ACCESO, titular);
  await emitir(RENOVACION, titular);
}

export function renovarAcceso(titular: Titular) {
  return emitir(ACCESO, titular);
}

function leer(request: Request, token: Token): Titular | null {
  const valor = request.headers
    .get("cookie")
    ?.split("; ")
    .find((c) => c.startsWith(`${token.cookie}=`))
    ?.slice(token.cookie.length + 1);
  const secreto = token.secreto();
  if (!valor || !secreto) return null;

  try {
    const { id, v } = jwt.verify(valor, secreto, {
      algorithms: ["HS256"],
    }) as { id: number; v?: number };
    // Los tokens de antes de que existiera la versión valen como la primera.
    return { id, versionSesion: v ?? 0 };
  } catch {
    return null;
  }
}

/** A quién identifican las cookies, y si hay que renovar la de acceso. */
export function leerSesion(request: Request) {
  const acceso = leer(request, ACCESO);
  if (acceso) return { ...acceso, renovar: false };
  const renovacion = leer(request, RENOVACION);
  return renovacion && { ...renovacion, renovar: true };
}
