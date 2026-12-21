-- ════════════════════════════════════════════════════════════════════════════
-- Biblioteca y programas (21 Dic 2026)
--   · Contrato con el Ministerio, programa de residencias (Excel), programas por residencia/práctica
--   · Biblioteca general (libros, guías, artículos) con texto indexado por página
-- Cada documento guarda: archivo (bucket privado «biblioteca»), resumen (para el agente de cursos) y texto por página
-- (búsqueda de texto completo + enlace directo a la página citada).
-- Seguro de correr más de una vez.
-- ════════════════════════════════════════════════════════════════════════════

-- Rol del usuario logueado (por email), sin pisarse con la RLS de «usuarios»
CREATE OR REPLACE FUNCTION public.bib_rol() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.rol FROM usuarios u
  WHERE lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email')) LIMIT 1
$$;

-- ── Documentos ──
CREATE TABLE IF NOT EXISTS public.biblioteca_documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coleccion text NOT NULL CHECK (coleccion IN ('contrato_ministerio','programa_residencias','programa_practica','biblioteca')),
  titulo text NOT NULL,
  descripcion text,
  autor text,
  categoria text,                       -- libro, guía, artículo, protocolo… (biblioteca) o tipo de programa
  version text,
  vigente boolean NOT NULL DEFAULT true,
  visibilidad text NOT NULL DEFAULT 'todos' CHECK (visibilidad IN ('todos','admin_instructor','admin')),
  -- Asociación del programa con la residencia / práctica
  institucion text,                     -- hospital (cursos.msp_hospital)
  curso_id uuid REFERENCES public.cursos(id) ON DELETE SET NULL,   -- residencia
  clase_id uuid REFERENCES public.curso_clases(id) ON DELETE SET NULL, -- práctica
  instructor_id uuid REFERENCES public.instructores(id) ON DELETE SET NULL,
  instructor_nombre text,
  -- Archivo
  archivo_bucket text NOT NULL DEFAULT 'biblioteca',
  archivo_path text NOT NULL,
  archivo_nombre text,
  mime text,
  tamano_bytes bigint,
  paginas int,
  -- Texto indexado
  texto_estado text NOT NULL DEFAULT 'pendiente' CHECK (texto_estado IN ('pendiente','listo','sin_texto','error')),
  -- Resumen que lee el agente en vez del documento completo
  resumen text,
  resumen_estado text NOT NULL DEFAULT 'sin_resumen' CHECK (resumen_estado IN ('sin_resumen','borrador','aprobado')),
  resumen_actualizado_en timestamptz,
  subido_por text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS biblioteca_doc_coleccion_idx ON public.biblioteca_documentos (coleccion, vigente);
CREATE INDEX IF NOT EXISTS biblioteca_doc_curso_idx ON public.biblioteca_documentos (curso_id);
CREATE UNIQUE INDEX IF NOT EXISTS biblioteca_doc_path_uq ON public.biblioteca_documentos (archivo_bucket, archivo_path);

-- ── Texto por página (PDF: página; Word: sección; Excel: bloque de filas de una hoja) ──
CREATE TABLE IF NOT EXISTS public.biblioteca_paginas (
  doc_id uuid NOT NULL REFERENCES public.biblioteca_documentos(id) ON DELETE CASCADE,
  pagina int NOT NULL,
  etiqueta text,                        -- p. ej. nombre de la hoja de Excel
  texto text NOT NULL DEFAULT '',
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('spanish', coalesce(texto,''))) STORED,
  PRIMARY KEY (doc_id, pagina)
);
CREATE INDEX IF NOT EXISTS biblioteca_paginas_tsv_idx ON public.biblioteca_paginas USING gin (tsv);

-- ── Búsqueda de texto completo (corre con los permisos de quien la llama: respeta la RLS) ──
-- El fragmento marca las coincidencias con << y >>.
CREATE OR REPLACE FUNCTION public.biblioteca_buscar(q text, colecciones text[] DEFAULT NULL, lim int DEFAULT 30)
RETURNS TABLE(doc_id uuid, titulo text, coleccion text, pagina int, etiqueta text, fragmento text, rank real)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT p.doc_id, d.titulo, d.coleccion, p.pagina, p.etiqueta,
         ts_headline('spanish', p.texto, websearch_to_tsquery('spanish', q),
                     'MaxFragments=2,MaxWords=30,MinWords=10,StartSel=<<,StopSel=>>'),
         ts_rank(p.tsv, websearch_to_tsquery('spanish', q))
  FROM biblioteca_paginas p
  JOIN biblioteca_documentos d ON d.id = p.doc_id
  WHERE p.tsv @@ websearch_to_tsquery('spanish', q)
    AND d.vigente
    AND (colecciones IS NULL OR d.coleccion = ANY(colecciones))
  ORDER BY 7 DESC
  LIMIT least(coalesce(lim, 30), 100)
$$;

-- ── RLS ──
ALTER TABLE public.biblioteca_documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.biblioteca_paginas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bib_doc_leer ON public.biblioteca_documentos;
CREATE POLICY bib_doc_leer ON public.biblioteca_documentos FOR SELECT TO authenticated USING (
  public.bib_rol() = 'admin'
  OR (public.bib_rol() IS NOT NULL
      AND public.bib_rol() NOT IN ('ministerio','proveedor')
      AND (visibilidad = 'todos' OR (visibilidad = 'admin_instructor' AND public.bib_rol() = 'instructor')))
);
DROP POLICY IF EXISTS bib_doc_admin ON public.biblioteca_documentos;
CREATE POLICY bib_doc_admin ON public.biblioteca_documentos FOR ALL TO authenticated
  USING (public.bib_rol() = 'admin') WITH CHECK (public.bib_rol() = 'admin');

DROP POLICY IF EXISTS bib_pag_leer ON public.biblioteca_paginas;
CREATE POLICY bib_pag_leer ON public.biblioteca_paginas FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.biblioteca_documentos d WHERE d.id = doc_id));   -- hereda la RLS del documento
DROP POLICY IF EXISTS bib_pag_admin ON public.biblioteca_paginas;
CREATE POLICY bib_pag_admin ON public.biblioteca_paginas FOR ALL TO authenticated
  USING (public.bib_rol() = 'admin') WITH CHECK (public.bib_rol() = 'admin');

-- ── Archivos: bucket privado ──
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('biblioteca', 'biblioteca', false, 104857600)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 104857600;

DROP POLICY IF EXISTS "biblioteca lectura" ON storage.objects;
CREATE POLICY "biblioteca lectura" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'biblioteca'
         AND (public.bib_rol() = 'admin'   -- el admin siempre (también al subir, antes de que exista la fila del documento)
              OR EXISTS (SELECT 1 FROM public.biblioteca_documentos d WHERE d.archivo_path = name)));  -- el resto, solo si puede ver el documento
DROP POLICY IF EXISTS "biblioteca escritura admin" ON storage.objects;
CREATE POLICY "biblioteca escritura admin" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'biblioteca' AND public.bib_rol() = 'admin');
DROP POLICY IF EXISTS "biblioteca edicion admin" ON storage.objects;
CREATE POLICY "biblioteca edicion admin" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'biblioteca' AND public.bib_rol() = 'admin');
DROP POLICY IF EXISTS "biblioteca borrado admin" ON storage.objects;
CREATE POLICY "biblioteca borrado admin" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'biblioteca' AND public.bib_rol() = 'admin');


-- ── Huella del archivo (detecta repetidos al cargar carpetas) ──
ALTER TABLE public.biblioteca_documentos ADD COLUMN IF NOT EXISTS sha256 text;
CREATE INDEX IF NOT EXISTS biblioteca_doc_sha_idx ON public.biblioteca_documentos (sha256);

-- Permisos del asistente / conector de consulta (para que pueda leer las tablas nuevas)
SELECT asistente_refrescar_permisos();

-- Controles:
--   select coleccion, count(*) from biblioteca_documentos group by 1;
--   select * from biblioteca_buscar('simulación', null, 5);
