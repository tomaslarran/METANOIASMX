-- Remito SUDES R-0001-00000001 — entrega a Medicina Integral Fenix (11/12/2026)
-- Muestra para uso de práctica en entrenamiento simulado. Correr DESPUÉS de sql_remitos.sql.
-- Descuenta 1 del stock de Surgicel 1946 y 1941 (los demás ítems no estaban en el inventario).
-- Idempotente: si el remito ya existe no hace nada. El PDF ya está generado: Remito_SUDES_R-0001-00000001_Fenix.pdf
DO $$
DECLARE v_id uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM remitos WHERE sociedad='SUDES' AND numero='R-0001-00000001') THEN
    RAISE NOTICE 'El remito ya existe'; RETURN;
  END IF;
  INSERT INTO remitos (sociedad, numero, tipo, fecha, contraparte_nombre, contraparte_cuit, contraparte_domicilio, motivo, observaciones, mueve_stock, creado_por)
  VALUES ('SUDES','R-0001-00000001','entrega','2026-12-11','MEDICINA INTEGRAL FENIX S.R.L.','30-71451350-4','Güemes 990, Salta',
          'Muestra para uso de práctica en entrenamiento simulado',
          'Material entregado como muestra exclusivamente para práctica en simulación. No apto para uso en pacientes (insumos vencidos y equipos usados).',
          true,'Tomás')
  RETURNING id INTO v_id;
  INSERT INTO remito_items (remito_id, orden, inventario_id, codigo, descripcion, cantidad, serie, estado_item) VALUES
  (v_id, 0, NULL, NULL, 'Pinza Harmonic ACE (Ethicon Endo-Surgery), marcadas «FENIX»', 2, NULL, 'Usada'),
  (v_id, 1, NULL, NULL, 'Pinza Harmonic ACE (Ethicon Endo-Surgery), con nombre escrito', 1, NULL, 'Usada'),
  (v_id, 2, NULL, NULL, 'Pieza de mano Harmonic (Ethicon) con cable integrado', 2, NULL, 'Usada'),
  (v_id, 3, NULL, NULL, 'Tijera Harmonic Focus (Ethicon)', 1, NULL, 'Usada'),
  (v_id, 4, NULL, NULL, 'Tijera Harmonic Focus+ Long (Ethicon)', 1, NULL, 'Usada'),
  (v_id, 5, NULL, NULL, 'Vaina / instrumento laparoscópico largo (con cinta azul)', 1, NULL, 'Usado'),
  (v_id, 6, NULL, NULL, 'Llave de torque «2-Clicks» Harmonic', 1, NULL, 'Usada'),
  (v_id, 7, NULL, NULL, 'Perilla de rotación Harmonic (suelta)', 1, NULL, 'Usada'),
  (v_id, 8, 'a3741bae-b484-41e5-a72a-152eca793774'::uuid, '1946', 'Surgicel Nu-Knit 6in x 9in (15,2 x 22,9 cm)', 1, NULL, 'Vencido, solo simulación'),
  (v_id, 9, 'a6f24708-6d3a-4424-93d4-7409b2b73032'::uuid, '1941', 'Surgicel Nu-Knit endoscópico 1in x 3.5in (2,54 x 8,89 cm)', 1, NULL, 'Vencido, solo simulación'),
  (v_id, 10, NULL, '1953', 'Surgicel original 2in x 3in (5,1 x 7,6 cm)', 1, NULL, 'Vencido, solo simulación'),
  (v_id, 11, NULL, '1962', 'Surgicel Fibrillar 2in x 4in (5,1 x 10,2 cm)', 1, NULL, 'Vencido, solo simulación'),
  (v_id, 12, NULL, '411961', 'Surgicel Fibrillar 2,5 x 5,1 cm', 1, NULL, 'Vencido, solo simulación'),
  (v_id, 13, NULL, NULL, 'Spongostan Dental 1 x 1 x 1 cm (Ethicon / Ferrosan)', 8, NULL, 'Vencido 15/11/2021, solo simulación');
  UPDATE inventario SET stock_actual=GREATEST(0,stock_actual-1), stock_disponible=GREATEST(0,stock_disponible-1), updated_at=now()
   WHERE id IN ('a3741bae-b484-41e5-a72a-152eca793774','a6f24708-6d3a-4424-93d4-7409b2b73032');
END $$;

SELECT r.numero, count(i.*) AS items, sum(i.cantidad) AS unidades FROM remitos r JOIN remito_items i ON i.remito_id=r.id
WHERE r.sociedad='SUDES' AND r.numero='R-0001-00000001' GROUP BY r.numero;
