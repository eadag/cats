package sg.edu.nus.iss.cats.entity;

import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;


@Entity 
@Table (name = "public_holiday")
public class PublicHoliday {
    @Id 
    @GeneratedValue (strategy = jakarta.persistence.GenerationType.IDENTITY)
    @Column (name = "holiday_id", nullable = false, unique = true)
    private Long holidayId;

    @Column (name = "holiday_name", nullable = false, unique = false)
    private String holidayName;

    @Column (name = "holiday_start_date", nullable = false)
    private LocalDate holidayStartDate;

    @Column (name = "holiday_duration", nullable = false)
    private Integer holidayDuration;

    public PublicHoliday() {
        // Default constructor for JPA
    }
    public PublicHoliday(String holidayName, LocalDate holidayStartDate, Integer holidayDuration) {
        DomainChecks.requiredText(holidayName, "Holiday name", 255);
        DomainChecks.required(holidayStartDate, "Holiday start date");
        validateDuration(holidayDuration);
        this.holidayName = holidayName;
        this.holidayStartDate = holidayStartDate;
        this.holidayDuration = holidayDuration;
    }
    public Long getHolidayId() {
        return holidayId;
    }
    public String getHolidayName() {
        return holidayName;
    }
    public LocalDate getHolidayStartDate() {
        return holidayStartDate;
    }
    public Integer getHolidayDuration() {
        return holidayDuration;
    }
    public void setHolidayName(String holidayName) {
        this.holidayName = DomainChecks.requiredText(holidayName, "Holiday name", 255);
    }
    public void setHolidayStartDate(LocalDate holidayStartDate) {
        this.holidayStartDate = DomainChecks.required(holidayStartDate, "Holiday start date");
    }
    public void setHolidayDuration(Integer holidayDuration) {
        validateDuration(holidayDuration);
        this.holidayDuration = holidayDuration;
    }

    
    private static void validateDuration(Integer holidayDuration) {
        if (holidayDuration == null || holidayDuration <= 0) {
            throw new IllegalArgumentException("Holiday duration must be positive");
        }
    }

}
