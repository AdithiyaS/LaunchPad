package dev.launchpad.readiness.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class ApiKeyFilterTest {

    private MockHttpServletResponse run(ApiKeyFilter filter, String method, String uri, String key) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(method, uri);
        if (key != null) {
            request.addHeader(ApiKeyFilter.HEADER, key);
        }
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response;
    }

    @Test
    void allowsReadsWithoutAKey() throws Exception {
        var filter = new ApiKeyFilter(new ApiKeyProperties(List.of("k1")));
        assertThat(run(filter, "GET", "/api/v1/apps", null).getStatus()).isEqualTo(200);
    }

    @Test
    void acceptsAnyConfiguredKeySoKeysCanBeRotated() throws Exception {
        var filter = new ApiKeyFilter(new ApiKeyProperties(List.of("old-key", "new-key")));
        assertThat(run(filter, "PUT", "/api/v1/apps/a/manifest", "old-key").getStatus()).isEqualTo(200);
        assertThat(run(filter, "PUT", "/api/v1/apps/a/manifest", "new-key").getStatus()).isEqualTo(200);
    }

    @Test
    void rejectsMissingOrWrongKeysWithAProblemDocument() throws Exception {
        var filter = new ApiKeyFilter(new ApiKeyProperties(List.of("k1")));

        MockHttpServletResponse missing = run(filter, "PUT", "/api/v1/apps/a/manifest", null);
        MockHttpServletResponse wrong = run(filter, "PUT", "/api/v1/apps/a/manifest", "k2");

        assertThat(missing.getStatus()).isEqualTo(401);
        assertThat(missing.getContentType()).isEqualTo("application/problem+json");
        assertThat(wrong.getStatus()).isEqualTo(401);
    }

    @Test
    void failsClosedWhenNoKeysAreConfigured() throws Exception {
        var filter = new ApiKeyFilter(new ApiKeyProperties(null));
        assertThat(run(filter, "PUT", "/api/v1/apps/a/manifest", "").getStatus()).isEqualTo(401);
    }

    @Test
    void ignoresBlankConfiguredKeys() throws Exception {
        var filter = new ApiKeyFilter(new ApiKeyProperties(List.of("", "  ")));
        assertThat(run(filter, "PUT", "/api/v1/apps/a/manifest", "").getStatus()).isEqualTo(401);
    }

    @Test
    void doesNotGuardNonApiPaths() throws Exception {
        var filter = new ApiKeyFilter(new ApiKeyProperties(List.of("k1")));
        assertThat(run(filter, "POST", "/somewhere-else", null).getStatus()).isEqualTo(200);
    }
}
