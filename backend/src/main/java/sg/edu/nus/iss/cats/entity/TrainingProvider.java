package sg.edu.nus.iss.cats.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;


@Entity 
@Table (name = "training_provider")
public class TrainingProvider {
    @Id 
    @GeneratedValue (strategy = jakarta.persistence.GenerationType.IDENTITY)
    @Column (name = "provider_id", nullable = false, unique = true)
    private Long providerId;

    @Column (name = "provider_name", nullable = false)
    private String providerName;

    @Column (name = "contact_email", nullable = false)
    private String contactEmail;

    @Column (name = "contact_phone", nullable = false)
    private String contactPhone;

    @Column (name = "website", nullable = false)
    private String website;

    @Column (name = "is_active", nullable = false)
    private Boolean isActive = true;

    protected TrainingProvider() {
        // Default constructor for JPA
    }
    public TrainingProvider(String providerName, String contactEmail, String contactPhone, String website) {
        DomainChecks.requiredText(providerName, "Provider name", 255);
        DomainChecks.requiredText(contactEmail, "Contact email", 255);
        DomainChecks.requiredText(contactPhone, "Contact phone", 255);
        DomainChecks.requiredText(website, "Website", 255);
        this.providerName = providerName;
        this.contactEmail = contactEmail;
        this.contactPhone = contactPhone;
        this.website = website;
    }
    public Long getProviderId() {
        return providerId;
    }
    public String getProviderName() {
        return providerName;
    }
    public void setProviderName(String providerName) {
        this.providerName = DomainChecks.requiredText(providerName, "Provider name", 255);
    }
    public String getContactEmail() {
        return contactEmail;
    }
    public void setContactEmail(String contactEmail) {
        this.contactEmail = DomainChecks.requiredText(contactEmail, "Contact email", 255);
    }
    public String getContactPhone() {
        return contactPhone;
    }
    public void setContactPhone(String contactPhone) {
        this.contactPhone = DomainChecks.requiredText(contactPhone, "Contact phone", 255);
    }
    public String getWebsite() {
        return website;
    }
    public void setWebsite(String website) {
        this.website = DomainChecks.requiredText(website, "Website", 255);
    }
    public Boolean getIsActive() {
        return isActive;
    }
    public void activate() {
        this.isActive = true;
    }

    
    public void deactivate() {
        this.isActive = false;
    }


}
