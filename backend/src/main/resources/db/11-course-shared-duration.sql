USE cats;
-- 停止应用写入后执行；不更改开始日期、员工余额或报销。可重复运行。
-- Run with application writes stopped; preserve start dates, balances and claims. Safe to rerun.
DROP PROCEDURE IF EXISTS migrate_course_shared_duration;
DELIMITER $$
CREATE PROCEDURE migrate_course_shared_duration()
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE()
               AND table_name = 'course_batch' AND column_name = 'duration') THEN
        -- 冲突必须明确解决；不能选择最短批次来覆盖已有申请的天数。
        -- Resolve conflicts explicitly; never select a shorter batch and overwrite application facts.
        IF EXISTS (SELECT course_id FROM course_batch GROUP BY course_id HAVING COUNT(DISTINCT duration) > 1) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Conflicting batch durations; resolve each course before migration';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE()
                       AND table_name = 'course' AND column_name = 'duration') THEN
            ALTER TABLE course ADD COLUMN duration DECIMAL(10,2) NULL;
        END IF;
        UPDATE course c JOIN (SELECT course_id, MIN(duration) duration FROM course_batch GROUP BY course_id) b ON c.course_id=b.course_id
        SET c.duration=b.duration WHERE c.duration IS NULL;
        -- 没有批次的课程需先填写明确的日历跨度，不能用评级天数代替。
        -- Courses without batches need an explicit calendar span, not an inferred rating duration.
        IF EXISTS (SELECT 1 FROM course WHERE duration IS NULL) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Set course.duration for courses without batches, then rerun';
        END IF;
        IF EXISTS (SELECT 1 FROM course c JOIN course_category cat ON cat.category_id=c.category_id
                   WHERE c.duration < 0.5 OR c.duration > 366 OR MOD(c.duration,0.5) <> 0
                   OR (cat.category_name <> 'INTERNAL' AND MOD(c.duration,1) <> 0)) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid course duration or non-internal fractional duration';
        END IF;
        IF EXISTS (SELECT 1 FROM course_batch b JOIN course c ON b.course_id=c.course_id WHERE b.duration <> c.duration) THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Migration would change a batch duration; no source column removed';
        END IF;
        ALTER TABLE course MODIFY COLUMN duration DECIMAL(10,2) NOT NULL;
        ALTER TABLE course_batch DROP COLUMN duration;
    END IF;
END$$
DELIMITER ;
CALL migrate_course_shared_duration();
DROP PROCEDURE migrate_course_shared_duration;
