package sg.edu.nus.iss.cats.support;

import static org.junit.jupiter.api.Assertions.*;
import java.util.Locale;
import org.junit.jupiter.api.Test;

import sg.edu.nus.iss.cats.helper.BusinessNumber;

class BusinessNumberTests {
    // 四类编号使用不同前缀，相同 ID 始终生成相同编号。
    // Each record type has its own prefix and a stable number for a given ID.
    @Test
    void formatsEachTypeAndPreservesLargeIds() {
        assertEquals("CRS-000001", BusinessNumber.course(1L));
        assertEquals("APP-000108", BusinessNumber.application(108L));
        assertEquals("CLM-000036", BusinessNumber.claim(36L));
        assertEquals("EMP-000025", BusinessNumber.employee(25L));
        assertEquals("CRS-1000000", BusinessNumber.course(1000000L));
        assertEquals("EMP-9223372036854775807", BusinessNumber.employee(Long.MAX_VALUE));
        assertNull(BusinessNumber.course(null));
    }

    // 系统区域改变也不能生成不同数字字符，防止跨环境编号变化。
    // Locale changes must not alter digit characters or numbers across environments.
    @Test
    void formattingIsIndependentOfDefaultLocale() {
        Locale previous = Locale.getDefault();
        try {
            Locale.setDefault(Locale.forLanguageTag("ar-EG"));
            assertEquals("APP-000012", BusinessNumber.application(12L));
        } finally {
            Locale.setDefault(previous);
        }
    }
}
