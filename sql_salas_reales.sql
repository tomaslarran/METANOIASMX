-- Salas reales de la sede España 1440 (17 Dic 2026). Cámara N = canal DN de iVMS (en la grabadora, canal 32+N).
-- Renombra las 3 provisorias (conservan su id: la práctica que ya tenía sala sigue vinculada) y suma 2 nuevas. Idempotente.
UPDATE salas SET nombre='Sala Frente (estaciones)', camaras='{4,5,6}', sede='España 1440', grabar=true, margen_min=5
 WHERE nombre='Sala cámaras 4 a 6';
UPDATE salas SET nombre='Sala Central (RCP)', camaras='{7,8,9,10}', sede='España 1440', grabar=true, margen_min=5,
       notas='9 y 10 son domos' WHERE nombre LIKE 'Sala cámaras 7 a 10%';
UPDATE salas SET nombre='Sala Multipropósito (camillas)', camaras='{11,12,13,14,15}', sede='España 1440', grabar=true, margen_min=5,
       notas='15 es domo' WHERE nombre='Sala cámaras 13 y 14';
INSERT INTO salas (nombre, camaras, sede, grabar, margen_min) VALUES
  ('Consultorio', '{16}', 'España 1440', true, 5),
  ('Microcirugía', '{18,19}', 'España 1440', true, 5)
ON CONFLICT (nombre) DO NOTHING;
SELECT nombre, camaras, grabar, margen_min FROM salas ORDER BY nombre;
