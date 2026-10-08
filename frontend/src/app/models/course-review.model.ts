export interface CourseReview {
  employeeName: string;
  rating: number;
  feedback: string | null;
  completedAt: string | null;
}

export interface CourseReviewPage {
  items: CourseReview[];
  totalItems: number;
  page: number;
  pageSize: number;
}
