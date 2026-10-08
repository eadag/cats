import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, map, Observable, of } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class EarnedLightningService {
  // 沿用登录会话，不从浏览器传入员工 ID。
  // Reuse the authenticated session without sending an employee ID from the browser.
  constructor(private readonly http: HttpClient) {}

  // 读取真实累计值；失败用 null 表示未知，保留后续刷新的能力。
  // Read the persisted total; use null for unavailable data and allow subsequent refreshes.
  load(): Observable<number | null> {
    return this.http.get<{ total: number }>(environment.apiBaseUrl + '/course-applications/me/earned-lightning').pipe(
      map(function (response) { return response.total; }),
      catchError(function () { return of(null); })
    );
  }
}
