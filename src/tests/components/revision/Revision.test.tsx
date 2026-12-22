import { beforeEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Revision } from "@/components/revision/Revision";
import { ErrorDeApi } from "@/lib/api/cliente";

const usarApi = vi.fn();
const sesion = { esAdministrador: true, usarApi };
vi.mock("@/lib/sesion/SesionProvider", () => ({ useSesion: () => sesion }));

const PENDIENTE = {
  id: 6,
  tonoOriginal: "A",
  menor: true,
  nota: null,
  creadoEn: "2026-12-01T10:00:00Z",
  autor: { username: "ana" },
  cancion: { titulo: "Sol", artista: "Aksel" },
  estado: "pendiente",
  eliminacionSolicitadaEn: null as string | null,
};
const SOLICITADA = { ...PENDIENTE, eliminacionSolicitadaEn: "2026-12-02T10:00:00Z" };

let revisar: () => Promise<unknown>;
let cola: (typeof PENDIENTE)[];

beforeEach(() => {
  sesion.esAdministrador = true;
  revisar = () => Promise.resolve({});
  cola = [PENDIENTE];
  usarApi.mockReset().mockImplementation((ruta: string) => {
    if (ruta === "/versiones/pendientes") return Promise.resolve(cola);
    if (ruta === "/versiones/6") {
      return Promise.resolve({ data: { contenidoChordpro: "[Am]Hola" } });
    }
    return revisar();
  });
});

async function abrir() {
  const user = userEvent.setup();
  render(<Revision />);
  await user.click(await screen.findByRole("button", { name: /Sol · Aksel/ }));
  await screen.findByText("Hola");
  return user;
}

test("aprobar la saca de la lista", async () => {
  const user = await abrir();
  await user.click(screen.getByRole("button", { name: "Aprobar" }));

  expect(usarApi).toHaveBeenCalledWith("/versiones/6/revision", {
    method: "PATCH",
    cuerpo: { estado: "verificada" },
  });
  expect(await screen.findByText("Todo revisado")).toBeInTheDocument();
});

test("rechazar pide el motivo, y el foco no se va al escribirlo", async () => {
  const user = await abrir();
  await user.click(screen.getByRole("button", { name: "Rechazar" }));
  await user.type(screen.getByRole("textbox"), "Falta el coro");
  expect(screen.getByRole("textbox")).toHaveValue("Falta el coro");

  await user.click(screen.getAllByRole("button", { name: "Rechazar" }).at(-1)!);
  expect(usarApi).toHaveBeenCalledWith("/versiones/6/revision", {
    method: "PATCH",
    cuerpo: { estado: "rechazada", motivo: "Falta el coro" },
  });
});

test("si otro administrador llegó antes, lo dice y la quita", async () => {
  revisar = () => Promise.reject(new ErrorDeApi("CONFLICT", "Ya no está pendiente", 409));
  const user = await abrir();
  await user.click(screen.getByRole("button", { name: "Aprobar" }));

  expect(await screen.findByText("Ya no está pendiente")).toBeInTheDocument();
  expect(screen.getByText("Todo revisado")).toBeInTheDocument();
});

test("aprobar una eliminación pide confirmación y la quita", async () => {
  cola = [SOLICITADA];
  const user = await abrir();
  await user.click(screen.getByRole("button", { name: "Eliminar" }));
  expect(usarApi).not.toHaveBeenCalledWith("/versiones/6/eliminacion", expect.anything());
  await user.click(screen.getAllByRole("button", { name: "Eliminar" }).at(-1)!);

  expect(usarApi).toHaveBeenCalledWith("/versiones/6/eliminacion", {
    method: "PATCH",
    cuerpo: { eliminar: true },
  });
  expect(await screen.findByText("Todo revisado")).toBeInTheDocument();
});

test("si se conserva un aporte sin revisar, vuelve a la cola para revisarlo", async () => {
  cola = [SOLICITADA];
  const user = await abrir();
  await user.click(screen.getByRole("button", { name: "Conservar" }));

  expect(usarApi).toHaveBeenCalledWith("/versiones/6/eliminacion", {
    method: "PATCH",
    cuerpo: { eliminar: false },
  });
  await user.click(await screen.findByRole("button", { name: /Sol · Aksel/ }));
  expect(screen.getByRole("button", { name: "Aprobar" })).toBeInTheDocument();
});

test("quien no es administrador no ve ni pide nada", () => {
  sesion.esAdministrador = false;
  render(<Revision />);

  expect(screen.getByText("Solo para administradores")).toBeInTheDocument();
  expect(usarApi).not.toHaveBeenCalled();
});
