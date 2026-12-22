import { prisma } from "@/lib/prisma";
import { leerSesion, renovarAcceso } from "@/lib/tokens";
import type { User } from "@/generated/prisma/client";

type GetUserFromTokenResult =
  | { userId: number; userdb: User; error: null }
  | { userId: null; userdb: null; error: { message: string; status: number } };

const SIN_SESION: GetUserFromTokenResult = {
  userId: null,
  userdb: null,
  error: { message: "No autenticado", status: 401 },
};

/**
 * Quién hace la petición. Si el token de acceso (15 min) venció pero el de
 * renovación (7 días) sigue vigente, renueva la cookie de acceso en la misma
 * respuesta: el cliente no se entera ni tiene que reintentar nada.
 */
export async function getUserFromToken(
  request: Request,
): Promise<GetUserFromTokenResult> {
  const sesion = leerSesion(request);
  if (!sesion) return SIN_SESION;

  const userdb = await prisma.user.findUnique({
    where: { id: sesion.id, eliminadoEn: null },
  });

  // Cuenta eliminada, o sesión anterior a un cambio de contraseña.
  if (!userdb || userdb.versionSesion !== sesion.versionSesion) {
    return SIN_SESION;
  }

  if (sesion.renovar) await renovarAcceso(userdb);

  return { userId: userdb.id, userdb, error: null };
}
