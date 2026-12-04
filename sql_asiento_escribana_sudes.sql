-- Asiento que falta: pago en efectivo a la escribana por certificación de firmas de contratos
-- (SUDES, 27/11/2026, $40.000, sin factura). Se cargó como gasto en Caja → Registrar movimiento,
-- que crea el movimiento de caja pero no el asiento. Correr UNA sola vez; si ya existe, no hace nada.
-- Cuenta de gasto: 5.2.02.001 Honorarios y asesoramiento profesional (criterio provisorio, sin comprobante).
DO $$
DECLARE v_id uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM asientos_contables WHERE origen='caja_gasto' AND origen_id='d8c9d010-b72e-401f-9827-c062fcc68c6f' AND NOT anulado) THEN
    RAISE NOTICE 'Ya existe, no se hace nada'; RETURN;
  END IF;
  INSERT INTO asientos_contables (fecha, sociedad, tipo, origen, origen_id, descripcion, creado_por)
  VALUES ('2026-11-27', 'SUDES', 'ajuste', 'caja_gasto', 'd8c9d010-b72e-401f-9827-c062fcc68c6f',
          'Escribana — certificación de firmas de contratos (efectivo, sin factura)', 'Tomás')
  RETURNING id INTO v_id;
  INSERT INTO asientos_movimientos (asiento_id, cuenta_id, debe, haber, descripcion) VALUES
    (v_id, '71dd80b0-ca98-4f21-8e5b-89151ad1be6c', 40000, 0, 'Honorarios escribana'), -- 5.2.02.001
    (v_id, 'daf0fb51-56dc-47cb-9501-96c86e135621', 0, 40000, 'Caja');                 -- 1.1.01.001 Caja SUDES
  RAISE NOTICE 'Asiento creado: %', v_id;
END $$;
