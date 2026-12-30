-- Movimientos del 30/12/2026 entre SUDES y POINTERS. Correr UNA vez en Supabase → SQL Editor (no duplica).
-- 1) SUDES devuelve $20.000.000 a POINTERS entregándole el cheque Fenix Ene-27 de SUDES (N° 70963695).
-- 2) POINTERS lo descuenta en el Macro (op. 130-10133358): neto 19.582.630,80 + interés 372.651,07 + IVA 39.128,36 + percepción 5.589,77.
-- 3) POINTERS presta a SUDES $7.000.000 y $2.000.000 por transferencia.
BEGIN;

DO $$
DECLARE
  chq record; v_nuevo uuid; v_as uuid; v_bm uuid; r record;
  fecha0 date := '2026-12-30';
  tag_desc text := '[DESCONTADO CON RECURSO] Macro op. 130-10133358 (30/12/2026)';
BEGIN
  -- cuenta de una sociedad (corta si falta)
  CREATE OR REPLACE FUNCTION pg_temp.cta(s text, c text) RETURNS uuid LANGUAGE plpgsql AS $f$
  DECLARE i uuid; BEGIN SELECT id INTO i FROM plan_cuentas WHERE codigo=c AND sociedad=s;
    IF i IS NULL THEN RAISE EXCEPTION 'Falta la cuenta % en %', c, s; END IF; RETURN i; END $f$;

  -- 1 y 2) Cheque
  SELECT * INTO chq FROM cf_cobranzas WHERE sociedad='SUDES' AND nombre='Cheque Fenix Ene-27' AND estado='Pendiente';
  IF FOUND THEN
    UPDATE cf_cobranzas SET estado='Endosado', endosado_a='POINTERS SAS', endosado_cuit='30716965852', endosado_en=fecha0,
      numero_cheque='70963695', updated_at=now() WHERE id=chq.id;

    INSERT INTO cf_cobranzas (sociedad, nombre, tipo, monto, estado, remitente, librador, librador_cuit, numero_cheque,
                              fecha_vencimiento, fecha_cobro, medio_cobro, notas)
    VALUES ('POINTERS','Cheque Fenix Ene-27 (recibido de SUDES)', chq.tipo, chq.monto, 'Descontado', chq.remitente,
            'MEDICINA INTEGRAL FENIX SRL','30714513504','70963695', chq.fecha_vencimiento, fecha0, 'Descuento bancario', tag_desc)
    RETURNING id INTO v_nuevo;

    INSERT INTO asientos_contables (fecha,sociedad,tipo,origen,origen_id,descripcion,creado_por)
    VALUES (fecha0,'SUDES','ajuste','endoso_sociedades',chq.id,'Devolución de préstamo a POINTERS SAS con el cheque Fenix N° 70963695 (vto 20/01/2027)','Tomás') RETURNING id INTO v_as;
    INSERT INTO asientos_movimientos (asiento_id,cuenta_id,debe,haber,descripcion) VALUES
      (v_as, pg_temp.cta('SUDES','2.1.02.002'), chq.monto, 0, 'Préstamo de POINTERS'),
      (v_as, pg_temp.cta('SUDES','1.1.01.005'), 0, chq.monto, 'Cheque entregado');

    INSERT INTO asientos_contables (fecha,sociedad,tipo,origen,origen_id,descripcion,creado_por)
    VALUES (fecha0,'POINTERS','ajuste','endoso_sociedades',v_nuevo,'SUDES SAS devuelve préstamo con el cheque Fenix N° 70963695 (vto 20/01/2027)','Tomás') RETURNING id INTO v_as;
    INSERT INTO asientos_movimientos (asiento_id,cuenta_id,debe,haber,descripcion) VALUES
      (v_as, pg_temp.cta('POINTERS','1.1.01.005'), chq.monto, 0, 'Cheque recibido'),
      (v_as, pg_temp.cta('POINTERS','1.1.07.001'), 0, chq.monto, 'Préstamo a SUDES');

    INSERT INTO asientos_contables (fecha,sociedad,tipo,origen,origen_id,descripcion,creado_por)
    VALUES (fecha0,'POINTERS','ajuste','cheque_descuento',v_nuevo,'Descuento de cheque Fenix — Banco Macro op. 130-10133358 — cheque 70963695 (vto 20/01/2027)','Tomás') RETURNING id INTO v_as;
    INSERT INTO asientos_movimientos (asiento_id,cuenta_id,debe,haber,descripcion) VALUES
      (v_as, pg_temp.cta('POINTERS','1.1.01.003'), 19582630.80, 0, 'Neto acreditado'),
      (v_as, pg_temp.cta('POINTERS','5.3.01.001'),   372651.07, 0, 'Interés del descuento'),
      (v_as, pg_temp.cta('POINTERS','1.1.03.012'),    39128.36, 0, 'IVA 10,5% sobre el interés'),
      (v_as, pg_temp.cta('POINTERS','1.1.03.003'),     5589.77, 0, 'Percepción IVA'),
      (v_as, pg_temp.cta('POINTERS','1.1.01.010'), 0, 20000000, 'Cheques de terceros descontados (con recurso)');
    INSERT INTO banco_movimientos (sociedad,fecha,concepto,importe,saldo,conciliado,referencia,asiento_id)
    VALUES ('POINTERS',fecha0,'Descuento cheque Fenix 70963695 — op. 130-10133358',19582630.80,NULL,false,'130-10133358',v_as);
  END IF;

  -- 3) Préstamos por transferencia
  FOR r IN SELECT * FROM (VALUES (7000000::numeric,'PRST-20261230-A'),(2000000::numeric,'PRST-20261230-B')) t(monto,ref) LOOP
    IF EXISTS (SELECT 1 FROM banco_movimientos WHERE referencia=r.ref) THEN CONTINUE; END IF;

    INSERT INTO banco_movimientos (sociedad,fecha,concepto,importe,saldo,conciliado,referencia)
    VALUES ('POINTERS',fecha0,'Préstamo a SUDES SAS — transferencia',-r.monto,NULL,false,r.ref) RETURNING id INTO v_bm;
    INSERT INTO asientos_contables (fecha,sociedad,tipo,origen,origen_id,descripcion,creado_por)
    VALUES (fecha0,'POINTERS','ajuste','prestamo_sociedades',v_bm,'Préstamo de POINTERS SAS a SUDES SAS — transferencia bancaria','Tomás') RETURNING id INTO v_as;
    INSERT INTO asientos_movimientos (asiento_id,cuenta_id,debe,haber,descripcion) VALUES
      (v_as, pg_temp.cta('POINTERS','1.1.07.001'), r.monto, 0, 'Préstamo a SUDES'),
      (v_as, pg_temp.cta('POINTERS','1.1.01.003'), 0, r.monto, 'Salida del banco');
    UPDATE banco_movimientos SET asiento_id=v_as WHERE id=v_bm;

    INSERT INTO banco_movimientos (sociedad,fecha,concepto,importe,saldo,conciliado,referencia)
    VALUES ('SUDES',fecha0,'Préstamo de POINTERS SAS — transferencia',r.monto,NULL,false,r.ref) RETURNING id INTO v_bm;
    INSERT INTO asientos_contables (fecha,sociedad,tipo,origen,origen_id,descripcion,creado_por)
    VALUES (fecha0,'SUDES','ajuste','prestamo_sociedades',v_bm,'Préstamo de POINTERS SAS a SUDES SAS — transferencia bancaria','Tomás') RETURNING id INTO v_as;
    INSERT INTO asientos_movimientos (asiento_id,cuenta_id,debe,haber,descripcion) VALUES
      (v_as, pg_temp.cta('SUDES','1.1.01.002'), r.monto, 0, 'Ingreso al banco'),
      (v_as, pg_temp.cta('SUDES','2.1.02.002'), 0, r.monto, 'Préstamo de POINTERS');
    UPDATE banco_movimientos SET asiento_id=v_as WHERE id=v_bm;
  END LOOP;
END $$;

COMMIT;

-- Control: préstamo entre sociedades. Tiene que dar 49.125.055,66 en las dos (una deudora, otra acreedora)
SELECT p.sociedad, p.codigo, sum(m.debe-m.haber) AS saldo
FROM asientos_movimientos m JOIN asientos_contables a ON a.id=m.asiento_id JOIN plan_cuentas p ON p.id=m.cuenta_id
WHERE NOT a.anulado AND p.codigo IN ('1.1.07.001','2.1.02.002') GROUP BY 1,2 ORDER BY 1;
