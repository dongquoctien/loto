-- Rollback: store the price per sheet on each game session
-- Roll the backend back first: the new code reads this column.

ALTER TABLE game_sessions DROP COLUMN price_per_sheet;
