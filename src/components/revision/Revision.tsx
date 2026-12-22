"use client";

import { useEffect, useMemo, useState } from "react";
import {
  nombrarTonalidad,
  parsearChordPro,
  renderizar,
} from "@/domain/musica";
import type { Tono } from "@/domain/musica";
import type { Estado } from "@/generated/prisma/enums";
import { Cifrado } from "@/components/visor/Cifrado";
import { Aviso } from "@/components/ui/Aviso";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { Confirmacion } from "@/components/ui/Confirmacion";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { EtiquetaDeEstado } from "@/components/ui/EtiquetaDeEstado";
import { ErrorDeApi, mensajeDeError } from "@/lib/api/cliente";
import { useSesion } from "@/lib/sesion/SesionProvider";

/**
 * E.5 · Revisión de aportes (HU-11), solo para administradores.
 *
 * La API ya comprueba el rol en cada llamada; aquí solo se evita enseñar una
 * pantalla que no iba a funcionar.
 */

type Pendiente = {
  id: number;
  tonoOriginal: Tono;
  menor: boolean;
  nota: string | null;
  creadoEn: string;
  autor: { username: string };
  cancion: { titulo: string; artista: string };
  estado: Estado;
  eliminacionSolicitadaEn: string | null;
};

type Decision = "verificada" | "rechazada";

const FECHA = new Intl.DateTimeFormat("es", {
  year: "numeric",
  month: "short",
  day: "numeric",
});

export function Revision() {
  const { esAdministrador, usarApi } = useSesion();
  const [pendientes, setPendientes] = useState<Pendiente[] | null>(null);
  const [abierta, setAbierta] = useState<Pendiente | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    if (!esAdministrador) return;
    let vigente = true;

    usarApi<Pendiente[]>("/versiones/pendientes")
      .then((datos) => {
        if (vigente) setPendientes(datos);
      })
      .catch((causa) => {
        if (vigente) setError(mensajeDeError(causa));
      });

    return () => {
      vigente = false;
    };
  }, [esAdministrador, usarApi]);

  if (!esAdministrador) {
    return (
      <Contenedor>
        <EstadoVacio
          titulo="Solo para administradores"
          descripcion="Aquí se revisan los aportes antes de publicarlos."
          accion={<BotonEnlace href="/buscar">Buscar canciones</BotonEnlace>}
        />
      </Contenedor>
    );
  }

  if (abierta) {
    return (
      <Contenedor>
        <VersionPendiente
          pendiente={abierta}
          onVolver={() => setAbierta(null)}
          onResuelta={(texto, sigue) => {
            setPendientes((actual) =>
              (actual ?? []).flatMap((otra) =>
                otra.id !== abierta.id ? [otra] : sigue ? [sigue] : [],
              ),
            );
            setMensaje(texto);
            setAbierta(null);
          }}
        />
      </Contenedor>
    );
  }

  return (
    <Contenedor>
      <h1 className="rotulo text-[clamp(2rem,8vw,3.25rem)] text-tinta">
        Revisión
      </h1>
      <p className="mt-3 max-w-prose text-sm leading-relaxed text-tinta-suave">
        Los aportes que esperan aprobación y las eliminaciones solicitadas, del
        más antiguo al más nuevo.
      </p>

      <div className="mt-6 grid gap-3">
        <div aria-live="polite">{mensaje ? <Aviso>{mensaje}</Aviso> : null}</div>
        {error ? <Aviso tono="alerta">{error}</Aviso> : null}

        {!error && pendientes === null ? (
          <p className="py-16 text-center text-sm text-tinta-suave">Cargando…</p>
        ) : null}

        {pendientes?.length === 0 ? (
          <EstadoVacio
            titulo="Todo revisado"
            descripcion="No hay ningún aporte esperando."
          />
        ) : null}

        <ul className="grid gap-2">
          {pendientes?.map((pendiente) => (
            <li key={pendiente.id}>
              <button
                type="button"
                onClick={() => {
                  setMensaje(null);
                  setAbierta(pendiente);
                }}
                className="flex w-full items-center gap-4 rounded-xl border border-pauta bg-hoja px-4 py-3.5 text-left transition-colors hover:border-acorde-borde hover:bg-hoja-alta"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-lg border border-acorde-borde bg-acorde-suave">
                  <span className="rotulo text-xl text-acorde">
                    {nombrarTonalidad(pendiente.tonoOriginal, pendiente.menor)}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-tinta">
                    {pendiente.cancion.titulo} · {pendiente.cancion.artista}
                  </span>
                  <span className="mt-0.5 block truncate font-mono text-[0.8125rem] text-tinta-suave">
                    {pendiente.autor.username} ·{" "}
                    {FECHA.format(new Date(pendiente.creadoEn))}
                    {pendiente.nota ? ` · ${pendiente.nota}` : null}
                  </span>
                </span>
                {pendiente.eliminacionSolicitadaEn ? (
                  <EtiquetaDeEstado estado="pendienteEliminacion" />
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Contenedor>
  );
}

function VersionPendiente({
  pendiente,
  onVolver,
  onResuelta,
}: {
  pendiente: Pendiente;
  onVolver: () => void;
  /** `sigue` es la versión cuando todavía le queda algo por decidir. */
  onResuelta: (mensaje: string, sigue?: Pendiente) => void;
}) {
  const { usarApi } = useSesion();
  const { id, tonoOriginal, menor, cancion } = pendiente;
  const pideEliminar = pendiente.eliminacionSolicitadaEn !== null;
  const [contenido, setContenido] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [motivo, setMotivo] = useState("");

  useEffect(() => {
    let vigente = true;
    usarApi<{ data: { contenidoChordpro: string } }>(`/versiones/${id}`)
      .then(({ data }) => {
        if (vigente) setContenido(data.contenidoChordpro);
      })
      .catch((causa) => {
        if (vigente) setError(mensajeDeError(causa));
      });
    return () => {
      vigente = false;
    };
  }, [id, usarApi]);

  const cifrado = useMemo(
    () =>
      contenido === null
        ? null
        : renderizar(parsearChordPro(contenido), {
            tonoOriginal,
            tono: tonoOriginal,
            modo: "notas",
            menor,
          }),
    [contenido, tonoOriginal, menor],
  );

  function decidir(estado: Decision) {
    return enviar(
      "revision",
      { estado, ...(estado === "rechazada" ? { motivo } : {}) },
      estado === "verificada"
        ? `«${cancion.titulo}» ya está en el catálogo.`
        : `Rechazaste «${cancion.titulo}».`,
    );
  }

  function resolverEliminacion(eliminar: boolean) {
    return enviar(
      "eliminacion",
      { eliminar },
      eliminar
        ? `Eliminaste «${cancion.titulo}».`
        : `«${cancion.titulo}» se conserva.`,
      // Si se conserva y nadie la había revisado, sigue en la cola.
      !eliminar && pendiente.estado === "pendiente"
        ? { ...pendiente, eliminacionSolicitadaEn: null }
        : undefined,
    );
  }

  async function enviar(
    accion: "revision" | "eliminacion",
    cuerpo: object,
    mensaje: string,
    sigue?: Pendiente,
  ) {
    setEnviando(true);
    setError(null);
    try {
      await usarApi(`/versiones/${id}/${accion}`, { method: "PATCH", cuerpo });
      onResuelta(mensaje, sigue);
    } catch (causa) {
      // Otro administrador llegó antes, o su autor la eliminó: ya no está aquí.
      if (
        causa instanceof ErrorDeApi &&
        (causa.code === "CONFLICT" || causa.code === "NOT_FOUND")
      ) {
        onResuelta(causa.message);
        return;
      }
      setError(mensajeDeError(causa));
      setEnviando(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={onVolver}
        className="inline-flex items-center gap-1.5 text-sm text-tinta-suave transition-colors hover:text-tinta"
      >
        <span aria-hidden="true">←</span> Pendientes
      </button>

      <h1 className="rotulo mt-4 text-[clamp(2rem,8vw,3.25rem)] text-tinta">
        {cancion.titulo}
      </h1>
      <p className="mt-1 font-mono text-sm text-tinta-suave">
        {cancion.artista} · tono original {nombrarTonalidad(tonoOriginal, menor)} ·
        aportada por {pendiente.autor.username}
      </p>

      {pideEliminar ? (
        <div className="mt-4">
          <Aviso>{pendiente.autor.username} pide eliminar esta versión.</Aviso>
        </div>
      ) : null}

      {error && !confirmando ? (
        <div className="mt-4">
          <Aviso tono="alerta">{error}</Aviso>
        </div>
      ) : null}

      <article className="mt-6 rounded-xl border border-pauta bg-hoja px-4 py-4 sm:px-5">
        {cifrado ? (
          <Cifrado cifrado={cifrado} />
        ) : (
          <p className="text-sm text-tinta-suave">
            {error ? "No se pudo abrir la versión." : "Cargando…"}
          </p>
        )}
      </article>

      <div className="mt-5 flex flex-wrap gap-2">
        <Boton
          type="button"
          disabled={!cifrado || enviando}
          onClick={() => {
            if (!pideEliminar) return void decidir("verificada");
            setError(null);
            setConfirmando(true);
          }}
        >
          {pideEliminar ? "Eliminar" : "Aprobar"}
        </Boton>
        <Boton
          type="button"
          variante="secundario"
          disabled={!cifrado || enviando}
          onClick={() => {
            if (pideEliminar) return void resolverEliminacion(false);
            setError(null);
            setConfirmando(true);
          }}
        >
          {pideEliminar ? "Conservar" : "Rechazar"}
        </Boton>
      </div>

      <Confirmacion
        abierta={confirmando}
        titulo={pideEliminar ? "¿Eliminar esta versión?" : "¿Rechazar este aporte?"}
        descripcion={
          pideEliminar ? (
            "Desaparece del catálogo y de los favoritos de quien la hubiera guardado. No se puede deshacer."
          ) : (
            <>
              <label htmlFor="motivo">
                Cuéntale a quien lo aportó qué tiene que corregir (opcional).
              </label>
              <textarea
                id="motivo"
                value={motivo}
                onChange={(evento) => setMotivo(evento.target.value)}
                rows={4}
                maxLength={500}
                className="mt-2 w-full resize-y rounded-lg border border-pauta-fuerte bg-hoja-alta px-3 py-2 text-sm text-tinta outline-none focus:border-acorde"
              />
            </>
          )
        }
        textoConfirmar={pideEliminar ? "Eliminar" : "Rechazar"}
        peligro
        confirmando={enviando}
        error={error}
        onConfirmar={() =>
          void (pideEliminar ? resolverEliminacion(true) : decidir("rechazada"))
        }
        onCancelar={() => setConfirmando(false)}
      />
    </>
  );
}

function Contenedor({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      {children}
    </div>
  );
}
