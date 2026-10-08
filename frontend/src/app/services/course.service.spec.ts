import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { CourseService } from './course.service';
import { COURSE_SAMPLE_RATINGS } from '../models/course-sample-ratings';

// 验证初始化评分只在没有实际评价时使用，后续真实平均分自动替代。
// Verify that initial scores apply only without reviews and actual averages replace them later.
describe('Course catalogue ratings', function () {
  it('uses a stable initial score then prefers actual reviews for the same course', function () {
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(CourseService);
    for (const hasReviews of [false, true]) {
      let average: number | null | undefined;
      let count: number | undefined;
      service.getCatalogue().subscribe(function (catalogue) { average = catalogue.courses[0].averageRating; count = catalogue.courses[0].ratingCount; });
      http.expectOne('/api/courses').flush([{courseId: 1}]);
      http.expectOne('/api/course-ratings').flush(hasReviews ? [{courseId: 1, averageRating: 4.7, ratingCount: 3}] : []);
      http.expectOne('/api/course-categories').flush([]);
      http.expectOne('/api/course-domains').flush([]);
      http.expectOne('/api/training-providers').flush([]);
      http.expectOne('/api/courses/1/batches').flush([]);
      expect(average).toBe(hasReviews ? 4.7 : COURSE_SAMPLE_RATINGS[1]);
      expect(count).toBe(hasReviews ? 3 : 0);
    }
    http.verify();
  });
});
