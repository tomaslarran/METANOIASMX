-- Las liquidaciones del Banco Macro ya cargadas pasan a «cerrado» (cargo bancario): siguen en el Libro IVA, sin figurar como deuda.
UPDATE comprobantes_compra SET estado='cerrado', updated_at=now()
WHERE regexp_replace(coalesce(cuit,''),'[^0-9]','','g')='30500010084' AND fecha>='2026-07-01' AND estado<>'cerrado';
-- Control: tiene que dar 16 cargos bancarios cerrados
SELECT estado, count(*) FROM comprobantes_compra
WHERE regexp_replace(coalesce(cuit,''),'[^0-9]','','g')='30500010084' AND fecha>='2026-07-01' GROUP BY 1;
