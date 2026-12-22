import { NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { exigirUsuario } from "@/lib/permisos";

export async function GET(request: Request) {
  try {
    const { userdb } = await exigirUsuario(request);

    return NextResponse.json({
      id: userdb.id,
      username: userdb.username,
      email: userdb.email,
      rol: userdb.rol,
      fotoPerfilUrl: userdb.fotoPerfilUrl,
      creadoEn: userdb.creadoEn,
      tema: userdb.tema,
      metodoAutenticacion: userdb.metodoAutenticacion,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
