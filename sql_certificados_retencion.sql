-- Certificados de retención de Ganancias emitidos por SICORE: PDF guardado en la orden de pago y fecha de envío al proveedor
ALTER TABLE ordenes_pago ADD COLUMN IF NOT EXISTS certificado_retencion_path text;
ALTER TABLE ordenes_pago ADD COLUMN IF NOT EXISTS certificado_enviado_en timestamptz;
