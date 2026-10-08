import { ListSort } from './list-sort';

describe('Shared list sorting', function () {
  // 数字、空值和稳定顺序必须正确，且不能改动原接口数组。
  // Sort numbers and missing values stably without mutating the original API array.
  it('sorts numbers rather than formatted text and keeps missing values last in both directions', function () {
    const sort = new ListSort();
    const rows = [{ id: 1, amount: 100 }, { id: 2, amount: null }, { id: 3, amount: 2 }, { id: 4, amount: 10 }, { id: 5, amount: 0 }, { id: 6, amount: 10 }];
    sort.toggle('amount');
    expect(sort.apply(rows).map(function (r) { return r.id; })).toEqual([5, 3, 4, 6, 1, 2]);
    sort.toggle('amount');
    expect(sort.apply(rows).map(function (r) { return r.id; })).toEqual([1, 4, 6, 3, 5, 2]);
    expect(rows.map(function (r) { return r.id; })).toEqual([1, 2, 3, 4, 5, 6]);
  });

  // 日期跨月跨年按真实时间顺序比较，空时间排最后。
  // Compare ISO dates across months and years chronologically, with missing timestamps last.
  it('orders dates chronologically and resolves nested paths', function () {
    const sort = new ListSort(); sort.select('claim.reviewedAt');
    const rows = [{ claim: { reviewedAt: '2027-01-01T09:00:00' } }, { claim: null },
      { claim: { reviewedAt: '2026-12-31T16:00:00' } }, { claim: { reviewedAt: '2026-02-01T10:00:00' } }];
    expect(sort.apply(rows)).toEqual([rows[3], rows[2], rows[0], rows[1]]);
  });

  // 名称按英文自然顺序比较，Course 2 不应排在 Course 10 后面。
  // Use natural English ordering so Course 2 precedes Course 10.
  it('uses natural case-insensitive names and retains equal-value order', function () {
    const sort = new ListSort(); sort.select('name');
    const rows = [{ name: 'Course 10' }, { name: 'course 2' }, { name: 'Course 1' }, { name: 'COURSE 2' }];
    expect(sort.apply(rows)).toEqual([rows[2], rows[1], rows[3], rows[0]]);
    sort.select(''); expect(sort.apply(rows)).toEqual(rows);
  });

  // 人数列使用已选人数、上限两个数值，不把组合字符串当金额比较。
  // Compare enrollment and capacity as separate numbers rather than formatted text.
  it('compares compound numeric values and supports independent list states', function () {
    const first = new ListSort(); const second = new ListSort(); first.toggle('capacity');
    const rows = [{ enrolled: 2, max: 20 }, { enrolled: 10, max: 20 }, { enrolled: 2, max: 10 }];
    expect(first.apply(rows, function (r) { return [r.enrolled, r.max]; })).toEqual([rows[2], rows[0], rows[1]]);
    expect(second.key()).toBe(''); expect(second.apply(rows)).toEqual(rows);
  });
});
