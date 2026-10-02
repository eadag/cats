package sg.edu.nus.iss.cats.entity;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.HashSet;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

@Entity 
@Table(name = "employee")
public class Employee {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "employee_id")
    private Long employeeId;

    @Column (name = "username", nullable = false, unique = true)
    private String username;

    @Column(name = "password_hashcode", nullable = false)
    private String passwordHash;

    @Column(name = "full_name", nullable = false)
    private String fullName;

    @Column(name = "email", nullable = false)
    private String email;

    @Column(name = "designation_name", nullable = false)    
    private String designationName;

    @Column(name = "create_time", nullable = false, updatable = false)
    private LocalDateTime createAt;

    @Column(name = "update_time", nullable = false)
    private LocalDateTime updateAt;

    @PrePersist // This method will be called before the entity is persisted (inserted into the database)
    private void prePersist() {
        LocalDateTime now = LocalDateTime.now();
        this.createAt = now;
        this.updateAt = now;
    }
    @PreUpdate // This method will be called before the entity is updated (updated in the database)
    private void preUpdate() {
        this.updateAt = LocalDateTime.now();
    }
    
    
    @ManyToOne (fetch = FetchType.LAZY)//many employees can have one reporting manager
    @JoinColumn(name = "reporting_manager_id", referencedColumnName = "employee_id")
    private Employee reportingManager;

    @ManyToOne (fetch = FetchType.LAZY, optional = false)//many employees can have one superior level,and superior level is mandatory for each employee
    @JoinColumn(name = "superior_level", referencedColumnName = "superior_level", nullable = false)
    private SuperiorLevel superiorLevel;

    @ManyToMany (fetch = FetchType.LAZY)// many employees can have many roles
    @JoinTable (//specifying the join table for the many-to-many relationship
        name = "employee_role",
        joinColumns = @JoinColumn(name = "employee_id"),
        inverseJoinColumns = @JoinColumn(name = "role_id")
    )
    private java.util.Set<Role> roles = new HashSet<>();

    protected Employee() {
        // Default constructor for JPA
    }

    public Long getEmployeeId() {
        return employeeId;
    }
    public String getUsername() {
        return username;
    }
    public void setUsername(String username) {
        this.username = DomainChecks.requiredText(username, "Username", 255);
    }
    public String getPasswordHash() {
        return passwordHash;
    }
    public void setPasswordHash(String passwordHash) {
        this.passwordHash = DomainChecks.requiredText(passwordHash, "Password hash", 255);
    }
    public String getFullName() {
        return fullName;
    }  
    public void setFullName(String fullName) {
        this.fullName = DomainChecks.requiredText(fullName, "Full name", 255);
    }
    public String getEmail() {
        return email; 
    }
    public void setEmail(String email) {
        this.email = DomainChecks.requiredText(email, "Email", 255);
    }
    public String getDesignationName() {
        return designationName;
    }
    public void setDesignationName(String designationName) {
        this.designationName = DomainChecks.requiredText(designationName, "Designation name", 255);
    }
    public LocalDateTime getCreateAt() {
        return createAt;
    }
    public LocalDateTime getUpdateAt() {
        return updateAt;
    }
    public Employee getReportingManager() {
        return reportingManager;
    }
    public void setReportingManager(Employee reportingManager) {
        validateReportingManager(reportingManager);
        this.reportingManager = reportingManager;
    }

    private void validateReportingManager(Employee reportingManager) {
        if (reportingManager != null && (reportingManager == this
                || (getEmployeeId() != null && getEmployeeId().equals(reportingManager.getEmployeeId())))) {
            throw new IllegalArgumentException("An employee cannot be their own reporting manager");
        }
    }
    public SuperiorLevel getSuperiorLevel() {
        return superiorLevel;
    }
    public void setSuperiorLevel(SuperiorLevel superiorLevel) {
        this.superiorLevel = DomainChecks.required(superiorLevel, "Superior level");
    }
    public java.util.Set<Role> getRoles() {
        return Collections.unmodifiableSet(roles);
    }
    public void addRole(Role role) {
        DomainChecks.required(role, "Role");
        String roleId = DomainChecks.requiredText(role.getRoleId(), "Role ID", 255);
        if (roles.stream().noneMatch(existing -> roleId.equals(existing.getRoleId()))) {
            roles.add(role);
        }
    }

    
    public void removeRole(Role role) {
        DomainChecks.required(role, "Role");
        String roleId = DomainChecks.requiredText(role.getRoleId(), "Role ID", 255);
        roles.removeIf(existing -> roleId.equals(existing.getRoleId()));
    }
    public Employee(String username, String passwordHash, String fullName, String email, String designationName, Employee reportingManager, SuperiorLevel superiorLevel) {
        DomainChecks.requiredText(username, "Username", 255);
        DomainChecks.requiredText(passwordHash, "Password hash", 255);
        DomainChecks.requiredText(fullName, "Full name", 255);
        DomainChecks.requiredText(email, "Email", 255);
        DomainChecks.requiredText(designationName, "Designation name", 255);
        DomainChecks.required(superiorLevel, "Superior level");
        validateReportingManager(reportingManager);
        this.username = username;
        this.passwordHash = passwordHash;
        this.fullName = fullName;
        this.email = email;
        this.designationName = designationName;
        this.reportingManager = reportingManager;
        this.superiorLevel = superiorLevel;
    }

}
