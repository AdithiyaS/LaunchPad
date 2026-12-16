package dev.launchpad.readiness.app;

import com.fasterxml.jackson.annotation.JsonInclude;
import dev.launchpad.readiness.evaluation.Environment;
import dev.launchpad.readiness.evaluation.EvaluationModels.Check;
import dev.launchpad.readiness.evaluation.EvaluationModels.EvaluationInput;
import dev.launchpad.readiness.evaluation.EvaluationModels.GateEntry;
import dev.launchpad.readiness.evaluation.Exposure;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Java view of spec/launchpad.schema.json. Bean Validation mirrors the schema's constraints. */
public record Manifest(
        @NotNull @Pattern(regexp = "launchpad\\.dev/v1") String apiVersion,
        @NotNull @Pattern(regexp = "Application") String kind,
        @NotNull @Valid Metadata metadata,
        @NotNull @Valid Spec spec,
        @NotNull @Size(max = 200) List<@NotNull @Valid GateEntry> gates) {

    public static final String NAME_PATTERN = "^[a-z][a-z0-9-]{1,38}[a-z0-9]$";

    static final String GLOB_PATTERN = "^[A-Za-z0-9._*][A-Za-z0-9._*/-]*$";

    public record Metadata(
            @NotBlank @Pattern(regexp = NAME_PATTERN) String name,
            @Size(max = 280) String description,
            @NotBlank @Size(max = 200) String owner,
            @NotBlank @Size(max = 200) String supportOwner,
            @NotBlank @Size(max = 2048) @Pattern(regexp = "^https?://.+") String repository,
            @NotNull @Pattern(regexp = "public|internal|confidential|restricted") String dataClassification) {}

    /** runtime and build are used by the deploy kit only; apps that do not use it leave them out. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Spec(
            @Valid Runtime runtime,
            @Valid Build build,
            @NotEmpty List<@NotNull Environment> environments,
            @NotNull Exposure exposure,
            @Valid Areas areas,
            List<@NotNull @Pattern(regexp = "^[A-Za-z0-9][A-Za-z0-9-]{0,38}$") String> approvers) {}

    /** Files behind each kind of risk. Used by the pipeline to decide which gates a change reopens. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Areas(
            @Size(min = 1) List<@NotNull @Pattern(regexp = GLOB_PATTERN) String> code,
            @Size(min = 1) List<@NotNull @Pattern(regexp = GLOB_PATTERN) String> security,
            @Size(min = 1) List<@NotNull @Pattern(regexp = GLOB_PATTERN) String> infrastructure) {}

    public record Runtime(@Min(1024) @Max(65535) int port, @NotNull @Valid Health health) {}

    public record Health(@NotBlank @Pattern(regexp = "^/.*") String liveness, @NotBlank @Pattern(regexp = "^/.*") String readiness) {}

    public record Build(@NotBlank String context, @NotBlank String dockerfile, @NotBlank String test) {}

    public EvaluationInput toEvaluationInput(List<Check> checks) {
        return new EvaluationInput(spec.environments(), spec.exposure(), gates, checks);
    }
}
