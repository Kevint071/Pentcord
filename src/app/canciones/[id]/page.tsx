import { DetalleDeCancion } from "@/components/cancion/DetalleDeCancion";
import { metadatosDeCancion } from "@/lib/metadatosDeCancion";

export async function generateMetadata(props: PageProps<"/canciones/[id]">) {
  return metadatosDeCancion((await props.params).id, "cancionId", "Canción");
}

export default async function Page(props: PageProps<"/canciones/[id]">) {
  const { id } = await props.params;
  return <DetalleDeCancion id={id} />;
}
