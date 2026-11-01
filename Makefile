# Developer entry point. Run `make help` for the targets.
# Recipes run from the repo root and `cd` into backend/ or frontend/ themselves.

.DEFAULT_GOAL := help

.PHONY: help
help: ## List the available targets
	@grep -hE '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*## "} {printf "  %-16s %s\n", $$1, $$2}'

include mk/*.mk
