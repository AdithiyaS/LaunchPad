package dev.launchpad.readiness.app;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import dev.launchpad.readiness.app.AppViews.AppDetail;
import dev.launchpad.readiness.app.AppViews.AppSummary;
import dev.launchpad.readiness.app.AppViews.PublishRequest;
import dev.launchpad.readiness.app.AppViews.ReadinessSummary;
import dev.launchpad.readiness.evaluation.EvaluationModels.EvaluationResult;
import dev.launchpad.readiness.evaluation.GateEvaluator;
import java.time.Clock;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ApplicationService {

    private static final Logger log = LoggerFactory.getLogger(ApplicationService.class);

    private final ApplicationRepository repository;
    private final GateEvaluator evaluator;
    private final ObjectMapper mapper;
    private final Clock clock;

    public ApplicationService(ApplicationRepository repository, GateEvaluator evaluator, ObjectMapper mapper, Clock clock) {
        this.repository = repository;
        this.evaluator = evaluator;
        this.mapper = mapper;
        this.clock = clock;
    }

    /** Creates or replaces the manifest for an app. The path name must match metadata.name. */
    @Transactional
    public AppDetail publish(String name, PublishRequest request) {
        Manifest manifest = request.manifest();
        if (!name.equals(manifest.metadata().name())) {
            throw new NameMismatchException(name, manifest.metadata().name());
        }
        ApplicationRecord record = repository.findByName(name)
                .orElseGet(() -> new ApplicationRecord(name, clock.instant()));
        record.apply(manifest, toJson(manifest), request.commitSha(), request.runUrl(), clock.instant());
        ApplicationRecord saved = repository.save(record);
        log.info("Manifest published app={} commit={}", name, request.commitSha());
        return toDetail(saved, manifest);
    }

    @Transactional(readOnly = true)
    public List<AppSummary> list() {
        return repository.findAllByOrderByNameAsc().stream().map(this::toSummary).toList();
    }

    @Transactional(readOnly = true)
    public AppDetail get(String name) {
        ApplicationRecord record = repository.findByName(name).orElseThrow(() -> new AppNotFoundException(name));
        return toDetail(record, fromJson(record.getManifestJson()));
    }

    private AppSummary toSummary(ApplicationRecord record) {
        Manifest manifest = fromJson(record.getManifestJson());
        List<ReadinessSummary> readiness = evaluateAll(manifest).stream().map(ReadinessSummary::of).toList();
        return new AppSummary(record.getName(), record.getOwner(), record.getSupportOwner(), manifest.spec().exposure(),
                record.getDataClassification(), record.getUpdatedAt(), readiness);
    }

    private AppDetail toDetail(ApplicationRecord record, Manifest manifest) {
        return new AppDetail(record.getName(), manifest.metadata().description(), record.getOwner(), record.getSupportOwner(),
                record.getRepository(), record.getDataClassification(), manifest.spec().exposure(), manifest.spec().environments(),
                record.getCommitSha(), record.getRunUrl(), record.getUpdatedAt(), evaluateAll(manifest));
    }

    /** Evaluates every environment the app declares, in declaration order. */
    private List<EvaluationResult> evaluateAll(Manifest manifest) {
        return manifest.spec().environments().stream()
                .map(env -> evaluator.evaluate(manifest.toEvaluationInput(), env))
                .toList();
    }

    private String toJson(Manifest manifest) {
        try {
            return mapper.writeValueAsString(manifest);
        } catch (JacksonException e) {
            throw new IllegalStateException("Manifest could not be serialized", e);
        }
    }

    private Manifest fromJson(String json) {
        try {
            return mapper.readValue(json, Manifest.class);
        } catch (JacksonException e) {
            throw new IllegalStateException("Stored manifest could not be read", e);
        }
    }

    public static class AppNotFoundException extends RuntimeException {
        public AppNotFoundException(String name) {
            super("No application named \"%s\" has been onboarded.".formatted(name));
        }
    }

    public static class NameMismatchException extends RuntimeException {
        public NameMismatchException(String pathName, String manifestName) {
            super("Path name \"%s\" does not match metadata.name \"%s\".".formatted(pathName, manifestName));
        }
    }
}
