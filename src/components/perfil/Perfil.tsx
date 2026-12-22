"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import Link from "next/link";
import type { Estado } from "@/generated/prisma/enums";
import { nombrarTonalidad } from "@/domain/musica";
import type { Tono } from "@/domain/musica";
import { mensajeDeError } from "@/lib/api/cliente";
import { LIMITE_FOTO, TIPOS_DE_FOTO } from "@/lib/foto";
import { useSesion } from "@/lib/sesion/SesionProvider";
import { Avatar } from "@/components/perfil/Avatar";
import { EtiquetaDeEstado } from "@/components/ui/EtiquetaDeEstado";
import { EstadoVacio } from "@/components/ui/EstadoVacio";
import { Aviso } from "@/components/ui/Aviso";
import { BotonEnlace } from "@/components/ui/Boton";
import { Confirmacion } from "@/components/ui/Confirmacion";

type Aporte = {
  id: number;
  tonoOriginal: Tono;
  menor: boolean;
  nota: string | null;
  estado: Estado;
  motivoRechazo: string | null;
  eliminacionSolicitadaEn: string | null;
  cancion: { titulo: string; artista: string };
};

/**
 * E.4 · Perfil (HU-12, HU-13, HU-14).
 *
 * Una regla de C.2 se decide aquí: el panel de administración **no** va en la
 * barra fija. Solo aparece dentro de Perfil, y solo si el rol es
 * `administrador`.
 */
export function Perfil() {
  const { usuario, esAdministrador, establecerUsuario, usarApi } = useSesion();

  if (!usuario) return null;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <h1 className="rotulo text-[clamp(2rem,8vw,3.25rem)] text-tinta">
        {usuario.username}
      </h1>

      <FotoDePerfil
        id={usuario.id}
        username={usuario.username}
        fotoActual={usuario.fotoPerfilUrl}
        onSubida={(url) => establecerUsuario({ ...usuario, fotoPerfilUrl: url })}
        subir={(cuerpoCrudo) =>
          usarApi<{ url: string }>("/usuarios/me/foto", {
            method: "POST",
            cuerpoCrudo,
          })
        }
      />

      <dl className="mt-6 grid gap-3 border-t border-pauta pt-5 text-sm">
        <div className="flex gap-3">
          <dt className="w-24 shrink-0 text-tinta-tenue">Correo</dt>
          <dd className="font-mono text-tinta">{usuario.email ?? "—"}</dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-24 shrink-0 text-tinta-tenue">Rol</dt>
          <dd className="font-mono text-tinta">{usuario.rol}</dd>
        </div>
      </dl>

      {esAdministrador ? (
        <div className="mt-6">
          <BotonEnlace href="/revision">Revisar aportes pendientes</BotonEnlace>
        </div>
      ) : null}

      <MisAportes />
    </div>
  );
}

function FotoDePerfil({
  id,
  username,
  fotoActual,
  onSubida,
  subir,
}: {
  id: number;
  username: string;
  fotoActual: string | null;
  onSubida: (url: string) => void;
  subir: (cuerpoCrudo: FormData) => Promise<{ url: string }>;
}) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function manejarArchivo(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!archivo) return;

    setError(null);

    if (!TIPOS_DE_FOTO.includes(archivo.type)) {
      setError("La foto debe ser JPG, PNG o WebP.");
      return;
    }
    if (archivo.size > LIMITE_FOTO) {
      setError("La imagen pesa más de 10 MB.");
      return;
    }

    setSubiendo(true);
    try {
      const formData = new FormData();
      formData.append("file", archivo);
      const { url } = await subir(formData);
      onSubida(url);
    } catch (causa) {
      setError(mensajeDeError(causa));
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <div className="mt-6 flex items-center gap-4">
      <Avatar id={id} username={username} fotoPerfilUrl={fotoActual} tamano="lg" />
      <div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-pauta-fuerte bg-hoja px-4 py-2 text-sm font-medium text-tinta transition-colors hover:border-tinta-tenue has-disabled:cursor-not-allowed has-disabled:opacity-50">
          {subiendo ? "Subiendo…" : "Cambiar foto"}
          <input
            type="file"
            accept={TIPOS_DE_FOTO.join(",")}
            className="hidden"
            onChange={manejarArchivo}
            disabled={subiendo}
          />
        </label>
        <p className="mt-1.5 text-xs text-tinta-tenue">JPG, PNG o WebP, hasta 10 MB.</p>
        {error ? <p className="mt-1 text-xs text-alerta">{error}</p> : null}
      </div>
    </div>
  );
}

function MisAportes() {
  const { usarApi, esAdministrador } = useSesion();
  const [aportes,setAportes] = useState<Aporte[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [objetivo, setObjetivo] = useState<Aporte | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorAlEliminar, setErrorAlEliminar] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;

    usarApi<Aporte[]>("/myContributions")
      .then((datos) => {
        if (vigente) setAportes(datos);
      })
      .catch((causa) => {
        if (vigente) setError(mensajeDeError(causa));
      });

    return () => {
      vigente = false;
    };
  }, [usarApi]);

  function pedirConfirmacion(aporte: Aporte | null) {
    setObjetivo(aporte);
    setErrorAlEliminar(null);
  }

  async function eliminar() {
    if (!objetivo) return;
    setEnviando(true);
    setErrorAlEliminar(null);
    try {
      await usarApi(`/versiones/${objetivo.id}`, { method: "DELETE" });
      // El administrador la elimina; a los demás solo se les anota la solicitud.
      setAportes((actual) =>
        esAdministrador
          ? (actual ?? []).filter((aporte) => aporte.id !== objetivo.id)
          : (actual ?? []).map((aporte) =>
              aporte.id === objetivo.id
                ? { ...aporte, eliminacionSolicitadaEn: new Date().toISOString() }
                : aporte,
            ),
      );
      setObjetivo(null);
    } catch (causa) {
      setErrorAlEliminar(mensajeDeError(causa));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="mt-8 border-t border-pauta pt-6">
      <h2 className="rotulo text-xl text-tinta">Mis aportes</h2>

      {error ? (
        <div className="mt-3">
          <Aviso tono="alerta">{error}</Aviso>
        </div>
      ) : null}

      {!error && aportes === null ? (
        <p className="mt-4 text-sm text-tinta-suave">Cargando…</p>
      ) : null}

      {aportes && aportes.length === 0 ? (
        <div className="mt-4">
          <EstadoVacio
            titulo="Todavía no has aportado nada"
            descripcion="Cuando aportes una canción o una versión, aparecerá aquí con su estado de revisión."
            accion={<BotonEnlace href="/aportar">Aportar una canción</BotonEnlace>}
          />
        </div>
      ) : null}

      {aportes && aportes.length > 0 ? (
        <ul className="mt-4 grid gap-2">
          {aportes.map((aporte) => (
            <li
              key={aporte.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-pauta bg-hoja px-4 py-3.5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-acorde-borde bg-acorde-suave">
                <span className="rotulo text-base text-acorde">
                  {nombrarTonalidad(aporte.tonoOriginal, aporte.menor)}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-tinta">
                  {aporte.cancion.titulo}
                </span>
                <span className="block truncate font-mono text-[0.8125rem] text-tinta-suave">
                  {aporte.cancion.artista}
                  {aporte.nota ? ` · ${aporte.nota}` : null}
                </span>
              </span>
              <EtiquetaDeEstado estado={aporte.estado} />
              <Link
                href={`/versiones/${aporte.id}`}
                className="rounded-full px-3 py-1.5 text-sm font-medium text-tinta-suave transition-colors hover:bg-hoja-alta hover:text-tinta"
              >
                Ver
              </Link>
              {aporte.eliminacionSolicitadaEn ? (
                <EtiquetaDeEstado estado="pendienteEliminacion" />
              ) : null}
              {esAdministrador || !aporte.eliminacionSolicitadaEn ? (
                <button
                  type="button"
                  onClick={() => pedirConfirmacion(aporte)}
                  className="rounded-full px-3 py-1.5 font-mono text-[0.75rem] text-tinta-tenue transition-colors hover:bg-alerta-suave hover:text-alerta"
                >
                  {esAdministrador ? "eliminar" : "pedir eliminación"}
                </button>
              ) : null}

              {aporte.estado === "rechazada" ? (
                <div className="flex basis-full flex-wrap items-center justify-between gap-3 border-t border-pauta pt-3">
                  <p className="min-w-0 flex-1 text-sm leading-relaxed whitespace-pre-line text-tinta-suave">
                    {aporte.motivoRechazo
                      ? `Motivo: ${aporte.motivoRechazo}`
                      : "Quien la revisó no dejó un motivo."}
                  </p>
                  <BotonEnlace
                    href={`/aportar?corregir=${aporte.id}`}
                    variante="secundario"
                    tamano="compacto"
                  >
                    Corregir y reenviar
                  </BotonEnlace>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <Confirmacion
        abierta={objetivo !== null}
        titulo={
          esAdministrador
            ? "¿Eliminar esta versión?"
            : "¿Pedir que se elimine esta versión?"
        }
        descripcion={
          esAdministrador
            ? "Desaparece del catálogo, de tus aportes y de los favoritos de quien la hubiera guardado. No se puede deshacer."
            : "Lo decide un administrador; mientras tanto sigue como está. Si la elimina, no se puede deshacer."
        }
        textoConfirmar={esAdministrador ? "Eliminar" : "Pedir"}
        peligro
        confirmando={enviando}
        error={errorAlEliminar}
        onConfirmar={() => void eliminar()}
        onCancelar={() => pedirConfirmacion(null)}
      />
    </section>
  );
}
