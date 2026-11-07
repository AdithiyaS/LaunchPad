package dev.launchpad.readiness.evaluation;

import static org.assertj.core.api.Assertions.assertThat;

import dev.launchpad.readiness.catalog.GateCatalog;
import dev.launchpad.readiness.evaluation.EvaluationModels.EvaluationError;
import dev.launchpad.readiness.evaluation.EvaluationModels.EvaluationInput;
import dev.launchpad.readiness.evaluation.EvaluationModels.EvaluationResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.json.JsonMapper;

/**
 * Runs the shared vectors in spec/test-vectors/evaluation.json.
 * The TypeScript gate-check Action runs the same file, so the pipeline and the API can never disagree.
 */
class GateEvaluatorVectorsTest {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static final GateEvaluator EVALUATOR = new GateEvaluator(GateCatalog.load(MAPPER));

    record Expectation(boolean ready, List<String> blocking, List<String> errors) {}

    record VectorCase(String name, Environment environment, EvaluationInput input, Expectation expect) {}

    record VectorFile(List<VectorCase> cases) {}

    static Stream<Arguments> cases() throws Exception {
        Path file = Path.of(System.getProperty("launchpad.spec.dir", "../../spec"), "test-vectors", "evaluation.json");
        VectorFile vectors = MAPPER.readerFor(VectorFile.class)
                .without(tools.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .readValue(Files.readString(file));
        assertThat(vectors.cases()).isNotEmpty();
        return vectors.cases().stream().map(c -> Arguments.of(Named.of(c.name(), c)));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("cases")
    void matchesSharedVector(VectorCase c) {
        EvaluationResult result = EVALUATOR.evaluate(c.input(), c.environment());

        assertThat(result.ready()).isEqualTo(c.expect().ready());
        assertThat(result.blocking()).containsExactlyElementsOf(c.expect().blocking());
        assertThat(result.errors()).extracting(EvaluationError::code).extracting(Enum::name)
                .containsExactlyElementsOf(c.expect().errors());
    }
}
