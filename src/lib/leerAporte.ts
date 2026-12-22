import { esTono, parsearChordPro, separarErrores } from "@/domain/musica";
import type { User } from "@/generated/prisma/client";
import { leerTexto, leerTextoOpcional } from "@/lib/entrada";
import { ApiError } from "@/lib/errors";
import { esAdministrador } from "@/lib/permisos";

const MAXIMO_DE_CONTENIDO = 50_000;

/**
 * Lo que se guarda de una versión, ya validado con las mismas reglas que la
 * pantalla de aportar (RN-002, RN-009). Un acorde no reconocido no impide
 * guardar (RN-005).
 */
export function leerAporte(cuerpo: Record<string, unknown>, autor: User) {
  const tonoOriginal = leerTexto(cuerpo.tono_original, "tono_original", 10);
  if (!esTono(tonoOriginal)) {
    throw new ApiError("VALIDATION_ERROR", "Ese tono no existe", {
      campo: "tono_original",
    });
  }

  leerTexto(cuerpo.contenido_chordpro, "contenido_chordpro", MAXIMO_DE_CONTENIDO);
  // Se guarda tal cual, sin recortar: los errores apuntan a su línea y columna.
  const contenidoChordpro = cuerpo.contenido_chordpro as string;
  const [error] = separarErrores(
    parsearChordPro(contenidoChordpro).errores,
  ).bloqueantes;
  if (error) {
    throw new ApiError("VALIDATION_ERROR", error.mensaje, {
      campo: "contenido_chordpro",
      linea: error.linea,
      columna: error.columna,
    });
  }

  return {
    autorId: autor.id,
    tonoOriginal,
    menor: cuerpo.menor === true,
    nota: leerTextoOpcional(cuerpo.nota, "nota", 60),
    contenidoChordpro,
    // RN-014: lo que aporta un administrador nace verificado.
    ...(esAdministrador(autor)
      ? { estado: "verificada" as const, revisadoEn: new Date() }
      : {}),
  };
}
