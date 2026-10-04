package sg.edu.nus.iss.cats.entity;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

@Entity
@Table (name = "employee_training_balance")
public class EmployeeTrainingBalance {
    @Id
    @Column (name = "employee_id", nullable = false, unique = true)
    private Long employeeId;

    @MapsId
    @OneToOne (fetch = jakarta.persistence.FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id", referencedColumnName = "employee_id", nullable = false)
    private Employee employee;
    @ManyToOne (fetch = jakarta.persistence.FetchType.LAZY, optional = false)
    @JoinColumn(name = "budget_designation_id", referencedColumnName = "designation_id", nullable = false)
    // 分配当前额度时依据的职位分类，可与员工当前 designation 不同。
    private Designation budgetDesignation;
    @Column (name = "remaining_balance", nullable = false, precision = 10, scale = 2)
    private BigDecimal remainingBalance;
    @Column (name = "remaining_days", nullable = false, precision = 10, scale = 2)
    private BigDecimal remainingDays;
    @Column (name = "create_date", nullable = false)
    private LocalDateTime createDate;
    @Column (name = "update_date", nullable = false)
    private LocalDateTime updateDate;

    public EmployeeTrainingBalance() {
        // Default constructor for JPA
    }
    public EmployeeTrainingBalance(Employee employee, BigDecimal remainingBalance, BigDecimal remainingDays, Designation budgetDesignation)
    {
        BigDecimal checkedBalance = DomainChecks.nonNegativeDecimal(remainingBalance, "Remaining balance");
        BigDecimal checkedDays = DomainChecks.nonNegativeDecimal(remainingDays, "Remaining days");
        if(employee == null)
        {
            throw new IllegalArgumentException("Employee cannot be null");

        }
        if(budgetDesignation == null )
        {
            throw new IllegalArgumentException("Designation cannot be null");
        }
        this.employee = employee;
        this.remainingBalance = checkedBalance;
        this.remainingDays = checkedDays;
        LocalDateTime now = LocalDateTime.now();
        this.createDate = now;
        this.updateDate = now;
        this.budgetDesignation = budgetDesignation;
    }

    public Employee getEmployee() {
        return employee;
    }
    public Long getEmployeeId() {
        return employeeId;
    }
    public Designation getBudgetDesignation() {
        return budgetDesignation;
    }
    public void setBudgetDesignation(Designation budgetDesignation) {
        if(budgetDesignation == null)
        {
            throw new IllegalArgumentException("Designation cannot be null");
        }
        this.budgetDesignation = budgetDesignation;
        this.updateDate = LocalDateTime.now();
    }
    public BigDecimal getRemainingBalance() {
        return remainingBalance;
    }
    public BigDecimal getRemainingDays() {
        return remainingDays;
    }
    public LocalDateTime getCreateDate() {
        return createDate;
    }
    public LocalDateTime getUpdateDate() {
        return updateDate;
    }
    public void updateBalance(BigDecimal newBalance, BigDecimal newDays) {
        BigDecimal checkedBalance = DomainChecks.nonNegativeDecimal(newBalance, "Remaining balance");
        BigDecimal checkedDays = DomainChecks.nonNegativeDecimal(newDays, "Remaining days");
        this.remainingBalance = checkedBalance;
        this.remainingDays = checkedDays;
        this.updateDate = LocalDateTime.now();
    }

    /** 只查询当前对象的额度，不预留资金，也不能代替事务中的并发控制。 */
    public boolean hasEnoughBudget(BigDecimal amount) {
        BigDecimal checkedAmount = DomainChecks.nonNegativeDecimal(amount, "Amount");
        return this.remainingBalance.compareTo(checkedAmount) >= 0;
    }

    public void deductBudget(BigDecimal amount) {
        BigDecimal checkedAmount = DomainChecks.nonNegativeDecimal(amount, "Amount");
        if (!hasEnoughBudget(checkedAmount)) {
            throw new IllegalStateException("Insufficient training budget");
        }
        BigDecimal result = DomainChecks.nonNegativeDecimal(this.remainingBalance.subtract(checkedAmount), "Remaining balance");
        this.remainingBalance = result;
        this.updateDate = LocalDateTime.now();
    }

    public boolean hasEnoughDays(BigDecimal days) {
        BigDecimal checkedDays = DomainChecks.nonNegativeDecimal(days, "Days");
        return this.remainingDays.compareTo(checkedDays) >= 0;
    }

    public void deductDays(BigDecimal days) {
        BigDecimal checkedDays = DomainChecks.nonNegativeDecimal(days, "Days");
        if (!hasEnoughDays(checkedDays)) {
            throw new IllegalStateException("Insufficient training days");
        }
        BigDecimal result = DomainChecks.nonNegativeDecimal(this.remainingDays.subtract(checkedDays), "Remaining days");
        this.remainingDays = result;
        this.updateDate = LocalDateTime.now();
    }

    public void restoreBudget(BigDecimal amount) {
        BigDecimal checkedAmount = DomainChecks.nonNegativeDecimal(amount, "Amount");
        BigDecimal result = DomainChecks.nonNegativeDecimal(this.remainingBalance.add(checkedAmount), "Remaining balance");
        this.remainingBalance = result;
        this.updateDate = LocalDateTime.now();
    }

    public void restoreDays(BigDecimal days) {
        BigDecimal checkedDays = DomainChecks.nonNegativeDecimal(days, "Days");
        BigDecimal result = DomainChecks.nonNegativeDecimal(this.remainingDays.add(checkedDays), "Remaining days");
        this.remainingDays = result;
        this.updateDate = LocalDateTime.now();
    }
}
