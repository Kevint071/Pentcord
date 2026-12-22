import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete({ name: "accesstoken", path: "/" });
  cookieStore.delete({ name: "refreshToken", path: "/" });

  return NextResponse.json({ message: "Sesión cerrada" });
}
