package sg.edu.nus.iss.cats.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import sg.edu.nus.iss.cats.enums.CourseDomainName;


@Entity 
@Table (name = "course_domain")
public class CourseDomain {
    @Id 
    @GeneratedValue (strategy = jakarta.persistence.GenerationType.IDENTITY)
    @Column (name = "domain_id", nullable = false, unique = true)
    private Long domainId;

    @Column (name = "domain_code", nullable = false, unique = true)
    private String domainCode;

    @Enumerated (EnumType.STRING)
    @Column (name = "domain_name", nullable = false, unique = true)
    private CourseDomainName domainName;

    @Column (name = "is_active", nullable = false)
    private Boolean isActive = true;
    
    protected CourseDomain() {
        // Default constructor for JPA
    }
    public CourseDomain(String domainCode, CourseDomainName domainName, Boolean isActive) {
        if(domainName == null)
        {
            throw new IllegalArgumentException("Domain name cannot be null");
        }
        if(isActive == null)
        {
            throw new IllegalArgumentException("Active status cannot be null");
        }
        if(domainCode == null || domainCode.isBlank())
        {
            throw new IllegalArgumentException("Domain code cannot be blank");
        }
        if(domainCode.length() > 255)
        {
            throw new IllegalArgumentException("Domain code cannot exceed 255 characters");
        }
        this.domainCode = domainCode;
        this.domainName = domainName;
        this.isActive = isActive;
    }
    public Long getDomainId() {
        return domainId;
    }
    public String getDomainCode() {
        return domainCode;
    }
    /** 修改代码时也要检查，避免通过 setter 绕过构造器规则。 */
    public void setDomainCode(String domainCode) {
        this.domainCode = DomainChecks.requiredText(domainCode, "Domain code", 255);
    }
    public CourseDomainName getDomainName() {
        return domainName; 
    }
    public void setDomainName(CourseDomainName domainName) {
        if(domainName == null )
        {
            throw new IllegalArgumentException("Domain name cannot be null");
        }
        this.domainName = domainName;
    }
    public Boolean getIsActive() {
        return isActive;
    }
    
    public void activate()
    {
        this.isActive = true;
    }
    
    public void deactivate()
    {
        this.isActive = false;
    }


}
