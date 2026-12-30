-- Pasa a aguinaldo los 4 pagos del 30/12/2026 que quedaron cargados como sueldo de enero 2027.
WITH movidos AS (
  UPDATE cf_pagos_empleados SET periodo='2026-12-SAC', updated_at=now()
  WHERE periodo='2027-01' AND fecha_pago='2026-12-30' AND pagado
  RETURNING id
), asientos AS (
  UPDATE asientos_contables a SET descripcion=replace(replace(a.descripcion,'Sueldo:','Aguinaldo:'),'2027-01','2026-12-SAC')
  FROM movidos m WHERE a.origen='pago_empleado' AND a.origen_id::text=m.id::text AND NOT coalesce(a.anulado,false)
  RETURNING a.id
)
SELECT (SELECT count(*) FROM movidos) AS pagos, (SELECT count(*) FROM asientos) AS asientos;
