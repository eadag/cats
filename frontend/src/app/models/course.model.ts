// 对应后端 CourseResponse 的全部字段；关联 ID 保留用于筛选和展示。
// Match every CourseResponse field, retaining related IDs for filtering and display.
export interface CourseResponse {
  courseId: number;
  courseCode: string;
  courseName: string;
  courseFee: number;
  duration: number;
  description?: string | null;
  difficulty?: 'BASIC' | 'INTERMEDIATE' | 'ADVANCED' | null;
  standardTrainingDays?: number | null;
  gemCount?: number | null;
  averageRating?: number | null;
  ratingCount?: number;
  imageUrl?: string | null;
  categoryId: number;
  domainId: number;
  providerId: number;
  active: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

// 分类和领域名称由后端的固定枚举返回。
// Category and domain names come from the backend's fixed enums.
export interface CourseCategoryResponse {
  categoryId: number;
  categoryCode: string;
  categoryName: string;
}

export interface CourseDomainResponse {
  domainId: number;
  domainCode: string;
  domainName: string;
  active: boolean;
}

export interface TrainingProviderResponse {
  providerId: number;
  providerName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  website: string | null;
  active: boolean;
}

// 将课程与显示关联名称所需的参考数据一起加载。
// Load courses together with the reference data needed to display related names.
export interface CourseCatalogue {
  courses: CourseResponse[];
  batches: CourseBatchResponse[];
  categories: CourseCategoryResponse[];
  domains: CourseDomainResponse[];
  providers: TrainingProviderResponse[];
}

export interface CourseFilterOption {
  id: number;
  label: string;
}

// 日期属于批次；费用和时长只读继承 Course，trainingDays 由后端计算。
// Dates belong to the batch; fee/duration are inherited from Course and trainingDays is calculated by the backend.
export interface CourseBatchResponse {
  batchId: number;
  courseId: number;
  courseCode: string;
  batchStatus: 'OPEN' | 'CLOSED' | 'CANCELLED';
  batchSize: number;
  // 实际占用名额，由后端按有效申请统计。
  // Occupied seats counted by the backend from qualifying applications.
  enrolledCount: number;
  startDate: string;
  startTime: string;
  duration: number;
  trainingDays: number;
  courseFee: number;
  createdAt: string | null;
  updatedAt: string | null;
}

// 每个开放批次占一行；没有开放批次的课程保留一行空日期提示。
// Show one row per open batch, retaining an unscheduled row for courses without open batches.
export interface CourseListRow {
  key: string;
  course: CourseResponse;
  batch: CourseBatchResponse | null;
}
