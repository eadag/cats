// 用户要求为现有未评价课程初始化的示例分；不写入员工评价或参加记录。
// User-requested sample scores for currently unrated courses; never written as employee reviews or attendance.
// 固定保存避免刷新时变化，真实评价始终优先。
// Persist these values in source to avoid changing on refresh; actual reviews always take precedence.
export const COURSE_SAMPLE_RATINGS: Readonly<Record<number, number>> = {
  1: 1.0,
  2: 1.1,
  3: 2.1,
  4: 3.6,
  5: 2.5,
  6: 4.3,
  7: 4.2,
  11: 3.4,
  12: 4.0,
};
