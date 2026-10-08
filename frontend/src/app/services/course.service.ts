import type { CourseReviewPage } from '../models/course-review.model';
import { Injectable } from '@angular/core';
import { COURSE_SAMPLE_RATINGS } from '../models/course-sample-ratings';
import { HttpClient } from '@angular/common/http';
import { forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import type {
  CourseCatalogue, CourseResponse, CourseCategoryResponse, CourseBatchResponse,
  CourseDomainResponse, TrainingProviderResponse
} from '../models/course.model';

// 通过真实 API 读取课程目录，不在前端创建示例课程。
// Read the course catalogue through real APIs without fabricating courses in the frontend.
@Injectable({ providedIn: 'root' })
export class CourseService {
  // 注入 HTTP 客户端，登录会话沿用已有同源代理。
  // Inject HTTP access and reuse the existing same-origin proxy for the login session.
  constructor(private readonly http: HttpClient) {}

  // 只在详情页按需读取四条实名评价，不随课程目录批量下载员工反馈。
  // Fetch four named reviews on demand in details rather than downloading feedback with the catalogue.
  getReviews(courseId: number, page: number): Observable<CourseReviewPage> {
    return this.http.get<CourseReviewPage>(environment.apiBaseUrl + '/courses/' + courseId + '/reviews', {params: {page}});
  }

  // 同时查询课程和参考数据；Staff 使用默认接口，不能获取管理员专用的停用列表。
  // Fetch courses and reference data together using Staff-accessible endpoints, not admin-only inactive lists.
  getCatalogue(): Observable<CourseCatalogue> {
    const api = environment.apiBaseUrl;
    const http = this.http;
    return forkJoin({
      courses: this.http.get<CourseResponse[]>(api + '/courses'),
      ratings: this.http.get<{courseId: number; averageRating: number; ratingCount: number}[]>(api + '/course-ratings'),
      categories: this.http.get<CourseCategoryResponse[]>(api + '/course-categories'),
      domains: this.http.get<CourseDomainResponse[]>(api + '/course-domains'),
      providers: this.http.get<TrainingProviderResponse[]>(api + '/training-providers')
    }).pipe(
      // 课程资料读完后并行查询开放批次，复用后端的开放日期和权限限制。
      // Fetch open batches in parallel after loading courses, reusing backend availability and access rules.
      switchMap(function (data): Observable<CourseCatalogue> {
        // 优先使用后端真实平均分；未评价的现有课程使用用户要求的固定随机初始分。
        // Prefer actual backend averages; unrated existing courses use the requested fixed random initial score.
        for (const course of data.courses) {
          const rating = data.ratings.find(function (item) { return item.courseId === course.courseId; });
          course.averageRating = rating?.averageRating ?? COURSE_SAMPLE_RATINGS[course.courseId] ?? null;
          course.ratingCount = rating?.ratingCount ?? 0;
        }
        if (data.courses.length === 0) return of({ ...data, batches: [] });
        const requests: Observable<CourseBatchResponse[]>[] = [];
        for (const course of data.courses) {
          requests.push(http.get<CourseBatchResponse[]>(api + '/courses/' + course.courseId + '/batches'));
        }
        return forkJoin(requests).pipe(
          // 合并批次响应，保留每个批次的实际天数和费用。
          // Merge batch responses while retaining each batch's actual training days and fee.
          map(function (groups): CourseCatalogue {
            const batches: CourseBatchResponse[] = [];
            for (const group of groups) batches.push(...group);
            return { ...data, batches };
          })
        );
      })
    );
  }
}
