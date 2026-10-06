-- 为已有数据库增加选填交接字段；新数据库已在 01-create-tables.sql 中包含此字段。
-- Add optional work coverage to an existing database; fresh databases already include it in 01-create-tables.sql.
-- 请仅在尚无 dissemination 列的 cats 数据库中执行一次。
-- Run once against the cats database only if the dissemination column does not exist.
ALTER TABLE cats.course_application
    ADD COLUMN dissemination VARCHAR(1000) NULL AFTER justification;
