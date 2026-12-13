package dev.launchpad.readiness.app;

import com.fasterxml.jackson.annotation.JsonInclude;
import dev.launchpad.readiness.evaluation.Environment;
import dev.launchpad.readiness.evaluation.EvaluationModels.Check;
import dev.launchpad.readiness.evaluation.EvaluationModels.EvaluationResult;
import dev.launchpad.readiness.evaluation.Exposure;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

/** Request and response shapes for the HTTP API. */
public final class AppViews {

    private AppViews() {}

    public record PublishRequest(
            @NotNull @Valid Manifest manifest,
            @Size(max = 200) List<@NotNull @Valid Check> checks,
            @Size(max = 64) @Pattern(regexp = "^[0-9a-f]{7,64}$") String commitSha,
            @Size(max = 2048) @Pattern(regexp = "^https://.+") String runUrl) {}

    public record ReadinessSummary(Environment environment, boolean ready, int satisfied, int required, int blocking, int errors) {

        static ReadinessSummary of(EvaluationResult r) {
            int notBlocking = r.gates().size() - r.blocking().size();
            return new ReadinessSummary(r.environment(), r.ready(), notBlocking, r.gates().size(), r.blocking().size(), r.errors().size());
        }
    }

    public record AppSummary(
            String name,
            String owner,
            String supportOwner,
            Exposure exposure,
            String dataClassification,
            Instant updatedAt,
            List<ReadinessSummary> readiness) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record AppDetail(
            String name,
            String description,
            String owner,
            String supportOwner,
            String repository,
            String dataClassification,
            Exposure exposure,
            List<Environment> environments,
            String commitSha,
            String runUrl,
            Instant updatedAt,
            List<EvaluationResult> evaluations) {}
}
