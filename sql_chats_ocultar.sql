-- Chats internos: eliminar una conversación solo de la lista propia (10 Dic 2026)
-- Cada mensaje guarda a quién se le ocultó; la otra persona lo sigue viendo.
ALTER TABLE mensajes_internos ADD COLUMN IF NOT EXISTS oculto_para uuid[] DEFAULT '{}';
