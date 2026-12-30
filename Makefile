.PHONY: help install build lint test preview clean

help:
	@echo "Available commands:"
	@echo "  make install   - Install Node.js dependencies from lockfile"
	@echo "  make build     - Compile TypeScript with tsc"
	@echo "  make lint      - Type-check TypeScript without emitting files"
	@echo "  make test      - Run pytest validation suite"
	@echo "  make preview   - Run pulumi preview (requires Pulumi + AWS credentials)"
	@echo "  make clean     - Remove build and Python cache artifacts"

install:
	npm ci

build:
	npm run build

lint:
	npx tsc --noEmit

test:
	pytest -v

preview:
	pulumi preview

clean:
	rm -rf bin .pytest_cache __pycache__ tests/__pycache__
	find . -type f -name "*.pyc" -delete
