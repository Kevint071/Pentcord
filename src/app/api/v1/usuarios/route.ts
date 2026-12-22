import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { toErrorResponse } from "@/lib/errors";
import { exigirUsuario } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

export async function DELETE(request: Request) {
  try {
    const { userId } = await exigirUsuario(request);

    await prisma.user.update({
      where: { id: userId },
      data: { eliminadoEn: new Date() },
    });

    const cookieStore = await cookies();
    cookieStore.delete({ name: "accesstoken", path: "/" });
    cookieStore.delete({ name: "refreshToken", path: "/" });

    return NextResponse.json({ message: "Cuenta desactivada correctamente" });
  } catch (error) {
    return toErrorResponse(error);
  }
}
