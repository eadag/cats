-- 为已有批次增加人数上限；保留超过 20 人的已有报名，不重置管理员已经调整的容量。
-- Add capacity to existing batches, preserving occupancy above 20 and any previously configured capacities.
-- 执行前选择 CATS 数据库，完整执行本文件；重复运行不会重置已有容量。
-- Select the CATS database and run this whole file; reruns do not reset existing capacities.
DROP PROCEDURE IF EXISTS cats_add_batch_size;
DELIMITER $$
CREATE PROCEDURE cats_add_batch_size()
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_batch' AND COLUMN_NAME = 'batch_size') THEN
        ALTER TABLE course_batch ADD COLUMN batch_size INT NOT NULL DEFAULT 20;
        UPDATE course_batch b
        LEFT JOIN (SELECT batch_id, COUNT(*) AS occupied FROM course_application
            WHERE application_status IN ('APPLIED', 'UPDATED', 'APPROVED', 'COMPLETED')
            GROUP BY batch_id) a ON a.batch_id = b.batch_id
        SET b.batch_size = GREATEST(20, COALESCE(a.occupied, 0));
    END IF;
END$$
DELIMITER ;
CALL cats_add_batch_size();
DROP PROCEDURE cats_add_batch_size;
