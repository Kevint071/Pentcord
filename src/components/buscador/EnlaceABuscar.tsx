"use client";

import { useState } from "react";
import Link from "next/link";
import { recordado } from "@/lib/recuerdo";

/** Dónde deja `Buscador` su última búsqueda, con filtros y página. */
export const CLAVE_DE_BUSQUEDA = "pentcord:busqueda";

/** «← Buscar», de vuelta a la búsqueda y la página en que se estaba. */
export function EnlaceABuscar() {
  const [busqueda] = useState(() =>
    recordado(CLAVE_DE_BUSQUEDA, "sessionStorage"),
  );

  return (
    <Link
      href={busqueda ? `/buscar?${busqueda}` : "/buscar"}
      className="inline-flex items-center gap-1.5 text-sm text-tinta-suave transition-colors hover:text-tinta"
    >
      <span aria-hidden="true">←</span> Buscar
    </Link>
  );
}
