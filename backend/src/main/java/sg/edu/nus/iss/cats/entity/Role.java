package sg.edu.nus.iss.cats.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;


@Entity 
@Table (name = "role")
public class Role {
    @Id 
    @Column (name = "role_id", nullable = false, unique = true)
    private String roleId;

    @Column (name = "role_name", nullable = false)
    private String roleName;

    public Role() {
        // Default constructor for JPA
    }
    public Role(String roleId, String roleName) {
        DomainChecks.requiredText(roleId, "Role ID", 255);
        DomainChecks.requiredText(roleName, "Role name", 255);
        this.roleId = roleId;
        this.roleName = roleName;
    }
    public String getRoleId() {
        return roleId;
    }
    public String getRoleName() {
        return roleName;
    }
    public void setRoleName(String roleName) {
        this.roleName = DomainChecks.requiredText(roleName, "Role name", 255);
    }

}
