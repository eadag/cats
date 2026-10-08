USE cats;
-- 先允许 NULL 作为一次性初始化标记；再次运行不会改写已经保存的奖励。
-- Use NULL only as an initialization marker; reruns never overwrite saved rewards.
SET @cats_lightning_ddl = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'course_application' AND column_name = 'earned_lightning'), 'SELECT 1', 'ALTER TABLE course_application ADD COLUMN earned_lightning INT NULL CHECK (earned_lightning BETWEEN 0 AND 5)');
PREPARE cats_lightning_stmt FROM @cats_lightning_ddl;
EXECUTE cats_lightning_stmt;
DEALLOCATE PREPARE cats_lightning_stmt;
-- 只初始化历史记录；无等级和非完成记录为零，不伪造课程完成或评分。
-- Initialize historical rows only; unrated and incomplete records earn zero without inventing completion or ratings.
UPDATE course_application a
JOIN course_batch b ON b.batch_id = a.batch_id
JOIN course c ON c.course_id = b.course_id
SET a.earned_lightning = CASE
    WHEN a.application_status = 'COMPLETED' AND c.difficulty IS NOT NULL AND c.standard_training_days IS NOT NULL
    THEN (CASE c.difficulty WHEN 'BASIC' THEN 1 WHEN 'INTERMEDIATE' THEN 2 WHEN 'ADVANCED' THEN 3 END)
       + (CASE WHEN c.standard_training_days <= 1 THEN 1 WHEN c.standard_training_days <= 3 THEN 2 ELSE 3 END) - 1
    ELSE 0 END,
    a.version = a.version + 1
WHERE a.earned_lightning IS NULL;
ALTER TABLE course_application MODIFY COLUMN earned_lightning INT NOT NULL DEFAULT 0;
