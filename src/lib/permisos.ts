import { ApiError } from "@/lib/errors";
import { getUserFromToken } from "@/lib/getUserFromToken";
import type { Prisma, User } from "@/generated/prisma/client";

/** Quién hace la petición. Lanza `UNAUTHENTICATED` si no hay sesión. */
export async function exigirUsuario(request: Request) {
  const { userId, userdb, error } = await getUserFromToken(request);
  if (error) throw new ApiError("UNAUTHENTICATED", error.message);
  return { userId, userdb, esAdmin: esAdministrador(userdb) };
}

/** Como `exigirUsuario`, y además `FORBIDDEN` si no es administrador. */
export async function exigirAdministrador(request: Request) {
  const quien = await exigirUsuario(request);
  if (!quien.esAdmin) throw new ApiError("FORBIDDEN");
  return quien;
}

export function esAdministrador(user: Pick<User, "rol"> | null) {
  return user?.rol === "administrador";
}

/**
 * RN-015 · Una versión verificada la ve cualquiera; una que no lo es, solo su
 * autor o un administrador. Las eliminadas, nadie.
 */
export function versionVisiblePara(
  user: Pick<User, "id" | "rol"> | null,
): Prisma.VersionWhereInput {
  return {
    eliminadoEn: null,
    ...(esAdministrador(user)
      ? {}
      : { OR: [{ estado: "verificada" }, { autorId: user?.id ?? -1 }] }),
  };
}
