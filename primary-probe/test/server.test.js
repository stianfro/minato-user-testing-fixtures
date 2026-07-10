"use strict";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const test = require("node:test");

const {
  BODY_LIMIT_BYTES,
  MARKER_LIMIT_CHARACTERS,
  createServer,
  markerHash,
  readPublicEnvironment,
} = require("../src/server");

async function withServer(options, callback) {
  const server = createServer({ log: () => {}, ...options });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  try {
    await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    server.close();
    await once(server, "close");
  }
}

test("health, version, and environment responses are bounded", async () => {
  await withServer(
    {
      fixtureVersion: "test-v2",
      publicEnvironment: { PUBLIC_TEST_VALUE: "visible" },
    },
    async (baseUrl) => {
      const health = await fetch(`${baseUrl}/healthz`);
      assert.equal(health.status, 200);
      assert.deepEqual(await health.json(), { status: "ok" });

      const version = await fetch(`${baseUrl}/fixture-version`);
      assert.deepEqual(await version.json(), { version: "test-v2" });

      const environment = await fetch(`${baseUrl}/env-probe`);
      assert.deepEqual(await environment.json(), {
        environment: { PUBLIC_TEST_VALUE: "visible" },
      });
      assert.equal(environment.headers.get("cache-control"), "no-store");
    },
  );
});

test("environment reader exposes only fixed public names", () => {
  const previous = {
    APP_MODE: process.env.APP_MODE,
    DATABASE_URL: process.env.DATABASE_URL,
    FIXTURE_VERSION: process.env.FIXTURE_VERSION,
    PUBLIC_TEST_VALUE: process.env.PUBLIC_TEST_VALUE,
  };
  process.env.APP_MODE = "test";
  process.env.DATABASE_URL = "postgres://user:password@example.invalid/db";
  process.env.FIXTURE_VERSION = "v1";
  process.env.PUBLIC_TEST_VALUE = "public";
  try {
    assert.deepEqual(readPublicEnvironment(), {
      APP_MODE: "test",
      FIXTURE_VERSION: "v1",
      PUBLIC_TEST_VALUE: "public",
    });
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
});

test("custom header route uses a public sentinel", async () => {
  await withServer({}, async (baseUrl) => {
    const denied = await fetch(`${baseUrl}/custom-check`);
    assert.equal(denied.status, 401);
    assert.deepEqual(await denied.json(), {
      authorized: false,
      code: "fixture_header_required",
    });

    const allowed = await fetch(`${baseUrl}/custom-check`, {
      headers: { "x-fixture-access": "allow" },
    });
    assert.equal(allowed.status, 200);
    assert.deepEqual(await allowed.json(), { authorized: true });
  });
});

test("marker routes store and return only a SHA-256 digest", async () => {
  let stored = null;
  const database = {
    async writeMarkerHash(hash) {
      stored = hash;
    },
    async readMarkerHash() {
      return stored;
    },
  };
  await withServer({ database }, async (baseUrl) => {
    const marker = "opaque-test-marker";
    const write = await fetch(`${baseUrl}/db/marker/write`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ marker }),
    });
    assert.equal(write.status, 200);
    assert.deepEqual(await write.json(), { markerHash: markerHash(marker) });
    assert.equal(stored, markerHash(marker));
    assert.notEqual(stored, marker);

    const read = await fetch(`${baseUrl}/db/marker/read`);
    assert.equal(read.status, 200);
    assert.deepEqual(await read.json(), { markerHash: markerHash(marker) });
  });
});

test("database absence and driver errors do not leak details", async () => {
  await withServer({}, async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/db/marker/read`);
    assert.equal(missing.status, 503);
    assert.deepEqual(await missing.json(), { code: "database_not_configured" });
  });

  const database = {
    async readMarkerHash() {
      throw new Error("postgres://user:secret@example.invalid/db");
    },
  };
  await withServer({ database }, async (baseUrl) => {
    const failed = await fetch(`${baseUrl}/db/marker/read`);
    assert.equal(failed.status, 503);
    const body = await failed.text();
    assert.equal(body, '{"code":"database_operation_failed"}');
    assert.equal(body.includes("secret"), false);
  });
});

test("marker input and request body limits are enforced", async () => {
  const database = {
    async writeMarkerHash() {
      assert.fail("invalid marker must not reach the database");
    },
  };
  await withServer({ database }, async (baseUrl) => {
    const longMarker = "x".repeat(MARKER_LIMIT_CHARACTERS + 1);
    const longMarkerResponse = await fetch(`${baseUrl}/db/marker/write`, {
      method: "POST",
      body: JSON.stringify({ marker: longMarker }),
    });
    assert.equal(longMarkerResponse.status, 422);

    const largeBodyResponse = await fetch(`${baseUrl}/db/marker/write`, {
      method: "POST",
      body: "x".repeat(BODY_LIMIT_BYTES + 1),
    });
    assert.equal(largeBodyResponse.status, 413);

    const invalidJson = await fetch(`${baseUrl}/db/marker/write`, {
      method: "POST",
      body: "not-json",
    });
    assert.equal(invalidJson.status, 400);
  });
});

test("unknown paths and unsupported marker methods are stable", async () => {
  await withServer({}, async (baseUrl) => {
    const unknown = await fetch(`${baseUrl}/unknown`);
    assert.equal(unknown.status, 404);
    assert.deepEqual(await unknown.json(), { code: "not_found" });

    const method = await fetch(`${baseUrl}/db/marker/write`, { method: "GET" });
    assert.equal(method.status, 405);
    assert.equal(method.headers.get("allow"), "POST");

    const compatibility = await fetch(`${baseUrl}/version`);
    assert.equal(compatibility.status, 200);
  });
});
