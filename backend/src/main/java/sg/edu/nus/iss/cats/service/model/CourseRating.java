package sg.edu.nus.iss.cats.service.model;

import java.math.BigDecimal;

// 只读汇总：平均分保留一位小数，评价数不包含未评分的申请。
// Read-only summary: one-decimal average and a count excluding unrated applications.
public record CourseRating(Long courseId, BigDecimal averageRating, long ratingCount) {}
