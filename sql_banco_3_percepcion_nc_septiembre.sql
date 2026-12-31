-- Las 6 notas de crédito del banco de septiembre tenían la percepción de IVA en «otros impuestos»: pasa a percepción,
-- para que reste contra las liquidaciones reemitidas.
UPDATE comprobantes_compra SET percepcion_iva=otros_impuestos, otros_impuestos=0, updated_at=now()
WHERE regexp_replace(coalesce(cuit,''),'[^0-9]','','g')='30500010084' AND tipo='NC-A' AND fecha='2026-09-03'
  AND coalesce(otros_impuestos,0)>0 AND coalesce(percepcion_iva,0)=0;
-- Control: POINTERS 2.947,74 y SUDES 2.455,22
SELECT sociedad, sum(percepcion_iva) AS percepcion_nc FROM comprobantes_compra
WHERE regexp_replace(coalesce(cuit,''),'[^0-9]','','g')='30500010084' AND tipo='NC-A' AND fecha='2026-09-03' GROUP BY sociedad;
