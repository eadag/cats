import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ListSort } from './list-sort';
import { SortHeaderComponent } from './sort-header.component';

@Component({standalone: true, imports: [SortHeaderComponent], template: `
  <table><thead><tr>
    <th appSortHeader [sorter]="sort" sortKey="submittedAt" (sortChange)="page = 1">Submitted On</th>
    <th appSortHeader [sorter]="sort" sortKey="name" (sortChange)="page = 1">Name</th>
  </tr></thead><tbody>@for (row of sort.apply(rows); track row.name) {<tr><td>{{row.submittedAt}}</td><td>{{row.name}}</td></tr>}</tbody></table>`})
class SortExample {
  sort = new ListSort('submittedAt', 'descending');
  page = 2;
  rows = [{name: 'Amy', submittedAt: '2026-10-01'}, {name: 'Ben', submittedAt: '2026-10-08'}];
}

describe('Active sorting indicator', function () {
  // 默认顺序、箭头与无障碍属性一致；换列后原箭头消失，重复点击反转。
  // Match default rows, arrows and ARIA; hide the previous arrow on column changes and reverse repeated clicks.
  it('renders exactly one triangle for the actual order and resets pagination when switching', function () {
    const fixture = TestBed.createComponent(SortExample); fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const headers = root.querySelectorAll('th');
    expect(root.querySelectorAll('thead svg path').length).toBe(1);
    expect(headers[0].getAttribute('aria-sort')).toBe('descending');
    expect(root.querySelector('tbody tr')?.textContent).toContain('Ben');
    headers[1].querySelector('button')!.click(); fixture.detectChanges();
    expect(headers[0].querySelector('svg')).toBeNull();
    expect(headers[1].getAttribute('aria-sort')).toBe('ascending');
    expect(root.querySelectorAll('thead svg path').length).toBe(1);
    expect(root.querySelector('tbody tr')?.textContent).toContain('Amy');
    expect(fixture.componentInstance.page).toBe(1);
    const up = headers[1].querySelector('path')!.getAttribute('d');
    headers[1].querySelector('button')!.click(); fixture.detectChanges();
    expect(headers[1].getAttribute('aria-sort')).toBe('descending');
    expect(headers[1].querySelector('path')!.getAttribute('d')).not.toBe(up);
    expect(root.querySelector('tbody tr')?.textContent).toContain('Ben');
    fixture.componentInstance.sort.select(''); fixture.detectChanges();
    expect(headers[0].getAttribute('aria-sort')).toBe('descending');
    expect(headers[1].querySelector('svg')).toBeNull();
  });
});
