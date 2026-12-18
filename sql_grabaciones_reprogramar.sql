-- ════════════════════════════════════════════════════════════════════════════
-- Grabaciones: reprogramar una clase (18 Dic 2026)
-- Problema: al cambiar la fecha o el horario de una clase, las filas de `grabaciones` que ya no estaban
-- «pendiente» (listo, sin_video, error, descartada) conservaban el tramo viejo y su video.
-- 1) La función de sincronización ahora las vuelve a pedir si cambió el tramo o la sala.
-- 2) Corrección de datos de la Jornada UNT (Laparo, Capacitación, Keri) movida al 18/12/2026.
-- Se puede correr más de una vez.
-- ════════════════════════════════════════════════════════════════════════════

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

-- Corrección de las 12 grabaciones de la Jornada UNT (cámaras 4 a 15) → pendientes del 18/12/2026 09:10–13:10 (Salta, ±5 min)
UPDATE grabaciones
   SET estado = 'pendiente',
       desde = '2026-12-18 12:05:00+00', hasta = '2026-12-18 16:15:00+00',
       intentos = 0, error = NULL, archivo = NULL, tamano_bytes = NULL, duracion_seg = NULL, url = NULL,
       updated_at = now()
 WHERE clase_id IN ('921873ce-d6e6-4569-a91b-d764be783a5e',   -- Laparo (Sala Frente, cámaras 4–6)
                    '4f153a6d-9233-4068-ab5c-72e77910dc41',   -- Capacitación (Sala Central, cámaras 7–10)
                    '0dcba1bf-5cd5-49c4-945a-e21af8095c6a');  -- Keri (Sala Multipropósito, cámaras 11–15)

-- Control: tienen que salir 12 filas, todas pendientes, del 18/12
SELECT c.nombre, g.camara, g.estado, g.desde, g.hasta, g.archivo
  FROM grabaciones g JOIN curso_clases c ON c.id = g.clase_id
 WHERE g.clase_id IN ('921873ce-d6e6-4569-a91b-d764be783a5e','4f153a6d-9233-4068-ab5c-72e77910dc41','0dcba1bf-5cd5-49c4-945a-e21af8095c6a')
 ORDER BY c.nombre, g.camara;
