-- Fenix reemplazó el cheque final de $120.000.000 (vto 30/03/2027) de cada sociedad por 6 Echeq de $20.000.000,
-- emitidos el 19/11/2026 (listado «Cheques Emitidos y Endosados» de Medicina Integral Fenix SRL, CUIT 30714513504).
-- Los cheques de $120M no tenían asientos (no estaban en la cartera al 30/06). Los Echeq nuevos quedan «Pendiente»,
-- con el mismo concepto de Cash Flow, y SIN la marca [EN CARTERA 30/06]: al cobrar cada factura se eligen en
-- 🧮 Contabilizar cobro → Cheques de terceros en cartera, y al depositarlos desde Cobranzas pasan al banco.
-- Correr UNA vez en Supabase → SQL Editor (si ya están cargados, no duplica).
BEGIN;

INSERT INTO cf_cobranzas (nombre, tipo, remitente, librador, librador_cuit, sociedad, monto, fecha_emision, fecha_vencimiento,
                          numero_cheque, estado, concepto_id, notas)
SELECT v.nombre, 'ECheque', 'Med Integral Fenix', 'MEDICINA INTEGRAL FENIX SRL', '30714513504', v.sociedad, 20000000,
       '2026-11-19', v.vto::date, v.nro, 'Pendiente', v.concepto::uuid, 'Reemplaza el cheque final de $120M (Echeq emitido 19/11/2026)'
FROM (VALUES
  ('Echeq Fenix Feb-27',  'SUDES',    '2027-02-28', '71207707', 'f9063032-e2e7-41c3-bd29-57ede8aebc52'),
  ('Echeq Fenix Mar-27',  'SUDES',    '2027-03-30', '71207756', 'f9063032-e2e7-41c3-bd29-57ede8aebc52'),
  ('Echeq Fenix Abr-27',  'SUDES',    '2027-04-30', '71207777', 'f9063032-e2e7-41c3-bd29-57ede8aebc52'),
  ('Echeq Fenix May-27',  'SUDES',    '2027-05-30', '71207818', 'f9063032-e2e7-41c3-bd29-57ede8aebc52'),
  ('Echeq Fenix Jun-27',  'SUDES',    '2027-06-30', '71207852', 'f9063032-e2e7-41c3-bd29-57ede8aebc52'),
  ('Echeq Fenix Jul-27',  'SUDES',    '2027-07-30', '71207887', 'f9063032-e2e7-41c3-bd29-57ede8aebc52'),
  ('Echeq Fenix Feb-27 POINTERS', 'POINTERS', '2027-02-28', '71208015', '53fab093-c6a9-4034-8f00-840df646bc3f'),
  ('Echeq Fenix Mar-27 POINTERS', 'POINTERS', '2027-03-30', '71208032', '53fab093-c6a9-4034-8f00-840df646bc3f'),
  ('Echeq Fenix Abr-27 POINTERS', 'POINTERS', '2027-04-30', '71208048', '53fab093-c6a9-4034-8f00-840df646bc3f'),
  ('Echeq Fenix May-27 POINTERS', 'POINTERS', '2027-05-30', '71208067', '53fab093-c6a9-4034-8f00-840df646bc3f'),
  ('Echeq Fenix Jun-27 POINTERS', 'POINTERS', '2027-06-30', '71208093', '53fab093-c6a9-4034-8f00-840df646bc3f'),
  ('Echeq Fenix Jul-27 POINTERS', 'POINTERS', '2027-07-30', '71208113', '53fab093-c6a9-4034-8f00-840df646bc3f')
) AS v(nombre, sociedad, vto, nro, concepto)
WHERE NOT EXISTS (SELECT 1 FROM cf_cobranzas c WHERE c.numero_cheque = v.nro);

-- Se quitan los dos cheques de $120M (sin asientos). Para deshacer: volver a cargarlos con estos datos:
--   SUDES    108189ee-4232-4f91-9d4f-716fb296bd45 «Cheque Fenix Mar-27 FINAL»          $120.000.000 vto 2027-03-30 concepto f9063032…
--   POINTERS 5caa5797-e279-484a-8247-ad860ce58acf «Cheque Fenix Mar-27 FINAL POINTERS» $120.000.000 vto 2027-03-30 concepto 53fab093…
DELETE FROM cf_cobranzas
WHERE id IN ('108189ee-4232-4f91-9d4f-716fb296bd45', '5caa5797-e279-484a-8247-ad860ce58acf')
  AND estado = 'Pendiente'
  AND NOT EXISTS (SELECT 1 FROM asientos_contables a WHERE a.origen_id = cf_cobranzas.id);

COMMIT;
-- Control: SELECT sociedad, count(*), sum(monto) FROM cf_cobranzas WHERE numero_cheque LIKE '7120%' GROUP BY 1;  → 6 y $120.000.000 por sociedad
