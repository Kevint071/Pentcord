"use client";

/** Dos opciones excluyentes en una píldora: notas ↔ grados, ♯ ↔ ♭, mayor ↔ menor. */
export function Conmutador<T extends string>({
  etiqueta,
  opciones,
  valor,
  onCambiar,
}: {
  /** Qué se está eligiendo, para el lector de pantalla. */
  etiqueta: string;
  opciones: readonly [Opcion<T>, Opcion<T>];
  valor: T;
  onCambiar: (valor: T) => void;
}) {
  const otra = opciones.find((opcion) => opcion.valor !== valor)!;

  return (
    <div
      role="radiogroup"
      aria-label={etiqueta}
      className="inline-flex rounded-full border border-pauta-fuerte bg-hoja p-0.5"
    >
      {opciones.map((opcion) => {
        const activo = valor === opcion.valor;
        return (
          <button
            key={opcion.valor}
            type="button"
            role="radio"
            aria-checked={activo}
            aria-label={opcion.nombre}
            tabIndex={activo ? 0 : -1}
            onClick={() => onCambiar(opcion.valor)}
            onKeyDown={(evento) => {
              if (["ArrowLeft", "ArrowRight"].includes(evento.key)) {
                evento.preventDefault();
                onCambiar(otra.valor);
              }
            }}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              activo
                ? "bg-tinta text-papel"
                : "text-tinta-suave hover:text-tinta"
            }`}
          >
            {opcion.etiqueta}
          </button>
        );
      })}
    </div>
  );
}

type Opcion<T> = {
  valor: T;
  etiqueta: string;
  /** Cómo se dice, si la etiqueta es un signo. */
  nombre?: string;
};
