package dev.launchpad.readiness.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

import dev.launchpad.readiness.catalog.GateCatalog.CatalogGate;
import dev.launchpad.readiness.catalog.GateCatalog.Category;
import dev.launchpad.readiness.evaluation.Environment;
import dev.launchpad.readiness.evaluation.EvaluationModels.Proof;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class GateCatalogTest {

    @Test
    void loadsTheSharedCatalogFromTheClasspath() {
        GateCatalog catalog = GateCatalog.load(JsonMapper.builder().build());

        assertThat(catalog.version()).isEqualTo(1);
        assertThat(catalog.gates()).isNotEmpty();
        assertThat(catalog.find("pen-test")).get().extracting(g -> g.appliesWhen().exposure().value()).isEqualTo("public");
        assertThat(catalog.find("does-not-exist")).isEmpty();
    }

    @Test
    void everyGateIsRequiredForProductionExceptPostRelease() {
        GateCatalog catalog = GateCatalog.load(JsonMapper.builder().build());

        assertThat(catalog.gates()).filteredOn(g -> !g.requiredFor(Environment.PRODUCTION))
                .extracting(CatalogGate::id).containsExactly("post-release");
    }

    @Test
    void rejectsDuplicateGateIds() {
        List<Category> categories = List.of(new Category("c", "C"));
        CatalogGate gate = new CatalogGate("a", "c", "A", "Explained.", List.of(), Proof.DOCUMENT, null);

        assertThatIllegalStateException().isThrownBy(() -> new GateCatalog(1, categories, List.of(gate, gate)))
                .withMessageContaining("Duplicate");
    }

    @Test
    void rejectsGatesThatDoNotSayWhatProofTheyNeed() {
        CatalogGate gate = new CatalogGate("a", "c", "A", "Explained.", List.of(), null, null);

        assertThatIllegalStateException().isThrownBy(() -> new GateCatalog(1, List.of(new Category("c", "C")), List.of(gate)))
                .withMessageContaining("proof");
    }

    @Test
    void rejectsGatesWithoutAPlainLanguageSummary() {
        CatalogGate gate = new CatalogGate("a", "c", "A", " ", List.of(), Proof.DOCUMENT, null);

        assertThatIllegalStateException().isThrownBy(() -> new GateCatalog(1, List.of(new Category("c", "C")), List.of(gate)))
                .withMessageContaining("summary");
    }

    @Test
    void servesEveryGateWithItsSummary() {
        GateCatalog catalog = GateCatalog.load(JsonMapper.builder().build());

        assertThat(catalog.gates()).allSatisfy(g -> assertThat(g.summary()).isNotBlank().endsWith("."));
    }

    @Test
    void rejectsGatesInUnknownCategories() {
        CatalogGate gate = new CatalogGate("a", "missing", "A", "Explained.", List.of(), Proof.DOCUMENT, null);

        assertThatIllegalStateException().isThrownBy(() -> new GateCatalog(1, List.of(), List.of(gate)))
                .withMessageContaining("unknown category");
    }
}
