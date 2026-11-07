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

publish-local:   ## Publish the sample manifests to the local API
	@for m in apps/*/launchpad.yaml; do \
	  name=$$(basename $$(dirname $$m)); \
	  node -e "const y=require('./actions/gate-check/node_modules/yaml');const fs=require('fs');process.stdout.write(JSON.stringify({manifest:y.parse(fs.readFileSync('$$m','utf8'))}))" \
	  | curl -fsS -X PUT -H 'Content-Type: application/json' -H 'X-Api-Key: $(API_KEY)' --data-binary @- $(API_URL)/api/v1/apps/$$name/manifest > /dev/null \
	  && echo "published $$name"; \
	done
