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
    expect(page.page).toBe(1); expect(page.listRows.map(function (r) { return r.title; })).toEqual(['Event 1', 'Event 2', 'Event 3', 'Event 4', 'Event 5']);
    page.select('2026-10-08'); page.daySort.select('title'); page.daySort.reverse();
    expect(page.dayRows[0].title).toBe('Event 8'); expect(page.listRows[0].title).toBe('Event 1');
    expect(page.days[0].date).toBe('2026-09-28');
  });
});
