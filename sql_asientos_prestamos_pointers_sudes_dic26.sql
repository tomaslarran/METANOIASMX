  -- Préstamos de POINTERS a SUDES de diciembre 2026: estaban en banco sin asiento.
  --   01/12 $7.500.000 y 10/12 $20.000.000
  -- POINTERS: Debe 1.1.07.001 Préstamo a SUDES  / Haber 1.1.01.003 Banco Macro POINTERS
  -- SUDES:    Debe 1.1.01.002 Banco Macro SUDES / Haber 2.1.02.002 Préstamo de POINTERS
  -- Correr en Supabase → SQL Editor. Se puede correr más de una vez: no duplica.
  DO $$
  DECLARE
    r record;
    v_id uuid;
    v_debe uuid;
    v_haber uuid;
    v_n int := 0;
  BEGIN
    FOR r IN
      SELECT b.id, b.sociedad, b.fecha, abs(b.importe) AS monto
      FROM banco_movimientos b
      WHERE b.id IN (
        'e32380b6-0f6a-4ae8-8388-877c8c3e207b',  -- POINTERS 01/12
        '5caa98c8-8684-40b9-a2f5-93ffb63fdca8',  -- SUDES    01/12
        'adb66e42-2e50-4cd1-ba7c-4a58cc8b16af',  -- POINTERS 10/12
        '4dabfe45-9692-4200-ad30-3dab550421fb')  -- SUDES    10/12
      ORDER BY b.fecha, b.sociedad
    LOOP
      IF EXISTS (SELECT 1 FROM asientos_contables WHERE origen = 'prestamo_sociedades' AND origen_id::text = r.id::text AND NOT anulado) THEN
        CONTINUE;
      END IF;
  
      SELECT id INTO v_debe FROM plan_cuentas
        WHERE sociedad = r.sociedad AND codigo = CASE r.sociedad WHEN 'POINTERS' THEN '1.1.07.001' ELSE '1.1.01.002' END;
      SELECT id INTO v_haber FROM plan_cuentas
        WHERE sociedad = r.sociedad AND codigo = CASE r.sociedad WHEN 'POINTERS' THEN '1.1.01.003' ELSE '2.1.02.002' END;
      IF v_debe IS NULL OR v_haber IS NULL THEN
        RAISE EXCEPTION 'Falta una cuenta en el plan de %', r.sociedad;
      END IF;
  
      INSERT INTO asientos_contables (fecha, sociedad, tipo, origen, origen_id, descripcion, creado_por)
      VALUES (r.fecha, r.sociedad, 'ajuste', 'prestamo_sociedades', r.id,
              'Préstamo de POINTERS SAS a SUDES SAS — transferencia bancaria', 'Tomás')
      RETURNING id INTO v_id;
  
      INSERT INTO asientos_movimientos (asiento_id, cuenta_id, debe, haber, descripcion) VALUES
        (v_id, v_debe,  r.monto, 0, CASE r.sociedad WHEN 'POINTERS' THEN 'Préstamo a SUDES' ELSE 'Ingreso al banco' END),
        (v_id, v_haber, 0, r.monto, CASE r.sociedad WHEN 'POINTERS' THEN 'Salida del banco' ELSE 'Préstamo de POINTERS' END);
  
      UPDATE banco_movimientos SET asiento_id = v_id WHERE id = r.id;
      v_n := v_n + 1;
    END LOOP;
    RAISE NOTICE 'Asientos creados: %', v_n;
  END $$;
  
  -- Control: tienen que aparecer 4 filas, con el mismo importe en debe y haber
  SELECT a.fecha, a.sociedad, sum(m.debe) AS debe, sum(m.haber) AS haber
  FROM asientos_contables a JOIN asientos_movimientos m ON m.asiento_id = a.id
  WHERE a.origen = 'prestamo_sociedades' AND NOT a.anulado
  GROUP BY a.id, a.fecha, a.sociedad
  ORDER BY a.fecha, a.sociedad;
