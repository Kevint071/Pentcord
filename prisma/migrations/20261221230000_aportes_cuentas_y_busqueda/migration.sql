-- AlterTable
ALTER TABLE "users" ADD COLUMN     "version_sesion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "canciones" ADD COLUMN     "busqueda" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "versiones" ADD COLUMN     "menor" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "motivo_rechazo" VARCHAR(500),
ADD COLUMN     "nota" VARCHAR(60),
ADD COLUMN     "eliminacion_solicitada_en" TIMESTAMP(3);

-- Rellena la búsqueda de las canciones que ya existen. Hace lo mismo que
-- `normalizarBusqueda` (src/lib/normalizarBusqueda.ts).
UPDATE "canciones"
SET "busqueda" = regexp_replace(
  normalize(lower("titulo" || ' ' || "artista"), NFD),
  '[\u0300-\u036f]', '', 'g'
);

-- La solicitud de eliminación ya no es un estado (RN-019). Las que estaban
-- esperando siguen como solicitudes. No se guardó su estado anterior y ninguna
-- era pública, así que vuelven a pendiente.
UPDATE "versiones"
SET "estado" = 'pendiente', "eliminacion_solicitada_en" = CURRENT_TIMESTAMP
WHERE "estado" = 'pendienteEliminacion' AND "eliminado_en" IS NULL;

-- CreateIndex
-- Falla si dos cuentas comparten google_id. Para comprobarlo antes:
--   SELECT google_id FROM users GROUP BY google_id HAVING count(google_id) > 1;
CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");

-- CreateIndex
CREATE INDEX "canciones_titulo_artista_idx" ON "canciones"("titulo", "artista");

-- CreateIndex
CREATE INDEX "versiones_cancion_id_idx" ON "versiones"("cancion_id");

-- CreateIndex
CREATE INDEX "versiones_autor_id_idx" ON "versiones"("autor_id");

-- CreateIndex
CREATE INDEX "versiones_estado_idx" ON "versiones"("estado");
