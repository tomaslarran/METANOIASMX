-- Factura A 0006-00001872 de Mariana Abraham (SUDES, 15/10/2026, $427.041): la pagó VALENTINA CON SU PLATA.
-- Se había registrado con el medio «Terceros» (cheque de terceros) y salió contra Caja con un egreso de caja.
-- Corrección (mismo criterio que la cuenta puente de socios, como los pagos de CIGI Motos de POINTERS):
--   • el asiento de pago pasa de Haber Caja 1.1.01.001 a Haber 2.1.05.001 Aportes de Socios - SUDES
--   • se borra el egreso de caja (esa plata nunca salió de la caja)
--   • se registra el aporte de Valentina en aportes_socios (queda en Cuentas Corrientes → 🤝 Socios para devolvérselo)
--   • el pago queda con medio «Aporte Socios SUDES»
-- Para deshacer: volver la línea 8bb4a471… a la cuenta de caja, recrear el egreso 98b0d7e3… (datos abajo) y borrar el aporte.
--   Egreso borrado: SUDES 2026-10-15 egreso $427.041 «Fact. A N°0006-00001872 — MARIANA ALEJANDRA ABRAHAM», categoría Proveedor,
--   medio Terceros, creado por Valentina, obs «Terceros · Pago por valentina pero no corresponde "adelanto" · comp-f009281b-812a-4361-9403-70161cf95070»
-- Correr UNA vez en Supabase → SQL Editor, todo junto.
BEGIN;

UPDATE asientos_movimientos
SET cuenta_id = '003a86b1-8ca7-4c25-b177-9f1fef10afec'          -- 2.1.05.001 Aportes de Socios - SUDES
WHERE id = '8bb4a471-290b-418e-b3e0-7b7d1bf62330'
  AND asiento_id = '9fcea8a1-033c-4d39-8aea-f86a7c499402';

DELETE FROM caja_movimientos WHERE id = '98b0d7e3-e439-466d-bc25-3c8d53d44d9e';

INSERT INTO aportes_socios (tipo, fecha, monto, concepto, sociedad, socio_id, creado_por, comprobante_id)
SELECT 'aporte', '2026-10-15', 427041, 'Fact. A N°0006-00001872 — MARIANA ALEJANDRA ABRAHAM', 'SUDES',
       'bf770f1b-20a1-46a8-8815-7ab70a3382a9', 'Valentina', 'f009281b-812a-4361-9403-70161cf95070'
WHERE NOT EXISTS (SELECT 1 FROM aportes_socios WHERE comprobante_id = 'f009281b-812a-4361-9403-70161cf95070');

UPDATE comprobante_pagos
SET medio = 'Aporte Socios SUDES', tipo_medio = 'cuenta_socio',
    observaciones = 'Pagado por Valentina con su plata (corregido 30/11/2026; antes figuraba Terceros/caja)'
WHERE id = '53882b88-b421-4332-9d28-b7acdd29ee5a';

COMMIT;
-- Control: SELECT pc.codigo, m.debe, m.haber FROM asientos_movimientos m JOIN plan_cuentas pc ON pc.id=m.cuenta_id
--          WHERE m.asiento_id='9fcea8a1-033c-4d39-8aea-f86a7c499402';   → 2.1.01.001 Debe 427.041 / 2.1.05.001 Haber 427.041
