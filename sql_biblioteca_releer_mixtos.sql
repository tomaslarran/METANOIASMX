-- Tres programas quedaron como "leídos" con solo 1 a 3 páginas (PDF con la resolución en texto y el resto escaneado).
-- Vuelven a "sin texto" para que el botón "Leer con IA" lea las páginas que faltan, y se borra su resumen incompleto.
UPDATE biblioteca_documentos
SET texto_estado = 'sin_texto', resumen = NULL, resumen_estado = 'sin_resumen', resumen_actualizado_en = NULL, updated_at = now()
WHERE left(id::text, 8) IN ('1811939f', 'db520f71', 'f5afd5bc');

SELECT titulo, paginas, texto_estado, resumen_estado FROM biblioteca_documentos
WHERE left(id::text, 8) IN ('1811939f', 'db520f71', 'f5afd5bc');
