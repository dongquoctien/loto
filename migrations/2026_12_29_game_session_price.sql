-- =============================================
-- Store the price per sheet on each game session
-- Date: 2026-12-29
-- Run BEFORE starting the new backend (TypeORM sync is off in production)
-- =============================================

ALTER TABLE game_sessions ADD COLUMN price_per_sheet INT NULL;

-- Freeze finished rounds at the current room price, so a later price change
-- no longer rewrites their money. Rows left NULL fall back to the room price.
UPDATE game_sessions gs
  INNER JOIN rooms r ON r.id = gs.room_id
  SET gs.price_per_sheet = r.price_per_sheet, gs.updated_at = gs.updated_at
  WHERE gs.status = 'finished';
