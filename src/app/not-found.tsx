import type { Metadata } from "next";
import { BotonEnlace } from "@/components/ui/Boton";
import { EstadoVacio } from "@/components/ui/EstadoVacio";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-8 sm:px-6 sm:pt-12">
      <EstadoVacio
        titulo="Esta página no existe"
        descripcion="Puede que el enlace esté mal escrito o que la página ya no esté."
        accion={<BotonEnlace href="/buscar">Buscar canciones</BotonEnlace>}
      />
    </div>
  );
}
