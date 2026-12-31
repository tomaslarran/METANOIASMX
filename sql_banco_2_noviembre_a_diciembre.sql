-- Correr DESPUÉS de importar de ARCA el archivo de noviembre de POINTERS y el de SUDES.
-- Las liquidaciones del banco de noviembre se computan en el Libro IVA de diciembre (noviembre ya se envió).
UPDATE comprobantes_compra SET fecha_imputacion='2026-12-01', updated_at=now()
WHERE regexp_replace(coalesce(cuit,''),'[^0-9]','','g')='30500010084' AND fecha BETWEEN '2026-11-01' AND '2026-11-30';
-- Las 3 liquidaciones de SUDES con fecha 31/08 quedaron imputadas a septiembre: vuelven a agosto (septiembre ya trae las reemitidas).
UPDATE comprobantes_compra SET fecha_imputacion='2026-08-31', updated_at=now()
WHERE regexp_replace(coalesce(cuit,''),'[^0-9]','','g')='30500010084' AND fecha='2026-08-31' AND sociedad='SUDES';

-- Control: POINTERS 4 y SUDES 5
SELECT sociedad, count(*) AS liquidaciones, sum(iva) AS iva FROM comprobantes_compra
WHERE regexp_replace(coalesce(cuit,''),'[^0-9]','','g')='30500010084' AND fecha BETWEEN '2026-11-01' AND '2026-11-30' AND fecha_imputacion='2026-12-01'
GROUP BY sociedad ORDER BY sociedad;
