package dev.launchpad.readiness.evaluation;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Arrays;

public enum GateStatus {
    NOT_STARTED("not-started"),
    IN_PROGRESS("in-progress"),
    BLOCKED("blocked"),
    COMPLETE("complete"),
    NOT_APPLICABLE("n/a");

    private final String value;

    GateStatus(String value) {
        this.value = value;
    }

    @JsonValue
    public String value() {
        return value;
    }

    @JsonCreator
    public static GateStatus fromValue(String value) {
        return Arrays.stream(values())
                .filter(s -> s.value.equals(value))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown gate status: " + value));
    }
}
