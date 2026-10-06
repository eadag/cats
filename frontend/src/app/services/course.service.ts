import { Injectable } from '@angular/core';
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

  // 同时查询课程和参考数据；Staff 使用默认接口，不能获取管理员专用的停用列表。
  // Fetch courses and reference data together using Staff-accessible endpoints, not admin-only inactive lists.
  getCatalogue(): Observable<CourseCatalogue> {
    const api = environment.apiBaseUrl;
    const http = this.http;
    return forkJoin({
      courses: this.http.get<CourseResponse[]>(api + '/courses'),
      categories: this.http.get<CourseCategoryResponse[]>(api + '/course-categories'),
      domains: this.http.get<CourseDomainResponse[]>(api + '/course-domains'),
      providers: this.http.get<TrainingProviderResponse[]>(api + '/training-providers')
    }).pipe(
      // 课程资料读完后并行查询开放批次，复用后端的开放日期和权限限制。
      // Fetch open batches in parallel after loading courses, reusing backend availability and access rules.
      switchMap(function (data): Observable<CourseCatalogue> {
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
