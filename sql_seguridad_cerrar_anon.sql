-- Seguridad (15/12/2026): 6 tablas quedaron abiertas a cualquiera con la clave pública (anon) porque tienen
-- una política con rol {public} y condición "true": se puede leer, modificar y borrar sin iniciar sesión.
-- Este script las pasa a "solo usuarios con sesión", que es lo que usa el panel. Las Edge Functions usan service role
-- y no se ven afectadas. Correr en Supabase → SQL Editor.

DROP POLICY IF EXISTS "acceso curso_tareas"       ON curso_tareas;
DROP POLICY IF EXISTS "acceso notificaciones"     ON notificaciones;
DROP POLICY IF EXISTS "acceso notif"              ON notificaciones_config;
DROP POLICY IF EXISTS "acceso plantillas"         ON plantillas_curso;
DROP POLICY IF EXISTS "acceso rutinas"            ON rutinas;
DROP POLICY IF EXISTS "acceso rutinas_historial"  ON rutinas_historial;

CREATE POLICY "Solo autenticados" ON curso_tareas       FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Solo autenticados" ON notificaciones     FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Solo autenticados" ON notificaciones_config FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Solo autenticados" ON plantillas_curso   FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Solo autenticados" ON rutinas            FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Solo autenticados" ON rutinas_historial  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- banco_movimientos y caja_movimientos: la política es role {public} pero exige auth.role()='authenticated',
-- así que sin sesión no se ve nada (verificado). Se deja como está.
-- panel_errores: el INSERT para anon es a propósito (el panel registra errores antes de iniciar sesión).

-- Control: no debe quedar ninguna tabla con política abierta a anon/public con condición "true"
SELECT tablename, policyname, roles::text, cmd, qual FROM pg_policies
WHERE schemaname='public' AND (roles::text LIKE '%anon%' OR roles::text LIKE '%public%') AND coalesce(qual,'true')='true'
ORDER BY tablename;
