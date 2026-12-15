package dev.launchpad.readiness.evaluation;

import dev.launchpad.readiness.catalog.GateCatalog;
import dev.launchpad.readiness.catalog.GateCatalog.CatalogGate;
import dev.launchpad.readiness.evaluation.EvaluationModels.Check;
import dev.launchpad.readiness.evaluation.EvaluationModels.CheckResult;
import dev.launchpad.readiness.evaluation.EvaluationModels.CheckState;
import dev.launchpad.readiness.evaluation.EvaluationModels.ErrorCode;
import dev.launchpad.readiness.evaluation.EvaluationModels.EvaluationError;
import dev.launchpad.readiness.evaluation.EvaluationModels.EvaluationInput;
import dev.launchpad.readiness.evaluation.EvaluationModels.EvaluationResult;
import dev.launchpad.readiness.evaluation.EvaluationModels.GateEntry;
import dev.launchpad.readiness.evaluation.EvaluationModels.GateOutcome;
import dev.launchpad.readiness.evaluation.EvaluationModels.GateResult;
import dev.launchpad.readiness.evaluation.EvaluationModels.Proof;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * Decides whether an application may be deployed to an environment.
 * Stateless and side-effect free. Rules: spec/README.md. Behaviour pinned by spec/test-vectors/evaluation.json,
 * which the TypeScript gate-check Action must also pass, so both implementations always agree.
 */
public final class GateEvaluator {

    private static final Pattern HTTPS_LINK =
            Pattern.compile("https://[A-Za-z0-9][A-Za-z0-9.-]*(:[0-9]+)?([/?#][!-~]*)?");
    private static final Pattern REPO_PATH = Pattern.compile("(?!.*\\.\\.)[A-Za-z0-9._][A-Za-z0-9._/-]*");

    private static final CheckResult UNCHECKED =
            new CheckResult(CheckState.UNCHECKED, "The pipeline has not checked this evidence yet.");
    static final String CONFLICTING_DETAIL = "Conflicting checks were reported for this gate, so none of them counts.";

    private static Check conflicting(String gateId) {
        return new Check(gateId, CheckState.UNCHECKED, CONFLICTING_DETAIL);
    }

    private final GateCatalog catalog;

    public GateEvaluator(GateCatalog catalog) {
        this.catalog = Objects.requireNonNull(catalog, "catalog");
    }

    public EvaluationResult evaluate(EvaluationInput input, Environment environment) {
        List<EvaluationError> errors = new ArrayList<>();
        Map<String, GateEntry> entries = new LinkedHashMap<>();
        Map<String, Check> checks = new HashMap<>();
        // Two reports about one gate cannot both be right: neither is trusted.
        input.checks().forEach(c -> checks.merge(c.gateId(), c, (a, b) -> conflicting(a.gateId())));

        for (GateEntry entry : input.gates()) {
            if (catalog.find(entry.id()).isEmpty()) {
                errors.add(new EvaluationError(ErrorCode.LP001, entry.id(),
                        "Unknown gate \"%s\" is not in the catalog.".formatted(entry.id())));
                continue;
            }
            if (entries.containsKey(entry.id())) {
                errors.add(new EvaluationError(ErrorCode.LP002, entry.id(),
                        "Gate \"%s\" is listed more than once.".formatted(entry.id())));
                continue;
            }
            if (entry.status() == GateStatus.NOT_APPLICABLE && isBlank(entry.reason())) {
                errors.add(new EvaluationError(ErrorCode.LP003, entry.id(),
                        "Gate \"%s\" is n/a but gives no reason.".formatted(entry.id())));
            }
            if (entry.status() == GateStatus.COMPLETE && isBlank(entry.evidence())) {
                errors.add(new EvaluationError(ErrorCode.LP004, entry.id(),
                        "Gate \"%s\" is complete but links no evidence.".formatted(entry.id())));
            }
            if (!isBlank(entry.evidence()) && !isEvidenceReference(entry.evidence())) {
                errors.add(new EvaluationError(ErrorCode.LP006, entry.id(),
                        "Evidence for gate \"%s\" must be an https link or a file path in the repository.".formatted(entry.id())));
            }
            entries.put(entry.id(), entry);
        }

        if (!input.environments().contains(environment)) {
            errors.add(new EvaluationError(ErrorCode.LP005, null,
                    "Environment \"%s\" is not declared in spec.environments.".formatted(environment.value())));
        }

        List<GateResult> gates = catalog.gates().stream()
                .filter(g -> g.requiredFor(environment))
                .map(g -> toResult(g, entries.get(g.id()), input.exposure(), checks.get(g.id())))
                .toList();

        List<String> blocking = gates.stream()
                .filter(g -> g.outcome() == GateOutcome.UNSATISFIED)
                .map(GateResult::id)
                .toList();

        return new EvaluationResult(environment, errors.isEmpty() && blocking.isEmpty(), blocking, List.copyOf(errors), gates);
    }

    private static GateResult toResult(CatalogGate gate, GateEntry entry, Exposure exposure, Check found) {
        GateStatus status = entry == null ? GateStatus.NOT_STARTED : entry.status();
        String owner = entry == null ? null : entry.owner();
        String evidence = entry == null || isBlank(entry.evidence()) ? null : entry.evidence();
        String reason = entry == null || isBlank(entry.reason()) ? null : entry.reason();
        String notes = entry == null || isBlank(entry.notes()) ? null : entry.notes();

        if (!gate.appliesTo(exposure)) {
            String why = reason != null ? reason : "Applies only to %s apps.".formatted(gate.appliesWhen().exposure().value());
            return new GateResult(gate.id(), gate.title(), gate.category(), status, GateOutcome.NOT_APPLICABLE, owner, evidence, why,
                    notes, gate.proof(), null);
        }
        CheckResult check = !needsCheck(gate, entry) ? null
                : found == null ? UNCHECKED : new CheckResult(found.state(), found.detail());
        GateOutcome outcome = isSatisfied(gate, entry, check) ? GateOutcome.SATISFIED : GateOutcome.UNSATISFIED;
        return new GateResult(gate.id(), gate.title(), gate.category(), status, outcome, owner, evidence, reason,
                notes, gate.proof(), check);
    }

    /** Every claim of "done" is checked. Skipping a test or a sign-off is also a claim, so it needs sign-off too. */
    private static boolean needsCheck(CatalogGate gate, GateEntry entry) {
        return entry != null && (entry.status() == GateStatus.COMPLETE
                || (entry.status() == GateStatus.NOT_APPLICABLE && gate.proof() != Proof.DOCUMENT));
    }

    private static boolean isSatisfied(CatalogGate gate, GateEntry entry, CheckResult check) {
        if (entry == null) {
            return false;
        }
        boolean document = gate.proof() == Proof.DOCUMENT;
        boolean verified = check != null && check.state() == CheckState.VERIFIED;
        boolean linked = check != null && check.state() == CheckState.LINKED;
        return switch (entry.status()) {
            case COMPLETE -> isEvidenceReference(entry.evidence()) && (verified || (linked && document));
            case NOT_APPLICABLE -> !isBlank(entry.reason())
                    && (document || (verified && isEvidenceReference(entry.evidence())));
            default -> false;
        };
    }

    /** Free text is not evidence. Whether the target is real is checked by the pipeline. */
    private static boolean isEvidenceReference(String value) {
        return value != null && (HTTPS_LINK.matcher(value).matches() || REPO_PATH.matcher(value).matches());
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
