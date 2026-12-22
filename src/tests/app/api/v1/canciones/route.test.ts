import { describe, it, expect, vi, beforeEach } from "vitest";

const getUserFromTokenMock = vi.fn();
const transactionMock = vi.fn();
const findManyMock = vi.fn();
const groupByMock = vi.fn();

vi.mock("@/lib/getUserFromToken", () => ({
  getUserFromToken: (...args: unknown[]) => getUserFromTokenMock(...args),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (...args: unknown[]) => transactionMock(...args),
    cancion: {
      findMany: (...args: unknown[]) => findManyMock(...args),
      count: vi.fn().mockResolvedValue(0),
      groupBy: (...args: unknown[]) => groupByMock(...args),
    },
  },
}));

const { GET, POST } = await import("@/app/api/v1/canciones/route");

function crearRequest(body: unknown) {
  return new Request("http://localhost/api/v1/canciones", {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: "accesstoken=t" },
    body: JSON.stringify(body),
  });
}

describe("GET /api/v1/canciones", () => {
  beforeEach(() => {
    findManyMock.mockReset().mockResolvedValue([]);
    groupByMock.mockReset().mockResolvedValue([{ artista: "Aute" }]);
  });

  const buscar = async (consulta: string) => {
    const response = await GET(
      new Request(`http://localhost/api/v1/canciones?${consulta}`),
    );
    return { status: response.status, body: await response.json() };
  };

  it("busca sin tildes, y solo entre canciones con algo publicado", async () => {
    const { body } = await buscar("titulo=CANCI%C3%93N&autor=Aute");

    expect(findManyMock.mock.calls[0][0].where).toEqual({
      eliminadoEn: null,
      versiones: { some: { estado: "verificada", eliminadoEn: null } },
      busqueda: { contains: "cancion" },
      artista: "Aute",
    });
    expect(body.autoresSugeridos).toEqual([]);
  });

  it("sugiere artistas al buscar un título, no al hojear el catálogo", async () => {
    expect((await buscar("titulo=sol")).body.autoresSugeridos).toEqual(["Aute"]);
    expect((await buscar("")).body.autoresSugeridos).toEqual([]);
  });

  it.each([
    ["limit=abc&page=abc", 0, 9],
    ["limit=9999&page=2", 50, 50],
    ["limit=-3&page=0", 0, 1],
  ])("con %s no falla ni se sale del máximo", async (consulta, skip, take) => {
    expect((await buscar(consulta)).status).toBe(200);
    expect(findManyMock.mock.calls[0][0]).toMatchObject({ skip, take });
  });
});

describe("POST /api/v1/canciones", () => {
  beforeEach(() => {
    getUserFromTokenMock.mockReset();
    transactionMock.mockReset();
  });

  it("crea la canción y la primera versión en una sola transacción, sin llamar a otro endpoint por HTTP", async () => {
    getUserFromTokenMock.mockResolvedValue({
      userId: 7,
      userdb: {},
      error: null,
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    transactionMock.mockImplementation(async (callback: (tx: unknown) => unknown) => {
      const tx = {
        cancion: {
          create: vi
            .fn()
            .mockResolvedValue({ id: 1, titulo: "Prueba", artista: "Autor" }),
        },
        version: {
          create: vi
            .fn()
            .mockResolvedValue({ id: 5, estado: "pendiente", tonoOriginal: "C" }),
        },
      };
      return callback(tx);
    });

    const response = await POST(
      crearRequest({
        titulo: "Prueba",
        artista: "Autor",
        contenido_chordpro: "[C]Hola",
        tono_original: "C",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body).toEqual({
      id: 1,
      titulo: "Prueba",
      artista: "Autor",
      version: { id: 5, estado: "pendiente", tono_original: "C" },
    });
    expect(transactionMock).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("no crea nada si falta contenido_chordpro o tono_original", async () => {
    getUserFromTokenMock.mockResolvedValue({
      userId: 7,
      userdb: {},
      error: null,
    });

    const response = await POST(
      crearRequest({ titulo: "Prueba", artista: "Autor" }),
    );

    expect(response.status).toBe(400);
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it("responde el error de autenticación sin crear nada si no hay sesión", async () => {
    getUserFromTokenMock.mockResolvedValue({
      userId: null,
      userdb: null,
      error: { message: "No autenticado", status: 401 },
    });

    const response = await POST(
      crearRequest({
        titulo: "Prueba",
        artista: "Autor",
        contenido_chordpro: "[C]Hola",
        tono_original: "C",
      }),
    );

    expect(response.status).toBe(401);
    expect(transactionMock).not.toHaveBeenCalled();
  });
});
