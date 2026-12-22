import { beforeEach, expect, it, vi } from "vitest";

const cancionMock = vi.fn();
const versionMock = vi.fn();
const getUserFromTokenMock = vi.fn();

vi.mock("@/lib/getUserFromToken", () => ({
  getUserFromToken: (...args: unknown[]) => getUserFromTokenMock(...args),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    cancion: { findFirst: (...args: unknown[]) => cancionMock(...args) },
    version: { findFirst: (...args: unknown[]) => versionMock(...args) },
  },
}));

const { GET: verCancion } = await import("@/app/api/v1/canciones/[id]/route");
const { GET: verVersion } = await import("@/app/api/v1/versiones/[id]/route");

const peticion = new Request("http://localhost/api/v1");
const params = Promise.resolve({ id: "6" });

beforeEach(() => {
  cancionMock.mockReset().mockResolvedValue({ id: 6 });
  versionMock.mockReset().mockResolvedValue({ id: 6 });
  getUserFromTokenMock.mockReset().mockResolvedValue({
    userId: null,
    userdb: null,
    error: { message: "No autenticado", status: 401 },
  });
});

it("RN-008 · una canción se ve sin cuenta, también en producción", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const respuesta = await verCancion(peticion, { params });
  vi.unstubAllEnvs();

  expect(respuesta.status).toBe(200);
  // Nada pone `Cancion.estado` en verificada: filtrar por él la oculta siempre.
  expect(cancionMock.mock.calls[0][0].where).toEqual({ id: 6, eliminadoEn: null });
});

it("RN-008 / RN-015 · sin cuenta solo se piden versiones verificadas", async () => {
  const respuesta = await verVersion(peticion, { params });

  expect(respuesta.status).toBe(200);
  expect(versionMock.mock.calls[0][0].where).toMatchObject({
    id: 6,
    eliminadoEn: null,
    OR: [{ estado: "verificada" }, { autorId: -1 }],
  });
});
