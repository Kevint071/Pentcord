import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Aportar } from "@/components/aportar/Aportar";

const { pedirApiMock, usuarioId } = vi.hoisted(() => ({
  pedirApiMock: vi.fn(),
  usuarioId: { valor: 1 },
}));

// El `localStorage` propio de Node (25+) tapa al de jsdom y llega sin definir.
declare const jsdom: { window: Window };
vi.stubGlobal("localStorage", jsdom.window.localStorage);

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/lib/sesion/SesionProvider", () => ({
  useSesion: () => ({ expirarSesion: vi.fn(), usuario: { id: usuarioId.valor } }),
}));

// Solo se sustituye la llamada a la red: el catálogo de errores y los mensajes
// siguen siendo los de verdad.
vi.mock("@/lib/api/cliente", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/cliente")>();
  return { ...original, pedirApi: pedirApiMock };
});

/** El textarea lleva corchetes y llaves, que `user.type` interpreta como teclas. */
function escribirCancion(texto: string) {
  fireEvent.change(screen.getByLabelText("Letra con acordes"), {
    target: { value: texto },
  });
}

function rellenarDatos(titulo: string, artista: string) {
  fireEvent.change(screen.getByLabelText("Título"), {
    target: { value: titulo },
  });
  fireEvent.change(screen.getByLabelText("Artista"), {
    target: { value: artista },
  });
}

function botonDeGuardar() {
  return screen.getByRole("button", { name: /guardar el aporte/i });
}

function acordes(container: HTMLElement) {
  return Array.from(container.querySelectorAll(".cifrado-acorde")).map(
    (nodo) => nodo.textContent,
  );
}

beforeEach(() => {
  localStorage.clear();
  usuarioId.valor = 1;
  // Por defecto no hay ninguna canción parecida (RN-010).
  pedirApiMock.mockResolvedValue({ data: [] });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Aportar · canción nueva", () => {
  test("RN-011 · la vista previa pinta los acordes encima de la letra mientras se escribe", () => {
    const { container } = render(<Aportar cancionId={null} />);

    escribirCancion("[C]Cuando salga el [G]sol");

    expect(acordes(container)).toEqual(["C", "G"]);
    expect(
      Array.from(container.querySelectorAll(".cifrado-letra"))
        .map((nodo) => nodo.textContent)
        .join(""),
    ).toContain("Cuando salga el sol");
  });

  test("el tono elegido manda en la ortografía de la vista previa", async () => {
    const user = userEvent.setup();
    const { container } = render(<Aportar cancionId={null} />);

    escribirCancion("[C#]Hola");
    expect(acordes(container)).toEqual(["C#"]);

    await user.click(screen.getByRole("radio", { name: "E bemol" }));

    // En Eb la misma clase de pitch se escribe con bemol, no con sostenido.
    expect(acordes(container)).toEqual(["Db"]);
  });

  test("RN-013 · un corchete sin cerrar señala línea y columna y bloquea el guardado", () => {
    const { container } = render(<Aportar cancionId={null} />);

    rellenarDatos("Cuando salga el sol", "Aksel");
    escribirCancion("[C]Hola\n[G Adiós");

    expect(botonDeGuardar()).toBeDisabled();

    const panel = screen.getByRole("button", {
      name: /falta el corchete de cierre/i,
    });
    expect(within(panel).getByText("2:1")).toBeInTheDocument();

    // La vista previa no se rompe ni se congela: la línea sigue ahí, marcada.
    expect(acordes(container)).toContain("C");
    expect(container.querySelector("[data-linea-error]")).not.toBeNull();
  });

  test("RN-013 · al pulsar el error el cursor va al punto exacto del textarea", async () => {
    const user = userEvent.setup();
    render(<Aportar cancionId={null} />);

    escribirCancion("[C]Hola\n[G Adiós");
    await user.click(
      screen.getByRole("button", { name: /falta el corchete de cierre/i }),
    );

    const area = screen.getByLabelText<HTMLTextAreaElement>(
      "Letra con acordes",
    );
    expect(area).toHaveFocus();
    // Línea 2, columna 1 → justo después del salto de línea.
    expect(area.selectionStart).toBe("[C]Hola\n".length);
  });

  test("RN-005 · un acorde que PentCord no sabe transportar avisa, pero deja guardar", async () => {
    render(<Aportar cancionId={null} />);

    rellenarDatos("Cuando salga el sol", "Aksel");
    escribirCancion("[C7b9]Hola");

    expect(
      screen.getByText(/no sabe transportar/i),
    ).toBeInTheDocument();
    await waitFor(() => expect(botonDeGuardar()).toBeEnabled());
  });

  test("sin contenido no se puede guardar", () => {
    render(<Aportar cancionId={null} />);

    rellenarDatos("Cuando salga el sol", "Aksel");

    expect(botonDeGuardar()).toBeDisabled();
    expect(
      screen.getByText("Escribe la canción para poder guardarla."),
    ).toBeInTheDocument();
  });

  test("guarda la canción y confirma que queda pendiente de revisión", async () => {
    const user = userEvent.setup();
    pedirApiMock.mockImplementation((ruta: string, opciones?: unknown) => {
      if (ruta === "/canciones" && opciones !== undefined) {
        const metodo = (opciones as { method?: string }).method;
        if (metodo === "POST") {
          return Promise.resolve({
            id: 7,
            titulo: "Cuando salga el sol",
            artista: "Aksel",
            version: { id: 42, estado: "pendiente" },
          });
        }
      }
      return Promise.resolve({ data: [] });
    });

    render(<Aportar cancionId={null} />);
    rellenarDatos("Cuando salga el sol", "Aksel");
    escribirCancion("[C]Cuando salga el [G]sol");

    await waitFor(() => expect(botonDeGuardar()).toBeEnabled());
    await user.click(botonDeGuardar());

    expect(await screen.findByText("Pendiente de revisión")).toBeInTheDocument();
    expect(pedirApiMock).toHaveBeenCalledWith("/canciones", {
      method: "POST",
      cuerpo: {
        titulo: "Cuando salga el sol",
        artista: "Aksel",
        contenido_chordpro: "[C]Cuando salga el [G]sol",
        tono_original: "C",
        menor: false,
        nota: "",
      },
    });
    expect(screen.getByRole("link", { name: "Ver la versión" })).toHaveAttribute(
      "href",
      "/versiones/42",
    );
  });

  test("RN-010 · avisa del posible duplicado y deja aportar la versión ahí sin perder lo escrito", async () => {
    const user = userEvent.setup();
    pedirApiMock.mockResolvedValue({
      data: [{ id: 7, titulo: "Cuando salga el sol", artista: "Aksel" }],
    });

    render(<Aportar cancionId={null} />);
    escribirCancion("[C]Cuando salga el [G]sol");
    rellenarDatos("cuando salga el sol", "Aksel");

    const aviso = await screen.findByText("Esta canción ya está en el catálogo");
    expect(aviso).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Aportar mi versión aquí" }),
    );

    expect(
      screen.getByRole("heading", { level: 1, name: /aportar una versión/i }),
    ).toBeInTheDocument();
    // Lo escrito sigue donde estaba: cambiar de destino no navega.
    expect(screen.getByLabelText("Letra con acordes")).toHaveValue(
      "[C]Cuando salga el [G]sol",
    );
  });
});

describe("Aportar · borrador", () => {
  function escribirYSalir() {
    const { unmount } = render(<Aportar cancionId={null} />);
    rellenarDatos("Cuando salga el sol", "Aksel");
    escribirCancion("[C]Hola");
    unmount();
  }

  test("al volver a la pantalla lo escrito sigue ahí, y se puede descartar", async () => {
    const user = userEvent.setup();
    escribirYSalir();

    const { unmount } = render(<Aportar cancionId={null} />);
    expect(screen.getByLabelText("Título")).toHaveValue("Cuando salga el sol");
    expect(screen.getByLabelText("Letra con acordes")).toHaveValue("[C]Hola");

    await user.click(screen.getByRole("button", { name: /descartar/i }));
    expect(screen.getByLabelText("Letra con acordes")).toHaveValue("");
    unmount();

    render(<Aportar cancionId={null} />);
    expect(screen.getByLabelText("Título")).toHaveValue("");
    expect(screen.queryByText(/recuperamos/i)).not.toBeInTheDocument();
  });

  test("no lo ve otra cuenta en el mismo navegador", () => {
    escribirYSalir();
    usuarioId.valor = 2;

    render(<Aportar cancionId={null} />);
    expect(screen.getByLabelText("Letra con acordes")).toHaveValue("");
  });

  test("se borra al enviar el aporte", async () => {
    const user = userEvent.setup();
    escribirYSalir();
    pedirApiMock.mockImplementation((_ruta: string, opciones?: { method?: string }) =>
      Promise.resolve(
        opciones?.method === "POST"
          ? { id: 7, titulo: "x", artista: "y", version: { id: 42, estado: "pendiente" } }
          : { data: [] },
      ),
    );

    render(<Aportar cancionId={null} />);
    await user.click(botonDeGuardar());
    await screen.findByText("Pendiente de revisión");

    expect(localStorage).toHaveLength(0);
  });

  test("un borrador dañado se ignora", () => {
    localStorage.setItem("pentcord:borrador:1:nueva", '{"titulo":3}');

    render(<Aportar cancionId={null} />);
    expect(screen.getByLabelText("Título")).toHaveValue("");
  });
});

describe("Aportar · versión de una canción que ya existe", () => {
  test("nombra la canción, no pide título ni artista y guarda en su endpoint", async () => {
    const user = userEvent.setup();
    pedirApiMock.mockImplementation((ruta: string, opciones?: unknown) => {
      if (ruta === "/canciones/7" && opciones === undefined) {
        return Promise.resolve({
          data: { id: 7, titulo: "Cuando salga el sol", artista: "Aksel" },
        });
      }
      return Promise.resolve({ data: { id: 42, estado: "pendiente" } });
    });

    render(<Aportar cancionId={7} />);

    expect(
      await screen.findByText(/Cuando salga el sol · Aksel/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Título")).not.toBeInTheDocument();

    escribirCancion("[A]Otra versión");
    await user.click(botonDeGuardar());

    await waitFor(() =>
      expect(pedirApiMock).toHaveBeenCalledWith("/canciones/7/versiones", {
        method: "POST",
        cuerpo: {
          contenido_chordpro: "[A]Otra versión",
          tono_original: "C",
          menor: false,
          nota: "",
        },
      }),
    );
    expect(await screen.findByText("Pendiente de revisión")).toBeInTheDocument();
  });
});

describe("Aportar · lo que se pega", () => {
  const PEGADO = "C              G\nCuando salga el sol";

  test("ofrece convertir los acordes de encima de la letra, y la vista previa lo enseña antes", async () => {
    const user = userEvent.setup();
    const { container } = render(<Aportar cancionId={null} />);
    rellenarDatos("Cuando salga el sol", "Aksel");
    escribirCancion(PEGADO);

    expect(acordes(container)).toEqual(["C", "G"]);
    expect(screen.getByLabelText("Letra con acordes")).toHaveValue(PEGADO);
    // Guardaría algo distinto de lo que enseña la vista previa.
    expect(botonDeGuardar()).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Convertir" }));
    expect(screen.getByLabelText("Letra con acordes")).toHaveValue(
      "[C]Cuando salga el[G] sol",
    );
    expect(botonDeGuardar()).toBeEnabled();
  });

  test("se puede dejar como está", async () => {
    const user = userEvent.setup();
    render(<Aportar cancionId={null} />);
    rellenarDatos("Cuando salga el sol", "Aksel");
    escribirCancion(PEGADO);

    await user.click(screen.getByRole("button", { name: "Dejarlo como está" }));
    expect(screen.getByLabelText("Letra con acordes")).toHaveValue(PEGADO);
    expect(botonDeGuardar()).toBeEnabled();
  });

  test("los metadatos rellenan el formulario sin pisar lo escrito a mano", () => {
    render(<Aportar cancionId={null} />);
    fireEvent.change(screen.getByLabelText("Artista"), { target: { value: "Yo" } });
    escribirCancion("{title: Sol}\n{artist: Aksel}\n{key: F#m}\n{capo: 2}\n[F#m]Hola");

    expect(screen.getByLabelText("Título")).toHaveValue("Sol");
    expect(screen.getByLabelText("Artista")).toHaveValue("Yo");
    expect(screen.getByRole("radio", { name: "F sostenido" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Menor" })).toBeChecked();
    expect(botonDeGuardar()).toBeEnabled();

    // Mientras se termina de escribir el metadato, el título lo sigue.
    escribirCancion("{title: Solar}\n[F#m]Hola");
    expect(screen.getByLabelText("Título")).toHaveValue("Solar");
  });
});

test("corregir una versión rechazada parte de su texto y la envía como nueva", async () => {
  const user = userEvent.setup();
  pedirApiMock.mockImplementation((ruta: string) =>
    Promise.resolve(
      ruta === "/versiones/9"
        ? {
            data: {
              tonoOriginal: "A",
              menor: true,
              nota: "en vivo",
              contenidoChordpro: "[Am]Hola",
              cancion: { id: 7, titulo: "Sol", artista: "Aksel" },
            },
          }
        : { data: { id: 42, estado: "pendiente" } },
    ),
  );

  render(<Aportar cancionId={null} corregirId={9} />);
  expect(await screen.findByText(/Sol · Aksel/)).toBeInTheDocument();
  expect(screen.getByLabelText("Letra con acordes")).toHaveValue("[Am]Hola");

  escribirCancion("[Am]Hola [E]tú");
  await user.click(botonDeGuardar());

  expect(pedirApiMock).toHaveBeenCalledWith("/canciones/7/versiones", {
    method: "POST",
    cuerpo: {
      contenido_chordpro: "[Am]Hola [E]tú",
      tono_original: "A",
      menor: true,
      nota: "en vivo",
    },
  });
});
