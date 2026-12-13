package dev.launchpad.readiness;

import dev.launchpad.readiness.app.Manifest;
import dev.launchpad.readiness.evaluation.Environment;
import dev.launchpad.readiness.evaluation.EvaluationModels.Check;
import dev.launchpad.readiness.evaluation.EvaluationModels.CheckState;
import dev.launchpad.readiness.evaluation.EvaluationModels.GateEntry;
import dev.launchpad.readiness.evaluation.Exposure;
import dev.launchpad.readiness.evaluation.GateStatus;
import java.util.List;

/** Builders for manifests used across tests. */
public final class TestManifests {

    private TestManifests() {}

    public static Manifest manifest(String name, List<GateEntry> gates) {
        return new Manifest(
                "launchpad.dev/v1",
                "Application",
                new Manifest.Metadata(name, "Test app", "app-team", "platform-oncall", "https://github.com/example/" + name, "internal"),
                new Manifest.Spec(
                        new Manifest.Runtime(8080, new Manifest.Health("/livez", "/readyz")),
                        new Manifest.Build(".", "Dockerfile", "make test"),
                        List.of(Environment.TESTING, Environment.PRODUCTION),
                        Exposure.INTERNAL, null, null),
                gates);
    }

    public static GateEntry complete(String id) {
        return new GateEntry(id, GateStatus.COMPLETE, "platform", "https://example.com/evidence/" + id, null, null, null);
    }

    public static Check verified(String id) {
        return new Check(id, CheckState.VERIFIED, "Checked.");
    }

    public static final String VALID_JSON = """
            {
              "commitSha": "0123abcd",
              "runUrl": "https://github.com/example/demo-app/actions/runs/1",
              "checks": [
                { "gateId": "app-scope", "state": "linked", "detail": "Link to example.com." }
              ],
              "manifest": {
                "apiVersion": "launchpad.dev/v1",
                "kind": "Application",
                "metadata": {
                  "name": "demo-app",
                  "owner": "app-team",
                  "supportOwner": "platform-oncall",
                  "repository": "https://github.com/example/demo-app",
                  "dataClassification": "internal"
                },
                "spec": {
                  "runtime": { "port": 8080, "health": { "liveness": "/livez", "readiness": "/readyz" } },
                  "build": { "context": ".", "dockerfile": "Dockerfile", "test": "make test" },
                  "environments": ["testing", "production"],
                  "exposure": "internal"
                },
                "gates": [
                  { "id": "app-scope", "status": "complete", "owner": "app-team", "evidence": "https://example.com/intake" },
                  { "id": "identity", "status": "n/a", "reason": "No cloud resources" }
                ]
              }
            }
            """;
}
