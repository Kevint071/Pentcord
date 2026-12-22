import { NextResponse } from "next/server";
import cloudinary from "@/lib/cloudinary";
import { ApiError, toErrorResponse } from "@/lib/errors";
import { LIMITE_FOTO, esFoto } from "@/lib/foto";
import { exigirUsuario } from "@/lib/permisos";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const { userId } = await exigirUsuario(request);

    const formData = await request.formData().catch(() => null);
    const file = formData?.get("file");
    if (!(file instanceof File)) {
      throw new ApiError("VALIDATION_ERROR", "No se subió ningún archivo");
    }
    if (file.size > LIMITE_FOTO) {
      throw new ApiError("PAYLOAD_TOO_LARGE", "La imagen pesa más de 10 MB");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!esFoto(buffer)) {
      throw new ApiError("VALIDATION_ERROR", "La foto debe ser JPG, PNG o WebP");
    }

    const { secure_url, public_id } = await new Promise<{
      secure_url: string;
      public_id: string;
    }>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            folder: "pentcord_imagenes/perfiles",
            public_id: `user_${userId}`,
            overwrite: true, // Reemplaza la foto anterior del mismo usuario
            resource_type: "image",
          },
          (error, result) => (result ? resolve(result) : reject(error)),
        )
        .end(buffer);
    });

    await prisma.user.update({
      where: { id: userId },
      data: { fotoPerfilUrl: secure_url },
    });

    return NextResponse.json(
      { url: secure_url, publicId: public_id },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
