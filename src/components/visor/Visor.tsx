"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import type { Estado } from "@/generated/prisma/enums";
import {
  alteracionInicial,
  esTono,
  nombrarTonalidad,
  parsearChordPro,
  renderizar,
} from "@/domain/musica";
import type { Alteracion, ModoDeAcordes, Tono } from "@/domain/musica";
import { Cifrado, contarNoReconocidos } from "./Cifrado";
import { SelectorDeTono, etiquetaDeDistancia } from "./SelectorDeTono";
import {
  Ajuste,
  useDesplazamiento,
  useNivel,
  usePantallaEncendida,
} from "./tocar";
import { EnlaceABuscar } from "@/components/buscador/EnlaceABuscar";
import { BotonDeFavorito } from "@/components/favoritos/BotonDeFavorito";
import { ErrorDeApi, mensajeDeError, pedirApi } from "@/lib/api/cliente";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { Aviso } from "@/components/ui/Aviso";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { Conmutador } from "@/components/ui/Conmutador";
import { recordado, recordar } from "@/lib/recuerdo";

/**
 * D.3 · Visor de versión (HU-04, HU-05, HU-06).
 *
 * Lee la versión real de `GET /versiones/{id}` y la pasa por el dominio
 * musical (Bloque A): `parsearChordPro` interpreta el ChordPro guardado y
 * `renderizar` lo transporta y convierte a grados, ya con la ortografía que
 * corresponde a cada tonalidad. El selector de tono y el conmutador
 * notas/grados solo cambian qué se le pide a `renderizar`; no hay red de por
 * medio (HU-05), es el mismo recálculo local que usaba la maqueta.
 *
 * Lo que la pantalla ya cumple:
 * - Nunca enseña ChordPro crudo; pinta segmentos posicionados (RN-009b).
 * - El cambio de tono es un recálculo local, sin red (HU-05).
 * - Notas ↔ grados es relativo al tono que está en pantalla (RN-004).
 * - Un acorde no reconocido se marca en su sitio sin romper el resto (RN-005).
 * - «Tocar» quita todo menos la canción y la baja sola. El tono de cada versión,
 *   el signo, la velocidad y el tamaño de letra se recuerdan en el navegador.
 */

type VersionDelVisor = {
  id: number;
  autorId: number;
  estado: Estado;
  tonoOriginal: Tono;
  menor: boolean;
  nota: string | null;
  contenidoChordpro: string;
  cancion: { id: number; titulo: string; artista: string };
};

const VELOCIDADES = [1, 10] as const;
const TAMANOS = [70, 200] as const;
const CLAVE_DE_SIGNO = "pentcord:alteracion";

const claveDeTono = (versionId: string) => `pentcord:tono:${versionId}`;

export function Visor({ versionId }: { versionId: string }) {
  const [version, setVersion] = useState<VersionDelVisor | null>(null);
  const [tono, setTono] = useState<Tono | null>(null);
  const [modo, setModo] = useState<ModoDeAcordes>("notas");
  const [error, setError] = useState<string | null>(null);
  const [noExiste, setNoExiste] = useState(false);

  // `null` mientras nadie elija: manda lo que pida el tono.
  const [signoElegido, setSignoElegido] = useState<Alteracion | null>(() => {
    const guardado = recordado(CLAVE_DE_SIGNO);
    return guardado === "#" || guardado === "b" ? guardado : null;
  });
  const [tamano, setTamano] = useNivel("pentcord:tamano", 100, TAMANOS);
  const [velocidad, setVelocidad] = useNivel("pentcord:velocidad", 3, VELOCIDADES);
  const [tocando, setTocando] = useState(false);
  const [bajando, setBajando] = useState(false);

  const detener = useCallback(() => setBajando(false), []);
  useDesplazamiento(tocando && bajando, velocidad, detener);
  usePantallaEncendida();

  useEffect(() => {
    if (!tocando) return;
    const raiz = document.documentElement;
    raiz.toggleAttribute("data-tocando", true);
    window.scrollTo(0, 0);

    function alPulsar(evento: KeyboardEvent) {
      if (evento.key === "Escape") setTocando(false);
    }
    window.addEventListener("keydown", alPulsar);
    return () => {
      raiz.toggleAttribute("data-tocando", false);
      window.removeEventListener("keydown", alPulsar);
    };
  }, [tocando]);

  useEffect(() => {
    let vigente = true;

    pedirApi<{ data: VersionDelVisor }>(`/versiones/${versionId}`)
      .then((respuesta) => {
        if (!vigente) return;
        setVersion(respuesta.data);
        const guardado = recordado(claveDeTono(versionId));
        setTono(
          guardado && esTono(guardado) ? guardado : respuesta.data.tonoOriginal,
        );
      })
      .catch((causa) => {
        if (!vigente) return;
        if (causa instanceof ErrorDeApi && causa.code === "NOT_FOUND") {
          setNoExiste(true);
          return;
        }
        setError(mensajeDeError(causa));
      });

    return () => {
      vigente = false;
    };
  }, [versionId]);

  const documento = useMemo(
    () => (version ? parsearChordPro(version.contenidoChordpro) : null),
    [version],
  );

  const tonoOriginal = version?.tonoOriginal ?? null;
  const menor = version?.menor ?? false;
  const alteracion =
    signoElegido ?? (tono ? alteracionInicial(tono, menor, modo) : "#");

  const cifrado = useMemo(() => {
    if (!documento || !tonoOriginal || !tono) return null;
    return renderizar(documento, { tonoOriginal, tono, modo, menor, alteracion });
  }, [documento, tonoOriginal, tono, modo, menor, alteracion]);

  const noReconocidos = useMemo(
    () => (cifrado ? contarNoReconocidos(cifrado) : 0),
    [cifrado],
  );

  if (noExiste) {
    return (
      <Contenedor>
        <EstadoVacio
          titulo="Esta versión no está"
          descripcion="Puede que se haya retirado del catálogo o que el enlace esté mal."
          accion={<BotonEnlace href="/buscar">Volver a buscar</BotonEnlace>}
        />
      </Contenedor>
    );
  }

  if (error) {
    return (
      <Contenedor>
        <Aviso tono="alerta">{error}</Aviso>
      </Contenedor>
    );
  }

  if (!version || !tono || !tonoOriginal || !cifrado) {
    return (
      <Contenedor>
        <p className="py-16 text-center text-sm text-tinta-suave">
          Cargando…
        </p>
      </Contenedor>
    );
  }

  const transportada = tono !== tonoOriginal;
  const nombreDelOriginal = nombrarTonalidad(tonoOriginal, menor);

  function cambiarTono(siguiente: Tono) {
    setTono(siguiente);
    recordar(
      claveDeTono(versionId),
      siguiente === tonoOriginal ? null : siguiente,
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
      <div className="pt-6 sm:pt-10">
        <div className="oculto-al-tocar">
          <EnlaceABuscar />
        </div>

        <header className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="rotulo text-[clamp(2rem,8vw,3.25rem)] text-tinta">
              {version.cancion.titulo}
            </h1>
            <p className="mt-1 font-mono text-sm text-tinta-suave">
              {version.cancion.artista} · tono original {nombreDelOriginal}
            </p>
            {version.nota ? (
              <p className="mt-1 text-sm text-tinta-suave">{version.nota}</p>
            ) : null}
            <Link
              href={`/canciones/${version.cancion.id}`}
              className="oculto-al-tocar mt-2 inline-block text-sm text-tinta-suave underline underline-offset-4 transition-colors hover:text-tinta"
            >
              Ver todas sus versiones
            </Link>
          </div>
          <div className="oculto-al-tocar">
            <BotonDeFavorito versionId={version.id} />
          </div>
        </header>
      </div>

      {/* Consola de lectura. Se queda pegada bajo el encabezado para poder
          cambiar de tono a mitad de canción sin volver arriba. El alto lo publica
          `Encabezado`, porque en móvil cambia con la sesión. */}
      <div className="oculto-al-tocar sticky top-[var(--alto-encabezado,3.5rem)] z-20 -mx-4 mt-5 border-y border-pauta bg-papel/95 px-4 py-3 backdrop-blur-sm sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <span
            aria-live="polite"
            className={`font-mono text-[0.8125rem] ${
              transportada ? "text-acorde" : "text-tinta-suave"
            }`}
          >
            {etiquetaDeDistancia(tonoOriginal, tono)}
          </span>
          {transportada ? (
            <button
              type="button"
              onClick={() => cambiarTono(tonoOriginal)}
              className="rounded-full border border-pauta-fuerte px-2.5 py-0.5 font-mono text-[0.6875rem] text-tinta-suave transition-colors hover:border-tinta-tenue hover:text-tinta"
            >
              volver a {nombreDelOriginal}
            </button>
          ) : null}
        </div>

        <div className="mt-2">
          <SelectorDeTono
            tonoActivo={tono}
            tonoOriginal={tonoOriginal}
            onCambiar={cambiarTono}
            alteracion={alteracion}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Conmutador
            etiqueta="Mostrar los acordes como"
            opciones={[
              { valor: "notas", etiqueta: "Notas" },
              { valor: "grados", etiqueta: "Grados" },
            ]}
            valor={modo}
            onCambiar={setModo}
          />
          <Conmutador<Alteracion>
            etiqueta="Escribir las alteraciones con"
            opciones={[
              { valor: "#", etiqueta: "♯", nombre: "Sostenidos" },
              { valor: "b", etiqueta: "♭", nombre: "Bemoles" },
            ]}
            valor={alteracion}
            onCambiar={(signo) => {
              setSignoElegido(signo);
              recordar(CLAVE_DE_SIGNO, signo);
            }}
          />
          <Ajuste
            etiqueta="Tamaño de letra"
            signo="Aa"
            valor={tamano}
            paso={10}
            limites={TAMANOS}
            onCambiar={setTamano}
          />
          <Boton
            type="button"
            onClick={() => {
              setTocando(true);
              setBajando(true);
            }}
          >
            Tocar
          </Boton>
        </div>
      </div>

      {noReconocidos > 0 ? (
        <p className="oculto-al-tocar mt-4 flex items-start gap-2 text-sm leading-relaxed text-alerta">
          <svg
            viewBox="0 0 24 24"
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          >
            <path
              d="M12 8v5M12 16.2v.1M12 3.5 21 19H3z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>
            {noReconocidos === 1
              ? "Un acorde no está entre los tipos que PentCord reconoce"
              : `${noReconocidos} acordes no están entre los tipos que PentCord reconoce`}
            . Se muestran tal y como los escribió quien aportó la versión, y no
            cambian al transportar.
          </span>
        </p>
      ) : null}

      <article
        className={`mt-6 ${tocando ? "pb-24" : "pb-10"}`}
        style={{ "--escala-cifrado": tamano / 100 } as CSSProperties}
      >
        <Cifrado cifrado={cifrado} />
      </article>

      {tocando ? (
        <div
          role="toolbar"
          aria-label="Modo para tocar"
          className="fixed inset-x-0 bottom-3 z-40 mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-1.5 rounded-3xl border border-pauta bg-papel/90 p-1.5 shadow-hoja backdrop-blur-sm"
        >
          <Boton type="button" onClick={() => setBajando((baja) => !baja)}>
            {bajando ? "Pausar" : "Seguir"}
          </Boton>
          <Ajuste
            etiqueta="Velocidad"
            signo={`×${velocidad}`}
            valor={velocidad}
            limites={VELOCIDADES}
            onCambiar={setVelocidad}
          />
          <Boton
            type="button"
            variante="discreto"
            onClick={() => setTocando(false)}
          >
            Salir
          </Boton>
        </div>
      ) : null}
    </div>
  );
}

function Contenedor({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-6 sm:px-6 sm:pt-10">
      {children}
    </div>
  );
}
