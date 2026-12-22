import { Visor } from "@/components/visor/Visor";
import { metadatosDeCancion } from "@/lib/metadatosDeCancion";

export async function generateMetadata(props: PageProps<"/versiones/[id]">) {
  return metadatosDeCancion((await props.params).id, "id", "Versión");
}

export default async function Page(props: PageProps<"/versiones/[id]">) {
  const { id } = await props.params;
  // `key`: cada versión empieza con su propio tono y sin el modo para tocar.
  return <Visor key={id} versionId={id} />;
}
