-- Datos de garantía de cada bien de uso (pedido de Tomás, 01/12/2026: los simuladores de Delec hay que
-- inscribirlos en la app del fabricante para activar la garantía).
-- Correr UNA vez en Supabase → SQL Editor.
ALTER TABLE bienes_uso ADD COLUMN IF NOT EXISTS marca_modelo text;              -- ej. «Laerdal SimMan 3G», «CAE Ares»
ALTER TABLE bienes_uso ADD COLUMN IF NOT EXISTS garantia_desde date;            -- inicio de la garantía (entrega o activación)
ALTER TABLE bienes_uso ADD COLUMN IF NOT EXISTS garantia_hasta date;            -- vencimiento de la garantía
ALTER TABLE bienes_uso ADD COLUMN IF NOT EXISTS garantia_registrada boolean DEFAULT false;  -- ya se inscribió en la app / web del fabricante
ALTER TABLE bienes_uso ADD COLUMN IF NOT EXISTS garantia_detalle text;          -- app o web donde se registró, usuario, N° de registro, contacto del servicio técnico
