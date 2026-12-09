-- Reuniones agendadas con Google Meet desde el panel (función reunion-meet).
ALTER TABLE reuniones ADD COLUMN IF NOT EXISTS inicio timestamptz;
ALTER TABLE reuniones ADD COLUMN IF NOT EXISTS invitados text[];
ALTER TABLE reuniones ADD COLUMN IF NOT EXISTS meet_url text;
ALTER TABLE reuniones ADD COLUMN IF NOT EXISTS google_event_id text;
