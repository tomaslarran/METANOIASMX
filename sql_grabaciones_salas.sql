-- Grabaciones automáticas de prácticas — fase 1: salas, sala por práctica y registro de grabaciones (11 Dic 2026)
-- La grabadora Hikvision (NVR) graba las 22 cámaras en forma continua. Un programa en la PC de las cámaras
-- (fase 2) va a descargar, al terminar cada práctica, el tramo de las cámaras de su sala y anotarlo en `grabaciones`.
-- Idempotente: se puede correr dos veces.

-- 1) Salas del centro y qué cámaras las cubren (número de cámara de iVMS; en la grabadora la cámara N es el canal 32+N)
CREATE TABLE IF NOT EXISTS salas (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre text NOT NULL UNIQUE,
  sede text DEFAULT 'España 1440',
  camaras int[] NOT NULL DEFAULT '{}',
  grabar boolean NOT NULL DEFAULT true,       -- si las prácticas de esta sala se descargan solas
  margen_min int NOT NULL DEFAULT 5,          -- minutos de margen antes del inicio y después del fin
  activo boolean NOT NULL DEFAULT true,
  notas text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE salas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Solo autenticados" ON salas;
CREATE POLICY "Solo autenticados" ON salas FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 2) Sala de cada práctica / clase
ALTER TABLE curso_clases ADD COLUMN IF NOT EXISTS sala_id uuid REFERENCES salas(id) ON DELETE SET NULL;

-- 3) Grabaciones: una fila por práctica y cámara
CREATE TABLE IF NOT EXISTS grabaciones (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  clase_id uuid NOT NULL REFERENCES curso_clases(id) ON DELETE CASCADE,
  sala_id uuid REFERENCES salas(id) ON DELETE SET NULL,
  camara int NOT NULL,
  desde timestamptz NOT NULL,
  hasta timestamptz NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente','descargando','lista','sin_video','error','descartada')),
  archivo text,                 -- ruta en la PC de las cámaras (D:\grabaciones metanoia\PRÁCTICAS\...)
  tamano_bytes bigint,
  duracion_seg int,
  intentos int NOT NULL DEFAULT 0,
  error text,
  url text,                     -- si más adelante se sube a la nube / Codimg
  updated_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  UNIQUE (clase_id, camara)
);
CREATE INDEX IF NOT EXISTS grabaciones_estado_idx ON grabaciones(estado);
ALTER TABLE grabaciones ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Solo autenticados" ON grabaciones;
CREATE POLICY "Solo autenticados" ON grabaciones FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 4) Roles: el Ministerio no ve nada de esto; el instructor ve las salas (sin editarlas) y las grabaciones de sus cursos
DO $$
BEGIN
  IF to_regprocedure('public.es_ministerio()') IS NOT NULL THEN
    DROP POLICY IF EXISTS "ministerio_sin_acceso" ON salas;
    CREATE POLICY "ministerio_sin_acceso" ON salas AS RESTRICTIVE FOR ALL TO authenticated
      USING (NOT (SELECT public.es_ministerio())) WITH CHECK (NOT (SELECT public.es_ministerio()));
    DROP POLICY IF EXISTS "ministerio_sin_acceso" ON grabaciones;
    CREATE POLICY "ministerio_sin_acceso" ON grabaciones AS RESTRICTIVE FOR ALL TO authenticated
      USING (NOT (SELECT public.es_ministerio())) WITH CHECK (NOT (SELECT public.es_ministerio()));
  END IF;
  IF to_regprocedure('public.es_instructor()') IS NOT NULL THEN
    DROP POLICY IF EXISTS "instructor_solo_lee_salas" ON salas;
    CREATE POLICY "instructor_solo_lee_salas" ON salas AS RESTRICTIVE FOR ALL TO authenticated
      USING (true) WITH CHECK (NOT (SELECT public.es_instructor()));
    IF to_regprocedure('public.inst_mi_clase(uuid)') IS NOT NULL THEN
      DROP POLICY IF EXISTS "instructor_sus_cursos" ON grabaciones;
      CREATE POLICY "instructor_sus_cursos" ON grabaciones AS RESTRICTIVE FOR ALL TO authenticated
        USING (NOT (SELECT public.es_instructor()) OR public.inst_mi_clase(clase_id))
        WITH CHECK (NOT (SELECT public.es_instructor()));
    END IF;
  END IF;
END $$;

-- 5) Salas conocidas por el relevamiento de iVMS (11/12/2026). Confirmar nombres y cámaras desde el panel (Cursos → Salas y cámaras).
INSERT INTO salas (nombre, camaras, notas) VALUES
  ('Sala cámaras 7 a 10 (PEMC URO M1)', '{7,8,9,10}', 'Usada en PEMC URO M1, Workshop, Uro Onco, Aorta, CX Pediátrica. Renombrar con el nombre real.'),
  ('Sala cámaras 4 a 6',                '{4,5,6}',    'Usada en Toco-Gineco, CX Pediátrica, Hands On. Renombrar con el nombre real.'),
  ('Sala cámaras 13 y 14',              '{13,14}',    'Usada en el Workshop Thoracic. Renombrar con el nombre real.')
ON CONFLICT (nombre) DO NOTHING;

-- 6) Para que el asistente/conector pueda leer las tablas nuevas
SELECT asistente_refrescar_permisos();

-- Control
SELECT nombre, camaras FROM salas ORDER BY nombre;
