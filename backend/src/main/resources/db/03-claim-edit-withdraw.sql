-- 为现有数据库执行一次；保留全部报销及附件数据。
-- Run once for an existing database; retain every claim and attachment.
USE cats;
-- 先建立普通索引，使移除唯一索引后外键仍有支持索引。
-- Add a normal index before removing uniqueness so the foreign key remains supported.
ALTER TABLE course_fee_claim
    ADD COLUMN version integer NOT NULL DEFAULT 0,
    MODIFY COLUMN status enum ('APPROVED','REIMBURSED','REJECTED','SUBMITTED','WITHDRAWN') NOT NULL,
    ADD INDEX idx_claim_application (application_id),
    DROP INDEX UKghv3oa3saqx5fqpbs8rp73jd6;
