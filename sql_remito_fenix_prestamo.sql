-- Remito SUDES R-0001-00000001 (Fenix): queda como ENTREGA (el material no se devuelve) y vinculado al remito oficial
-- de Finnegans R 0002-00000001 (11/12/2026), firmado por el receptor, que dice «préstamo» por error. No cambia el stock.
UPDATE remitos
SET tipo = 'entrega',
    observaciones = 'Material entregado como muestra (no se devuelve), exclusivamente para práctica en simulación. Sin valor comercial. No apto para uso en pacientes (insumos vencidos y equipos usados). '
                 || 'Remito oficial: R 0002-00000001 emitido por Finnegans el 11/12/2026, firmado de conformidad por el receptor (figura como préstamo por error: el material no se devuelve). Original en papel; foto en remitos_firmados/.'
WHERE sociedad = 'SUDES' AND numero = 'R-0001-00000001' AND estado = 'emitido';

SELECT numero, tipo, estado, observaciones FROM remitos WHERE sociedad='SUDES' AND numero='R-0001-00000001';
