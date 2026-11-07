package dev.launchpad.readiness.catalog;

import tools.jackson.databind.ObjectMapper;
import dev.launchpad.readiness.evaluation.GateEvaluator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class CatalogConfig {

    @Bean
    GateCatalog gateCatalog(ObjectMapper mapper) {
        return GateCatalog.load(mapper);
    }

    @Bean
    GateEvaluator gateEvaluator(GateCatalog catalog) {
        return new GateEvaluator(catalog);
    }
}
