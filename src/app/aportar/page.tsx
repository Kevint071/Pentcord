import type { Metadata } from "next";
import { ExigeSesion } from "@/components/ui/ExigeSesion";
import { Aportar } from "@/components/aportar/Aportar";

export const metadata: Metadata = { title: "Aportar" };

function leerId(valor: string | string[] | undefined) {
  const id = Number(Array.isArray(valor) ? valor[0] : valor);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * E.3 · Aportar (HU-08, HU-09, HU-10).
 *
 * `?cancion=<id>` aporta una versión a esa canción y `?corregir=<id>` parte de
 * una versión propia rechazada; sin nada se aporta una canción nueva. Se lee
 * aquí, en el servidor, y no con `useSearchParams`, para que el componente no
 * necesite ir detrás de un límite de Suspense.
 */
export default async function Page(props: PageProps<"/aportar">) {
  const parametros = await props.searchParams;
  const cancionId = leerId(parametros.cancion);
  const corregirId = leerId(parametros.corregir);

  return (
    <ExigeSesion>
      {/* `key`: pasar de un destino a otro empieza un formulario distinto. */}
      <Aportar
        key={`${cancionId}-${corregirId}`}
        cancionId={cancionId}
        corregirId={corregirId}
      />
    </ExigeSesion>
  );
}
