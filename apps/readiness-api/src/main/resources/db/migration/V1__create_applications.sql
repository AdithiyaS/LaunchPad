-- One row per onboarded application. The manifest is stored whole so gates are re-evaluated
-- against the current catalog on every read; denormalised columns support listing and filtering.
CREATE TABLE applications (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name                VARCHAR(40)   NOT NULL,
    owner               VARCHAR(200)  NOT NULL,
    support_owner       VARCHAR(200)  NOT NULL,
    repository          VARCHAR(2048) NOT NULL,
    data_classification VARCHAR(20)   NOT NULL,
    exposure            VARCHAR(20)   NOT NULL,
    manifest_json       TEXT          NOT NULL,
    commit_sha          VARCHAR(64),
    run_url             VARCHAR(2048),
    created_at          TIMESTAMPTZ   NOT NULL,
    updated_at          TIMESTAMPTZ   NOT NULL,
    version             BIGINT        NOT NULL DEFAULT 0,
    CONSTRAINT uq_applications_name UNIQUE (name),
    CONSTRAINT ck_applications_exposure CHECK (exposure IN ('internal', 'public')),
    CONSTRAINT ck_applications_data_classification CHECK (data_classification IN ('public', 'internal', 'confidential', 'restricted'))
);
