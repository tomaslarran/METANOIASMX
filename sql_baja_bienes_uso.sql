-- Baja de bienes de uso (siniestro, venta o desuso) — 11 Dic 2026
-- Cuentas que usa el botón «Dar de baja» de Contabilidad → Bienes de uso, en SUDES y POINTERS:
--   1.1.05.006  Indemnización de seguros a cobrar (activo)
--   4.3.01.001  Resultado por baja de bienes de uso (ganancia)
--   5.5.01.001  Pérdida por siniestro y baja de bienes de uso
-- Idempotente: se puede correr más de una vez.

BEGIN;

-- Activo: indemnización a cobrar
INSERT INTO plan_cuentas (codigo, nombre, tipo, nivel, naturaleza, imputable, activa, sociedad, cuenta_padre_id)
SELECT '1.1.05.006', 'Indemnización de seguros a cobrar', 'activo', 4, 'deudora', true, true, p.sociedad, p.id
FROM plan_cuentas p
WHERE p.codigo='1.1.05' AND p.sociedad IN ('SUDES','POINTERS')
  AND NOT EXISTS (SELECT 1 FROM plan_cuentas x WHERE x.codigo='1.1.05.006' AND x.sociedad=p.sociedad);

-- Ingresos: 4.3 Otros ingresos → 4.3.01 → 4.3.01.001
INSERT INTO plan_cuentas (codigo, nombre, tipo, nivel, naturaleza, imputable, activa, sociedad, cuenta_padre_id)
SELECT '4.3', 'Otros ingresos', 'ingreso', 2, 'acreedora', false, true, p.sociedad, p.id
FROM plan_cuentas p WHERE p.codigo='4' AND p.sociedad IN ('SUDES','POINTERS')
  AND NOT EXISTS (SELECT 1 FROM plan_cuentas x WHERE x.codigo='4.3' AND x.sociedad=p.sociedad);
INSERT INTO plan_cuentas (codigo, nombre, tipo, nivel, naturaleza, imputable, activa, sociedad, cuenta_padre_id)
SELECT '4.3.01', 'Resultados por bienes de uso', 'ingreso', 3, 'acreedora', false, true, p.sociedad, p.id
FROM plan_cuentas p WHERE p.codigo='4.3' AND p.sociedad IN ('SUDES','POINTERS')
  AND NOT EXISTS (SELECT 1 FROM plan_cuentas x WHERE x.codigo='4.3.01' AND x.sociedad=p.sociedad);
INSERT INTO plan_cuentas (codigo, nombre, tipo, nivel, naturaleza, imputable, activa, sociedad, cuenta_padre_id)
SELECT '4.3.01.001', 'Resultado por baja de bienes de uso (ganancia)', 'ingreso', 4, 'acreedora', true, true, p.sociedad, p.id
FROM plan_cuentas p WHERE p.codigo='4.3.01' AND p.sociedad IN ('SUDES','POINTERS')
  AND NOT EXISTS (SELECT 1 FROM plan_cuentas x WHERE x.codigo='4.3.01.001' AND x.sociedad=p.sociedad);

-- Egresos: 5.5 Otros egresos → 5.5.01 → 5.5.01.001
INSERT INTO plan_cuentas (codigo, nombre, tipo, nivel, naturaleza, imputable, activa, sociedad, cuenta_padre_id)
SELECT '5.5', 'Otros egresos', 'egreso', 2, 'deudora', false, true, p.sociedad, p.id
FROM plan_cuentas p WHERE p.codigo='5' AND p.sociedad IN ('SUDES','POINTERS')
  AND NOT EXISTS (SELECT 1 FROM plan_cuentas x WHERE x.codigo='5.5' AND x.sociedad=p.sociedad);
INSERT INTO plan_cuentas (codigo, nombre, tipo, nivel, naturaleza, imputable, activa, sociedad, cuenta_padre_id)
SELECT '5.5.01', 'Resultados por bienes de uso', 'egreso', 3, 'deudora', false, true, p.sociedad, p.id
FROM plan_cuentas p WHERE p.codigo='5.5' AND p.sociedad IN ('SUDES','POINTERS')
  AND NOT EXISTS (SELECT 1 FROM plan_cuentas x WHERE x.codigo='5.5.01' AND x.sociedad=p.sociedad);
INSERT INTO plan_cuentas (codigo, nombre, tipo, nivel, naturaleza, imputable, activa, sociedad, cuenta_padre_id)
SELECT '5.5.01.001', 'Pérdida por siniestro y baja de bienes de uso', 'egreso', 4, 'deudora', true, true, p.sociedad, p.id
FROM plan_cuentas p WHERE p.codigo='5.5.01' AND p.sociedad IN ('SUDES','POINTERS')
  AND NOT EXISTS (SELECT 1 FROM plan_cuentas x WHERE x.codigo='5.5.01.001' AND x.sociedad=p.sociedad);

COMMIT;

-- Control: deben salir 7 filas por sociedad
SELECT sociedad, codigo, nombre FROM plan_cuentas
WHERE codigo IN ('1.1.05.006','4.3','4.3.01','4.3.01.001','5.5','5.5.01','5.5.01.001')
ORDER BY sociedad, codigo;
