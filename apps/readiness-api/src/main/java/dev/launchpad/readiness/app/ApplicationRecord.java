package dev.launchpad.readiness.app;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

/** One onboarded application and the latest manifest published for it. */
@Entity
@Table(name = "applications")
public class ApplicationRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 40)
    private String name;

    @Column(nullable = false, length = 200)
    private String owner;

    @Column(name = "support_owner", nullable = false, length = 200)
    private String supportOwner;

    @Column(nullable = false, length = 2048)
    private String repository;

    @Column(name = "data_classification", nullable = false, length = 20)
    private String dataClassification;

    @Column(nullable = false, length = 20)
    private String exposure;

    /** The full manifest as published, serialized JSON. The source of truth for re-evaluation. */
    @Column(name = "manifest_json", nullable = false, columnDefinition = "text")
    private String manifestJson;

    /** Evidence checks made by the pipeline for this manifest, serialized JSON. */
    @Column(name = "checks_json", nullable = false, columnDefinition = "text")
    private String checksJson;

    @Column(name = "commit_sha", length = 64)
    private String commitSha;

    @Column(name = "run_url", length = 2048)
    private String runUrl;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected ApplicationRecord() {}

    public ApplicationRecord(String name, Instant now) {
        this.name = name;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void apply(Manifest manifest, String manifestJson, String checksJson, String commitSha, String runUrl, Instant now) {
        this.owner = manifest.metadata().owner();
        this.supportOwner = manifest.metadata().supportOwner();
        this.repository = manifest.metadata().repository();
        this.dataClassification = manifest.metadata().dataClassification();
        this.exposure = manifest.spec().exposure().value();
        this.manifestJson = manifestJson;
        this.checksJson = checksJson;
        this.commitSha = commitSha;
        this.runUrl = runUrl;
        this.updatedAt = now;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public String getOwner() { return owner; }
    public String getSupportOwner() { return supportOwner; }
    public String getRepository() { return repository; }
    public String getDataClassification() { return dataClassification; }
    public String getExposure() { return exposure; }
    public String getManifestJson() { return manifestJson; }
    public String getChecksJson() { return checksJson; }
    public String getCommitSha() { return commitSha; }
    public String getRunUrl() { return runUrl; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public long getVersion() { return version; }
}
