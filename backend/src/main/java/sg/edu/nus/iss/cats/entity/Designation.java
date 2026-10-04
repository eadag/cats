package sg.edu.nus.iss.cats.entity;

import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;


/** 职位分类及其年度培训额度标准；审批上下级由 Employee.reportingManager 表达。 */
@Entity
@Table (name = "designation")
public class Designation {
    @Id
    @Column (name = "designation_id", nullable = false, unique = true)
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long designationId;

    @Column (name = "designation_name", nullable = false, unique = true)
    private String designationName;

    @Column (name = "annual_entitled_budget", nullable = false, precision = 10, scale = 2)
    private BigDecimal annualEntitledBudget;

    @Column (name = "annual_entitled_days", nullable = false, precision = 10, scale = 2)
    private BigDecimal annualEntitledDays;

    public Designation() {
        // Default constructor for JPA
    }
    public Designation( String designationName, BigDecimal annualEntitledBudget, BigDecimal annualEntitledDays) {
        DomainChecks.requiredText(designationName, "Designation name", 255);
        BigDecimal checkedBudget = DomainChecks.nonNegativeDecimal(annualEntitledBudget, "Annual entitled budget");
        BigDecimal checkedDays = DomainChecks.nonNegativeDecimal(annualEntitledDays, "Annual entitled days");
        this.designationName = designationName;
        this.annualEntitledBudget = checkedBudget;
        this.annualEntitledDays = checkedDays;
    }
    public Long getDesignationId() {
        return designationId;
    }
    public String getDesignationName() {
        return designationName;
    }
    public void setDesignationName(String designationName) {
        this.designationName = DomainChecks.requiredText(designationName, "Designation name", 255);
    }
    public BigDecimal getAnnualEntitledBudget() {
        return annualEntitledBudget;
    }
    public void setAnnualEntitledBudget(BigDecimal annualEntitledBudget) {
        this.annualEntitledBudget = DomainChecks.nonNegativeDecimal(annualEntitledBudget, "Annual entitled budget");
    }
    public BigDecimal getAnnualEntitledDays() {
        return annualEntitledDays;
    }
    public void setAnnualEntitledDays(BigDecimal annualEntitledDays) {
        this.annualEntitledDays = DomainChecks.nonNegativeDecimal(annualEntitledDays, "Annual entitled days");
    }


}
