-- ════════════════════════════════════════════════════════════════════════════
-- Grabaciones automáticas de simulaciones — fase 3 (17 Dic 2026)
-- Pedido de la sesión de la PC de las cámaras: grabar bajo demanda durante la clase, comprimir a 720p y subir al panel.
--   1. Salas con los nombres reales y las cámaras del NVR (canal D1–D22).
--   2. Estados nuevos de `grabaciones`: pendiente → grabando → descargando → subiendo → listo (o error / cancelada).
--   3. Al guardar o modificar una clase (sala, fecha, hora de inicio y de fin) se crean/actualizan solas las filas de
--      `grabaciones` (una por cámara de la sala, con el margen de la sala). Solo se tocan las que siguen «pendiente».
--   4. Bucket privado `grabaciones` (ruta {clase_id}/cam{NN}.mp4). Lo ve un admin o un instructor de ese curso, con enlace firmado.
-- Se puede correr más de una vez.
-- ════════════════════════════════════════════════════════════════════════════

-- ── 1. Salas ──
UPDATE salas SET nombre='Sala Frente (estaciones)', notas='Cámaras D4 a D6. Usada en Toco-Gineco, CX Pediátrica, Hands On.'
 WHERE nombre='Sala cámaras 4 a 6';
UPDATE salas SET nombre='Sala Central (RCP)', notas='Cámaras D7 a D10. Usada en PEMC URO M1, Workshop, Uro Onco, Aorta, CX Pediátrica.'
 WHERE nombre LIKE 'Sala cámaras 7 a 10%';
UPDATE salas SET nombre='Sala Multipropósito (camillas)', camaras='{11,12,13,14,15}', notas='Cámaras D11 a D15. Usada en el Workshop Thoracic.'
 WHERE nombre='Sala cámaras 13 y 14';
INSERT INTO salas (nombre, sede, camaras, grabar, margen_min, activo, notas) VALUES
  ('Consultorio',  'España 1440', '{16}',    true, 5, true, 'Cámara D16.'),
  ('Microcirugía', 'España 1440', '{18,19}', true, 5, true, 'Cámaras D18 y D19.')
ON CONFLICT (nombre) DO NOTHING;
UPDATE salas SET sede='España 1440', grabar=true, margen_min=5 WHERE nombre IN
  ('Sala Frente (estaciones)','Sala Central (RCP)','Sala Multipropósito (camillas)','Consultorio','Microcirugía');

-- ── 2. Estados ──
ALTER TABLE grabaciones DROP CONSTRAINT IF EXISTS grabaciones_estado_check;
ALTER TABLE grabaciones ADD CONSTRAINT grabaciones_estado_check CHECK (estado IN
  ('pendiente','grabando','descargando','subiendo','listo','lista','sin_video','error','descartada','cancelada'));
-- «lista» queda solo por compatibilidad con el descargador anterior; el panel trata «lista» y «listo» igual.
CREATE INDEX IF NOT EXISTS grabaciones_estado_desde_idx ON grabaciones (estado, desde);

-- ── 3. Crear/actualizar las filas al guardar la clase ──
CREATE OR REPLACE FUNCTION public.grabaciones_sync_clase(p_clase uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c curso_clases%ROWTYPE;
  s salas%ROWTYPE;
  cancelado boolean;
  d timestamptz; h timestamptz;
BEGIN
  SELECT * INTO c FROM curso_clases WHERE id = p_clase;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO s FROM salas WHERE id = c.sala_id;
  SELECT COALESCE(estado = 'Cancelado', false) INTO cancelado FROM cursos WHERE id = c.curso_id;

  IF c.sala_id IS NULL OR s.id IS NULL OR NOT s.grabar OR NOT s.activo OR COALESCE(array_length(s.camaras,1),0) = 0
     OR c.fecha IS NULL OR c.hora_inicio IS NULL OR c.hora_fin IS NULL OR c.hora_fin <= c.hora_inicio OR COALESCE(cancelado,false) THEN
    UPDATE grabaciones SET estado = 'cancelada', updated_at = now() WHERE clase_id = c.id AND estado = 'pendiente';
    RETURN;
  END IF;

  d := ((c.fecha + c.hora_inicio)::timestamp AT TIME ZONE 'America/Argentina/Salta') - make_interval(mins => COALESCE(s.margen_min,5));
  h := ((c.fecha + c.hora_fin)::timestamp    AT TIME ZONE 'America/Argentina/Salta') + make_interval(mins => COALESCE(s.margen_min,5));

  -- cámaras que ya no corresponden (cambió la sala): se cancelan solo si seguían pendientes
  UPDATE grabaciones SET estado = 'cancelada', updated_at = now()
   WHERE clase_id = c.id AND estado = 'pendiente' AND (sala_id IS DISTINCT FROM c.sala_id OR NOT (camara = ANY (s.camaras)));

  INSERT INTO grabaciones (clase_id, sala_id, camara, desde, hasta, estado)
  SELECT c.id, c.sala_id, cam, d, h, 'pendiente' FROM unnest(s.camaras) AS cam
  ON CONFLICT (clase_id, camara) DO UPDATE
     SET sala_id = EXCLUDED.sala_id, desde = EXCLUDED.desde, hasta = EXCLUDED.hasta,
         estado = 'pendiente', intentos = 0, error = NULL,
         archivo = NULL, tamano_bytes = NULL, duracion_seg = NULL, url = NULL, updated_at = now()
   WHERE grabaciones.estado IN ('pendiente','cancelada')
      -- reprogramada: si cambió el tramo o la sala, una grabación ya terminada, sin video, con error o descartada
      -- corresponde a otro horario y se vuelve a pedir. Las que están en curso (grabando/descargando/subiendo) no se tocan.
      OR (grabaciones.estado IN ('listo','lista','sin_video','error','descartada')
          AND (grabaciones.desde IS DISTINCT FROM EXCLUDED.desde
               OR grabaciones.hasta IS DISTINCT FROM EXCLUDED.hasta
               OR grabaciones.sala_id IS DISTINCT FROM EXCLUDED.sala_id));
END $$;

CREATE OR REPLACE FUNCTION public.trg_grabaciones_clase() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.grabaciones_sync_clase(NEW.id);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_grabaciones_clase ON curso_clases;
CREATE TRIGGER trg_grabaciones_clase AFTER INSERT OR UPDATE OF sala_id, fecha, hora_inicio, hora_fin ON curso_clases
  FOR EACH ROW EXECUTE FUNCTION public.trg_grabaciones_clase();
-- Al borrar una clase, sus grabaciones se borran solas (ON DELETE CASCADE).

-- Si se cancela el curso, las pendientes se cancelan
CREATE OR REPLACE FUNCTION public.trg_grabaciones_curso() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.estado = 'Cancelado' AND OLD.estado IS DISTINCT FROM 'Cancelado' THEN
    UPDATE grabaciones SET estado = 'cancelada', updated_at = now()
     WHERE estado = 'pendiente' AND clase_id IN (SELECT id FROM curso_clases WHERE curso_id = NEW.id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_grabaciones_curso ON cursos;
CREATE TRIGGER trg_grabaciones_curso AFTER UPDATE OF estado ON cursos
  FOR EACH ROW EXECUTE FUNCTION public.trg_grabaciones_curso();

-- Si cambian las cámaras o el margen de una sala, se rearman las clases que todavía no se grabaron (de hoy en adelante)
CREATE OR REPLACE FUNCTION public.trg_grabaciones_sala() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE x uuid;
BEGIN
  IF NEW.camaras IS DISTINCT FROM OLD.camaras OR NEW.margen_min IS DISTINCT FROM OLD.margen_min
     OR NEW.grabar IS DISTINCT FROM OLD.grabar OR NEW.activo IS DISTINCT FROM OLD.activo THEN
    FOR x IN SELECT id FROM curso_clases WHERE sala_id = NEW.id AND fecha >= (now() AT TIME ZONE 'America/Argentina/Salta')::date LOOP
      PERFORM public.grabaciones_sync_clase(x);
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_grabaciones_sala ON salas;
CREATE TRIGGER trg_grabaciones_sala AFTER UPDATE ON salas FOR EACH ROW EXECUTE FUNCTION public.trg_grabaciones_sala();

-- Puesta al día: clases de hoy en adelante que ya tienen sala y horario
SELECT public.grabaciones_sync_clase(id) FROM curso_clases
 WHERE sala_id IS NOT NULL AND fecha >= (now() AT TIME ZONE 'America/Argentina/Salta')::date;

-- ── 4. Bucket privado y permisos de lectura ──
INSERT INTO storage.buckets (id, name, public) VALUES ('grabaciones', 'grabaciones', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- El primer tramo de la ruta es el id de la clase. Lo ve un admin o un instructor de ese curso (nadie más).
CREATE OR REPLACE FUNCTION public.puede_ver_grabacion(obj text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE seg text := split_part(obj, '/', 1); cid uuid;
BEGIN
  IF seg !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN false; END IF;
  cid := seg::uuid;
  IF public.es_admin_panel() THEN RETURN true; END IF;
  IF public.es_instructor() THEN RETURN public.inst_mi_clase(cid); END IF;
  RETURN false;
END $$;
GRANT EXECUTE ON FUNCTION public.puede_ver_grabacion(text) TO authenticated;

DROP POLICY IF EXISTS "lectura grabaciones autorizadas" ON storage.objects;
CREATE POLICY "lectura grabaciones autorizadas" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'grabaciones' AND public.puede_ver_grabacion(name));
-- No hay política de INSERT/UPDATE/DELETE para usuarios: los videos los sube el programa de la PC de las cámaras
-- con una URL de subida firmada que entrega la función `grabaciones-equipo` (clave propia del equipo).

-- Controles
-- SELECT nombre, camaras FROM salas ORDER BY nombre;
-- SELECT estado, count(*) FROM grabaciones GROUP BY 1;
-- SELECT id, public FROM storage.buckets WHERE id = 'grabaciones';
