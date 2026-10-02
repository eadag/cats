package sg.edu.nus.iss.cats.entity;

import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;


@Entity 
@Table (name = "superior_level")
public class SuperiorLevel {
    @Id
    @Column (name = "superior_level", nullable = false, unique = true)
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long superiorLevel;

    @Column (name = "superior_level_name", nullable = false, unique = true)
    private String superiorLevelName; 

    @Column (name = "annual_entitled_budget", nullable = false, precision = 10, scale = 2)
    private BigDecimal annualEntitledBudget;

    @Column (name = "annual_entitled_days", nullable = false, precision = 10, scale = 2)
    private BigDecimal annualEntitledDays;

    public SuperiorLevel() {
        // Default constructor for JPA
    }
    public SuperiorLevel( String superiorLevelName, BigDecimal annualEntitledBudget, BigDecimal annualEntitledDays) {
        DomainChecks.requiredText(superiorLevelName, "Superior level name", 255);
        BigDecimal checkedBudget = DomainChecks.nonNegativeDecimal(annualEntitledBudget, "Annual entitled budget");
        BigDecimal checkedDays = DomainChecks.nonNegativeDecimal(annualEntitledDays, "Annual entitled days");
        this.superiorLevelName = superiorLevelName;
        this.annualEntitledBudget = checkedBudget;
        this.annualEntitledDays = checkedDays;
    }
    public Long getSuperiorLevel() {
        return superiorLevel;
    }
    public String getSuperiorLevelName() {
        return superiorLevelName;
    }
    public void setSuperiorLevelName(String superiorLevelName) {
        this.superiorLevelName = DomainChecks.requiredText(superiorLevelName, "Superior level name", 255);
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
