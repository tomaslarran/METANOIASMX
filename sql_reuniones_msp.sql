-- Reuniones de Meet vinculadas al programa de residencias (MSP) y asistencia real leída de Meet
-- Correr una vez en Supabase → SQL Editor. Es aditivo: no cambia nada de lo que ya existe.

ALTER TABLE reuniones ADD COLUMN IF NOT EXISTS ambito text;               -- 'msp' = programa de residencias; null = empresas
ALTER TABLE reuniones ADD COLUMN IF NOT EXISTS curso_id uuid REFERENCES cursos(id) ON DELETE SET NULL;
ALTER TABLE reuniones ADD COLUMN IF NOT EXISTS clase_id uuid REFERENCES curso_clases(id) ON DELETE SET NULL;
ALTER TABLE reuniones ADD COLUMN IF NOT EXISTS asistencia_meet jsonb;     -- [{nombre, tipo, usuario, inicio, fin, minutos}]
ALTER TABLE reuniones ADD COLUMN IF NOT EXISTS asistencia_meet_en timestamptz;
CREATE INDEX IF NOT EXISTS reuniones_clase_idx ON reuniones(clase_id);
