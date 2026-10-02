package sg.edu.nus.iss.cats.entity;

import java.math.BigDecimal;
import java.math.RoundingMode;


final class DomainChecks {
    private static final BigDecimal MAX_DECIMAL = new BigDecimal("99999999.99");

    private DomainChecks() {
    }

    static <T> T required(T value, String fieldName) {
        if (value == null) {
            throw new IllegalArgumentException(fieldName + " cannot be null");
        }
        return value;
    }

    static String requiredText(String value, String fieldName, int maxLength) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(fieldName + " cannot be blank");
        }
        if (value.length() > maxLength) {
            throw new IllegalArgumentException(fieldName + " cannot exceed " + maxLength + " characters");
        }
        return value;
    }

    static BigDecimal nonNegativeDecimal(BigDecimal value, String fieldName) {
        required(value, fieldName);
        if (value.signum() < 0) {
            throw new IllegalArgumentException(fieldName + " cannot be negative");
        }
        if (value.compareTo(MAX_DECIMAL) > 0) {
            throw new IllegalArgumentException(fieldName + " cannot exceed 99999999.99");
        }
        try {
            return value.setScale(2, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException ex) {
            throw new IllegalArgumentException(fieldName + " must be exactly representable with two decimal places", ex);
        }
    }

    static BigDecimal positiveDecimal(BigDecimal value, String fieldName) {
        BigDecimal checked = nonNegativeDecimal(value, fieldName);
        if (checked.signum() == 0) {
            throw new IllegalArgumentException(fieldName + " must be positive");
        }
        return checked;
    }
}
