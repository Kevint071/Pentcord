"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  CALIDADES,
  SUFIJO_DE_CALIDAD,
  alteracionDe,
  convertirAcordesSobreLetra,
  leerMetadatos,
  parsearChordPro,
  separarErrores,
} from "@/domain/musica";
import type { Tono } from "@/domain/musica";
import type { Estado } from "@/generated/prisma/enums";
import { ErrorDeApi, mensajeDeError, pedirApi } from "@/lib/api/cliente";
import { useSesion } from "@/lib/sesion/SesionProvider";
import { SelectorDeTono } from "@/components/visor/SelectorDeTono";
import { CampoDeTexto } from "@/components/ui/Campo";
import { Aviso } from "@/components/ui/Aviso";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { Conmutador } from "@/components/ui/Conmutador";
import { EtiquetaDeEstado } from "@/components/ui/EtiquetaDeEstado";
import { guardarBorrador, leerBorrador } from "./borrador";
import { VistaPrevia } from "./VistaPrevia";

/**
 * E.3 · Aportar canción / versión (HU-08, HU-09, HU-10).
 *
 * Una sola pantalla con dos destinos, porque el usuario no siempre sabe de
 * antemano en cuál está:
 *
 * - **Canción nueva**: título, artista, tono y ChordPro → `POST /canciones`.
 * - **Versión de una canción que ya existe**: tono y ChordPro →
 *   `POST /canciones/{id}/versiones`. Se llega con `?cancion=<id>` desde la
 *   ficha de la canción, o desde el aviso de posible duplicado (RN-010). Con
 *   `?corregir=<id>` se parte además del texto de una versión rechazada: se
 *   envía como una versión nueva, la rechazada no cambia (RN-017).
 *
 * Cambiar de destino **no navega** a ninguna parte: solo cambia el estado. Si
 * navegara, quien acaba de escribir una canción entera la perdería justo en el
 * momento en que descubre que ya estaba en el catálogo.
 *
 * La vista previa (RN-011) usa el renderizador real del dominio, así que lo que
 * se ve aquí es exactamente lo que verá el visor (D.3).
 */

type CancionResumen = { id: number; titulo: string; artista: string };

type Destino = { tipo: "nueva" } | { tipo: "version"; cancion: CancionResumen };

type Resultado = {
  versionId: number;
  estado: Estado;
  cancion: CancionResumen;
};

const RETARDO_DE_TECLEO = 400;
const MINIMO_PARA_BUSCAR_DUPLICADOS = 3;

const EJEMPLO = `{intro}

{verso}
[C]Cuando salga el [G]sol
[Am]y se apague la [F]luz`;

/**
 * ¿Es el mismo título (o el mismo artista)? Sin distinguir mayúsculas ni
 * tildes: quien escribe «cancion de cuna» se refiere a «Canción de cuna».
 */
function mismoTexto(uno: string, otro: string) {
  return (
    uno.trim().localeCompare(otro.trim(), "es", { sensitivity: "base" }) === 0
  );
}

export function Aportar({
  cancionId,
  corregirId = null,
}: {
  cancionId: number | null;
  corregirId?: number | null;
}) {
  const { expirarSesion, usuario, esAdministrador } = useSesion();

  // Por usuario, para que en un equipo compartido nadie vea lo de otro. Se fija
  // al montar: `ExigeSesion` desmonta esta pantalla si la sesión cambia.
  const [claveDeBorrador] = useState(
    () =>
      `pentcord:borrador:${usuario?.id}:${
        corregirId === null ? (cancionId ?? "nueva") : `corregir-${corregirId}`
      }`,
  );
  const [borrador] = useState(() => leerBorrador(claveDeBorrador));
  const [recuperado, setRecuperado] = useState(borrador !== null);

  const [destino, setDestino] = useState<Destino>({ tipo: "nueva" });
  const [cargandoCancion, setCargandoCancion] = useState(
    cancionId !== null || corregirId !== null,
  );
  const [errorDeCancion, setErrorDeCancion] = useState<string | null>(null);

  const [titulo, setTitulo] = useState(borrador?.titulo ?? "");
  const [artista, setArtista] = useState(borrador?.artista ?? "");
  const [tono, setTono] = useState<Tono>(borrador?.tono ?? "C");
  const [menor, setMenor] = useState(borrador?.menor ?? false);
  const [nota, setNota] = useState(borrador?.nota ?? "");
  const [contenido, setContenido] = useState(borrador?.contenido ?? "");
  // Quien dijo que no a convertir los acordes, hasta que pegue otra cosa.
  const [sinConvertir, setSinConvertir] = useState(false);

  // Atadas al término que las trajo: así el aviso no sobrevive al título que lo
  // provocó, y no hace falta limpiarlo desde el efecto.
  const [parecidas, setParecidas] = useState<{
    termino: string;
    canciones: CancionResumen[];
  }>({ termino: "", canciones: [] });

  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const areaRef = useRef<HTMLTextAreaElement>(null);
  const esNueva = destino.tipo === "nueva";

  // Se guarda a cada cambio y se borra al enviarlo o al vaciar el formulario.
  useEffect(() => {
    const hayAlgo = Boolean(titulo.trim() || artista.trim() || contenido.trim());
    guardarBorrador(
      claveDeBorrador,
      hayAlgo && !resultado
        ? { titulo, artista, tono, menor, nota, contenido }
        : null,
    );
  }, [claveDeBorrador, titulo, artista, tono, menor, nota, contenido, resultado]);

  function vaciar() {
    setContenido("");
    setTitulo("");
    setArtista("");
    setTono("C");
    setMenor(false);
    setNota("");
    setSinConvertir(false);
    setParecidas({ termino: "", canciones: [] });
    setRecuperado(false);
  }

  // Se llega con `?cancion=<id>`: hay que saber de qué canción se trata para
  // poder nombrarla, no basta con el id.
  useEffect(() => {
    if (cancionId === null) return;
    let vigente = true;

    pedirApi<{ data: CancionResumen }>(`/canciones/${cancionId}`)
      .then(({ data }) => {
        if (vigente) setDestino({ tipo: "version", cancion: data });
      })
      .catch((causa) => {
        if (!vigente) return;
        setErrorDeCancion(
          causa instanceof ErrorDeApi && causa.code === "NOT_FOUND"
            ? "Esa canción no está en el catálogo. Puedes aportarla como canción nueva."
            : mensajeDeError(causa),
        );
      })
      .finally(() => {
        if (vigente) setCargandoCancion(false);
      });

    return () => {
      vigente = false;
    };
  }, [cancionId]);

  // Se llega con `?corregir=<id>`: el texto y la canción salen de esa versión.
  useEffect(() => {
    if (corregirId === null) return;
    let vigente = true;

    pedirApi<{
      data: {
        tonoOriginal: Tono;
        menor: boolean;
        nota: string | null;
        contenidoChordpro: string;
        cancion: CancionResumen;
      };
    }>(`/versiones/${corregirId}`)
      .then(({ data }) => {
        if (!vigente) return;
        setDestino({ tipo: "version", cancion: data.cancion });
        // Lo que ya se había empezado a corregir manda sobre el original.
        if (borrador) return;
        // Título y artista, por si lo que había que corregir era eso y se
        // cambia a canción nueva.
        setTitulo(data.cancion.titulo);
        setArtista(data.cancion.artista);
        setTono(data.tonoOriginal);
        setMenor(data.menor);
        setNota(data.nota ?? "");
        setContenido(data.contenidoChordpro);
      })
      .catch((causa) => {
        if (vigente) setErrorDeCancion(mensajeDeError(causa));
      })
      .finally(() => {
        if (vigente) setCargandoCancion(false);
      });

    return () => {
      vigente = false;
    };
  }, [corregirId, borrador]);

  // RN-010 · Advertencia de posible duplicado. No bloquea nada: si la búsqueda
  // falla se calla, porque avisar de un duplicado es una ayuda, no un requisito
  // para poder aportar.
  useEffect(() => {
    if (!esNueva) return;
    const buscado = titulo.trim();
    if (buscado.length < MINIMO_PARA_BUSCAR_DUPLICADOS) return;

    let vigente = true;
    const temporizador = setTimeout(() => {
      pedirApi<{ data: CancionResumen[] }>("/canciones", {
        parametros: { titulo: buscado, limit: 5 },
      })
        .then(({ data }) => {
          if (!vigente) return;
          // `contains` es de mano ancha: solo interesa el mismo título.
          setParecidas({
            termino: buscado,
            canciones: data.filter((c) => mismoTexto(c.titulo, buscado)),
          });
        })
        .catch(() => {
          if (vigente) setParecidas({ termino: buscado, canciones: [] });
        });
    }, RETARDO_DE_TECLEO);

    return () => {
      vigente = false;
      clearTimeout(temporizador);
    };
  }, [titulo, esNueva]);

  // Acordes en una línea y letra debajo: se ofrece convertirlo, y mientras se
  // decide la vista previa enseña cómo quedaría.
  const conversion = useMemo(
    () => (sinConvertir ? null : convertirAcordesSobreLetra(contenido)),
    [contenido, sinConvertir],
  );

  const documento = useMemo(() => {
    if (conversion === null) return parsearChordPro(contenido);
    // Sin errores: sus líneas serían las del texto convertido, no las escritas.
    return { ...parsearChordPro(conversion), errores: [] };
  }, [contenido, conversion]);
  const { bloqueantes } = useMemo(
    () => separarErrores(documento.errores),
    [documento],
  );

  // El aviso vale solo mientras el título siga siendo el que se buscó.
  const duplicados = mismoTexto(parecidas.termino, titulo)
    ? parecidas.canciones
    : [];

  const contenidoVacio = contenido.trim() === "";
  const faltaTitulo = esNueva && titulo.trim() === "";
  const faltaArtista = esNueva && artista.trim() === "";

  const motivoParaNoGuardar = contenidoVacio
    ? "Escribe la canción para poder guardarla."
    : faltaTitulo || faltaArtista
      ? faltaTitulo && faltaArtista
        ? "Faltan el título y el artista."
        : faltaTitulo
          ? "Falta el título."
          : "Falta el artista."
      : conversion !== null
        ? "Elige si quieres convertir los acordes antes de guardar."
      : bloqueantes.length > 0
        ? bloqueantes.length === 1
          ? "Corrige el error de la vista previa para poder guardar."
          : `Corrige los ${bloqueantes.length} errores de la vista previa para poder guardar.`
        : null;

  const puedeGuardar = motivoParaNoGuardar === null && !enviando;

  /** RN-013 · Lleva el cursor al punto exacto del error, 1-based. */
  const irAlPunto = useCallback((linea: number, columna: number) => {
    const area = areaRef.current;
    if (!area) return;

    const lineas = area.value.split("\n");
    let posicion = 0;
    for (let i = 0; i < linea - 1 && i < lineas.length; i += 1) {
      posicion += lineas[i].length + 1;
    }
    posicion += Math.max(0, columna - 1);

    area.focus();
    area.setSelectionRange(posicion, posicion);
  }, []);

  /** `{title:}`, `{artist:}` y `{key:}` rellenan el formulario, sin pisar lo escrito. */
  function cambiarContenido(siguiente: string) {
    const antes = leerMetadatos(contenido);
    const ahora = leerMetadatos(siguiente);

    if (ahora.titulo && (!titulo.trim() || titulo === antes.titulo)) {
      setTitulo(ahora.titulo);
    }
    if (ahora.artista && (!artista.trim() || artista === antes.artista)) {
      setArtista(ahora.artista);
    }
    if (
      ahora.tonalidad &&
      (ahora.tonalidad.tono !== antes.tonalidad?.tono ||
        ahora.tonalidad.menor !== antes.tonalidad?.menor)
    ) {
      setTono(ahora.tonalidad.tono);
      setMenor(ahora.tonalidad.menor);
    }
    setContenido(siguiente);
  }

  function elegirCancion(cancion: CancionResumen) {
    setDestino({ tipo: "version", cancion });
    setError(null);
    setErrorDeCancion(null);
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (!puedeGuardar) return;

    setEnviando(true);
    setError(null);

    const aporte = {
      contenido_chordpro: contenido,
      tono_original: tono,
      menor,
      nota: nota.trim(),
    };

    try {
      if (destino.tipo === "version") {
        const { data } = await pedirApi<{
          data: { id: number; estado: Estado };
        }>(`/canciones/${destino.cancion.id}/versiones`, {
          method: "POST",
          cuerpo: aporte,
        });
        setResultado({
          versionId: data.id,
          estado: data.estado,
          cancion: destino.cancion,
        });
      } else {
        const creada = await pedirApi<{
          id: number;
          titulo: string;
          artista: string;
          version: { id: number; estado: Estado };
        }>("/canciones", {
          method: "POST",
          cuerpo: {
            titulo: titulo.trim(),
            artista: artista.trim(),
            ...aporte,
          },
        });
        setResultado({
          versionId: creada.version.id,
          estado: creada.version.estado,
          cancion: {
            id: creada.id,
            titulo: creada.titulo,
            artista: creada.artista,
          },
        });
      }
    } catch (causa) {
      if (causa instanceof ErrorDeApi && causa.code === "UNAUTHENTICATED") {
        // Lo escrito queda en el borrador y vuelve al entrar de nuevo.
        expirarSesion();
        return;
      }
      setError(mensajeDeError(causa));
    } finally {
      setEnviando(false);
    }
  }

  if (resultado) {
    return (
      <Contenedor>
        <AporteRecibido
          resultado={resultado}
          onAportarOtra={() => {
            setResultado(null);
            vaciar();
          }}
        />
      </Contenedor>
    );
  }

  return (
    <Contenedor>
      <Link
        href={destino.tipo === "version" ? `/canciones/${destino.cancion.id}` : "/buscar"}
        className="inline-flex items-center gap-1.5 text-sm text-tinta-suave transition-colors hover:text-tinta"
      >
        <span aria-hidden="true">←</span>{" "}
        {destino.tipo === "version" ? "La canción" : "Buscar"}
      </Link>

      <header className="mt-4">
        <h1 className="rotulo text-[clamp(2rem,8vw,3.25rem)] text-tinta">
          {esNueva ? "Aportar una canción" : "Aportar una versión"}
        </h1>
        {destino.tipo === "version" ? (
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono text-sm text-tinta-suave">
            <span>
              {destino.cancion.titulo} · {destino.cancion.artista}
            </span>
            <button
              type="button"
              onClick={() => setDestino({ tipo: "nueva" })}
              className="text-[0.75rem] text-tinta-tenue underline underline-offset-4 transition-colors hover:text-tinta"
            >
              no es esta canción
            </button>
          </p>
        ) : (
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-tinta-suave">
            Escribe los acordes entre corchetes, justo antes de la sílaba en la
            que entran. La vista previa te enseña cómo va quedando.
          </p>
        )}
      </header>

      {cargandoCancion ? (
        <p className="mt-6 text-sm text-tinta-suave">Cargando la canción…</p>
      ) : null}

      {errorDeCancion ? (
        <div className="mt-5">
          <Aviso tono="alerta">{errorDeCancion}</Aviso>
        </div>
      ) : null}

      {recuperado ? (
        <div className="mt-5">
          <Aviso>
            Recuperamos lo que habías escrito.{" "}
            <button
              type="button"
              onClick={vaciar}
              className="font-medium text-tinta underline underline-offset-4"
            >
              Descartar y empezar de cero
            </button>
          </Aviso>
        </div>
      ) : null}

      <form onSubmit={guardar} className="mt-6 pb-12">
        {/* RN-012: en pantalla ancha el texto y su vista previa se miran; en
            móvil la vista previa va debajo, que es el orden en el que se lee. */}
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-6">
          <div className="grid content-start gap-6">
            {esNueva ? (
              <div className="grid gap-5">
                <CampoDeTexto
                  etiqueta="Título"
                  value={titulo}
                  onChange={(evento) => setTitulo(evento.target.value)}
                  maxLength={200}
                  placeholder="Cuando salga el sol"
                  autoComplete="off"
                />
                <CampoDeTexto
                  etiqueta="Artista"
                  value={artista}
                  onChange={(evento) => setArtista(evento.target.value)}
                  maxLength={200}
                  placeholder="Quien la canta"
                  autoComplete="off"
                />
              </div>
            ) : null}

            {esNueva && duplicados.length > 0 ? (
              <PosibleDuplicado
                parecidas={duplicados}
                artista={artista}
                onElegir={elegirCancion}
              />
            ) : null}

            <div>
              <p className="text-xs font-medium tracking-wide text-tinta-tenue uppercase">
                Tono original
              </p>
              <p className="mt-1 mb-2 text-xs text-tinta-suave">
                El tono en el que está escrita. Quien la lea podrá transportarla
                a cualquier otro sin tocar esto.
              </p>
              <SelectorDeTono
                tonoActivo={tono}
                tonoOriginal={null}
                onCambiar={setTono}
                alteracion={menor ? alteracionDe(tono, true) : undefined}
                etiqueta="Tono original de la versión"
              />
              <div className="mt-2">
                <Conmutador
                  etiqueta="Modo de la canción"
                  opciones={[
                    { valor: "mayor", etiqueta: "Mayor" },
                    { valor: "menor", etiqueta: "Menor" },
                  ]}
                  valor={menor ? "menor" : "mayor"}
                  onCambiar={(valor) => setMenor(valor === "menor")}
                />
              </div>
            </div>

            <CampoDeTexto
              etiqueta="Nota (opcional)"
              value={nota}
              onChange={(evento) => setNota(evento.target.value)}
              placeholder="Acústica, en vivo…"
              maxLength={60}
              autoComplete="off"
            />

            <div>
              <label
                htmlFor="chordpro"
                className="text-xs font-medium tracking-wide text-tinta-tenue uppercase"
              >
                Letra con acordes
              </label>
              <textarea
                id="chordpro"
                ref={areaRef}
                value={contenido}
                onChange={(evento) => cambiarContenido(evento.target.value)}
                onPaste={() => setSinConvertir(false)}
                rows={16}
                spellCheck={false}
                placeholder={EJEMPLO}
                className="mt-1.5 w-full resize-y rounded-lg border border-pauta-fuerte bg-hoja px-3 py-2.5 font-mono text-sm leading-relaxed text-tinta outline-none transition-colors placeholder:text-tinta-tenue focus:border-acorde"
              />
              <Ayuda />
            </div>
          </div>

          <div className="lg:sticky lg:top-20 lg:self-start">
            {conversion !== null ? (
              <section className="mb-4 rounded-xl border border-acorde-borde bg-acorde-suave px-4 py-3.5">
                <p className="text-sm font-medium text-tinta">
                  Los acordes están encima de la letra
                </p>
                <p className="mt-1 text-xs leading-relaxed text-tinta-suave">
                  PentCord los guarda dentro de ella. Abajo ves cómo quedaría al
                  convertirlo: revisa que cada acorde caiga en su sílaba.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Boton
                    type="button"
                    tamano="compacto"
                    onClick={() => cambiarContenido(conversion)}
                  >
                    Convertir
                  </Boton>
                  <Boton
                    type="button"
                    tamano="compacto"
                    variante="secundario"
                    onClick={() => setSinConvertir(true)}
                  >
                    Dejarlo como está
                  </Boton>
                </div>
              </section>
            ) : null}
            <VistaPrevia
              documento={documento}
              tono={tono}
              menor={menor}
              vacia={contenidoVacio}
              onIrAlPunto={irAlPunto}
            />
          </div>
        </div>

        <div className="mt-8 border-t border-pauta pt-5">
          {error ? (
            <div className="mb-4">
              <Aviso tono="alerta">{error}</Aviso>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Boton
              type="submit"
              disabled={!puedeGuardar}
              aria-describedby={
                bloqueantes.length > 0 ? "errores-de-sintaxis" : undefined
              }
            >
              {enviando ? "Guardando…" : "Guardar el aporte"}
            </Boton>
            {motivoParaNoGuardar ? (
              <p className="text-sm text-tinta-suave">{motivoParaNoGuardar}</p>
            ) : (
              <p className="text-sm text-tinta-suave">
                {esAdministrador
                  ? "Se publica en cuanto la guardes."
                  : "Queda pendiente de revisión hasta que un administrador la apruebe."}
              </p>
            )}
          </div>
        </div>
      </form>
    </Contenedor>
  );
}

/** RN-010 · Advertencia no bloqueante de posible duplicado. */
function PosibleDuplicado({
  parecidas,
  artista,
  onElegir,
}: {
  parecidas: CancionResumen[];
  artista: string;
  onElegir: (cancion: CancionResumen) => void;
}) {
  const mismoArtista =
    artista.trim() !== "" &&
    parecidas.some((c) => mismoTexto(c.artista, artista));

  return (
    <section className="rounded-xl border border-pauta-fuerte bg-hoja px-4 py-3.5">
      <p className="text-sm font-medium text-tinta">
        {mismoArtista
          ? "Esta canción ya está en el catálogo"
          : "Ya hay una canción con este título"}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-tinta-suave">
        Si es la misma, aporta tu versión ahí: se sumará a las que ya tiene, sin
        duplicar la canción. Si no lo es, sigue y créala como nueva.
      </p>

      <ul className="mt-3 grid gap-2">
        {parecidas.map((cancion) => (
          <li
            key={cancion.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-pauta bg-papel px-3 py-2"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-tinta">
                {cancion.titulo}
              </span>
              <span className="block truncate font-mono text-[0.75rem] text-tinta-suave">
                {cancion.artista}
              </span>
            </span>
            <button
              type="button"
              onClick={() => onElegir(cancion)}
              className="rounded-full border border-pauta-fuerte px-3 py-1 text-sm text-tinta transition-colors hover:border-tinta-tenue"
            >
              Aportar mi versión aquí
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Confirmación de que el aporte quedó registrado y en qué estado. */
function AporteRecibido({
  resultado,
  onAportarOtra,
}: {
  resultado: Resultado;
  onAportarOtra: () => void;
}) {
  return (
    <div className="py-6 sm:py-10">
      <h1 className="rotulo text-[clamp(2rem,8vw,3.25rem)] text-tinta">
        Gracias
      </h1>

      <div className="mt-5 rounded-xl border border-pauta bg-hoja px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="font-mono text-sm text-tinta">
            {resultado.cancion.titulo} · {resultado.cancion.artista}
          </span>
          <EtiquetaDeEstado estado={resultado.estado} />
        </div>
        <p className="mt-3 max-w-prose text-sm leading-relaxed text-tinta-suave">
          {resultado.estado === "pendiente"
            ? "Un administrador la revisa antes de que aparezca en el catálogo. Mientras tanto solo la ves tú, en Perfil › Mis aportes, y puedes abrirla cuando quieras."
            : "Ya está publicada: cualquiera puede encontrarla en el catálogo."}
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <BotonEnlace href={`/versiones/${resultado.versionId}`}>
          Ver la versión
        </BotonEnlace>
        <BotonEnlace
          href={`/canciones/${resultado.cancion.id}`}
          variante="secundario"
        >
          Ir a la canción
        </BotonEnlace>
        <Boton variante="discreto" type="button" onClick={onAportarOtra}>
          Aportar otra
        </Boton>
      </div>
    </div>
  );
}

function Ayuda() {
  return (
    <details className="mt-3 rounded-lg border border-pauta bg-hoja px-3 py-2">
      <summary className="cursor-pointer text-sm text-tinta-suave transition-colors hover:text-tinta">
        Cómo se escribe
      </summary>
      <div className="mt-2.5 grid gap-2.5 text-sm leading-relaxed text-tinta-suave">
        <p>
          El acorde va entre corchetes, pegado a la sílaba en la que entra:{" "}
          <code className="font-mono text-tinta">
            [C]Cuando salga el [G]sol
          </code>
        </p>
        <p>
          Las secciones van entre llaves, solas en su línea:{" "}
          <code className="font-mono text-tinta">
            {"{intro} {verso} {precoro} {coro} {puente} {interludio} {solo} {final}"}
          </code>
        </p>
        <p>
          PentCord transporta estos tipos de acorde, también con bajo (
          <code className="font-mono text-tinta">C/E</code>):{" "}
          <code className="font-mono text-tinta">
            {CALIDADES.map((c) => `C${SUFIJO_DE_CALIDAD[c]}`).join(" ")}
          </code>
          . Cualquier otro se guarda tal cual, pero se queda quieto al cambiar de
          tono.
        </p>
        <p>
          También puedes pegar un cifrado con los acordes encima de la letra, o
          un ChordPro con{" "}
          <code className="font-mono text-tinta">
            {"{title:} {artist:} {key:}"}
          </code>
          : rellenan el formulario.
        </p>
      </div>
    </details>
  );
}

function Contenedor({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 sm:pt-10">
      {children}
    </div>
  );
}
