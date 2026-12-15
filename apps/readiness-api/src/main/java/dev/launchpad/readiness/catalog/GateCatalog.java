package dev.launchpad.readiness.catalog;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import tools.jackson.databind.ObjectMapper;
import dev.launchpad.readiness.evaluation.Environment;
import dev.launchpad.readiness.evaluation.EvaluationModels.Proof;
import dev.launchpad.readiness.evaluation.Exposure;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * The gate catalog shared with the gate-check Action (spec/gate-catalog.json).
 * Loaded once and validated on startup so a broken catalog fails fast instead of mis-evaluating releases.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record GateCatalog(int version, List<Category> categories, List<CatalogGate> gates) {

    public static final String CLASSPATH_LOCATION = "launchpad/gate-catalog.json";

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Category(String id, String title) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record AppliesWhen(Exposure exposure) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CatalogGate(
            String id,
            String category,
            String title,
            String summary,
            List<Environment> requiredFor,
            Proof proof,
            AppliesWhen appliesWhen) {

        public boolean requiredFor(Environment environment) {
            return requiredFor != null && requiredFor.contains(environment);
        }

        public boolean appliesTo(Exposure exposure) {
            return appliesWhen == null || appliesWhen.exposure() == null || appliesWhen.exposure() == exposure;
        }
    }

    public GateCatalog {
        categories = List.copyOf(categories);
        gates = List.copyOf(gates);
        validate(categories, gates);
    }

    public Optional<CatalogGate> find(String id) {
        return gates.stream().filter(g -> g.id().equals(id)).findFirst();
    }

    public static GateCatalog load(ObjectMapper mapper) {
        try (InputStream in = GateCatalog.class.getClassLoader().getResourceAsStream(CLASSPATH_LOCATION)) {
            if (in == null) {
                throw new IllegalStateException("Gate catalog not found on classpath at " + CLASSPATH_LOCATION);
            }
            return mapper.readValue(in, GateCatalog.class);
        } catch (IOException e) {
            throw new UncheckedIOException("Gate catalog could not be read", e);
        } catch (tools.jackson.core.JacksonException e) {
            throw new IllegalStateException("Gate catalog is not valid", e);
        }
    }

    private static void validate(List<Category> categories, List<CatalogGate> gates) {
        Set<String> categoryIds = new HashSet<>();
        categories.forEach(c -> categoryIds.add(c.id()));
        Set<String> seen = new HashSet<>();
        for (CatalogGate gate : gates) {
            if (!seen.add(gate.id())) {
                throw new IllegalStateException("Duplicate gate id in catalog: " + gate.id());
            }
            if (!categoryIds.contains(gate.category())) {
                throw new IllegalStateException("Gate " + gate.id() + " references unknown category " + gate.category());
            }
            if (gate.summary() == null || gate.summary().isBlank()) {
                throw new IllegalStateException("Gate " + gate.id() + " has no plain-language summary");
            }
            if (gate.proof() == null) {
                throw new IllegalStateException("Gate " + gate.id() + " does not say what proof it needs");
            }
        }
    }
}
