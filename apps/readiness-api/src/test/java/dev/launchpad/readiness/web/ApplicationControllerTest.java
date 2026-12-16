package dev.launchpad.readiness.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import dev.launchpad.readiness.TestManifests;
import dev.launchpad.readiness.app.AppViews.AppDetail;
import dev.launchpad.readiness.app.AppViews.AppSummary;
import dev.launchpad.readiness.app.ApplicationService;
import dev.launchpad.readiness.app.ApplicationService.AppNotFoundException;
import dev.launchpad.readiness.app.ApplicationService.NameMismatchException;
import dev.launchpad.readiness.catalog.CatalogConfig;
import dev.launchpad.readiness.evaluation.Environment;
import dev.launchpad.readiness.evaluation.Exposure;
import dev.launchpad.readiness.security.ApiKeyProperties;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(ApplicationController.class)
@Import(CatalogConfig.class)
@EnableConfigurationProperties(ApiKeyProperties.class)
@TestPropertySource(properties = "launchpad.security.api-keys=test-key")
class ApplicationControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private ApplicationService service;

    private static final AppDetail DETAIL = new AppDetail("demo-app", null, "app-team", "platform-oncall",
            "https://github.com/example/demo-app", "internal", Exposure.INTERNAL, List.of(Environment.TESTING),
            null, null, Instant.parse("2026-11-07T20:00:00Z"), List.of());

    @Test
    void listsApplications() throws Exception {
        when(service.list()).thenReturn(List.of(new AppSummary("demo-app", "app-team", "platform-oncall", Exposure.INTERNAL,
                "internal", Instant.parse("2026-11-07T20:00:00Z"), List.of())));

        mvc.perform(get("/api/v1/apps"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("demo-app"))
                .andExpect(jsonPath("$[0].exposure").value("internal"));
    }

    @Test
    void returnsAProblemDocumentForUnknownApps() throws Exception {
        when(service.get("missing-app")).thenThrow(new AppNotFoundException("missing-app"));

        mvc.perform(get("/api/v1/apps/missing-app"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Application not found"));
    }

    @Test
    void rejectsInvalidAppNamesInThePath() throws Exception {
        mvc.perform(get("/api/v1/apps/Not_Valid")).andExpect(status().isBadRequest());
    }

    @Test
    void publishRequiresAnApiKey() throws Exception {
        mvc.perform(put("/api/v1/apps/demo-app/manifest").contentType(MediaType.APPLICATION_JSON).content(TestManifests.VALID_JSON))
                .andExpect(status().isUnauthorized());
        verify(service, never()).publish(any(), any());
    }

    @Test
    void publishesAValidManifest() throws Exception {
        when(service.publish(eq("demo-app"), any())).thenReturn(DETAIL);

        mvc.perform(put("/api/v1/apps/demo-app/manifest").header("X-Api-Key", "test-key")
                        .contentType(MediaType.APPLICATION_JSON).content(TestManifests.VALID_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("demo-app"));
    }

    @Test
    void publishesAManifestWithoutTheDeployKitFields() throws Exception {
        String bare = TestManifests.VALID_JSON
                .replaceAll("\\s*\"runtime\": \\{[^\\n]*\\n", "\n")
                .replaceAll("\\s*\"build\": \\{[^\\n]*\\n", "\n");
        org.assertj.core.api.Assertions.assertThat(bare).doesNotContain("runtime").doesNotContain("dockerfile");
        when(service.publish(eq("demo-app"), any())).thenReturn(DETAIL);
        mvc.perform(put("/api/v1/apps/demo-app/manifest").header("X-Api-Key", "test-key")
                        .contentType(MediaType.APPLICATION_JSON).content(bare))
                .andExpect(status().isOk());
    }

    @Test
    void rejectsManifestsThatBreakTheContract() throws Exception {
        String badName = TestManifests.VALID_JSON.replace("\"name\": \"demo-app\"", "\"name\": \"Demo_App\"");

        mvc.perform(put("/api/v1/apps/demo-app/manifest").header("X-Api-Key", "test-key")
                        .contentType(MediaType.APPLICATION_JSON).content(badName))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        verify(service, never()).publish(any(), any());
    }

    @Test
    void rejectsUnknownFieldsToCatchTypos() throws Exception {
        String typo = TestManifests.VALID_JSON.replace("\"gates\":", "\"gatez\": [], \"gates\":");

        mvc.perform(put("/api/v1/apps/demo-app/manifest").header("X-Api-Key", "test-key")
                        .contentType(MediaType.APPLICATION_JSON).content(typo))
                .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsUnknownGateStatuses() throws Exception {
        String bad = TestManifests.VALID_JSON.replace("\"status\": \"complete\"", "\"status\": \"done\"");

        mvc.perform(put("/api/v1/apps/demo-app/manifest").header("X-Api-Key", "test-key")
                        .contentType(MediaType.APPLICATION_JSON).content(bad))
                .andExpect(status().isBadRequest());
    }

    @Test
    void mapsANameMismatchToBadRequest() throws Exception {
        when(service.publish(eq("demo-app"), any())).thenThrow(new NameMismatchException("demo-app", "other"));

        mvc.perform(put("/api/v1/apps/demo-app/manifest").header("X-Api-Key", "test-key")
                        .contentType(MediaType.APPLICATION_JSON).content(TestManifests.VALID_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Name mismatch"));
    }

    @Test
    void servesTheGateCatalog() throws Exception {
        mvc.perform(get("/api/v1/catalog"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(1))
                .andExpect(jsonPath("$.gates[0].id").value("app-scope"));
    }
}
