import { AdminMonthComponent } from './admin-month.component';
import { endDate, csvCell } from './admin-format';
import type { AdminCalendarEvent } from '../../../models/admin-management.model';
// 日期测试只用固定数据，不更改数据库。
// Date tests use fixed fixtures without changing the database.
function training(key = 'one'): AdminCalendarEvent {
  return {
    key,
    title: 'Course',
    start: '2026-10-02',
    end: '2026-10-07',
    kind: 'INTERNAL',
    detail: '',
    workingOnly: true,
  };
}
describe('Admin calendar and export', function () {
  it('excludes weekends and public holidays from training but still displays holidays', function () {
    const calendar = new AdminMonthComponent();
    const holiday: AdminCalendarEvent = {
      key: 'h',
      title: 'Holiday',
      start: '2026-10-05',
      end: '2026-10-05',
      kind: 'HOLIDAY',
      detail: '',
    };
    calendar.events = [training(), holiday];
    calendar.holidays = [holiday];
    expect(calendar.eventsOn('2026-10-03')).toEqual([]);
    expect(calendar.eventsOn('2026-10-05')).toEqual([holiday]);
    expect(calendar.eventsOn('2026-10-06').length).toBe(1);
  });
  it('includes overlapping months, handles half-days and leap dates without time zone shifts', function () {
    const calendar = new AdminMonthComponent();
    calendar.month = '2026-10';
    calendar.events = [{ ...training(), start: '2026-09-30' }];
    expect(calendar.monthEvents.length).toBe(1);
    expect(calendar.days[0].date).toBe('2026-09-28');
    expect(endDate('2028-02-28', 3)).toBe('2028-03-01');
    expect(endDate('2026-10-02', 0.5)).toBe('2026-10-02');
  });
  it('keeps pagination usable after a filter removes later pages', function () {
    const calendar = new AdminMonthComponent();
    calendar.month = '2026-10';
    calendar.selectedDate = '2026-10-02';
    calendar.events = [];
    for (let i = 0; i < 21; i++) calendar.events.push(training(String(i)));
    calendar.page = 2;
    calendar.dayPage = 3;
    calendar.ngOnChanges();
    expect(calendar.page).toBe(2);
    calendar.events = [training()];
    calendar.ngOnChanges();
    expect(calendar.page).toBe(1);
    expect(calendar.dayPage).toBe(1);
  });
  it('neutralizes spreadsheet formulas and quotes exported values', function () {
    expect(csvCell('=SUM(A1)')).toBe('"\'=SUM(A1)"');
    expect(csvCell('A"B')).toBe('"A""B"');
  });
});
