-- 为现有数据库执行一次；现有员工保持启用，业务记录不变。
-- Run once for an existing database; keep existing employees active and preserve business records.
USE cats;
ALTER TABLE employee ADD COLUMN is_active BIT NOT NULL DEFAULT 1;
