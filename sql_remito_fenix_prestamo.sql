-- Remito SUDES R-0001-00000001 (Fenix): pasa a PRÉSTAMO y queda vinculado al remito oficial de Finnegans
-- R 0002-00000001 (11/12/2026), que es el que firmó el receptor. No cambia el stock (préstamo también descuenta).
UPDATE remitos
SET tipo = 'prestamo',
    observaciones = 'Material entregado en préstamo como muestra, exclusivamente para práctica en simulación. Sin valor comercial. No apto para uso en pacientes (insumos vencidos y equipos usados). '
                 || 'Remito oficial: R 0002-00000001 emitido por Finnegans el 11/12/2026, firmado de conformidad por el receptor (original en papel; foto en remitos_firmados/).'
WHERE sociedad = 'SUDES' AND numero = 'R-0001-00000001' AND estado = 'emitido';

SELECT numero, tipo, estado, observaciones FROM remitos WHERE sociedad='SUDES' AND numero='R-0001-00000001';
