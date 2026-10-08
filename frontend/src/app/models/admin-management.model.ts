import type { AdminEmployee } from './admin-employee.model';
import type { CourseCatalogue } from './course.model';
import type { CourseFeeClaim } from './course-fee-claim.model';
import type { HomeHoliday, TrainingStatus } from './staff-dashboard.model';
// 管理页面只使用公开 DTO，额外显示名称通过关联 ID 查找。
// Admin pages use public DTOs and resolve display names through related IDs.
export interface AdminApplication {
  applicationId: number;
  applicationNumber: string;
  employeeId: number; employeeNumber: string;
  batchId: number;
  applicationStatus: TrainingStatus;
  justification: string;
  dissemination: string | null;
  reviewedBy: number | null;
  reviewComment: string | null;
  reviewedAt: string | null;
  experienceComments: string | null;
  completedAt: string | null;
  submittedAt: string;
  updatedAt: string;
  version: number;
}
export interface AdminTrainingData {
  catalogue: CourseCatalogue;
  employees: AdminEmployee[];
  applications: AdminApplication[];
  claims: CourseFeeClaim[];
  holidays: HomeHoliday[];
}
export type ReferenceKind = 'designations' | 'providers' | 'domains' | 'holidays';
export type ReferenceRecord = Record<string, string | number | boolean | null>;
export interface ReferenceField {
  key: string;
  label: string;
  type: 'text' | 'email' | 'number' | 'date' | 'select';
  min?: number;
  max?: number;
  step?: string;
  options?: string[];
}
export interface ReferenceConfig {
  title: string;
  singular: string;
  description: string;
  path: string;
  id: string;
  fields: ReferenceField[];
  status: boolean;
}
export interface AdminCalendarEvent {
  courseId?: number;
  courseCode?: string;
  key: string;
  title: string;
  start: string;
  end: string;
  kind: string;
  detail: string;
  workingOnly?: boolean;
}
