package dev.launchpad.readiness;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Full stack against a real PostgreSQL: Flyway migration, JPA mapping, API key filter and JSON contract.
 * Skipped automatically where Docker is unavailable; always runs in CI.
 */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"launchpad.security.api-keys=it-key", "management.server.port=0"})
@Testcontainers(disabledWithoutDocker = true)
class ReadinessApiIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:16-alpine");

    @LocalServerPort
    private int port;

    private RestClient client() {
        return RestClient.builder().baseUrl("http://localhost:" + port).defaultStatusHandler(HttpStatusCode::isError, (req, res) -> {}).build();
    }

    @Test
    void publishesThenReadsBackAnApplication() {
        var put = client().put().uri("/api/v1/apps/demo-app/manifest").header("X-Api-Key", "it-key")
                .contentType(MediaType.APPLICATION_JSON).body(TestManifests.VALID_JSON).retrieve().toEntity(String.class);
        assertThat(put.getStatusCode().value()).isEqualTo(200);

        var detail = client().get().uri("/api/v1/apps/demo-app").retrieve().toEntity(String.class);
        assertThat(detail.getStatusCode().value()).isEqualTo(200);
        assertThat(detail.getBody()).contains("\"commitSha\":\"0123abcd\"").contains("\"environment\":\"production\"");

        var list = client().get().uri("/api/v1/apps").retrieve().toEntity(String.class);
        assertThat(list.getBody()).contains("demo-app");
    }

    @Test
    void republishingUpdatesTheSameRow() {
        for (int i = 0; i < 2; i++) {
            var res = client().put().uri("/api/v1/apps/demo-app/manifest").header("X-Api-Key", "it-key")
                    .contentType(MediaType.APPLICATION_JSON).body(TestManifests.VALID_JSON).retrieve().toEntity(String.class);
            assertThat(res.getStatusCode().value()).isEqualTo(200);
        }
        var list = client().get().uri("/api/v1/apps").retrieve().body(String.class);
        assertThat(list.split("\"name\":\"demo-app\"", -1)).hasSize(2);
    }

    @Test
    void rejectsWritesWithoutTheKey() {
        var res = client().put().uri("/api/v1/apps/demo-app/manifest")
                .contentType(MediaType.APPLICATION_JSON).body(TestManifests.VALID_JSON).retrieve().toEntity(String.class);
        assertThat(res.getStatusCode().value()).isEqualTo(401);
    }
}
