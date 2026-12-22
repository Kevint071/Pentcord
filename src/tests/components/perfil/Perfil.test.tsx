import { beforeEach, expect, test, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Perfil } from "@/components/perfil/Perfil";
import { ErrorDeApi } from "@/lib/api/cliente";

const usarApi = vi.fn();
const sesion = {
  usuario: { id: 1, username: "ana", email: "a@b.c", rol: "musico", fotoPerfilUrl: null },
  esAdministrador: false,
  usarApi,
};
vi.mock("@/lib/sesion/SesionProvider", () => ({ useSesion: () => sesion }));

let eliminar: () => Promise<unknown>;

beforeEach(() => {
  sesion.esAdministrador = false;
  eliminar = () => Promise.resolve({});
  usarApi.mockReset().mockImplementation((ruta: string) =>
    ruta === "/myContributions"
      ? Promise.resolve([
          {
            id: 9,
            tonoOriginal: "A",
            menor: true,
            nota: null,
            estado: "rechazada",
            motivoRechazo: "Falta el coro",
            cancion: { titulo: "Sol", artista: "Aksel" },
          },
        ])
      : eliminar(),
  );
});

test("un aporte rechazado dice por qué y se puede corregir", async () => {
  render(<Perfil />);

  expect(await screen.findByText("Motivo: Falta el coro")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Mis aportes" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Corregir y reenviar" })).toHaveAttribute(
    "href",
    "/aportar?corregir=9",
  );
  expect(screen.queryByRole("link", { name: /revisar/i })).not.toBeInTheDocument();
});

test("un músico pide la eliminación y la versión sigue en la lista", async () => {
  const user = userEvent.setup();
  render(<Perfil />);
  await user.click(await screen.findByRole("button", { name: "pedir eliminación" }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Pedir" }));

  expect(usarApi).toHaveBeenLastCalledWith("/versiones/9", { method: "DELETE" });
  expect(await screen.findByText("Eliminación solicitada")).toBeInTheDocument();
  expect(screen.getByText("Sol")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "pedir eliminación" })).not.toBeInTheDocument();
});

test("un administrador borra la versión; si falla, el error sale dentro del modal", async () => {
  sesion.esAdministrador = true;
  const user = userEvent.setup();
  render(<Perfil />);
  await user.click(await screen.findByRole("button", { name: "eliminar" }));

  eliminar = () => Promise.reject(new ErrorDeApi("FORBIDDEN", "No puedes", 403));
  const modal = within(screen.getByRole("dialog"));
  await user.click(modal.getByRole("button", { name: "Eliminar" }));
  expect(await modal.findByRole("alert")).toHaveTextContent("No puedes");

  eliminar = () => Promise.resolve({});
  await user.click(modal.getByRole("button", { name: "Eliminar" }));
  expect(usarApi).toHaveBeenLastCalledWith("/versiones/9", { method: "DELETE" });
  expect(await screen.findByText("Todavía no has aportado nada")).toBeInTheDocument();
});

test("solo un administrador ve el acceso a la revisión", async () => {
  sesion.esAdministrador = true;
  render(<Perfil />);

  expect(await screen.findByRole("link", { name: /revisar/i })).toHaveAttribute(
    "href",
    "/revision",
  );
});
