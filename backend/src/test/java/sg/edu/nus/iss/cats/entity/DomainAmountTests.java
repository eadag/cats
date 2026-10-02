package sg.edu.nus.iss.cats.entity;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

class DomainAmountTests {
    static Stream<BigDecimal> invalidAmounts() {
        return Stream.of(null, new BigDecimal("-0.01"), new BigDecimal("0.001"),
                new BigDecimal("100000000"), new BigDecimal("99999999.999"));
    }

    @ParameterizedTest
    @MethodSource("invalidAmounts")
    void allBalanceOperationsRejectInvalidAmountsWithoutPartialUpdates(BigDecimal invalid) {
        EmployeeTrainingBalance balance = DomainFixtures.balance("1000", "10");
        LocalDateTime originalUpdate = balance.getUpdateDate();
        assertThrows(IllegalArgumentException.class, () -> balance.hasEnoughBudget(invalid));
        assertThrows(IllegalArgumentException.class, () -> balance.hasEnoughDays(invalid));
        assertThrows(IllegalArgumentException.class, () -> balance.deductBudget(invalid));
        assertThrows(IllegalArgumentException.class, () -> balance.deductDays(invalid));
        assertThrows(IllegalArgumentException.class, () -> balance.restoreBudget(invalid));
        assertThrows(IllegalArgumentException.class, () -> balance.restoreDays(invalid));
        assertThrows(IllegalArgumentException.class, () -> balance.updateBalance(new BigDecimal("2000"), invalid));
        assertThrows(IllegalArgumentException.class, () -> balance.updateBalance(invalid, new BigDecimal("20")));
        assertAll(() -> assertEquals(new BigDecimal("1000.00"), balance.getRemainingBalance()),
                () -> assertEquals(new BigDecimal("10.00"), balance.getRemainingDays()),
                () -> assertEquals(originalUpdate, balance.getUpdateDate()));
    }

    @ParameterizedTest
    @MethodSource("invalidAmounts")
    void decimalColumnsShareExactPrecisionRules(BigDecimal invalid) {
        Employee employee = DomainFixtures.employee();
        assertThrows(IllegalArgumentException.class, () -> new EmployeeTrainingBalance(employee, invalid, BigDecimal.ONE, employee.getSuperiorLevel()));
        assertThrows(IllegalArgumentException.class, () -> new EmployeeTrainingBalance(employee, BigDecimal.ONE, invalid, employee.getSuperiorLevel()));
        assertThrows(IllegalArgumentException.class, () -> new SuperiorLevel("Level", invalid, BigDecimal.ONE));
        assertThrows(IllegalArgumentException.class, () -> new SuperiorLevel("Level", BigDecimal.ONE, invalid));
        assertThrows(IllegalArgumentException.class, () -> new CourseFeeClaim(invalid, DomainFixtures.application()));
        CourseBatch batch = DomainFixtures.batch();
        assertThrows(IllegalArgumentException.class, () -> batch.setCourseFee(invalid));
        assertThrows(IllegalArgumentException.class, () -> batch.setDuration(invalid));
        assertThrows(IllegalArgumentException.class, () -> new CourseBatch(batch.getCourse(), batch.getBatchStatus(),
                batch.getStartDate(), invalid, batch.getCourseFee(), batch.getStartTime()));
        assertThrows(IllegalArgumentException.class, () -> new CourseBatch(batch.getCourse(), batch.getBatchStatus(),
                batch.getStartDate(), batch.getDuration(), invalid, batch.getStartTime()));
        SuperiorLevel level = DomainFixtures.level();
        assertThrows(IllegalArgumentException.class, () -> level.setAnnualEntitledBudget(invalid));
        assertThrows(IllegalArgumentException.class, () -> level.setAnnualEntitledDays(invalid));
        assertEquals(new BigDecimal("1000.00"), level.getAnnualEntitledBudget());
        assertEquals(new BigDecimal("10.00"), level.getAnnualEntitledDays());
        assertEquals(new BigDecimal("100.00"), batch.getCourseFee());
        assertEquals(new BigDecimal("1.50"), batch.getDuration());
    }

    @Test
    void fractionalDeductionAndRestorationAreExactAndAllowInsignificantZeros() {
        EmployeeTrainingBalance balance = DomainFixtures.balance("1000.000", "10.000");
        balance.deductBudget(new BigDecimal("0.10"));
        balance.deductDays(new BigDecimal("1.5000"));
        assertEquals(new BigDecimal("999.90"), balance.getRemainingBalance());
        assertEquals(new BigDecimal("8.50"), balance.getRemainingDays());
        balance.restoreBudget(new BigDecimal("0.100"));
        balance.restoreDays(new BigDecimal("1.50"));
        assertEquals(new BigDecimal("1000.00"), balance.getRemainingBalance());
        assertEquals(new BigDecimal("10.00"), balance.getRemainingDays());
    }

    @Test
    void insufficientFundsOrDaysDoNotChangeEitherBalanceOrTimestamp() {
        EmployeeTrainingBalance balance = DomainFixtures.balance("100", "1");
        LocalDateTime originalUpdate = balance.getUpdateDate();
        assertFalse(balance.hasEnoughBudget(new BigDecimal("100.01")));
        assertFalse(balance.hasEnoughDays(new BigDecimal("1.01")));
        assertThrows(IllegalStateException.class, () -> balance.deductBudget(new BigDecimal("100.01")));
        assertThrows(IllegalStateException.class, () -> balance.deductDays(new BigDecimal("1.01")));
        assertEquals(new BigDecimal("100.00"), balance.getRemainingBalance());
        assertEquals(new BigDecimal("1.00"), balance.getRemainingDays());
        assertEquals(originalUpdate, balance.getUpdateDate());
    }

    @Test
    void restorationOverflowIsRejectedBeforeMutation() {
        EmployeeTrainingBalance balance = DomainFixtures.balance("99999999.99", "99999999.99");
        LocalDateTime originalUpdate = balance.getUpdateDate();
        assertThrows(IllegalArgumentException.class, () -> balance.restoreBudget(new BigDecimal("0.01")));
        assertThrows(IllegalArgumentException.class, () -> balance.restoreDays(new BigDecimal("0.01")));
        assertEquals(new BigDecimal("99999999.99"), balance.getRemainingBalance());
        assertEquals(new BigDecimal("99999999.99"), balance.getRemainingDays());
        assertEquals(originalUpdate, balance.getUpdateDate());
    }

    @Test
    void zeroIsAllowedForEntitlementsAndFeesButNotDurationOrClaims() {
        SuperiorLevel level = new SuperiorLevel("No entitlement", BigDecimal.ZERO, BigDecimal.ZERO);
        assertEquals(new BigDecimal("0.00"), level.getAnnualEntitledBudget());
        EmployeeTrainingBalance balance = DomainFixtures.balance("0", "0");
        balance.deductBudget(BigDecimal.ZERO);
        balance.deductDays(BigDecimal.ZERO);
        assertTrue(balance.hasEnoughBudget(BigDecimal.ZERO));
        CourseBatch batch = DomainFixtures.batch();
        batch.setCourseFee(BigDecimal.ZERO);
        assertEquals(new BigDecimal("0.00"), batch.getCourseFee());
        assertThrows(IllegalArgumentException.class, () -> batch.setDuration(BigDecimal.ZERO));
        assertThrows(IllegalArgumentException.class, () -> new CourseFeeClaim(BigDecimal.ZERO, DomainFixtures.application()));
    }
}
