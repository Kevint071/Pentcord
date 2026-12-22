import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { OAuth2Client } from "google-auth-library";
import { prisma } from "@/lib/prisma";
import { COOKIE_DE_GOOGLE, urlDeLaApp, urlDeRetorno } from "@/lib/google";
import { limpiarCuentaEliminada } from "@/lib/limpiarCuentaEliminada";
import { iniciarSesion } from "@/lib/tokens";
import { rutaInterna } from "@/lib/validacion";

/** Códigos que `PantallaDeLogin` traduce a un mensaje. */
type Fallo = "google" | "google-cancelado" | "google-correo-en-uso";

/** Un nombre de usuario libre. Cuentan también los de cuentas eliminadas. */
async function nombreDisponible(base: string, excluirId?: number) {
  let candidato = base;
  for (let sufijo = 1; ; sufijo += 1) {
    const ocupado = await prisma.user.findFirst({
      where: {
        username: candidato,
        ...(excluirId ? { id: { not: excluirId } } : {}),
      },
    });
    if (!ocupado) return candidato;
    candidato = `${base}${sufijo}`;
  }
}

/** Cambia el código por la identidad verificada de Google, o `null`. */
async function identificar(code: string) {
  const cliente = new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    urlDeRetorno(),
  );
  const { tokens } = await cliente.getToken(code);
  if (!tokens.id_token) return null;

  const ticket = await cliente.verifyIdToken({
    idToken: tokens.id_token,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const datos = ticket.getPayload();
  if (!datos?.email || !datos.email_verified) return null;
  return { googleId: datos.sub, email: datos.email, nombre: datos.name };
}

/** La cuenta de esa identidad, o `null` si su correo es de otra cuenta activa. */
async function buscarOCrear({
  googleId,
  email,
  nombre,
}: {
  googleId: string;
  email: string;
  nombre?: string;
}) {
  const existente =
    (await prisma.user.findUnique({ where: { googleId } })) ??
    (await prisma.user.findUnique({ where: { email } }));

  if (existente && existente.eliminadoEn === null) {
    // El registro local no verifica el correo: unir las dos cuentas dejaría
    // dentro a quien hubiera registrado antes el correo de otra persona.
    return existente.googleId === googleId ? existente : null;
  }

  const username = await nombreDisponible(
    (nombre?.trim() || email.split("@")[0]).slice(0, 100),
    existente?.id,
  );

  if (existente) {
    return prisma.user.update({
      where: { id: existente.id },
      data: {
        ...(await limpiarCuentaEliminada(existente)),
        username,
        password: null,
        metodoAutenticacion: "google",
        googleId,
      },
    });
  }

  return prisma.user.create({
    data: { email, username, googleId, metodoAutenticacion: "google" },
  });
}

/** La vuelta de Google. Siempre termina en una pantalla de la app. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const cookieStore = await cookies();

  const [, state, destino] =
    /^([^:]+):(.*)$/.exec(cookieStore.get(COOKIE_DE_GOOGLE)?.value ?? "") ?? [];
  cookieStore.delete(COOKIE_DE_GOOGLE);
  const volverA = rutaInterna(destino);

  function fallar(error: Fallo) {
    const url = new URL("/login", urlDeLaApp());
    url.searchParams.set("error", error);
    url.searchParams.set("volverA", volverA);
    return NextResponse.redirect(url);
  }

  try {
    // Sin el `state` que se guardó al salir, esta vuelta no la pidió este
    // navegador: alguien podría estar metiéndolo en otra cuenta.
    if (!state || searchParams.get("state") !== state) return fallar("google");

    const code = searchParams.get("code");
    if (!code) {
      return fallar(
        searchParams.get("error") === "access_denied"
          ? "google-cancelado"
          : "google",
      );
    }

    const identidad = await identificar(code);
    if (!identidad) return fallar("google");

    const user = await buscarOCrear(identidad);
    if (!user) return fallar("google-correo-en-uso");

    await iniciarSesion(user);
    return NextResponse.redirect(new URL(volverA, urlDeLaApp()));
  } catch (error) {
    console.error("Error al entrar con Google:", error);
    return fallar("google");
  }
}
