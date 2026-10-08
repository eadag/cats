import { TestBed } from '@angular/core/testing';
import { SortControlComponent } from './sort-control.component';
import { ListSort } from './list-sort';

describe('List sort controls', function () {
  // 真实下拉与按钮事件要改变方向并通知分页重置，默认项恢复原顺序。
  // Real select and button events change sorting and notify page reset; Default restores original order.
  it('selects, reverses and restores sorting through visible controls', function () {
    const fixture = TestBed.createComponent(SortControlComponent);
    const sort = new ListSort(); let resets = 0;
    fixture.componentRef.setInput('sorter', sort);
    fixture.componentRef.setInput('options', [{ key: 'fileName', label: 'File name' }]);
    fixture.componentInstance.sortChange.subscribe(function () { resets++; });
    fixture.detectChanges();
    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    select.value = 'fileName'; select.dispatchEvent(new Event('change')); fixture.detectChanges();
    expect(sort.key()).toBe('fileName'); expect(sort.direction()).toBe('ascending');
    fixture.nativeElement.querySelector('button').click(); fixture.detectChanges();
    expect(sort.direction()).toBe('descending'); expect(resets).toBe(2);
    select.value = ''; select.dispatchEvent(new Event('change')); fixture.detectChanges();
    expect(sort.key()).toBe(''); expect(fixture.nativeElement.querySelector('button').disabled).toBe(true);
  });
});
