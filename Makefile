# Common tasks. CI runs the same commands (see .github/workflows).
.PHONY: help test test-action test-api test-board check-manifests vectors up down publish-local

API_KEY ?= local-dev-key
API_URL ?= http://localhost:8080

help:            ## Show targets
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | sed 's/:.*##/ -/'

test: test-action test-api test-board check-manifests ## Run every test suite

test-action:     ## Gate-check Action: typecheck, tests, bundle
	cd actions/gate-check && npm ci && npm run typecheck && npm run test:coverage && npm run build

test-api:        ## Readiness API (Testcontainers tests need Docker)
	mvn -B verify -f apps/readiness-api/pom.xml

test-board:      ## Readiness Board
	cd apps/readiness-board && npm ci && npm run typecheck && npm run test:coverage

check-manifests: ## Validate every launchpad.yaml and show its gate status
	@for m in apps/*/launchpad.yaml; do \
	  for env in testing production; do \
	    node actions/gate-check/dist/cli.js $$m $$env > /dev/null && echo "✅ $$m $$env" || echo "⛔ $$m $$env"; \
	  done; \
	done

vectors:         ## Regenerate shared evaluation vectors after editing the catalog
	node spec/tools/generate-vectors.mjs

up:              ## Run the stack locally on http://localhost:5173
	docker compose up --build -d

down:
	docker compose down -v

publish-local:   ## Check the sample manifests and publish the results to the local API
	@for m in apps/*/launchpad.yaml; do \
	  LAUNCHPAD_API_URL=$(API_URL) LAUNCHPAD_API_KEY=$(API_KEY) \
	  node actions/gate-check/dist/cli.js $$m production 2>&1 | grep -E 'Published|Could not|could not' | sed "s|^|$$m: |"; \
	done
