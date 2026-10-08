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
        course.updatePresentation("Learn", CourseDifficulty.ADVANCED, new BigDecimal("4"));
        application.approve(DomainFixtures.employee(), "Approved");
        assertEquals(0, application.getEarnedLightning());
        assertThrows(IllegalArgumentException.class, () -> application.complete("", 1));
        assertEquals(0, application.getEarnedLightning());
        application.complete("Useful", 1);
        assertEquals(5, application.getEarnedLightning());
        course.updatePresentation("Learn", CourseDifficulty.BASIC, BigDecimal.ONE);
        assertEquals(5, application.getEarnedLightning());
        assertThrows(IllegalStateException.class, () -> application.complete("Again", 5));
        assertEquals(5, application.getEarnedLightning());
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
