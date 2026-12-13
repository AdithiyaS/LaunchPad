package dev.launchpad.readiness.evaluation;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonValue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Value types for gate evaluation. Mirrors actions/gate-check/src/types.ts. */
public final class EvaluationModels {

    private EvaluationModels() {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record GateEntry(
            @NotBlank @Pattern(regexp = "^[a-z][a-z0-9-]*$") String id,
            @NotNull GateStatus status,
            @Size(max = 200) String owner,
            @Size(max = 2048) String evidence,
            @Size(max = 1000) String reason,
            @Size(max = 2000) String notes) {}

    public record EvaluationInput(List<Environment> environments, Exposure exposure, List<GateEntry> gates) {}

    public enum ErrorCode {
        LP001, LP002, LP003, LP004, LP005, LP006
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record EvaluationError(ErrorCode code, String gateId, String message) {}

    public enum GateOutcome {
        SATISFIED("satisfied"),
        NOT_APPLICABLE("not-applicable"),
        UNSATISFIED("unsatisfied");

        private final String value;

        GateOutcome(String value) {
            this.value = value;
        }

        @JsonValue
        public String value() {
            return value;
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record GateResult(
            String id,
            String title,
            String category,
            GateStatus status,
            GateOutcome outcome,
            String owner,
            String evidence,
            String reason) {}

    public record EvaluationResult(
            Environment environment,
            boolean ready,
            List<String> blocking,
            List<EvaluationError> errors,
            List<GateResult> gates) {}
}
