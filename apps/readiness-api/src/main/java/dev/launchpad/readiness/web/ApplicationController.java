package dev.launchpad.readiness.web;

import dev.launchpad.readiness.app.AppViews.AppDetail;
import dev.launchpad.readiness.app.AppViews.AppSummary;
import dev.launchpad.readiness.app.AppViews.PublishRequest;
import dev.launchpad.readiness.app.ApplicationService;
import dev.launchpad.readiness.app.Manifest;
import dev.launchpad.readiness.catalog.GateCatalog;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@Validated
public class ApplicationController {

    private final ApplicationService service;
    private final GateCatalog catalog;

    public ApplicationController(ApplicationService service, GateCatalog catalog) {
        this.service = service;
        this.catalog = catalog;
    }

    @GetMapping("/apps")
    public List<AppSummary> list() {
        return service.list();
    }

    @GetMapping("/apps/{name}")
    public AppDetail get(@PathVariable @Pattern(regexp = Manifest.NAME_PATTERN) String name) {
        return service.get(name);
    }

    /** Called by the gate-check Action. Requires an API key (see ApiKeyFilter). */
    @PutMapping("/apps/{name}/manifest")
    public AppDetail publish(
            @PathVariable @Pattern(regexp = Manifest.NAME_PATTERN) String name, @Valid @RequestBody PublishRequest request) {
        return service.publish(name, request);
    }

    @GetMapping("/catalog")
    public GateCatalog catalog() {
        return catalog;
    }
}
