USE cats;
-- 为课程卡片补充可空字段；保留旧课程，管理员补齐后才显示宝石等级。
-- Add nullable card fields without inventing difficulty ratings for existing courses.
SET @cats_card_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'course' AND column_name = 'description'), 'SELECT 1', 'ALTER TABLE course ADD COLUMN description VARCHAR(2000) NULL');
PREPARE cats_card_stmt FROM @cats_card_ddl;
EXECUTE cats_card_stmt;
DEALLOCATE PREPARE cats_card_stmt;
SET @cats_card_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'course' AND column_name = 'difficulty'), 'SELECT 1', 'ALTER TABLE course ADD COLUMN difficulty VARCHAR(20) NULL');
PREPARE cats_card_stmt FROM @cats_card_ddl;
EXECUTE cats_card_stmt;
DEALLOCATE PREPARE cats_card_stmt;
SET @cats_card_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'course' AND column_name = 'standard_training_days'), 'SELECT 1', 'ALTER TABLE course ADD COLUMN standard_training_days DECIMAL(5,1) NULL');
PREPARE cats_card_stmt FROM @cats_card_ddl;
EXECUTE cats_card_stmt;
DEALLOCATE PREPARE cats_card_stmt;
SET @cats_card_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'course' AND column_name = 'image_storage_key'), 'SELECT 1', 'ALTER TABLE course ADD COLUMN image_storage_key VARCHAR(100) NULL');
PREPARE cats_card_stmt FROM @cats_card_ddl;
EXECUTE cats_card_stmt;
DEALLOCATE PREPARE cats_card_stmt;
