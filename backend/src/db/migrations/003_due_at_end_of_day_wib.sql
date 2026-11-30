-- Iterasi 2: date-only deadlines used to be stored as 17:00 UTC (= 00:00 WIB the NEXT day),
-- which showed up one day late in the UI. Move them to 23:59 WIB of the intended day (16:59 UTC).
UPDATE tickets
SET due_at = due_at - INTERVAL '1 minute'
WHERE due_at IS NOT NULL
  AND (due_at AT TIME ZONE 'UTC')::time = TIME '17:00:00';
