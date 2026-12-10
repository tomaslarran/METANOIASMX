-- Reuniones de Meet para instructores del programa (10 Dic 2026)
-- Antes un instructor solo veía las reuniones atadas a una práctica (clase_id).
-- Ahora ve todas las reuniones del programa de SUS residencias (también las que agenda él sin práctica).
-- Requiere haber corrido sql_rls_instructores.sql.
DROP POLICY IF EXISTS "instructor_sus_cursos" ON reuniones;
CREATE POLICY "instructor_sus_cursos" ON reuniones AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR (ambito = 'msp' AND public.inst_mi_curso(curso_id)))
  WITH CHECK (NOT (SELECT public.es_instructor()) OR (ambito = 'msp' AND public.inst_mi_curso(curso_id)));
