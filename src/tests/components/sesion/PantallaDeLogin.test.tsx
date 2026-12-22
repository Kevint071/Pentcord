import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PantallaDeLogin } from "@/components/sesion/PantallaDeLogin";

const refrescar = vi.fn().mockResolvedValue(undefined);
const replace = vi.fn();
let volverA: string | null = null;
let errorEnUrl: string | null = null;
let estado: "cargando" | "autenticado" | "anonimo" = "anonimo";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => 
    new URLSearchParams({
      ...(volverA ? { volverA } : {}),
      ...(errorEnUrl ? { error: errorEnUrl } : {}),
    }),
}));

vi.mock("@/lib/sesion/SesionProvider", () => ({
  useSesion: () => ({ estado, refrescar }),
}));

function respuestaFalsa(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

let fetchSimulado: ReturnType<typeof vi.fn>;

beforeEach(() => {
  volverA = null;
  errorEnUrl = null;
  estado = "anonimo";
  fetchSimulado = vi.fn();
  vi.stubGlobal("fetch", fetchSimulado);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("PantallaDeLogin", () => {
  test("abre en modo entrar, sin el campo de usuario", () => {
    render(<PantallaDeLogin />);

    expect(
      screen.getByRole("heading", { name: "Inicia sesión" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Nombre de usuario")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
  });

  test("crear cuenta añade el campo de usuario y llama a /auth/register", async () => {
    const usuario = { id: 3, email: "ana@pentcord.dev", username: "ana" };
    fetchSimulado.mockResolvedValue(
      respuestaFalsa({ message: "ok", user: usuario }, 201),
    );

    const user = userEvent.setup();
    render(<PantallaDeLogin />);

    await user.click(screen.getByRole("radio", { name: "Crear cuenta" }));
    await user.type(screen.getByLabelText("Nombre de usuario"), "ana");
    await user.type(screen.getByLabelText("Correo"), usuario.email);
    await user.type(screen.getByLabelText("Contraseña"), "unaClave123");
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

    const [url, opciones] = fetchSimulado.mock.calls[0];
    expect(url).toBe("/api/v1/auth/register");
    expect(JSON.parse(opciones.body)).toEqual({
      email: usuario.email,
      password: "unaClave123",
      username: "ana",
    });

    expect(refrescar).toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith("/");
  });

  test("no llama a la API si faltan campos", async () => {
    const user = userEvent.setup();
    render(<PantallaDeLogin />);

    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(fetchSimulado).not.toHaveBeenCalled();
    expect(screen.getByText("Escribe tu correo.")).toBeInTheDocument();
    expect(screen.getByText("Escribe tu contraseña.")).toBeInTheDocument();
  });

  test("al crear cuenta pide un correo válido y 8 caracteres", async () => {
    const user = userEvent.setup();
    render(<PantallaDeLogin />);

    await user.click(screen.getByRole("radio", { name: "Crear cuenta" }));
    await user.type(screen.getByLabelText("Nombre de usuario"), "ana");
    await user.type(screen.getByLabelText("Correo"), "ana@pentcord");
    await user.type(screen.getByLabelText("Contraseña"), "corta");
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));

    expect(screen.getByText("Ese correo no es válido.")).toBeInTheDocument();
    expect(screen.getByText("Usa al menos 8 caracteres.")).toBeInTheDocument();
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  test("explica por qué falló la entrada con Google", () => {
    errorEnUrl = "google-correo-en-uso";
    render(<PantallaDeLogin />);

    expect(screen.getByRole("alert")).toHaveTextContent("Ya hay una cuenta con ese correo");
  });

  test("no sale de la app aunque volverA apunte fuera", () => {
    estado = "autenticado";
    volverA = "//evil.example";
    render(<PantallaDeLogin />);

    expect(replace).toHaveBeenCalledWith("/");
  });

  test("credenciales inválidas muestran un aviso genérico y no autentican", async () => {
    fetchSimulado.mockResolvedValue(
      respuestaFalsa({ message: "Credenciales invalidas" }, 401),
    );

    const user = userEvent.setup();
    render(<PantallaDeLogin />);

    await user.type(screen.getByLabelText("Correo"), "ana@pentcord.dev");
    await user.type(screen.getByLabelText("Contraseña"), "mala");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Credenciales invalidas",
    );
    expect(refrescar).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  test("vuelve al sitio guardado en volverA tras autenticarse", async () => {
    volverA = "/versiones/12?tono=D";
    fetchSimulado.mockResolvedValue(
      respuestaFalsa(
        { user: { id: 1, email: "a@a.com", username: "a" } },
        200,
      ),
    );

    const user = userEvent.setup();
    render(<PantallaDeLogin />);

    await user.type(screen.getByLabelText("Correo"), "a@a.com");
    await user.type(screen.getByLabelText("Contraseña"), "clave");
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(replace).toHaveBeenCalledWith("/versiones/12?tono=D");
  });

  test("con sesión activa manda directo a donde iba el usuario", () => {
    estado = "autenticado";
    volverA = "/versiones/12?tono=D";

    render(<PantallaDeLogin />);

    expect(
      screen.queryByRole("heading", { name: "Inicia sesión" }),
    ).not.toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith("/versiones/12?tono=D");
  });

  test("con sesión activa y sin volverA manda al inicio", () => {
    estado = "autenticado";

    render(<PantallaDeLogin />);

    expect(replace).toHaveBeenCalledWith("/");
  });

  test("mostrar/ocultar contraseña cambia el tipo del campo", async () => {
    const user = userEvent.setup();
    render(<PantallaDeLogin />);

    const campo = screen.getByLabelText("Contraseña");
    expect(campo).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Mostrar la contraseña" }));
    expect(campo).toHaveAttribute("type", "text");
  });
});
