import { TestBed } from '@angular/core/testing';
import { AdminMonthComponent } from './admin-month.component';

describe('Calendar list sorting', function () {
  // 跨页排序后仍只显示本月数据，不改变日历中日期的排列。
  // Sort across pages while retaining the month filter and chronological calendar cells.
  it('sorts the entire month list and daily event details independently', function () {
    const fixture = TestBed.createComponent(AdminMonthComponent); const page = fixture.componentInstance;
    page.month = '2026-10'; page.list = true;
    page.events = [];
    for (let id = 8; id >= 1; id--) page.events.push({ key: String(id), title: 'Event ' + id, start: '2026-10-08', end: '2026-10-08', kind: 'INTERNAL', detail: 'Details' });
    page.events.push({ key: 'other', title: 'Event 0', start: '2026-11-01', end: '2026-11-01', kind: 'INTERNAL', detail: 'Outside month' });
    page.page = 2; fixture.detectChanges();
    fixture.nativeElement.querySelector('th[sortKey="title"] button').click(); fixture.detectChanges();
    expect(page.page).toBe(1); expect(page.listRows.map(function (r) { return r.title; })).toEqual(['Event 1', 'Event 2', 'Event 3', 'Event 4', 'Event 5', 'Event 6', 'Event 7', 'Event 8']);
    page.select('2026-10-08'); page.daySort.select('title'); page.daySort.reverse();
    expect(page.dayRows[0].title).toBe('Event 8'); expect(page.listRows[0].title).toBe('Event 1');
    expect(page.days[0].date).toBe('2026-09-28');
  });
});

// 培训列表隐藏图例，返回月视图后仍可识别日历颜色。
// Hide the training list legend while preserving the colour key in month view.
it('hides the optional list legend and paginates ten calendar events', function () {
  const fixture = TestBed.createComponent(AdminMonthComponent); const page = fixture.componentInstance;
  page.month = '2026-10'; page.list = true; page.showListLegend = false;
  page.events = [];
  for (let id = 1; id <= 11; id++) page.events.push({ key: String(id), title: 'Event ' + id, start: '2026-10-08', end: '2026-10-08', kind: 'INTERNAL', detail: 'Details' });
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('.legend')).toBeNull();
  expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(10);
  fixture.nativeElement.querySelector('button[aria-label="Page 2"]').click(); fixture.detectChanges();
  expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(1);
  Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(function (button) { return button.textContent?.trim() === 'Month'; })!.click(); fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('.legend')).not.toBeNull();
});

// 测试 DOM 不实现原生模态交互，只模拟打开和关闭状态。
// Simulate native open/close state because the test DOM does not implement modal interaction.
beforeAll(function () {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});

// 两个管理员日历共用此组件，验证培训、假期、空日期与分页关闭行为。
// Both admin calendars share this component; verify training, holidays, empty dates and modal pagination.
it('opens populated dates in a modal and preserves the selected month on close', function () {
  const fixture = TestBed.createComponent(AdminMonthComponent); const page = fixture.componentInstance;
  page.month = '2026-10';
  page.events = Array.from({length:11}, function (_, i) {
    return {key:String(i), title:'Training ' + i, start:'2026-10-08', end:'2026-10-09', kind:'INTERNAL', detail:'Approved · 09:00'};
  });
  page.events.push({key:'holiday',title:'Test public holiday',start:'2026-10-05',end:'2026-10-05',kind:'HOLIDAY',detail:'Public holiday'});
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLElement>('[data-date="2026-10-08"]')!.click(); fixture.detectChanges();
  let dialog = root.querySelector<HTMLDialogElement>('dialog[open]')!;
  expect(dialog.querySelectorAll('article').length).toBe(10);
  expect(dialog.querySelector('h2')!.textContent).toContain('Thursday, 8 October 2026');
  expect(dialog.textContent).toContain('08 Oct 2026'); expect(dialog.textContent).toContain('09 Oct 2026');
  dialog.querySelector<HTMLButtonElement>('[aria-label="Page 2"]')!.click(); fixture.detectChanges();
  expect(dialog.querySelectorAll('article').length).toBe(1);
  dialog.querySelector<HTMLButtonElement>('button.close')!.click(); fixture.detectChanges();
  expect(page.selectedDate).toBe(''); expect(page.month).toBe('2026-10');
  page.allowListView = false; fixture.detectChanges();
  root.querySelector<HTMLButtonElement>('[data-date="2026-10-05"] .date')!.click(); fixture.detectChanges();
  dialog = root.querySelector<HTMLDialogElement>('dialog[open]')!;
  expect(dialog.textContent).toContain('Test public holiday'); expect(page.dayPage).toBe(1);
  dialog.dispatchEvent(new Event('cancel', {cancelable:true})); fixture.detectChanges();
  root.querySelector<HTMLElement>('[data-date="2026-10-07"]')!.click(); fixture.detectChanges();
  expect(root.querySelector('dialog')).toBeNull();
});
