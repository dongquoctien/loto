-- =============================================
-- ROLLBACK: Admin + Sticker Management
-- Date: 2026-02-15
-- WARNING: This will remove admin/sticker features
-- =============================================

-- 1. Drop stickers table (child first due to FK)
DROP TABLE IF EXISTS stickers;

-- 2. Drop sticker_categories table
DROP TABLE IF EXISTS sticker_categories;

-- 3. Remove ban columns from users
ALTER TABLE users DROP COLUMN IF EXISTS banned_at;
ALTER TABLE users DROP COLUMN IF EXISTS is_banned;

-- 4. Remove role column from users
ALTER TABLE users DROP COLUMN IF EXISTS role;
