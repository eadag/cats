USE cats;
-- 仅用于本地测试数据：为已有已完成且尚未评分的申请随机补 1–5 分。
-- Local test data only: seed 1–5 scores on existing completed, unrated applications.
-- 不创建培训记录，不覆盖已有评分，不改变额度或完成状态；重跑不会再次随机赋值。
-- Never create attendance, overwrite scores, or change balances/status; reruns preserve seeded scores.
START TRANSACTION;
UPDATE course_application
SET satisfaction_rating = FLOOR(1 + RAND() * 5), version = version + 1
WHERE application_status = 'COMPLETED' AND satisfaction_rating IS NULL;
COMMIT;
