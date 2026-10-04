package sg.edu.nus.iss.cats.service.support;

import java.math.BigDecimal;
import org.springframework.stereotype.Component;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.repository.EmployeeTrainingBalanceRepository;
import sg.edu.nus.iss.cats.service.calculation.TrainingDayCalculator;

@Component
public class TrainingReservations {
    private final EmployeeTrainingBalanceRepository balances;
    private final TrainingDayCalculator calculator;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供培训额度预占及返还使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for training-allowance reservation and refunds; Spring supplies these dependencies.
    public TrainingReservations(EmployeeTrainingBalanceRepository balances, TrainingDayCalculator calculator) {
        this.balances = balances;
        this.calculator = calculator;
    }

    // 在调用方事务中查询并锁定员工余额行，使后续扣减或返还不会覆盖其他并发操作；找不到余额时失败。
    // Find and lock an employee's balance within the caller's transaction to protect later deductions or refunds from concurrent overwrites; fail if no balance exists.
    public EmployeeTrainingBalance lockBalance(Long employeeId) {
        return ServiceChecks.found(balances.findForUpdate(employeeId), "Training balance");
    }

    // 先检查资金和天数均足够，再从余额中扣除课程费用及计算出的培训天数；调用方必须持有余额锁并提供事务。
    // Check that both money and days suffice, then deduct the fee and calculated training days; the caller must hold the balance lock within a transaction.
    public void reserve(EmployeeTrainingBalance balance, CourseBatch batch) {
        BigDecimal days = calculator.trainingDays(batch);
        if (!balance.hasEnoughBudget(batch.getCourseFee()) || !balance.hasEnoughDays(days))
            throw new IllegalStateException("Insufficient training budget or training days");
        balance.deductBudget(batch.getCourseFee());
        balance.deductDays(days);
    }

    // 锁定申请人的余额并返还原课程费和培训天数；调用方须先完成合法且仅一次的状态转换，避免重复退款。
    // Lock the owner's balance and restore the original course fee and training days; the caller must first enforce a valid one-time state transition to avoid duplicate refunds.
    public void release(CourseApplication application) {
        EmployeeTrainingBalance balance = lockBalance(application.getTrainingBalance().getEmployeeId());
        balance.restoreBudget(application.getCourseBatch().getCourseFee());
        balance.restoreDays(calculator.trainingDays(application.getCourseBatch()));
    }
}
