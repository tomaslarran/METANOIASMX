-- Remitos (Inventario → 🚚 Remitos) — 11 Dic 2026
-- Constancia de entrega, recepción o préstamo de equipos e insumos, numerada por sociedad (R-0001-00000001).
-- Documento interno «X — no válido como factura» (no es un remito R con CAI de ARCA).
-- Los ítems pueden estar vinculados a un ítem de inventario: al emitir, una entrega o un préstamo
-- descuentan stock y una recepción lo suma; anular o registrar la devolución lo revierte.

BEGIN;

CREATE TABLE IF NOT EXISTS remitos (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  sociedad text NOT NULL CHECK (sociedad IN ('SUDES','POINTERS')),
  numero text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('entrega','recepcion','prestamo')),
  fecha date NOT NULL DEFAULT current_date,
  contraparte_nombre text NOT NULL,
  contraparte_cuit text,
  contraparte_domicilio text,
  lugar_entrega text,
  transportista text,
  motivo text,
  observaciones text,
  mueve_stock boolean DEFAULT true,
  fecha_devolucion_prevista date,
  estado text NOT NULL DEFAULT 'emitido' CHECK (estado IN ('emitido','devuelto','anulado')),
  devuelto_en date,
  creado_por text,
  created_at timestamptz DEFAULT now(),
  UNIQUE (sociedad, numero)
);
ALTER TABLE remitos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Solo autenticados" ON remitos;
CREATE POLICY "Solo autenticados" ON remitos FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS remito_items (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  remito_id uuid NOT NULL REFERENCES remitos(id) ON DELETE CASCADE,
  orden int DEFAULT 0,
  inventario_id uuid REFERENCES inventario(id) ON DELETE SET NULL,
  codigo text,
  descripcion text NOT NULL,
  cantidad numeric NOT NULL DEFAULT 1 CHECK (cantidad > 0),
  serie text,
  estado_item text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE remito_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Solo autenticados" ON remito_items;
CREATE POLICY "Solo autenticados" ON remito_items FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Mismo cierre que el resto de las tablas: ni el rol instructor ni el del Ministerio las ven
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['remitos','remito_items'] LOOP
    IF to_regprocedure('public.es_instructor()') IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "instructor_sin_acceso" ON %I', t);
      EXECUTE format('CREATE POLICY "instructor_sin_acceso" ON %I AS RESTRICTIVE FOR ALL TO authenticated
                      USING (NOT (SELECT public.es_instructor())) WITH CHECK (NOT (SELECT public.es_instructor()))', t);
    END IF;
    IF to_regprocedure('public.es_ministerio()') IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "ministerio_sin_acceso" ON %I', t);
      EXECUTE format('CREATE POLICY "ministerio_sin_acceso" ON %I AS RESTRICTIVE FOR ALL TO authenticated
                      USING (NOT (SELECT public.es_ministerio())) WITH CHECK (NOT (SELECT public.es_ministerio()))', t);
    END IF;
  END LOOP;
END $$;

COMMIT;

-- Control
SELECT tablename, policyname, permissive FROM pg_policies WHERE tablename IN ('remitos','remito_items') ORDER BY 1,2;
