import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

// 当前仅为导航提供可访问的页面入口，业务内容后续逐页设计。
// Provide reachable navigation destinations while business content is designed later page by page.
@Component({
  selector: 'app-admin-placeholder',
  standalone: true,
  template: `<section class="admin-page"><h1>{{ route.snapshot.data['title'] }}</h1></section>`,
  styles: `.admin-page { padding: 32px 28px; } h1 { margin: 0; color: #172b45; font-size: 28px; font-weight: 700; }`
})
export class AdminPlaceholderComponent {
  readonly route = inject(ActivatedRoute);
}
