import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app.component';
import { routes } from './app.routes';

// 使用真实根组件和路由配置，验证 CATS 入口而非 Angular 默认欢迎标题。
// Test the real root component and routes against CATS entrances instead of Angular's starter heading.
describe('App', function () {
  // 隔离 HTTP 传输，避免入口测试连接真实后端或使用真实账号。
  // Isolate HTTP transport so entrance tests never contact the live backend or use real accounts.
  beforeEach(async function () {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  // 登录前浏览入口不应遗留任何未处理的网络请求。
  // Browsing login entrances must leave no outstanding network requests.
  afterEach(function () {
    TestBed.inject(HttpTestingController).verify();
  });

  // 根组件提供页面路由出口，具体页面标题由当前路由决定。
  // The root component hosts a router outlet, while the active route supplies the page heading.
  it('creates the app with a router outlet', function () {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.nativeElement.querySelector('router-outlet')).not.toBeNull();
  });

  // 根地址应跳转至 Staff 登录，并在根组件的出口中渲染真实登录表单。
  // The root URL must redirect to Staff login and render the real login form inside the app outlet.
  it('redirects the root URL to the Staff sign-in page', async function () {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    await fixture.whenStable();
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(router.url).toBe('/staff/login');
    expect(element.querySelector('.entrance-label')?.textContent).toContain('STAFF WORKSPACE');
    expect(element.querySelector('input[formControlName="username"]')).not.toBeNull();
    expect(element.querySelector('input[formControlName="password"]')).not.toBeNull();
  });

  // 两种登录入口复用页面，但路由切换必须同步更新入口标签和所选身份。
  // The login page is shared, but changing entrance routes must update both entrance label and selected identity.
  it('renders Admin login and switches back to the Staff entrance', async function () {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin/login');
    await fixture.whenStable();
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.entrance-label')?.textContent).toContain('ADMIN WORKSPACE');
    expect(element.querySelector('button[aria-pressed="true"]')?.textContent?.trim()).toBe('Admin');
    const staffButton = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find(function (button) {
      return button.textContent?.trim() === 'Staff';
    });
    expect(staffButton).toBeDefined();
    staffButton!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(router.url).toBe('/staff/login');
    expect(element.querySelector('.entrance-label')?.textContent).toContain('STAFF WORKSPACE');
    expect(element.querySelector('button[aria-pressed="true"]')?.textContent?.trim()).toBe('Staff');
  });
});
