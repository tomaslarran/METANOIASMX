-- Detalle que se imprime en la Factura B 0005-00000001 de SUDES al Ministerio (no cambia nada de lo informado a ARCA)
UPDATE facturas_emitidas
SET items=jsonb_set(items,'{0,descripcion}',to_jsonb('Correspondiente al proporcional del mes de diciembre de 2026 del Contrato de Capacitación, Entrenamiento y Simulación Médica celebrado entre el Ministerio de Salud Pública de la Provincia de Salta y SUDES S.A.S., para la prestación de un servicio especializado de capacitación y entrenamiento con simulación interactiva médica destinado a médicos residentes y profesionales especialistas dependientes del Ministerio. Aprobado por Resolución N° 2173 del Ministerio de Salud Pública, de fecha 01/12/2026, Expte. N° 244523/25 - código 321, con vigencia de seis meses a partir del 01/12/2026.'::text)), updated_at=now()
WHERE id='531c2ff6-5a18-4223-bdf1-79ead9c9cfca';
-- Control
SELECT pto_vta, cbte_numero, total, items->0->>'descripcion' AS detalle FROM facturas_emitidas WHERE id='531c2ff6-5a18-4223-bdf1-79ead9c9cfca';
