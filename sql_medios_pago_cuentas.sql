-- Vincula la cuenta contable de los medios de pago de una sola sociedad que no la tenían (30 Nov 2026).
-- Sin vínculo, el panel adivinaba la cuenta por el nombre (desde v160 también por el tipo de medio).
-- «Efectivo» y «Terceros» son de las dos sociedades: no se vinculan (cada sociedad tiene su propio plan de cuentas);
-- el panel usa 1.1.01.001 / 1.1.01.005 de la sociedad que paga.
-- CAJA USD POINTERS no se vincula: POINTERS todavía no tiene la cuenta 1.1.01.007 (se crea sola la primera vez que se use).
UPDATE medios_pago m
SET cuenta_contable_id = p.id
FROM (VALUES
  ('c3376866-a861-4cc5-bb4f-63062e4c7683'::uuid, '1.1.01.001', 'SUDES'),    -- CAJA PESOS SUDES
  ('bb3459cb-20a0-4eea-9b90-96fdaca496da'::uuid, '1.1.01.001', 'POINTERS'), -- CAJA PESOS POINTERS
  ('37b8cf3a-0254-4b6c-bc85-e0dfa9a7deb1'::uuid, '1.1.01.007', 'SUDES'),    -- CAJA USD SUDES
  ('869c5575-f4d1-4faf-ac4e-bff3be2d0a23'::uuid, '2.1.01.002', 'SUDES'),    -- ECHEQ MACRO SUDES
  ('fb10f2da-aa6d-41d4-8438-9afca1bfe843'::uuid, '2.1.01.002', 'POINTERS')  -- ECHEQ MACRO POINTERS
) AS v(medio_id, codigo, sociedad)
JOIN plan_cuentas p ON p.codigo = v.codigo AND p.sociedad = v.sociedad
WHERE m.id = v.medio_id AND m.cuenta_contable_id IS NULL;
-- Debe decir «UPDATE 5».
