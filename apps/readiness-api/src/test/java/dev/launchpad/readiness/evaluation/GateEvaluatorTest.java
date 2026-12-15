package dev.launchpad.readiness.evaluation;

import static dev.launchpad.readiness.TestManifests.complete;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNullPointerException;

import dev.launchpad.readiness.TestManifests;
import dev.launchpad.readiness.catalog.GateCatalog;
import dev.launchpad.readiness.evaluation.EvaluationModels.EvaluationInput;
import dev.launchpad.readiness.evaluation.EvaluationModels.GateEntry;
import dev.launchpad.readiness.evaluation.EvaluationModels.GateOutcome;
import dev.launchpad.readiness.evaluation.EvaluationModels.GateResult;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class GateEvaluatorTest {

    private final GateCatalog catalog = GateCatalog.load(JsonMapper.builder().build());
    private final GateEvaluator evaluator = new GateEvaluator(catalog);

    private EvaluationInput input(Exposure exposure, List<GateEntry> gates) {
        return new EvaluationInput(List.of(Environment.TESTING, Environment.PRODUCTION), exposure, gates,
                gates.stream().map(g -> TestManifests.verified(g.id())).toList());
    }

    @Test
    void rejectsNullCatalog() {
        assertThatNullPointerException().isThrownBy(() -> new GateEvaluator(null));
    }

    @Test
    void missingGateIsReportedAsNotStarted() {
        GateResult scope = evaluator.evaluate(input(Exposure.INTERNAL, List.of()), Environment.TESTING).gates().stream()
                .filter(g -> g.id().equals("app-scope")).findFirst().orElseThrow();

        assertThat(scope.status()).isEqualTo(GateStatus.NOT_STARTED);
        assertThat(scope.outcome()).isEqualTo(GateOutcome.UNSATISFIED);
    }

    @Test
    void carriesNotesIntoTheResultSoPeopleSeeWhyAGateIsOpen() {
        GateEntry inProgress = new GateEntry("app-scope", GateStatus.IN_PROGRESS, null, null, null, null, "Waiting on the owner.");
        GateResult scope = evaluator.evaluate(input(Exposure.INTERNAL, List.of(inProgress)), Environment.TESTING).gates().stream()
                .filter(g -> g.id().equals("app-scope")).findFirst().orElseThrow();

        assertThat(scope.notes()).isEqualTo("Waiting on the owner.");
    }

    @Test
    void gatesComeBackInCatalogOrder() {
        List<String> expected = catalog.gates().stream().filter(g -> g.requiredFor(Environment.PRODUCTION))
                .map(GateCatalog.CatalogGate::id).toList();

        assertThat(evaluator.evaluate(input(Exposure.PUBLIC, List.of()), Environment.PRODUCTION).gates())
                .extracting(GateResult::id).containsExactlyElementsOf(expected);
    }

    @Test
    void conditionalGatesExplainWhyTheyDoNotApply() {
        GateResult pen = evaluator.evaluate(input(Exposure.INTERNAL, List.of()), Environment.PRODUCTION).gates().stream()
                .filter(g -> g.id().equals("pen-test")).findFirst().orElseThrow();

        assertThat(pen.outcome()).isEqualTo(GateOutcome.NOT_APPLICABLE);
        assertThat(pen.reason()).contains("public");
    }

    @Test
    void ownerAndEvidenceAreCarriedThrough() {
        GateResult container = evaluator.evaluate(input(Exposure.INTERNAL, List.of(complete("container"))), Environment.TESTING)
                .gates().stream().filter(g -> g.id().equals("container")).findFirst().orElseThrow();

        assertThat(container.owner()).isEqualTo("platform");
        assertThat(container.evidence()).isEqualTo("https://example.com/evidence/container");
        assertThat(container.outcome()).isEqualTo(GateOutcome.SATISFIED);
    }

    @Test
    void blankEvidenceIsTreatedAsMissing() {
        GateEntry blank = new GateEntry("container", GateStatus.COMPLETE, null, "   ", null, null, null);

        var result = evaluator.evaluate(input(Exposure.INTERNAL, List.of(blank)), Environment.TESTING);

        assertThat(result.blocking()).contains("container");
        assertThat(result.ready()).isFalse();
    }
}
