package sg.edu.nus.iss.cats.entity;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import sg.edu.nus.iss.cats.enums.CourseDifficulty;

class LightningRewardTests {
    // 已批准但未完成不发奖励；完成后固定快照，重复完成不能多发。
    // Approval alone earns nothing; completion fixes the snapshot and cannot award twice.
    @Test
    void completionSnapshotsLevelIndependentlyOfSatisfaction() {
        var application = DomainFixtures.application();
        var course = application.getCourseBatch().getCourse();
        course.setDuration(new BigDecimal("4"));
        course.updatePresentation("Learn", CourseDifficulty.ADVANCED);
        application.approve(DomainFixtures.employee(), "Approved");
        assertEquals(0, application.getEarnedLightning());
        assertThrows(IllegalArgumentException.class, () -> application.complete("", 1));
        assertEquals(0, application.getEarnedLightning());
        application.complete("Useful", 1);
        assertEquals(5, application.getEarnedLightning());
        course.updatePresentation("Learn", CourseDifficulty.BASIC);
        assertEquals(5, application.getEarnedLightning());
        assertThrows(IllegalStateException.class, () -> application.complete("Again", 5));
        assertEquals(5, application.getEarnedLightning());
    }

    // 等级实时取课程时长，覆盖半天及所有分段边界；修改难度也立即生效。
    // Derive levels from duration across half-day and scoring boundaries; difficulty changes apply immediately.
    @Test
    void levelsUseCourseDurationAndDifficulty() {
        Course course = DomainFixtures.course();
        String[] durations = {"0.5", "1", "1.5", "2.5", "3", "3.5", "366"};
        int[] durationScores = {1, 1, 2, 2, 2, 3, 3};
        int difficultyScore = 0;
        for (CourseDifficulty difficulty : CourseDifficulty.values()) {
            difficultyScore++;
            course.updatePresentation("Learn", difficulty);
            for (int index = 0; index < durations.length; index++) {
                course.setDuration(new BigDecimal(durations[index]));
                assertEquals(difficultyScore + durationScores[index] - 1, course.getGemCount());
            }
        }
        course.updatePresentation("Legacy course", null);
        assertNull(course.getGemCount());
    }

    // 未评级课程可完成但不凭空发奖励，取消的申请不能完成。
    // Unrated courses can complete without invented rewards; cancelled applications cannot complete.
    @Test
    void unratedAndCancelledApplicationsEarnNothing() {
        var application = DomainFixtures.application();
        application.approve(DomainFixtures.employee(), "Approved");
        application.complete("Useful", 5);
        assertEquals(0, application.getEarnedLightning());
        var cancelled = DomainFixtures.application();
        cancelled.cancel();
        assertThrows(IllegalStateException.class, () -> cancelled.complete("Cancelled", 5));
        assertEquals(0, cancelled.getEarnedLightning());
    }
}
