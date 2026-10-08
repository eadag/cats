USE cats;
-- 新增个人满意度；未完成和历史未评分记录允许为空。
-- Add individual satisfaction; incomplete and historically unrated records may remain null.
SET @cats_rating_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'course_application' AND column_name = 'satisfaction_rating'), 'SELECT 1', 'ALTER TABLE course_application ADD COLUMN satisfaction_rating INT NULL CHECK (satisfaction_rating BETWEEN 1 AND 5)');
PREPARE cats_rating_stmt FROM @cats_rating_ddl;
EXECUTE cats_rating_stmt;
DEALLOCATE PREPARE cats_rating_stmt;
