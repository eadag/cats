USE cats;
-- 迁移前停止应用写入；保留已有申请使用的价格，不重算员工余额或报销。
-- Stop application writes before migration; preserve prices used by applications without recalculating balances or claims.
DROP PROCEDURE IF EXISTS migrate_course_shared_fee;
DELIMITER $$
CREATE PROCEDURE migrate_course_shared_fee()
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'course' AND column_name = 'course_fee') THEN
        ALTER TABLE course ADD COLUMN course_fee DECIMAL(10,2) NULL;
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'course_batch' AND column_name = 'course_fee') THEN
        -- 历史价格若已互相冲突则中止，不能擅自更改已预占或已报销的金额。
        -- Abort on conflicting historical prices rather than changing reserved or reimbursed amounts.
        IF EXISTS (SELECT b.course_id FROM course_batch b JOIN course_application a ON a.batch_id = b.batch_id
                   GROUP BY b.course_id HAVING COUNT(DISTINCT b.course_fee) > 1) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Conflicting historical course fees; resolve before migration';
        END IF;
        UPDATE course c
        JOIN course_category cat ON cat.category_id = c.category_id
        LEFT JOIN (SELECT b.course_id, MIN(b.course_fee) AS fee FROM course_batch b
                   JOIN course_application a ON a.batch_id = b.batch_id GROUP BY b.course_id) h ON h.course_id = c.course_id
        LEFT JOIN (SELECT course_id, MIN(course_fee) AS fee FROM course_batch GROUP BY course_id) b ON b.course_id = c.course_id
        SET c.course_fee = CASE WHEN cat.category_name = 'INTERNAL' THEN 0 ELSE COALESCE(h.fee, b.fee, 0) END
        WHERE c.course_fee IS NULL;
        IF EXISTS (SELECT 1 FROM course_application a JOIN course_batch b ON b.batch_id = a.batch_id
                   JOIN course c ON c.course_id = b.course_id WHERE c.course_fee <> b.course_fee) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Migration would change an application fee; no batch column removed';
        END IF;
        ALTER TABLE course MODIFY COLUMN course_fee DECIMAL(10,2) NOT NULL;
        ALTER TABLE course_batch DROP COLUMN course_fee;
    END IF;
END$$
DELIMITER ;
CALL migrate_course_shared_fee();
DROP PROCEDURE migrate_course_shared_fee;
