package sg.edu.nus.iss.cats.service.model;

import java.time.LocalDateTime;

// 课程评价仅包含展示所需资料，不暴露账号、邮箱或申请审批内容。
// Expose only review display fields, excluding credentials, email and application review details.
public record CourseReview(String employeeName, Integer rating, String feedback, LocalDateTime completedAt) {}
