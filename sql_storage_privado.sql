-- ════════════════════════════════════════════════════════════════════════════
-- Archivos privados en Storage (16 Dic 2026)
-- Buckets: Facturas, impuestos-vep, curso-archivos, mensajes-media  (+ limpieza de reuniones-audio)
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

-- Bucket de audios de reuniones: estaba vacío y permitía SUBIR y LEER sin sesión (no se usa: los audios van a
-- AssemblyAI). Se cierran las dos políticas abiertas y se pasa a privado.
DROP POLICY IF EXISTS "read_audio" ON storage.objects;
DROP POLICY IF EXISTS "upload_audio" ON storage.objects;
UPDATE storage.buckets SET public = false WHERE id = 'reuniones-audio';

-- ── PASO B: pasar los buckets a privados (correr SOLO después de probar el paso A) ──
-- UPDATE storage.buckets SET public = false WHERE id IN ('Facturas','impuestos-vep','curso-archivos','mensajes-media');

-- Control (debe mostrar public = false en los cuatro tras el paso B):
-- SELECT id, public FROM storage.buckets ORDER BY id;

-- ── DESHACER el paso B (si algo falla, vuelve a como estaba) ──
-- UPDATE storage.buckets SET public = true WHERE id IN ('Facturas','impuestos-vep','curso-archivos','mensajes-media');

-- Nota: el bucket `certificados` sigue público a propósito (el QR del certificado lleva a esa URL) y
-- `firmas-instructores` también (las firmas se dibujan en el diploma). Revisarlos aparte si se quiere cerrarlos.
