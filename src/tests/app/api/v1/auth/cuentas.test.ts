// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const user = { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() };
const iniciarSesion = vi.fn();
const identidad = vi.fn();
const galletas = new Map<string, string>();

vi.mock("@/lib/prisma", () => ({
  prisma: { user, favorito: { deleteMany: vi.fn() } },
}));
vi.mock("@/lib/cloudinary", () => ({ default: {} }));
vi.mock("@/lib/tokens", () => ({ iniciarSesion: (u: unknown) => iniciarSesion(u) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nombre: string) =>
      galletas.has(nombre) ? { value: galletas.get(nombre) } : undefined,
    delete: (nombre: string) => galletas.delete(nombre),
  }),
}));
vi.mock("google-auth-library", () => ({
  OAuth2Client: class {
    getToken = async () => ({ tokens: { id_token: "t" } });
    verifyIdToken = async () => ({ getPayload: () => identidad() });
  },
}));

const { POST: registrar } = await import("@/app/api/v1/auth/register/route");
const { GET: volverDeGoogle } = await import("@/app/api/v1/auth/google/route");

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_URL", "https://pentcord.example");
  galletas.clear();
  user.findUnique.mockResolvedValue(null);
  user.findFirst.mockResolvedValue(null);
  user.create.mockResolvedValue({ id: 7, versionSesion: 0 });
  user.update.mockResolvedValue({ id: 7, versionSesion: 1 });
});

describe("registro", () => {
  const enviar = (cambios: Record<string, unknown> = {}) =>
    registrar(
      new Request("http://localhost/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: "ana@pentcord.dev",
          password: "unaClave",
          username: "ana",
          ...cambios,
        }),
      }),
    );

  it.each([{ password: "siete77" }, { email: "ana" }, { username: "  " }, { password: 12345678 }])(
    "rechaza %j",
    async (cambios) => {
      expect((await enviar(cambios)).status).toBe(400);
      expect(user.create).not.toHaveBeenCalled();
    },
  );

  it("el nombre de una cuenta eliminada también está en uso", async () => {
    user.findFirst.mockResolvedValue({ id: 3, eliminadoEn: new Date() });

    expect((await enviar()).status).toBe(409);
    expect(user.findFirst.mock.calls[0][0].where).toEqual({ username: "ana" });
  });

  it("volver a crear una cuenta eliminada deja fuera sus sesiones anteriores", async () => {
    user.findUnique.mockResolvedValue({ id: 7, eliminadoEn: new Date(), fotoPerfilUrl: null });

    expect((await enviar()).status).toBe(201);
    expect(user.update.mock.calls[0][0].data).toMatchObject({
      eliminadoEn: null,
      rol: "musico",
      versionSesion: { increment: 1 },
    });
  });
});

describe("vuelta de Google", () => {
  const ANA = { sub: "g-1", email: "ana@gmail.com", name: "Ana", email_verified: true };

  async function volver(consulta: string) {
    const r = await volverDeGoogle(
      new Request(`http://interno:3000/api/v1/auth/google?${consulta}`),
    );
    return new URL(r.headers.get("location")!);
  }

  beforeEach(() => {
    galletas.set("google_login", "estado-1:/versiones/12?a=b");
    identidad.mockReturnValue(ANA);
  });

  it("crea la cuenta y vuelve a la pantalla de la que se venía, en la dirección pública", async () => {
    expect((await volver("code=c&state=estado-1")).href).toBe(
      "https://pentcord.example/versiones/12?a=b",
    );
    expect(iniciarSesion).toHaveBeenCalled();
    expect(galletas.has("google_login")).toBe(false);
  });

  it.each(["code=c", "code=c&state=otro", "code=c&state="])(
    "sin el state correcto (%s) no abre sesión",
    async (consulta) => {
      const destino = await volver(consulta);
      expect(destino.pathname).toBe("/login");
      expect(iniciarSesion).not.toHaveBeenCalled();
    },
  );

  it("si este navegador no empezó la entrada, tampoco", async () => {
    galletas.clear();
    expect((await volver("code=c&state=estado-1")).pathname).toBe("/login");
    expect(iniciarSesion).not.toHaveBeenCalled();
  });

  it("al cancelar vuelve al login con el motivo y el destino", async () => {
    const destino = await volver("error=access_denied&state=estado-1");
    expect(destino.pathname).toBe("/login");
    expect(destino.searchParams.get("error")).toBe("google-cancelado");
    expect(destino.searchParams.get("volverA")).toBe("/versiones/12?a=b");
  });

  it("no entra en una cuenta local con el mismo correo", async () => {
    user.findUnique.mockImplementation(async ({ where }) =>
      where.email ? { id: 3, googleId: null, eliminadoEn: null } : null,
    );

    const destino = await volver("code=c&state=estado-1");
    expect(destino.searchParams.get("error")).toBe("google-correo-en-uso");
    expect(iniciarSesion).not.toHaveBeenCalled();
    expect(user.update).not.toHaveBeenCalled();
  });

  it("reconoce la cuenta por su id de Google aunque cambie el correo", async () => {
    const cuenta = { id: 3, googleId: "g-1", eliminadoEn: null };
    user.findUnique.mockImplementation(async ({ where }) => (where.googleId ? cuenta : null));

    await volver("code=c&state=estado-1");
    expect(iniciarSesion).toHaveBeenCalledWith(cuenta);
  });
});
