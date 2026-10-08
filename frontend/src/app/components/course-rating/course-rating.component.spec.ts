import { TestBed } from '@angular/core/testing';
import { CourseRatingComponent } from './course-rating.component';

// 以真实 SVG 裁切验证小数填充，避免仅验证数字文本。
// Verify SVG clipping as well as the displayed average.
describe('Course rating', function () {
  it('fills only thirty percent of the fifth star at 4.3', function () {
    const fixture = TestBed.createComponent(CourseRatingComponent);
    fixture.componentRef.setInput('average', 4.3); fixture.componentRef.setInput('count', 3); fixture.detectChanges();
    const stars: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.fill'));
    expect(stars.map(function (star) { return star.style.width; })).toEqual(['100%', '100%', '100%', '100%', '30%']);
    expect(fixture.nativeElement.textContent).toContain('4.3');
    fixture.componentRef.setInput('average', 4); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('4.0');
  });
  it('keeps five empty stars when there are no reviews', function () {
    const fixture = TestBed.createComponent(CourseRatingComponent); fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.star').length).toBe(5);
    expect(fixture.nativeElement.textContent).toContain('No ratings');
    expect(fixture.componentInstance.fill(0)).toBe(0);
  });
});
