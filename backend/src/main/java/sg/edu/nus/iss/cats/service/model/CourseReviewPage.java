package sg.edu.nus.iss.cats.service.model;

import java.util.List;

// 评价按四条一页返回，总条数供前端生成页码。
// Return four reviews per page with a total count for numbered pagination.
public record CourseReviewPage(List<CourseReview> items, long totalItems, int page, int pageSize) {}
