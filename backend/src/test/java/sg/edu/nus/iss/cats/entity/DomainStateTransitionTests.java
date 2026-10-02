package sg.edu.nus.iss.cats.entity;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import sg.edu.nus.iss.cats.enums.ApplicationStatus;
import sg.edu.nus.iss.cats.enums.ClaimStatus;
import sg.edu.nus.iss.cats.enums.CourseBatchStatus;

class DomainStateTransitionTests {
    @ParameterizedTest
    @EnumSource(value = ApplicationStatus.class, names = {"APPLIED", "UPDATED", "APPROVED"})
    void applicationsCanBeCancelledBeforeOrAfterApproval(ApplicationStatus initial) {
        CourseApplication application = DomainFixtures.application();
        if (initial == ApplicationStatus.UPDATED) application.updateDetails("Updated reason");
        if (initial == ApplicationStatus.APPROVED) application.approve(DomainFixtures.employee(), "Approved");
        Employee reviewer = application.getReviewedBy();
        LocalDateTime reviewedAt = application.getReviewAt();
        application.cancel();
        assertEquals(ApplicationStatus.CANCELLED, application.getApplicationStatus());
        assertSame(reviewer, application.getReviewedBy());
        assertEquals(reviewedAt, application.getReviewAt());
        assertThrows(IllegalStateException.class, application::cancel);
        assertThrows(IllegalStateException.class, () -> application.approve(DomainFixtures.employee(), null));
    }

    @Test
    void invalidReviewDoesNotChangeApplicationAndCompletionPreservesApproval() {
        CourseApplication application = DomainFixtures.application();
        Employee reviewer = DomainFixtures.employee();
        assertThrows(IllegalArgumentException.class, () -> application.reject(reviewer, " "));
        assertThrows(IllegalArgumentException.class, () -> application.approve(null, "Approved"));
        assertThrows(IllegalArgumentException.class, () -> application.updateDetails("x".repeat(256)));
        assertEquals(ApplicationStatus.APPLIED, application.getApplicationStatus());
        assertEquals("Improve job skills", application.getJustification());
        assertNull(application.getReviewedBy());
        assertNull(application.getReviewAt());
        application.approve(reviewer, "Manager comment");
        LocalDateTime reviewedAt = application.getReviewAt();
        assertThrows(IllegalStateException.class, () -> application.updateDetails("Too late"));
        application.complete("Shared what I learned");
        assertEquals(ApplicationStatus.COMPLETED, application.getApplicationStatus());
        assertSame(reviewer, application.getReviewedBy());
        assertEquals("Manager comment", application.getReviewComment());
        assertEquals(reviewedAt, application.getReviewAt());
        assertEquals("Shared what I learned", application.getExperienceComment());
        assertNotNull(application.getCompletedAt());
        assertThrows(IllegalStateException.class, application::cancel);
        assertThrows(IllegalStateException.class, () -> application.complete(null));
    }

    @Test
    void rejectionIsTerminalAndRequiresReasonForBothWorkflows() {
        Employee reviewer = DomainFixtures.employee();
        CourseApplication application = DomainFixtures.application();
        application.reject(reviewer, "Not relevant to this role");
        assertEquals(ApplicationStatus.REJECTED, application.getApplicationStatus());
        assertThrows(IllegalStateException.class, application::cancel);
        assertThrows(IllegalStateException.class, () -> application.approve(reviewer, null));
        CourseFeeClaim claim = new CourseFeeClaim(new BigDecimal("50"), DomainFixtures.application());
        assertThrows(IllegalArgumentException.class, () -> claim.reject(reviewer, " "));
        assertEquals(ClaimStatus.SUBMITTED, claim.getStatus());
        assertNull(claim.getReviewedBy());
        claim.reject(reviewer, "Missing evidence");
        assertEquals(ClaimStatus.REJECTED, claim.getStatus());
        assertThrows(IllegalStateException.class, () -> claim.approve(reviewer, null));
        assertThrows(IllegalStateException.class, () -> claim.markReimbursed(LocalDateTime.now()));
    }

    @Test
    void reimbursementRequiresApprovalAndPreservesReviewDetails() {
        CourseApplication application = DomainFixtures.application();
        assertThrows(IllegalArgumentException.class, () -> new CourseFeeClaim(new BigDecimal("100.01"), application));
        CourseFeeClaim claim = new CourseFeeClaim(new BigDecimal("100"), application);
        Employee reviewer = DomainFixtures.employee();
        assertThrows(IllegalStateException.class, () -> claim.markReimbursed(LocalDateTime.now()));
        assertThrows(IllegalArgumentException.class, () -> claim.approve(null, null));
        claim.approve(reviewer, "Receipt checked");
        LocalDateTime reviewedAt = claim.getReviewedAt();
        assertThrows(IllegalArgumentException.class, () -> claim.markReimbursed(null));
        assertEquals(ClaimStatus.APPROVED, claim.getStatus());
        assertNull(claim.getReimbursedAt());
        LocalDateTime paymentTime = LocalDateTime.now();
        claim.markReimbursed(paymentTime);
        assertEquals(ClaimStatus.REIMBURSED, claim.getStatus());
        assertEquals(paymentTime, claim.getReimbursedAt());
        assertSame(reviewer, claim.getReviewedBy());
        assertEquals("Receipt checked", claim.getReviewComment());
        assertEquals(reviewedAt, claim.getReviewedAt());
        assertThrows(IllegalStateException.class, () -> claim.markReimbursed(paymentTime));
    }

    @ParameterizedTest
    @EnumSource(value = CourseBatchStatus.class, names = {"OPEN", "CLOSED"})
    void batchCancellationIsTerminalFromEitherRegistrationState(CourseBatchStatus initial) {
        CourseBatch batch = DomainFixtures.batch();
        if (initial == CourseBatchStatus.CLOSED) batch.closeRegistration();
        batch.cancel();
        assertEquals(CourseBatchStatus.CANCELLED, batch.getBatchStatus());
        assertThrows(IllegalStateException.class, batch::openRegistration);
        assertThrows(IllegalStateException.class, batch::closeRegistration);
        assertThrows(IllegalStateException.class, batch::cancel);
    }

    @Test
    void closingAndReopeningBatchDoesNotCancelExistingApplication() {
        CourseApplication application = DomainFixtures.application();
        CourseBatch batch = application.getCourseBatch();
        batch.closeRegistration();
        assertFalse(batch.isOpen());
        assertEquals(ApplicationStatus.APPLIED, application.getApplicationStatus());
        batch.openRegistration();
        assertTrue(batch.isOpen());
        assertEquals(ApplicationStatus.APPLIED, application.getApplicationStatus());
    }

    @Test
    void activationFlagsAreIdempotentAndDoNotCascadeAcrossEntities() {
        Course course = DomainFixtures.course();
        course.getCourseDomain().deactivate();
        course.getCourseDomain().deactivate();
        course.getTrainingProvider().deactivate();
        assertFalse(course.getCourseDomain().getIsActive());
        assertFalse(course.getTrainingProvider().getIsActive());
        assertTrue(course.getIsActive());
        course.deactivate();
        course.activate();
        course.activate();
        course.getCourseDomain().activate();
        course.getTrainingProvider().activate();
        assertTrue(course.getIsActive());
        assertTrue(course.getCourseDomain().getIsActive());
        assertTrue(course.getTrainingProvider().getIsActive());
    }
}
