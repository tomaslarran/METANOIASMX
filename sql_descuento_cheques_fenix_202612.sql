-- Descuento de cheques de Fenix en el Banco Macro + alta contable de los 12 Echeq de Fenix del 19/11/2026.
-- Correr UNA vez en Supabase → SQL Editor. Si algo ya existe, no lo duplica.
--
-- 1) Los 12 Echeq (6 por sociedad, $20M c/u, emitidos el 19/11/2026, reemplazan al cheque final de $120M) solo estaban en
--    Cobranzas, sin asiento. Se registran con el mismo criterio que los cheques del balance al 30/06:
--    Debe 1.1.01.005 Cheques de terceros en cartera / Haber 2.1.07.001 Anticipos de clientes. Quedan marcados
--    «[EN CARTERA: anticipo de cliente]»: al facturar cada mes, 🧮 Contabilizar cobro → ese cheque aplica el anticipo
--    (Debe Anticipos / Haber Deudores), igual que los del balance.
-- 2) Liquidaciones del Macro (descuento CPD con recurso, tasa vencida):
--    SUDES    op. 130-9894825,  fecha valor 19/11/2026: cheque 70963662 (Dic-26, $20M).
--    POINTERS op. 130-10016378, fecha valor 10/12/2026: cheque 70963707 (Ene-27) + Echeq 71208015 (Feb-27), $40M.
--    Debe Banco (neto) + Intereses pagados + IVA CF 10,5% (sobre el interés) + Percepción IVA / Haber 1.1.01.010
--    «Cheques de terceros descontados» (regularizadora, saldo acreedor): es con recurso, así que el cheque sigue en la cartera
--    hasta que vence. Al vencer sin rechazo, el panel asienta solo la baja (Debe 1.1.01.010 / Haber 1.1.01.005) al abrir Cash Flow.
--    Los cheques quedan «Descontado» con la marca [DESCONTADO CON RECURSO]; el anticipo se aplica igual al facturar el mes.
-- Criterio a confirmar con María: interés entero a gasto en el mes del descuento.
-- Deshacer: anulado=true en los asientos con origen 'echeq_anticipo_recibido' y 'cheque_descuento', y volver los
-- cheques a «Pendiente» sin fecha de cobro (y sacar la marca de las notas).

BEGIN;

-- El panel ya ofrece el estado «Descontado» pero la base no lo aceptaba
ALTER TABLE cf_cobranzas DROP CONSTRAINT IF EXISTS cf_cobranzas_estado_check;
ALTER TABLE cf_cobranzas ADD CONSTRAINT cf_cobranzas_estado_check
  CHECK (estado IN ('Pendiente','Cobrado','Vencido','Endosado','Descontado'));

-- Cuenta regularizadora de la cartera, en las dos sociedades
INSERT INTO plan_cuentas (codigo, nombre, tipo, nivel, naturaleza, imputable, activa, sociedad, cuenta_padre_id)
SELECT '1.1.01.010', 'Cheques de terceros descontados (regularizadora)', 'activo', 4, 'acreedora', true, true, p.sociedad, p.id
FROM plan_cuentas p
WHERE p.codigo='1.1.01' AND p.sociedad IN ('SUDES','POINTERS')
  AND NOT EXISTS (SELECT 1 FROM plan_cuentas x WHERE x.codigo='1.1.01.010' AND x.sociedad=p.sociedad);

DO $$
DECLARE
  r record; v_id uuid;
  cta_cart uuid; cta_ant uuid;
  tag text := '[EN CARTERA: anticipo de cliente]';
BEGIN
  -- 1) Alta de los 12 Echeq como anticipo de cliente
  FOR r IN SELECT * FROM cf_cobranzas WHERE numero_cheque IN
    ('71207707','71207756','71207777','71207818','71207852','71207887',
     '71208015','71208032','71208048','71208067','71208093','71208113')
  LOOP
    IF EXISTS (SELECT 1 FROM asientos_contables WHERE origen='echeq_anticipo_recibido' AND origen_id=r.id AND NOT anulado) THEN
      CONTINUE;
    END IF;
    SELECT id INTO cta_cart FROM plan_cuentas WHERE codigo='1.1.01.005' AND sociedad=r.sociedad;
    SELECT id INTO cta_ant  FROM plan_cuentas WHERE codigo='2.1.07.001' AND sociedad=r.sociedad;
    IF cta_cart IS NULL OR cta_ant IS NULL THEN RAISE EXCEPTION 'Faltan cuentas en %', r.sociedad; END IF;
    INSERT INTO asientos_contables (fecha, sociedad, tipo, origen, origen_id, descripcion, creado_por)
    VALUES ('2026-11-19', r.sociedad, 'ajuste', 'echeq_anticipo_recibido', r.id,
            'Echeq recibido de Medicina Integral Fenix N° '||r.numero_cheque||' (vto '||to_char(r.fecha_vencimiento,'DD/MM/YYYY')||') — anticipo de cliente', 'Tomás')
    RETURNING id INTO v_id;
    INSERT INTO asientos_movimientos (asiento_id, cuenta_id, debe, haber, descripcion) VALUES
      (v_id, cta_cart, r.monto, 0, 'Cheques de terceros en cartera'),
      (v_id, cta_ant,  0, r.monto, 'Anticipos de clientes — Fenix');
    IF position(tag in coalesce(r.notas,''))=0 THEN
      UPDATE cf_cobranzas SET notas=trim(coalesce(notas,'')||' '||tag), updated_at=now() WHERE id=r.id;
    END IF;
  END LOOP;
END $$;

-- 2) Asientos de los descuentos
CREATE TEMP TABLE _desc (soc text, fecha date, op text, cheque_ref uuid, banco text, neto numeric, interes numeric, iva numeric, percep numeric, nominal numeric, cheques text) ON COMMIT DROP;
INSERT INTO _desc VALUES
  ('SUDES',    '2026-11-19', '130-9894825',
   '686ce5e5-a53f-4846-930e-3d52267ba698', '1.1.01.002', 19418085.55,  519566.47,  54554.48,  7793.50, 20000000, 'cheque 70963662 (vto 21/12/2026)'),
  ('POINTERS', '2026-12-10', '130-10016378',
   'fc6e001a-3e83-473f-8ee4-df7f73da5c52', '1.1.01.003', 37668282.86, 2081890.31, 218598.48, 31228.35, 40000000, 'cheque 70963707 (vto 20/01/2027) y Echeq 71208015 (vto 01/03/2027)');

DO $$
DECLARE d record; v_id uuid;
  c_bco uuid; c_int uuid; c_iva uuid; c_per uuid; c_cart uuid;
BEGIN
  FOR d IN SELECT * FROM _desc LOOP
    IF round(d.neto+d.interes+d.iva+d.percep,2) <> d.nominal THEN RAISE EXCEPTION 'No cuadra % %', d.soc, d.op; END IF;
    IF EXISTS (SELECT 1 FROM asientos_contables WHERE origen='cheque_descuento' AND origen_id=d.cheque_ref AND NOT anulado) THEN
      RAISE NOTICE 'Descuento % ya asentado', d.op; CONTINUE;
    END IF;
    SELECT id INTO c_bco  FROM plan_cuentas WHERE codigo=d.banco       AND sociedad=d.soc;
    SELECT id INTO c_int  FROM plan_cuentas WHERE codigo='5.3.01.001'  AND sociedad=d.soc;
    SELECT id INTO c_iva  FROM plan_cuentas WHERE codigo='1.1.03.012'  AND sociedad=d.soc;
    SELECT id INTO c_per  FROM plan_cuentas WHERE codigo='1.1.03.003'  AND sociedad=d.soc;
    SELECT id INTO c_cart FROM plan_cuentas WHERE codigo='1.1.01.010'  AND sociedad=d.soc; -- regularizadora
    IF c_bco IS NULL OR c_int IS NULL OR c_iva IS NULL OR c_per IS NULL OR c_cart IS NULL THEN RAISE EXCEPTION 'Faltan cuentas en %', d.soc; END IF;
    INSERT INTO asientos_contables (fecha, sociedad, tipo, origen, origen_id, descripcion, creado_por)
    VALUES (d.fecha, d.soc, 'ajuste', 'cheque_descuento', d.cheque_ref,
            'Descuento de cheques Fenix — Banco Macro op. '||d.op||' — '||d.cheques, 'Tomás')
    RETURNING id INTO v_id;
    INSERT INTO asientos_movimientos (asiento_id, cuenta_id, debe, haber, descripcion) VALUES
      (v_id, c_bco,  d.neto,    0, 'Neto acreditado'),
      (v_id, c_int,  d.interes, 0, 'Interés del descuento'),
      (v_id, c_iva,  d.iva,     0, 'IVA 10,5% sobre el interés'),
      (v_id, c_per,  d.percep,  0, 'Percepción IVA'),
      (v_id, c_cart, 0, d.nominal,  'Cheques de terceros descontados (con recurso)');
  END LOOP;
END $$;

-- Cheques descontados: estado, fecha valor, N° de cheque (los físicos no lo tenían) y nota
UPDATE cf_cobranzas SET estado='Descontado', fecha_cobro='2026-11-19', medio_cobro='Descuento bancario',
  numero_cheque=coalesce(numero_cheque,'70963662'),
  notas=trim(coalesce(notas,'')||' [DESCONTADO CON RECURSO] Macro op. 130-9894825 (19/11/2026)'), updated_at=now()
WHERE id='686ce5e5-a53f-4846-930e-3d52267ba698' AND estado='Pendiente';

UPDATE cf_cobranzas SET estado='Descontado', fecha_cobro='2026-12-10', medio_cobro='Descuento bancario',
  numero_cheque=coalesce(numero_cheque,'70963707'),
  notas=trim(coalesce(notas,'')||' [DESCONTADO CON RECURSO] Macro op. 130-10016378 (10/12/2026)'), updated_at=now()
WHERE id='fc6e001a-3e83-473f-8ee4-df7f73da5c52' AND estado='Pendiente';

UPDATE cf_cobranzas SET estado='Descontado', fecha_cobro='2026-12-10', medio_cobro='Descuento bancario',
  notas=trim(coalesce(notas,'')||' [DESCONTADO CON RECURSO] Macro op. 130-10016378 (10/12/2026)'), updated_at=now()
WHERE id='be0410a5-5f54-47e8-bcaf-b4db318af941' AND estado='Pendiente';

COMMIT;

-- Control (resultado esperado):
--   cartera 1.1.01.005: SUDES 160.000.000 · POINTERS 160.000.000 (incluye los descontados hasta su vencimiento)
--   regularizadora 1.1.01.010: SUDES -20.000.000 · POINTERS -40.000.000  → neto SUDES 140M, POINTERS 120M
--   anticipos 2.1.07.001: SUDES -160.000.000 · POINTERS -160.000.000
-- SELECT pc.sociedad, pc.codigo, sum(m.debe-m.haber) saldo
-- FROM asientos_movimientos m JOIN asientos_contables a ON a.id=m.asiento_id JOIN plan_cuentas pc ON pc.id=m.cuenta_id
-- WHERE NOT a.anulado AND pc.codigo IN ('1.1.01.005','1.1.01.010','2.1.07.001') GROUP BY 1,2 ORDER BY 1,2;
