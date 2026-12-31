-- 1) Las liquidaciones del Banco Macro ya cargadas pasan a «cerrado» (cargo bancario: van al Libro IVA, no son deuda).
-- 2) IVA y percepción de los intereses de préstamos de noviembre: salen de «Intereses pagados» y pasan a crédito fiscal
--    (liquidaciones POINTERS 1007-20101 y SUDES 1007-20119). Se computa en diciembre. No duplica si se corre de nuevo.
BEGIN;
UPDATE comprobantes_compra SET estado='cerrado', updated_at=now()
WHERE regexp_replace(coalesce(cuit,''),'[^0-9]','','g')='30500010084' AND fecha>='2026-07-01' AND estado<>'cerrado';

DO $$
DECLARE d record; v_as uuid; c_iva uuid; c_per uuid; c_int uuid;
BEGIN
  FOR d IN SELECT * FROM (VALUES ('POINTERS','1007-20101',80744.97,11489.37),('SUDES','1007-20119',31817.09,4545.30)) t(soc,liq,iva,perc) LOOP
    IF EXISTS (SELECT 1 FROM asientos_contables WHERE origen='iva_prestamos' AND sociedad=d.soc AND NOT anulado AND descripcion LIKE '%'||d.liq||'%') THEN CONTINUE; END IF;
    SELECT id INTO c_iva FROM plan_cuentas WHERE codigo='1.1.03.012' AND sociedad=d.soc;
    SELECT id INTO c_per FROM plan_cuentas WHERE codigo='1.1.03.003' AND sociedad=d.soc;
    SELECT id INTO c_int FROM plan_cuentas WHERE codigo='5.3.01.001' AND sociedad=d.soc;
    IF c_iva IS NULL OR c_per IS NULL OR c_int IS NULL THEN RAISE EXCEPTION 'Faltan cuentas en %', d.soc; END IF;
    INSERT INTO asientos_contables (fecha,sociedad,tipo,origen,origen_id,descripcion,creado_por)
    VALUES ('2026-12-01',d.soc,'ajuste','iva_prestamos',gen_random_uuid(),'IVA de intereses de préstamos de noviembre a crédito fiscal — liquidación Banco Macro '||d.liq,'Tomás') RETURNING id INTO v_as;
    INSERT INTO asientos_movimientos (asiento_id,cuenta_id,debe,haber,descripcion) VALUES
      (v_as,c_iva,d.iva,0,'IVA 10,5% sobre intereses'),
      (v_as,c_per,d.perc,0,'Percepción IVA'),
      (v_as,c_int,0,d.iva+d.perc,'Sale de intereses pagados');
  END LOOP;
END $$;
COMMIT;

-- Control: 16 liquidaciones cerradas y 2 asientos (92.234,34 y 36.362,39)
SELECT 'liquidaciones '||estado AS control, count(*)::numeric AS valor FROM comprobantes_compra
  WHERE regexp_replace(coalesce(cuit,''),'[^0-9]','','g')='30500010084' AND fecha>='2026-07-01' GROUP BY estado
UNION ALL
SELECT 'asiento '||a.sociedad, sum(m.debe) FROM asientos_contables a JOIN asientos_movimientos m ON m.asiento_id=a.id
  WHERE a.origen='iva_prestamos' AND NOT a.anulado GROUP BY a.sociedad;
