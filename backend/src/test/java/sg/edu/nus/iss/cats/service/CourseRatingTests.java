package sg.edu.nus.iss.cats.service;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.math.BigDecimal;
import java.util.List;
import sg.edu.nus.iss.cats.repository.CourseApplicationRepository;
import sg.edu.nus.iss.cats.service.support.ServiceAccess;
import sg.edu.nus.iss.cats.service.impl.CourseServiceImpl;

class CourseRatingTests {
    // 服务在汇总后保留一位小数，包括整数平均分的 .0。
    // Round aggregate results to one decimal, retaining .0 for whole-number averages.
    @Test
    void roundsAveragesToOneDecimalAfterAggregation() {
        CourseApplicationRepository repository = mock(CourseApplicationRepository.class);
        var summary = mock(CourseApplicationRepository.RatingSummary.class);
        when(summary.getCourseId()).thenReturn(1L);
        when(summary.getAverageRating()).thenReturn(13.0 / 3);
        when(summary.getRatingCount()).thenReturn(3L);
        when(repository.summarizeRatings()).thenReturn(List.of(summary));
        var access = mock(ServiceAccess.class);
        var service = new CourseServiceImpl(null, null, null, null, repository, access, null, null);
        assertEquals(new BigDecimal("4.3"), service.getCourseRatings().get(0).averageRating());
        when(summary.getAverageRating()).thenReturn(4.0);
        assertEquals(new BigDecimal("4.0"), service.getCourseRatings().get(0).averageRating());
        verify(access, times(2)).current();
    }
}
