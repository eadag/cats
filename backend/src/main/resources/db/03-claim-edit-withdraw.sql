-- 更新现有 CATS 报销表，保留报销及附件；可在旧结构、部分迁移结构或新结构上重复执行。
-- Upgrade existing CATS claims without deleting claims or attachments; reruns support old, partial and current schemas.
USE cats;

-- 仅在缺失时增加乐观锁版本，保留已经保存的版本值。
-- Add the optimistic-lock version only when absent and preserve existing version values.
SET @cats_claim_sql = IF(
    EXISTS (SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_fee_claim' AND COLUMN_NAME = 'version'),
    'SELECT ''version already exists'' AS migration_step',
    'ALTER TABLE course_fee_claim ADD COLUMN version INT NOT NULL DEFAULT 0');
PREPARE cats_claim_statement FROM @cats_claim_sql;
EXECUTE cats_claim_statement;
DEALLOCATE PREPARE cats_claim_statement;

-- 追加撤回状态，不重新编码或重置已有报销状态。
-- Append the withdrawn state without resetting or reordering existing claim states.
SET @cats_claim_sql = IF(
    EXISTS (SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_fee_claim' AND COLUMN_NAME = 'status'
          AND COLUMN_TYPE = 'enum(''APPROVED'',''REIMBURSED'',''REJECTED'',''SUBMITTED'',''WITHDRAWN'')'),
    'SELECT ''claim statuses already current'' AS migration_step',
    'ALTER TABLE course_fee_claim MODIFY COLUMN status ENUM (''APPROVED'',''REIMBURSED'',''REJECTED'',''SUBMITTED'',''WITHDRAWN'') NOT NULL');
PREPARE cats_claim_statement FROM @cats_claim_sql;
EXECUTE cats_claim_statement;
DEALLOCATE PREPARE cats_claim_statement;

-- 先确保外键有普通索引支持，随后才能移除旧的一对一唯一索引。
-- Ensure the foreign key has a nonunique supporting index before removing old one-to-one uniqueness.
SET @cats_claim_sql = IF(
    EXISTS (SELECT 1 FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_fee_claim'
          AND NON_UNIQUE = 1 AND SEQ_IN_INDEX = 1 AND COLUMN_NAME = 'application_id'),
    'SELECT ''application foreign-key index already exists'' AS migration_step',
    'ALTER TABLE course_fee_claim ADD INDEX idx_claim_application (application_id)');
PREPARE cats_claim_statement FROM @cats_claim_sql;
EXECUTE cats_claim_statement;
DEALLOCATE PREPARE cats_claim_statement;

-- 从元数据查找仅覆盖 application_id 的唯一索引，不依赖 Hibernate 生成的索引名称。
-- Discover unique indexes covering only application_id instead of relying on Hibernate-generated names.
SET @cats_claim_drop_indexes = (
    SELECT GROUP_CONCAT(CONCAT('DROP INDEX `', REPLACE(INDEX_NAME, '`', '``'), '`') SEPARATOR ', ')
    FROM (
        SELECT INDEX_NAME FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_fee_claim'
          AND NON_UNIQUE = 0 AND INDEX_NAME <> 'PRIMARY'
        GROUP BY INDEX_NAME
        HAVING COUNT(*) = 1 AND MAX(COLUMN_NAME) = 'application_id'
    ) AS old_claim_indexes
);
SET @cats_claim_sql = IF(@cats_claim_drop_indexes IS NULL,
    'SELECT ''no obsolete application uniqueness remains'' AS migration_step',
    CONCAT('ALTER TABLE course_fee_claim ', @cats_claim_drop_indexes));
PREPARE cats_claim_statement FROM @cats_claim_sql;
EXECUTE cats_claim_statement;
DEALLOCATE PREPARE cats_claim_statement;

-- 同一申请只能有一条未撤回报销，由 Service 的父申请写锁及重复校验共同保证。
-- The service's parent-application write lock and duplicate check allow only one non-withdrawn claim per application.
SET @cats_claim_sql = NULL;
SET @cats_claim_drop_indexes = NULL;
