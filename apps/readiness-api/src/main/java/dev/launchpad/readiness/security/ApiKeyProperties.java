package dev.launchpad.readiness.security;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Accepted API keys for write endpoints. A list so keys can be rotated without downtime:
 * add the new key, update the pipeline secret, then remove the old key.
 * In Azure the value is mounted from Key Vault; it is never committed.
 */
@ConfigurationProperties(prefix = "launchpad.security")
public record ApiKeyProperties(List<String> apiKeys) {

    public ApiKeyProperties {
        apiKeys = apiKeys == null ? List.of() : apiKeys.stream().filter(k -> k != null && !k.isBlank()).toList();
    }
}
