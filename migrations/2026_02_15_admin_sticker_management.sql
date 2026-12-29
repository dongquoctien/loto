-- =============================================
-- MIGRATION: Admin + Sticker Management (with Dynamic Categories)
-- Date: 2026-02-15
-- Description:
--   1. Add role column to users (admin/user)
--   2. Add ban columns to users (is_banned, banned_at)
--   3. Create sticker_categories table
--   4. Create stickers table with category_id FK
--   5. Insert default categories and stickers
-- =============================================

-- 1. Add role column to users table
ALTER TABLE users ADD COLUMN role ENUM('user', 'admin') DEFAULT 'user' NOT NULL;

-- 2. Add ban columns to users table
ALTER TABLE users ADD COLUMN is_banned BOOLEAN DEFAULT FALSE NOT NULL;
ALTER TABLE users ADD COLUMN banned_at TIMESTAMP NULL;

-- 3. Create sticker_categories table
CREATE TABLE sticker_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(50) NOT NULL UNIQUE COMMENT 'URL-friendly identifier',
  name VARCHAR(100) NOT NULL,
  icon VARCHAR(10) NOT NULL COMMENT 'Emoji icon for category',
  sort_order INT DEFAULT 0 NOT NULL,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_slug (slug),
  INDEX idx_active (is_active),
  INDEX idx_sort_order (sort_order)
);

-- 4. Insert default categories
INSERT INTO sticker_categories (id, slug, name, icon, sort_order) VALUES
(1, 'working', 'Làm việc', '💼', 1),
(2, 'emotion', 'Cảm xúc', '😊', 2),
(3, 'action', 'Hành động', '🏃', 3);

-- 5. Create stickers table with category_id FK
CREATE TABLE stickers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sticker_id VARCHAR(50) NOT NULL UNIQUE COMMENT 'Original sticker ID (work_01, emotion_01, etc.)',
  name VARCHAR(100) NOT NULL,
  url VARCHAR(500) NOT NULL,
  category_id INT NOT NULL,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  sort_order INT DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sticker_id (sticker_id),
  INDEX idx_category_id (category_id),
  INDEX idx_active (is_active),
  INDEX idx_sort_order (sort_order),
  CONSTRAINT fk_stickers_category FOREIGN KEY (category_id) REFERENCES sticker_categories(id)
);

-- 6. Insert existing stickers from hardcoded data
-- Working stickers (10) - category_id = 1
INSERT INTO stickers (sticker_id, name, url, category_id, sort_order) VALUES
('work_01', 'Work 01', 'https://user-images.githubusercontent.com/74038190/216649417-9acc58df-9186-4132-ad43-819a57babb67.gif', 1, 1),
('work_02', 'Work 02', 'https://user-images.githubusercontent.com/74038190/216649421-9e9387cc-b2d3-4375-97e2-f4c43373d3ae.gif', 1, 2),
('work_03', 'Work 03', 'https://user-images.githubusercontent.com/74038190/216649426-0c2ee152-84d8-4707-85c4-27a378d2f78a.gif', 1, 3),
('work_04', 'Work 04', 'https://user-images.githubusercontent.com/74038190/216649430-0a912dae-e61b-45cf-8f65-895bd6444f3a.gif', 1, 4),
('work_05', 'Work 05', 'https://user-images.githubusercontent.com/74038190/216649436-05c6a71a-0566-45aa-bc3f-f258ab12e491.gif', 1, 5),
('work_06', 'Work 06', 'https://user-images.githubusercontent.com/74038190/216649441-c7a4d602-5d9b-4c5b-99d4-697bddf6f8e0.gif', 1, 6),
('work_07', 'Work 07', 'https://user-images.githubusercontent.com/74038190/216649443-702212b5-2704-4b2c-8ab0-38bf536a0d41.gif', 1, 7),
('work_08', 'Work 08', 'https://user-images.githubusercontent.com/74038190/216649449-3f087222-10d7-4132-b128-0bb0830cdb9a.gif', 1, 8),
('work_09', 'Work 09', 'https://user-images.githubusercontent.com/74038190/216649450-e63af5d5-a769-4e9f-8bd1-c2b9005dc53c.gif', 1, 9),
('work_10', 'Work 10', 'https://user-images.githubusercontent.com/74038190/216653728-5f452bd4-f1b8-401e-a337-f6fbae9d493a.gif', 1, 10);

-- Emotion stickers (20) - category_id = 2
INSERT INTO stickers (sticker_id, name, url, category_id, sort_order) VALUES
('emotion_01', 'Emotion 01', 'https://user-images.githubusercontent.com/74038190/216654095-6f6772e4-e433-4bba-9164-1ca6f463ac3f.gif', 2, 11),
('emotion_02', 'Emotion 02', 'https://user-images.githubusercontent.com/74038190/216654106-c24cc9c0-d319-404e-9bbc-402639637bd9.gif', 2, 12),
('emotion_03', 'Emotion 03', 'https://user-images.githubusercontent.com/74038190/216654112-f34391b7-72e0-4053-8849-30dcaeaa1aaa.gif', 2, 13),
('emotion_04', 'Emotion 04', 'https://user-images.githubusercontent.com/74038190/216654116-d0e8d227-7977-4edc-8d36-63461bda9503.gif', 2, 14),
('emotion_05', 'Emotion 05', 'https://user-images.githubusercontent.com/74038190/216654124-2433fb55-4955-421e-9191-9cad876f08cf.gif', 2, 15),
('emotion_06', 'Emotion 06', 'https://user-images.githubusercontent.com/74038190/216654128-ad1c5827-e18e-43a6-974b-3669cbb082b9.gif', 2, 16),
('emotion_07', 'Emotion 07', 'https://user-images.githubusercontent.com/74038190/216654136-2b97900b-59ee-45c5-87bb-0c359e31dd2f.gif', 2, 17),
('emotion_08', 'Emotion 08', 'https://user-images.githubusercontent.com/74038190/216654141-4aa6ba4c-aa36-481a-bb65-56ee85d87de3.gif', 2, 18),
('emotion_09', 'Emotion 09', 'https://user-images.githubusercontent.com/74038190/216655797-63671069-cb49-4ce1-a2d0-f15d1f4be193.gif', 2, 19),
('emotion_10', 'Emotion 10', 'https://user-images.githubusercontent.com/74038190/216655805-c5868f80-8764-40d1-b99e-aa424dac6536.gif', 2, 20),
('emotion_11', 'Emotion 11', 'https://user-images.githubusercontent.com/74038190/216655810-e2e89b30-25a2-479a-a20f-c4bde3634607.gif', 2, 21),
('emotion_12', 'Emotion 12', 'https://user-images.githubusercontent.com/74038190/216655818-2e7b9a31-49bf-4744-85a8-db8a2577c45c.gif', 2, 22),
('emotion_13', 'Emotion 13', 'https://user-images.githubusercontent.com/74038190/216655813-c9147cb2-cfee-4955-b591-52cac08f1f60.gif', 2, 23),
('emotion_14', 'Emotion 14', 'https://user-images.githubusercontent.com/74038190/216655825-c639587f-6eb0-4841-b622-9f522f55d40e.gif', 2, 24),
('emotion_15', 'Emotion 15', 'https://user-images.githubusercontent.com/74038190/216655827-a410d92c-88f7-4639-bf0a-6f0a36134591.gif', 2, 25),
('emotion_16', 'Emotion 16', 'https://user-images.githubusercontent.com/74038190/216655832-f5fe3f6c-6581-4c2d-8203-04d31a574c02.gif', 2, 26),
('emotion_17', 'Emotion 17', 'https://user-images.githubusercontent.com/74038190/216655835-a5f1d93e-f8b1-44da-90ec-e52e833824f6.gif', 2, 27),
('emotion_18', 'Emotion 18', 'https://user-images.githubusercontent.com/74038190/216655840-d7262fea-0313-4161-9c45-f69077ea6a2f.gif', 2, 28),
('emotion_19', 'Emotion 19', 'https://user-images.githubusercontent.com/74038190/216655846-93807a43-d6e8-448a-bf19-799b5e8c1c0a.gif', 2, 29),
('emotion_20', 'Emotion 20', 'https://user-images.githubusercontent.com/74038190/216655848-cf4d7bed-52aa-4740-8c67-1832472051ec.gif', 2, 30);

-- Action stickers (30) - category_id = 3
INSERT INTO stickers (sticker_id, name, url, category_id, sort_order) VALUES
('action_01', 'Action 01', 'https://user-images.githubusercontent.com/74038190/216655851-0415f042-4ad3-4c66-b63d-ab57210929fd.gif', 3, 31),
('action_02', 'Action 02', 'https://user-images.githubusercontent.com/74038190/216655853-3acb8c9c-42bd-4d0c-aaa6-27b409361578.gif', 3, 32),
('action_03', 'Action 03', 'https://user-images.githubusercontent.com/74038190/216655855-e00c1861-e964-4b4f-90ae-2592cad7b272.gif', 3, 33),
('action_04', 'Action 04', 'https://user-images.githubusercontent.com/74038190/216655859-f66df97b-6767-4ab2-b6f4-a9cba3ff3591.gif', 3, 34),
('action_05', 'Action 05', 'https://user-images.githubusercontent.com/74038190/216656934-0dd55b98-a77e-4d26-8865-9147906e0f99.gif', 3, 35),
('action_06', 'Action 06', 'https://user-images.githubusercontent.com/74038190/216656944-f8c1b44e-493b-487f-87be-6cfe6a1a3374.gif', 3, 36),
('action_07', 'Action 07', 'https://user-images.githubusercontent.com/74038190/216656947-44e5d67b-e907-4646-99da-6a4b4f52ef81.gif', 3, 37),
('action_08', 'Action 08', 'https://user-images.githubusercontent.com/74038190/216656949-4d98aa51-a60a-4dd1-b531-1b5745e18002.gif', 3, 38),
('action_09', 'Action 09', 'https://user-images.githubusercontent.com/74038190/216656950-4ecec37b-f42b-4bd8-8cd5-55fecbe04df6.gif', 3, 39),
('action_10', 'Action 10', 'https://user-images.githubusercontent.com/74038190/216656952-f8beff5b-935b-4157-a199-5c504b36a810.gif', 3, 40),
('action_11', 'Action 11', 'https://user-images.githubusercontent.com/74038190/216656956-c5f97119-4de0-4e55-8906-c2699cc43ccd.gif', 3, 41),
('action_12', 'Action 12', 'https://user-images.githubusercontent.com/74038190/216656959-bdd9b5f2-9fc8-438e-bbf3-3674c39ec746.gif', 3, 42),
('action_13', 'Action 13', 'https://user-images.githubusercontent.com/74038190/216656963-09118229-8a9e-4af0-910c-c37f35f2e210.gif', 3, 43),
('action_14', 'Action 14', 'https://user-images.githubusercontent.com/74038190/216656967-625b2a52-e638-4c21-a8ae-180560386f96.gif', 3, 44),
('action_15', 'Action 15', 'https://user-images.githubusercontent.com/74038190/216656971-9a208a88-e6ad-4b7a-88eb-c410e4cf0e00.gif', 3, 45),
('action_16', 'Action 16', 'https://user-images.githubusercontent.com/74038190/216656977-ef584e23-480a-4d1c-8c3f-7d045910ddc9.gif', 3, 46),
('action_17', 'Action 17', 'https://user-images.githubusercontent.com/74038190/216656982-82fce1e6-72ff-48aa-bbcd-5270671adeaa.gif', 3, 47),
('action_18', 'Action 18', 'https://user-images.githubusercontent.com/74038190/216656986-e4424d73-56dd-4e0d-96ac-66f9f2c3be42.gif', 3, 48),
('action_19', 'Action 19', 'https://user-images.githubusercontent.com/74038190/216656987-9b3a52af-79d3-418c-8789-579955588e68.gif', 3, 49),
('action_20', 'Action 20', 'https://user-images.githubusercontent.com/74038190/216656996-3949e8a6-24c0-4bdb-a78d-6b348bde0fcb.gif', 3, 50),
('action_21', 'Action 21', 'https://user-images.githubusercontent.com/74038190/216656993-2f7ade25-348a-4925-95a8-fba437ed9bcd.gif', 3, 51),
('action_22', 'Action 22', 'https://user-images.githubusercontent.com/74038190/216656999-c53f8286-1ed5-4dc0-9c4d-165b9dd4a89d.gif', 3, 52),
('action_23', 'Action 23', 'https://user-images.githubusercontent.com/74038190/216658113-c947be31-78e5-4064-9cb5-7d23b49164e6.gif', 3, 53),
('action_24', 'Action 24', 'https://user-images.githubusercontent.com/74038190/216658115-017b0125-1bba-409d-b789-c04362c0adfb.gif', 3, 54),
('action_25', 'Action 25', 'https://user-images.githubusercontent.com/74038190/216658117-5a5c9ab7-7319-4ffa-9e64-79d6bf0fb8d1.gif', 3, 55),
('action_26', 'Action 26', 'https://user-images.githubusercontent.com/74038190/216658123-b1fdfa47-8605-467a-ab8b-0e87a7916002.gif', 3, 56),
('action_27', 'Action 27', 'https://user-images.githubusercontent.com/74038190/216658127-de9ffd2f-9302-45f3-82f5-1fa66dafa691.gif', 3, 57),
('action_28', 'Action 28', 'https://user-images.githubusercontent.com/74038190/216658130-13d4140b-b57b-47b6-a19a-5547b42b47f6.gif', 3, 58),
('action_29', 'Action 29', 'https://user-images.githubusercontent.com/74038190/216658099-d7c8efef-4e2f-4cdb-8d4d-977a02bee0bc.gif', 3, 59),
('action_30', 'Action 30', 'https://user-images.githubusercontent.com/74038190/216658104-661d7d68-0492-49c5-92f9-6f657f10cbc7.gif', 3, 60);

-- Cute stickers (10) - mapped to emotion category (category_id = 2)
INSERT INTO stickers (sticker_id, name, url, category_id, sort_order) VALUES
('cute_01', 'Cute 01', 'https://github.com/Anmol-Baranwal/Cool-GIFs-For-GitHub/assets/74038190/79258361-c121-400c-8245-600b272b1eea', 2, 61),
('cute_02', 'Cute 02', 'https://github.com/Anmol-Baranwal/Cool-GIFs-For-GitHub/assets/74038190/b206f421-052b-4444-bcdb-48c41c85c18b', 2, 62),
('cute_03', 'Cute 03', 'https://github.com/Anmol-Baranwal/Cool-GIFs-For-GitHub/assets/74038190/53fc5e35-28f2-4663-913c-d9a255c0918d', 2, 63),
('cute_04', 'Cute 04', 'https://github.com/Anmol-Baranwal/Cool-GIFs-For-GitHub/assets/74038190/6e08afa6-3618-4c9e-8c1c-0ed8f4262bd3', 2, 64),
('cute_05', 'Cute 05', 'https://github.com/Anmol-Baranwal/Cool-GIFs-For-GitHub/assets/74038190/33983d9b-6614-4eb9-8185-408092eac0a0', 2, 65),
('cute_06', 'Cute 06', 'https://github.com/Anmol-Baranwal/Cool-GIFs-For-GitHub/assets/74038190/5a0ca158-4df4-4e05-b510-a37b228d4f08', 2, 66),
('cute_07', 'Cute 07', 'https://github.com/Anmol-Baranwal/Cool-GIFs-For-GitHub/assets/74038190/2e0e9fbd-96f5-4ddb-b198-911c8f3d1ef1', 2, 67),
('cute_08', 'Cute 08', 'https://github.com/Anmol-Baranwal/Cool-GIFs-For-GitHub/assets/74038190/9ffcea75-ad3b-4ff9-b8b0-1ee4661ad4a7', 2, 68),
('cute_09', 'Cute 09', 'https://github.com/Anmol-Baranwal/Cool-GIFs-For-GitHub/assets/74038190/a28188da-2b7d-4d24-9381-2ce9b274d379', 2, 69),
('cute_10', 'Cute 10', 'https://github.com/Anmol-Baranwal/Cool-GIFs-For-GitHub/assets/74038190/02d5a390-b263-43a4-981c-fbdc18c8b902', 2, 70);

-- 7. Set first admin (REPLACE 1 with actual user ID)
-- UPDATE users SET role = 'admin' WHERE id = 1;

-- =============================================
-- VERIFICATION QUERIES (Optional - run to verify)
-- =============================================
-- SELECT COUNT(*) as total_stickers FROM stickers;
-- SELECT sc.name, COUNT(s.id) as count FROM sticker_categories sc LEFT JOIN stickers s ON s.category_id = sc.id GROUP BY sc.id;
-- SELECT * FROM users WHERE role = 'admin';
