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

    // 停用保留员工及历史关联；新账号默认启用。
    // Deactivation retains the employee and historical links; new accounts start active.
    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;

    // 返回账号是否仍可使用系统。
    // Return whether the account is still allowed to use the system.
    public boolean getIsActive() { return isActive; }

    // 只改变账号状态，权限及汇报关系检查由 Service 处理。
    // Change account state only; the service checks permissions and reporting relationships.
    public void deactivate() { this.isActive = false; }

    @Column(name = "email", nullable = false)
    private String email;

    @Column(name = "job_title", nullable = false)
    // 具体岗位名称，例如 Software Engineer；培训额度由 designation 关联决定。
    private String jobTitle;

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

    @ManyToOne (fetch = FetchType.LAZY, optional = false)//many employees can have one designation,and designation is mandatory for each employee
    @JoinColumn(name = "designation_id", referencedColumnName = "designation_id", nullable = false)
    private Designation designation;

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
    public String getJobTitle() {
        return jobTitle;
    }
    public void setJobTitle(String jobTitle) {
        this.jobTitle = DomainChecks.requiredText(jobTitle, "Job title", 255);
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
    public Designation getDesignation() {
        return designation;
    }
    public void setDesignation(Designation designation) {
        this.designation = DomainChecks.required(designation, "Designation");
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
    public Employee(String username, String passwordHash, String fullName, String email, String jobTitle, Employee reportingManager, Designation designation) {
        DomainChecks.requiredText(username, "Username", 255);
        DomainChecks.requiredText(passwordHash, "Password hash", 255);
        DomainChecks.requiredText(fullName, "Full name", 255);
        DomainChecks.requiredText(email, "Email", 255);
        DomainChecks.requiredText(jobTitle, "Job title", 255);
        DomainChecks.required(designation, "Designation");
        validateReportingManager(reportingManager);
        this.username = username;
        this.passwordHash = passwordHash;
        this.fullName = fullName;
        this.email = email;
        this.jobTitle = jobTitle;
        this.reportingManager = reportingManager;
        this.designation = designation;
    }

}
