-- ════════════════════════════════════════════════════════════════════════════
-- Reglas de la base para el rol «instructor» (10 Dic 2026)
-- ════════════════════════════════════════════════════════════════════════════
-- Hasta hoy el perfil de instructor se limitaba solo en la pantalla: con su sesión
-- podía leer por la API cualquier tabla (finanzas, alumnos de otros cursos, etc.).
-- Este script agrega políticas RESTRICTIVAS que solo actúan cuando quien consulta
-- es un instructor. Para admin, comunicaciones, logística y Ministerio no cambia nada,
-- salvo la regla de «usuarios» (punto 6), que vale para todos los que no son admin.
-- Las edge functions usan service role y no se ven afectadas.
--
-- Qué ve un instructor después de correrlo:
--   · Sus cursos (asignado en curso_instructores o creados por él) y todo lo que cuelga
--     de ellos: clases, archivos, materiales, inscriptos, evaluaciones, debriefings, NPS,
--     asistencia de prácticas, reuniones de sus prácticas.
--   · Solo los alumnos inscriptos en sus cursos (no puede crear ni borrar alumnos).
--   · La lista de instructores y especialidades (para invitar colegas); edita solo su ficha.
--   · Sus tareas, notificaciones, mensajes internos y chats del agente (propios, compartidos
--     o vinculados a sus cursos).
--   · Nada de finanzas, contabilidad, proveedores, comunicaciones ni configuración.
-- Se puede correr más de una vez. Al final hay consultas de control y cómo deshacerlo.
-- ════════════════════════════════════════════════════════════════════════════

-- 1. Funciones de apoyo (SECURITY DEFINER: leen usuarios/cursos sin chocar con la RLS)
CREATE OR REPLACE FUNCTION public.jwt_email() RETURNS text
LANGUAGE sql STABLE AS $$ SELECT lower(trim(auth.jwt() ->> 'email')) $$;

CREATE OR REPLACE FUNCTION public.es_instructor() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT u.rol = 'instructor' FROM usuarios u
                   WHERE lower(trim(u.email)) = public.jwt_email() LIMIT 1), false);
$$;

CREATE OR REPLACE FUNCTION public.es_admin_panel() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT u.rol = 'admin' FROM usuarios u
                   WHERE lower(trim(u.email)) = public.jwt_email() LIMIT 1), false);
$$;

CREATE OR REPLACE FUNCTION public.mi_nombre_usuario() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.nombre FROM usuarios u WHERE lower(trim(u.email)) = public.jwt_email() LIMIT 1;
$$;

-- Curso del instructor logueado: asignado (curso_instructores, por email de su ficha) o creado por él
CREATE OR REPLACE FUNCTION public.inst_mi_curso(cid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT cid IS NOT NULL AND (
    EXISTS (SELECT 1 FROM curso_instructores ci JOIN instructores i ON i.id = ci.instructor_id
            WHERE ci.curso_id = cid AND lower(trim(i.email)) = public.jwt_email())
    OR EXISTS (SELECT 1 FROM cursos c WHERE c.id = cid AND c.creado_por IS NOT NULL
               AND c.creado_por = public.mi_nombre_usuario()));
$$;

CREATE OR REPLACE FUNCTION public.inst_mi_alumno(aid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM inscripciones ins WHERE ins.alumno_id = aid AND public.inst_mi_curso(ins.curso_id));
$$;

CREATE OR REPLACE FUNCTION public.inst_mi_clase(clid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM curso_clases cc WHERE cc.id = clid AND public.inst_mi_curso(cc.curso_id));
$$;

-- Fila actual del usuario logueado (para impedir que alguien se cambie el rol o los permisos)
CREATE OR REPLACE FUNCTION public.mi_usuario() RETURNS usuarios
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.* FROM usuarios u WHERE lower(trim(u.email)) = public.jwt_email() LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.jwt_email(), public.es_instructor(), public.es_admin_panel(),
  public.mi_nombre_usuario(), public.inst_mi_curso(uuid), public.inst_mi_alumno(uuid),
  public.inst_mi_clase(uuid), public.mi_usuario() TO authenticated;

-- 2. Tablas fuera de su alcance: el instructor no ve ni toca nada.
--    (Lista blanca: tablas que necesita el perfil de instructor; todo lo demás queda cerrado,
--     incluidas las tablas que se creen en el futuro si se vuelve a correr este script.)
DO $$
DECLARE
  t text;
  permitidas text[] := ARRAY[
    -- generales
    'usuarios','organizaciones','tareas','notificaciones','notificaciones_config','mensajes_internos',
    'chat_colaboradores','agente_cursos_chats','panel_errores','ia_uso','login_attempts',
    -- cursos
    'cursos','curso_tareas','curso_costos','curso_especialidades','curso_firmantes','curso_instructores',
    'curso_materiales','curso_archivos','curso_clases','clase_items','inscripciones','alumnos',
    'instructores','especialidades','instructor_especialidades','instrumentos_evaluacion',
    'evaluaciones_alumno','debriefings','nps_respuestas','nps_envios','video_cola','plantillas_curso',
    'inventario','dias_especiales','plataforma_planes',
    -- programa MSP (solo su planilla de asistencia)
    'clase_asistencia','msp_periodos','msp_incidencias','msp_reprogramaciones','msp_accesos','reuniones',
    -- COFRADIA (instructores con permiso extra)
    'cofradia_borradores','cofradia_capturas','cofradia_fuentes'];
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
             AND NOT (c.relname = ANY(permitidas)) LOOP
    EXECUTE format('DROP POLICY IF EXISTS "instructor_sin_acceso" ON %I', t);
    EXECUTE format('CREATE POLICY "instructor_sin_acceso" ON %I AS RESTRICTIVE FOR ALL TO authenticated
                    USING (NOT (SELECT public.es_instructor())) WITH CHECK (NOT (SELECT public.es_instructor()))', t);
  END LOOP;
END $$;

-- 3. Tablas que cuelgan de un curso (columna curso_id): solo las de sus cursos.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['curso_tareas','curso_costos','curso_especialidades','curso_firmantes',
    'curso_instructores','curso_materiales','curso_archivos','curso_clases','inscripciones',
    'evaluaciones_alumno','debriefings','nps_respuestas','nps_envios','video_cola','clase_asistencia'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "instructor_sus_cursos" ON %I', t);
    EXECUTE format('CREATE POLICY "instructor_sus_cursos" ON %I AS RESTRICTIVE FOR ALL TO authenticated
                    USING (NOT (SELECT public.es_instructor()) OR public.inst_mi_curso(curso_id))
                    WITH CHECK (NOT (SELECT public.es_instructor()) OR public.inst_mi_curso(curso_id))', t);
  END LOOP;
END $$;

-- cursos: los suyos o los que crea (un curso nuevo nace con creado_por = su nombre)
DROP POLICY IF EXISTS "instructor_sus_cursos" ON cursos;
CREATE POLICY "instructor_sus_cursos" ON cursos AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR public.inst_mi_curso(id)
         OR (creado_por IS NOT NULL AND creado_por = (SELECT public.mi_nombre_usuario())))
  WITH CHECK (NOT (SELECT public.es_instructor()) OR public.inst_mi_curso(id)
         OR (creado_por IS NOT NULL AND creado_por = (SELECT public.mi_nombre_usuario())));

DROP POLICY IF EXISTS "instructor_sus_cursos" ON clase_items;
CREATE POLICY "instructor_sus_cursos" ON clase_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR public.inst_mi_clase(clase_id))
  WITH CHECK (NOT (SELECT public.es_instructor()) OR public.inst_mi_clase(clase_id));

-- reuniones: solo las del programa de sus residencias (nada de las reuniones internas de la empresa)
DROP POLICY IF EXISTS "instructor_sus_cursos" ON reuniones;
CREATE POLICY "instructor_sus_cursos" ON reuniones AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR (ambito = 'msp' AND public.inst_mi_curso(curso_id)))
  WITH CHECK (NOT (SELECT public.es_instructor()) OR (ambito = 'msp' AND public.inst_mi_curso(curso_id)));

-- 4. Alumnos: solo los inscriptos en sus cursos; no crea ni borra alumnos.
DROP POLICY IF EXISTS "instructor_sus_alumnos" ON alumnos;
DROP POLICY IF EXISTS "instructor_sus_alumnos_upd" ON alumnos;
DROP POLICY IF EXISTS "instructor_no_crea_alumnos" ON alumnos;
DROP POLICY IF EXISTS "instructor_no_borra_alumnos" ON alumnos;
CREATE POLICY "instructor_sus_alumnos" ON alumnos AS RESTRICTIVE FOR SELECT TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR public.inst_mi_alumno(id));
CREATE POLICY "instructor_sus_alumnos_upd" ON alumnos AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR public.inst_mi_alumno(id));
CREATE POLICY "instructor_no_crea_alumnos" ON alumnos AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT (SELECT public.es_instructor()));
CREATE POLICY "instructor_no_borra_alumnos" ON alumnos AS RESTRICTIVE FOR DELETE TO authenticated
  USING (NOT (SELECT public.es_instructor()));

-- 5. Instructores: ve la lista (para invitar colegas) pero solo edita su propia ficha.
DROP POLICY IF EXISTS "instructor_edita_su_ficha" ON instructores;
DROP POLICY IF EXISTS "instructor_no_crea_instructores" ON instructores;
DROP POLICY IF EXISTS "instructor_no_borra_instructores" ON instructores;
CREATE POLICY "instructor_edita_su_ficha" ON instructores AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR lower(trim(email)) = (SELECT public.jwt_email()))
  WITH CHECK (NOT (SELECT public.es_instructor()) OR lower(trim(email)) = (SELECT public.jwt_email()));
CREATE POLICY "instructor_no_crea_instructores" ON instructores AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT (SELECT public.es_instructor()));
CREATE POLICY "instructor_no_borra_instructores" ON instructores AS RESTRICTIVE FOR DELETE TO authenticated
  USING (NOT (SELECT public.es_instructor()));

-- Chats del agente: propios, compartidos con él o vinculados a uno de sus cursos
DROP POLICY IF EXISTS "instructor_sus_chats" ON agente_cursos_chats;
CREATE POLICY "instructor_sus_chats" ON agente_cursos_chats AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR user_id = auth.uid()
         OR EXISTS (SELECT 1 FROM chat_colaboradores cc WHERE cc.chat_id = agente_cursos_chats.id AND cc.usuario_id = auth.uid())
         OR (curso_id IS NOT NULL AND public.inst_mi_curso(curso_id)))
  WITH CHECK (NOT (SELECT public.es_instructor()) OR user_id = auth.uid()
         OR EXISTS (SELECT 1 FROM chat_colaboradores cc WHERE cc.chat_id = agente_cursos_chats.id AND cc.usuario_id = auth.uid())
         OR (curso_id IS NOT NULL AND public.inst_mi_curso(curso_id)));

-- Mensajes internos: solo los que mandó o recibió
DROP POLICY IF EXISTS "instructor_sus_mensajes" ON mensajes_internos;
CREATE POLICY "instructor_sus_mensajes" ON mensajes_internos AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR from_user_id = auth.uid() OR to_user_id = auth.uid())
  WITH CHECK (NOT (SELECT public.es_instructor()) OR from_user_id = auth.uid() OR to_user_id = auth.uid());

-- Notificaciones: lee y marca solo las suyas (puede crear avisos para otros, ej. invitaciones)
DROP POLICY IF EXISTS "instructor_sus_notif" ON notificaciones;
DROP POLICY IF EXISTS "instructor_sus_notif_upd" ON notificaciones;
DROP POLICY IF EXISTS "instructor_sus_notif_del" ON notificaciones;
CREATE POLICY "instructor_sus_notif" ON notificaciones AS RESTRICTIVE FOR SELECT TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR usuario_id = auth.uid());
CREATE POLICY "instructor_sus_notif_upd" ON notificaciones AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR usuario_id = auth.uid());
CREATE POLICY "instructor_sus_notif_del" ON notificaciones AS RESTRICTIVE FOR DELETE TO authenticated
  USING (NOT (SELECT public.es_instructor()) OR usuario_id = auth.uid());

-- 6. Usuarios (vale para TODOS los que no son admin): nadie puede cambiarse el rol ni los permisos,
--    ni tocar la fila de otro. Hasta hoy cualquier usuario logueado podía hacerse admin por la API.
DROP POLICY IF EXISTS "usuarios_solo_su_fila_upd" ON usuarios;
DROP POLICY IF EXISTS "usuarios_alta_propia" ON usuarios;
DROP POLICY IF EXISTS "usuarios_solo_admin_borra" ON usuarios;
CREATE POLICY "usuarios_solo_su_fila_upd" ON usuarios AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((SELECT public.es_admin_panel()) OR lower(trim(email)) = (SELECT public.jwt_email()))
  WITH CHECK ((SELECT public.es_admin_panel()) OR (
    lower(trim(email)) = (SELECT public.jwt_email())
    AND rol IS NOT DISTINCT FROM ((SELECT public.mi_usuario())).rol
    AND permisos_extra IS NOT DISTINCT FROM ((SELECT public.mi_usuario())).permisos_extra
    AND limite_tokens_mensual IS NOT DISTINCT FROM ((SELECT public.mi_usuario())).limite_tokens_mensual
    AND msp_nivel IS NOT DISTINCT FROM ((SELECT public.mi_usuario())).msp_nivel
    AND msp_alcance IS NOT DISTINCT FROM ((SELECT public.mi_usuario())).msp_alcance
    AND wpp_autorizado IS NOT DISTINCT FROM ((SELECT public.mi_usuario())).wpp_autorizado));
-- Alta automática al primer ingreso: solo su propia fila y como instructor
CREATE POLICY "usuarios_alta_propia" ON usuarios AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.es_admin_panel()) OR (lower(trim(email)) = (SELECT public.jwt_email()) AND rol = 'instructor'));
CREATE POLICY "usuarios_solo_admin_borra" ON usuarios AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT public.es_admin_panel()));

-- ════════════════════════════════════════════════════════════════════════════
-- Controles (correr después):
--   SELECT count(*) FROM pg_policies WHERE policyname = 'instructor_sin_acceso';   -- ≈ 85 tablas cerradas
--   SELECT tablename, policyname FROM pg_policies WHERE policyname LIKE 'instructor_%' OR policyname LIKE 'usuarios_%' ORDER BY 1;
-- Si se crea una tabla nueva que el instructor no debe ver, volver a correr el punto 2.
--
-- Deshacer todo:
--   DO $$ DECLARE r record; BEGIN
--     FOR r IN SELECT tablename, policyname FROM pg_policies
--              WHERE schemaname='public' AND (policyname LIKE 'instructor_%' OR policyname LIKE 'usuarios_solo_%' OR policyname = 'usuarios_alta_propia') LOOP
--       EXECUTE format('DROP POLICY %I ON %I', r.policyname, r.tablename);
--     END LOOP; END $$;
-- ════════════════════════════════════════════════════════════════════════════
