import { NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { exigirUsuario } from "@/lib/permisos";

/**
 * Renueva la sesión a petición. La web no la necesita: `getUserFromToken` ya
 * renueva el acceso vencido en cualquier petición, y aquí se aprovecha eso.
 */
export async function POST(request: Request) {
  try {
    await exigirUsuario(request);
    return NextResponse.json({ message: "Sesión vigente" });
  } catch (error) {
    return toErrorResponse(error);
  }
}
