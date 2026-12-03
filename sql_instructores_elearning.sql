-- Instructores en la plataforma e-learning (3 Dic 2026)
-- El panel da de alta a cada instructor en la plataforma (sync-elearning, acción push_instructores)
-- y guarda acá en qué quedó. DNI y CUIT pasan a ser columnas propias (hasta ahora el DNI estaba en Notas).

ALTER TABLE instructores ADD COLUMN IF NOT EXISTS dni text;
ALTER TABLE instructores ADD COLUMN IF NOT EXISTS cuit text;
ALTER TABLE instructores ADD COLUMN IF NOT EXISTS elearning_id text;
ALTER TABLE instructores ADD COLUMN IF NOT EXISTS elearning_estado text;        -- enviado | activo | error
ALTER TABLE instructores ADD COLUMN IF NOT EXISTS elearning_enviado_en timestamptz;
ALTER TABLE instructores ADD COLUMN IF NOT EXISTS elearning_error text;

-- El DNI de los instructores de la UNT quedó en Notas ("… · DNI 30111222 · …"): pasarlo a su columna
UPDATE instructores
SET dni = substring(notas FROM 'DNI[:\s]*([0-9]{7,8})')
WHERE dni IS NULL AND notas ~ 'DNI[:\s]*[0-9]{7,8}';

-- Control: cuántos quedaron con DNI y con email
SELECT count(*) AS instructores,
       count(dni) AS con_dni,
       count(email) AS con_email
FROM instructores;
