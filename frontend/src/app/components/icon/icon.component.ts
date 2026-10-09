import { ChangeDetectionStrategy, Component, input } from '@angular/core';

// 统一全站图标的视框、线宽及语义，避免混用字体符号和不同风格的 SVG。
// Share icon geometry and semantics site-wide instead of mixing font glyphs and SVG styles.
const ICON_PATHS: Record<string, readonly string[]> = {
  "search": [
    "M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15",
    "m16 16 5 5"
  ],
  "home": [
    "M3 10 12 3l9 7",
    "M5 9v12h5v-7h4v7h5V9"
  ],
  "course": [
    "M4 3h10l6 6v12H4Z",
    "M14 3v6h6",
    "M8 13h8M8 17h5"
  ],
  "apply": [
    "M4 3h10l6 6v5M4 3v18h8M14 3v6h6",
    "M17 15v7M13.5 18.5h7"
  ],
  "applications": [
    "M5 3h14v18H5Z",
    "M8 7h8M8 11h8M8 15h5"
  ],
  "claim": [
    "M5 3h10l4 4v14H5Z",
    "M15 3v5h4M8 12h8M8 16h6"
  ],
  "submit-claim": [
    "M9 3h6l-2 4h-2Z",
    "M9 7C7 10 3 12 4 17c1 6 15 6 16 0 1-5-3-7-5-10Z",
    "M14 12h-3a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4h-3M12 10v12"
  ],
  "approval": [
    "M9 4H5v17h14V4h-4",
    "M9 2h6v4H9Z",
    "m8 13 3 3 5-6"
  ],
  "claim-approval": [
    "M5 3h10l4 4v5M5 3v18h6M15 3v5h4",
    "m13 18 3 3 6-7"
  ],
  "people": [
    "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
    "M2 21v-2a7 7 0 0 1 14 0v2M17 4a4 4 0 0 1 0 7M18 14a6 6 0 0 1 4 5v2"
  ],
  "user": [
    "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
    "M4 21v-2a8 8 0 0 1 16 0v2"
  ],
  "domain": [
    "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z"
  ],
  "provider": [
    "M4 21V5l8-3v19M12 8h8v13M2 21h20M7 7h2M7 11h2M7 15h2M16 12h1M16 16h1"
  ],
  "hierarchy": [
    "M9 2h6v5H9ZM2 17h6v5H2ZM16 17h6v5h-6Z",
    "M12 7v5M5 17v-5h14v5"
  ],
  "designation": [
    "M12 16a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z",
    "m7 14-2 8 7-3 7 3-2-8",
    "m9 9 2 2 4-4"
  ],
  "calendar": [
    "M4 5h16v16H4ZM8 2v6M16 2v6M4 10h16M8 14h2M14 14h2M8 17h2"
  ],
  "holiday": [
    "M4 5h16v16H4ZM8 2v6M16 2v6M4 10h16",
    "m12 12 .9 2.5 2.6.1-2.1 1.7.7 2.5-2.1-1.5-2.1 1.5.7-2.5-2.1-1.7 2.6-.1Z"
  ],
  "wallet": [
    "M3 7V5a2 2 0 0 1 2-2h14v4M3 7h18v14H3Z",
    "M16 11h5v6h-5Z"
  ],
  "clock": [
    "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z",
    "M12 6v6l4 2"
  ],
  "history": [
    "M3 11a9 9 0 1 1 1 6M3 4v7h7",
    "M12 7v5l4 2"
  ],
  "reports": [
    "M4 3h16v18H4Z",
    "M8 17v-4M12 17V8M16 17v-6"
  ],
  "refresh": [
    "M20 7a9 9 0 0 0-15-2L2 8M2 3v5h5M4 17a9 9 0 0 0 15 2l3-3M17 16h5v5"
  ],
  "arrow-left": [
    "M20 12H4m6-6-6 6 6 6"
  ],
  "arrow-right": [
    "M4 12h16m-6-6 6 6-6 6"
  ],
  "chevron-left": [
    "m15 5-7 7 7 7"
  ],
  "chevron-right": [
    "m9 5 7 7-7 7"
  ],
  "chevron-down": [
    "m5 9 7 7 7-7"
  ],
  "chevron-up": [
    "m5 15 7-7 7 7"
  ],
  "close": [
    "m6 6 12 12M6 18 18 6"
  ],
  "plus": [
    "M12 4v16M4 12h16"
  ],
  "edit": [
    "m14 5 5 5M3 21l5-1L21 7a2 2 0 0 0-4-4L4 16Z"
  ],
  "download": [
    "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"
  ],
  "upload": [
    "M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"
  ],
  "logout": [
    "M9 3H3v18h6M9 12h12m-5-5 5 5-5 5"
  ],
  "check": [
    "m4 12 5 5L20 6"
  ],
  "alert": [
    "m12 3 10 18H2ZM12 9v5M12 17v1"
  ],
  "book": [
    "M3 4h4a8 8 0 0 1 5 2 8 8 0 0 1 5-2h4v15h-4a8 8 0 0 0-5 2 8 8 0 0 0-5-2H3ZM12 6v15"
  ],
  "lock": [
    "M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3"
  ],
  "shield": [
    "m12 2 8 3v6c0 6-8 11-8 11S4 17 4 11V5Z",
    "m8 11 3 3 5-6"
  ],
  "eye": [
    "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z",
    "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0"
  ],
  "eye-off": [
    "m3 3 18 18M9 5.5A12 12 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3 4M6 7a18 18 0 0 0-4 5s4 7 10 7a13 13 0 0 0 5-1",
    "M9 10a3 3 0 0 0 4 4"
  ],
  "bolt": [
    "m14 2-10 12h7l-1 8 10-12h-7Z"
  ],
  "attachment": [
    "m9 12 7-7a3 3 0 0 1 4 4L9 20a5 5 0 0 1-7-7L13 2",
    "m6 15 9-9"
  ],
  "star": [
    "m12 2 3.1 6.4 7.1 1-5.1 5 1.2 7.1L12 18l-6.3 3.5 1.2-7.1-5.1-5 7.1-1Z"
  ]
};

@Component({
  selector: 'app-icon', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false">
    @if (name() === 'graduation') {
      <path d="m1 8 11-5 11 5-11 5Z" fill="currentColor" stroke-width=".7" />
      <path d="M6 12v6l6 3 6-3v-6l-6 3Z" fill="currentColor" stroke="none" opacity=".8" />
      <path d="M22 9v8m-1 0h2" />
    } @else { @for (path of paths; track $index) { <path [attr.d]="path" /> } }
  </svg>`,
  styles: `:host { display: inline-flex; width: var(--icon-size, 18px); height: var(--icon-size, 18px); flex: 0 0 auto; align-items: center; justify-content: center; vertical-align: middle; color: inherit; line-height: 1; } svg { display: block; width: 100%; height: 100%; overflow: visible; }`
})
export class IconComponent {
  readonly name = input('course');
  // 图标只负责显示，不读取用户资料，也不影响操作权限。
  // Icons only render visuals; they never read user data or change permissions.
  get paths(): readonly string[] { return ICON_PATHS[this.name()] ?? ICON_PATHS['course']; }
}
