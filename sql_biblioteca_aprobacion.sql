-- Biblioteca: los instructores pueden aprobar los resúmenes de los programas (no editarlos).
-- El agente de cursos solo usa los aprobados. Correr en Supabase → SQL Editor (se puede repetir).
ALTER TABLE public.biblioteca_documentos ADD COLUMN IF NOT EXISTS resumen_aprobado_por text;
ALTER TABLE public.biblioteca_documentos ADD COLUMN IF NOT EXISTS resumen_aprobado_en timestamptz;

CREATE OR REPLACE FUNCTION public.biblioteca_aprobar(p_doc uuid, p_aprobar boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_rol text; v_nombre text;
BEGIN
  SELECT u.rol, u.nombre INTO v_rol, v_nombre FROM usuarios u
   WHERE lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email')) AND coalesce(u.estado,'') <> 'suspendido' LIMIT 1;
  IF v_rol IS NULL OR v_rol NOT IN ('admin','instructor') THEN
    RAISE EXCEPTION 'No tenés permiso para aprobar resúmenes';
  END IF;
  UPDATE biblioteca_documentos SET
      resumen_estado       = CASE WHEN p_aprobar THEN 'aprobado' ELSE 'borrador' END,
      resumen_aprobado_por = CASE WHEN p_aprobar THEN v_nombre END,
      resumen_aprobado_en  = CASE WHEN p_aprobar THEN now() END,
      updated_at = now()
   WHERE id = p_doc AND coalesce(resumen,'') <> ''
     AND (v_rol = 'admin' OR (coleccion = 'programa_practica' AND visibilidad IN ('todos','admin_instructor')));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese resumen no existe o no lo podés aprobar';
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.biblioteca_aprobar(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.biblioteca_aprobar(uuid, boolean) TO authenticated;
