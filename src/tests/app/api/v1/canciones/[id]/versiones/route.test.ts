import { describe, it, expect, vi, beforeEach } from "vitest";

const getUserFromTokenMock = vi.fn();
const versionCreateMock = vi.fn();
const cancionMock = vi.fn();

vi.mock("@/lib/getUserFromToken", () => ({
  getUserFromToken: (...args: unknown[]) => getUserFromTokenMock(...args),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    cancion: { findFirst: (...args: unknown[]) => cancionMock(...args) },
    version: { create: (...args: unknown[]) => versionCreateMock(...args) },
  },
}));

const { POST } = await import("@/app/api/v1/canciones/[id]/versiones/route");

function crearRequest(body: unknown) {
  return new Request("http://localhost/api/v1/canciones/1/versiones", {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: "accesstoken=t" },
    body: JSON.stringify(body),
  });
}

const params = Promise.resolve({ id: "1" });

describe("POST /api/v1/canciones/[id]/versiones", () => {
  beforeEach(() => {
    getUserFromTokenMock.mockReset();
    versionCreateMock.mockReset();
    cancionMock.mockReset().mockResolvedValue({ id: 1 });
    getUserFromTokenMock.mockResolvedValue({
      userId: 7,
      userdb: { id: 7, rol: "musico" },
      error: null,
    });
  });

  const enviar = async (cuerpo: Record<string, unknown>) => {
    const response = await POST(
      crearRequest({ contenido_chordpro: "[C]Hola", tono_original: "C", ...cuerpo }),
      { params },
    );
    return { status: response.status, body: await response.json() };
  };

  it("aportar a una canción que no existe es un 404, y no crea nada", async () => {
    cancionMock.mockResolvedValue(null);

    expect((await enviar({})).status).toBe(404);
    expect(versionCreateMock).not.toHaveBeenCalled();
  });

  it("RN-009 · rechaza el ChordPro mal escrito diciendo dónde", async () => {
    const { status, body } = await enviar({ contenido_chordpro: "[C]Hola\n[G adiós" });

    expect(status).toBe(400);
    expect(body.error.details).toMatchObject({ linea: 2, columna: 1 });
    expect(versionCreateMock).not.toHaveBeenCalled();
  });

  it.each([{ tono_original: "H" }, { tono_original: "Am" }, { contenido_chordpro: "  " }, { contenido_chordpro: 3 }, { nota: "x".repeat(61) }])(
    "rechaza %j",
    async (cuerpo) => {
      expect((await enviar(cuerpo)).status).toBe(400);
      expect(versionCreateMock).not.toHaveBeenCalled();
    },
  );

  it("RN-005 / RN-014 · guarda un acorde no reconocido, pendiente si es de un músico", async () => {
    versionCreateMock.mockResolvedValue({ id: 5 });

    await enviar({ contenido_chordpro: "[C7b9]Hola", menor: true, nota: " en vivo " });

    const { data } = versionCreateMock.mock.calls[0][0];
    expect(data).toEqual({
      cancionId: 1,
      autorId: 7,
      tonoOriginal: "C",
      menor: true,
      nota: "en vivo",
      contenidoChordpro: "[C7b9]Hola",
    });
  });

  it("RN-014 · lo que aporta un administrador nace verificado", async () => {
    getUserFromTokenMock.mockResolvedValue({
      userId: 1,
      userdb: { id: 1, rol: "administrador" },
      error: null,
    });
    versionCreateMock.mockResolvedValue({ id: 5 });

    await enviar({});

    expect(versionCreateMock.mock.calls[0][0].data.estado).toBe("verificada");
  });

  it("no expone el error crudo cuando la creación falla por una causa desconocida", async () => {
    versionCreateMock.mockRejectedValue(new Error("secreto de conexión a la base"));

    const response = await POST(
      crearRequest({ contenido_chordpro: "[C]Hola", tono_original: "C" }),
      { params },
    );
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Error interno del servidor" },
    });
  });
});
