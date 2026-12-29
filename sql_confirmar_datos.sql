-- Confirmación de datos de instructores por enlace personal. Correr en Supabase → SQL Editor (se puede repetir).
CREATE TABLE IF NOT EXISTS public.confirmaciones_instructor (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instructor_id uuid REFERENCES public.instructores(id) ON DELETE CASCADE,  -- vacío en las pruebas
  token_hash text NOT NULL UNIQUE,          -- del enlace solo se guarda la huella
  email text,
  prueba boolean NOT NULL DEFAULT false,
  creado_por text,
  enviado_en timestamptz,
  vence_en timestamptz NOT NULL,
  abierto_en timestamptz,
  respondido_en timestamptz,
  cambios jsonb,                            -- lo que se aplicó: {campo:{antes,despues}}
  pendientes jsonb,                         -- lo que espera aprobación
  revisado_por text,
  revisado_en timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS confirmaciones_instructor_idx ON public.confirmaciones_instructor (instructor_id, created_at DESC);
ALTER TABLE public.confirmaciones_instructor ENABLE ROW LEVEL SECURITY;
-- Solo lectura para administradores; escribe únicamente la función (service role)
DROP POLICY IF EXISTS confirmaciones_admin ON public.confirmaciones_instructor;
CREATE POLICY confirmaciones_admin ON public.confirmaciones_instructor FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.usuarios u WHERE lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email')) AND u.rol = 'admin'));
SELECT asistente_refrescar_permisos();
