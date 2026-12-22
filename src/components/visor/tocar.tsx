"use client";

import { useEffect, useState } from "react";
import { recordado, recordar } from "@/lib/recuerdo";

/** Todo lo que hace falta para tocar leyendo la pantalla, sin tocarla. */

/** Un número recordado en el navegador, siempre dentro de sus límites. */
export function useNivel(
  clave: string,
  inicial: number,
  [minimo, maximo]: readonly [number, number],
) {
  const [nivel, setNivel] = useState(() => {
    const guardado = Number(recordado(clave) ?? NaN);
    return guardado >= minimo && guardado <= maximo ? guardado : inicial;
  });

  function cambiar(siguiente: number) {
    const valor = Math.min(Math.max(siguiente, minimo), maximo);
    setNivel(valor);
    recordar(clave, String(valor));
  }

  return [nivel, cambiar] as const;
}

/** Píxeles por segundo de cada punto de velocidad. */
const PIXELES_POR_NIVEL = 4;

/** Baja la página sola mientras `activo`, y avisa al llegar al final. */
export function useDesplazamiento(
  activo: boolean,
  velocidad: number,
  alLlegarAlFinal: () => void,
) {
  useEffect(() => {
    if (!activo) return;

    let marco = 0;
    let anterior: number | null = null;
    // A estas velocidades cada fotograma avanza menos de un píxel: se acumula.
    let pendiente = 0;

    function paso(ahora: number) {
      const { scrollHeight } = document.documentElement;
      if (window.scrollY + window.innerHeight >= scrollHeight - 2) {
        alLlegarAlFinal();
        return;
      }

      // Con tope, para no dar un salto al volver de otra pestaña.
      const transcurrido = Math.min(ahora - (anterior ?? ahora), 100);
      anterior = ahora;
      pendiente += (transcurrido / 1000) * velocidad * PIXELES_POR_NIVEL;

      const pixeles = Math.floor(pendiente);
      if (pixeles > 0) {
        window.scrollBy(0, pixeles);
        pendiente -= pixeles;
      }
      marco = requestAnimationFrame(paso);
    }

    marco = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(marco);
  }, [activo, velocidad, alLlegarAlFinal]);
}

/** Impide que la pantalla se apague. Donde no se puede, no hace nada. */
export function usePantallaEncendida() {
  useEffect(() => {
    let vigente = true;
    let bloqueo: WakeLockSentinel | null = null;

    async function pedir() {
      if (document.visibilityState !== "visible") return;
      try {
        const nuevo = await navigator.wakeLock.request("screen");
        if (vigente) bloqueo = nuevo;
        else void nuevo.release();
      } catch {
        // Navegador sin Wake Lock, o batería baja.
      }
    }

    void pedir();
    // El navegador lo suelta al cambiar de pestaña: hay que volver a pedirlo.
    document.addEventListener("visibilitychange", pedir);
    return () => {
      vigente = false;
      document.removeEventListener("visibilitychange", pedir);
      void bloqueo?.release();
    };
  }, []);
}

/** Un número con sus botones de menos y más. */
export function Ajuste({
  etiqueta,
  signo,
  valor,
  paso = 1,
  limites: [minimo, maximo],
  onCambiar,
}: {
  etiqueta: string;
  /** Lo que se ve entre los botones, mejor que el número a secas. */
  signo: string;
  valor: number;
  paso?: number;
  limites: readonly [number, number];
  onCambiar: (valor: number) => void;
}) {
  const boton =
    "grid size-9 place-items-center rounded-full text-lg text-tinta transition-colors enabled:hover:bg-hoja-alta disabled:opacity-40";

  return (
    <div
      role="group"
      aria-label={etiqueta}
      className="inline-flex items-center rounded-full border border-pauta-fuerte bg-hoja"
    >
      <button
        type="button"
        aria-label={`${etiqueta}: menos`}
        disabled={valor <= minimo}
        onClick={() => onCambiar(valor - paso)}
        className={boton}
      >
        −
      </button>
      <span className="min-w-8 text-center font-mono text-[0.8125rem] text-tinta-suave">
        {signo}
      </span>
      <button
        type="button"
        aria-label={`${etiqueta}: más`}
        disabled={valor >= maximo}
        onClick={() => onCambiar(valor + paso)}
        className={boton}
      >
        +
      </button>
    </div>
  );
}
