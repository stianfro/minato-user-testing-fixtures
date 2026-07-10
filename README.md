# Minato user testing fixtures

This repository contains small, harmless applications used for black-box Minato tests. Each fixture has a narrow purpose, predictable output, and bounded resource use. None of the applications return credentials, connection strings, request headers, or raw database errors.

## Fixture contexts

| Context | Builder | Expected result | Purpose |
| --- | --- | --- | --- |
| `primary-probe` | Node or image | Success | Runtime, access-policy, environment, release, and Postgres checks |
| `fixtures/auto` | Auto | Success | Automatic builder detection |
| `fixtures/node` | Node | Success | Node builder detection |
| `fixtures/python` | Python | Success | Python builder detection |
| `fixtures/go` | Go | Success | Go builder detection |
| `fixtures/java` | Java | Success | Java builder detection |
| `fixtures/dotnet` | .NET | Success | .NET builder detection |
| `fixtures/static` | Static | Success | Static web-server builder detection |
| `monorepo/services/web` | Node | Success | Valid nested context directory |
| `failures/compile` | Go | Failure | Controlled compiler error |
| `failures/no-detect` | Auto | Failure | Controlled detection error |
| `failures/noisy` | Node | Failure | Exactly 240 bounded build-log lines, then a stable failure |

All successful language fixtures answer `GET /healthz` and `GET /version`. They listen on the integer in `PORT`, defaulting to `8080`.

## Primary probe HTTP interface

The primary probe returns JSON for every route except unknown paths. JSON bodies accepted by the marker-write route are capped at 2,048 bytes. Responses use fixed schemas, and the environment route exposes only three named keys.

| Method and path | Result |
| --- | --- |
| `GET /` | Route catalog and fixture version |
| `GET /healthz` | `200` with `{"status":"ok"}` |
| `GET /fixture-version` | The configured fixture version, normally `v1` or `v2` |
| `GET /env-probe` | Only values from the fixed public allowlist |
| `GET /custom-check` | `200` only when `X-Fixture-Access: allow` is present |
| `POST /db/marker/write` | Stores the SHA-256 hash of a caller-supplied marker |
| `GET /db/marker/read` | Returns the stored hash, never the original marker |

The environment allowlist is `FIXTURE_VERSION`, `APP_MODE`, and `PUBLIC_TEST_VALUE`. Database variables and platform variables cannot be requested. The custom header value is a public test sentinel, not a secret or an authentication example.

Short compatibility routes remain available at `/version`, `/env`, `/auth-check`, and `/db/marker`.

The database routes use `DATABASE_URL` internally. The app stores only a SHA-256 digest in a single-row table. Responses never contain the connection string, SQL text, or driver error. The marker input must be 1 to 128 Unicode characters in a JSON object such as `{"marker":"run-123"}`.

## Image fixtures

The primary probe Dockerfile accepts `FIXTURE_VERSION`. The publish workflow builds `v1` and `v2` from the same source so release tests can distinguish them through `/version`.

```sh
just image-build v1 ghcr.io/stianfro/minato-user-testing-fixtures
just image-build v2 ghcr.io/stianfro/minato-user-testing-fixtures
```

After publishing, record the immutable digests from the workflow output. Minato tests should deploy those digests, not tags.

The same `v1` and `v2` images contain the optional database routes, so database test aliases can use the same two digests. Before a Minato run, set the GHCR package visibility to public and verify each digest is retrievable without authentication.

The publish workflow writes both digest-qualified references to its job summary and uploads a 30-day `image-digests` artifact. The committed catalog keeps only logical image aliases because digest values change when images are republished.

## Git refs for build tests

Use three controlled source refs after the first release:

- The full commit SHA for deterministic builds.
- `main` for branch resolution.
- The annotated `v1` tag for tag resolution.

Create the source tag `v1` only after `just ci` passes. Do not move or replace that tag after it is published. The Git tag and the container image tag have the same text but are separate references.

## Development

Run repository tasks through `just`:

```sh
just setup
just validate
just lint
just test
just ci
```

`just validate` parses every YAML file with `yq`. `just ci` tests every installed language toolchain. GitHub Actions installs Node, Python, Go, Java, Maven, and .NET before calling `just ci`, so all success fixtures compile there.

The failure fixtures are intentionally excluded from normal compilation checks. Repository validation executes their exact failure paths and verifies the stable signals so an accidental repair is caught.

## Safety properties

- No endpoint reflects arbitrary environment keys or request headers.
- No endpoint returns secrets, credentials, database URLs, SQL errors, or marker plaintext.
- Marker-write JSON bodies are limited to 2,048 bytes and marker values to 128 characters.
- The noisy fixture emits a fixed 240 lines and then fails with a stable sentinel.
- Database work is limited to one table and one fixed row.
- Logs contain only an event name, method, path, and status code.
- There are no network callbacks, background jobs, or privileged operations.
