import { DestroyRef, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';

// 在选课页面间共享提交结果，离开选课流程时清空，避免影响其他账号。
// Share submission outcomes between course pages and clear them on leaving the flow to avoid affecting other accounts.
@Injectable()
export class ApplyCourseState {
  readonly blockedBatches = signal<Set<number>>(new Set());
  readonly successMessage = signal('');
  readonly submittedBatchId = signal<number | null>(null);

  // 路由服务可能保留实例，因此明确在离开选课入口时清除临时状态。
  // Route services may retain their instances, so explicitly clear transient state when leaving course selection.
  constructor(router: Router, destroyRef: DestroyRef) {
    const state = this;
    router.events.pipe(takeUntilDestroyed(destroyRef)).subscribe(function (event) {
      if (event instanceof NavigationEnd && !/^\/staff\/apply-course(?:[/?]|$)/.test(event.urlAfterRedirects)) {
        state.blockedBatches.set(new Set());
        state.successMessage.set('');
        state.submittedBatchId.set(null);
      }
    });
  }
}
