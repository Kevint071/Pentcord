// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";

const findUniqueMock = vi.fn();
const setCookieMock = vi.fn();
const deleteCookieMock = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: (...args: unknown[]) => findUniqueMock(...args) } },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: setCookieMock, delete: deleteCookieMock }),
}));

const { getUserFromToken } = await import("@/lib/getUserFromToken");
const { DELETE: logout } = await import("@/app/api/v1/auth/logout/route");

const ACCESO = "secreto-de-acceso";
const RENOVACION = "secreto-de-renovacion";
const USUARIO = { id: 7, email: "a@b.c", eliminadoEn: null, versionSesion: 0 };

function pedir(cookie?: string) {
  return new Request("http://localhost/api/v1/auth/me", {
    headers: cookie ? { cookie } : {},
  });
}

function firmar(secreto: string, expiresIn: number, v?: number) {
  return jwt.sign({ id: 7, ...(v === undefined ? {} : { v }) }, secreto, { algorithm: "HS256", expiresIn });
}

beforeEach(() => {
  vi.stubEnv("JWT_SECRET", ACCESO);
  vi.stubEnv("JWT_REFRESH_SECRET", RENOVACION);
  findUniqueMock.mockReset().mockResolvedValue(USUARIO);
  setCookieMock.mockReset();
  deleteCookieMock.mockReset();
});

describe("getUserFromToken", () => {
  it("con el token de acceso vigente no toca las cookies", async () => {
    const r = await getUserFromToken(pedir(`accesstoken=${firmar(ACCESO, 60)}`));

    expect(r.userId).toBe(7);
    expect(setCookieMock).not.toHaveBeenCalled();
  });

  it.each([
    ["ya no está", ""],
    ["venció", `accesstoken=${firmar(ACCESO, -10)}; `],
  ])("renueva la sesión cuando el token de acceso %s", async (_caso, acceso) => {
    const r = await getUserFromToken(
      pedir(`${acceso}refreshToken=${firmar(RENOVACION, 60)}`),
    );

    expect(r.userId).toBe(7);
    const [nombre, valor, opciones] = setCookieMock.mock.calls[0];
    expect(nombre).toBe("accesstoken");
    expect(jwt.verify(valor, ACCESO)).toMatchObject({ id: 7 });
    expect(opciones).toMatchObject({ httpOnly: true, sameSite: "strict" });
  });

  it.each([
    ["no hay cookies", undefined],
    ["la renovación venció", `refreshToken=${firmar(RENOVACION, -10)}`],
    ["la renovación lleva otra firma", `refreshToken=${firmar("otro", 60)}`],
  ])("responde 401 si %s", async (_caso, cookie) => {
    const r = await getUserFromToken(pedir(cookie));

    expect(r.error?.status).toBe(401);
    expect(setCookieMock).not.toHaveBeenCalled();
  });

  it("no renueva la sesión de una cuenta eliminada", async () => {
    findUniqueMock.mockResolvedValue(null);

    const r = await getUserFromToken(pedir(`refreshToken=${firmar(RENOVACION, 60)}`));

    expect(r.error?.status).toBe(401);
    expect(setCookieMock).not.toHaveBeenCalled();
  });

  it("tras cambiar la contraseña solo valen los tokens nuevos", async () => {
    findUniqueMock.mockResolvedValue({ ...USUARIO, versionSesion: 1 });

    for (const cookie of [
      `accesstoken=${firmar(ACCESO, 60, 0)}`,
      `refreshToken=${firmar(RENOVACION, 60, 0)}`,
      `refreshToken=${firmar(RENOVACION, 60)}`,
    ]) {
      expect((await getUserFromToken(pedir(cookie))).error?.status).toBe(401);
    }
    expect(setCookieMock).not.toHaveBeenCalled();

    const r = await getUserFromToken(pedir(`accesstoken=${firmar(ACCESO, 60, 1)}`));
    expect(r.userId).toBe(7);
  });
});

it("cerrar sesión borra también la cookie que la renueva", async () => {
  await logout();

  const borradas = deleteCookieMock.mock.calls.map(([c]) => c.name);
  expect(borradas).toEqual(["accesstoken", "refreshToken"]);
});
