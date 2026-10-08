// 对应后端 CourseResponse 的全部字段；关联 ID 保留用于筛选和展示。
// Match every CourseResponse field, retaining related IDs for filtering and display.
export interface CourseResponse {
  courseId: number;
  courseName: string;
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

// 日期、费用和培训天数属于批次；trainingDays 由后端按工作日规则计算。
// Dates, fees and training days belong to a batch; the backend calculates trainingDays using working-day rules.
export interface CourseBatchResponse {
  batchId: number;
  courseId: number;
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
