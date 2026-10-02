package sg.edu.nus.iss.cats.entity;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import sg.edu.nus.iss.cats.enums.AttachmentType;


@Entity 
@Table (name = "claim_attachment")
public class ClaimAttachment {
    @Id 
    @GeneratedValue (strategy = jakarta.persistence.GenerationType.IDENTITY)
    @Column (name = "attachment_id", nullable = false, unique = true)
    private Long attachmentId;

    @Enumerated (jakarta.persistence.EnumType.STRING)
    @Column (name = "attachment_type", nullable = false, length = 50)
    private AttachmentType attachmentType;

    @Column (name = "file_name", nullable = false, length = 255)
    private String fileName;

    @Column (name = "storage_key", nullable = false, length = 255, unique = true)
    private String storageKey;

    @Column (name = "mime_type", nullable = false, length = 100)
    private String mimeType;

    @Column (name = "uploaded_at", nullable = false)
    private LocalDateTime uploadedAt;

    @ManyToOne (fetch = jakarta.persistence.FetchType.LAZY, optional = false)
    @JoinColumn (name = "claim_id", nullable = false)
    private CourseFeeClaim courseFeeClaim;

    protected ClaimAttachment() {
        // Default constructor for JPA
    }

    public ClaimAttachment(AttachmentType attachmentType, String fileName, String storageKey, String mimeType, CourseFeeClaim courseFeeClaim) {
        DomainChecks.required(attachmentType, "Attachment type");
        DomainChecks.required(courseFeeClaim, "Course fee claim");
        DomainChecks.requiredText(fileName, "File name", 255);
        DomainChecks.requiredText(storageKey, "Storage key", 255);
        DomainChecks.requiredText(mimeType, "MIME type", 100);
        this.attachmentType = attachmentType;
        this.fileName = fileName;
        this.storageKey = storageKey;
        this.mimeType = mimeType;
        this.uploadedAt = LocalDateTime.now();
        this.courseFeeClaim = courseFeeClaim;
    }

    public Long getAttachmentId() {
        return attachmentId;
    }
    public AttachmentType getAttachmentType() {
        return attachmentType;
    }
    public String getFileName() {
        return fileName;
    }
    public String getStorageKey() {
        return storageKey;
    }
    public String getMimeType() {
        return mimeType;
    }
    public LocalDateTime getUploadedAt() {
        return uploadedAt;
    }
    public CourseFeeClaim getCourseFeeClaim() {
        return courseFeeClaim;
    }

}
