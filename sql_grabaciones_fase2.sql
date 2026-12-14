-- Grabaciones automáticas de prácticas — fase 2 (14 Dic 2026)
-- Registro de la PC de las cámaras: cuándo se conectó por última vez (lo actualiza la edge function
-- `grabaciones-equipo` cada vez que el programa pregunta qué bajar). Idempotente.

CREATE TABLE IF NOT EXISTS grabaciones_equipos (
  id text PRIMARY KEY,                 -- ej. 'pc-camaras'
  ultimo_contacto timestamptz,
  version text,
  info jsonb,                          -- espacio libre en disco, último error, etc.
  created_at timestamptz DEFAULT now()
);
ALTER TABLE grabaciones_equipos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Solo autenticados leen" ON grabaciones_equipos;
CREATE POLICY "Solo autenticados leen" ON grabaciones_equipos FOR SELECT TO authenticated USING (true);
-- Escribe solo la edge function (service role). El Ministerio no lo ve.
DO $$
BEGIN
  IF to_regprocedure('public.es_ministerio()') IS NOT NULL THEN
    DROP POLICY IF EXISTS "ministerio_sin_acceso" ON grabaciones_equipos;
    CREATE POLICY "ministerio_sin_acceso" ON grabaciones_equipos AS RESTRICTIVE FOR ALL TO authenticated
      USING (NOT (SELECT public.es_ministerio()));
  END IF;
END $$;

SELECT asistente_refrescar_permisos();
SELECT 'ok' AS resultado, count(*) AS equipos FROM grabaciones_equipos;
