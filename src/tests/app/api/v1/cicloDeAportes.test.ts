import { beforeEach, describe, expect, it, vi } from "vitest";

const quien = vi.fn();
const version = { findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() };
const favorito = { upsert: vi.fn(), findMany: vi.fn() };

vi.mock("@/lib/getUserFromToken", () => ({ getUserFromToken: () => quien() }));
vi.mock("@/lib/prisma", () => ({ prisma: { version, favorito } }));

const { PATCH: revisar } = await import("@/app/api/v1/versiones/[id]/revision/route");
const { DELETE: eliminar } = await import("@/app/api/v1/versiones/[id]/route");
const { GET: pendientes } = await import("@/app/api/v1/versiones/pendientes/route");
const { POST: guardar } = await import("@/app/api/v1/favoritos/route");
const { PATCH: resolver } = await import("@/app/api/v1/versiones/[id]/eliminacion/route");

const params = Promise.resolve({ id: "6" });

function entrar(id: number, rol: "musico" | "administrador") {
  quien.mockResolvedValue({ userId: id, userdb: { id, rol }, error: null });
}

function peticion(cuerpo?: unknown) {
  return new Request("http://localhost/api/v1", {
    method: "POST",
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  entrar(1, "administrador");
});

describe("revisar un aporte", () => {
  it("solo cambia una versión que siga pendiente, y guarda el motivo", async () => {
    version.updateMany.mockResolvedValue({ count: 1 });

    const r = await revisar(peticion({ estado: "rechazada", motivo: " Falta el coro " }), { params });

    expect(r.status).toBe(200);
    expect(version.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: 6, estado: "pendiente", eliminadoEn: null },
      data: { estado: "rechazada", motivoRechazo: "Falta el coro" },
    });
  });

  it("RN-017 · 409 si otro administrador ya la revisó, 404 si no existe", async () => {
    version.updateMany.mockResolvedValue({ count: 0 });

    version.findFirst.mockResolvedValue({ id: 6 });
    expect((await revisar(peticion({ estado: "verificada" }), { params })).status).toBe(409);

    version.findFirst.mockResolvedValue(null);
    expect((await revisar(peticion({ estado: "verificada" }), { params })).status).toBe(404);
  });

  it("un músico no puede revisar ni ver la cola", async () => {
    entrar(7, "musico");

    expect((await revisar(peticion({ estado: "verificada" }), { params })).status).toBe(403);
    expect((await pendientes(peticion())).status).toBe(403);
    expect(version.updateMany).not.toHaveBeenCalled();
  });

  it("si falla la base de datos la cola responde 500, no 200", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    version.findMany.mockRejectedValue(new Error("caída"));

    expect((await pendientes(peticion())).status).toBe(500);
  });
});

describe("RN-019 · eliminar una versión", () => {
  it("su autor solo lo solicita, sin cambiar el estado", async () => {
    entrar(7, "musico");
    version.findFirst.mockResolvedValue({ autorId: 7 });

    expect((await eliminar(peticion(), { params })).status).toBe(202);
    expect(version.updateMany.mock.calls[0][0]).toEqual({
      where: { id: 6, eliminacionSolicitadaEn: null },
      data: { eliminacionSolicitadaEn: expect.any(Date) },
    });
    expect(version.update).not.toHaveBeenCalled();
  });

  it("otra persona no puede; un administrador la elimina directamente", async () => {
    version.findFirst.mockResolvedValue({ autorId: 7 });

    entrar(8, "musico");
    expect((await eliminar(peticion(), { params })).status).toBe(403);
    expect(version.update).not.toHaveBeenCalled();
    expect(version.updateMany).not.toHaveBeenCalled();

    entrar(1, "administrador");
    expect((await eliminar(peticion(), { params })).status).toBe(200);
    expect(version.update.mock.calls[0][0].data).toMatchObject({
      estado: "eliminada",
      eliminadoEn: expect.any(Date),
    });
  });

  it("el administrador aprueba o deniega una solicitud pendiente", async () => {
    version.updateMany.mockResolvedValue({ count: 1 });

    expect((await resolver(peticion({ eliminar: true }), { params })).status).toBe(200);
    expect((await resolver(peticion({ eliminar: false }), { params })).status).toBe(200);

    const [aprobada, denegada] = version.updateMany.mock.calls.map(([args]) => args);
    expect(aprobada.where).toMatchObject({ id: 6, eliminacionSolicitadaEn: { not: null } });
    expect(aprobada.data).toMatchObject({ estado: "eliminada", eliminadoEn: expect.any(Date) });
    expect(denegada.data).toEqual({ eliminacionSolicitadaEn: null });
  });

  it("no se resuelve sin solicitud, sin decisión o sin ser administrador", async () => {
    version.updateMany.mockResolvedValue({ count: 0 });
    version.findFirst.mockResolvedValue({ id: 6 });
    expect((await resolver(peticion({ eliminar: true }), { params })).status).toBe(409);
    expect((await resolver(peticion({}), { params })).status).toBe(400);

    entrar(7, "musico");
    expect((await resolver(peticion({ eliminar: true }), { params })).status).toBe(403);
  });
});

it("no se guarda en favoritos una versión que no se puede ver", async () => {
  entrar(7, "musico");
  version.findFirst.mockResolvedValue(null);

  expect((await guardar(peticion({ versionId: 6 }))).status).toBe(404);
  expect(version.findFirst.mock.calls[0][0].where).toMatchObject({
    id: 6,
    OR: [{ estado: "verificada" }, { autorId: 7 }],
  });
  expect(favorito.upsert).not.toHaveBeenCalled();
});
