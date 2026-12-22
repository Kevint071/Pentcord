"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_DE_GOOGLE, urlDeRetorno } from "@/lib/google";
import { rutaInterna } from "@/lib/validacion";

export async function googleLogin(formulario: FormData) {
  const volverA = rutaInterna(formulario.get("volverA")?.toString());
  const state = randomUUID();

  (await cookies()).set(COOKIE_DE_GOOGLE, `${state}:${volverA}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // `lax`: con `strict` no viajaría en la vuelta, que viene desde Google.
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  });

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: urlDeRetorno(),
    response_type: "code",
    scope: "openid email profile",
    access_type: "offline",
    prompt: "select_account",
    state,
  });

  redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}
