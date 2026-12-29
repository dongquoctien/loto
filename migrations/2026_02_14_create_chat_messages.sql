-- Migration: Create chat_messages table
-- Date: 2026-02-14
-- Description: Full chat room feature with payment_report and sticker support

-- Create chat_messages table
CREATE TABLE IF NOT EXISTS `chat_messages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `room_id` INT NOT NULL,
  `sender_id` INT NOT NULL,
  `content` TEXT NOT NULL,
  `type` ENUM('text', 'system', 'payment_report', 'sticker') NOT NULL DEFAULT 'text',
  `payment_data` JSON NULL,
  `sticker_id` VARCHAR(50) NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  INDEX `IDX_chat_messages_room_created` (`room_id`, `created_at`),
  CONSTRAINT `FK_chat_messages_room` FOREIGN KEY (`room_id`)
    REFERENCES `rooms` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `FK_chat_messages_sender` FOREIGN KEY (`sender_id`)
    REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
