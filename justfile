set shell := ["bash", "-euo", "pipefail", "-c"]

export DOTNET_CLI_HOME := justfile_directory() + "/.cache/dotnet"
export GOCACHE := justfile_directory() + "/.cache/go-build"
export GOMODCACHE := justfile_directory() + "/.cache/go-mod"
export MAVEN_OPTS := "-Dmaven.repo.local=" + justfile_directory() + "/.cache/maven"
export NPM_CONFIG_CACHE := justfile_directory() + "/.cache/npm"
export NUGET_PACKAGES := justfile_directory() + "/.cache/nuget"
export PYTHONPYCACHEPREFIX := justfile_directory() + "/.cache/pycache"

default:
    @just --list

setup:
    mkdir -p .cache/dotnet .cache/go-build .cache/go-mod .cache/maven .cache/npm .cache/nuget .cache/pycache
    npm --prefix primary-probe ci --ignore-scripts

validate:
    ./scripts/validate-yaml.sh
    python3 scripts/validate_repo.py

format:
    python3 scripts/format_text.py
    find fixtures/go failures/compile -type f -name '*.go' -print0 | xargs -0 gofmt -w

lint:
    npm --prefix primary-probe run lint
    npm --prefix fixtures/auto run lint
    npm --prefix fixtures/node run lint
    npm --prefix monorepo/services/web run lint
    node --check failures/noisy/app.js
    node --check failures/noisy/emit.js
    python3 -m compileall -q fixtures/python/app.py fixtures/python/test_app.py scripts/validate_repo.py
    ./scripts/check-go-format.sh
    if command -v shellcheck >/dev/null; then shellcheck scripts/*.sh; else echo "SKIP shellcheck: not installed"; fi

test: test-primary test-auto test-node test-python test-go test-java test-dotnet test-static test-monorepo test-controlled-failures

test-primary:
    npm --prefix primary-probe test

test-auto:
    npm --prefix fixtures/auto test

test-node:
    npm --prefix fixtures/node test

test-python:
    python3 -m unittest discover -s fixtures/python -p 'test_*.py'

test-go:
    mkdir -p .cache/go-build .cache/go-mod
    cd fixtures/go && go test ./...

test-java:
    if command -v mvn >/dev/null && java -version >/dev/null 2>&1; then cd fixtures/java && mvn --batch-mode --no-transfer-progress package && ../../scripts/smoke_process.sh java-v1 java -jar target/minato-java-builder-fixture-1.0.0.jar; elif [[ "${CI:-false}" == "true" || "${REQUIRE_ALL_TOOLCHAINS:-false}" == "true" ]]; then echo "Java and Maven are required in CI" >&2; exit 1; else echo "SKIP Java: Maven or Java is not installed"; fi

test-dotnet:
    if command -v dotnet >/dev/null; then dotnet build fixtures/dotnet/Fixture.csproj --configuration Release --nologo && ./scripts/smoke_process.sh dotnet-v1 dotnet fixtures/dotnet/bin/Release/net8.0/Fixture.dll; elif [[ "${CI:-false}" == "true" || "${REQUIRE_ALL_TOOLCHAINS:-false}" == "true" ]]; then echo ".NET is required in CI" >&2; exit 1; else echo "SKIP .NET: dotnet is not installed"; fi

test-static:
    python3 scripts/check_static.py

test-monorepo:
    npm --prefix monorepo/services/web test

test-controlled-failures:
    ./scripts/check_failure_fixtures.sh

ci: setup validate lint test

image-build version image="minato-user-testing-fixtures":
    case "{{version}}" in v1|v2) ;; *) echo "version must be v1 or v2" >&2; exit 2;; esac
    docker build --build-arg "FIXTURE_VERSION={{version}}" --tag "{{image}}:{{version}}" primary-probe

image-smoke version image="minato-user-testing-fixtures":
    ./scripts/smoke_image.sh "{{version}}" "{{image}}:{{version}}"

image-push version image:
    just image-build "{{version}}" "{{image}}"
    just image-smoke "{{version}}" "{{image}}"
    docker push "{{image}}:{{version}}"
    docker image inspect "{{image}}:{{version}}" | jq -r '.[0].RepoDigests[]'

images-publish image:
    just image-build v1 "{{image}}"
    just image-build v2 "{{image}}"
    just image-smoke v1 "{{image}}"
    just image-smoke v2 "{{image}}"
    docker push "{{image}}:v1"
    docker push "{{image}}:v2"
    docker image inspect "{{image}}:v1" | jq -r '.[0].RepoDigests[]'
    docker image inspect "{{image}}:v2" | jq -r '.[0].RepoDigests[]'
