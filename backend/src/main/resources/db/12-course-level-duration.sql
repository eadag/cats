USE cats;
-- 部署新版后端时执行；删除重复评级天数，保留课程时长和已获得的闪电快照。可重复执行。
-- Run when deploying the updated backend; remove duplicate rating days while preserving duration and earned lightning. Safe to rerun.
SET @cats_level_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'course' AND column_name = 'standard_training_days'), 'ALTER TABLE course DROP COLUMN standard_training_days', 'SELECT 1');
PREPARE cats_level_stmt FROM @cats_level_ddl;
EXECUTE cats_level_stmt;
DEALLOCATE PREPARE cats_level_stmt;
