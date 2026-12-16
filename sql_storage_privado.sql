-- ════════════════════════════════════════════════════════════════════════════
-- Archivos privados en Storage (16 Dic 2026)
-- Buckets: Facturas, impuestos-vep, curso-archivos, mensajes-media, firmas-instructores, certificados
-- (+ limpieza de reuniones-audio)
--
-- ORDEN (no saltear pasos):
--   1. Publicar el panel nuevo (git push) y redeployar `leer-factura` y `leer-prestamo`.
--   2. Correr el PASO A (permisos de lectura para firmar URLs). No cambia nada visible.
--   3. Probar en el panel: abrir el PDF de una factura, el de un VEP, un archivo de curso y una imagen
--      de un chat; y subir una factura nueva con «Analizar con IA».
--   4. Recién ahí correr el PASO B (pasar los buckets a privados).
--   5. Volver a probar lo mismo. Si algo falla: correr «DESHACER» al final.
-- ════════════════════════════════════════════════════════════════════════════

-- ── PASO A: permisos de lectura (necesarios para pedir URLs firmadas con la sesión del usuario) ──
-- Cualquier usuario del panel con sesión puede firmar archivos de estos buckets, salvo los roles que no deben
-- verlos (restrictivas más abajo). Facturas ya tenía su política de lectura (facturas_solo_auth).
DROP POLICY IF EXISTS "lectura autenticados impuestos-vep" ON storage.objects;
CREATE POLICY "lectura autenticados impuestos-vep" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'impuestos-vep');

DROP POLICY IF EXISTS "lectura autenticados curso-archivos" ON storage.objects;
CREATE POLICY "lectura autenticados curso-archivos" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'curso-archivos');

DROP POLICY IF EXISTS "lectura autenticados mensajes-media" ON storage.objects;
CREATE POLICY "lectura autenticados mensajes-media" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'mensajes-media');

-- Restrictivas: el rol «ministerio» no lee ninguno; el rol «instructor» solo lee archivos de cursos.
DROP POLICY IF EXISTS "sin ministerio en archivos del panel" ON storage.objects;
CREATE POLICY "sin ministerio en archivos del panel" ON storage.objects AS RESTRICTIVE
  FOR SELECT TO authenticated
  USING (
    bucket_id NOT IN ('Facturas','impuestos-vep','curso-archivos','mensajes-media')
    OR NOT COALESCE((SELECT u.rol = 'ministerio' FROM public.usuarios u
                     WHERE lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email')) LIMIT 1), false)
  );

DROP POLICY IF EXISTS "instructor solo archivos de cursos" ON storage.objects;
CREATE POLICY "instructor solo archivos de cursos" ON storage.objects AS RESTRICTIVE
  FOR SELECT TO authenticated
  USING (
    bucket_id NOT IN ('Facturas','impuestos-vep','mensajes-media')
    OR NOT COALESCE((SELECT u.rol = 'instructor' FROM public.usuarios u
                     WHERE lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email')) LIMIT 1), false)
  );

-- Firmas de instructores: las ve un admin, o un instructor solo si es la suya o la de un co-instructor de alguno de sus cursos
-- (el diploma las dibuja). Cualquier otro rol (comunicaciones, logística, ministerio) no las ve. El archivo se llama <id del instructor>.png
CREATE OR REPLACE FUNCTION public.puede_ver_firma(obj text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM usuarios u WHERE lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email')) AND u.rol = 'admin') THEN true
    WHEN EXISTS (SELECT 1 FROM usuarios u WHERE lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email')) AND u.rol = 'instructor') THEN
      EXISTS (
        SELECT 1 FROM instructores i
        WHERE i.id::text || '.png' = obj
          AND (
            lower(trim(i.email)) = lower(trim(auth.jwt() ->> 'email'))
            OR EXISTS (
              SELECT 1 FROM curso_instructores ci
              JOIN curso_instructores mio ON mio.curso_id = ci.curso_id
              JOIN instructores yo ON yo.id = mio.instructor_id
              WHERE ci.instructor_id = i.id AND lower(trim(yo.email)) = lower(trim(auth.jwt() ->> 'email'))
            )
          )
      )
    ELSE false
  END
$$;
GRANT EXECUTE ON FUNCTION public.puede_ver_firma(text) TO authenticated;

DROP POLICY IF EXISTS "lectura firmas autorizadas" ON storage.objects;
CREATE POLICY "lectura firmas autorizadas" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'firmas-instructores' AND public.puede_ver_firma(name));

-- Certificados: el bucket no lo usa ningún flujo actual (el diploma se arma en el navegador y se manda como adjunto por mail).
-- Se cierra la lectura pública; lo ve solo un admin si hubiera algo guardado.
DROP POLICY IF EXISTS "certificados select public" ON storage.objects;
DROP POLICY IF EXISTS "lectura admin certificados" ON storage.objects;
CREATE POLICY "lectura admin certificados" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'certificados' AND public.es_admin_panel());

-- Bucket de audios de reuniones: estaba vacío y permitía SUBIR y LEER sin sesión (no se usa: los audios van a
-- AssemblyAI). Se cierran las dos políticas abiertas y se pasa a privado.
DROP POLICY IF EXISTS "read_audio" ON storage.objects;
DROP POLICY IF EXISTS "upload_audio" ON storage.objects;
UPDATE storage.buckets SET public = false WHERE id = 'reuniones-audio';

-- ── PASO B: pasar los buckets a privados (correr SOLO después de probar el paso A) ──
-- UPDATE storage.buckets SET public = false WHERE id IN ('Facturas','impuestos-vep','curso-archivos','mensajes-media','firmas-instructores','certificados');

-- Control (debe mostrar public = false en los seis tras el paso B):
-- SELECT id, public FROM storage.buckets ORDER BY id;

-- ── DESHACER el paso B (si algo falla, vuelve a como estaba) ──
-- UPDATE storage.buckets SET public = true WHERE id IN ('Facturas','impuestos-vep','curso-archivos','mensajes-media','firmas-instructores','certificados');

-- Firma de Mario: está como archivo `firma-mario.png` dentro del repositorio público (cualquiera puede bajarla de la URL del panel
-- o del historial de git). Subirla al bucket privado como `firmas-instructores/ceo-mario.png` (Supabase → Storage → firmas-instructores →
-- Upload): el panel ya la busca ahí primero. Después se puede sacar del repositorio (el historial de git la conserva: si importa,
-- hay que considerarla expuesta y evaluar rehacerla).
