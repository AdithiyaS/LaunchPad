package dev.launchpad.readiness.app;

import static dev.launchpad.readiness.TestManifests.complete;
import static dev.launchpad.readiness.TestManifests.manifest;
import static dev.launchpad.readiness.TestManifests.verified;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import dev.launchpad.readiness.app.AppViews.PublishRequest;
import dev.launchpad.readiness.app.ApplicationService.AppNotFoundException;
import dev.launchpad.readiness.app.ApplicationService.NameMismatchException;
import dev.launchpad.readiness.catalog.GateCatalog;
import dev.launchpad.readiness.evaluation.Environment;
import dev.launchpad.readiness.evaluation.GateEvaluator;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import tools.jackson.databind.json.JsonMapper;

@ExtendWith(MockitoExtension.class)
class ApplicationServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-07T20:00:00Z");

    @Mock
    private ApplicationRepository repository;

    private ApplicationService service;

    @BeforeEach
    void setUp() {
        JsonMapper mapper = JsonMapper.builder().build();
        service = new ApplicationService(repository, new GateEvaluator(GateCatalog.load(mapper)), mapper,
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void publishCreatesANewApplicationAndEvaluatesEveryEnvironment() {
        when(repository.findByName("demo-app")).thenReturn(Optional.empty());
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var detail = service.publish("demo-app",
                new PublishRequest(manifest("demo-app", List.of(complete("app-scope"))), null, "abc1234", null));

        assertThat(detail.name()).isEqualTo("demo-app");
        assertThat(detail.commitSha()).isEqualTo("abc1234");
        assertThat(detail.updatedAt()).isEqualTo(NOW);
        assertThat(detail.evaluations()).extracting(e -> e.environment())
                .containsExactly(Environment.TESTING, Environment.PRODUCTION);
        assertThat(detail.evaluations()).allSatisfy(e -> assertThat(e.ready()).isFalse());
    }

    @Test
    void publishUpdatesAnExistingApplicationInPlace() {
        ApplicationRecord existing = new ApplicationRecord("demo-app", NOW.minusSeconds(3600));
        when(repository.findByName("demo-app")).thenReturn(Optional.of(existing));
        when(repository.save(existing)).thenReturn(existing);

        service.publish("demo-app", new PublishRequest(manifest("demo-app", List.of()), null, null, null));

        assertThat(existing.getCreatedAt()).isEqualTo(NOW.minusSeconds(3600));
        assertThat(existing.getUpdatedAt()).isEqualTo(NOW);
        assertThat(existing.getManifestJson()).contains("\"name\":\"demo-app\"");
    }

    @Test
    void publishRejectsAPathThatDoesNotMatchTheManifestName() {
        var request = new PublishRequest(manifest("other-app", List.of()), null, null, null);

        assertThatThrownBy(() -> service.publish("demo-app", request)).isInstanceOf(NameMismatchException.class);
        verify(repository, never()).save(any());
    }

    @Test
    void getThrowsWhenTheApplicationIsUnknown() {
        when(repository.findByName("missing-app")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.get("missing-app")).isInstanceOf(AppNotFoundException.class);
    }

    @Test
    void storedManifestsRoundTripThroughJson() {
        when(repository.findByName("demo-app")).thenReturn(Optional.empty());
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        service.publish("demo-app", new PublishRequest(manifest("demo-app", List.of(complete("container"))), List.of(verified("container")), null, null));
        var captor = org.mockito.ArgumentCaptor.forClass(ApplicationRecord.class);
        verify(repository).save(captor.capture());
        when(repository.findAllByOrderByNameAsc()).thenReturn(List.of(captor.getValue()));

        var summaries = service.list();

        assertThat(summaries).singleElement().satisfies(s -> {
            assertThat(s.name()).isEqualTo("demo-app");
            assertThat(s.readiness()).hasSize(2);
            assertThat(s.readiness().getFirst().satisfied()).isGreaterThanOrEqualTo(1);
        });
    }

    @Test
    void claimsPublishedWithoutChecksDoNotCount() {
        when(repository.findByName("demo-app")).thenReturn(Optional.empty());
        when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var detail = service.publish("demo-app",
                new PublishRequest(manifest("demo-app", List.of(complete("container"))), null, null, null));

        assertThat(detail.evaluations().getFirst().blocking()).contains("container");
    }
}
